import { curatedWords } from '../data'
import { generatedByLevel } from './generated'

export type Level = 1 | 2 | 3 | 4 | 5

export interface VocabWord {
  /** Stable id: `${level}:${hanzi}` */
  id: string
  hanzi: string
  pinyin: string
  /** Russian translation if hasRu, otherwise the English gloss */
  translation: string
  /** English gloss from the source list (CC-CEDICT based) */
  en: string
  category: string
  emoji: string
  image?: string
  example?: string
  examplePinyin?: string
  exampleTranslation?: string
  level: Level
  /** true when `translation` is a real Russian translation */
  hasRu: boolean
  /** false for bonus curated words that are not in the official level list */
  official: boolean
}

const RU_CACHE_KEY = 'hsk1-ru-cache'

function loadRuCache(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(RU_CACHE_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

function buildWords(): VocabWord[] {
  const curatedByHanzi = new Map<string, (typeof curatedWords)[number]>()
  for (const w of curatedWords) {
    if (!curatedByHanzi.has(w.hanzi)) curatedByHanzi.set(w.hanzi, w)
  }

  const ruCache = loadRuCache()
  const out: VocabWord[] = []
  const seenL1 = new Set<string>()

  for (const levelKey of Object.keys(generatedByLevel)) {
    const level = Number(levelKey) as Level
    for (const [hanzi, pinyin, ru, en, emoji, category, hasRu] of generatedByLevel[level]) {
      const id = `${level}:${hanzi}`
      const curated = level === 1 ? curatedByHanzi.get(hanzi) : undefined
      if (level === 1) seenL1.add(hanzi)

      const cachedRu = ruCache[id]
      const word: VocabWord = {
        id,
        hanzi,
        pinyin,
        translation: cachedRu ?? (curated ? curated.translation : ru),
        en,
        category: curated ? curated.category : category,
        emoji: curated ? curated.emoji : emoji,
        level,
        hasRu: Boolean(cachedRu) || (curated ? true : hasRu === 1),
        official: true,
      }
      if (curated) {
        if (curated.image) word.image = curated.image
        if (curated.example) word.example = curated.example
        if (curated.examplePinyin) word.examplePinyin = curated.examplePinyin
        if (curated.exampleTranslation) word.exampleTranslation = curated.exampleTranslation
      }
      out.push(word)
    }
  }

  // Bonus curated words that are not in the official HSK1 list
  // (e.g. 你好 as a phrase, 两, 手机 — kept as friendly extras under level 1).
  for (const w of curatedWords) {
    if (seenL1.has(w.hanzi)) continue
    seenL1.add(w.hanzi)
    const id = `1:${w.hanzi}`
    const cachedRu = ruCache[id]
    out.push({
      id,
      hanzi: w.hanzi,
      pinyin: w.pinyin,
      translation: cachedRu ?? w.translation,
      en: '',
      category: w.category,
      emoji: w.emoji,
      image: w.image,
      example: w.example,
      examplePinyin: w.examplePinyin,
      exampleTranslation: w.exampleTranslation,
      level: 1,
      hasRu: true,
      official: false,
    })
  }

  return out
}

export const allWords: VocabWord[] = buildWords()

export const wordById = new Map(allWords.map((w) => [w.id, w]))

export const levelCounts: Record<Level, number> = (() => {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<Level, number>
  for (const w of allWords) counts[w.level] += 1
  return counts
})()

export const ruCount = allWords.filter((w) => w.hasRu).length

export type LevelFilter = 'all' | 'fav' | '1' | '2' | '3' | '4' | '5'

export function poolForLevel(level: string): VocabWord[] {
  if (level === 'all' || !level) return allWords
  const lvl = Number(level)
  return allWords.filter((w) => w.level === lvl)
}

/** Words that have a real Russian translation (for quiz/flashcard backs). */
export function ruPoolForLevel(level: string): VocabWord[] {
  const pool = poolForLevel(level).filter((w) => w.hasRu)
  return pool.length >= 4 ? pool : poolForLevel(level)
}

export function saveRuTranslation(id: string, ru: string): void {
  try {
    const cache = loadRuCache()
    cache[id] = ru
    localStorage.setItem(RU_CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* ignore */
  }
}
