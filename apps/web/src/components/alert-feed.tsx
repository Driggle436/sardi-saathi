"use client";

import { useState } from "react";
import { BellRing, Check, CheckCircle2, Loader2, Megaphone, Phone, XCircle } from "lucide-react";
import type { Alert, PersonProfile } from "@shared/types";
import { statusStyles, timeLabel } from "@/lib/format";
import { Badge, Button, Card, CardHeader, SeverityBadge, cn } from "./ui";

type Action = "ack" | "escalate";

export function AlertFeed({
  alerts,
  members,
  onAction,
}: {
  alerts: Alert[];
  members: PersonProfile[];
  onAction: (id: string, action: Action) => Promise<void>;
}) {
  const sorted = [...alerts].sort((a, b) => {
    const aFinished = a.status === "ACKNOWLEDGED" || a.status === "RESOLVED";
    const bFinished = b.status === "ACKNOWLEDGED" || b.status === "RESOLVED";

    if (aFinished !== bFinished) return aFinished ? 1 : -1;

    const aTime = a.status === "ACKNOWLEDGED" ? (a.acknowledgedAt ?? a.createdAt) : a.createdAt;
    const bTime = b.status === "ACKNOWLEDGED" ? (b.acknowledgedAt ?? b.createdAt) : b.createdAt;
    return bTime.localeCompare(aTime);
  });
  const openCount = alerts.filter((a) => a.status === "OPEN").length;
  const nameOf = (id: string) => members.find((m) => m.personId === id)?.name ?? id;

  return (
    <Card aria-labelledby="alerts-title">
      <CardHeader
        id="alerts-title"
        icon={<BellRing className="size-5" aria-hidden="true" />}
        title="Alert feed"
        meta={
          <Badge className={openCount ? statusStyles.OPEN : "border-border bg-muted text-muted-foreground"}>
            {openCount} open
          </Badge>
        }
      />
      {sorted.length === 0 ? (
        <p className="p-5 text-sm text-muted-foreground">No alerts. The family is all clear.</p>
      ) : (
        <div
          className="max-h-[32rem] overflow-y-auto overscroll-contain"
          role="region"
          aria-label="Scrollable alert feed"
          tabIndex={0}
        >
          <ul className="flex flex-col divide-y divide-border">
            {sorted.map((a) => (
              <AlertItem key={a.alertId} alert={a} personName={nameOf(a.personId)} onAction={onAction} />
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function AlertItem({
  alert,
  personName,
  onAction,
}: {
  alert: Alert;
  personName: string;
  onAction: (id: string, action: Action) => Promise<void>;
}) {
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acknowledging, setAcknowledging] = useState(false);
  const [confirming, setConfirming] = useState<Action | null>(null);

  async function run(action: Action) {
    setConfirming(null);
    setPending(action);
    setError(null);

    if (action === "ack") setAcknowledging(true);

    try {
      if (action === "ack") await new Promise((resolve) => window.setTimeout(resolve, 280));
      await onAction(alert.alertId, action);
      if (action === "ack") setAcknowledging(false);
    } catch (err) {
      setAcknowledging(false);
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setPending(null);
    }
  }

  const closed = alert.status === "RESOLVED";
  // Render the line on its own; drop any legacy "Emergency: call " prefix from older stored alerts.
  const emergencyText = alert.emergencyLine?.replace(/^\s*emergency:\s*call\s+/i, "").trim();

  return (
    <li
      className={cn(
        "flex max-h-[40rem] flex-col gap-3 overflow-hidden p-4 transition-[max-height,opacity,padding,gap] duration-300 ease-out sm:p-5",
        acknowledging && "pointer-events-none max-h-0 gap-0 p-0 opacity-0",
      )}
      aria-busy={acknowledging}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge label={alert.severityLabel} />
        <Badge className={statusStyles[alert.status]}>{alert.status}</Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          {personName} · {timeLabel(alert.createdAt)}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="font-bold leading-snug text-balance">{alert.title}</h3>
        <p className="text-sm leading-relaxed text-pretty">{alert.message}</p>
        <p className="text-sm leading-relaxed">
          <span className="font-semibold">Do now: </span>
          {alert.suggestedAction}
        </p>
      </div>

      {emergencyText && (
        <a
          href="tel:112"
          aria-label={`${emergencyText} Tap to call 112.`}
          className="flex min-w-0 items-center gap-3 rounded-lg border-2 border-sev-critical bg-sev-critical-soft p-3 text-sev-critical"
        >
          <span className="flex shrink-0 items-center gap-1 rounded-md bg-sev-critical px-1.5 py-0.5 text-xs font-extrabold text-primary-foreground">
            <Phone className="size-3.5" aria-hidden="true" />
            112
          </span>
          <span className="min-w-0 text-base font-extrabold leading-snug [overflow-wrap:anywhere]">{emergencyText}</span>
        </a>
      )}

      {alert.deliveryAttempts.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Delivery</p>
          <ol className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
            {alert.deliveryAttempts.map((d, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-xs">
                {d.status === "SENT" ? (
                  <CheckCircle2 className="size-4 text-sev-normal" aria-hidden="true" />
                ) : (
                  <XCircle className="size-4 text-sev-critical" aria-hidden="true" />
                )}
                <span className="font-bold">{d.channel.replace("_", " ")}</span>
                <span className={d.status === "SENT" ? "font-semibold text-sev-normal" : "font-semibold text-sev-critical"}>
                  {d.status}
                </span>
                <span className="text-muted-foreground">{timeLabel(d.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {confirming ? (
        <div
          role="alertdialog"
          aria-label={`Confirm ${confirming === "ack" ? "acknowledgement" : "escalation"}`}
          className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3"
        >
          <p className="text-sm font-semibold">
            {confirming === "ack"
              ? "Acknowledge this alert?"
              : "Escalate this alert to the backup contact?"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={confirming === "ack" ? "outline" : "danger"}
              onClick={() => void run(confirming)}
              disabled={pending !== null}
            >
              {pending === confirming ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : confirming === "ack" ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Megaphone className="size-4" aria-hidden="true" />
              )}
              Confirm {confirming === "ack" ? "acknowledgement" : "escalation"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setConfirming(null)}
              disabled={pending !== null}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => setConfirming("ack")}
          disabled={pending !== null || alert.status !== "OPEN"}
        >
          {pending === "ack" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
          Acknowledge
        </Button>
        <Button
          variant="danger"
          onClick={() => setConfirming("escalate")}
          disabled={pending !== null || alert.status === "ESCALATED" || closed}
        >
          {pending === "escalate" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Megaphone className="size-4" aria-hidden="true" />
          )}
          Escalate
        </Button>
      </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-sev-critical">
          {error}
        </p>
      )}
    </li>
  );
}
