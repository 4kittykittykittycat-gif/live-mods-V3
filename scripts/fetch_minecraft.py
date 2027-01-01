#!/usr/bin/env python3
"""Fetch the official Minecraft client, its libraries and (with --assets) its assets from Mojang's own servers into a
launcher-style folder for build.py --minecraft-dir, as a launcher does. Every file is checked against Mojang's SHA-1.
The folder is for your own build: never commit or publish it.

    python3 scripts/fetch_minecraft.py --out build/minecraft [--version 26.3] [--assets]
"""
import argparse
import hashlib
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"


def get(url, sha1=None, tries=6):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                data = r.read()
            if sha1 and hashlib.sha1(data).hexdigest() != sha1:
                raise OSError("SHA-1 mismatch for " + url)
            return data
        except OSError:
            if attempt == tries - 1:
                raise
            time.sleep(1.5 * 2 ** attempt)


def save(path, url, sha1):
    if path.is_file() and (not sha1 or hashlib.sha1(path.read_bytes()).hexdigest() == sha1):
        return 0
    data = get(url, sha1)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(data)
    part.replace(path)
    return len(data)


def mirror(rel):
    for base in ("https://libraries.minecraft.net/", "https://repo.maven.apache.org/maven2/"):
        try:
            get(base + rel + ".sha1", tries=1)
            return base + rel
        except OSError:
            pass
    sys.exit("No server has " + rel)


def allowed(rules, system="linux"):
    ok = not rules
    for r in rules or []:
        if "features" not in r and ("os" not in r or r["os"].get("name") in (None, system)):
            ok = r["action"] == "allow"
    return ok


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--version", default="26.3")
    p.add_argument("--assets", action="store_true")
    a = p.parse_args()
    entry = next((v for v in json.loads(get(MANIFEST))["versions"] if v["id"] == a.version), None)
    if not entry:
        sys.exit("Mojang lists no version " + a.version)
    raw = get(entry["url"], entry["sha1"])
    meta = json.loads(raw)
    folder = a.out / "versions" / a.version
    folder.mkdir(parents=True, exist_ok=True)
    (folder / (a.version + ".json")).write_bytes(raw)
    client = meta["downloads"]["client"]
    jobs = [(folder / (a.version + ".jar"), client["url"], client["sha1"])]
    for lib in meta["libraries"]:
        art = lib.get("downloads", {}).get("artifact")
        if art and allowed(lib.get("rules")):
            jobs.append((a.out / "libraries" / art["path"], art["url"], art["sha1"]))
    # Mojang replaces some libraries after a release; the patches were made against the earlier ones.
    have = {j[0].relative_to(a.out / "libraries").as_posix() for j in jobs[1:]}
    wanted = json.loads((Path(__file__).resolve().parents[1] / "patches" / "manifest.json").read_text(encoding="utf-8"))
    for rel in wanted["libraries"] if wanted["minecraft"]["version"] == a.version else []:
        if rel not in have:
            jobs.append((a.out / "libraries" / rel, mirror(rel), get(mirror(rel) + ".sha1").decode().split()[0]))
    index = meta["assetIndex"]
    jobs.append((a.out / "assets" / "indexes" / (index["id"] + ".json"), index["url"], index["sha1"]))
    with ThreadPoolExecutor(12) as pool:
        size = sum(pool.map(lambda j: save(*j), jobs))
        if a.assets:
            objects = json.loads((a.out / "assets" / "indexes" / (index["id"] + ".json")).read_text())["objects"]
            hashes = sorted({o["hash"] for o in objects.values()})
            size += sum(pool.map(lambda h: save(a.out / "assets" / "objects" / h[:2] / h,
                                                "https://resources.download.minecraft.net/%s/%s" % (h[:2], h), h), hashes))
    print("Minecraft %s in %s (%.1f MB downloaded)" % (a.version, a.out, size / 1e6))


if __name__ == "__main__":
    main()
