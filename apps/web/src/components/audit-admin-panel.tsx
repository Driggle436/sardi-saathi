"use client";

import { useState } from "react";
import { ChevronDown, ListTree, Loader2, Settings2 } from "lucide-react";
import type { AuditEvent, DemoConfig } from "@shared/types";
import { timeLabel } from "@/lib/format";
import { Badge, Card, cn } from "./ui";

type Tab = "audit" | "admin";

export function AuditAdminPanel({
  audit,
  config,
  onConfigChange,
}: {
  audit: AuditEvent[];
  config: DemoConfig;
  onConfigChange: (patch: Partial<DemoConfig>) => Promise<void>;
}) {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<Tab>("admin");

  return (
    <Card aria-labelledby="audit-admin-title">
      <h2 id="audit-admin-title">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="audit-admin-body"
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left sm:px-5"
        >
          <span className="flex items-center gap-2 font-serif text-lg font-semibold">
            <ListTree className="size-5 text-primary" aria-hidden="true" />
            Audit trace & demo admin
          </span>
          <span className="flex items-center gap-2">
            {(config.failLlm || config.failDelivery) && (
              <Badge className="border-sev-critical/30 bg-sev-critical-soft text-sev-critical">Faults on</Badge>
            )}
            <ChevronDown className={cn("size-5 transition", open && "rotate-180")} aria-hidden="true" />
          </span>
        </button>
      </h2>

      {open && (
        <div id="audit-admin-body" className="border-t border-border">
          <div role="tablist" aria-label="Audit and admin" className="flex gap-1 border-b border-border px-4 sm:px-5">
            {(
              [
                { id: "admin", label: "Demo admin", icon: Settings2 },
                { id: "audit", label: `Audit trace (${audit.length})`, icon: ListTree },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                onClick={() => setTab(id)}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold",
                  tab === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {tab === "admin" ? (
            <div id="panel-admin" role="tabpanel" aria-labelledby="tab-admin" className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
              <ToggleRow
                label="Fail LLM"
                description="Force the AI coordinator to fail so the plan falls back to Safe Mode rules."
                checked={config.failLlm}
                onChange={(v) => onConfigChange({ failLlm: v })}
              />
              <ToggleRow
                label="Fail delivery"
                description="Make primary email delivery fail so you can watch escalation to the backup contact."
                checked={config.failDelivery}
                onChange={(v) => onConfigChange({ failDelivery: v })}
              />
              <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
                Toggle a fault, then replay a scenario or send a check-in to see the fallback live.
              </p>
            </div>
          ) : (
            <div id="panel-audit" role="tabpanel" aria-labelledby="tab-audit" className="max-h-96 overflow-y-auto">
              {audit.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No audit events yet.</p>
              ) : (
                <ol className="flex flex-col divide-y divide-border">
                  {[...audit]
                    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                    .map((e) => (
                      <li key={e.eventId} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:gap-3 sm:px-5">
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-28">
                          {timeLabel(e.timestamp)}
                        </span>
                        <Badge className="w-fit shrink-0 border-primary/20 bg-muted text-primary">{e.actor}</Badge>
                        <div className="min-w-0 text-sm">
                          <span className="font-mono text-xs font-bold">{e.action}</span>
                          <p className="leading-relaxed text-muted-foreground break-words">{e.detail}</p>
                        </div>
                      </li>
                    ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setPending(true);
    setError(null);
    try {
      await onChange(!checked);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 rounded-lg border p-3",
        checked ? "border-sev-critical/40 bg-sev-critical-soft" : "border-border bg-muted/50",
      )}
    >
      <div>
        <p className="font-bold">{label}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-sev-critical">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={toggle}
        disabled={pending}
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-60",
          checked ? "bg-sev-critical" : "bg-border",
        )}
      >
        <span
          className={cn(
            "flex size-5 items-center justify-center rounded-full bg-card shadow transition",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        >
          {pending && <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden="true" />}
        </span>
      </button>
    </div>
  );
}
