import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function NotificationsPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("notifications-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["notifications", userId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", userId] }),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="size-4 text-primary" /> Alerts
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {(data ?? []).map((n) => (
          <div key={n.id} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 font-medium">{n.title}</p>
              {!n.is_read && <Badge>New</Badge>}
            </div>
            {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
            {!n.is_read && (
              <Button
                size="sm"
                variant="ghost"
                className="mt-2"
                onClick={() => markRead.mutate(n.id)}
              >
                Mark read
              </Button>
            )}
          </div>
        ))}
        {(data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">No alerts yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
