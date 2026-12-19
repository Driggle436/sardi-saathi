"use client";

import { useState } from "react";
import { HelpCircle, Loader2, MessageCircleHeart, Send, Sparkles } from "lucide-react";
import type { CheckInSignal, Language, Member } from "@shared/types";
import type { CheckInRequest } from "@/lib/api";
import { severityStyles } from "@/lib/format";
import { Badge, Button, Card, CardHeader, cn } from "./ui";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "hinglish", label: "Hinglish" },
];

const SAMPLE = "Thoda sar dard hai aur band kamre me heater chal raha hai";

const fieldClass =
  "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function CheckInPanel({
  members,
  onSubmit,
  defaultPersonId,
  defaultLanguage,
}: {
  members: Member[];
  onSubmit: (body: CheckInRequest) => Promise<CheckInSignal>;
  defaultPersonId?: string;
  defaultLanguage?: Language;
}) {
  const defaultMember =
    members.find((m) => m.personId === defaultPersonId) ??
    members.find((m) => m.personId === "elder-1") ??
    members.find((m) => m.role === "elder") ??
    members[0];

  const [personId, setPersonId] = useState(defaultMember?.personId ?? "");
  const [language, setLanguage] = useState<Language>(defaultLanguage ?? memberLanguage(defaultMember) ?? "hinglish");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signal, setSignal] = useState<CheckInSignal | null>(null);
  const [submittedContext, setSubmittedContext] = useState<string | null>(null);

  const currentContext = JSON.stringify({ personId, language, text: text.trim() });
  const alreadySubmitted = submittedContext === currentContext;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || pending || alreadySubmitted) return;
    setPending(true);
    setError(null);
    try {
      const submittedText = text.trim();
      const result = await onSubmit({ personId: personId || undefined, text: submittedText, language });
      setSignal(result);
      setSubmittedContext(JSON.stringify({ personId, language, text: submittedText }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-in failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card aria-labelledby="checkin-title">
      <CardHeader
        id="checkin-title"
        icon={<MessageCircleHeart className="size-5" aria-hidden="true" />}
        title="Elder check-in"
        meta={<span className="text-xs text-muted-foreground">Simulator</span>}
      />
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Member
            <select
              value={personId}
              onChange={(e) => {
                const next = e.target.value;
                setPersonId(next);
                const preferred = memberLanguage(members.find((m) => m.personId === next));
                if (preferred) setLanguage(preferred);
              }}
              className={fieldClass}
            >
              {members.length === 0 && <option value="">Default</option>}
              {members.map((m) => (
                <option key={m.personId} value={m.personId}>
                  {m.name} ({m.personId})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Language
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className={fieldClass}
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <label htmlFor="checkin-text" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Message
            </label>
            <button
              type="button"
              onClick={() => {
                setText(SAMPLE);
                setLanguage("hinglish");
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <Sparkles className="size-3.5" aria-hidden="true" /> Use sample
            </button>
          </div>
          <textarea
            id="checkin-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="How are you feeling today?"
            className={cn(fieldClass, "resize-none leading-relaxed")}
          />
        </div>

        <Button type="submit" disabled={pending || !text.trim() || alreadySubmitted}>
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : alreadySubmitted ? (
            <Send className="size-4" aria-hidden="true" />
          ) : (
            <Send className="size-4" aria-hidden="true" />
          )}
          {pending ? "Sending…" : alreadySubmitted ? "Check-in sent" : "Send check-in"}
        </Button>

        {error && (
          <p role="alert" className="rounded-lg border border-sev-critical/30 bg-sev-critical-soft p-3 text-sm text-sev-critical">
            {error}
          </p>
        )}

        {signal && <SignalResult signal={signal} />}
      </form>
    </Card>
  );
}

function memberLanguage(member: Member | undefined): Language | undefined {
  const preferences = member?.preferences;
  if (preferences?.language === "english") return "en";
  if (preferences?.language === "hindi") return "hi";
  if (preferences?.language === "hinglish") return "hinglish";
  return member?.preferredLanguage;
}

function SignalResult({ signal }: { signal: CheckInSignal }) {
  const flags: { on: boolean; label: string; style: string }[] = [
    { on: signal.redFlagTriggered, label: "Red flag", style: severityStyles.CRITICAL },
    { on: signal.heaterInClosedRoom, label: "Heater in closed room", style: severityStyles.URGENT },
    { on: signal.missedMeds, label: "Missed meds", style: severityStyles.WARNING },
    { on: signal.negated, label: "Negated", style: severityStyles.INFO },
    { on: signal.ambiguous, label: "Ambiguous", style: severityStyles.WARNING },
  ];
  const active = flags.filter((f) => f.on);

  return (
    <div aria-live="polite" className="flex flex-col gap-3 rounded-lg border border-border bg-muted/60 p-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Summary for parents</p>
        <p className="text-sm leading-relaxed text-pretty">{signal.parentSummary}</p>
      </div>

      {signal.clarifyingQuestion && (
        <p className="flex items-start gap-2 rounded-md bg-card p-2 text-sm leading-relaxed">
          <HelpCircle className="mt-0.5 size-4 shrink-0 text-sev-info" aria-hidden="true" />
          <span>
            <span className="font-semibold">Follow-up: </span>
            {signal.clarifyingQuestion}
          </span>
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Symptoms</p>
        <div className="flex flex-wrap gap-1">
          {signal.symptoms.length ? (
            signal.symptoms.map((s) => (
              <Badge key={s} className="border-border bg-card text-foreground normal-case">
                {s}
              </Badge>
            ))
          ) : (
            <span className="text-sm text-muted-foreground">None detected</span>
          )}
        </div>
      </div>

      {active.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {active.map((f) => (
            <Badge key={f.label} className={f.style}>
              {f.label}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
