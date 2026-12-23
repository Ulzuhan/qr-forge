# QR-Forge

Dynamic and static QR codes, self-hosted. The printed QR never changes: you change where it points.

**React in the browser, Go on the server.** Since 0.6.0, a single Go process
serves the API, authentication, redirects and embedded Vite assets. QR previews
and PNG/SVG/PDF generation stay in the browser. The production image has no Node,
npm or browser runtime; Node is needed only to build the frontend and run tests.

[![CI](https://github.com/Ulzuhan/qr-forge/actions/workflows/ci.yml/badge.svg)](https://github.com/Ulzuhan/qr-forge/actions/workflows/ci.yml)
[![Container image](https://github.com/Ulzuhan/qr-forge/actions/workflows/docker.yml/badge.svg)](https://github.com/Ulzuhan/qr-forge/pkgs/container/qr-forge)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![One printed QR, its destination changed from the summer menu to the autumn menu without reprinting anything](assets/screenshot.jpg)

- **Dynamic** QR codes encode `<public URL>/r/<slug>`. You can edit the destination without reprinting the code. QR-Forge counts visits to that address.
- **Static** QR codes encode a URL, Wi-Fi settings, email, plain text, a contact, a calendar event or a location directly. They work without QR-Forge and have no scan history here.

## Using the editor

English, Spanish, French and German are available throughout the interface. Choose
a language in the header or open the home page with `?lang=en`, `?lang=es`,
`?lang=fr` or `?lang=de`. Switching languages preserves the current draft.

Select a code in the list for a preview and PNG or SVG downloads. A dynamic
destination change shows both URLs before confirmation. Cancel to keep editing
without changing the redirect. For a static QR, editing the title or other
metadata preserves the encoded data. Use **Replace image** to change the saved
content, then download and print the new image. Existing prints still encode
the original content.

If another tab saved a change first, the editor keeps your draft and offers
to open the latest version in a new tab. Compare the two before applying the
changes you still want. The same check protects pausing, resuming and deletion.
API clients can send the quoted `ETag` from `GET /api/qr/{id}` as `If-Match`
on `PATCH` and `DELETE`. A stale version returns `412`. Requests without the
header retain their previous behaviour.

### Design a code

Choose **Create and design** when creating a code or open **Design** from a
preview or detail page. At `/{id}/design`, Content shows the data encoded in the
QR. For a dynamic code it also shows the current destination. Editing content
uses the existing editor. Save your design before leaving the page.

Start with a template or reuse a saved design from your account. Customize
colors, shapes, the frame, caption and logo. Switching tabs, language or theme
keeps the draft. The browser reduces a custom logo to a 160 × 160 PNG. Saving
stores that PNG with the style. Reset and save to remove the custom design.
The original file stays on the device. Printed copies keep their appearance.

The browser checks the rendered QR against its payload without opening a link.
Resolve any warnings before saving or exporting. Download PNG, SVG or a
single-page PDF at 512, 1024 or 2048 pixels wide. PDF embeds the raster at
300 dpi. Black and white is a download option and leaves your design intact.
Test a printed sample on actual phones before printing a batch.

A QR preview and its PNG and SVG downloads leave a
[four-module margin](https://www.qrcode.com/en/howto/code.html) on all four
sides. Keep that area clear when incorporating a code into a design.

## QR studio

Choose **QR studio** in the library or open `/studio/codes` after signing in.
All three views use the current account. Changing tabs or languages keeps
the draft in memory. Leaving or reloading the page discards unsaved input.

- **Create QR** prepares a static code. Contacts use vCard 3.0. Calendar
  events are converted from the selected time zone to UTC. The editor flags
  missing or ambiguous times around clock changes. For a location, select
  a preset, click the offline map or enter coordinates. The `geo:` URI stores
  a point. The receiving app decides how to open it. You can check the
  encoded data and download a graphic before saving anything to the library.
- **Import CSV** accepts UTF-8 with a header, up to 512 KiB, 40 columns and
  250 data rows. Use commas, semicolons or tabs. Download a template in the
  importer. Map a unique alias and a value. Select the type per row or use
  a common type. Examples of type values include `event`, `contact` and
  `location`. An event uses local `start` and `end` values such as
  `2027-06-19T18:30`, with `zone` set to a time zone such as `Europe/Madrid`.
  Review, fix or skip individual rows before creating the valid codes.
  The browser sends the chosen titles and QR data in small batches.
  Filenames and unmapped columns stay local. An alias becomes a private title.
- **Labels** uses a campaign, a library selection or the most recent batch.
  The sheet and ZIP use plain, high-contrast symbols with at least four
  clear modules around each code. Some dense SVG exports include extra space
  to improve reading on small displays. Existing redirects keep their printed
  URLs. For custom artwork use the original design editor. Choose A4 or
  Letter, dimensions, margins, optional cut marks, copies and a starting
  position. Print at **100%**.
  Test the first and last labels after cutting. A ZIP includes SVG files and
  an `index.csv` mapping opaque references to source rows for imported codes.

Imported codes count toward the usual account and hourly creation limits.
With the default limit of 120 creations per hour, a large batch may pause.
Keep the tab open and choose **Resume** when the limit clears. After a lost
response, the same row references can be retried safely. Confirmed rows
stay in the library. Reopening the file also checks aliases against saved
titles. Use the original tab to continue the same batch.

The studio accepts encoded data up to 1,200 UTF-8 bytes per new code.
Anyone with the printed code or exported image can read its contents,
including a Wi-Fi password. A neutral filename only protects the filename.
The offline map includes [world-atlas](https://github.com/topojson/world-atlas)
geometry derived from Natural Earth. See the [license](web/src/workshop/LICENSE-world-atlas).

## Organizing a library

Switch between cards and a list with 12, 24 (default) or 48 codes per page.
Search the whole account by name, printed link, destination, description,
campaign, folder or tag. Use `#tag` for an exact tag. A Wi-Fi code can be found
by network name and an email code by recipient. Filter by creation date,
campaign, tag, type or status. An active dynamic code is marked as expiring
soon during its last seven days. Static codes have no tracking.

Select a page, keep selecting across pages or explicitly select all matching
results. Review the affected count before moving, tagging, assigning a
campaign, favoriting, pausing, resuming or downloading. Changing the filters
clears the selection. A changed or unavailable code is skipped with a reason.
If the connection drops during a write, check the unconfirmed items before
trying again. Deleting a folder only unfiles its codes. Irreversible deletion
is available on the individual detail page.

A group download creates a ZIP in the browser. Each SVG is checked against
its exact payload with two local readers and its version is checked again
before inclusion. No destination is visited. Treat these files as sensitive,
especially Wi-Fi codes. To reuse artwork, duplicate a code and review the
new destination or static content. The copy gets a new ID and starts with
zero visits. The source, its printed URL and its history stay intact.

## Reading the scan chart

A scan means a visit to the printed link. Repeat visits can count. The server
keeps returning a fresh `302` for active codes, including `HEAD` requests,
recognised previews and prefetches. Those background requests do not count or
consume the recording allowance. Automated GETs without a recognised signal
can still count. Each code records up to 30 visits per IP per minute. The
bounded queue may drop analytics under heavy load while redirects continue.
The server reports the number dropped in aggregate once per minute and on
shutdown when the count is nonzero.

On the individual code's detail page, use touch or the arrow keys to inspect
individual dates. Its 30 UTC days include
today and the preceding 29 dates, including dates with no scans. The total and
country breakdown cover the entire retained history. `countryCount` counts all
reported countries while `countries` lists the ten most frequent ones.

New records contain the time of the request and, when known, the country and a
coarse device or browser label. Scan rows omit IP addresses, referring pages and
raw User-Agent strings. The rate limiter uses a process-local key in memory.
The API also summarises older browser identifiers on read. Previous rows keep
their original values until retention removes them. Totals can include earlier
previews. Check reverse proxy logging separately.

## Comparing campaigns and exporting scans

Open **Analytics** from the library or an individual code. The private
report at `/reports/scans` starts with the last 30 complete UTC days. Select
7 or 90 days, open the calendar for today or enter an inclusive date range
of up to 365 days. The preceding period has the same length. Use Compare to
put two dynamic QR codes or two campaigns with tracking side by side.

The report groups both periods by **current campaign**. Moving a code changes
the group containing its past visits without modifying any scans. An existing
code with no recorded visits gets a zero only when another code in the account
has a recorded visit that day. A silent account leaves a gap. The event log
cannot establish service uptime. Dates before creation or outside retention
and static codes are labelled separately. Today and a partially retained first
day are incomplete. Totals and averages use days with data. Changes require
complete periods.

Switch between the chart and its daily table, or inspect aggregate country,
device and browser breakdowns. The QR list supports search, campaign and
tracking filters. CSV export includes **every matching row across pages**,
UTC dates, totals and coverage. Check the preview, choose the separator and
whether to include the preceding period where applicable. The browser prepares each file locally
and checks that the session still belongs to the same user before saving it. A download may contain private QR titles, IDs and campaign names.

## Access

Accounts live in the configured **OIDC provider**, not in a local password
database: any standard OIDC provider works, and none of their paths are written
into the code. The active integration is in `internal/auth/` and
`internal/httpapi/identidad.go`. Without OIDC
configuration nobody can sign in or create codes. SQLite keeps an identity
mirror (`users.oidc_sub`) and revocable sessions identified by a SHA-256 hash of
the cookie token; the raw token is not stored in the database.

Each account sees and manages **only its own QR codes**.

**`/r/<slug>` is public**: printed dynamic codes must work without a session.
The landing page, static assets, robots/sitemap, healthcheck and OIDC entrypoints
are also public. The management pages and QR APIs require a session and check
ownership; requesting another account's QR returns 404 rather than confirming
that it exists.

## Prefilling from another tool

`/new` accepts a preloaded form, so a tool that already has a URL can hand it
over instead of asking someone to copy and paste it.

```
GET /new?url=<url-encoded>&from=linkup&lang=es&kc_theme=dark
```

| Parameter | Required | Notes |
|---|---|---|
| `url` | yes | `http` or `https` only, up to 2000 characters. Without it there is no prefill. |
| `title` | no | Trimmed to 100 characters, the API's own limit. |
| `from` | no | `linkup` opens the focused editor only for a short address on the configured origin. |
| `lang` / `kc_theme` | no | `en`, `es`, `fr`, `de` and `light`, `dark` or `system`. |

The static option prints the LinkUp short address. Change its destination,
PIN or expiry in LinkUp without reprinting the QR. A dynamic QR adds a
QR-Forge redirect, which can count a scan even if LinkUp stops the visit.
A LinkUp click and a QR scan can be the same visit. Never add them together
as unique people.

QR-Forge does not fetch the final target. **Manage in LinkUp** opens the
signed-in library with the short alias selected. It does not follow the
visitor link. LinkUp omits the title unless the owner checks the option.
If selected, the title travels in the initial URL and may be visible in
request logs. The editor removes the handoff parameters from the current
address once loaded. Reloading starts a fresh form.

Anything invalid is ignored in silence and the form opens as usual — a broken
URL is not the visitor's fault and an empty form is a perfectly useful answer.
**Nothing is created until save is pressed.** If you arrive without a session,
the intent survives the trip through the identity provider.


## Environment variables

| Variable | Purpose |
|---|---|
| `QRFORGE_PUBLIC_URL` | **Required by Go at startup.** Public HTTPS origin, without a path, query or fragment; HTTP is accepted only on loopback for development. This origin is printed into dynamic codes and is never inferred from the request. |
| `QRFORGE_LINKUP_URL` | Optional exact LinkUp origin for the editor and library, e.g. `https://link.example.com`. Must be HTTPS or HTTP on loopback. Paths, credentials, queries and fragments are rejected. Unset enables the KaiCorp pairing only at `https://qr.kaicorplabs.com`. Set it to an empty string to disable. |
| `QRFORGE_OIDC_CLIENT_ID` / `_SECRET` | OIDC client credentials. Without them nobody can sign in. |
| `QRFORGE_OIDC_REDIRECT_URI` | Must match one of the URIs registered in the provider. |
| `QRFORGE_OIDC_ISSUER` | The provider's issuer URL. Every endpoint (authorize, token, userinfo, end-session, JWKS) is read from its `/.well-known/openid-configuration`, so no provider-specific paths are baked in |
| `QRFORGE_OIDC_INTERNAL_BASE` | The provider as this server sees it — redeeming the authorization code never leaves the internal network. Defaults to the issuer origin. |
| `QRFORGE_ACCOUNT_URL` | The provider's own account page — email, password, second factor, sessions. None of that belongs to this app, and without it the account menu simply does not link anywhere. Authentik serves it at `/if/user/`. |
| `QRFORGE_DB_PATH` | SQLite path; the Go default is `/data/qrforge.db`. Set a writable development path when running outside Docker. |
| `QRFORGE_INSECURE_COOKIES` | Set to `1` only for local HTTP development. Cookies are Secure by default; do not disable this in production. |
| `QRFORGE_PUBLIC_HOST` | Public hostname the origin check compares against. Unset, the incoming `Host` is used, which is right behind a tunnel that preserves it — verified. Only needed behind a proxy that rewrites `Host` with an internal name. |
| `QRFORGE_SESSION_TTL_HOURS` | Session lifetime, default 12 h and clamped to 1–24 h. |
| `QRFORGE_MAX_QRS_PER_USER` | Per-account quota; default 1000. |
| `QRFORGE_MAX_CREATES_PER_HOUR` | Creation rate per identity and IP; default 120. |
| `QRFORGE_SCAN_RETENTION_DAYS` | Scan retention; default 365 days. |

**A valid back-channel notification revokes existing sessions.** `POST /api/auth/backchannel-logout`
implements OIDC Back-Channel Logout, so the provider can end somebody's sessions
here the moment it ends its own — point it at that URL in the client's *Logout
URI*. Sessions also expire on their own after `QRFORGE_SESSION_TTL_HOURS` (12 by
default, 24 maximum), which is the bound that holds even when no notification
arrives: the provider only notifies clients whose access token is still alive.

## Build and run

Prerequisites: Node 22/npm (build and tests only), the Go toolchain in
[go.mod](go.mod), and a configured OIDC provider for authenticated use.

```bash
npm ci
npm run dev
```

Open **http://127.0.0.1:13459**. This compiles React assets, embeds them in Go,
and runs the Go server using an isolated `.local/qrforge.db`. Restart the command
after source changes; it does not run a second server or offer hot reload.
Without OIDC settings the public page works, but sign-in is unavailable.
Export settings before starting; the binary does not automatically load `.env`.
Insecure cookies are enabled only by this local HTTP development launcher.

To build a deployable executable:

```bash
npm run build
# Set QRFORGE_PUBLIC_URL, QRFORGE_DB_PATH and OIDC settings for your environment.
npm start
```

After building, `./qrforge` runs independently of Node and the source tree.
For Docker, copy [.env.example](.env.example) to `.env`, configure your public
origin/OIDC, then use `docker compose up -d --build`. See
[DEPLOYMENT.md](DEPLOYMENT.md) for HTTPS, persistent storage and rollback.

## Architecture

| Location | Responsibility |
|---|---|
| `cmd/qrforge` | Startup, health/integrity commands and bounded shutdown |
| `internal/httpapi` | HTTP API, authorization, HTML, redirects and bounded scan queue |
| `internal/auth` | OIDC discovery, PKCE and back-channel logout |
| `internal/store` | Explicit SQL, transactions, sessions and retention |
| `web/src` | React interface: `screens/` (one per page), `components/`, a small `ui/` kit, QR rendering, the design studio and PNG/SVG/PDF downloads |
| `internal/web` | Embedded Vite assets; generated output is not versioned |
| `scripts` | Isolated HTTP, browser and historical compatibility tests |

Go resolves sessions and serves each page; React handles interaction in the
browser. Client navigation uses normal links, so direct URLs and reloads follow
the same server authorization path. The shared KaiCorp theme keeps its design;
only explicitly public server data reaches the page.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:navegador
npm run test:compatibilidad
```

HTTP tests require Bash, curl, sqlite3 and Linux `ss`; browser tests also use
OpenSSL. Compatibility tests require Docker and pull the pinned historical
0.5.0 image. All fixtures use temporary synthetic databases, never production.

`npm test` builds the app and runs frontend unit tests, Go tests with the race
detector, HTTP contracts and signed synthetic back-channel notifications. CI also
runs `go vet`, tests the browser against the final image, and checks rollback
on the same synthetic database, with only one application writer at a time.

The test commands select Go by default. `QRFORGE_TEST_LAUNCH` and
`QRFORGE_TEST_BUILD_STAMP` can target another built artifact. The historical
Node image is solely a rollback fixture: there is no Next.js server, Drizzle
migration tool or alternative Node Dockerfile in the active source tree.
See [CONTRATOS.md](CONTRATOS.md) for behavior and regression coverage.

## Database

SQLite through Go's `database/sql` and `modernc.org/sqlite`, with explicit SQL
in `internal/store/`. No Node or Drizzle is required at runtime. The existing
schema is preserved: `users`, `sessions`, `qr_codes` and `qr_scans`; timestamps
on disk remain Unix seconds. Startup creates `qr_designs` for custom styles,
`qr_folders` for private folders and `qr_library` for organization and version
tracking. Existing codes need no backfill. Deleting a code cascades to its
style and organization. Redirects do not read these tables. To roll back,
stop the current writer and restart the previous binary on the same database,
keeping all three tables. Folder, favorite and tag data will be available
again when this version is restarted.

The application enables WAL and foreign keys. One connection handles writes and
the dashboard. A dedicated read-only connection resolves printed QR codes from
the latest committed state. Enable foreign keys explicitly in any separate
`sqlite3` maintenance session to retain cascading deletes.
Use `qrforge health` for the lightweight healthcheck and
`qrforge verificar` for the expensive integrity/foreign-key checks during
planned maintenance. Never run two application writers against the same data.

## Project history

Version 0.6.0 replaced the Node backend with Go without changing printed URLs or
the SQLite format. The previous implementation remains in Git history and its
pinned release image; it is not needed to build or run this tree. Migration and
cleanup decisions are recorded in [docs/MIGRATION.md](docs/MIGRATION.md).

MIT licensed. Contributions should preserve the documented HTTP/data contracts;
run the checks above before opening a pull request.
