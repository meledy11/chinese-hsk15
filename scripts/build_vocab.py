#!/usr/bin/env python3
"""
Builds the HSK 1-5 vocabulary data file (src/data/generated.ts).

Sources (free, no API key):
  * Official Hanban 2012 HSK word lists (frequency order) with CC-CEDICT-based
    English definitions, mirrored at github.com/glxxyz/hskhsk.com
  * Russian translations of English glosses via the MyMemory Translation
    Memory API (https://mymemory.translated.net/doc/spec.php) - free tier,
    batched. Results are cached in scripts/cache/ru_cache.json, so re-running
    the script later resumes where it stopped (daily quota resets).
  * Hand-written Russian overrides for the HSK1 words missing from the
    curated list live in scripts/ru_overrides.json; translations already
    present in src/data.ts are parsed and reused for HSK1.

Usage:  python3 scripts/build_vocab.py [--max-level 5] [--no-translate]
Output: src/data/generated.ts
"""

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / "cache"
RAW_CACHE = CACHE_DIR / "raw"
RU_CACHE_FILE = CACHE_DIR / "ru_cache.json"
OVERRIDES_FILE = ROOT / "scripts" / "ru_overrides.json"
DATA_TS = ROOT / "src" / "data.ts"
OUT_FILE = ROOT / "src" / "data" / "generated.ts"

RAW_BASE = (
    "https://raw.githubusercontent.com/glxxyz/hskhsk.com/main/"
    "data/lists/HSK%20Official%20With%20Definitions%202012%20L{lvl}%20freqorder.txt"
)
MYMEMORY = "https://api.mymemory.translated.net/get"
SEP = "\n@@@\n"

