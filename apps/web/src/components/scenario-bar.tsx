import { CloudFog, Loader2, Sun, Wind, PlayCircle } from "lucide-react";
import type { Scenario } from "@/lib/api";
import { Button, Card } from "./ui";

const SCENARIOS: { id: Scenario; label: string; hint: string; icon: typeof Sun }[] = [
  { id: "good-day", label: "Good Day", hint: "Mild cold, clean air", icon: Sun },
  { id: "bad-day", label: "Bad Day", hint: "Cold wave + dense fog", icon: CloudFog },
  { id: "aqi-spike", label: "AQI Spike", hint: "Severe pollution", icon: Wind },
];

export function ScenarioBar({
  onReplay,
  pending,
}: {
  onReplay: (s: Scenario) => void;
  pending: Scenario | null;
}) {
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Scenario replay</h2>
        <p className="text-sm text-pretty">Replay a day of weather to watch the agents re-plan for the family.</p>
      </div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Replay scenario">
        {SCENARIOS.map(({ id, label, hint, icon: Icon }) => (
          <Button
            key={id}
            variant="outline"
            onClick={() => onReplay(id)}
            disabled={pending !== null}
            className="flex-col gap-0.5 px-3 py-2 sm:min-w-32"
            title={hint}
          >
            <span className="flex items-center gap-1.5">
              {pending === id ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Icon className="size-4 text-primary" aria-hidden="true" />
              )}
              {label}
            </span>
            <span className="hidden text-xs font-normal text-muted-foreground sm:block">{hint}</span>
          </Button>
        ))}
      </div>
    </Card>
  );
}

export function EmptyPlan({ onLoad, pending }: { onLoad: () => void; pending: boolean }) {
  return (
    <Card className="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted text-primary">
        <CloudFog className="size-7" aria-hidden="true" />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h2 className="font-serif text-2xl font-semibold text-balance">No family plan yet</h2>
        <p className="leading-relaxed text-muted-foreground text-pretty">
          Load the &ldquo;Bad Day&rdquo; scenario — a cold wave with dense fog — to see how Sardi Saathi plans
          outdoor windows, layers and alerts for everyone at home.
        </p>
      </div>
      <Button onClick={onLoad} disabled={pending} className="px-5 py-2.5 text-base">
        {pending ? (
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        ) : (
          <PlayCircle className="size-5" aria-hidden="true" />
        )}
        Load Bad Day
      </Button>
    </Card>
  );
}
