import type {
  Alert,
  CheckInSignal,
  DashboardResponse,
  DemoConfig,
  EnvironmentSnapshot,
  Household,
  HouseholdPlan,
  Language,
  Member,
  MemberPreferences,
} from "@shared/types";

export type Scenario = "good-day" | "bad-day" | "aqi-spike";

export interface ReplayResponse {
  scenario: Scenario;
  household: Household;
  snapshot: EnvironmentSnapshot;
  plan: HouseholdPlan;
  alerts: Alert[];
}

export interface CheckInRequest {
  personId?: string;
  text: string;
  language: Language;
}

export interface CheckInResponse {
  signal: CheckInSignal;
  plan: HouseholdPlan;
  alerts: Alert[];
}

export interface LoginHouseholdRequest {
  householdId: string;
  create?: boolean;
  name?: string;
}

export interface UpdatePreferencesRequest {
  personId: string;
  preferences: Partial<MemberPreferences>;
}

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
export const HOUSEHOLD_ID = process.env.NEXT_PUBLIC_HOUSEHOLD_ID || "demo-sharma-family";

function getHouseholdId() {
  if (typeof window !== "undefined") {
    const savedHouseholdId = window.localStorage.getItem("sardi_household_id");
    if (savedHouseholdId) return savedHouseholdId;
  }
  return HOUSEHOLD_ID;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown; householdId?: string },
): Promise<T> {
  if (!API_URL) {
    throw new ApiError("NEXT_PUBLIC_API_URL is not configured.", 0);
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "x-household-id": init?.householdId ?? getHouseholdId(),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new ApiError(`The API did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds.`, 0);
    }
    throw new ApiError("Could not reach the API. Check your connection and try again.", 0);
  }

  const text = await res.text();
  const data = parseJson(text);

  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${res.status}${res.statusText ? ` (${res.statusText})` : ""}`;
    throw new ApiError(message, res.status);
  }

  if (text && data === undefined) {
    throw new ApiError("The API returned an unexpected (non-JSON) response.", res.status);
  }

  return (data ?? null) as T;
}

const REQUEST_TIMEOUT_MS = 20_000;

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export const api = {
  loginHousehold: (payload: LoginHouseholdRequest) =>
    request<{ household: Household }>("/household/login", {
      method: "POST",
      body: payload,
      householdId: payload.householdId,
    }),
  updatePreferences: (payload: UpdatePreferencesRequest, householdId?: string) =>
    request<{ member: Member; household: Household }>("/household/preferences", {
      method: "POST",
      body: payload,
      householdId,
    }),
  getDashboard: () => request<DashboardResponse>("/dashboard"),
  replay: (scenario: Scenario) =>
    request<ReplayResponse>("/replay", { method: "POST", body: { scenario } }),
  checkIn: (body: CheckInRequest) =>
    request<CheckInResponse>("/checkin", { method: "POST", body }),
  ackAlert: (id: string) =>
    request<{ alert: Alert }>(`/alerts/${encodeURIComponent(id)}/ack`, { method: "POST" }),
  escalateAlert: (id: string) =>
    request<{ alert: Alert }>(`/alerts/${encodeURIComponent(id)}/escalate`, { method: "POST" }),
  updateConfig: (patch: Partial<DemoConfig>) =>
    request<{ config: DemoConfig }>("/admin/config", { method: "POST", body: patch }),
};
