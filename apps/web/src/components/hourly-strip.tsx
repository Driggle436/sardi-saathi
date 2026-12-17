import { CloudFog, Gauge } from "lucide-react";
import type { EnvironmentSnapshot, HouseholdPlan } from "@shared/types";
import { aqiSeverity, feelsLikeSeverity, hourLabel, severityBar, severityStyles } from "@/lib/format";
import { Badge, Card, CardHeader, cn } from "./ui";

const WARNING_LABEL = { COLD_WAVE: "Cold wave", DENSE_FOG: "Dense fog" } as const;

export function HourlyStrip({ snapshot, plan }: { snapshot: EnvironmentSnapshot; plan: HouseholdPlan | null }) {
  const hours = [...snapshot.hourly].sort((a, b) => a.hour - b.hour);
  const maxAqi = Math.max(300, ...hours.map((h) => h.aqi));
  const vent = plan?.ventilationWindow;
  const inVent = (h: number) => !!vent && h >= vent.startHour && h < vent.endHour;

  return (
    <Card aria-labelledby="hourly-title">
      <CardHeader
        id="hourly-title"
        icon={<Gauge className="size-5" aria-hidden="true" />}
        title="Hourly AQI & feels-like"
        meta={snapshot.officialWarnings.map((w) => (
          <Badge key={w} className={severityStyles.URGENT}>
            {WARNING_LABEL[w]}
          </Badge>
        ))}
      />
      <div className="p-4 sm:p-5">
        <div className="-mx-1 overflow-x-auto pb-2">
          <ol className="flex min-w-max gap-1 px-1" aria-label="Hourly forecast">
            {hours.map((h) => {
              const aqiSev = aqiSeverity(h.aqi);
              const feelSev = feelsLikeSeverity(h.feelsLikeC);
              const foggy = h.visibilityM < 500;
              return (
                <li
                  key={h.hour}
                  className={cn(
                    "flex w-12 flex-col items-center gap-1 rounded-lg px-1 py-2",
                    inVent(h.hour) ? "bg-sev-normal-soft ring-1 ring-sev-normal/40" : "bg-muted/60",
                  )}
                  aria-label={`${hourLabel(h.hour)}: AQI ${h.aqi}, feels like ${h.feelsLikeC} degrees, visibility ${h.visibilityM} metres`}
                >
                  <span className="text-xs font-bold text-muted-foreground">{String(h.hour).padStart(2, "0")}</span>
                  <div className="flex h-20 w-4 items-end overflow-hidden rounded-sm bg-card" aria-hidden="true">
                    <div
                      className={cn("w-full rounded-sm", severityBar[aqiSev])}
                      style={{ height: `${Math.max(6, (h.aqi / maxAqi) * 100)}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold tabular-nums">{h.aqi}</span>
                  <span
                    className={cn(
                      "w-full rounded border text-center text-xs font-bold tabular-nums",
                      severityStyles[feelSev],
                    )}
                  >
                    {Math.round(h.feelsLikeC)}°
                  </span>
                  <span className="h-4" aria-hidden="true">
                    {foggy && <CloudFog className="size-4 text-muted-foreground" />}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-sm bg-sev-warning" aria-hidden="true" /> Bar: AQI
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-sm border border-sev-info/40 bg-sev-info-soft" aria-hidden="true" />{" "}
            Chip: feels-like °C
          </span>
          <span className="flex items-center gap-1.5">
            <CloudFog className="size-3.5" aria-hidden="true" /> Visibility under 500 m
          </span>
          {vent && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-sm bg-sev-normal-soft ring-1 ring-sev-normal/40" aria-hidden="true" />{" "}
              Ventilation window
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