# ---------------------------------------------------------------- emoji rules
EMOJI_RULES: list[tuple[list[str], str]] = [
    (["dog", "puppy"], "🐶"),
    (["cat ", "kitten"], "🐱"),
    (["tea "], "🍵"),
    (["rice"], "🍚"),
    (["apple"], "🍎"),
    (["banana"], "🍌"),
    (["orange", "tangerine"], "🍊"),
    (["watermelon"], "🍉"),
    (["grape"], "🍇"),
    (["strawberr", "berry"], "🍓"),
    (["peach"], "🍑"),
    (["pear "], "🍐"),
    (["water"], "💧"),
    (["coffee"], "☕"),
    (["beer"], "🍺"),
    (["wine"], "🍷"),
    (["milk"], "🥛"),
    (["egg"], "🥚"),
    (["bread"], "🍞"),
    (["noodle"], "🍜"),
    (["dumpling"], "🥟"),
    (["cake", "biscuit", "cookie"], "🍰"),
    (["candy", "sugar"], "🍬"),
    (["fish"], "🐟"),
    (["chicken"], "🐔"),
    (["meat", "pork", "beef", "mutton"], "🥩"),
    (["vegetable", "cabbage", "carrot", "potato", "tomato"], "🥬"),
    (["fruit"], "🍉"),
    (["restaurant", "hotel", "inn"], "🍽️"),
    (["shop", "store", "market", "mall"], "🛍️"),
    (["book", "novel", "dictionary"], "📚"),
    (["school"], "🏫"),
    (["hospital"], "🏥"),
    (["doctor", "physician"], "👩‍⚕️"),
    (["teacher"], "👩‍🏫"),
    (["student"], "🎓"),
    (["friend"], "🧑‍🤝‍🧑"),
    (["father", "dad"], "👨"),
    (["mother", "mom"], "👩"),
    (["son"], "👦"),
    (["daughter"], "👧"),
    (["grandfather", "grandpa"], "👴"),
    (["grandmother", "grandma"], "👵"),
    (["brother"], "👦"),
    (["sister"], "👧"),
    (["husband"], "🤵"),
    (["wife"], "👰"),
    (["baby", "child", "kid"], "👶"),
    (["car ", "automobile", "vehicle", "taxi"], "🚗"),
    (["bus"], "🚌"),
    (["train", "railway", "subway", "metro"], "🚆"),
    (["plane", "airplane", "aircraft"], "✈️"),
    (["ship", "boat", "ferry"], "🚢"),
    (["bicycle", "bike"], "🚲"),
    (["computer"], "💻"),
    (["phone", "telephone", "mobile"], "📱"),
    (["television", "tv "], "📺"),
    (["movie", "film", "cinema"], "🎬"),
    (["camera"], "📷"),
    (["photo", "picture"], "🖼️"),
    (["music", "song"], "🎵"),
    (["money", "cash", "coin", "dollar", "yuan"], "💰"),
    (["work", "job", "office"], "💼"),
    (["house", "home", "room", "apartment"], "🏠"),
    (["building", "tower"], "🏢"),
    (["city"], "🏙️"),
    (["country"], "🇨🇳"),
    (["mountain"], "⛰️"),
    (["river", "lake", "sea", "ocean"], "🌊"),
    (["tree", "forest"], "🌳"),
    (["flower"], "🌸"),
    (["sun"], "☀️"),
    (["moon"], "🌙"),
    (["rain", "snow", "weather", "cloud", "wind", "storm"], "🌦️"),
    (["spring"], "🌱"),
    (["autumn", "fall"], "🍂"),
    (["winter"], "❄️"),
    (["summer"], "🏖️"),
    (["today", "yesterday", "tomorrow"], "📅"),
    (["morning"], "🌅"),
    (["evening", "night"], "🌃"),
    (["time", "hour", "minute", "second"], "⏰"),
    (["year"], "📆"),
    (["week"], "🗓️"),
    (["month"], "🌙"),
    (["red"], "🔴"),
    (["white"], "⚪"),
    (["black"], "⚫"),
    (["blue"], "🔵"),
    (["green"], "🟢"),
    (["yellow"], "🟡"),
    (["clothes", "shirt", "dress", "pants", "shoe", "hat"], "👕"),
    (["glasses"], "👓"),
    (["key"], "🔑"),
    (["door"], "🚪"),
    (["window"], "🪟"),
    (["chair", "table", "desk", "bed", "sofa"], "🪑"),
    (["cup", "glass "], "🥤"),
    (["medicine", "pill"], "💊"),
    (["sick", "ill", "fever", "pain"], "🤒"),
    (["happy", "glad", "joy"], "😊"),
    (["sad", "sorry"], "😢"),
    (["angry", "mad"], "😠"),
    (["tired", "exhaust"], "😫"),
    (["love", "like"], "❤️"),
    (["smile", "laugh"], "😄"),
    (["cry"], "😭"),
    (["sleep", "dream"], "😴"),
    (["eat", "dine"], "🍲"),
    (["drink"], "🥤"),
    (["read"], "📖"),
    (["write"], "✍️"),
    (["speak", "say", "talk"], "🗣️"),
    (["listen", "hear"], "👂"),
    (["see", "look", "watch"], "👀"),
    (["walk", "run", "swim", "jump", "climb"], "🏃"),
    (["fly"], "🕊️"),
    (["drive", "ride"], "🚗"),
    (["buy", "sell", "pay"], "🛒"),
    (["play"], "🎮"),
    (["sing", "dance"], "🎤"),
    (["draw", "paint"], "🎨"),
    (["call", "phone"], "📞"),
    (["question", "ask", "problem"], "❓"),
    (["answer"], "💬"),
    (["know", "understand", "idea"], "🧠"),
    (["think", "believe"], "💭"),
    (["remember", "forget"], "🧩"),
    (["help"], "🆘"),
    (["begin", "start"], "🚀"),
    (["finish", "complete"], "🏁"),
    (["wait"], "⏳"),
    (["search", "find"], "🔎"),
    (["give"], "🎁"),
    (["take"], "✋"),
    (["big", "large", "huge"], "🐘"),
    (["small", "little", "tiny"], "🐭"),
    (["new"], "✨"),
    (["old"], "🧓"),
    (["good"], "👍"),
    (["bad"], "👎"),
    (["fast", "quick"], "⚡"),
    (["slow"], "🐢"),
    (["hot", "heat", "warm"], "🔥"),
    (["cold", "cool"], "🥶"),
    (["beautiful", "pretty"], "🌸"),
    (["expensive", "cheap", "price"], "💸"),
    (["number", "digit"], "🔢"),
    (["word", "language"], "🀄"),
    (["letter", "character", "alphabet"], "🔤"),
    (["name"], "🏷️"),
    (["address"], "📮"),
    (["ticket"], "🎫"),
    (["map"], "🗺️"),
    (["north"], "🧭"),
    (["east"], "🌅"),
    (["west"], "🌇"),
    (["south"], "🌴"),
    (["left"], "⬅️"),
    (["right"], "➡️"),
    (["up"], "⬆️"),
    (["down"], "⬇️"),
    (["in ", "inside"], "📍"),
    (["out"], "↗️"),
]

