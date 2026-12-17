import { BrainCircuit, CheckCircle2, DoorClosed, DoorOpen, RotateCw } from "lucide-react";
import type { HouseholdPlan } from "@shared/types";
import { timeLabel, windowLabel } from "@/lib/format";
import { Badge, Card, CardHeader } from "./ui";

export function CoordinatorCard({ plan }: { plan: HouseholdPlan }) {
  const vent = plan.ventilationWindow;
  return (
    <Card aria-labelledby="coordinator-title" className="min-w-0 max-w-full">
      <CardHeader
        id="coordinator-title"
        icon={<BrainCircuit className="size-5" aria-hidden="true" />}
        title="Coordinator summary"
        meta={
          <>
            <Badge className="shrink-0 whitespace-nowrap border-primary/30 bg-primary text-primary-foreground">Plan v{plan.version}</Badge>
            <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{timeLabel(plan.generatedAt)}</span>
          </>
        }
      />
      <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-5">
        <p className="min-w-0 text-lg leading-relaxed text-pretty [overflow-wrap:anywhere]">{plan.summary}</p>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 items-start gap-3 rounded-lg bg-muted p-3">
            {vent ? (
              <DoorOpen className="mt-0.5 size-5 shrink-0 text-sev-normal" aria-hidden="true" />
            ) : (
              <DoorClosed className="mt-0.5 size-5 shrink-0 text-sev-critical" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Ventilation window</p>
              <p className="text-base font-bold [overflow-wrap:anywhere]">{windowLabel(vent, "Keep closed")}</p>
            </div>
          </div>
          {plan.replanReason && (
            <div className="flex min-w-0 items-start gap-3 rounded-lg bg-muted p-3">
              <RotateCw className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Why re-planned</p>
                <p className="text-sm leading-relaxed [overflow-wrap:anywhere]">{plan.replanReason}</p>
              </div>
            </div>
          )}
        </div>

        {plan.conflictsResolved.length > 0 && (
          <div className="min-w-0">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground [overflow-wrap:anywhere]">
              Conflicts resolved ({plan.conflictsResolved.length})
            </h3>
            <ul className="flex flex-col gap-2">
              {plan.conflictsResolved.map((c, i) => (
                <li key={i} className="flex min-w-0 items-start gap-2 text-sm leading-relaxed">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-sev-normal" aria-hidden="true" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{c}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
