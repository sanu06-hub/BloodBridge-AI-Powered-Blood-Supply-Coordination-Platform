import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarCheck, HeartPulse, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { donorCoach } from "@/lib/ai.functions";
import type { Profile } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

function eligibility(lastDonation: string | null) {
  if (!lastDonation) return { eligible: true, days: 0, nextDate: null as string | null };
  const next = new Date(lastDonation);
  next.setDate(next.getDate() + 90);
  const days = Math.ceil((next.getTime() - Date.now()) / 86_400_000);
  return { eligible: days <= 0, days: Math.max(0, days), nextDate: next.toDateString() };
}

export function DonorPanel({ userId, profile }: { userId: string; profile: Profile | null }) {
  const queryClient = useQueryClient();
  const coach = useServerFn(donorCoach);
  const status = eligibility(profile?.last_donation_date ?? null);

  const { data: drives } = useQuery({
    queryKey: ["drives"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blood_drives")
        .select("*")
        .order("event_date", { ascending: true });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const { data: appointments } = useQuery({
    queryKey: ["appointments", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("*")
        .eq("donor_id", userId)
        .order("scheduled_at", { ascending: true });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const advice = useMutation({
    mutationFn: () => coach(),
    onError: (e: Error) => toast.error(e.message),
  });

  const bookDrive = useMutation({
    mutationFn: async (drive: { id: string; event_date: string; location: string }) => {
      const { error } = await supabase.from("appointments").insert({
        donor_id: userId,
        drive_id: drive.id,
        scheduled_at: drive.event_date,
        location: drive.location,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("You're booked for the blood drive");
      queryClient.invalidateQueries({ queryKey: ["appointments", userId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markDonated = useMutation({
    mutationFn: async (appointmentId: string) => {
      const today = new Date().toISOString().slice(0, 10);
      const [a, p] = await Promise.all([
        supabase.from("appointments").update({ status: "completed" }).eq("id", appointmentId),
        supabase.from("profiles").update({ last_donation_date: today }).eq("user_id", userId),
      ]);
      if (a.error) throw new Error(a.error.message);
      if (p.error) throw new Error(p.error.message);
    },
    onSuccess: () => {
      toast.success("Thank you for donating! Eligibility clock reset.");
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleAvailability = useMutation({
    mutationFn: async (value: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_available: value })
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="size-4 text-primary" /> Donation eligibility
          </CardTitle>
          <CardDescription>Whole blood can be donated every 90 days.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={status.eligible ? "default" : "secondary"}>
              {status.eligible ? "Eligible now" : `Eligible in ${status.days} days`}
            </Badge>
            {profile?.blood_group && <Badge variant="outline">{profile.blood_group}</Badge>}
            {profile?.city && <Badge variant="outline">{profile.city}</Badge>}
            {status.nextDate && !status.eligible && (
              <span className="text-sm text-muted-foreground">Next date: {status.nextDate}</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Switch
              id="available"
              checked={profile?.is_available ?? true}
              onCheckedChange={(v) => toggleAvailability.mutate(v)}
            />
            <Label htmlFor="available">Available for emergency alerts</Label>
          </div>
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => advice.mutate()}
              disabled={advice.isPending}
            >
              <Sparkles className="size-4" />
              {advice.isPending ? "Thinking…" : "Ask AI donation coach"}
            </Button>
            {advice.data && (
              <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-sm">{advice.data.advice}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Upcoming blood drives</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(drives ?? []).map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
            >
              <div>
                <p className="font-medium">{d.title}</p>
                <p className="text-sm text-muted-foreground">
                  {d.location} · {d.city} · {new Date(d.event_date).toDateString()}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  bookDrive.mutate({ id: d.id, event_date: d.event_date, location: d.location })
                }
                disabled={bookDrive.isPending}
              >
                Schedule
              </Button>
            </div>
          ))}
          {(drives ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No drives scheduled.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarCheck className="size-4 text-primary" /> My donations
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(appointments ?? []).map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
            >
              <div>
                <p className="font-medium">{new Date(a.scheduled_at).toLocaleString()}</p>
                <p className="text-sm text-muted-foreground">{a.location ?? "Location TBC"}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={a.status === "completed" ? "secondary" : "default"}>
                  {a.status}
                </Badge>
                {a.status !== "completed" && (
                  <Button size="sm" variant="outline" onClick={() => markDonated.mutate(a.id)}>
                    Mark donated
                  </Button>
                )}
              </div>
            </div>
          ))}
          {(appointments ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No donations scheduled yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
