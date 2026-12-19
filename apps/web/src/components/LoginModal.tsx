"use client";

import { useState } from "react";
import { ArrowLeft, Loader2, Snowflake, Users } from "lucide-react";
import type { Household, Member, MemberPreferences } from "@shared/types";
import { api, HOUSEHOLD_ID } from "@/lib/api";
import { Button, cn } from "./ui";

const fieldClass =
  "w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";

const DEFAULT_PREFERENCES: MemberPreferences = {
  language: "english",
  sensitivity: "normal",
  clothingStyle: "casual",
};

function preferencesFor(member: Member): MemberPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...member.preferences,
    language: member.preferences?.language ??
      (member.preferredLanguage === "hi"
        ? "hindi"
        : member.preferredLanguage === "hinglish"
          ? "hinglish"
          : "english"),
  };
}

export function LoginModal({
  open,
  initialHouseholdId = "",
  onComplete,
}: {
  open: boolean;
  initialHouseholdId?: string;
  onComplete: (household: Household, member: Member) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [householdId, setHouseholdId] = useState(initialHouseholdId);
  const [createHousehold, setCreateHousehold] = useState(false);
  const [name, setName] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [preferences, setPreferences] = useState<MemberPreferences>(DEFAULT_PREFERENCES);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) return null;

  const selectedMember = household?.members.find((member) => member.personId === selectedMemberId) ?? null;

  async function loadHousehold(id: string, create = createHousehold) {
    setPending(true);
    setError(null);
    try {
      const result = await api.loginHousehold({
        householdId: id,
        create,
        ...(create && name.trim() ? { name: name.trim() } : {}),
      });
      setHousehold(result.household);
      setHouseholdId(result.household.householdId);
      const firstMember =
        result.household.members.find((member) => member.role === "elder") ?? result.household.members[0];
      if (!firstMember) {
        setError("This household has no members yet.");
        return;
      }
      setSelectedMemberId(firstMember.personId);
      setPreferences(preferencesFor(firstMember));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this household.");
    } finally {
      setPending(false);
    }
  }

  async function continueAsDemo() {
    setPending(true);
    setError(null);
    try {
      const result = await api.loginHousehold({ householdId: HOUSEHOLD_ID });
      const member =
        result.household.members.find((item) => item.personId === "elder-1") ??
        result.household.members.find((item) => item.role === "elder") ??
        result.household.members[0];
      if (!member) {
        setError("The demo household has no members yet.");
        return;
      }
      localStorage.setItem("sardi_household_id", result.household.householdId);
      localStorage.setItem("sardi_person_id", member.personId);
      onComplete(result.household, member);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the demo household.");
    } finally {
      setPending(false);
    }
  }

  async function saveAndContinue() {
    if (!household || !selectedMember) return;
    setPending(true);
    setError(null);
    try {
      const result = await api.updatePreferences(
        { personId: selectedMember.personId, preferences },
        household.householdId,
      );
      localStorage.setItem("sardi_household_id", result.household.householdId);
      localStorage.setItem("sardi_person_id", result.member.personId);
      onComplete(result.household, result.member);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save member preferences.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Snowflake className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary">Sardi Saathi</p>
              <h2 id="login-modal-title" className="font-serif text-xl font-semibold">
                {step === 1 ? "Welcome to your family space" : "Choose a member"}
              </h2>
            </div>
          </div>
          {step === 2 && (
            <Button
              variant="ghost"
              className="shrink-0"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden="true" /> Back
            </Button>
          )}
        </header>

        <div className="overflow-y-auto px-5 py-5 sm:px-6">
          {step === 1 ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void loadHousehold(householdId);
              }}
            >
              <p className="text-sm leading-relaxed text-muted-foreground">
                Enter your Household ID to continue, or create a new family space.
              </p>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Household ID
                <input
                  autoFocus
                  value={householdId}
                  onChange={(event) => setHouseholdId(event.target.value)}
                  placeholder="e.g. sharma-family"
                  className={fieldClass}
                  required
                />
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-border bg-muted/50 p-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={createHousehold}
                  onChange={(event) => setCreateHousehold(event.target.checked)}
                  className="size-4 accent-primary"
                />
                Create new household
              </label>

              {createHousehold && (
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                  Your name <span className="font-normal text-muted-foreground">(optional)</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Name for the parent member"
                    className={fieldClass}
                  />
                </label>
              )}

              {error && (
                <p role="alert" className="rounded-lg border border-sev-critical/30 bg-sev-critical-soft p-3 text-sm text-sev-critical">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={pending || !householdId.trim()} className="w-full py-2.5">
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Users className="size-4" aria-hidden="true" />}
                {pending ? "Loading household…" : createHousehold ? "Create household" : "Continue"}
              </Button>

              <div className="relative py-1 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground before:absolute before:left-0 before:right-0 before:top-1/2 before:border-t before:border-border before:content-['']">
                <span className="relative bg-card px-3">or use a demo</span>
              </div>

              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setHouseholdId("demo-sharma-family");
                  setCreateHousehold(false);
                  void loadHousehold("demo-sharma-family", false);
                }}
                className="w-full py-2.5"
              >
                Use Demo Family (demo-sharma-family)
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <p className="text-sm text-muted-foreground">
                  Household <span className="font-semibold text-foreground">{household?.householdId}</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Select who you are, then choose their saved defaults.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {household?.members.map((member) => (
                  <button
                    key={member.personId}
                    type="button"
                    onClick={() => {
                      setSelectedMemberId(member.personId);
                      setPreferences(preferencesFor(member));
                      setError(null);
                    }}
                    aria-pressed={selectedMemberId === member.personId}
                    className={cn(
                      "rounded-xl border p-3 text-left transition hover:border-primary/50",
                      selectedMemberId === member.personId
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border bg-card",
                    )}
                  >
                    <span className="block font-semibold">{member.name}</span>
                    <span className="mt-0.5 block text-xs capitalize text-muted-foreground">
                      {member.role} · {member.age} years
                    </span>
                  </button>
                ))}
              </div>

              {selectedMember && (
                <div className="grid gap-3 rounded-xl border border-border bg-muted/40 p-4 sm:grid-cols-3">
                  <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Language
                    <select
                      value={preferences.language}
                      onChange={(event) =>
                        setPreferences((current) => ({
                          ...current,
                          language: event.target.value as MemberPreferences["language"],
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="english">English</option>
                      <option value="hindi">Hindi</option>
                      <option value="hinglish">Hinglish</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Alert sensitivity
                    <select
                      value={preferences.sensitivity}
                      onChange={(event) =>
                        setPreferences((current) => ({
                          ...current,
                          sensitivity: event.target.value as MemberPreferences["sensitivity"],
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Layer up style
                    <select
                      value={preferences.clothingStyle}
                      onChange={(event) =>
                        setPreferences((current) => ({
                          ...current,
                          clothingStyle: event.target.value as MemberPreferences["clothingStyle"],
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="casual">Casual</option>
                      <option value="formal">Formal</option>
                      <option value="active">Active</option>
                    </select>
                  </label>
                </div>
              )}

              {error && (
                <p role="alert" className="rounded-lg border border-sev-critical/30 bg-sev-critical-soft p-3 text-sm text-sev-critical">
                  {error}
                </p>
              )}

              <Button onClick={() => void saveAndContinue()} disabled={pending || !selectedMember} className="w-full py-2.5">
                {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {pending ? "Saving preferences…" : "Save & Continue"}
              </Button>
            </div>
          )}
        </div>

        <footer className="border-t border-border bg-muted/30 px-5 py-3 text-center sm:px-6">
          <button
            type="button"
            disabled={pending}
            onClick={() => void continueAsDemo()}
            className="text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
          >
            Continue into demo family
          </button>
        </footer>
      </section>
    </div>
  );
}
