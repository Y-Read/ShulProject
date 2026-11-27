import { API_BASE } from "./api-base.js";

function formatEventDate(dateStr) {
  if (!dateStr) return "";
  // dateStr is yyyy-mm-dd; parse as local, not UTC, to avoid off-by-one-day
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

function renderEvent(ev) {
  return `
    <article class="event-card">
      <div class="event-card__date">
        <span class="event-card__date-label">${formatEventDate(ev.date)}</span>
        ${ev.time ? `<span class="event-card__time">${escapeHtml(ev.time)}</span>` : ""}
      </div>
      <div class="event-card__body">
        <h3>${escapeHtml(ev.title)}</h3>
        ${ev.category ? `<span class="eyebrow">${escapeHtml(ev.category)}</span>` : ""}
        ${ev.description ? `<p>${escapeHtml(ev.description)}</p>` : ""}
      </div>
    </article>
  `;
}

/**
 * Fetches events and renders them into `container`.
 * @param {HTMLElement} container
 * @param {Object} [opts]
 * @param {"nashei-only"|"exclude-nashei"} [opts.audience] - filters on
 *   the event's explicit `audienceNashei` flag (not category text):
 *   "nashei-only" shows only Nashei-flagged events, "exclude-nashei"
 *   hides them. Omit to show everything.
 * @param {string} [opts.emptyMessage]
 */
export async function renderEventsList(container, opts = {}) {
  const { audience, emptyMessage = "No upcoming events posted yet." } = opts;

  try {
    const res = await fetch(`${API_BASE}/events`);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();
    let events = data.events || [];

    // Only show today-or-later events, soonest first.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    events = events.filter((ev) => {
      if (!ev.date) return false;
      const [y, m, d] = ev.date.split("-").map(Number);
      return new Date(y, m - 1, d) >= today;
    });

    if (audience === "nashei-only") {
      events = events.filter((ev) => ev.audienceNashei === true);
    } else if (audience === "exclude-nashei") {
      events = events.filter((ev) => ev.audienceNashei !== true);
    }

    if (events.length === 0) {
      container.innerHTML = `<p class="schedule-note">${emptyMessage}</p>`;
      return;
    }

    container.innerHTML = events.map(renderEvent).join("");
  } catch {
    // API not running yet (e.g. LocalStack/local API server not started).
    // Fail quietly with a friendly message rather than a broken page.
    container.innerHTML = `<p class="schedule-note">Events aren't available right now — check back soon.</p>`;
  }
}
