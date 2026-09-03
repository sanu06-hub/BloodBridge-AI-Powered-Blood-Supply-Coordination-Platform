import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Droplet, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { NewRequestDialog } from "@/components/bloodbridge/NewRequestDialog";
import { RequestsPanel } from "@/components/bloodbridge/RequestsPanel";
import { InventoryPanel } from "@/components/bloodbridge/InventoryPanel";
import { DonorPanel } from "@/components/bloodbridge/DonorPanel";
import { AiAssistant } from "@/components/bloodbridge/AiAssistant";
import { NotificationsPanel } from "@/components/bloodbridge/NotificationsPanel";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — BloodBridge" },
      {
        name: "description",
        content:
          "Track emergency blood requests, donor eligibility, live inventory and AI triage in your BloodBridge dashboard.",
      },
      { property: "og:title", content: "Dashboard — BloodBridge" },
      {
        property: "og:description",
        content: "Requests, donors, inventory and AI insights in one place.",
      },
    ],
  }),
  component: Dashboard,
});

const roleLabel: Record<string, string> = {
  donor: "Donor",
  hospital: "Hospital coordinator",
  bloodbank: "Blood bank manager",
  admin: "Administrator",
};

function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, role, loading } = useAuth();

  const { data: stats } = useQuery({
    queryKey: ["stats"],
    queryFn: async () => {
      const [open, low, unread] = await Promise.all([
        supabase
          .from("blood_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "open"),
        supabase.from("blood_inventory").select("units").lte("units", 5),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("is_read", false),
      ]);
      return {
        openRequests: open.count ?? 0,
        lowStock: (low.data ?? []).length,
        unread: unread.count ?? 0,
      };
    },
  });

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const canEditInventory = role === "bloodbank" || role === "admin";
  const canRequest = role === "hospital" || role === "admin" || role === "bloodbank";

  return (
    <div className="min-h-screen bg-secondary/30">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-6 py-4">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Droplet className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold">BloodBridge</p>
            <p className="truncate text-xs text-muted-foreground">
              {profile?.full_name || user.email} · {roleLabel[role]}
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/auth" });
            }}
          >
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-6">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Open requests", value: stats?.openRequests ?? 0 },
            { label: "Low stock types", value: stats?.lowStock ?? 0 },
            { label: "Unread alerts", value: stats?.unread ?? 0 },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="p-5">
                <p className="font-display text-2xl font-bold text-primary">{s.value}</p>
                <p className="text-sm text-muted-foreground">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="outline">{roleLabel[role]}</Badge>
          {canRequest && (
            <NewRequestDialog userId={user.id} defaultCity={profile?.city ?? ""} />
          )}
        </div>

        <Tabs defaultValue="requests">
          <TabsList className="flex w-full flex-wrap justify-start">
            <TabsTrigger value="requests">Requests</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="donor">My donations</TabsTrigger>
            <TabsTrigger value="ai">AI</TabsTrigger>
            <TabsTrigger value="alerts">Alerts</TabsTrigger>
          </TabsList>
          <TabsContent value="requests" className="pt-4">
            <RequestsPanel userId={user.id} role={role} />
          </TabsContent>
          <TabsContent value="inventory" className="pt-4">
            <InventoryPanel canEdit={canEditInventory} />
          </TabsContent>
          <TabsContent value="donor" className="pt-4">
            <DonorPanel userId={user.id} profile={profile} />
          </TabsContent>
          <TabsContent value="ai" className="pt-4">
            <AiAssistant />
          </TabsContent>
          <TabsContent value="alerts" className="pt-4">
            <NotificationsPanel userId={user.id} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