CATEGORY_RULES: list[tuple[list[str], str]] = [
    (["father", "mother", "dad", "mom", "son", "daughter", "grand", "brother", "sister", "husband", "wife", "friend", "teacher", "student", "doctor", "person", "man", "woman", "people", "baby", "child", "mr.", "mrs.", "miss", "classmate", "boss", "worker", "farmer", "soldier", "police", "driver", "writer", "actor", "singer", "guest", "visitor"], "Люди"),
    (["eat", "food", "rice", "tea", "water", "drink", "fruit", "apple", "vegetable", "meat", "cake", "coffee", "milk", "egg", "bread", "noodles", "soup", "fish", "chicken", "restaurant", "hotel", "kitchen", "cup", "bowl", "chopstick"], "Еда и дом"),
    (["book", "school", "house", "home", "room", "apartment", "office", "shop", "store", "hospital", "bank", "phone", "computer", "television", "key", "door", "window", "chair", "table", "bed", "clothes", "shoe", "hat", "glasses", "bag", "umbrella", "watch", "clock", "lamp", "mirror", "money", "ticket", "letter", "picture", "photo", "camera", "map", "medicine"], "Еда и дом"),
    (["car", "taxi", "bus", "train", "plane", "airplane", "ship", "boat", "bike", "bicycle", "road", "street", "city", "country", "capital", "airport", "station", "bridge", "building", "village", "town", "park", "market", "mall", "university"], "Город и транспорт"),
    (["today", "tomorrow", "yesterday", "morning", "evening", "night", "noon", "afternoon", "time", "hour", "minute", "second", "year", "month", "week", "day", "season", "spring", "summer", "autumn", "winter", "weather", "rain", "snow", "sun", "moon", "sky", "cloud", "wind", "storm", "tree", "flower", "mountain", "river", "lake", "sea", "ocean", "forest", "grass", "red", "white", "black", "blue", "green", "yellow", "big", "small", "new", "old", "high", "low", "north", "south", "east", "west", "left", "right", "front", "back", "inside", "outside"], "Время и природа"),
    (["eat", "drink", "read", "write", "speak", "listen", "see", "look", "watch", "walk", "run", "swim", "jump", "climb", "fly", "drive", "ride", "buy", "sell", "pay", "play", "sing", "dance", "draw", "paint", "call", "work", "study", "learn", "sleep", "sit", "stand", "wait", "search", "find", "give", "take", "help", "know", "think", "remember", "understand", "love", "like", "want", "hope", "begin", "start", "finish", "open", "close", "come", "go ", "return", "visit", "travel", "live", "die", "kill", "cook", "wash", "clean", "wear", "put on", "meet"], "Действия"),
]


def emoji_for(en: str) -> str:
    low = " " + en.lower() + " "
    for keys, emoji in EMOJI_RULES:
        if any(k in low for k in keys):
            return emoji
    return "📖"


def category_for(en: str, hanzi: str) -> str:
    low = " " + en.lower() + " "
    best = ""
    best_hits = 0
    for keys, cat in CATEGORY_RULES:
        hits = sum(1 for k in keys if k in low)
        if hits > best_hits:
            best_hits = hits
            best = cat
    return best


