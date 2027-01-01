# Changelog

## Unreleased

## 0.14.2 — 2027-01-01

- Update fflate to 0.8.4 for ZIP exports, printable labels and map data in the browser.
- Pin the frontend build image and update build dependencies. Printed codes and stored scan histories keep their current format.

## 0.14.1 — 2026-12-27

- Keep the application menu consistent across breakpoints and support keyboard navigation without changing printed links or scan data.

## 0.14.0 — 2026-12-23

- Open a LinkUp short link in the QR editor, choose static or dynamic, and manage the alias without counting a visit. Keep language and appearance across the handoff.
- Request the library and its interface in parallel. Recover from interrupted loads and clear private rows if the signed-in account changes.
- Improve individual downloads, scaled SVG files and 300 dpi A4 and Letter labels while keeping the encoded values, saved designs and scan history.

## 0.13.0 — 2026-12-23

- Add contact, calendar and map codes to the library and editor. Preview and export static codes from the new QR studio.
- Import UTF-8 CSV files with column mapping, row corrections, duplicate detection and resumable account-scoped writes.
- Print high-contrast A4 or Letter sheets and download indexed SVG archives for a selection, a campaign or the latest import. Existing redirects, designs and scan histories are preserved.

## 0.12.1 — 2026-12-23

- Speed up reports on large scan histories while preserving partial UTC intervals, totals and printed redirect links.
- Update the shared application header to 0.2.2.

## 0.12.0 — 2026-12-22

- Compare scans by dynamic QR code or current campaign over matching UTC
  periods. Distinguish days with no coverage from measured zeroes.
- Explore daily trends, countries, devices and browsers in private reports.
  Preview and export filtered CSV files across all pages in the browser.
- Read existing scan records without changing the SQLite schema, printed
  links, designs or folders.

## 0.11.0 — 2026-12-22

- Browse the QR library as a grid or list. Organize codes in private folders
  and filter by campaign, tag, favorite, date, type or status.
- Review batch actions across pages and skip codes that have changed since
  selection. Duplicate a code with a new identifier and a fresh scan count.
- Download a ZIP of SVGs verified in the browser. Keep printed links, saved
  designs and scan history intact when adding the library tables.

## 0.10.0 — 2026-12-21

- Customize QR codes with five templates, logos, colors, module and corner
  shapes, frames and captions. Reuse saved designs across owned codes.
- Check the rendered payload locally and export the same artwork as PNG,
  SVG or single-page PDF. Keep a classic black-and-white download option.
- Store styles and reduced logos in a separate SQLite table with conditional
  owner-only writes. Keep printed links, static data and scan history intact.

## 0.9.2 — 2026-12-21

- Add Games to the app switcher in all four languages.

## 0.9.1 — 2026-12-21

- Add OneLeft to the app switcher in all four languages.

## 0.9.0 — 2026-12-20

- Keep active printed links responsive during dashboard queries using a
  separate read-only WAL connection. Keep the current schema and one writer.
- Skip HEAD requests, detected preloads and known previews in scan totals
  and rate limits. Record the request time and verify ownership before writing.
- Store coarse device and browser labels on new scans. Summarise older
  User-Agent strings for the API without rewriting stored history.
- Show 30 UTC dates, the full country count, a touch and keyboard chart
  and the counting rules in English, Spanish, French and German.
- Render 25 QR codes per page and keep search across the full account.
  Use a four-module quiet zone for previews and PNG and SVG downloads.
- Protect edits, pauses and deletes against stale tabs using optional
  `If-Match` checks. Keep unsaved changes available for comparison.
- Report counts of scans dropped when the analytics queue is full.
- Ship the static Go server and TLS roots without Alpine or a shell.
  Keep UID and GID 10001, the data volume and the built-in health check.

## 0.8.2 — 2026-12-16

- Open the StatusDrop dashboard from the app switcher. Keep System status on
  the public board for visitors and signed-in users in all four languages.

## 0.8.1 — 2026-12-15

- Remember the selected language and theme when opening KaiCorp Account and
  switching between hosted tools. Keep sign-in URLs and session handling
  unchanged.

## 0.8.0 — 2026-12-14

- Refresh the landing page, dashboard, editor, downloads and scan statistics
  in English, Spanish, French and German. Localize errors on printed QR links.
- Compare the current and proposed destinations before updating a dynamic QR.
  Edit a static QR's title without changing its encoded content.
- Open KaiCorp Account registration in the selected language. Return to
  QR-Forge after registration on the hosted service.

Existing printed links keep their destinations and scan history. This release
uses the same SQLite format and requires no data migration.

## 0.7.10 — 2026-12-14

- Use the shared KaiCorp header in English, Spanish, French and German. Keep
  unsaved QR destinations in the editor when switching language or theme.

## 0.7.9 — 2026-12-08

Dependency updates that Renovate merged after CI passed. No change to
QR Forge's own code, storage format (`qrforge-sqlite-v1`), API, sessions or runtime
configuration. `release/deploy.json` is `auto`.

- Update menores y parches de Actions (#48)
- Lock file maintenance (#49)

## 0.7.8 — 2026-12-06

The KaiCorp app switcher and the footer list TripPanel
(`trippanel.kaicorplabs.com`), after LinkUp, as the KaiCorp Labs home page
does. No other change to QR Forge's own code, storage format
(`qrforge-sqlite-v1`), API, sessions or runtime configuration.
`release/deploy.json` is `auto`.

- `web/src/components/kaicorp-app-switcher.tsx` and `kaicorp-footer.tsx` list
  TripPanel. Signed in, the switcher link carries `/?sso=1` like the other
  tools.
- `scripts/test-navegador.mjs` checks both links on the public page.
- Released by hand because the change reaches the image, which the automatic
  release counts as human.

## 0.7.7 — 2026-12-04

Dependency updates that Renovate merged after CI passed. No change to
QR Forge's own code, storage format (`qrforge-sqlite-v1`), API, sessions or runtime
configuration. `release/deploy.json` is `auto`.

- Update module modernc.org/sqlite to v1.64.0 (#43)

## 0.7.6 — 2026-12-04

- Rebuild the runtime on the Alpine fixes for busybox (CVE-2026-140044) and OpenSSL (CVE-2026-107494, CVE-2026-124709); 0.7.5 carries the affected packages. CI now always rebuilds the runtime stage without cache, so `apk upgrade` is never reused from an older layer.
- Build the frontend with Node 26 and refresh compatible build/test dependencies (Vite 8.4.1, `@vitejs/plugin-react` 6.3.1, Playwright 1.65.2, PostCSS and js-yaml overrides, `cross-spawn` 7.1.2 in the lockfile).
- Test every candidate against the previous published release, resolved from the tags and its signed publication run, with the image rollback rehearsal on amd64 and arm64. `release/deploy.json` declares the CD lane; the fixed rollback pin (`release/rollback.json`) and the persistence policy files are retired.

No Go source, storage-format (`qrforge-sqlite-v1`), API, runtime-configuration or data migration change.

Releases before 0.7.6 are described by their tags and commit history.
