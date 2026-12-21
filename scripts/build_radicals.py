#!/usr/bin/env python3
"""
Builds src/data/keys.ts:
  * radicals - every radical/component that occurs in our HSK 1-5 vocabulary
    (with Russian meanings where hand-written, otherwise the English gloss
    from MakeMeAHanzi), plus example words from the vocabulary;
  * gameChars - every vocabulary character whose MakeMeAHanzi decomposition
    is a clean two-part split (left-right or top-bottom), for the
    "Собери иероглиф" key game;
  * keyInfo - pinyin + meaning for every component used as a game answer.

Free source data (no API key):
  MakeMeAHanzi dictionary.txt
  https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt
  (character, pinyin with tone marks, decomposition IDS, radical, definition;
  licensed under the Arphic Public License - see the upstream repo)

Usage: python3 scripts/build_radicals.py
Output: src/data/keys.ts  (do not edit by hand)
"""

import json
import re
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / "cache" / "makemeahanzi-dictionary.txt"
GENERATED = ROOT / "src" / "data" / "generated.ts"
OUT = ROOT / "src" / "data" / "keys.ts"
DOWNLOAD_URL = "https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt"

# Hand-written Russian meanings for radicals/components (symbol -> ru).
# Pinyin comes from MakeMeAHanzi unless overridden in PINYIN_OVERRIDE.
RADICAL_RU: dict[str, str] = {
    "扌": "рука (кисть)", "口": "рот; вход", "亻": "человек (слева)", "氵": "вода",
    "木": "дерево", "讠": "речь, слова", "辶": "движение, идти", "纟": "шёлк, нить",
    "⺼": "мясо (вариант 肉)", "心": "сердце", "女": "женщина", "宀": "крыша",
    "土": "земля", "日": "солнце", "阝": "город (справа)", "忄": "сердце (слева)",
    "艹": "трава", "贝": "ракушка; деньги", "一": "один", "钅": "металл",
    "刂": "нож", "火": "огонь", "目": "глаз", "⺮": "бамбук",
    "禾": "зерно, злаки", "巾": "полотенце, ткань", "广": "навес, широкий",
    "力": "сила", "大": "большой", "又": "ещё, снова", "攵": "действие, удар",
    "厂": "завод, скала", "石": "камень", "囗": "ограда", "冫": "лёд",
    "页": "страница", "人": "человек", "丿": "наклонная черта", "王": "король; нефрит (слева)",
    "儿": "ребёнок, ноги", "犭": "собака (слева)", "车": "машина, повозка", "足": "нога",
    "尸": "тело", "彳": "шаг (слева)", "十": "десять", "米": "рис",
    "门": "дверь", "戈": "копьё", "灬": "огонь (снизу)", "欠": "нехватка, зевота",
    "走": "бежать, идти", "八": "восемь", "子": "ребёнок, сын", "饣": "еда",
    "虫": "насекомое", "月": "луна; месяц", "雨": "дождь", "田": "поле",
    "疒": "болезнь", "马": "лошадь", "耳": "ухо", "二": "два",
    "衣": "одежда", "糸": "нить, шёлк", "穴": "пещера, дыра", "手": "рука",
    "弓": "лук", "立": "стоять", "衤": "одежда (слева)", "酉": "вино, сосуд",
    "寸": "дюйм; мера", "见": "видеть", "止": "останавливаться", "皿": "посуда",
    "丨": "вертикаль", "夕": "вечер", "山": "гора", "曰": "говорить",
    "亠": "крышка", "刀": "нож", "户": "дверь; семья", "方": "квадрат; сторона",
    "羊": "овца", "礻": "дух; божество (слева)", "勹": "обёртка", "白": "белый",
    "小": "маленький", "工": "работа", "彡": "штрихи, лучи", "丷": "две точки",
    "矢": "стрела", "丶": "точка", "舌": "язык", "幺": "малый, нить",
    "彐": "морда свиньи", "亅": "крюк", "厶": "личный, тайный", "里": "внутри; деревня",
    "干": "сухой", "廾": "две руки", "父": "отец", "匸": "коробка",
    "冖": "покрышка", "冂": "широкий", "水": "вода", "匕": "ложка, кинжал",
    "非": "не", "夂": "идти", "斤": "топор; цзинь (мера ~500 г)", "母": "мать",
    "身": "тело", "示": "показывать; алтарь", "牛": "корова, бык", "鸟": "птица",
    "角": "угол; рог", "片": "кусок, пластина", "士": "учёный, воин", "舟": "лодка",
    "行": "идти; ряд", "斗": "борьба; мера", "革": "кожа", "卩": "печать",
    "入": "входить", "毛": "шерсть, волосы", "豕": "свинья", "辛": "горький; трудный",
    "羽": "перо", "几": "сколько; столик", "气": "дух; воздух", "凵": "ёмкость",
    "乙": "второй", "尢": "слабый, хромой", "乚": "скрытый", "己": "себя",
    "比": "сравнивать", "黑": "чёрный", "鱼": "рыба", "色": "цвет",
    "耂": "старый", "肉": "мясо", "自": "сам", "用": "использовать",
    "而": "а; но", "甘": "сладкий", "青": "синий, зелёный", "夊": "медленно идти",
    "风": "ветер", "歹": "плохое, смерть", "言": "слова, речь", "至": "достигать",
    "釆": "различать", "㔾": "печать", "廴": "идти, шаг", "食": "есть, пища",
    "齿": "зубы", "⺗": "сердце (вариант)", "罒": "сеть", "隹": "птица с коротким хвостом",
    "⺌": "малый", "金": "золото, металл", "竹": "бамбук", "页": "страница",
    "貝": "ракушка; деньги", "頁": "страница", "門": "дверь", "見": "видеть",
    "言": "слова, речь", "馬": "лошадь", "車": "машина", "魚": "рыба",
    "鳥": "птица", "龍": "дракон", "齒": "зубы", "龜": "черепаха",
    "阜": "холм; город (слева)", "阝": "город (справа)", "邑": "город",
    "阝": "город", "辶": "движение", "⻊": "нога (слева)", "⻋": "машина (слева)",
    "⻆": "угол (слева)", "⻅": "видеть (слева)",
    "犬": "собака", "鬼": "призрак, демон",
}

