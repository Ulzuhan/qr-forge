#!/usr/bin/env bash
# Run on a native Linux runner. Inspect from the host so the application
# image itself needs no shell or diagnostic tools.
set -euo pipefail
image="${QRFORGE_TEST_IMAGE:?missing tested image ID}"
cid=$(docker create --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m \
  -e HOSTNAME=127.0.0.1 -e QRFORGE_PUBLIC_URL=http://127.0.0.1:3459 "$image")
trap 'docker rm -fv "$cid" >/dev/null' EXIT
test "$(docker inspect -f '{{.Image}}' "$cid")" = "$image"

files=$(docker export "$cid" | tar -tf -)
if grep -Eq '(^|/)(node|npm|npx|node_modules|sh|busybox)(/|$)' <<< "$files"; then
  echo "Unexpected runtime dependency" >&2
  exit 1
fi
grep -Eq '^(\./)?etc/ssl/certs/ca-certificates\.crt$' <<< "$files"

docker start "$cid" >/dev/null
for attempt in {1..15}; do
  if docker exec "$cid" qrforge health; then break; fi
  sleep 1
done
docker exec "$cid" qrforge health
pid=$(docker inspect -f '{{.State.Pid}}' "$cid")
awk '$1 == "Uid:" || $1 == "Gid:" {
  for (i=2; i<=5; i++) if ($i != 10001) exit 1
  checked++
} END { if (checked != 2) exit 1 }' "/proc/$pid/status"
echo "PASS: healthy QR-Forge, UID/GID 10001, CA bundle present, no Node, shell or BusyBox"
