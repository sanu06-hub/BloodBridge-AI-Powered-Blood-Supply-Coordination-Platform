import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { askAssistant } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const SUGGESTIONS = [
  "Which blood types are critically low right now?",
  "Which open request should we handle first and why?",
  "Where can we transfer O- units from?",
];

export function AiAssistant() {
  const ask = useServerFn(askAssistant);
  const [question, setQuestion] = useState("");
  const [thread, setThread] = useState<{ q: string; a: string }[]>([]);

  const mutation = useMutation({
    mutationFn: (q: string) => ask({ data: { question: q } }),
    onSuccess: (res, q) => {
      setThread((t) => [...t, { q, a: res.answer }]);
      setQuestion("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 text-primary" /> BloodBridge AI
        </CardTitle>
        <CardDescription>Answers grounded in live requests and inventory.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <Button
              key={s}
              size="sm"
              variant="secondary"
              onClick={() => mutation.mutate(s)}
              disabled={mutation.isPending}
            >
              {s}
            </Button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) mutation.mutate(question.trim());
          }}
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about supply, matching or priorities…"
          />
          <Button type="submit" disabled={mutation.isPending || !question.trim()}>
            Ask
          </Button>
        </form>
        {mutation.isPending && <p className="text-sm text-muted-foreground">Analysing live data…</p>}
        <div className="space-y-3">
          {[...thread].reverse().map((t, i) => (
            <div key={i} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium">{t.q}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{t.a}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
