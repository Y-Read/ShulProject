/**
 * Zmanim & schedule calculation for BMF, computed client-side with
 * @hebcal/core, driven by admin-configurable rows in the
 * ScheduleRules table (see functions/schedule-rules.js and
 * functions/seed-schedule-rules.js for the schema and defaults).
 *
 * Every timed service — weekday Shacharis, weekday Mincha/Maariv, the
 * late weekday Maariv, Friday licht bentchen/Mincha, Shabbos
 * Shacharis/Mincha (early+late), and end-of-Shabbos — is a separate
 * row with its own time definition (fixed, or an offset formula) and
 * its own effective timeframe (always / a Gregorian date range / a
 * Hebrew-month range). Admins edit all of this from the admin panel;
 * nothing here is hardcoded anymore except the fallback used if a
 * rule is somehow missing.
 *
 * RULE RESOLUTION: for a given service + day-of-week + date, if more
 * than one rule matches (e.g. a "summer" override plus a year-round
 * default), the one with a specific (non-"always") effective window
 * wins. This is how e.g. Friday Mincha's summer/winter split works
 * without any special-cased logic here.
 */

import { GeoLocation, Zmanim, HDate } from "@hebcal/core";

export const SHUL_NAME = "Beis Hamedrash of Flatbush";
export const SHUL_LAT = 40.614636;
export const SHUL_LON = -73.945195;
export const SHUL_TZID = "America/New_York";

import { API_BASE } from "./api-base.js";

// ---------------------------------------------------------------
// Low-level hebcal / date helpers
// ---------------------------------------------------------------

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
  const m = Math.round(normalized % 60);
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/** Parses a "9:30 PM"-style string (as stored on "fixed" rules) into
 *  minutes-since-midnight. */
function parseClockTimeToMinutes(timeStr) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec((timeStr || "").trim());
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  const min = parseInt(m[2], 10);
  if (/PM/i.test(m[3])) h += 12;
  return h * 60 + min;
}

function applyRounding(minutes, roundToMinutes, direction) {
  if (!roundToMinutes) return minutes;
  if (direction === "up") return Math.ceil(minutes / roundToMinutes) * roundToMinutes;
  if (direction === "down") return Math.floor(minutes / roundToMinutes) * roundToMinutes;
  return Math.round(minutes / roundToMinutes) * roundToMinutes;
}

export function formatTime(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: SHUL_TZID,
  });
}

export function getSundayOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

/** Current weekday index (0=Sun..6=Sat) and minutes-since-midnight,
 *  both read in the SHUL's local time zone — not the visitor's
 *  browser time zone. Used for the Thursday-night display-shift
 *  decision; day-of-week here must reflect the shul's own wall clock
 *  regardless of where the site is being viewed from. */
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

/** Latest Sun–Thu sunset (as minutes-since-midnight) for the week
 *  starting at `sunday`. Logs raw per-day values to the console when
 *  window.__BMF_ZMANIM_DEBUG__ is set — useful for checking
 *  rounding-boundary cases against this library's actual precision. */
function getLatestWeekdayShkiaMinutes(sunday) {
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
    console.log(`Latest weekday shkia: ${latestDay} = ${latest.toFixed(3)} min`);
  }
  return latest;
}

function formatWeekdayRangeLabel(sunday) {
  const thursday = new Date(sunday);
  thursday.setDate(thursday.getDate() + 4);
  const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fmt(sunday)}\u2013${fmt(thursday)}`;
}

// ---------------------------------------------------------------
// Schedule rules: fetching + effective-window matching + evaluation
// ---------------------------------------------------------------

let rulesCache = null;
let rulesCachePromise = null;

/** Fetches all schedule rules from the API, cached for the page's
 *  lifetime (call clearScheduleRulesCache() if you need a fresh copy,
 *  e.g. right after saving a rule in the admin panel). */
export async function fetchScheduleRules() {
  if (rulesCache) return rulesCache;
  if (!rulesCachePromise) {
    rulesCachePromise = fetch(`${API_BASE}/schedule-rules`)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load schedule rules (${res.status})`);
        return res.json();
      })
      .then((data) => {
        rulesCache = data.rules || [];
        return rulesCache;
      });
  }
  return rulesCachePromise;
}