PINYIN_OVERRIDE: dict[str, str] = {
    "宀": "mián", "⺗": "xīn", "⺌": "xiǎo", "⺼": "ròu", "丷": "bā",
}


def ensure_dictionary() -> str:
    if CACHE.exists() and CACHE.stat().st_size > 100_000:
        return CACHE.read_text(encoding="utf-8")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] {DOWNLOAD_URL}")
    req = urllib.request.Request(DOWNLOAD_URL, headers={"User-Agent": "Mozilla/5.0 chinese-hsk1"})
    with urllib.request.urlopen(req, timeout=120) as r:
        text = r.read().decode("utf-8")
    CACHE.write_text(text, encoding="utf-8")
    return text


def load_mm(text: str) -> dict[str, dict]:
    mm: dict[str, dict] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            d = json.loads(line)
        except Exception:
            continue
        ch = d.get("character")
        if ch:
            mm[ch] = d
    return mm


def parse_vocab() -> list[tuple[int, list]]:
    """(level, [hanzi, pinyin, ru, en, emoji, category, hasRu]) in file order."""
    out: list[tuple[int, list]] = []
    level = None
    for line in GENERATED.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\d): \[", line)
        if m:
            level = int(m.group(1))
            continue
        s = line.strip()
        if level is not None and s.startswith('["'):
            try:
                row = json.loads(s.rstrip(","))
            except Exception:
                continue
            out.append((level, row))
    return out


def first_pinyin(entry: dict | None) -> str:
    if not entry:
        return ""
    pys = [p.strip() for p in (entry.get("pinyin") or []) if p and p.strip()]
    return pys[0] if pys else ""


def clean_en(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()[:90]


def main() -> int:
    mm = load_mm(ensure_dictionary())
    vocab = parse_vocab()
    print(f"[info] vocab words: {len(vocab)}, makemeahanzi chars: {len(mm)}")

    # char -> earliest level / earliest vocab index / best word info
    char_level: dict[str, int] = {}
    char_first: dict[str, int] = {}
    single_word: dict[str, tuple[int, list]] = {}
    radical_of_char: dict[str, str] = {}
    for idx, (lvl, row) in enumerate(vocab):
        hanzi = row[0]
        if len(hanzi) == 1 and hanzi not in single_word:
            single_word[hanzi] = (lvl, row)
        for ch in hanzi:
            if ch not in char_level or lvl < char_level[ch]:
                char_level[ch] = lvl
            if ch not in char_first:
                char_first[ch] = idx
            if ch not in radical_of_char:
                e = mm.get(ch)
                if e and e.get("radical"):
                    radical_of_char[ch] = e["radical"]

    # ---- examples per radical (vocab words containing a char of that radical)
    examples_by_radical: dict[str, list] = defaultdict(list)
    seen_ex: dict[str, set] = defaultdict(set)
    for lvl, row in vocab:
        hanzi, pinyin, ru, en, _emoji, _cat, has_ru = row
        rads = {radical_of_char.get(ch) for ch in hanzi if radical_of_char.get(ch)}
        for rad in rads:
            if len(examples_by_radical[rad]) >= 5 or hanzi in seen_ex[rad]:
                continue
            seen_ex[rad].add(hanzi)
            examples_by_radical[rad].append(
                {
                    "id": f"{lvl}:{hanzi}",
                    "hanzi": hanzi,
                    "pinyin": pinyin,
                    "translation": ru if has_ru else en,
                    "hasRu": bool(has_ru),
                }
            )

    # ---- key info helper
    def key_info(sym: str) -> dict:
        e = mm.get(sym)
        py = PINYIN_OVERRIDE.get(sym) or first_pinyin(e)
        return {
            "pinyin": py,
            "ru": RADICAL_RU.get(sym, ""),
            "en": clean_en((e or {}).get("definition", "")) if e else "",
        }

    # ---- game chars: clean 2-part decomposition, char occurs in vocab
    game: list[list] = []
    keys_used: set[str] = set()
    for ch in sorted(char_level, key=lambda c: (char_level[c], char_first[c])):
        e = mm.get(ch)
        if not e:
            continue
        dec = e.get("decomposition") or ""
        if len(dec) != 3 or dec[0] not in ("⿰", "⿱") or "？" in dec:
            continue
        base, key = dec[1], dec[2]
        if base == ch or key == ch or base == key:
            continue
        lvl = char_level[ch]
        if ch in single_word:
            w_lvl, w_row = single_word[ch]
            pinyin = w_row[1]
            ru = w_row[2] if w_row[6] else ""
            en = w_row[3]
            lvl = w_lvl
        else:
            pinyin = first_pinyin(e)
            ru = ""
            en = clean_en(e.get("definition", ""))
        game.append(
            {"char": ch, "pinyin": pinyin, "ru": ru, "en": en, "base": base, "key": key, "level": lvl}
        )
        keys_used.add(key)

    # key info must have pinyin for the answer options to be playable
    infos: dict[str, dict] = {}
    for sym in keys_used:
        infos[sym] = key_info(sym)
    playable = [g for g in game if infos.get(g["key"], {}).get("pinyin")]
    print(f"[game] candidates: {len(game)}, playable (key has pinyin): {len(playable)}")

    # ---- radicals list (vocabulary radicals with >= 2 chars)
    rad_counts: Counter = Counter(radical_of_char.values())
    radicals: list[dict] = []
    for sym, count in rad_counts.most_common():
        if count < 2:
            continue
        info = key_info(sym)
        if sym not in infos:
            infos[sym] = info
        # level = earliest level among chars with this radical
        lvl = min(char_level[c] for c, r in radical_of_char.items() if r == sym)
        pinyin = info["pinyin"] or (single_word[sym][1][1] if sym in single_word else "")
        radicals.append(
            {
                "symbol": sym,
                "pinyin": pinyin,
                "ru": info["ru"],
                "en": info["en"],
                "count": count,
                "level": lvl,
                "examples": examples_by_radical.get(sym, [])[:5],
            }
        )
    print(f"[radicals] entries: {len(radicals)}")

    # ---- write TS
    header = [
        "// AUTO-GENERATED by scripts/build_radicals.py - do not edit by hand.",
        "// Source of decompositions/radicals/pinyin: MakeMeAHanzi dictionary",
        "// (https://github.com/skishore/makemeahanzi, Arphic Public License).",
        "// Russian radical meanings: hand-written map in the build script;",
        "// example words: our HSK 1-5 vocabulary (src/data/generated.ts).",
        "",
        "export interface KeyExample { id: string; hanzi: string; pinyin: string; translation: string; hasRu: boolean }",
        "export interface RadicalEntry { symbol: string; pinyin: string; ru: string; en: string; count: number; level: number; examples: KeyExample[] }",
        "export interface GameChar { char: string; pinyin: string; ru: string; en: string; base: string; key: string; level: number }",
        "export interface KeyInfo { pinyin: string; ru: string; en: string }",
        "",
    ]
    lines = list(header)
    lines.append("export const radicals: RadicalEntry[] = " + json.dumps(radicals, ensure_ascii=False) + "")
    lines.append("")
    lines.append("export const gameChars: GameChar[] = " + json.dumps(playable, ensure_ascii=False) + "")
    lines.append("")
    lines.append("export const keyInfo: Record<string, KeyInfo> = " + json.dumps(infos, ensure_ascii=False, sort_keys=True) + "")
    lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    by_level = Counter(g["level"] for g in playable)
    print(f"[done] wrote {OUT} ({OUT.stat().st_size // 1024} KiB); game by level: {dict(sorted(by_level.items()))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
