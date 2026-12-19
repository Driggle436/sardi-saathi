"use client";

import { useState } from "react";
import { Clock, Home, Shirt, User } from "lucide-react";
import type { HouseholdPlan, PersonProfile, StyleMode } from "@shared/types";
import { hourLabel, verdictLabel, verdictSeverity, windowLabel } from "@/lib/format";
import { Badge, Card, SeverityBadge, cn } from "./ui";

type MemberPlan = HouseholdPlan["memberPlans"][number];

const MODES: StyleMode[] = ["casual", "formal", "active"];

export function MemberCard({
  member,
  plan,
  defaultStyle,
}: {
  member: PersonProfile;
  plan?: MemberPlan;
  defaultStyle?: StyleMode;
}) {
  const [mode, setMode] = useState<StyleMode>(defaultStyle ?? "casual");
  const layer = plan?.layers[mode];
  const tabBase = `layers-${member.personId}`;

  return (
    <Card as="article" className="flex flex-col" aria-labelledby={`${tabBase}-name`}>
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-muted text-primary">
            <User className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h3 id={`${tabBase}-name`} className="font-serif text-lg font-semibold leading-tight">
              {member.name}
            </h3>
            <p className="text-xs capitalize text-muted-foreground">
              {member.role} · {member.age} yrs
            </p>
          </div>
        </div>
        {plan && (
          <SeverityBadge label={verdictSeverity[plan.verdict]}>{verdictLabel[plan.verdict]}</SeverityBadge>
        )}
      </div>

      {member.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 px-4">
          {member.tags.map((t) => (
            <Badge key={t} className="border-border bg-muted text-muted-foreground normal-case">
              {t}
            </Badge>
          ))}
        </div>
      )}

      {!plan ? (
        <p className="p-4 text-sm text-muted-foreground">No plan for this member yet.</p>
      ) : (
        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="size-4 text-primary" aria-hidden="true" />
            <span className="font-semibold">Outdoor:</span>
            <span className="font-bold">{windowLabel(plan.outdoorWindow, "Not advised today")}</span>
          </div>
          <p className="text-sm leading-relaxed text-pretty">{plan.reason}</p>
          {plan.indoorAlternative && (
            <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm leading-relaxed">
              <Home className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="font-semibold">Indoors instead: </span>
                {plan.indoorAlternative}
              </span>
            </p>
          )}

          <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Shirt className="size-4" aria-hidden="true" /> Layer up
              </span>
              <div role="tablist" aria-label={`Layer style for ${member.name}`} className="flex rounded-lg bg-muted p-0.5">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    id={`${tabBase}-tab-${m}`}
                    aria-selected={mode === m}
                    aria-controls={`${tabBase}-panel`}
                    onClick={() => setMode(m)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition",
                      mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div id={`${tabBase}-panel`} role="tabpanel" aria-labelledby={`${tabBase}-tab-${mode}`}>
              {layer ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                  <dt className="font-semibold text-muted-foreground">Base</dt>
                  <dd>{layer.base}</dd>
                  <dt className="font-semibold text-muted-foreground">Mid</dt>
                  <dd>{layer.mid}</dd>
                  <dt className="font-semibold text-muted-foreground">Outer</dt>
                  <dd>{layer.outer}</dd>
                  <dt className="font-semibold text-muted-foreground">Extras</dt>
                  <dd className="flex flex-wrap gap-1">
                    {layer.accessories.length ? (
                      layer.accessories.map((a) => (
                        <span key={a} className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                          {a}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </dd>
                  <dt className="font-semibold text-muted-foreground">Peel off</dt>
                  <dd className="font-bold">{hourLabel(layer.peelOffHour)}</dd>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">No {mode} layering plan.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
