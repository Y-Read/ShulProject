import { API_BASE } from "./api-base.js";
const TOKEN_KEY = "bmf_admin_token";
const TOKEN_EMAIL_KEY = "bmf_admin_email";

// Fixed list of editable content sections. Adding a new admin-editable
// block elsewhere on the site just means adding its key here and
// reading it on that page — see src/js/pages-content.js.
//
// NOTE: "Hanhagah/Leadership" on the About page is intentionally NOT
// here — it's structured (repeatable name/role/bio cards), and a
// single textarea would destroy that markup if saved over it. It
// still needs to be edited directly in about.html for now; a proper
// repeatable-fields editor would be a good follow-up enhancement.
const PAGE_SECTIONS = [
  { key: "about-intro", label: "About — Intro" },
  { key: "about-history", label: "About — History" },
  { key: "nashei-intro", label: "Nashei — Intro" },
  { key: "nashei-committee", label: "Nashei — Committee" },
];

function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}
function setSession(token, email) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(TOKEN_EMAIL_KEY, email);
}
function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_EMAIL_KEY);
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function showView(loggedIn) {
  document.getElementById("admin-login-view").hidden = loggedIn;
  document.getElementById("admin-dashboard-view").hidden = !loggedIn;
}

// --- Login ---

function initLogin() {
  const form = document.getElementById("admin-login-form");
  const errorEl = document.getElementById("admin-login-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    try {
      const data = await apiFetch("/login", {
        method: "POST",
        body: JSON.stringify({
          email: fd.get("email"),
          password: fd.get("password"),
        }),
      });
      setSession(data.token, fd.get("email"));
      enterDashboard();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    }
  });

  document.getElementById("admin-logout-btn").addEventListener("click", () => {
    clearSession();
    showView(false);
  });
}

function enterDashboard() {
  showView(true);
  document.getElementById("admin-signed-in-as").textContent =
    `Signed in as ${sessionStorage.getItem(TOKEN_EMAIL_KEY)}`;
  loadEvents();
  loadPages();
  loadRules();
  loadShiurim();
  loadYomTov();
}

// --- Events ---

let cachedEvents = [];

async function loadEvents() {
  const data = await apiFetch("/events");
  cachedEvents = data.events || [];
  renderEventsTable();
}

function renderEventsTable() {
  const tbody = document.querySelector("#events-admin-table tbody");
  tbody.innerHTML = cachedEvents
    .map(
      (ev) => `
      <tr>
        <td>${ev.date}${ev.time ? " " + ev.time : ""}</td>
        <td>${escapeHtml(ev.title)}</td>
        <td>${escapeHtml(ev.category || "")}</td>
        <td>${ev.audienceNashei ? "Yes" : ""}</td>
        <td class="admin-row-actions">
          <button class="btn btn--outline admin-btn-sm" data-edit="${ev.eventId}">Edit</button>
          <button class="btn btn--outline admin-btn-sm" data-delete="${ev.eventId}">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => startEditEvent(btn.dataset.edit));
  });
  tbody.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => deleteEvent(btn.dataset.delete));
  });
}

function startEditEvent(eventId) {
  const ev = cachedEvents.find((e) => e.eventId === eventId);
  if (!ev) return;
  const form = document.getElementById("event-form");
  form.eventId.value = ev.eventId;
  form.title.value = ev.title || "";
  form.date.value = ev.date || "";
  form.time.value = ev.time || "";
  form.category.value = ev.category || "";
  form.audienceNashei.checked = Boolean(ev.audienceNashei);
  form.description.value = ev.description || "";
  document.getElementById("event-form-cancel").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function deleteEvent(eventId) {
  if (!confirm("Delete this event?")) return;
  try {
    await apiFetch(`/events/${eventId}`, { method: "DELETE" });
    await loadEvents();
  } catch (err) {
    alert(`Failed to delete: ${err.message}`);
  }
}

function resetEventForm() {
  const form = document.getElementById("event-form");
  form.reset();
  form.eventId.value = "";
  document.getElementById("event-form-cancel").hidden = true;
}

function initEventForm() {
  const form = document.getElementById("event-form");
  const errorEl = document.getElementById("event-form-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const eventId = fd.get("eventId");
    const payload = {
      title: fd.get("title"),
      date: fd.get("date"),
      time: fd.get("time"),
      category: fd.get("category"),
      description: fd.get("description"),
      audienceNashei: form.audienceNashei.checked,
    };

    try {
      if (eventId) {
        await apiFetch(`/events/${eventId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/events", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      resetEventForm();
      await loadEvents();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    }
  });

  document.getElementById("event-form-cancel").addEventListener("click", resetEventForm);
}

