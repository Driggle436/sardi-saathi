export type Severity = 0 | 1 | 2 | 3 | 4; // 0: Normal, 1: Info, 2: Warning, 3: Urgent, 4: Critical
export type SeverityLabel = 'NORMAL' | 'INFO' | 'WARNING' | 'URGENT' | 'CRITICAL';
export type HealthTag = 'asthma' | 'bp' | 'heart' | 'elder' | 'child' | 'infant';
export type StyleMode = 'casual' | 'formal' | 'active';
export type Language = 'en' | 'hi' | 'hinglish';

export interface PersonProfile {
  personId: string;
  name: string;
  role: 'parent' | 'child' | 'elder';
  age: number;
  tags: HealthTag[];
  preferredLanguage: Language;
}

export interface MemberPreferences {
  language: 'english' | 'hindi' | 'hinglish';
  sensitivity: 'normal' | 'high';
  clothingStyle: StyleMode;
}

export interface Member extends PersonProfile {
  preferences?: MemberPreferences;
}

export interface Household {
  householdId: string;
  city: string;
  members: Member[];
  contacts: {
    parentEmail: string;
    backupEmail: string;
  };
  availability: { timeRange: string; note: string }[];
}

export interface HourlyPoint {
  hour: number; // 0–23
  tempC: number;
  feelsLikeC: number;
  aqi: number;
  visibilityM: number;
  windKph: number;
}

export interface EnvironmentSnapshot {
  householdId: string;
  timestamp: string;
  source: 'LIVE' | 'DEMO';
  provider: string;
  dataAgeMinutes: number;
  officialWarnings: ('COLD_WAVE' | 'DENSE_FOG')[];
  hourly: HourlyPoint[];
}

export interface HazardAssessment {
  personId: string;
  severityFloor: Severity;
  severityLabel: SeverityLabel;
  rulesFired: string[];
  reason: string;
}

export interface LayerPlan {
  personId: string;
  base: string;
  mid: string;
  outer: string;
  accessories: string[];
  peelOffHour: number;
  byHour: { hour: number; activeLayers: ('base' | 'mid' | 'outer')[] }[];
}

export interface HouseholdPlan {
  householdId: string;
  version: number;
  generatedAt: string;
  safeMode: boolean;
  safeModeReason?: string;
  source: 'LIVE' | 'DEMO';
  summary: string;
  replanReason?: string;
  ventilationWindow: { startHour: number; endHour: number } | null;
  memberPlans: {
    personId: string;
    verdict: 'GO' | 'MASK' | 'STAY_IN' | 'DELAY';
    reason: string;
    outdoorWindow: { startHour: number; endHour: number } | null;
    indoorAlternative?: string;
    layers: Record<StyleMode, LayerPlan>;
  }[];
  conflictsResolved: string[];
}

export interface CheckInSignal {
  checkInId: string;
  householdId: string;
  personId: string;
  timestamp: string;
  rawText: string;
  language: Language;
  symptoms: string[];
  heaterInClosedRoom: boolean;
  missedMeds: boolean;
  negated: boolean;
  ambiguous: boolean;
  redFlagTriggered: boolean;
  clarifyingQuestion?: string;
  parentSummary: string;
}

export interface Alert {
  alertId: string;
  householdId: string;
  personId: string;
  severity: Severity;
  severityLabel: SeverityLabel;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'ESCALATED' | 'RESOLVED';
  title: string;
  message: string;
  suggestedAction: string;
  emergencyLine?: string;
  createdAt: string;
  acknowledgedAt?: string;
  deliveryAttempts: {
    channel: 'DASHBOARD' | 'EMAIL' | 'BACKUP_EMAIL';
    status: 'SENT' | 'FAILED';
    at: string;
  }[];
}

export interface AuditEvent {
  eventId: string;
  householdId: string;
  timestamp: string;
  actor: 'DATA_PIPELINE' | 'SAFETY_ENGINE' | 'ENV_AGENT' | 'CARE_AGENT' | 'COORDINATOR' | 'USER';
  action: string;
  detail: string;
}

export interface DemoConfig {
  failLlm: boolean;
  failDelivery: boolean;
}

export interface ScenarioFile {
  household: Household;
  snapshot: EnvironmentSnapshot;
}

export interface DashboardResponse {
  household: Household | null;
  snapshot: EnvironmentSnapshot | null;
  plan: HouseholdPlan | null;
  alerts: Alert[];
  audit: AuditEvent[];
  config: DemoConfig;
}