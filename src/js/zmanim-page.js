import { getTodaysZmanim, getWeeklySchedule, SHUL_TZID } from "./zmanim.js";

const ZMAN_LABELS = [
  ["alotHaShachar", "Alot HaShachar"],
  ["sunrise", "Sunrise (Netz)"],
  ["sofZmanShma", "Sof Zman Shma"],
  ["sofZmanTfilla", "Sof Zman Tfilla"],
  ["chatzot", "Chatzot"],
  ["minchaGedola", "Mincha Gedola"],
  ["minchaKetana", "Mincha Ketana"],
  ["plagHaMincha", "Plag HaMincha"],
  ["sunset", "Shkia (Sunset)"],
  ["tzeit", "Tzeit HaKochavim"],
];

function renderTodaysZmanim() {
  const today = new Date();
  const zmanim = getTodaysZmanim(today);

  const heading = document.getElementById("zmanim-date-heading");
  if (heading) {
    const dateStr = today.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: SHUL_TZID,
    });
    heading.textContent = `Today's Zmanim \u2014 ${dateStr}`;
  }

  const grid = document.getElementById("zmanim-grid");
  if (!grid) return;
  grid.innerHTML = ZMAN_LABELS.map(
    ([key, label]) => `
      <div class="zmanim-grid__item">
        <dt>${label}</dt>
        <dd>${zmanim[key]}</dd>
      </div>
    `
  ).join("");
}

async function renderWeeklySchedule() {
  let schedule;
  try {
    schedule = await getWeeklySchedule(new Date());
  } catch (err) {
    const container = document.querySelector(".section--stone .container");
    if (container) {
      container.innerHTML = `<p class="schedule-note">Schedule is temporarily unavailable (${err.message}). Please check back soon.</p>`;
    }
    return;
  }

  const rangeNote = document.getElementById("weekday-range-note");
  if (rangeNote) {
    rangeNote.textContent = `Showing: ${schedule.weekdayWeekLabel}`;
  }

  const weekdayBody = document.querySelector("#weekday-schedule-table tbody");
  if (weekdayBody) {
    weekdayBody.innerHTML = schedule.weekdays
      .map(
        (d) => `
        <tr>
          <td>${d.day}</td>
          <td>${d.shacharis}</td>
          <td>${d.mincha}</td>
          <td>${d.maariv}</td>
          <td>${d.lateMaariv || "\u2014"}</td>
        </tr>
      `
      )
      .join("");
  }

  const fridayBody = document.querySelector("#friday-schedule-table tbody");
  if (fridayBody) {
    fridayBody.innerHTML = `
      <tr>
        <td>${schedule.friday.shacharis}</td>
        <td>${schedule.friday.candleLighting}</td>
        <td>${schedule.friday.mincha}</td>
      </tr>
    `;
  }

  // Season-note wording is intentionally generic (not "Memorial Day
  // through Labor Day" etc.) since the exact dates are now admin-
  // editable in the Schedule Rules panel and could change at any time
  // - hardcoding a specific range here would go stale.
  const seasonNote = document.getElementById("friday-season-note");
  if (seasonNote) {
    seasonNote.textContent = schedule.friday.isSummerSchedule
      ? "Summer schedule currently in effect for Friday Mincha."
      : "Standard schedule currently in effect for Friday Mincha.";
  }

  const shabbosBody = document.querySelector("#shabbos-schedule-table tbody");
  if (shabbosBody) {
    shabbosBody.innerHTML = `
      <tr>
        <td>${schedule.shabbos.shacharis}</td>
        <td>${schedule.shabbos.minchaEarly}</td>
        <td>${schedule.shabbos.minchaLate}</td>
        <td>${schedule.shabbos.endOfShabbos}</td>
      </tr>
    `;
  }

  const shabbosSeasonNote = document.getElementById("shabbos-season-note");
  if (shabbosSeasonNote) {
    shabbosSeasonNote.textContent = schedule.shabbos.isSummerSchedule
      ? "Summer schedule currently in effect for Shabbos late Mincha."
      : "Standard schedule currently in effect for Shabbos late Mincha.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderTodaysZmanim();
  renderWeeklySchedule();
});