// --- Pages ---

async function loadPages() {
  const list = document.getElementById("pages-admin-list");
  list.innerHTML = PAGE_SECTIONS.map(
    (s) => `
    <div class="admin-page-editor">
      <label for="page-${s.key}">${s.label}</label>
      <textarea id="page-${s.key}" data-section="${s.key}" rows="4"></textarea>
      <button class="btn btn--outline admin-btn-sm" data-save-section="${s.key}">Save</button>
      <span class="admin-save-status" data-status="${s.key}"></span>
    </div>
  `
  ).join("");

  for (const s of PAGE_SECTIONS) {
    try {
      const data = await apiFetch(`/pages/${s.key}`);
      const textarea = document.getElementById(`page-${s.key}`);
      textarea.value = data.section ? data.section.content : "";
    } catch {
      // leave blank — admin can still write and save a new value
    }
  }

  list.querySelectorAll("[data-save-section]").forEach((btn) => {
    btn.addEventListener("click", () => savePageSection(btn.dataset.saveSection));
  });
}

async function savePageSection(key) {
  const textarea = document.getElementById(`page-${key}`);
  const statusEl = document.querySelector(`[data-status="${key}"]`);
  statusEl.textContent = "Saving...";
  try {
    await apiFetch(`/pages/${key}`, {
      method: "PUT",
      body: JSON.stringify({ content: textarea.value }),
    });
    statusEl.textContent = "Saved.";
    setTimeout(() => (statusEl.textContent = ""), 2000);
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
  }
}

// --- Schedule Rules ---

const HEBREW_MONTH_NAMES = {
  1: "Nisan", 2: "Iyar", 3: "Sivan", 4: "Tamuz", 5: "Av", 6: "Elul",
  7: "Tishrei", 8: "Cheshvan", 9: "Kislev", 10: "Teves", 11: "Shvat", 12: "Adar",
};

const SERVICE_LABELS = {
  shacharis: "Shacharis",
  "mincha-maariv": "Weekday Mincha/Maariv",
  lateMaariv: "Late Weekday Maariv",
  candlelighting: "Licht Bentchen",
  mincha: "Friday Mincha",
  "mincha-early": "Shabbos Mincha (Early)",
  "mincha-late": "Shabbos Mincha (Late)",
  endOfShabbos: "End of Shabbos",
};

const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

let cachedRules = [];

async function loadRules() {
  const data = await apiFetch("/schedule-rules");
  cachedRules = data.rules || [];
  renderRulesTable();
}

function describeComputeType(rule) {
  switch (rule.computeType) {
    case "fixed":
      return `Fixed: ${rule.fixedTime || "?"}`;
    case "offsetShkia":
      return `Shkia ${formatOffset(rule.offsetMinutes)}${describeRounding(rule)}`;
    case "offsetCandleLighting":
      return `Licht bentchen ${formatOffset(rule.offsetMinutes)}${describeRounding(rule)}`;
    case "offsetEndOfShabbos":
      return `End of Shabbos ${formatOffset(rule.offsetMinutes)}${describeRounding(rule)}`;
    case "offsetLatestWeekdayShkia":
      return `Latest weekday shkia${describeRounding(rule)} ${formatOffset(rule.offsetMinutes)}, Maariv +${rule.maarivOffsetMinutes ?? "?"}m`;
    default:
      return rule.computeType;
  }
}

function formatOffset(mins) {
  if (mins === null || mins === undefined) return "";
  return mins >= 0 ? `+${mins}m` : `${mins}m`;
}

function describeRounding(rule) {
  if (!rule.roundToMinutes) return "";
  return ` (round ${rule.roundDirection || "nearest"} to ${rule.roundToMinutes}m)`;
}

