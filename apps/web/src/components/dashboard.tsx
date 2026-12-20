"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { AlertTriangle, Loader2, Users } from "lucide-react";
import type { DashboardResponse, DemoConfig, Household } from "@shared/types";
import { API_URL, api, type CheckInRequest, type Scenario } from "@/lib/api";
import { mergeAlerts } from "@/lib/format";
import { TopBar, SafeModeBanner } from "./top-bar";
import { EmptyPlan, ScenarioBar } from "./scenario-bar";
import { CoordinatorCard } from "./coordinator-card";
import { HourlyStrip } from "./hourly-strip";
import { MemberCard } from "./member-card";
import { CheckInPanel } from "./checkin-panel";
import { AlertFeed } from "./alert-feed";
import { AuditAdminPanel } from "./audit-admin-panel";
import { Button, Card } from "./ui";

const EMPTY: DashboardResponse = {
  household: null,
  snapshot: null,
  plan: null,
  alerts: [],
  audit: [],
  config: { failLlm: false, failDelivery: false },
};

export function Dashboard({
  activeHousehold,
  activePersonId,
  onSwitchFamily,
}: {
  activeHousehold: Household | null;
  activePersonId: string | null;
  onSwitchFamily: () => void;
}) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<DashboardResponse>(
    API_URL && activeHousehold ? ["dashboard", activeHousehold.householdId] : null,
    api.getDashboard,
    { revalidateOnFocus: false },
  );
  const [replaying, setReplaying] = useState<Scenario | null>(null);
  const [replayError, setReplayError] = useState<string | null>(null);

  useEffect(() => {
    if (activeHousehold) void mutate();
  }, [activeHousehold, mutate]);

  const state = data ?? EMPTY;
  const household = data?.household ?? activeHousehold;
  const { snapshot, plan, alerts, audit, config } = state;
  const members = household?.members ?? [];
  const activeMember =
    members.find((member) => member.personId === activePersonId) ??
    members.find((member) => member.role === "elder") ??
    members[0] ??
    null;
  const checkInLanguage =
    activeMember?.preferences?.language === "hindi"
      ? "hi"
      : activeMember?.preferences?.language === "hinglish"
        ? "hinglish"
        : activeMember?.preferences?.language === "english"
          ? "en"
          : activeMember?.preferredLanguage;

  async function handleReplay(scenario: Scenario) {
    setReplaying(scenario);
    setReplayError(null);
    try {
      const res = await api.replay(scenario);
      await mutate(
        (prev) => ({
          ...(prev ?? EMPTY),
          household: res.household,
          snapshot: res.snapshot,
          plan: res.plan,
          alerts: mergeAlerts(prev?.alerts ?? [], res.alerts),
        }),
        { revalidate: true },
      );
    } catch (err) {
      setReplayError(err instanceof Error ? err.message : "Replay failed");
    } finally {
      setReplaying(null);
    }
  }

  async function handleCheckIn(body: CheckInRequest) {
    const res = await api.checkIn(body);
    await mutate(
      (prev) => ({
        ...(prev ?? EMPTY),
        plan: res.plan,
        alerts: mergeAlerts(prev?.alerts ?? [], res.alerts),
      }),
      { revalidate: true },
    );
    return res.signal;
  }

  async function handleAlertAction(id: string, action: "ack" | "escalate") {
    const { alert } = action === "ack" ? await api.ackAlert(id) : await api.escalateAlert(id);
    await mutate(
      (prev) => ({ ...(prev ?? EMPTY), alerts: mergeAlerts(prev?.alerts ?? [], [alert]) }),
      { revalidate: true },
    );
  }

  async function handleConfig(patch: Partial<DemoConfig>) {
    const res = await api.updateConfig(patch);
    await mutate((prev) => ({ ...(prev ?? EMPTY), config: res.config }), { revalidate: true });
  }

  return (
    <>
      <TopBar
        household={household}
        snapshot={snapshot}
        activeMember={activeMember}
        onRefresh={() => void mutate()}
        onSwitchFamily={onSwitchFamily}
        refreshing={isValidating}
      />
      {plan && <SafeModeBanner plan={plan} />}

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
        <aside
          aria-label="Safety information"
          className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
        >
          <span className="font-semibold text-foreground">Safety note:</span>{" "}
          This app offers general winter-safety guidance, not medical advice or emergency care. For urgent symptoms,
          contact local emergency services or a healthcare professional.
        </aside>

        {!API_URL ? (
          <ConfigNotice />
        ) : (
          <>
            <ScenarioBar onReplay={handleReplay} pending={replaying} />

            {(error || replayError) && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-sev-critical/30 bg-sev-critical-soft p-4 text-sev-critical"
              >
                <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <div className="flex-1 text-sm">
                  <p className="font-bold">Something went wrong</p>
                  <p>{replayError ?? (error instanceof Error ? error.message : "Could not reach the API.")}</p>
                </div>
                <Button
                  variant="outline"
                  disabled={isValidating}
                  onClick={() => {
                    setReplayError(null);
                    void mutate();
                  }}
                >
                  Retry
                </Button>
              </div>
            )}

            {isLoading ? (
              <Card className="flex items-center justify-center gap-2 p-12 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" aria-hidden="true" /> Loading family dashboard…
              </Card>
            ) : (
              <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
                  {plan ? (
                    <CoordinatorCard plan={plan} />
                  ) : (
                    <EmptyPlan onLoad={() => handleReplay("bad-day")} pending={replaying !== null} />
                  )}
                  {snapshot && snapshot.hourly.length > 0 && <HourlyStrip snapshot={snapshot} plan={plan} />}
                </div>

                <div className="flex min-w-0 flex-col gap-5">
                  <CheckInPanel
                    key={`${household?.householdId ?? "none"}:${activeMember?.personId ?? "none"}:${checkInLanguage ?? "default"}`}
                    members={members}
                    defaultPersonId={activeMember?.personId}
                    defaultLanguage={checkInLanguage}
                    onSubmit={handleCheckIn}
                  />
                  <AlertFeed alerts={alerts} members={members} onAction={handleAlertAction} />
                </div>

                {members.length > 0 && (
                  <div className="min-w-0 lg:col-span-3">
                    <section aria-labelledby="family-title" className="flex flex-col gap-3">
                      <h2 id="family-title" className="flex items-center gap-2 font-serif text-lg font-semibold">
                        <Users className="size-5 text-primary" aria-hidden="true" /> Family plans
                      </h2>
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {members.map((m) => (
                          <MemberCard
                            key={`${m.personId}:${m.preferences?.clothingStyle ?? "casual"}`}
                            member={m}
                            defaultStyle={m.preferences?.clothingStyle}
                            plan={plan?.memberPlans.find((p) => p.personId === m.personId)}
                          />
                        ))}
                      </div>
                    </section>
                  </div>
                )}

                <div className="min-w-0 lg:col-span-3">
                  <AuditAdminPanel audit={audit} config={config} onConfigChange={handleConfig} />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}

function ConfigNotice() {
  return (
    <Card className="flex flex-col gap-2 p-6">
      <h2 className="font-serif text-xl font-semibold">Connect the Sardi Saathi API</h2>
      <p className="leading-relaxed text-muted-foreground">
        Set <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground">NEXT_PUBLIC_API_URL</code>{" "}
        to your deployed API Gateway base URL (no trailing slash) in the project&apos;s environment variables, then
        reload this page.
      </p>
    </Card>
  );
}
