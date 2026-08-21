/**
 * Zmanim & schedule calculation for BMF, computed client-side with
 * @hebcal/core. No backend call — see project plan §3.3 for why this
 * approach was chosen over a Lambda-based one.
 *
 * SCHEDULE RULES (confirmed with shul, Aug 2026 — reconfirm with the
 * Rav/gabbai before relying on this in production; halachic offsets
 * are their call, not a technical one):
 *
 *  Shacharis (weekday):
 *    Sunday             8:00 AM
 *    Monday, Thursday   6:55 AM
 *    Tuesday, Wednesday, Friday   7:00 AM
 *
 *  Mincha (Sun–Thu): one fixed time for the week — take the LATEST
 *    sunset among that week's Sun–Thu days, round it UP to the next
 *    5-minute mark (never down — this keeps a small halachic margin
 *    and avoids ambiguity when our shkia estimate is close to a
 *    rounding boundary), then subtract 20 minutes.
 *  Maariv (Sun–Thu): 15 minutes after that week's Mincha time.
 *
 *  Friday:
 *    Licht bentchen (candle lighting): 18 minutes before shkia.
 *    Mincha (non-summer): 10 minutes AFTER licht bentchen
 *      (i.e. 8 minutes before shkia — derived from candle lighting,
 *      not directly from shkia).
 *    Mincha (summer — Memorial Day through Labor Day, US civil
 *      calendar; NOT the same summer window used for Shabbos below):
 *      fixed 7:00 PM.
 *
 *  Shabbos day:
 *    Shacharis: 8:30 AM (year-round).
 *    Mincha (early): fixed 1:45 PM year-round.
 *    Mincha (late, non-summer): 1 hour 20 minutes before the end of Shabbos.
 *    Mincha (late, summer — Iyar through Av): fixed 6:00 PM.
 *    End of Shabbos (Motzei Shabbos): 50 minutes after Saturday's shkia
 *      (used for the non-summer late-Mincha calculation and displayed
 *      year-round regardless of season).
 *
 *  Sunday Mincha/Maariv uses the same weekly Sun–Thu time described
 *  above (it's already one of the five weekdays in that calculation).
 *
 *  DISPLAY SHIFT: once Thursday night Maariv has passed (in the shul's
 *  own local time, not the visitor's browser time zone), the Sun–Thu
 *  weekday table shown on the site shifts forward to display next
 *  week's schedule, since that week's weekday davening is finished.
 *  Friday/Shabbos sections are unaffected — they always reflect the
 *  actual current/upcoming Friday and Shabbos.
 */

import { GeoLocation, Zmanim, HDate, months } from "@hebcal/core";

export const SHUL_NAME = "Beis Hamedrash of Flatbush";
export const SHUL_LAT = 40.614636;
export const SHUL_LON = -73.945195;
export const SHUL_TZID = "America/New_York";

const WEEKDAY_SHACHARIS = {
  0: "8:00 AM", // Sunday
  1: "6:55 AM", // Monday
  2: "7:00 AM", // Tuesday
  3: "7:00 AM", // Wednesday
  4: "6:55 AM", // Thursday
  5: "7:00 AM", // Friday
};

function getGeoLocation() {
  return new GeoLocation(SHUL_NAME, SHUL_LAT, SHUL_LON, 0, SHUL_TZID);
}

function getZmanim(date) {
  return new Zmanim(getGeoLocation(), date, false);
}

/** Minutes since local midnight (in SHUL_TZID), for comparing/combining
 *  clock times across different calendar days. */
function minutesSinceMidnight(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: SHUL_TZID,
  }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour").value) % 24;
  const m = Number(parts.find((p) => p.type === "minute").value);
  return h * 60 + m;
}

function formatMinutesAsClockTime(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function roundUpToNearest5(minutes) {
  return Math.ceil(minutes / 5) * 5;
}

export function formatTime(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: SHUL_TZID,
  });
}

/** Rosh Chodesh Iyar through the end of Av (i.e. until Rosh Chodesh
 *  Elul). Nisan–Elul month numbers (1–6) are fixed regardless of leap
 *  year, so this comparison is safe year-round. */
export function isSummerSeason(date) {
  const hd = new HDate(date);
  const month = hd.getMonth();
  return month >= months.IYYAR && month <= months.AV;
}

