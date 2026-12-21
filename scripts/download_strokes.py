#!/usr/bin/env python3
"""
Downloads stroke-order JSON data for the characters of the given HSK levels
into public/data/strokes/<char>.json, from the free hanzi-writer-data
package CDN (jsDelivr):

    https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/<char>.json

Data: Make Me A Hanzi project (Arphic Public License) - see
https://github.com/chanind/hanzi-writer-data

Characters beyond the downloaded set are fetched at runtime from the same
CDN by src/strokes.ts, so this script is an offline optimisation for HSK1.

Usage: python3 scripts/download_strokes.py [--levels 1,2]
"""

import argparse
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data" / "strokes"
RAW_DIR = ROOT / "scripts" / "cache" / "raw"
DATA_TS = ROOT / "src" / "data.ts"
CDN = "https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/{char}.json"


def collect_chars(levels: list[int]) -> list[str]:
    chars: dict[str, None] = {}
    for lvl in levels:
        f = RAW_DIR / f"hsk{lvl}.txt"
        if f.exists():
            for line in f.read_text(encoding="utf-8-sig").splitlines():
                hanzi = line.split("\t", 1)[0].strip().lstrip("\ufeff")
                for ch in hanzi:
                    chars.setdefault(ch)
    # also include curated words from src/data.ts (bonus words)
    if DATA_TS.exists() and 1 in levels:
        for hanzi in re.findall(r"w\('([^']+)'", DATA_TS.read_text(encoding="utf-8")):
            for ch in hanzi:
                chars.setdefault(ch)
    return list(chars)


def download_one(ch: str) -> tuple[str, bool, str]:
    dest = OUT_DIR / f"{ch}.json"
    if dest.exists() and dest.stat().st_size > 100:
        return ch, True, "cached"
    url = CDN.format(char=urllib.parse.quote(ch))
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 chinese-hsk1"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
        if b'"strokes"' not in data:
            return ch, False, "bad payload"
        dest.write_bytes(data)
        return ch, True, f"{len(data)}b"
    except Exception as exc:  # noqa: BLE001
        return ch, False, str(exc)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--levels", default="1")
    args = ap.parse_args()
    levels = [int(x) for x in args.levels.split(",") if x.strip()]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    chars = collect_chars(levels)
    print(f"[strokes] {len(chars)} unique characters for levels {levels}")
    ok, fail = 0, []
    with ThreadPoolExecutor(max_workers=10) as ex:
        for ch, good, _info in ex.map(download_one, chars):
            if good:
                ok += 1
            else:
                fail.append(ch)
    print(f"[strokes] downloaded/cached: {ok}, failed: {len(fail)}")
    if fail:
        print("[strokes] failed chars:", "".join(fail))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
