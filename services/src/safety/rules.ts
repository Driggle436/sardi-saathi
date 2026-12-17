import type {
  CheckInSignal,
  EnvironmentSnapshot,
  HazardAssessment,
  PersonProfile,
  Severity,
  SeverityLabel
} from '../../../shared/types';

const LABELS: Record<Severity, SeverityLabel> = {
  0: 'NORMAL',
  1: 'INFO',
  2: 'WARNING',
  3: 'URGENT',
  4: 'CRITICAL'
};

const CO_SYMPTOM_CODES = new Set([
  'DIZZINESS',
  'HEADACHE',
  'NAUSEA',
  'CONFUSION_DROWSINESS'
]);

export function getSeverityLabel(severity: Severity): SeverityLabel {
  return LABELS[severity];
}

function isAqiVulnerable(person: PersonProfile): boolean {
  return (
    person.age <= 12 ||
    person.age >= 65 ||
    person.tags.some((t) => ['child', 'infant', 'elder', 'asthma', 'bp', 'heart'].includes(t))
  );
}

function isColdVulnerable(person: PersonProfile): boolean {
  return (
    person.age <= 5 ||
    person.age >= 65 ||
    person.tags.some((t) => ['infant', 'elder', 'bp', 'heart'].includes(t))
  );
}

function scoreAqi(aqi: number, vulnerable: boolean): Severity {
  if (aqi <= 100) return 0;
  if (aqi <= 200) return 1;
  if (aqi <= 300) return vulnerable ? 2 : 1;
  if (aqi <= 400) return 2;
  return vulnerable ? 3 : 2;
}

function scoreCold(feelsLikeC: number, vulnerable: boolean): Severity {
  if (feelsLikeC >= 12) return 0;
  if (feelsLikeC >= 8) return vulnerable ? 1 : 0;
  if (feelsLikeC >= 4) return vulnerable ? 2 : 1;
  return vulnerable ? 3 : 2;
}

export function evaluatePersonSafetyFloor(
  person: PersonProfile,
  snapshot: EnvironmentSnapshot,
  latestCheckIn?: CheckInSignal,
  noReplyTimedOut = false
): HazardAssessment {
  let floor: Severity = 0;
  const rulesFired: string[] = [];
  const reasons: string[] = [];

  const raise = (level: Severity, ruleId: string, reason: string) => {
    if (level > 0) {
      rulesFired.push(ruleId);
      reasons.push(reason);
    }
    if (level > floor) {
      floor = level;
    }
  };

  // Fail safe if hourly data is missing
  if (!snapshot.hourly || snapshot.hourly.length === 0) {
    raise(2, 'SR02_MISSING_DATA', 'Weather/AQI hourly feed is empty; applying cautious fallback');
    return {
      personId: person.personId,
      severityFloor: floor,
      severityLabel: LABELS[floor],
      rulesFired,
      reason: reasons.join('; ')
    };
  }

  const current = snapshot.hourly[0];
  const temps = snapshot.hourly.map((h) => h.tempC);
  const daySwing = Math.max(...temps) - Math.min(...temps);

  // 1. AQI rule (India National AQI bands)
  const aqiLevel = scoreAqi(current.aqi, isAqiVulnerable(person));
  if (aqiLevel > 0) {
    raise(
      aqiLevel,
      `AQI_${current.aqi}`,
      `AQI ${current.aqi} (${snapshot.provider}, ${snapshot.dataAgeMinutes}m old)`
    );
  }

  // 2. Cold & wind chill rule
  let coldLevel = scoreCold(current.feelsLikeC, isColdVulnerable(person));
  if (snapshot.officialWarnings.includes('COLD_WAVE') && coldLevel < 4) {
    coldLevel = (coldLevel + 1) as Severity;
    rulesFired.push('OFFICIAL_COLD_WAVE');
    reasons.push('Official IMD cold wave warning active (+1 severity)');
  }
  if (coldLevel > 0) {
    raise(coldLevel, `COLD_${current.feelsLikeC}C`, `Feels like ${current.feelsLikeC}°C`);
  }

  // 3. Dense fog rule
  if (current.visibilityM < 200) {
    raise(2, 'FOG_UNDER_200M', `Dense fog (${current.visibilityM}m visibility)`);
  } else if (current.visibilityM <= 500) {
    raise(1, 'FOG_200_500M', `Reduced visibility (${current.visibilityM}m)`);
  }

  // 4. Daytime temperature swing >= 10°C
  if (daySwing >= 10) {
    raise(1, 'TEMP_SWING_10C', `${daySwing}°C daytime swing — multi-layering required`);
  }

  // 5. SR-02 Stale data fail-safe (AQI > 2 hours old)
  if (snapshot.dataAgeMinutes > 120) {
    const bumped = Math.min(4, Math.max(1, floor + 1)) as Severity;
    raise(
      bumped,
      'SR02_STALE_DATA',
      `Data is ${snapshot.dataAgeMinutes}m old; applying cautious severity floor`
    );
  }

  const hasColdOrAqiHazard =
    aqiLevel >= 2 || coldLevel >= 2 || snapshot.officialWarnings.includes('COLD_WAVE');

  // 6. Check-in signals & CO playbook (V3.5 / V3.6)
  if (latestCheckIn) {
    const hasCoSymptom = latestCheckIn.symptoms.some((code) => CO_SYMPTOM_CODES.has(code));

    if (latestCheckIn.heaterInClosedRoom && hasCoSymptom) {
      raise(
        4,
        'CO_RISK_CRITICAL',
        'Closed-room/fuel heater with CO-consistent symptoms — ventilate, move to fresh air, and call 112 if unwell'
      );
    } else if (latestCheckIn.heaterInClosedRoom) {
      raise(
        2,
        'HEATER_CLOSED_ROOM',
        'Heater running in a closed room — ventilate immediately and consider a physical CO alarm'
      );
    }

    if (latestCheckIn.redFlagTriggered && !latestCheckIn.negated) {
      raise(3, 'CHECKIN_RED_FLAG', `Reported symptom(s): ${latestCheckIn.symptoms.join(', ')}`);
    }

    if (latestCheckIn.missedMeds) {
      raise(2, 'MISSED_MEDS', 'Elder reported missed medication');
    }

    // SR-05: Ambiguity never lowers severity
    if (latestCheckIn.ambiguous && floor >= 2) {
      raise(floor, 'SR05_AMBIGUOUS_HIGH_HAZARD', 'Unclear/downplayed reply during high hazard');
    }
  }

  // 7. Silence / no-reply watchdog (V3.8)
  if (noReplyTimedOut) {
    const silenceLevel: Severity = hasColdOrAqiHazard ? 3 : 2;
    raise(silenceLevel, 'ELDER_NO_REPLY', 'No check-in response received by deadline');
  }

  return {
    personId: person.personId,
    severityFloor: floor,
    severityLabel: LABELS[floor],
    rulesFired,
    reason: reasons.length > 0 ? reasons.join('; ') : 'Conditions within safe range'
  };
}

// SR-01: AI agents can keep or raise severity, never lower below the deterministic floor
export function enforceSeverityFloor(floor: Severity, agentProposed: Severity): Severity {
  return Math.max(floor, agentProposed) as Severity;
}