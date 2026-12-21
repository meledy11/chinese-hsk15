#!/usr/bin/env python3
"""
Offline fallback translator: fills scripts/cache/ru_cache.json with Russian
translations for every HSK entry that the free MyMemory daily quota left
untranslated, using Argos Translate (en -> ru, local MarianMT/OPUS model).

Requires Python 3.11/3.12 with the `argostranslate` package:
    pip install argostranslate
The en->ru model (~100 MB) is downloaded automatically on first run.

This script is NOT needed for normal website use - translations are baked
into src/data/generated.ts by build_vocab.py. It exists so the vocabulary
can be rebuilt fully offline / without API quotas.
"""

import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "scripts" / "cache" / "raw"
CACHE_FILE = ROOT / "scripts" / "cache" / "ru_cache.json"


def load_cache() -> dict:
    if CACHE_FILE.exists():
        return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
    return {}


def save_cache(cache: dict) -> None:
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=0), encoding="utf-8")


def load_entries() -> list[tuple[str, str]]:
    """(hanzi, en gloss) for HSK 1-5 from the cached official lists."""
    out = []
    seen = set()
    for lvl in range(1, 6):
        f = RAW_DIR / f"hsk{lvl}.txt"
        if not f.exists():
            continue
        for line in f.read_text(encoding="utf-8-sig").splitlines():
            parts = line.rstrip("\n").split("\t", 4)
            if len(parts) < 5:
                continue
            hanzi = parts[0].strip().lstrip("\ufeff")
            en = re.sub(r"\s+", " ", parts[4].replace("|", ";")).strip()
            if hanzi and hanzi not in seen:
                seen.add(hanzi)
                out.append((hanzi, en))
    return out


def ensure_model():
    import argostranslate.package
    import argostranslate.translate

    installed = {
        (lang.code, other.code)
        for lang in argostranslate.translate.get_installed_languages()
        for other in lang.translations_from
    }
    if ("en", "ru") in installed:
        print("[argos] en->ru model already installed")
        return
    print("[argos] downloading en->ru model ...")
    argostranslate.package.update_package_index()
    pkg = next(
        p
        for p in argostranslate.package.get_available_packages()
        if p.from_code == "en" and p.to_code == "ru"
    )
    path = pkg.download()
    argostranslate.package.install_from_path(path)
    print("[argos] model installed")


def main() -> int:
    try:
        ensure_model()
    except Exception as exc:  # noqa: BLE001
        print(f"[argos] setup failed: {exc}")
        return 1

    import argostranslate.translate

    langs = {l.code: l for l in argostranslate.translate.get_installed_languages()}
    en, ru = langs["en"], langs["ru"]
    translator = en.get_translation(ru)

    cache = load_cache()
    entries = [(h, e) for h, e in load_entries() if h not in cache]
    print(f"[argos] {len(entries)} entries to translate")
    if not entries:
        return 0

    start = time.time()
    for i, (hanzi, en_text) in enumerate(entries, 1):
        try:
            out = translator.translate(en_text[:300])
        except Exception as exc:  # noqa: BLE001
            print(f"[argos] {hanzi}: failed ({exc})")
            continue
        out = re.sub(r"\s+", " ", out).strip()
        if out:
            cache[hanzi] = out[:140]
        if i % 50 == 0:
            save_cache(cache)
            elapsed = time.time() - start
            eta = elapsed / i * (len(entries) - i)
            print(f"  {i}/{len(entries)} done, ETA {eta:.0f}s")
    save_cache(cache)
    print(f"[argos] finished. cache size = {len(cache)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
