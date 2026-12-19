"use client";

import { useCallback, useEffect, useState } from "react";
import type { Household, Member } from "@shared/types";
import { Dashboard } from "@/components/dashboard";
import { LoginModal } from "@/components/LoginModal";
import { api } from "@/lib/api";

export default function Home() {
  const [activeHousehold, setActiveHousehold] = useState<Household | null>(null);
  const [activePersonId, setActivePersonId] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const householdId = localStorage.getItem("sardi_household_id");
    const personId = localStorage.getItem("sardi_person_id");
    if (!householdId) {
      window.requestAnimationFrame(() => {
        if (!cancelled) setLoginOpen(true);
      });
      return () => {
        cancelled = true;
      };
    }

    void api
      .loginHousehold({ householdId })
      .then(({ household }) => {
        if (cancelled) return;
        const member =
          household.members.find((item) => item.personId === personId) ??
          household.members.find((item) => item.role === "elder") ??
          household.members[0];
        setActiveHousehold(household);
        setActivePersonId(member?.personId ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem("sardi_household_id");
        localStorage.removeItem("sardi_person_id");
        setLoginOpen(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoginComplete = useCallback((household: Household, member: Member) => {
    setActiveHousehold(household);
    setActivePersonId(member.personId);
    setLoginOpen(false);
  }, []);

  return (
    <>
      <Dashboard
        activeHousehold={activeHousehold}
        activePersonId={activePersonId}
        onSwitchFamily={() => setLoginOpen(true)}
      />
      <LoginModal
        key={loginOpen ? `open:${activeHousehold?.householdId ?? "new"}` : "closed"}
        open={loginOpen}
        initialHouseholdId={activeHousehold?.householdId}
        onComplete={handleLoginComplete}
      />
    </>
  );
}
