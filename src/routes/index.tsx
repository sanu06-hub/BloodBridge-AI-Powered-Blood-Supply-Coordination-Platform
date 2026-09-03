import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Bell, Boxes, Droplet, Hospital, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BloodBridge — AI blood supply coordination" },
      {
        name: "description",
        content:
          "Submit emergency blood requests, alert compatible donors instantly and track live blood bank inventory with AI triage.",
      },
      { property: "og:title", content: "BloodBridge — AI blood supply coordination" },
      {
        property: "og:description",
        content:
          "Hospitals, donors and blood banks on one platform with AI triage and instant donor alerts.",
      },
    ],
  }),
  component: Landing,
});

const features = [
  {
    icon: Hospital,
    title: "Emergency requests",
    body: "Hospital staff raise a high-priority request in seconds — blood group, units, deadline. AI scores it and alerts every compatible donor nearby.",
  },
  {
    icon: Users,
    title: "Donor management",
    body: "Donors see their 90-day eligibility countdown, nearby blood drives and can schedule their next donation in one tap.",
  },
  {
    icon: Boxes,
    title: "Live inventory",
    body: "Blood bank managers update stock per blood group; every dashboard reflects shortages instantly so low types get prioritised.",
  },
  {
    icon: Sparkles,
    title: "AI triage & assistant",
    body: "AI writes an action summary for each request, ranks priority 0-100, and answers supply questions grounded in live data.",
  },
  {
    icon: Bell,
    title: "Instant donor alerts",
    body: "Compatibility-aware notifications: an AB- request also reaches O-, A- and B- donors in the same city.",
  },
  {
    icon: Activity,
    title: "Real-time dashboard",
    body: "Requests, stock levels and alerts stream in live, so coordinators never work from stale numbers.",
  },
];

function Landing() {
  return (
    <main className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Droplet className="size-5" />
          </span>
          <span className="font-display text-lg font-bold">BloodBridge</span>
        </div>
        <Button asChild size="sm">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-16 pt-8 md:pt-16">
        <Badge variant="secondary" className="mb-5">
          Optimizing lifesaving resources
        </Badge>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
          Find the right blood, in the right city, in minutes.
        </h1>
        <p className="mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
          BloodBridge links hospitals, blood banks and donors on one live network. AI triages every
          emergency request, matches compatible donors and keeps inventory honest.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/auth">Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/dashboard">Open dashboard</Link>
          </Button>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            { k: "8", v: "Blood groups tracked live" },
            { k: "<60s", v: "From request to donor alert" },
            { k: "0-100", v: "AI priority score per request" },
          ].map((s) => (
            <Card key={s.v} className="border-border/70">
              <CardContent className="p-6">
                <p className="font-display text-3xl font-bold text-primary">{s.k}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.v}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-secondary/40 py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-2xl font-bold md:text-3xl">Built for the whole chain of care</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <Card key={f.title} className="h-full border-border/70">
                <CardContent className="p-6">
                  <f.icon className="size-6 text-primary" />
                  <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted-foreground">
        BloodBridge — coordinating donors, hospitals and blood banks.
      </footer>
    </main>
  );
}