function describeEffective(rule) {
  const eff = rule.effective || { type: "always" };
  if (eff.type === "gregorian") {
    return `${eff.startMonth}/${eff.startDay} \u2013 ${eff.endMonth}/${eff.endDay}`;
  }
  if (eff.type === "hebrew") {
    return `${HEBREW_MONTH_NAMES[eff.startHebrewMonth] || "?"} \u2013 ${HEBREW_MONTH_NAMES[eff.endHebrewMonth] || "?"}`;
  }
  return "Always";
}

function renderRulesTable() {
  const tbody = document.querySelector("#rules-admin-table tbody");
  tbody.innerHTML = cachedRules
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.label)}</td>
        <td>${escapeHtml(SERVICE_LABELS[r.service] || r.service)}</td>
        <td>${(r.daysOfWeek || []).map((d) => DAY_ABBR[d]).join(", ")}</td>
        <td>${escapeHtml(describeComputeType(r))}</td>
        <td>${escapeHtml(describeEffective(r))}</td>
        <td class="admin-row-actions">
          <button class="btn btn--outline admin-btn-sm" data-edit-rule="${r.ruleId}">Edit</button>
          <button class="btn btn--outline admin-btn-sm" data-delete-rule="${r.ruleId}">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-edit-rule]").forEach((btn) => {
    btn.addEventListener("click", () => startEditRule(btn.dataset.editRule));
  });
  tbody.querySelectorAll("[data-delete-rule]").forEach((btn) => {
    btn.addEventListener("click", () => deleteRule(btn.dataset.deleteRule));
  });
}

function updateRuleFormVisibility() {
  const form = document.getElementById("rule-form");
  const computeType = form.computeType.value;
  const effectiveType = form.effectiveType.value;

  document.getElementById("rule-fixed-fields").hidden = computeType !== "fixed";
  document.getElementById("rule-offset-fields").hidden = computeType === "fixed";
  document.getElementById("rule-maariv-offset-field").hidden =
    computeType !== "offsetLatestWeekdayShkia";

  document.getElementById("rule-gregorian-fields").hidden = effectiveType !== "gregorian";
  document.getElementById("rule-hebrew-fields").hidden = effectiveType !== "hebrew";
}