/** Current weekday index (0=Sun..6=Sat) and minutes-since-midnight,
 *  both read in the SHUL's local time zone — not the visitor's
 *  browser time zone. Used only for the Thursday-night display-shift
 *  decision below; day-of-week here must reflect the shul's own
 *  wall clock regardless of where the site is being viewed from. */
function getShulLocalNow(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SHUL_TZID,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const weekdayStr = parts.find((p) => p.type === "weekday").value;
  const hour = Number(parts.find((p) => p.type === "hour").value) % 24;
  const minute = Number(parts.find((p) => p.type === "minute").value);
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    weekdayStr
  );
  return { weekdayIndex, minutesSinceMidnight: hour * 60 + minute };
}

function getLastMondayOfMay(year) {
  const d = new Date(year, 4, 31); // May 31
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = (day - 1 + 7) % 7; // days back to the most recent Monday
  d.setDate(d.getDate() - diff);
  return d;
}

function getFirstMondayOfSeptember(year) {
  const d = new Date(year, 8, 1); // Sept 1
  const day = d.getDay();
  const diff = (8 - day) % 7; // days forward to the next Monday (0 if already Monday)
  d.setDate(d.getDate() + diff);
  return d;
}

/** Friday Mincha's summer window uses the US civil calendar (Memorial
 *  Day through Labor Day), NOT the Hebrew-month window used for
 *  Shabbos late Mincha (see isSummerSeason above) — these two "summer"
 *  definitions are intentionally different and independently
 *  configured, per the shul's own rules for each. */
export function isFridayMinchaSummerSeason(date) {
  const year = date.getFullYear();
  const memorialDay = getLastMondayOfMay(year);
  const laborDay = getFirstMondayOfSeptember(year);
  return date >= memorialDay && date <= laborDay;
}

export function getSundayOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

/** Latest Sun–Thu sunset (as minutes-since-midnight) for the week
 *  containing `date`, used to set one fixed weekday Mincha/Maariv time.
 *
 *  Logs raw per-day values to the console — useful for checking
 *  rounding-boundary cases (a day whose shkia falls very close to a
 *  5-minute mark) against this library's actual precision. */
function getLatestWeekdayShkiaMinutes(date) {
  const sunday = getSundayOfWeek(date);
  let latest = null;
  let latestDay = null;
  const raw = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(sunday);
    d.setDate(d.getDate() + i);
    const shkia = getZmanim(d).sunset();
    const mins = minutesSinceMidnight(shkia);
    raw.push({ day: d.toDateString(), mins, formatted: formatTime(shkia) });
    if (latest === null || mins > latest) {
      latest = mins;
      latestDay = d.toDateString();
    }
  }
  if (typeof window !== "undefined" && window.__BMF_ZMANIM_DEBUG__) {
    console.table(raw);
    const roundedUp = roundUpToNearest5(latest);
    console.log(
      `Latest: ${latestDay} = ${latest.toFixed(3)} min ` +
        `(rounds up to: ${roundedUp}, ` +
        `${(roundedUp - latest).toFixed(3)} min of headroom above raw shkia)`
    );
  }
  return latest;
}

