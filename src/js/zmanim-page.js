import { API_BASE } from "./api-base.js";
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
  const lateMaarivHeader = document.getElementById("late-maariv-header");
  if (lateMaarivHeader) lateMaarivHeader.hidden = !schedule.hasLateMaariv;

  if (weekdayBody) {
    weekdayBody.innerHTML = schedule.weekdays
      .map(
        (d) => `
        <tr>
          <td>${d.day}</td>
          <td>${d.shacharis}</td>
          <td>${d.mincha}</td>
          <td>${d.maariv}</td>
          ${schedule.hasLateMaariv ? `<td>${d.lateMaariv || "\u2014"}</td>` : ""}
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

async function renderShiurim() {
  const container = document.getElementById("shiurim-list");
  if (!container) return;
  try {
    const res = await fetch(`${API_BASE}/shiurim`);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();
    const shiurim = data.shiurim || [];
    if (shiurim.length === 0) {
      container.innerHTML = `<p class="schedule-note">No shiurim posted yet.</p>`;
      return;
    }
    container.innerHTML = shiurim
      .map(
        (s) => `
        <article class="shiur-card">
          <h3>${escapeHtml(s.title)}</h3>
          <span class="shiur-card__schedule">${escapeHtml(s.schedule)}</span>
          ${s.maggidShiur ? `<p class="shiur-card__meta">Given by ${escapeHtml(s.maggidShiur)}</p>` : ""}
          ${s.location ? `<p class="shiur-card__meta">${escapeHtml(s.location)}</p>` : ""}
        </article>
      `
      )
      .join("");
  } catch {
    container.innerHTML = `<p class="schedule-note">Shiurim aren't available right now.</p>`;
  }
}

async function renderYomTov() {
  const container = document.getElementById("yom-tov-list");
  if (!container) return;
  try {
    const res = await fetch(`${API_BASE}/yom-tov`);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();
    const schedules = data.schedules || [];
    if (schedules.length === 0) {
      container.innerHTML = `<p class="schedule-note">No Yom Tov schedules posted yet.</p>`;
      return;
    }
    container.innerHTML = schedules
      .map(
        (yt) => `
        <article class="yom-tov-card">
          <h3>${escapeHtml(yt.holidayName)}</h3>
          ${yt.dateRangeLabel ? `<span class="yom-tov-card__range">${escapeHtml(yt.dateRangeLabel)}</span>` : ""}
          <p class="yom-tov-card__schedule">${escapeHtml(yt.scheduleText)}</p>
        </article>
      `
      )
      .join("");
  } catch {
    container.innerHTML = `<p class="schedule-note">Yom Tov schedules aren't available right now.</p>`;
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

document.addEventListener("DOMContentLoaded", () => {
  renderTodaysZmanim();
  renderWeeklySchedule();
  renderShiurim();
  renderYomTov();
});
