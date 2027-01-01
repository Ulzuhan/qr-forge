# Deployment and operations

QR-Forge runs as **one Go process** with embedded React assets and a writable
SQLite store. Do not run two application instances against the same database:
rate limits, scan queues and retention jobs are process-local.

## Docker Compose

1. Copy `.env.example` to `.env`; set the permanent HTTPS public origin and OIDC settings.
2. Keep `QRFORGE_DB_PATH=/data/qrforge.db` inside the container: `/data` is the writable volume.
3. Run `docker compose up -d --build`. The example binds only `127.0.0.1:3459`.
4. Expose the service through an HTTPS proxy. Never change the public origin casually: it is printed in existing QR codes.

The image runs as UID 10001, with a read-only root filesystem, no capabilities,
a private tmpfs and `no-new-privileges`. Go initializes a genuinely empty
SQLite database; an existing database is validated, never reset. Foreign
application databases are rejected. Node is used only in the asset build stage.

The runtime has no shell. Use the Compose `env_file` setting or Docker's
`--env-file` to pass configuration directly. Remove any legacy `sh -c`
command override and keep the default `qrforge` command. Run
`docker compose exec qr-forge qrforge health` for a manual health check.

## Reverse proxy

Only trust proxy headers supplied by your controlled ingress. Replace or strip
client-supplied `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`,
`CF-Connecting-IP` and `CF-IPCountry`; they affect rate limits and country
analytics. In particular, do not pass arbitrary Cloudflare headers through a
non-Cloudflare ingress. Do not cache `/r/*`; redirects carry `no-store`.
Retain CSP, HSTS, `no-referrer` and `nosniff`. JSON bodies are capped at 64 KiB.

## Standalone / systemd

Build with `npm ci && npm run build` on a build machine. Install the resulting
`qrforge` executable in `/opt/qr-forge/qrforge`; no static directory, npm,
Node, database bootstrap script or source code is needed on the runtime host.

Create a `qrforge` system user, a writable `/var/lib/qrforge` (0700), and
`/etc/qr-forge.env` (0600) containing the public URL and OIDC settings. Set
`QRFORGE_DB_PATH=/var/lib/qrforge/qrforge.db` for this deployment, not the Docker
path. Install [deploy/qr-forge.service](deploy/qr-forge.service), reload systemd
and enable the service. Provision CA certificates for HTTPS to the IdP.

## Release verification

Before publishing: lint, typecheck, `npm test`, `go vet ./cmd/... ./internal/...`,
browser tests against the binary **and final image**, the pinned rollback test and
the return to the previous published release on both architectures ([release/README.md](release/README.md)).
Publishing is separate from deploying: pushes to main automatically publish
`:main`/`:sha-…`; version tags publish the version ladder and `:latest`.
The production compose must pin the approved registry index digest.

The publication workflow now signs build provenance and verifies the repository,
workflow, source commit and source ref. It also attaches the BuildKit SBOM and
scans the image. BuildKit metadata alone is not a signature. The initial 0.6.0
release predates this signing change; do not describe its provenance as signed.
Verify the exact new digest and successful release checks before deployment.

## Smoke and acceptance

Public: health, page rendered in a browser, processed CSS, logo/favicon/OG image,
robots/sitemap, unknown redirect 404, unauthenticated API 401 and OIDC redirect.
Authenticated with an authorized account: sign in, create, download and decode a
QR, scan without a session, change its destination, scan the **same** code,
check statistics, deactivate it, verify the redirect stops, and sign out.
On a disposable test code, also request `HEAD` and a marked prefetch. Both
should return the current destination with `302` and `no-store` while the
counter stays unchanged. Check that a regular visit adds one record.

Synthetic CI tests are not a substitute for this production account flow. The
repository cleanup does not claim that a previously pending authenticated smoke
was performed. Record acceptance and observation results in the deployment log.

## Shutdown

SIGTERM has a bounded budget: 5 seconds HTTP shutdown, 1 second for remaining
handlers after forced connection closure, 1 second for background tasks, then
1 second draining queued scans. Compose and systemd allow 10 seconds.

Forced shutdown can truncate responses. If handlers/tasks outlive their final
budget, the process logs it and proceeds; it does not guarantee their successful
completion. Scan analytics are best-effort: written, failed and pending counts
are logged, and analytics failure must never block a valid redirect.

`qrforge health` calls the cheap HTTP probe. Use `qrforge verificar` for
planned integrity/foreign-key checks, not every 30 seconds in the healthcheck.

## Data, backups and retention

SQLite stores users, hashed sessions, QR codes and scans. Timestamps on disk are
Unix seconds. There is one writer and a dedicated read-only connection to the
same WAL database for printed codes. The health probe checks both within a
shared two-second budget. Check that both connections work with the mounted
data directory and that only one application process uses it.

