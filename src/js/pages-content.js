/**
 * Loads admin-editable content sections (from the Pages table, via
 * /api/pages/:key) into any element on the page tagged with
 * data-section-key. If the API is unreachable or a section hasn't
 * been set by an admin yet, the element's existing static content
 * (written directly in the HTML) is left as-is — this is a graceful
 * fallback, not an error state.
 */

import { API_BASE } from "./api-base.js";

async function loadSection(el) {
  const key = el.dataset.sectionKey;
  try {
    const res = await fetch(`${API_BASE}/pages/${key}`);
    if (!res.ok) return; // fall back to static content
    const data = await res.json();
    if (data.section && data.section.content) {
      el.textContent = data.section.content;
    }
  } catch {
    // API not running / LocalStack down / offline — fall back silently.
    // This is expected during early local dev before the API server
    // is started, and shouldn't break the page.
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-section-key]").forEach(loadSection);
});