# ------------------------------------------------------------------ downloads
def download_raw(level: int) -> str:
    RAW_CACHE.mkdir(parents=True, exist_ok=True)
    cache_file = RAW_CACHE / f"hsk{level}.txt"
    if cache_file.exists() and cache_file.stat().st_size > 1000:
        return cache_file.read_text(encoding="utf-8-sig")
    url = RAW_BASE.format(lvl=level)
    print(f"[download] HSK{level}: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 chinese-hsk1 vocab builder"})
    with urllib.request.urlopen(req, timeout=60) as r:
        text = r.read().decode("utf-8-sig")
    cache_file.write_text(text, encoding="utf-8")
    return text


def parse_level(level: int, text: str) -> list[dict]:
    entries = []
    for line in text.strip().splitlines():
        parts = line.rstrip("\n").split("\t", 4)
        if len(parts) < 5:
            continue
        hanzi = parts[0].strip().lstrip("\ufeff")
        pinyin_tone = parts[3].strip()
        en = re.sub(r"\s+", " ", parts[4].replace("|", ";")).strip()
        # first reading only (some entries list several)
        pinyin = pinyin_tone.split(",")[0].strip()
        if hanzi and pinyin:
            entries.append(
                {
                    "hanzi": hanzi,
                    "pinyin": pinyin,
                    "en": en,
                    "level": level,
                }
            )
    return entries


# -------------------------------------------------------------- existing RU
def parse_existing_ru() -> dict[str, dict]:
    """Pull hanzi -> ru/category/emoji already curated in src/data.ts."""
    out: dict[str, dict] = {}
    if not DATA_TS.exists():
        return out
    src = DATA_TS.read_text(encoding="utf-8")
    pattern = re.compile(
        r"w\('((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'"
    )
    for m in pattern.finditer(src):
        hanzi = m.group(1).replace("\\'", "'")
        out[hanzi] = {
            "ru": m.group(3).replace("\\'", "'"),
            "cat": m.group(4).replace("\\'", "'"),
            "emoji": m.group(5).replace("\\'", "'"),
        }
    return out


