# Changelog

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
