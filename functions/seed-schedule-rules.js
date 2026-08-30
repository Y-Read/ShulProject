/**
 * One-time seed for the ScheduleRules table. Populates it with rules
 * matching the schedule as previously hardcoded, so nothing changes
 * on first run — admins then edit times/timeframes from there.
 *
 * Usage (against LocalStack):
 *   AWS_ENDPOINT_URL=http://localhost:4566 node functions/seed-schedule-rules.js
 *
 * Rerunning this is safe — it always overwrites the same fixed IDs
 * below with these defaults. Don't rerun it after you've customized
 * rules in the admin panel, or your edits will be reset.
 */

const { PutCommand } = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");

// Seed default Friday-Mincha-summer dates for the current year using
// Memorial Day / Labor Day, just as a reasonable starting point —
// admins can adjust these to whatever dates they want going forward.
function getLastMondayOfMay(year) {
  const d = new Date(year, 4, 31);
  const day = d.getDay();
  d.setDate(d.getDate() - ((day - 1 + 7) % 7));
  return d;
}
function getFirstMondayOfSeptember(year) {
  const d = new Date(year, 8, 1);
  const day = d.getDay();
  d.setDate(d.getDate() + ((8 - day) % 7));
  return d;
}

const year = new Date().getFullYear();
const memorialDay = getLastMondayOfMay(year);
const laborDay = getFirstMondayOfSeptember(year);

const RULES = [
  {
    ruleId: "licht-bentching",
    label: "Licht Bentchen (Candle Lighting)",
    service: "candlelighting",
    daysOfWeek: [5],
    computeType: "offsetShkia",
    offsetMinutes: -18,
    effective: { type: "always" },
  },
  {
    ruleId: "end-of-shabbos",
    label: "End of Shabbos (Motzei Shabbos)",
    service: "endOfShabbos",
    daysOfWeek: [6],
    computeType: "offsetShkia",
    offsetMinutes: 50,
    effective: { type: "always" },
  },
  {
    ruleId: "weekday-shacharis-sun",
    label: "Weekday Shacharis - Sunday",
    service: "shacharis",
    daysOfWeek: [0],
    computeType: "fixed",
    fixedTime: "8:00 AM",
    effective: { type: "always" },
  },
  {
    ruleId: "weekday-shacharis-mon-thu",
    label: "Weekday Shacharis - Monday/Thursday",
    service: "shacharis",
    daysOfWeek: [1, 4],
    computeType: "fixed",
    fixedTime: "6:55 AM",
    effective: { type: "always" },
  },
  {
    ruleId: "weekday-shacharis-tue-wed-fri",
    label: "Weekday Shacharis - Tuesday/Wednesday/Friday",
    service: "shacharis",
    daysOfWeek: [2, 3, 5],
    computeType: "fixed",
    fixedTime: "7:00 AM",
    effective: { type: "always" },
  },
  {
    ruleId: "weekday-mincha-maariv",
    label: "Weekday Mincha/Maariv (Sun-Thu)",
    service: "mincha-maariv",
    daysOfWeek: [0, 1, 2, 3, 4],
    computeType: "offsetLatestWeekdayShkia",
    offsetMinutes: -20,
    roundToMinutes: 5,
    roundDirection: "up",
    maarivOffsetMinutes: 15,
    effective: { type: "always" },
  },
  {
    ruleId: "late-weekday-maariv",
    label: "Late Weekday Maariv",
    service: "lateMaariv",
    daysOfWeek: [0, 1, 2, 3, 4],
    computeType: "fixed",
    fixedTime: "9:30 PM",
    effective: { type: "always" },
  },
  {
    ruleId: "friday-mincha-summer",
    label: "Friday Mincha - Summer",
    service: "mincha",
    daysOfWeek: [5],
    computeType: "fixed",
    fixedTime: "7:00 PM",
    effective: {
      type: "gregorian",
      startMonth: memorialDay.getMonth() + 1,
      startDay: memorialDay.getDate(),
      endMonth: laborDay.getMonth() + 1,
      endDay: laborDay.getDate(),
    },
  },
  {
    ruleId: "friday-mincha-default",
    label: "Friday Mincha - Default",
    service: "mincha",
    daysOfWeek: [5],
    computeType: "offsetCandleLighting",
    offsetMinutes: 10,
    effective: { type: "always" },
  },
  {
    ruleId: "shabbos-shacharis",
    label: "Shabbos Shacharis",
    service: "shacharis",
    daysOfWeek: [6],
    computeType: "fixed",
    fixedTime: "8:30 AM",
    effective: { type: "always" },
  },
  {
    ruleId: "shabbos-mincha-early",
    label: "Shabbos Mincha - Early",
    service: "mincha-early",
    daysOfWeek: [6],
    computeType: "fixed",
    fixedTime: "1:45 PM",
    effective: { type: "always" },
  },
  {
    ruleId: "shabbos-mincha-late-summer",
    label: "Shabbos Mincha - Late (Summer)",
    service: "mincha-late",
    daysOfWeek: [6],
    computeType: "fixed",
    fixedTime: "6:00 PM",
    // Iyar (2) through Av (5) - fixed Nisan..Elul numbering, safe across leap years
    effective: { type: "hebrew", startHebrewMonth: 2, endHebrewMonth: 5 },
  },
  {
    ruleId: "shabbos-mincha-late-default",
    label: "Shabbos Mincha - Late (Default)",
    service: "mincha-late",
    daysOfWeek: [6],
    computeType: "offsetEndOfShabbos",
    offsetMinutes: -80,
    effective: { type: "always" },
  },
];

async function main() {
  const db = getDb();
  for (const rule of RULES) {
    await db.send(
      new PutCommand({
        TableName: "ScheduleRules",
        Item: { ...rule, updatedAt: new Date().toISOString(), updatedBy: "seed-script" },
      })
    );
    console.log(`Seeded: ${rule.ruleId}`);
  }
  console.log(`Done - seeded ${RULES.length} schedule rules.`);
}

main().catch((err) => {
  console.error("Failed to seed schedule rules:", err.message);
  process.exit(1);
});
