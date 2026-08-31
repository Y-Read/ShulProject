// Shared header/footer, injected into every page so nav markup lives in
// one place. Kept framework-free on purpose — Phase 1 is a static shell;
// data-driven pages (Events, Admin) arrive in Phase 3 without needing a
// rebuild of this layer.

const NAV_LINKS = [
  { href: "/index.html", label: "Home" },
  { href: "/about.html", label: "About" },
  { href: "/zmanim.html", label: "Zmanim & Schedule" },
  { href: "/events.html", label: "Events" },
  { href: "/nashei.html", label: "Nashei" },
  { href: "/donations.html", label: "Donate" },
];

function currentPath() {
  const path = window.location.pathname;
  if (path === "/" || path.endsWith("/")) return "/index.html";
  return path;
}

// Page-specific nav logos. Add an entry here for any other page that
// should show a different mark than the main site logo; anything not
// listed falls back to "/logo.png" with no extra class.
const PAGE_LOGO_OVERRIDES = {
  "/nashei.html": { src: "/logo-nashei.png", modifierClass: "nav__brand-mark--nashei" },
};

function getNavLogo() {
  return PAGE_LOGO_OVERRIDES[currentPath()] || { src: "/logo.png", modifierClass: "" };
}

function renderHeader() {
  const active = currentPath();
  const links = NAV_LINKS.map(({ href, label }) => {
    const isActive = href === active;
    return `<a href="${href}" class="nav__link${isActive ? " nav__link--active" : ""}"${
      isActive ? ' aria-current="page"' : ""
    }>${label}</a>`;
  }).join("");

  const logo = getNavLogo();

  return `
    <div class="container nav">
      <a href="/index.html" class="nav__brand">
        <img src="${logo.src}" alt="Beis Hamedrash of Flatbush logo" class="nav__brand-mark ${logo.modifierClass}" />
        <span class="nav__brand-text">
          Beis Hamedrash of Flatbush
          <span class="nav__brand-sub">BMF</span>
        </span>
      </a>
      <nav class="nav__links" aria-label="Primary">
        ${links}
      </nav>
      <button class="nav__toggle" aria-label="Toggle menu" aria-expanded="false">
        <span></span><span></span><span></span>
      </button>
    </div>
  `;
}

function renderFooter() {
  const year = new Date().getFullYear();
  return `
    <div class="container footer__inner">
      <div>
        <p class="footer__name">Beis Hamedrash of Flatbush</p>
        <p class="footer__meta">Harav Avrom Lawrence, Rav</p>
        <p class="footer__meta">1485 East 29th St · Brooklyn, NY 11229</p>
        <p class="footer__meta">347-871-4517 · bmfshul@bmfshul.org</p>
      </div>
      <nav class="footer__links" aria-label="Footer">
        ${NAV_LINKS.map(({ href, label }) => `<a href="${href}">${label}</a>`).join("")}
      </nav>
    </div>
    <div class="container">
      <p class="footer__copyright">© ${year} Beis Hamedrash of Flatbush (BMF). All rights reserved.</p>
    </div>
  `;
}

function mountLayout() {
  const header = document.getElementById("site-header");
  const footer = document.getElementById("site-footer");
  if (header) header.innerHTML = renderHeader();
  if (footer) footer.innerHTML = renderFooter();

  const toggle = document.querySelector(".nav__toggle");
  const links = document.querySelector(".nav__links");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const isOpen = links.classList.toggle("nav__links--open");
      toggle.setAttribute("aria-expanded", String(isOpen));
    });
  }
}

document.addEventListener("DOMContentLoaded", mountLayout);
