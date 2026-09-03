import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

type InventoryRow = {
  id: string;
  bank_name: string;
  city: string;
  blood_group: string;
  units: number;
};

const LOW_THRESHOLD = 5;

export function InventoryPanel({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ["inventory"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blood_inventory")
        .select("*")
        .order("bank_name")
        .order("blood_group");
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as InventoryRow[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("inventory-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "blood_inventory" }, () => {
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const save = useMutation({
    mutationFn: async ({ id, units }: { id: string; units: number }) => {
      const { error } = await supabase.from("blood_inventory").update({ units }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Inventory updated — all dashboards refreshed");
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const banks = Array.from(new Set((data ?? []).map((r) => r.bank_name)));

  return (
    <div className="space-y-4">
      {banks.map((bank) => {
        const rows = (data ?? []).filter((r) => r.bank_name === bank);
        return (
          <Card key={bank}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{bank}</CardTitle>
              <CardDescription>{rows[0]?.city}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {rows.map((r) => (
                <div key={r.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-primary">
                      {r.blood_group}
                    </span>
                    {r.units <= LOW_THRESHOLD ? (
                      <Badge variant="destructive">Low · {r.units} units</Badge>
                    ) : (
                      <Badge variant="secondary">{r.units} units</Badge>
                    )}
                  </div>
                  <Progress value={Math.min(100, (r.units / 30) * 100)} className="mt-2 h-1.5" />
                  {canEdit && (
                    <div className="mt-3 flex gap-2">
                      <Input
                        type="number"
                        min={0}
                        className="h-9"
                        placeholder={String(r.units)}
                        value={edits[r.id] ?? ""}
                        onChange={(e) => setEdits({ ...edits, [r.id]: e.target.value })}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!edits[r.id] || save.isPending}
                        onClick={() =>
                          save.mutate({ id: r.id, units: Number(edits[r.id]) }, {
                            onSuccess: () => setEdits({ ...edits, [r.id]: "" }),
                          })
                        }
                      >
                        Save
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
      {(data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">No inventory recorded yet.</p>
      )}
    </div>
  );
}