function formatWeekdayRangeLabel(sunday) {
  const thursday = new Date(sunday);
  thursday.setDate(thursday.getDate() + 4);
  const fmt = (d) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fmt(sunday)}–${fmt(thursday)}`;
}

/** Decides which week's Sun–Thu schedule the weekday table should
 *  show right now: the current week, unless Thursday night Maariv
 *  (shul-local time) has already passed, in which case it shifts to
 *  next week's Sunday. */
function getWeekdayDisplaySunday(date) {
  const thisWeekSunday = getSundayOfWeek(date);
  const nextWeekSunday = new Date(thisWeekSunday);
  nextWeekSunday.setDate(nextWeekSunday.getDate() + 7);

  const { weekdayIndex, minutesSinceMidnight: nowMinutes } = getShulLocalNow(date);

  if (weekdayIndex >= 5) {
    // Friday or Saturday — this week's weekday davening is over.
    return nextWeekSunday;
  }

  if (weekdayIndex === 4) {
    // Thursday — compare against this week's own Thursday Maariv time.
    const latestShkiaMinutes = getLatestWeekdayShkiaMinutes(date);
    const minchaMinutes = roundUpToNearest5(latestShkiaMinutes) - 20;
    const maarivMinutes = minchaMinutes + 15;
    if (nowMinutes >= maarivMinutes) {
      return nextWeekSunday;
    }
  }

  return thisWeekSunday; // Sun/Mon/Tue/Wed, or Thu before Maariv
}

/** Full weekly schedule. The weekday (Sun–Thu) table reflects
 *  getWeekdayDisplaySunday's shift; Friday/Shabbos always reflect the
 *  actual current week containing `date`. */
export function getWeeklySchedule(date) {
  const weekdaySunday = getWeekdayDisplaySunday(date);
  const latestShkiaMinutes = getLatestWeekdayShkiaMinutes(weekdaySunday);
  const minchaMinutes = roundUpToNearest5(latestShkiaMinutes) - 20;
  const maarivMinutes = minchaMinutes + 15;
  const weekdayMincha = formatMinutesAsClockTime(minchaMinutes);
  const weekdayMaariv = formatMinutesAsClockTime(maarivMinutes);

  const sunday = getSundayOfWeek(date); // actual current week — Friday/Shabbos only
  const friday = new Date(sunday);
  friday.setDate(friday.getDate() + 5);
  const fridayZman = getZmanim(friday);

  const candleLighting = fridayZman.sunsetOffset(-18, true);
  const summer = isFridayMinchaSummerSeason(friday);
  const fridayMincha = summer
    ? "7:00 PM"
    : formatMinutesAsClockTime(minutesSinceMidnight(candleLighting) + 10);

  const days = [0, 1, 2, 3, 4].map((dow) => ({
    day: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"][dow],
    shacharis: WEEKDAY_SHACHARIS[dow],
    mincha: weekdayMincha,
    maariv: weekdayMaariv,
  }));

  // Shabbos day: late Mincha and end-of-Shabbos are both derived from
  // Saturday's own shkia (not Friday's). Summer (Iyar-Av) overrides
  // late Mincha to a fixed 6:00 PM; early Mincha stays 1:45 PM year-round.
  const saturday = new Date(sunday);
  saturday.setDate(saturday.getDate() + 6);
  const saturdaySummer = isSummerSeason(saturday);
  const saturdayShkiaMinutes = minutesSinceMidnight(getZmanim(saturday).sunset());
  const endOfShabbosMinutes = saturdayShkiaMinutes + 50;
  const minchaLateMinutes = endOfShabbosMinutes - 80; // 1hr20min before end of Shabbos

  const weekdayRangeLabel = formatWeekdayRangeLabel(weekdaySunday);

  return {
    weekdayWeekLabel: weekdayRangeLabel,
    weekdays: days,
    friday: {
      day: "Friday",
      shacharis: WEEKDAY_SHACHARIS[5],
      candleLighting: formatTime(candleLighting),
      mincha: fridayMincha,
      isSummerSchedule: summer,
    },
    shabbos: {
      shacharis: "8:30 AM",
      minchaEarly: "1:45 PM",
      minchaLate: saturdaySummer ? "6:00 PM" : formatMinutesAsClockTime(minchaLateMinutes),
      endOfShabbos: formatMinutesAsClockTime(endOfShabbosMinutes),
      isSummerSchedule: saturdaySummer,
    },
  };
}

/** "Today at a glance" — the standard set of daily zmanim, for the
 *  Zmanim page's daily view and the homepage snippet. */
export function getTodaysZmanim(date = new Date()) {
  const z = getZmanim(date);
  return {
    alotHaShachar: formatTime(z.alotHaShachar()),
    sunrise: formatTime(z.sunrise()),
    sofZmanShma: formatTime(z.sofZmanShma()),
    sofZmanTfilla: formatTime(z.sofZmanTfilla()),
    chatzot: formatTime(z.chatzot()),
    minchaGedola: formatTime(z.minchaGedola()),
    minchaKetana: formatTime(z.minchaKetana()),
    plagHaMincha: formatTime(z.plagHaMincha()),
    sunset: formatTime(z.sunset()),
    tzeit: formatTime(z.tzeit()),
  };
}