export function clearScheduleRulesCache() {
  rulesCache = null;
  rulesCachePromise = null;
}

function isRuleEffective(rule, date) {
  const eff = rule.effective || { type: "always" };
  if (eff.type === "gregorian") {
    const year = date.getFullYear();
    const start = new Date(year, eff.startMonth - 1, eff.startDay, 0, 0, 0, 0);
    const end = new Date(year, eff.endMonth - 1, eff.endDay, 23, 59, 59, 999);
    return start <= end ? date >= start && date <= end : date >= start || date <= end;
  }
  if (eff.type === "hebrew") {
    const month = new HDate(date).getMonth();
    return month >= eff.startHebrewMonth && month <= eff.endHebrewMonth;
  }
  return true; // "always"
}

/** Picks the best-matching rule for a service on a given day/date.
 *  A rule with a specific (non-"always") effective window is
 *  preferred over an "always" fallback when both match. */
function resolveRule(rules, service, dow, date) {
  const candidates = rules.filter(
    (r) =>
      r.service === service &&
      Array.isArray(r.daysOfWeek) &&
      r.daysOfWeek.includes(dow) &&
      isRuleEffective(r, date)
  );
  if (candidates.length === 0) return null;
  const specific = candidates.find((r) => (r.effective && r.effective.type) !== "always");
  return specific || candidates[0];
}

/** Evaluates a single rule to minutes-since-midnight for `date`.
 *  `rules` is passed through for computeTypes that depend on another
 *  rule's resolved value (e.g. Friday Mincha's "offsetCandleLighting"
 *  depends on that same Friday's candlelighting rule). */
function evaluateRuleMinutes(rule, date, rules) {
  switch (rule.computeType) {
    case "fixed":
      return parseClockTimeToMinutes(rule.fixedTime);

    case "offsetShkia": {
      const shkia = minutesSinceMidnight(getZmanim(date).sunset());
      return applyRounding(shkia + (rule.offsetMinutes || 0), rule.roundToMinutes, rule.roundDirection);
    }

    case "offsetCandleLighting": {
      const clRule = resolveRule(rules, "candlelighting", date.getDay(), date);
      const clMinutes = clRule
        ? evaluateRuleMinutes(clRule, date, rules)
        : minutesSinceMidnight(getZmanim(date).sunsetOffset(-18, true)); // fallback if missing
      return applyRounding(clMinutes + (rule.offsetMinutes || 0), rule.roundToMinutes, rule.roundDirection);
    }

    case "offsetEndOfShabbos": {
      const eosRule = resolveRule(rules, "endOfShabbos", date.getDay(), date);
      const eosMinutes = eosRule
        ? evaluateRuleMinutes(eosRule, date, rules)
        : minutesSinceMidnight(getZmanim(date).sunset()) + 50; // fallback if missing
      return applyRounding(eosMinutes + (rule.offsetMinutes || 0), rule.roundToMinutes, rule.roundDirection);
    }

    case "offsetLatestWeekdayShkia": {
      const sunday = getSundayOfWeek(date);
      const latest = getLatestWeekdayShkiaMinutes(sunday);
      const rounded = applyRounding(latest, rule.roundToMinutes, rule.roundDirection);
      return rounded + (rule.offsetMinutes || 0);
    }

    default:
      return null;
  }
}

/** Public helper: resolves + evaluates a service for one specific day,
 *  returning a formatted time string, or `fallback` if no rule matches. */
function resolveTimeString(rules, service, date, fallback = "TBD") {
  const rule = resolveRule(rules, service, date.getDay(), date);
  if (!rule) return fallback;
  const minutes = evaluateRuleMinutes(rule, date, rules);
  if (minutes === null || Number.isNaN(minutes)) return fallback;
  return formatMinutesAsClockTime(minutes);
}

// ---------------------------------------------------------------
// Weekly schedule assembly
// ---------------------------------------------------------------

/** Decides which week's Sun–Thu schedule the weekday table should
 *  show right now: the current week, unless Thursday night Maariv
 *  (shul-local time) has already passed, in which case it shifts to
 *  next week's Sunday. */