function startEditRule(ruleId) {
  const rule = cachedRules.find((r) => r.ruleId === ruleId);
  if (!rule) return;
  const form = document.getElementById("rule-form");

  form.ruleId.value = rule.ruleId;
  form.label.value = rule.label || "";
  form.service.value = rule.service || "";

  form.querySelectorAll('input[name="daysOfWeek"]').forEach((cb) => {
    cb.checked = (rule.daysOfWeek || []).includes(Number(cb.value));
  });

  form.computeType.value = rule.computeType || "fixed";
  form.fixedTime.value = rule.fixedTime || "";
  form.offsetMinutes.value = rule.offsetMinutes ?? "";
  form.roundToMinutes.value = rule.roundToMinutes ?? "";
  form.roundDirection.value = rule.roundDirection || "";
  form.maarivOffsetMinutes.value = rule.maarivOffsetMinutes ?? "";

  const eff = rule.effective || { type: "always" };
  form.effectiveType.value = eff.type || "always";
  form.startMonth.value = eff.startMonth ?? "";
  form.startDay.value = eff.startDay ?? "";
  form.endMonth.value = eff.endMonth ?? "";
  form.endDay.value = eff.endDay ?? "";
  form.startHebrewMonth.value = eff.startHebrewMonth ?? "2";
  form.endHebrewMonth.value = eff.endHebrewMonth ?? "5";

  updateRuleFormVisibility();
  document.getElementById("rule-form-cancel").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function deleteRule(ruleId) {
  if (!confirm("Delete this schedule rule?")) return;
  try {
    await apiFetch(`/schedule-rules/${ruleId}`, { method: "DELETE" });
    await loadRules();
  } catch (err) {
    alert(`Failed to delete: ${err.message}`);
  }
}

function resetRuleForm() {
  const form = document.getElementById("rule-form");
  form.reset();
  form.ruleId.value = "";
  document.getElementById("rule-form-cancel").hidden = true;
  updateRuleFormVisibility();
}

function initRuleForm() {
  const form = document.getElementById("rule-form");
  const errorEl = document.getElementById("rule-form-error");

  form.computeType.addEventListener("change", updateRuleFormVisibility);
  form.effectiveType.addEventListener("change", updateRuleFormVisibility);
  updateRuleFormVisibility();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const ruleId = fd.get("ruleId");

    const daysOfWeek = Array.from(
      form.querySelectorAll('input[name="daysOfWeek"]:checked')
    ).map((cb) => Number(cb.value));

    const computeType = fd.get("computeType");
    const effectiveType = fd.get("effectiveType");

    const payload = {
      label: fd.get("label"),
      service: fd.get("service"),
      daysOfWeek,
      computeType,
      fixedTime: computeType === "fixed" ? fd.get("fixedTime") : null,
      offsetMinutes:
        computeType !== "fixed" && fd.get("offsetMinutes") !== ""
          ? Number(fd.get("offsetMinutes"))
          : null,
      roundToMinutes: fd.get("roundToMinutes") !== "" ? Number(fd.get("roundToMinutes")) : null,
      roundDirection: fd.get("roundDirection") || null,
      maarivOffsetMinutes:
        computeType === "offsetLatestWeekdayShkia" && fd.get("maarivOffsetMinutes") !== ""
          ? Number(fd.get("maarivOffsetMinutes"))
          : null,
      effective:
        effectiveType === "gregorian"
          ? {
              type: "gregorian",
              startMonth: Number(fd.get("startMonth")),
              startDay: Number(fd.get("startDay")),
              endMonth: Number(fd.get("endMonth")),
              endDay: Number(fd.get("endDay")),
            }
          : effectiveType === "hebrew"
          ? {
              type: "hebrew",
              startHebrewMonth: Number(fd.get("startHebrewMonth")),
              endHebrewMonth: Number(fd.get("endHebrewMonth")),
            }
          : { type: "always" },
    };

    if (daysOfWeek.length === 0) {
      errorEl.textContent = "Select at least one day this rule applies to.";
      errorEl.hidden = false;
      return;
    }

    try {
      if (ruleId) {
        await apiFetch(`/schedule-rules/${ruleId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/schedule-rules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      resetRuleForm();
      await loadRules();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    }
  });

  document.getElementById("rule-form-cancel").addEventListener("click", resetRuleForm);
}

// --- Shiurim ---

let cachedShiurim = [];

async function loadShiurim() {
  const data = await apiFetch("/shiurim");
  cachedShiurim = data.shiurim || [];
  renderShiurimTable();
}

function renderShiurimTable() {
  const tbody = document.querySelector("#shiurim-admin-table tbody");
  tbody.innerHTML = cachedShiurim
    .map(
      (s) => `
      <tr>
        <td>${escapeHtml(s.title)}</td>
        <td>${escapeHtml(s.schedule)}</td>
        <td>${escapeHtml(s.maggidShiur || "")}</td>
        <td class="admin-row-actions">
          <button class="btn btn--outline admin-btn-sm" data-edit-shiur="${s.shiurId}">Edit</button>
          <button class="btn btn--outline admin-btn-sm" data-delete-shiur="${s.shiurId}">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-edit-shiur]").forEach((btn) => {
    btn.addEventListener("click", () => startEditShiur(btn.dataset.editShiur));
  });
  tbody.querySelectorAll("[data-delete-shiur]").forEach((btn) => {
    btn.addEventListener("click", () => deleteShiur(btn.dataset.deleteShiur));
  });
}

function startEditShiur(shiurId) {
  const shiur = cachedShiurim.find((s) => s.shiurId === shiurId);
  if (!shiur) return;
  const form = document.getElementById("shiur-form");
  form.shiurId.value = shiur.shiurId;
  form.title.value = shiur.title || "";
  form.schedule.value = shiur.schedule || "";
  form.maggidShiur.value = shiur.maggidShiur || "";
  form.location.value = shiur.location || "";
  form.notes.value = shiur.notes || "";
  document.getElementById("shiur-form-cancel").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function deleteShiur(shiurId) {
  if (!confirm("Delete this shiur?")) return;
  try {
    await apiFetch(`/shiurim/${shiurId}`, { method: "DELETE" });
    await loadShiurim();
  } catch (err) {
    alert(`Failed to delete: ${err.message}`);
  }
}

function resetShiurForm() {
  const form = document.getElementById("shiur-form");
  form.reset();
  form.shiurId.value = "";
  document.getElementById("shiur-form-cancel").hidden = true;
}

function initShiurForm() {
  const form = document.getElementById("shiur-form");
  const errorEl = document.getElementById("shiur-form-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const shiurId = fd.get("shiurId");
    const payload = {
      title: fd.get("title"),
      schedule: fd.get("schedule"),
      maggidShiur: fd.get("maggidShiur"),
      location: fd.get("location"),
      notes: fd.get("notes"),
    };

    try {
      if (shiurId) {
        await apiFetch(`/shiurim/${shiurId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/shiurim", { method: "POST", body: JSON.stringify(payload) });
      }
      resetShiurForm();
      await loadShiurim();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    }
  });

  document.getElementById("shiur-form-cancel").addEventListener("click", resetShiurForm);
}

// --- Yom Tov Schedules ---

let cachedYomTov = [];

async function loadYomTov() {
  const data = await apiFetch("/yom-tov");
  cachedYomTov = data.schedules || [];
  renderYomTovTable();
}

function renderYomTovTable() {
  const tbody = document.querySelector("#yomtov-admin-table tbody");
  tbody.innerHTML = cachedYomTov
    .map(
      (yt) => `
      <tr>
        <td>${escapeHtml(yt.holidayName)}</td>
        <td>${escapeHtml(yt.dateRangeLabel || "")}</td>
        <td class="admin-row-actions">
          <button class="btn btn--outline admin-btn-sm" data-edit-yomtov="${yt.yomTovId}">Edit</button>
          <button class="btn btn--outline admin-btn-sm" data-delete-yomtov="${yt.yomTovId}">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-edit-yomtov]").forEach((btn) => {
    btn.addEventListener("click", () => startEditYomTov(btn.dataset.editYomtov));
  });
  tbody.querySelectorAll("[data-delete-yomtov]").forEach((btn) => {
    btn.addEventListener("click", () => deleteYomTov(btn.dataset.deleteYomtov));
  });
}

function startEditYomTov(yomTovId) {
  const yt = cachedYomTov.find((y) => y.yomTovId === yomTovId);
  if (!yt) return;
  const form = document.getElementById("yomtov-form");
  form.yomTovId.value = yt.yomTovId;
  form.holidayName.value = yt.holidayName || "";
  form.dateRangeLabel.value = yt.dateRangeLabel || "";
  form.sortDate.value = yt.sortDate || "";
  form.scheduleText.value = yt.scheduleText || "";
  document.getElementById("yomtov-form-cancel").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function deleteYomTov(yomTovId) {
  if (!confirm("Delete this Yom Tov schedule?")) return;
  try {
    await apiFetch(`/yom-tov/${yomTovId}`, { method: "DELETE" });
    await loadYomTov();
  } catch (err) {
    alert(`Failed to delete: ${err.message}`);
  }
}

function resetYomTovForm() {
  const form = document.getElementById("yomtov-form");
  form.reset();
  form.yomTovId.value = "";
  document.getElementById("yomtov-form-cancel").hidden = true;
}

function initYomTovForm() {
  const form = document.getElementById("yomtov-form");
  const errorEl = document.getElementById("yomtov-form-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const yomTovId = fd.get("yomTovId");
    const payload = {
      holidayName: fd.get("holidayName"),
      dateRangeLabel: fd.get("dateRangeLabel"),
      sortDate: fd.get("sortDate"),
      scheduleText: fd.get("scheduleText"),
    };

    try {
      if (yomTovId) {
        await apiFetch(`/yom-tov/${yomTovId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/yom-tov", { method: "POST", body: JSON.stringify(payload) });
      }
      resetYomTovForm();
      await loadYomTov();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    }
  });

  document.getElementById("yomtov-form-cancel").addEventListener("click", resetYomTovForm);
}

// --- Utility ---

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

document.addEventListener("DOMContentLoaded", () => {
  initLogin();
  initEventForm();
  initRuleForm();
  initShiurForm();
  initYomTovForm();
  if (getToken()) {
    enterDashboard();
  } else {
    showView(false);
  }
});
