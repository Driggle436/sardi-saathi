import type { Alert, HouseholdPlan, SeverityLabel } from "@shared/types";

export type Verdict = HouseholdPlan["memberPlans"][number]["verdict"];

export function hourLabel(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function windowLabel(
  window: { startHour: number; endHour: number } | null | undefined,
  emptyLabel: string,
) {
  if (!window) return emptyLabel;
  return `${hourLabel(window.startHour)}–${hourLabel(window.endHour)}`;
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });
}

export const severityStyles: Record<SeverityLabel, string> = {
  NORMAL: "bg-sev-normal-soft text-sev-normal border-sev-normal/30",
  INFO: "bg-sev-info-soft text-sev-info border-sev-info/30",
  WARNING: "bg-sev-warning-soft text-sev-warning border-sev-warning/30",
  URGENT: "bg-sev-urgent-soft text-sev-urgent border-sev-urgent/30",
  CRITICAL: "bg-sev-critical-soft text-sev-critical border-sev-critical/30",
};

export const severityBar: Record<SeverityLabel, string> = {
  NORMAL: "bg-sev-normal",
  INFO: "bg-sev-info",
  WARNING: "bg-sev-warning",
  URGENT: "bg-sev-urgent",
  CRITICAL: "bg-sev-critical",
};

export const verdictSeverity: Record<Verdict, SeverityLabel> = {
  GO: "NORMAL",
  MASK: "WARNING",
  DELAY: "INFO",
  STAY_IN: "CRITICAL",
};

export const verdictLabel: Record<Verdict, string> = {
  GO: "Go",
  MASK: "Mask up",
  DELAY: "Delay",
  STAY_IN: "Stay in",
};

export const statusStyles: Record<Alert["status"], string> = {
  OPEN: "bg-foreground text-background border-foreground",
  ACKNOWLEDGED: "bg-muted text-muted-foreground border-border",
  ESCALATED: "bg-sev-urgent-soft text-sev-urgent border-sev-urgent/30",
  RESOLVED: "bg-sev-normal-soft text-sev-normal border-sev-normal/30",
};

export function aqiSeverity(aqi: number): SeverityLabel {
  if (aqi <= 50) return "NORMAL";
  if (aqi <= 100) return "INFO";
  if (aqi <= 200) return "WARNING";
  if (aqi <= 300) return "URGENT";
  return "CRITICAL";
}

export function feelsLikeSeverity(c: number): SeverityLabel {
  if (c >= 15) return "NORMAL";
  if (c >= 10) return "INFO";
  if (c >= 6) return "WARNING";
  if (c >= 3) return "URGENT";
  return "CRITICAL";
}

export function mergeAlerts(existing: Alert[], incoming: Alert[]) {
  const map = new Map(existing.map((a) => [a.alertId, a]));
  for (const a of incoming) map.set(a.alertId, a);
  return [...map.values()];
}
