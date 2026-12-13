#!/usr/bin/env python3
"""Rollback pair: the previous published release, verified against its exact successful signed run.

By default the previous release is resolved from GitHub: the highest `v0.x.y` tag (0.7.0 or later)
not newer than package.json that is not this commit. That is the release the KaiCorp CD host is
running when it reaches this candidate, because it promotes releases one at a time and in order.
A reviewed `release/rollback.json` still overrides the resolution when an exact pair must be
pinned by hand. Either way the run, tag, source and signed digest are verified before anything
is built.

`policy` decides the CD lane from `release/deploy.json`: a changed contract label or any change
to the SQLite schema/store or the startup code since the previous release can never be automatic.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.request import Request, urlopen

REPO = "Ulzuhan/qr-forge"
IMAGE = "ghcr.io/ulzuhan/qr-forge"
ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "release/rollback.json"
POLICY = ROOT / "release/deploy.json"
MAJOR = "0"
# The reviewed pin only ever accepted 0.7.x: a release older than 0.7.0 is never a return target.
FLOOR = (0, 7, 0)
CONTRACT = "qrforge-sqlite-v1"
WORKFLOW = ".github/workflows/docker.yml"
# Schema, store and startup. A change here needs a migration review, never an unattended deploy.
PERSISTENCE = ("cmd/qrforge/main.go", "internal/store/")


class Refused(RuntimeError):
    pass


def version(text):
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", text or "")
    if not match:
        raise Refused("not a release version: " + str(text))
    return tuple(int(part) for part in match.groups())


def supported(text):
    """A 0.x.y release on this contract: 0.7.0 or later."""
    return bool(re.fullmatch(r"v?" + MAJOR + r"\.\d+\.\d+", text or "")) and version(text) >= FLOOR


def baseline(path=CONFIG):
    if path == CONFIG and not path.exists():
        return resolve()
    data = json.loads(path.read_text())
    if (set(data) != {"version", "digest", "source", "run", "attempt", "store_contract"}
            or not supported(data.get("version"))
            or not re.fullmatch(r"sha256:[a-f0-9]{64}", data.get("digest", ""))
            or not re.fullmatch(r"[a-f0-9]{40}", data.get("source", ""))
            or type(data.get("run")) is not int or data["run"] < 1
            or type(data.get("attempt")) is not int or data["attempt"] < 1
            or data.get("store_contract") != CONTRACT):
        raise Refused("exact reviewed 0.7+ rollback release required")
    return data


def current_version():
    path = ROOT / "package.json"
    if path.is_symlink() or not path.is_file():
        raise Refused("regular package.json required")
    value = json.loads(path.read_text()).get("version")
    if not isinstance(value, str) or not supported(value):
        raise Refused("package.json must hold a 0.x.y version, 0.7.0 or later")
    return value


def head():
    result = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=30)
    if result.returncode or not re.fullmatch(r"[a-f0-9]{40}", result.stdout.strip()):
        raise Refused("cannot read the commit under test")
    return result.stdout.strip()


def registry_digest(tag):
    """Index digest that GHCR serves for X.Y.Z. The signed-subject check in verify() re-proves it."""
    name = IMAGE.split("/", 1)[1]
    with urlopen(f"https://ghcr.io/token?service=ghcr.io&scope=repository:{name}:pull", timeout=30) as response:
        token = json.loads(response.read(65536))["token"]
    request = Request(f"https://ghcr.io/v2/{name}/manifests/{tag[1:]}", method="HEAD", headers={
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json"})
    with urlopen(request, timeout=30) as response:
        digest = response.headers.get("Docker-Content-Digest", "")
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
        raise Refused("registry did not return an index digest for " + tag)
    return digest


# The registry and build attestations retain the original source revisions.
# Pin both the current Git object and the original successful run. Only the
# Git comparison uses the new revision. Verification always uses the original.
_HISTORICAL = {
    ("v0.1.0", "3bd68a55e90903029a9976a69d450dc74b24a576"): (
        33124789699, "70ef79b15fd1f8cdbfd373af40acf364bed1309d7652bfe59e59d05f99842242",
    ),
    ("v0.1.1", "b5f762847323838f932828802c756bde0eee3cfd"): (
        33125787535, "1568106226ecace5976b29a8f48656d580fd1eeb44d820002c45ef465f45791c",
    ),
    ("v0.1.2", "2baf694bf83a93922f9774ee41b8547e90423e82"): (
        33129136082, "69280c5ae6d423ac9e2a30e04b17feb6924a9a25a2651924d88ef7a85b13e8ac",
    ),
    ("v0.2.0", "ba2a43b928f922139eaaddc5fe69718afe05dbef"): (
        33137740163, "ae209444b7d7e1a692ee6c0426164d08771915882f521362cfcc80aa963510c8",
    ),
    ("v0.3.0", "ce58cf5c7b4be18d2a748e835e29311abed3548f"): (
        33220261196, "0de2fb644691895165d34a260c7a19123f88f4bb9f3632eef1906d1b49d01def",
    ),
    ("v0.4.0", "14a47f41ea2fa86d29ecf020d844158f566ad2ee"): (
        33275848679, "6b65dd1974783a3010ca5f9b7059d5d2155713a01f43faaec51fcbf53f6eeae7",
    ),
    ("v0.4.1", "b36c58a72a827b7468e451cb09622f5a9d521308"): (
        33276372129, "838c715351e5dbc5a8473dc676fe67c547adb94ed490deb56420bbc2c4bddfe1",
    ),
    ("v0.4.2", "f06fbf5ebeb93fc4f19eb03567592e8c6991ed98"): (
        33335782992, "85698d3b059bdbd017572ba3d148425c8abe670c673dee68600012ee59e98192",
    ),
    ("v0.4.3", "5a9cc9a345d4a9d5f5eae1116502c69c2496e5f7"): (
        33590043590, "afe81fbf5a490488c15b98e6ebbdfd06a31c72c169e9bef754f06bd651c15aa5",
    ),
    ("v0.5.0", "a06bee082b210aede1dd52f5a7b578edf663d731"): (
        33607396667, "c0de8088ce3156f347b5f5b4541f2814b7ae592e56b58f038fb25eac86cdcd74",
    ),
    ("v0.6.0", "bfced03385b46aee9fe312d97c8a550ada37af27"): (
        34086217322, "10aaaf71844a7aa224cb97860bbadcf15da33e48a332baa00d0c4d5e08cac5e6",
    ),
    ("v0.6.1", "53f950c988accd42e5f12cdca9646ed1bdcf2358"): (
        34661211070, "61d60a2b1bbe9fe118637acbf9985e804e15131c2ff31d2704e8f542e4213f24",
    ),
    ("v0.7.0", "00a3156d3e33f24d7a9cf20690b47bf904502cb3"): (
        34953962755, "424ecc29c88d18823ce46c2df17edeaff8587c14cc7e45751bd71b4194b8584b",
    ),
    ("v0.7.1", "4451f4ed3383c025dbbf68dd84fa764bc7491d97"): (
        37273571300, "385208d16300272d402775e859b05fd633f9d9190ccf68538772440740634992",
    ),
    ("v0.7.2", "3f18c00897858771933330cda3effe7168346b2d"): (
        45512669909, "0e94cef5a0dc469484fe48393f026eb055af52951671ec143e667d1b9d447e02",
    ),
    ("v0.7.4", "e84ee56b982885a034422b9cfcd7ae19f4f728bf"): (
        45872558634, "44a080b6f0a32b6041d0aa4937a0e98f2ab2cf815cba0c8c60b37d8b082815ad",
    ),
    ("v0.7.5", "31c2b82da4a1294daea3e28ac807dbf0e15cf3a0"): (
        45892194936, "7b8ca23cc6c95fe0636ba2ce4e59a7df739c2b06a32d9a8b71d456e5e0b50069",
    ),
    ("v0.7.6", "a905a9aead0e8bee75a13bc606ad8fdd07c86c09"): (
        47262400080, "db4def2acd2e60febb40b71b5cbf882fdfaa7d6e2ea343e28f31f409c9acedd2",
    ),
    ("v0.7.7", "826c0972e128f053a8847cadf67bce0e3a5d7892"): (
        47294290531, "096401370a537c4e801c0421623212fc2cef56530697f4858c473f2999275bec",
    ),
    ("v0.7.8", "6a57ec4ecf473958cae26c59c324e16b24435bb8"): (
        47582210632, "93c24e77ad88d3573290183d07a621772a5b229bbb4c884aad77ff3fd88b6052",
    ),
    ("v0.7.9", "228eccf7c777f92d7a2d29fd6a2bc70137fe58c4"): (
        47980910382, "f7f5fc039fa0ad896b7a8fe086010c5ba4843d99d66981c71ddfe52f55a26e8c",
    ),
}


def _published_source(tag, current, runs):
    import hashlib

    pinned = _HISTORICAL.get((tag, current))
    if pinned is None:
        return current
    run_id, expected = pinned
    for run in runs:
        original = run.get("head_sha", "")
        if (run.get("id") == run_id and run.get("path") == WORKFLOW
                and run.get("event") == "push" and run.get("head_branch") == tag
                and run.get("status") == "completed" and run.get("conclusion") == "success"
                and (run.get("head_repository") or {}).get("full_name") == REPO
                and isinstance(original, str) and re.fullmatch(r"[0-9a-f]{40}", original)
                and hashlib.sha256(original.encode()).hexdigest() == expected):
            return original
    raise Refused("the original release record does not match the pinned source for " + tag)


def _comparison_commit(source):
    import hashlib

    fingerprint = hashlib.sha256(source.encode()).hexdigest()
    for (_, current), (_, expected) in _HISTORICAL.items():
        if fingerprint == expected:
            return current
    return source


def resolve():
    """Highest 0.7+ tag <= package.json that is not this commit, with its successful publication run."""
    wanted, here = version(current_version()), head()
    tags = command("gh", "api", f"repos/{REPO}/tags?per_page=100")
    if not isinstance(tags, list) or len(tags) >= 100:
        raise Refused("unexpected tag listing")
    eligible = [(version(t["name"]), t["name"], t["commit"]["sha"]) for t in tags
                if re.fullmatch(r"v" + MAJOR + r"\.\d+\.\d+", t.get("name", "")) and supported(t["name"])
                and version(t["name"]) <= wanted and t.get("commit", {}).get("sha") != here]
    if not eligible:
        raise Refused("no previous 0.7+ release to return to")
    _, tag, source = max(eligible)
    runs = command("gh", "api", f"repos/{REPO}/actions/workflows/docker.yml/runs"
                   f"?event=push&branch={tag}&status=success&per_page=20").get("workflow_runs", [])
    source = _published_source(tag, source, runs)
    runs = [r for r in runs if r.get("head_sha") == source and r.get("path") == WORKFLOW]
    if not runs:
        raise Refused("no successful publication of " + tag)
    run = max(runs, key=lambda r: r["id"])
    return {"version": tag[1:], "digest": registry_digest(tag), "source": source, "run": run["id"],
            "attempt": run["run_attempt"], "store_contract": CONTRACT}


def changed_persistence(source):
    """Persistence files that differ between the previous release and the commit under test."""
    if not re.fullmatch(r"[a-f0-9]{40}", source or ""):
        raise Refused("exact previous release source required")
    git = ["git", "-C", str(ROOT)]
    if subprocess.run(git + ["cat-file", "-e", source + "^{commit}"], capture_output=True, timeout=30).returncode:
        if subprocess.run(git + ["fetch", "--quiet", "--no-tags", "--depth=1", "origin", source],
                          capture_output=True, timeout=180).returncode:
            raise Refused("cannot fetch the previous release source")
    result = subprocess.run(git + ["diff", "--name-only", source, "HEAD", "--", *PERSISTENCE],
                            capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise Refused("cannot compare persistence files with the previous release")
    # Go tests never ship in the image; every other change under these paths does.
    return [line for line in result.stdout.splitlines() if line and not line.endswith("_test.go")]


def policy(baseline_contract, candidate_contract, baseline_source, path=POLICY):
    """release/deploy.json decides the CD lane; contract or persistence changes can never be automatic."""
    data = json.loads(path.read_text())
    if not isinstance(data, dict) or data.get("deploy") not in ("auto", "manual") or set(data) - {"deploy", "reason"}:
        raise Refused("release/deploy.json must be {\"deploy\": \"auto\"} or manual with a reason")
    if data["deploy"] == "manual" and not (isinstance(data.get("reason"), str) and 0 < len(data["reason"]) <= 300):
        raise Refused("a manual release must explain why in release/deploy.json")
    if not baseline_contract or not candidate_contract:
        raise Refused("both contract sets are required")
    if baseline_contract != candidate_contract and data["deploy"] != "manual":
        raise Refused(f"contracts {baseline_contract} -> {candidate_contract} require deploy: manual")
    changed = changed_persistence(_comparison_commit(baseline_source))
    if changed and data["deploy"] != "manual":
        raise Refused("persistence changed since the previous release (" + ", ".join(changed)
                      + "): migration review and deploy: manual required")
    return data["deploy"]


def command(*args):
    result = subprocess.run(args, capture_output=True, text=True, timeout=180)
    if result.returncode:
        raise Refused(f"{args[0]} {args[1]} failed")
    return json.loads(result.stdout)


def verify(data):
    record = command("gh", "api", f"repos/{REPO}/actions/runs/{data['run']}")
    if (record.get("id") != data["run"] or record.get("run_attempt") != data["attempt"]
            or record.get("status") != "completed" or record.get("conclusion") != "success"
            or record.get("event") != "push" or record.get("path") != WORKFLOW
            or record.get("head_branch") != "v" + data["version"] or record.get("head_sha") != data["source"]
            or record.get("repository", {}).get("full_name") != REPO
            or record.get("head_repository", {}).get("full_name") != REPO):
        raise Refused("rollback run/source/tag/attempt is not the reviewed successful release")
    verified = command("gh", "attestation", "verify", "oci://" + IMAGE + "@" + data["digest"],
                       "--repo", REPO, "--signer-workflow", REPO + "/" + WORKFLOW,
                       "--source-digest", data["source"], "--source-ref", "refs/tags/v" + data["version"],
                       "--deny-self-hosted-runners", "--format", "json")
    uri = f"https://github.com/{REPO}/actions/runs/{data['run']}/attempts/{data['attempt']}"
    for entry in verified:
        result = entry.get("verificationResult", {})
        certificate = result.get("signature", {}).get("certificate", {})
        if certificate.get("runInvocationURI") == uri and certificate.get("sourceRepositoryDigest") == data["source"] and any(
                s.get("name") == IMAGE and s.get("digest", {}).get("sha256") == data["digest"].split(":")[1]
                for s in result.get("statement", {}).get("subject", [])):
            return
    raise Refused("rollback signed by another run/attempt")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("image", "verify", "policy"))
    parser.add_argument("--baseline-contract")
    parser.add_argument("--candidate-contract")
    parser.add_argument("--baseline-source")
    parser.add_argument("--json", action="store_true", help="print image, version and source of the same resolution")
    args = parser.parse_args()
    if args.action == "policy":
        print(policy(args.baseline_contract, args.candidate_contract, args.baseline_source))
        return
    data = baseline()
    if args.action == "verify":
        verify(data)
    ref = IMAGE + "@" + data["digest"]
    print(json.dumps({"image": ref, "version": data["version"], "source": data["source"]}) if args.json else ref)


if __name__ == "__main__":
    try:
        main()
    except (Refused, OSError, ValueError, TypeError, KeyError, subprocess.TimeoutExpired) as error:
        print(str(error) if isinstance(error, Refused) else type(error).__name__, file=sys.stderr)
        sys.exit(1)
