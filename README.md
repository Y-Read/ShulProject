# Beis Hamedrash of Flatbush (BMF) - Website

## Status

- **Phase 1** (static shell) - done
- **Phase 2** (zmanim & schedule) - done
- **Phase 3** (admin panel & data-driven content) - done, this section

## Running the full stack locally

Three moving pieces need to be running together: LocalStack (fake AWS),
the local API server (wraps the Lambda-shaped functions), and Vite
(the frontend).

### 1. Start LocalStack

```powershell
lstk start
powershell -ExecutionPolicy Bypass -File .\setup-localstack.ps1
```

This creates the `Events`, `Pages`, and `AdminUsers` DynamoDB tables,
the S3 hosting bucket, Route 53 zone, and SES identity, all inside
LocalStack's free Community edition. The script uses `lstk aws ...`
(lstk's built-in proxy to the host `aws` CLI, with endpoint/credentials
already configured since you're logged in) — you still need the
official AWS CLI installed (`aws --version`), lstk proxies to it
rather than replacing it.

*(`docker-compose.yml` and `setup-localstack.sh` also exist for
anyone not using lstk — same result via `docker compose up -d` +
bash. The `lstk`/`.ps1` combo is the one to use here.)*

### 2. Seed an admin login and default schedule rules (one-time)

```powershell
$env:AWS_ENDPOINT_URL = "http://localhost:4566"
npm run seed:admin -- you@bmfshul.org somepassword
npm run seed:schedule-rules
```

### 3. Install dependencies (first time only)

```powershell
npm install
```

### 4. Run the site + API together

```powershell
$env:AWS_ENDPOINT_URL = "http://localhost:4566"
npm run dev:full
```

This runs Vite (`localhost:3000`) and the local API server
(`localhost:4000`) side by side. Or run them separately in two
terminals if you'd rather see their logs apart:

```powershell
$env:AWS_ENDPOINT_URL = "http://localhost:4566"
npm run dev:api
```
```powershell
npm run dev
```

## Pages

- `/index.html` - Home
- `/about.html` - About (intro/history sections are admin-editable; Hanhagah stays static HTML for now, see note below)
- `/zmanim.html` - live zmanim + weekly schedule, computed client-side
- `/events.html` - live events list, reads from the `Events` table
- `/nashei.html` - intro/committee sections admin-editable, events list filtered to "nashei" category
- `/donations.html` - placeholder (Phase 4 - ShulCloud link/embed)
- `/admin.html` - login + Events/Pages editor, **not linked from public nav**

## Admin panel (`/admin.html`)

Log in with the credentials you seeded above. From the dashboard you can:
- Create, edit, and delete events (title, date, time, category, description)
- Edit the plain-text content sections listed below
- Add, edit, and delete Schedule Rules (see below) - every davening time on the Zmanim page

**Editable content sections:** `about-intro`, `about-history`,
`nashei-intro`, `nashei-committee`.

**Not yet editable via the admin panel:** the Hanhagah/Leadership cards
on the About page are structured (repeatable name/role/bio entries),
not a single text block, so they're excluded from the simple
text-editor mechanism on purpose - editing them means changing the
markup directly in `about.html`. A proper repeatable-fields editor for
this would be a good follow-up.

**Nashei events:** checking "Nashei event" on an event (a real flag,
not a category-text match) makes it show up **only** on the Nashei
page's events section - it's excluded from the main Events page
entirely. Category is still a separate free-text field for display
(e.g. "Shiur", "Kiddush") and doesn't affect where the event shows up.

**Shiurim:** shown in a sidebar next to the weekly schedule on the
Zmanim page. Each entry is a title, a free-text schedule string (write
it however reads best - "Sunday 8:00 AM" or "Nightly after Maariv"),
who gives it, and an optional location.

**Yom Tov Schedules:** shown below the weekly schedule on the Zmanim
page. Each entry is a holiday name, an optional display date range,
and a free-text schedule (one line per service is the natural way to
write it, e.g. "Shacharis: 8:00 AM"). Deliberately not tied to the
Schedule Rules engine below - Yom Tov davening varies too much in
structure year to year (Rosh Hashana's two days and Musaf, Yom
Kippur's Kol Nidrei and Neilah, etc.) to model generically, so this is
just free text the admin updates before each Yom Tov.

## Schedule Rules (the zmanim engine)

Nothing on the Zmanim page is hardcoded anymore. Every davening time -
weekday Shacharis, weekday Mincha/Maariv, the late weekday Maariv,
Friday licht bentchen/Mincha, Shabbos Shacharis/Mincha (early+late),
and end-of-Shabbos - is a row in the `ScheduleRules` table, edited from
the admin panel.

**Each rule has:**
- **Which days** it applies to (Sun-Sat checkboxes)
- **How the time is set** - a fixed time, or a formula: an offset (in
  minutes, can be negative) from shkia, from that day's licht
  bentchen, or from end-of-Shabbos, with optional rounding. The
  weekday Mincha/Maariv pairing has its own formula (latest Sun-Thu
  shkia, optionally rounded, plus an offset, with Maariv set some
  number of minutes after Mincha).
- **An effective timeframe** - always, a specific civil-calendar date
  range (e.g. Memorial Day-Labor Day for Friday's summer Mincha), or a
  specific Hebrew-month range (e.g. Iyar-Av for Shabbos's summer late
  Mincha).

**Resolution order:** when two rules could both apply on the same day
(a seasonal override plus a year-round default, e.g. Friday Mincha has
both a "Summer" rule with a specific date range and a "Default" rule
that's always active), the one with a specific (non-"always")
timeframe wins. This is why the seed data ships with pairs like
`friday-mincha-summer` / `friday-mincha-default` rather than one rule
with an if/else baked in - it's genuinely two separate, independently
editable rows.

**Out-of-season columns disappear automatically:** the Late Maariv
column on the weekday table only shows up if at least one day in the
displayed week actually has an active `lateMaariv` rule. Give that
rule an effective timeframe covering only the months it should run
(e.g. not summer), and the column vanishes on its own outside that
window - no separate toggle needed.

**Seeding:** `npm run seed:schedule-rules` populates the table with
the 13 default rules (matching the schedule as previously hardcoded,
plus the new Late Weekday Maariv at 9:30 PM). Re-running it resets
those specific rule IDs back to these defaults - don't rerun it after
customizing rules in the admin panel, or your edits will be
overwritten.

## Architecture note: local dev vs. production

`functions/*.js` contain the actual business logic (Events/Pages/
Schedule Rules CRUD, login) as plain async functions, each also
wrapped in a `handler`
export shaped for API Gateway + Lambda. Locally, `server/local-server.js`
is a thin Express wrapper that calls those same functions directly over
plain HTTP - this exists only because API Gateway isn't available on
LocalStack's free Community tier, not because the logic differs. In
production, the same `functions/*.js` files deploy as real Lambdas
behind real API Gateway, with `AWS_ENDPOINT_URL` unset so `functions/lib/db.js`
talks to real DynamoDB instead of LocalStack.

`functions/` and `server/` each have their own `package.json` with
`"type": "commonjs"` - this overrides the root `package.json`'s
`"type": "module"` (needed for Vite's ESM frontend code) just for
those subtrees, since the backend code uses `require`/`module.exports`.

## Build for deploy

```powershell
npm run build
```

Outputs to `dist/`. Note: this only builds the static frontend - the
Lambda functions in `functions/` deploy separately (see project plan
for the Phase 5 API Gateway + real-AWS deployment steps).

## What's next (Phase 4)

Donations page - fund descriptions plus a link/embed to the shul's
ShulCloud-hosted donation page. Needs the ShulCloud subdomain/embed
code from whoever manages the shul's ShulCloud account.

## Production deploy
See [DEPLOY.md](DEPLOY.md): Amplify Hosting for the frontend, Terraform (`infra/`) for
DynamoDB + one Lambda behind a Function URL. `VITE_API_BASE` points the frontend at the API.
