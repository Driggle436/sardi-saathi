import { Clock, MapPin, RefreshCw, ShieldAlert, Snowflake } from "lucide-react";
import type { EnvironmentSnapshot, Household, HouseholdPlan, Member } from "@shared/types";
import { Badge, cn } from "./ui";

export function TopBar({
  household,
  snapshot,
  activeMember,
  onRefresh,
  onSwitchFamily,
  refreshing,
}: {
  household: Household | null;
  snapshot: EnvironmentSnapshot | null;
  activeMember: Member | null;
  onRefresh: () => void;
  onSwitchFamily: () => void;
  refreshing: boolean;
}) {
  const source = snapshot?.source;
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Snowflake className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-semibold leading-tight tracking-tight">Sardi Saathi</h1>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3" aria-hidden="true" />
              {household ? `${household.city} · ${household.householdId}` : "Winter wellness companion"}
            </p>
            {activeMember && (
              <p className="text-xs font-semibold text-foreground">Member: {activeMember.name}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {source && (
            <Badge
              className={cn(
                source === "DEMO"
                  ? "border-accent bg-accent px-2.5 py-1 text-sm text-accent-foreground"
                  : "border-sev-normal/30 bg-sev-normal-soft text-sev-normal",
              )}
            >
              <span className="sr-only">Data source: </span>
              {source === "DEMO" ? "DEMO DATA" : "LIVE"}
            </Badge>
          )}
          {snapshot && (
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              {snapshot.dataAgeMinutes} min old
              <span className="hidden sm:inline">· {snapshot.provider}</span>
            </span>
          )}
          <button
            type="button"
            onClick={onSwitchFamily}
            className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted sm:text-sm"
          >
            Switch Family / Member
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted"
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

export function SafeModeBanner({ plan }: { plan: HouseholdPlan }) {
  if (!plan.safeMode) return null;
  return (
    <div role="alert" className="border-b-2 border-sev-critical bg-sev-critical text-primary-foreground">
      <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-3 sm:px-6">
        <ShieldAlert className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-bold uppercase tracking-wide">Safe Mode active</p>
          <p className="text-sm leading-relaxed">
            {plan.safeModeReason ??
              "AI coordinator unavailable — deterministic safety rules are driving this plan."}
          </p>
        </div>
      </div>
    </div>
  );
}
