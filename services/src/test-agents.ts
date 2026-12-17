import badDayRaw from '../../shared/scenarios/bad-day.json';
import type { ScenarioFile } from '../../shared/types';
import { runCareAgent } from './agents/care';
import { runCoordinator } from './agents/coordinator';

const badDay = badDayRaw as unknown as ScenarioFile;

async function main() {
  const morning = await runCoordinator({
    household: badDay.household,
    snapshot: badDay.snapshot,
    previousVersion: 0,
    forceFailLlm: false
  });

  console.log('=== BAD DAY MORNING PLAN ===');
  console.log('Summary:', morning.plan.summary);
  console.log('Ventilation window:', morning.plan.ventilationWindow);
  console.log('Conflicts resolved:', morning.plan.conflictsResolved);
  for (const mp of morning.plan.memberPlans) {
    console.log(`- ${mp.personId}: ${mp.verdict} | window=${JSON.stringify(mp.outdoorWindow)}`);
  }
  console.log('Alerts:', morning.alertsToCreate.map((a) => `[${a.severityLabel}] ${a.title}`));

  const dadi = badDay.household.members.find((m) => m.role === 'elder')!;
  const care = await runCareAgent({
    householdId: badDay.household.householdId,
    person: dadi,
    rawText: 'Thoda sar dard hai aur band kamre me heater chal raha hai',
    language: 'hinglish',
    currentAqi: badDay.snapshot.hourly[0].aqi,
    forceFailLlm: false
  });

  const replan = await runCoordinator({
    household: badDay.household,
    snapshot: badDay.snapshot,
    previousVersion: morning.plan.version,
    forceFailLlm: false,
    latestCheckIn: care.signal,
    replanReason: 'Check-in reply from Dadi'
  });

  console.log('\n=== REPLAN AFTER CO CHECK-IN ===');
  console.log('Parent summary:', care.signal.parentSummary);
  console.log('Alerts:', replan.alertsToCreate.map((a) => `[${a.severityLabel}] ${a.title} | ${a.emergencyLine ?? ''}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});