New scans omit the IP address, Referer and raw User-Agent. The API returns
coarse device and browser labels for both new and historical rows. Backups
can still contain older identifiers. The existing retention schedule
defaults to 365 days with cleanup at startup and every six hours. Sessions
default to 12 hours (maximum 24). A valid back-channel notification deletes
the corresponding sessions.

Use a coherent SQLite backup, not a copy of only the database file while WAL is
active, for example `sqlite3 /path/qrforge.db '.backup /private/backup.db'`.
Restrict/encrypt backups and test restoration. No destructive reset command is
included. Any future schema migration requires a backup, rehearsal on a copy,
explicit authorization and integrity checks.

## Rollback

The last Node release remains available without retaining its backend source:

```text
ghcr.io/ulzuhan/qr-forge:0.5.0@sha256:cbe1f7a131443c3113b39502c27159b41969f785ab552e8de234d17adb8b53d5
```

In the infrastructure compose, restore that image and the original command
`exec node scripts/container-entrypoint.mjs` in the **qr-forge block only**,
then recreate only that service. The Node executable/entrypoint are inside the
historical image, not this source tree. Never run both writers together.

Use the current database; do **not** restore a stale backup for a normal rollback:
it would lose scans and could reactivate revoked sessions. The compatibility
suite validates Node → Go → Node against this exact image on synthetic data.
Rollback also restores that release's known behavior/limitations; it is an
emergency option, not a reason to retain two maintained backends.

## Monitoring

Watch health, restarts/OOM, response errors/latency, memory/CPU, DB/WAL growth,
free space, backup failures and retention errors. Rate-limited scan recording
must not prevent redirects. A deployment must not recreate unrelated services.

## Weekly automatic release

The schedule targets Monday at 14:17 UTC. The first scheduled attempt
reports the approximate delay in the job summary. Check the event creation
time separately from the runner start time before retrying.

Only `release` can open a pull request. With a valid `manual` policy and a
reason in `release/deploy.json`, an image change reports `manual` and the
review instructions. A `skip` explains why there is nothing to release
automatically. Neither outcome requests a write token. An explicit dry run
still checks read access. Invalid policies and failed safety checks remain
errors. The tag check verifies the policy at the release commit and at the
checked-out tip of `main`.

`release-auto.yml` looks at what reached `main` since
the last tag. There is a release when all of this holds:

- every commit is an update that Renovate merged by itself after the required
  CI, or a pull request that only touches files that never reach the image;
- at least one changes something besides `.github/` and those files;
- none touches `release/` or persistence (`cmd/qrforge/main.go` and `internal/store/`);
- `release/deploy.json` says `auto` and CI is green on `main`.

Then the `kaicorp-release` App opens "Preparar vX.Y.Z" with the next patch
(`package.json` and `package-lock.json` and `CHANGELOG.md`) with auto-merge on. When CI on `main` passes on that
commit, the App pushes the tag and `docker.yml` publishes it like any release. The
KaiCorp CD deploys it by itself, because it is a patch.

The files that never reach the image (`OUTSIDE_IMAGE`, in
`scripts/release-auto.py`) are those that cannot change the bytes or the labels
of what is published:

- `renovate.json` and the automatic release itself: its workflow,
  `scripts/release-auto.py`, its tests and this document;
- the tests that only the `checks` job of `ci.yml` runs: `**/*_test.go` and
  `scripts/tests/`;
- the documentation: `README.md` and `docs/`.

`ci.yml` is not on the list, because `docker.yml` calls it to build the image.
Neither are the suites the image job runs next to the build (`run-suites.sh`,
`test-*.sh` and their helpers).

A test may decide **whether** a release is published (CI on `main` must be
green), never **what** is published. Two tests hold this:

- **The final-stage test:** it checks, file by file, that none of them reaches
  the final stage of the `Dockerfile`. `go build` never compiles a `_test.go`
  file, and another test checks that no `go:embed` picks one up.
- **The build-path test:** it walks what `docker.yml`, the building jobs of
  `ci.yml` and the `verified-oci` action run, and fails if any of it is on the list.
  Jobs that only test are left out of that walk, and the test checks that they
  hand nothing to the jobs that build: no artifacts, no outputs.

A human pull request that only touches `OUTSIDE_IMAGE` does not stop the release.
Any other human commit, including a Renovate pull request merged by hand or a
commit without a pull request, stops the automatic release until the next tag: a
person prepares that release. The job stays green and says why. It goes red, and
GitHub notifies, when CI on `main` is red, a version is prepared without its tag,
a release pull request is still open, or a change touches `release/` or
persistence.

A manual run (`workflow_dispatch`) is a dry run unless `dry_run` is unticked: it
decides, tries the App token and opens nothing. The App key lives in the
`release` environment, which only `main` can use. To stop automatic releases,
`gh workflow disable release-auto.yml` and close the release pull request if one
is open.
