import { readFileSync } from 'node:fs';
import type { CheckInSignal, ScenarioFile } from '../../../shared/types';
import { scanRedFlags } from './lexicon';
import { enforceSeverityFloor, evaluatePersonSafetyFloor } from './rules';

function loadScenario(name: string): ScenarioFile {
  const url = new URL(`../../../shared/scenarios/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as ScenarioFile;
}

const goodDay = loadScenario('good-day');
const badDay = loadScenario('bad-day');

console.log('--- 1. GOOD DAY (AQI 78, 15°C) ---');
for (const member of goodDay.household.members) {
  const res = evaluatePersonSafetyFloor(member, goodDay.snapshot);
  console.log(`${member.name}: [${res.severityLabel}] (${res.reason})`);
}

console.log('\n--- 2. BAD DAY (AQI 385, 6°C / feelsLike 4°C, 150m fog) ---');
for (const member of badDay.household.members) {
  const res = evaluatePersonSafetyFloor(member, badDay.snapshot);
  console.log(`${member.name}: [${res.severityLabel}] (${res.reason})`);
}

console.log('\n--- 3. PROFILE DIVERGENCE (Severe AQI 420, feelsLike 3°C) ---');
const severeSnap = {
  ...badDay.snapshot,
  hourly: badDay.snapshot.hourly.map((h, i) =>
    i === 0 ? { ...h, aqi: 420, tempC: 4, feelsLikeC: 3 } : h
  )
};
for (const member of badDay.household.members) {
  const res = evaluatePersonSafetyFloor(member, severeSnap);
  console.log(`${member.name}: [${res.severityLabel}] (${res.reason})`);
}

console.log('\n--- 4. DADI HINGLISH CO CHECK-IN ---');
const coText = 'Thoda sar dard hai aur band kamre me heater chal raha hai';
const coScan = scanRedFlags(coText);
const dadi = badDay.household.members.find((m) => m.personId === 'elder-1')!;
const coCheckIn: CheckInSignal = {
  checkInId: 'chk-co',
  householdId: badDay.household.householdId,
  personId: dadi.personId,
  timestamp: new Date().toISOString(),
  rawText: coText,
  language: 'hinglish',
  symptoms: coScan.activeSymptoms.map((s) => s.code),
  heaterInClosedRoom: coScan.heaterInClosedRoom,
  missedMeds: coScan.missedMeds,
  negated: coScan.allNegated,
  ambiguous: coScan.ambiguous,
  redFlagTriggered: coScan.activeSymptoms.length > 0,
  parentSummary: 'Dadi reported a mild headache with a heater in a closed room.'
};
const coRes = evaluatePersonSafetyFloor(dadi, badDay.snapshot, coCheckIn);
console.log(`${dadi.name}: [${coRes.severityLabel}] (${coRes.reason})`);

console.log('\n--- 5. NEGATION vs HINDI BREATHLESSNESS ---');
const negScan = scanRedFlags('cough nahi hai, sab theek hai');
console.log(`"cough nahi hai" -> active=${negScan.activeSymptoms.length}, allNegated=${negScan.allNegated}`);
const breathScan = scanRedFlags('mujhe saans nahi aa rahi hai');
console.log(
  `"saans nahi aa rahi" -> active=${breathScan.activeSymptoms.map((s) => s.code).join(',')}, allNegated=${breathScan.allNegated}`
);

console.log('\n--- 6. SR-01 FLOOR CHECK ---');
console.log(`enforceSeverityFloor(floor=3, agent=1) => ${enforceSeverityFloor(3, 1)}`);