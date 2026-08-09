# Beis Hamedrash of Flatbush (BMF) — Website

## Phase 1 status: static shell — done

- Vite multi-page project (no framework — plain HTML/CSS/JS)
- Shared nav + footer injected via `src/js/layout.js`, so every page
  shares one source of truth for the header/footer markup
- Design system in `src/css/tokens.css` — colors, type, spacing tokens
- Home (`index.html`) and About (`about.html`) are built out with real
  content structure (placeholder copy, ready to swap for the shul's
  actual text)
- Zmanim, Events, Donations, and Admin pages exist as lightweight
  placeholders so nav links resolve — each notes which phase wires it up

## Running locally

```bash
npm install
npm run dev
```

Opens at `http://localhost:3000`. Pages:
- `/index.html` — Home
- `/about.html` — About
- `/zmanim.html` — placeholder (Phase 2)
- `/events.html` — placeholder (Phase 3)
- `/nashei.html` — built out, static content (structure ready for Phase 3 admin editing)
- `/donations.html` — placeholder (Phase 4)
- `/admin.html` — placeholder (Phase 3), not linked from public nav

## Build for deploy

```bash
npm run build
```

Outputs to `dist/`.

## What's next (Phase 2)

Wire `@hebcal/core` into `zmanim.html` for client-side zmanim
calculation. Needs the shul's coordinates and halachic offsets
(candle lighting minutes, Mincha-before-shkia rule, etc.) — confirm
with the rabbi/gabbai before hardcoding any config.

## Notes on content marked for Phase 3

In `about.html`, sections are commented with the `Pages` DynamoDB
section key they'll eventually read from (e.g. `about-history`,
`about-leadership`). For now the content is static HTML — swap it
directly until the admin panel and Lambda CRUD functions exist.