function getWeekdayDisplaySunday(date, rules) {
  const thisWeekSunday = getSundayOfWeek(date);
  const nextWeekSunday = new Date(thisWeekSunday);
  nextWeekSunday.setDate(nextWeekSunday.getDate() + 7);

  const { weekdayIndex, minutesSinceMidnight: nowMinutes } = getShulLocalNow(date);

  if (weekdayIndex >= 5) {
    return nextWeekSunday; // Friday or Saturday — this week's weekday davening is over
  }

  if (weekdayIndex === 4) {
    // Thursday — compare against this week's own Thursday Maariv time.
    const thursday = new Date(thisWeekSunday);
    thursday.setDate(thursday.getDate() + 4);
    const rule = resolveRule(rules, "mincha-maariv", 4, thursday);
    if (rule) {
      const minchaMinutes = evaluateRuleMinutes(rule, thursday, rules);
      const maarivMinutes = minchaMinutes + (rule.maarivOffsetMinutes || 0);
      if (nowMinutes >= maarivMinutes) return nextWeekSunday;
    }
  }

  return thisWeekSunday; // Sun/Mon/Tue/Wed, or Thu before Maariv
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

/** Full weekly schedule. The weekday (Sun–Thu) table reflects the
 *  Thursday-night display shift; Friday/Shabbos always reflect the
 *  actual current week containing `date`. */
export async function getWeeklySchedule(date) {
  const rules = await fetchScheduleRules();

  const weekdaySunday = getWeekdayDisplaySunday(date, rules);
  const days = [0, 1, 2, 3, 4].map((dow) => {
    const dayDate = new Date(weekdaySunday);
    dayDate.setDate(dayDate.getDate() + dow);

    const minchaRule = resolveRule(rules, "mincha-maariv", dow, dayDate);
    const minchaMinutes = minchaRule ? evaluateRuleMinutes(minchaRule, dayDate, rules) : null;
    const maarivMinutes =
      minchaMinutes !== null && minchaRule ? minchaMinutes + (minchaRule.maarivOffsetMinutes || 0) : null;

    return {
      day: WEEKDAY_NAMES[dow],
      shacharis: resolveTimeString(rules, "shacharis", dayDate),
      mincha: minchaMinutes !== null ? formatMinutesAsClockTime(minchaMinutes) : "TBD",
      maariv: maarivMinutes !== null ? formatMinutesAsClockTime(maarivMinutes) : "TBD",
      lateMaariv: resolveTimeString(rules, "lateMaariv", dayDate, null),
    };
  });

  const sunday = getSundayOfWeek(date); // actual current week — Friday/Shabbos only
  const friday = new Date(sunday);
  friday.setDate(friday.getDate() + 5);
  const saturday = new Date(sunday);
  saturday.setDate(saturday.getDate() + 6);

  const candleLightingStr = resolveTimeString(rules, "candlelighting", friday);
  const fridayMinchaRule = resolveRule(rules, "mincha", 5, friday);
  const fridayMinchaIsSpecific =
    !!fridayMinchaRule && (fridayMinchaRule.effective || {}).type !== "always";

  const shabbosMinchaLateRule = resolveRule(rules, "mincha-late", 6, saturday);
  const shabbosIsSpecific =
    !!shabbosMinchaLateRule && (shabbosMinchaLateRule.effective || {}).type !== "always";

  const weekdayRangeLabel = formatWeekdayRangeLabel(weekdaySunday);
  const hasLateMaariv = days.some((d) => d.lateMaariv !== null);

  return {
    weekdayWeekLabel: weekdayRangeLabel,
    weekdays: days,
    hasLateMaariv,
    friday: {
      day: "Friday",
      shacharis: resolveTimeString(rules, "shacharis", friday),
      candleLighting: candleLightingStr,
      mincha: resolveTimeString(rules, "mincha", friday),
      isSummerSchedule: fridayMinchaIsSpecific,
    },
    shabbos: {
      shacharis: resolveTimeString(rules, "shacharis", saturday),
      minchaEarly: resolveTimeString(rules, "mincha-early", saturday),
      minchaLate: resolveTimeString(rules, "mincha-late", saturday),
      endOfShabbos: resolveTimeString(rules, "endOfShabbos", saturday),
      isSummerSchedule: shabbosIsSpecific,
    },
  };
}

/** "Today at a glance" — the standard set of daily zmanim (raw hebcal
 *  output, not admin-configurable — these are astronomical times, not
 *  shul policy). Used on the Zmanim page's daily view. */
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
