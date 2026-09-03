import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { CalendarPlus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { triageRequest } from "@/lib/ai.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type BloodRequest = {
  id: string;
  requester_id: string;
  patient_name: string;
  blood_group: string;
  units_needed: number;
  urgency: string;
  hospital_name: string;
  city: string;
  notes: string | null;
  status: string;
  ai_summary: string | null;
  ai_priority_score: number | null;
  needed_by: string | null;
  created_at: string;
};

const urgencyVariant = (u: string) =>
  u === "critical" || u === "high" ? "destructive" : u === "medium" ? "default" : "secondary";

export function RequestsPanel({ userId, role }: { userId: string; role: string }) {
  const queryClient = useQueryClient();
  const triage = useServerFn(triageRequest);

  const { data, isLoading } = useQuery({
    queryKey: ["requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blood_requests")
        .select("*")
        .order("ai_priority_score", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as BloodRequest[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("requests-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "blood_requests" }, () => {
        queryClient.invalidateQueries({ queryKey: ["requests"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const retriage = useMutation({
    mutationFn: (id: string) => triage({ data: { requestId: id } }),
    onSuccess: (r) => {
      toast.success(`AI re-triaged — ${r.notified} donors alerted`, { description: r.summary });
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const schedule = useMutation({
    mutationFn: async (request: BloodRequest) => {
      const when = new Date(Date.now() + 86_400_000);
      const { error } = await supabase.from("appointments").insert({
        donor_id: userId,
        request_id: request.id,
        scheduled_at: when.toISOString(),
        location: `${request.hospital_name}, ${request.city}`,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Donation scheduled for tomorrow — see My donations");
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("blood_requests")
        .update({ status: status as never })
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Request updated");
      queryClient.invalidateQueries({ queryKey: ["requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {(data ?? []).map((r) => (
        <Card key={r.id}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-display text-base font-bold text-primary">
                {r.blood_group}
              </span>
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate text-base">{r.patient_name}</CardTitle>
                <p className="truncate text-sm text-muted-foreground">
                  {r.hospital_name} · {r.city} · {r.units_needed} unit(s)
                </p>
              </div>
              <Badge variant={urgencyVariant(r.urgency)}>{r.urgency}</Badge>
              <Badge variant="outline">{r.status}</Badge>
              {r.ai_priority_score != null && (
                <Badge variant="secondary">AI {r.ai_priority_score}</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {r.ai_summary && (
              <p className="rounded-lg bg-secondary/60 p-3 text-sm text-secondary-foreground">
                <Sparkles className="mr-1 inline size-3.5 text-primary" />
                {r.ai_summary}
              </p>
            )}
            {r.notes && <p className="text-sm text-muted-foreground">{r.notes}</p>}
            <div className="flex flex-wrap gap-2">
              {role === "donor" && r.status === "open" && (
                <Button size="sm" onClick={() => schedule.mutate(r)} disabled={schedule.isPending}>
                  <CalendarPlus className="size-4" /> Schedule donation
                </Button>
              )}
              {r.requester_id === userId && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => retriage.mutate(r.id)}
                    disabled={retriage.isPending}
                  >
                    <Sparkles className="size-4" /> Re-run AI triage
                  </Button>
                  {r.status !== "fulfilled" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateStatus.mutate({ id: r.id, status: "fulfilled" })}
                    >
                      Mark fulfilled
                    </Button>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
      {(data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">No blood requests yet.</p>
      )}
    </div>
  );
}