# ------------------------------------------------------------------ MyMemory
def load_ru_cache() -> dict[str, str]:
    if RU_CACHE_FILE.exists():
        try:
            return json.loads(RU_CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_ru_cache(cache: dict[str, str]) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    RU_CACHE_FILE.write_text(
        json.dumps(cache, ensure_ascii=False, indent=0), encoding="utf-8"
    )


def mymemory_translate(texts: list[str]) -> list[str] | None:
    q = SEP.join(texts)
    url = MYMEMORY + "?" + urllib.parse.urlencode({"q": q, "langpair": "en|ru"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 chinese-hsk1"})
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read().decode("utf-8"))
    if str(data.get("responseStatus")) != "200" or data.get("quotaFinished"):
        return None
    txt = data["responseData"]["translatedText"]
    if "MYMEMORY WARNING" in txt or "INVALID" in txt.upper()[:40]:
        return None
    parts = [re.sub(r"\s+", " ", p).strip() for p in txt.split("@@@")]
    if len(parts) != len(texts):
        return None
    return parts


def translate_entries(entries: list[dict], cache: dict[str, str]) -> int:
    """Translate missing EN glosses in batches. Returns #translated this run."""
    todo = [e for e in entries if e["hanzi"] not in cache]
    if not todo:
        print("[translate] nothing to do")
        return 0
    print(f"[translate] {len(todo)} entries without RU translation")

    chunks: list[list[dict]] = []
    cur: list[dict] = []
    size = 0
    for e in todo:
        add = len(e["en"]) + len(SEP)
        if cur and size + add > 400:
            chunks.append(cur)
            cur, size = [], 0
        cur.append(e)
        size += add
    if cur:
        chunks.append(cur)

    done = 0
    for i, chunk in enumerate(chunks):
        texts = [c["en"][:300] for c in chunk]
        result = None
        for attempt in range(2):
            try:
                result = mymemory_translate(texts)
            except Exception as exc:
                print(f"  chunk {i}: error {exc}")
                result = None
            if result is not None:
                break
            time.sleep(1.5)
        if result is None:
            print(f"  chunk {i}/{len(chunks)}: quota or API error - stopping MT phase")
            break
        for entry, ru in zip(chunk, result):
            cache[entry["hanzi"]] = ru[:140]
        done += len(chunk)
        save_ru_cache(cache)
        if (i + 1) % 10 == 0 or i == 0:
            print(f"  chunk {i+1}/{len(chunks)} ok ({done} translated)")
        time.sleep(0.25)
    print(f"[translate] translated {done} in this run; cache size {len(cache)}")
    return done


# ----------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-level", type=int, default=5)
    ap.add_argument("--no-translate", action="store_true")
    args = ap.parse_args()

    overrides = {}
    if OVERRIDES_FILE.exists():
        overrides = json.loads(OVERRIDES_FILE.read_text(encoding="utf-8"))
    # hand-translated core (HSK3 remainder + HSK4/HSK5 frequency core)
    manual_file = ROOT / "scripts" / "ru_manual.json"
    if manual_file.exists():
        manual = json.loads(manual_file.read_text(encoding="utf-8"))
        for hanzi, ru in manual.items():
            overrides.setdefault(hanzi, {"ru": ru})
    existing_ru = parse_existing_ru()
    print(f"[info] overrides: {len(overrides)}, curated in data.ts: {len(existing_ru)}")

    cache = load_ru_cache()
    # seed cache with curated + overrides
    for hanzi, info in {**existing_ru, **overrides}.items():
        cache.setdefault(hanzi, info["ru"])
    save_ru_cache(cache)

    all_entries: list[dict] = []
    for level in range(1, args.max_level + 1):
        text = download_raw(level)
        entries = parse_level(level, text)
        print(f"[parse] HSK{level}: {len(entries)} entries")
        all_entries.extend(entries)

    if not args.no_translate:
        translate_entries(all_entries, cache)

    # de-duplicate within a level by hanzi (keep first = most frequent)
    seen: set[tuple[int, str]] = set()
    by_level: dict[int, list[list]] = {lvl: [] for lvl in range(1, args.max_level + 1)}
    stats: dict[int, tuple[int, int]] = {}
    for e in all_entries:
        key = (e["level"], e["hanzi"])
        if key in seen:
            continue
        seen.add(key)
        ov = overrides.get(e["hanzi"], {})
        ex = existing_ru.get(e["hanzi"], {}) if e["level"] == 1 else {}
        ru = ov.get("ru") or ex.get("ru") or cache.get(e["hanzi"], "")
        has_ru = 1 if ru else 0
        if not ru:
            ru = e["en"]
        pinyin = ov.get("pinyin") or e["pinyin"]
        emoji = ov.get("emoji") or ex.get("emoji") or emoji_for(e["en"])
        category = ov.get("cat") or ex.get("cat") or category_for(e["en"], e["hanzi"])
        en_short = e["en"][:160]
        by_level[e["level"]].append(
            [e["hanzi"], pinyin, ru, en_short, emoji, category, has_ru]
        )

    for lvl, rows in by_level.items():
        translated = sum(r[6] for r in rows)
        stats[lvl] = (len(rows), translated)
        print(f"[stats] HSK{lvl}: {len(rows)} words, RU translated: {translated}")

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "// AUTO-GENERATED by scripts/build_vocab.py - do not edit by hand.",
        "// Sources: official Hanban 2012 HSK lists (hskhsk.com mirror),",
        "// English glosses from CC-CEDICT-based lists, Russian translations",
        "// via the free MyMemory API (scripts/cache/ru_cache.json) and",
        "// hand-written overrides (scripts/ru_overrides.json).",
        "// Tuple: [hanzi, pinyin, ru, en, emoji, category, hasRu]",
        "export type RawWord = [string, string, string, string, string, string, 0 | 1]",
        "export const generatedByLevel: Record<number, RawWord[]> = {",
    ]
    for lvl in sorted(by_level):
        lines.append(f"  {lvl}: [")
        for row in by_level[lvl]:
            lines.append("    " + json.dumps(row, ensure_ascii=False) + ",")
        lines.append("  ],")
    lines.append("}")
    lines.append("")
    OUT_FILE.write_text("\n".join(lines), encoding="utf-8")
    print(f"[done] wrote {OUT_FILE} ({OUT_FILE.stat().st_size // 1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
