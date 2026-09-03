import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { streamText } from "ai";
import { z } from "zod";

const COMPATIBLE: Record<string, string[]> = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

export const compatibleDonorGroups = (group: string) => COMPATIBLE[group] ?? [group];

/**
 * AI triage: scores urgency, writes a short action summary, and notifies
 * compatible donors in the same city.
 */
export const triageRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: request, error } = await supabase
      .from("blood_requests")
      .select("*")
      .eq("id", data.requestId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!request) throw new Error("Request not found");

    const donorGroups = compatibleDonorGroups(request.blood_group);

    const [{ data: inventory }, { data: donors }] = await Promise.all([
      supabase.from("blood_inventory").select("bank_name, city, blood_group, units"),
      supabase
        .from("profiles")
        .select("user_id, full_name, city, blood_group, last_donation_date, is_available")
        .in("blood_group", donorGroups as never[]),
    ]);

    const eligibleDonors = (donors ?? []).filter((d) => {
      if (!d.is_available) return false;
      if (!d.last_donation_date) return true;
      const days = (Date.now() - new Date(d.last_donation_date).getTime()) / 86_400_000;
      return days >= 90;
    });

    const localDonors = eligibleDonors.filter(
      (d) => (d.city ?? "").toLowerCase() === (request.city ?? "").toLowerCase(),
    );

    const { getGateway, AI_MODEL } = await import("./ai-gateway.server");
    const gateway = getGateway();

    const prompt = `You coordinate blood supply for hospitals.
Request: ${request.units_needed} unit(s) of ${request.blood_group} for ${request.patient_name} at ${request.hospital_name}, ${request.city}. Urgency marked: ${request.urgency}. Needed by: ${request.needed_by ?? "unspecified"}. Notes: ${request.notes ?? "none"}.
Compatible donor blood groups: ${donorGroups.join(", ")}.
Eligible registered donors: ${eligibleDonors.length} total, ${localDonors.length} in the same city.
Current inventory: ${JSON.stringify(inventory ?? [])}

Score priority 0-100 (100 = life threatening rare-type shortage). Write a 2 sentence action summary for the coordinator, and 3 short next actions.`;

    let summary = "";
    let score = 50;
    let actions: string[] = [];
    try {
      const result = streamText({
        model: gateway(AI_MODEL),
        system:
          'Reply with JSON only, no markdown fences, shaped as {"priority_score": number, "summary": string, "next_actions": string[]}.',
        prompt,
      });
      const text = await result.text;
      const json = JSON.parse(text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()) as {
        priority_score?: number;
        summary?: string;
        next_actions?: string[];
      };
      summary = json.summary ?? "";
      score = Math.max(0, Math.min(100, Math.round(Number(json.priority_score ?? 50))));
      actions = (json.next_actions ?? []).slice(0, 3);
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI triage failed";
      throw new Error(message);
    }

    await supabase
      .from("blood_requests")
      .update({ ai_summary: summary, ai_priority_score: score })
      .eq("id", request.id);

    // Notify compatible donors (city first, then wider area for critical needs)
    const targets = (localDonors.length > 0 ? localDonors : eligibleDonors).slice(0, 50);
    if (targets.length > 0) {
      await supabase.from("notifications").insert(
        targets.map((d) => ({
          user_id: d.user_id,
          request_id: request.id,
          title: `${request.urgency.toUpperCase()}: ${request.blood_group} needed in ${request.city}`,
          body: `${request.hospital_name} needs ${request.units_needed} unit(s). You are a compatible donor — tap to schedule a donation.`,
        })),
      );
    }

    return {
      summary,
      score,
      actions,
      notified: targets.length,
      eligibleDonors: eligibleDonors.length,
      localDonors: localDonors.length,
    };
  });

/** AI assistant grounded in live requests + inventory. */
export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ question: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [{ data: inventory }, { data: requests }] = await Promise.all([
      supabase.from("blood_inventory").select("bank_name, city, blood_group, units"),
      supabase
        .from("blood_requests")
        .select("patient_name, blood_group, units_needed, urgency, city, hospital_name, status")
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    const { getGateway, AI_MODEL } = await import("./ai-gateway.server");
    const gateway = getGateway();

    const result = streamText({
      model: gateway(AI_MODEL),
      system:
        "You are BloodBridge AI, an assistant for hospitals, blood banks and donors. Answer in under 120 words in plain text (no markdown, no asterisks), be concrete, and use the live data provided. If data is missing, say so plainly.",
      prompt: `Live inventory: ${JSON.stringify(inventory ?? [])}
Recent requests: ${JSON.stringify(requests ?? [])}

Question: ${data.question}`,
    });

    return { answer: await result.text };
  });

/** AI eligibility + preparation coach for a donor. */
export const donorCoach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, blood_group, city, last_donation_date, is_available")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: openRequests } = await supabase
      .from("blood_requests")
      .select("blood_group, urgency, city, hospital_name, units_needed")
      .eq("status", "open");

    const { getGateway, AI_MODEL } = await import("./ai-gateway.server");
    const gateway = getGateway();

    const result = streamText({
      model: gateway(AI_MODEL),
      system:
        "You are a blood donation coach. Donors can give whole blood every 90 days. Be warm, specific, plain text (no markdown or asterisks), under 100 words.",
      prompt: `Donor profile: ${JSON.stringify(profile ?? {})}. Today: ${new Date().toISOString().slice(0, 10)}.
Open requests: ${JSON.stringify(openRequests ?? [])}
Tell the donor whether they are eligible now (or the date they become eligible), which open request their blood group can help with, and one preparation tip.`,
    });

    return { advice: await result.text };
  });
