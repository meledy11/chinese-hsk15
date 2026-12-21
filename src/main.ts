import { categories } from './data'
import {
  allWords,
  wordById,
  levelCounts,
  poolForLevel,
  ruPoolForLevel,
  saveRuTranslation,
} from './data/vocab'
import type { VocabWord, LevelFilter, Level } from './data/vocab'
import { grammarPoints } from './data/grammar'
import { radicals, gameChars, keyInfo } from './data/keys'
import { levelPhrases } from './data/phrases'
import { loadStrokeData, strokeCellSvg, animateMedians } from './strokes'
import type { StrokeData } from './strokes'
import { pinyin } from 'pinyin-pro'
import './style.css'
import './sections.css'

/* ============================== Утилиты ============================== */

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
function escAttr(s: string): string {
  return escHtml(s).replace(/"/g, '&quot;')
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    const arr = raw ? (JSON.parse(raw) as string[]) : []
    // migrate old hanzi-only keys ("你好") to level-prefixed ids ("1:你好")
    return new Set(arr.map((x) => (x.includes(':') ? x : `1:${x}`)))
  } catch {
    return new Set()
  }
}

function saveSet(key: string, set: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify([...set]))
  } catch {
    /* ignore */
  }
}

/* ============================== Голос / TTS ============================== */

type TtsEngine = 'browser' | 'youdao' | 'google'

interface VoiceSettings {
  engine: TtsEngine
  voiceURI: string
  rate: number
  pitch: number
}

function loadSettings(): VoiceSettings {
  const defaults: VoiceSettings = { engine: 'browser', voiceURI: '', rate: 0.85, pitch: 1 }
  try {
    const raw = localStorage.getItem('hsk1-voice-settings')
    if (!raw) return defaults
    return { ...defaults, ...(JSON.parse(raw) as Partial<VoiceSettings>) }
  } catch {
    return defaults
  }
}

const settings: VoiceSettings = loadSettings()
let currentAudio: HTMLAudioElement | null = null

function saveSettings(): void {
  try {
    localStorage.setItem('hsk1-voice-settings', JSON.stringify(settings))
  } catch {
    /* ignore */
  }
}

function stopAudio(): void {
  if (currentAudio) {
    try {
      currentAudio.pause()
    } catch {
      /* ignore */
    }
    currentAudio = null
  }
}

function browserSpeak(text: string): void {
  try {
    if (!('speechSynthesis' in window)) return
    speechSynthesis.cancel()
    stopAudio()
    const utter = new SpeechSynthesisUtterance(text)
    const voices = speechSynthesis.getVoices()
    const voice =
      voices.find((v) => v.voiceURI === settings.voiceURI) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('zh'))
    if (voice) {
      utter.voice = voice
      utter.lang = voice.lang
    } else {
      utter.lang = 'zh-CN'
    }
    utter.rate = settings.rate
    utter.pitch = settings.pitch
    speechSynthesis.speak(utter)
  } catch {
    /* ignore */
  }
}

function speak(text: string): void {
  const t = text.trim()
  if (!t) return
  if (settings.engine === 'youdao' || settings.engine === 'google') {
    try {
      if ('speechSynthesis' in window) speechSynthesis.cancel()
      stopAudio()
      const src =
        settings.engine === 'youdao'
          ? `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(t)}&type=2`
          : `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t.slice(0, 180))}`
      const audio = new Audio(src)
      currentAudio = audio
      audio.onerror = () => {
        if (currentAudio === audio) browserSpeak(t)
      }
      const p = audio.play()
      if (p) p.catch(() => browserSpeak(t))
      return
    } catch {
      browserSpeak(t)
      return
    }
  }
  browserSpeak(t)
}

function populateVoices(): void {
  const sel = $<HTMLSelectElement>('voiceSel')
  if (!('speechSynthesis' in window)) {
    sel.innerHTML = '<option value="">Озвучка недоступна в этом браузере</option>'
    sel.disabled = true
    return
  }
  const voices = speechSynthesis.getVoices()
  const zh = voices.filter((v) => v.lang.toLowerCase().startsWith('zh'))
  const list = zh.length > 0 ? zh : voices
  const prev = settings.voiceURI
  sel.innerHTML =
    `<option value="">Системный китайский (zh-CN)</option>` +
    list
      .map((v) => `<option value="${escAttr(v.voiceURI)}">${escHtml(v.name)} — ${escHtml(v.lang)}</option>`)
      .join('')
  sel.value = [...sel.options].some((o) => o.value === prev) ? prev : ''
  settings.voiceURI = sel.value
}

function syncVoiceUi(): void {
  const engineSel = $<HTMLSelectElement>('engineSel')
  const voiceSel = $<HTMLSelectElement>('voiceSel')
  const wrap = $('voiceSelWrap')
  engineSel.value = settings.engine
  const isBrowser = settings.engine === 'browser'
  voiceSel.disabled = !isBrowser
  wrap.style.opacity = isBrowser ? '1' : '0.45'
  const rateRange = $<HTMLInputElement>('rateRange')
  const pitchRange = $<HTMLInputElement>('pitchRange')
  rateRange.value = String(settings.rate)
  pitchRange.value = String(settings.pitch)
  $('rateVal').textContent = `${settings.rate.toFixed(2)}×`
  $('pitchVal').textContent = settings.pitch.toFixed(2)
}

/* ============================== Состояние ============================== */

const known = loadIdSet('hsk1-known')
const favorites = loadIdSet('hsk1-favs')

let activeLevel: LevelFilter = 'all'
let activeTheme = 'Все'
let query = ''
let visibleCount = 72
const PAGE_SIZE = 72

const gridEl = $<HTMLDivElement>('grid')
const levelChipsEl = $<HTMLDivElement>('levelChips')
const themeChipsEl = $<HTMLDivElement>('themeChips')
const countLineEl = $<HTMLElement>('countLine')
const emptyStateEl = $<HTMLDivElement>('emptyState')
const searchInput = $<HTMLInputElement>('searchInput')

/* ============================== Прогресс ============================== */

function updateProgress(): void {
  const total = allWords.length
  const done = known.size
  const pct = total ? Math.round((done / total) * 100) : 0
  $('progressFill').style.width = `${pct}%`
  $('progressText').textContent =
    done === 0 ? 'Выучено 0 слов — вперёд!' : `Выучено ${done} из ${total} (${pct}%)`
  $('navKnown').textContent = `${done} / ${total}`
  const statWords = document.getElementById('statWords')
  if (statWords) statWords.textContent = String(total)
  const statRu = document.getElementById('statRu')
  if (statRu) statRu.textContent = String(allWords.filter((w) => w.hasRu).length)

  const knownByLevel: Record            <number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const id of known) {
    const w = wordById.get(id)
    if (w) knownByLevel[w.level] += 1
  }
  $('levelProgress').innerHTML = ([1, 2, 3, 4, 5] as Level[])
    .map((lvl) => {
      const lvlDone = knownByLevel[lvl]
      const lvlTotal = levelCounts[lvl]
      const p = lvlTotal ? Math.round((lvlDone / lvlTotal) * 100) : 0
      return `<div class="level-progress-item" data-level="${lvl}">
        <div class="lp-top"><span>HSK ${lvl}</span><span>${lvlDone} / ${lvlTotal} · ${p}%</span></div>
        <div class="lp-track"><div class="lp-fill" style="width:${p}%"></div></div>
      </div>`
    })
    .join('')
}

/* ============================== Слова: фильтры и сетка ============================== */

function filteredWords(): VocabWord[] {
  const q = query.trim().toLowerCase()
  return allWords.filter((word) => {
    if (activeLevel === 'fav') {
      if (!favorites.has(word.id)) return false
    } else if (activeLevel !== 'all') {
      if (word.level !== Number(activeLevel)) return false
    }
    if (activeTheme !== 'Все' && word.category !== activeTheme) return false
    if (!q) return true
    return (
      word.hanzi.toLowerCase().includes(q) ||
      word.pinyin.toLowerCase().includes(q) ||
      word.translation.toLowerCase().includes(q) ||
      word.en.toLowerCase().includes(q)
    )
  })
}

function renderLevelChips(): void {
  const defs: Array<{ value: LevelFilter; label: string; count: number }> = [
    { value: 'all', label: 'Все уровни', count: allWords.length },
    ...([1, 2, 3, 4, 5] as Level[]).map((lvl) => ({
      value: String(lvl) as LevelFilter,
      label: `HSK ${lvl}`,
      count: levelCounts[lvl],
    })),
    { value: 'fav', label: '⭐ Избранное', count: favorites.size },
  ]
  levelChipsEl.innerHTML = defs
    .map(
      (d) =>
        `<button class="chip${d.value === activeLevel ? ' active' : ''}" data-level-filter="${d.value}" type="button">${d.label}<span class="chip-count">${d.count}</span></button>`,
    )
    .join('')
}

function renderThemeChips(): void {
  const all: string[] = ['Все', ...categories]
  themeChipsEl.innerHTML = all
    .map((cat) => {
      const count = cat === 'Все' ? allWords.length : allWords.filter((w) => w.category === cat).length
      return `<button class="chip${cat === activeTheme ? ' active' : ''}" data-theme-filter="${escAttr(cat)}" type="button">${cat}<span class="chip-count">${count}</span></button>`
    })
    .join('')
}

function visualHtml(word: VocabWord): string {
  if (word.image) {
    return `<img src="${word.image}" alt="${escAttr(word.translation)}" loading="lazy" />`
  }
  return `<span class="card-emoji">${word.emoji}</span>`
}

function renderGrid(): void {
  const list = filteredWords()
  const shown = list.slice(0, visibleCount)
  countLineEl.textContent =
    list.length === allWords.length && activeLevel === 'all' && activeTheme === 'Все' && !query.trim()
      ? `Показаны все слова: ${list.length} · с русским переводом: ${list.filter((w) => w.hasRu).length} (остальные — EN + кнопка перевода в карточке)`
      : `Найдено слов: ${list.length}`
  emptyStateEl.hidden = list.length > 0

  gridEl.innerHTML = shown
    .map((word) => {
      const isKnown = known.has(word.id)
      const isFav = favorites.has(word.id)
      const badges =
        `<span class="card-badge">HSK ${word.level}</span>` +
        (word.category ? `<span class="card-badge">${escHtml(word.category)}</span>` : '') +
        (word.hasRu ? '' : `<span class="card-badge en-badge">EN</span>`)
      return `
      <article class="card${isKnown ? ' known' : ''}" data-cat="${escAttr(word.category)}" data-open="${word.id}" tabindex="0" role="button" aria-label="${escAttr(word.hanzi)} — ${escAttr(word.translation)}">
        <div class="card-visual">${visualHtml(word)}</div>
        <div class="card-body">
          <div class="card-hanzi">${word.hanzi}</div>
          <div class="card-pinyin">${word.pinyin}</div>
          <div class="card-translation${word.hasRu ? '' : ' en-fallback'}">${escHtml(word.translation)}</div>
          ${badges}
          <div class="card-actions">
            <button class="icon-btn speak" data-speak="${escAttr(word.hanzi)}" title="Прослушать произношение" type="button">🔊</button>
            <button class="icon-btn${isFav ? ' is-fav' : ''}" data-fav="${word.id}" title="В избранное" type="button">${isFav ? '⭐' : '☆'}</button>
            <button class="icon-btn${isKnown ? ' is-known' : ''}" data-known="${word.id}" title="Отметить как выученное" type="button">${isKnown ? '✓ Знаю' : 'Учу'}</button>
          </div>
        </div>
      </article>`
    })
    .join('')

  const wrap = $('showMoreWrap')
  const btn = $<HTMLButtonElement>('showMoreBtn')
  if (list.length > visibleCount) {
    wrap.hidden = false
    btn.textContent = `Показать ещё (показано ${shown.length} из ${list.length})`
  } else {
    wrap.hidden = true
  }
}

/* ============================== Модальное окно слова ============================== */

const modalOverlay = $('modalOverlay')
const modalBody = $('modalBody')

function openModal(word: VocabWord): void {
  const isKnown = known.has(word.id)
  const isFav = favorites.has(word.id)
  const exampleBlock = word.example
    ? `<div class="modal-example">
         <div class="ex-label">ПРИМЕР ПРЕДЛОЖЕНИЯ</div>
         <div class="ex-zh">${word.example}</div>
         <div class="ex-py">${word.examplePinyin ?? ''}</div>
         <div class="ex-ru">${word.exampleTranslation ?? ''}</div>
       </div>`
    : ''
  const enBlock = word.en && word.hasRu ? `<div class="modal-en">EN: ${escHtml(word.en)}</div>` : ''
  const translateBlock = !word.hasRu
    ? `<div class="modal-translate-btn">
         <button class="btn btn-ghost btn-small" data-translate-word="${word.id}" type="button">🌐 Перевести на русский (MyMemory API, бесплатно)</button>
         <div class="modal-translate-msg" id="modalTranslateMsg"></div>
       </div>`
    : ''

  modalBody.innerHTML = `
    <div class="modal-visual">
      ${word.image ? `<img src="${word.image}" alt="${escAttr(word.translation)}" />` : `<span class="modal-emoji">${word.emoji}</span>`}
    </div>
    <div class="modal-hanzi">${word.hanzi}</div>
    <div class="modal-pinyin">${word.pinyin}</div>
    <div class="modal-translation${word.hasRu ? '' : ' en-fallback'}">${escHtml(word.translation)}</div>
    <div class="modal-cat"><span>HSK ${word.level}${word.category ? ` · ${escHtml(word.category)}` : ''}</span></div>
    ${enBlock}
    ${exampleBlock}
    ${translateBlock}
    <div class="modal-strokes-link"><a href="#strokes" data-stroke-word-link="${escAttr(word.hanzi)}">✍️ Посмотреть порядок черт →</a></div>
    <div class="modal-actions">
      <button class="btn btn-primary btn-small" data-speak="${escAttr(word.hanzi)}" type="button">🔊 Произнести</button>
      ${word.example ? `<button class="btn btn-ghost btn-small" data-speak="${escAttr(word.example)}" type="button">🔊 Пример вслух</button>` : ''}
      <button class="btn btn-ghost btn-small" data-fav="${word.id}" type="button">${isFav ? '⭐ В избранном' : '☆ В избранное'}</button>
      <button class="btn ${isKnown ? 'btn-primary' : 'btn-ghost'} btn-small" data-known="${word.id}" type="button">${isKnown ? '✓ Выучено!' : 'Отметить «знаю»'}</button>
    </div>
  `
  modalOverlay.hidden = false
  document.body.style.overflow = 'hidden'
}

function closeModal(): void {
  modalOverlay.hidden = true
  document.body.style.overflow = ''
}

async function translateWordById(id: string, btn: HTMLButtonElement): Promise<void> {
  const word = wordById.get(id)
  if (!word || word.hasRu) return
  const msg = document.getElementById('modalTranslateMsg')
  btn.disabled = true
  btn.textContent = 'Переводим…'
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word.en)}&langpair=en|ru`
    const res = await fetch(url)
    const data = (await res.json()) as {
      responseStatus?: string | number
      responseData?: { translatedText?: string }
    }
    const ru = (data.responseData?.translatedText ?? '').trim()
    if (!ru || /MYMEMORY WARNING/i.test(ru) || String(data.responseStatus) !== '200') {
      throw new Error('quota')
    }
    word.translation = ru
    word.hasRu = true
    saveRuTranslation(id, ru)
    updateProgress()
    renderGrid()
    openModal(word)
  } catch {
    btn.disabled = false
    btn.textContent = '🌐 Перевести на русский (MyMemory API, бесплатно)'
    if (msg) {
      msg.textContent =
        'Бесплатная квота MyMemory на сегодня исчерпана — попробуйте завтра. Пока можно учить слово по английскому глоссу выше.'
    }
  }
}

/* ============================== Грамматика ============================== */

let grammarLevel = 'all'

function renderGrammarChips(): void {
  const defs = [
    { value: 'all', label: 'Все уровни', count: grammarPoints.length },
    ...[1, 2, 3, 4, 5].map((lvl) => ({
      value: String(lvl),
      label: `HSK ${lvl}`,
      count: grammarPoints.filter((g) => g.level === lvl).length,
    })),
  ]
  $('grammarChips').innerHTML = defs
    .map(
      (d) =>
        `<button class="chip${d.value === grammarLevel ? ' active' : ''}" data-grammar-filter="${d.value}" type="button">${d.label}<span class="chip-count">${d.count}</span></button>`,
    )
    .join('')
}

function renderGrammar(): void {
  const list = grammarPoints.filter((g) => grammarLevel === 'all' || g.level === Number(grammarLevel))
  $('grammarGrid').innerHTML = list
    .map(
      (g) => `
      <article class="grammar-card" data-level="${g.level}">
        <span class="grammar-badge">HSK ${g.level}</span>
        <h3 class="grammar-title">${escHtml(g.title)}</h3>
        <div class="grammar-pattern">${escHtml(g.pattern)}</div>
        <p class="grammar-explain">${escHtml(g.explanation)}</p>
        <div class="grammar-examples">
          ${g.examples
            .map(
              (ex) => `
            <div class="grammar-example">
              <div>
                <div class="ge-zh">${escHtml(ex.zh)}</div>
                <div class="ge-py">${escHtml(ex.pinyin)}</div>
                <div class="ge-ru">${escHtml(ex.ru)}</div>
              </div>
              <button class="icon-btn speak" data-speak="${escAttr(ex.zh)}" title="Прослушать пример" type="button">🔊</button>
            </div>`,
            )
            .join('')}
        </div>
      </article>`,
    )
    .join('')
}

/* ============================== Фразы ============================== */

/* ============================== Частотные фразы по уровням ============================== */

let phraseLevel: string = 'all'

function renderPhraseChips(): void {
  const counts = new Map<number, number>()
  for (const p of levelPhrases) counts.set(p.level, (counts.get(p.level) ?? 0) + 1)
  const chips: Array<{ value: string; label: string; count: number }> = [
    { value: 'all', label: 'Все уровни', count: levelPhrases.length },
    ...[1, 2, 3, 4, 5].map((l) => ({ value: String(l), label: `HSK ${l}`, count: counts.get(l) ?? 0 })),
  ]
  $('phraseChips').innerHTML = chips
    .map(
      (c) => `<button type="button" class="chip${phraseLevel === c.value ? ' active' : ''}" data-phrase-level="${c.value}">${c.label}<span class="chip-count">${c.count}</span></button>`,
    )
    .join('')
  document.querySelectorAll<HTMLButtonElement>('[data-phrase-level]').forEach((b) => {
    b.addEventListener('click', () => {
      phraseLevel = b.dataset.phraseLevel ?? 'all'
      renderPhraseChips()
      renderPhrases()
    })
  })
}

function renderPhrases(): void {
  const list =
    phraseLevel === 'all' ? levelPhrases : levelPhrases.filter((p) => p.level === Number(phraseLevel))
  $('phrasesGrid').innerHTML = list
    .map(
      (p) => `
      <article class="phrase-card">
        <span class="phrase-level">HSK ${p.level}</span>
        <div class="phrase-zh">${escHtml(p.zh)}</div>
        <div class="phrase-pinyin">${escHtml(p.pinyin)}</div>
        <div class="phrase-ru">${escHtml(p.ru)}</div>
        <div class="phrase-actions">
          <button class="btn btn-ghost btn-small" data-speak="${escAttr(p.zh)}" type="button">🔊 Слушать и повторять</button>
        </div>
      </article>`,
    )
    .join('')
}

/* ============================== Флеш-карточки ============================== */

let deck: VocabWord[] = shuffle(poolForLevel('all'))
let deckIndex = 0
let flipped = false

function currentCard(): VocabWord {
  return deck[deckIndex]
}

function renderFlash(): void {
  if (!deck.length) return
  const word = currentCard()
  const inner = $('flashInner')

  $('flashFront').innerHTML = `
    ${word.image ? `<div class="flash-visual"><img src="${word.image}" alt="${escAttr(word.translation)}" /></div>` : `<div class="flash-emoji">${word.emoji}</div>`}
    <div class="flash-hanzi">${word.hanzi}</div>
    <div class="flash-pinyin">${word.pinyin}</div>
    <button class="btn btn-ghost btn-small" data-speak="${escAttr(word.hanzi)}" style="margin-top:14px" type="button">🔊 Слушать</button>
    <div class="flash-hint">НАЖМИТЕ НА КАРТОЧКУ, ЧТОБЫ ПЕРЕВЕРНУТЬ ↻</div>
  `

  const exampleBlock = word.example
    ? `<div class="flash-example">
         <div style="font-size:11px;letter-spacing:.1em;color:var(--gold-soft);font-weight:900">ПРИМЕР</div>
         <div class="ex-zh">${word.example}</div>
         <div class="ex-py">${word.examplePinyin ?? ''}</div>
         <div class="ex-ru">${word.exampleTranslation ?? ''}</div>
       </div>`
    : ''

  $('flashBack').innerHTML = `
    <div class="flash-hanzi-sm">${word.hanzi} <span style="font-family:var(--font);font-size:16px;color:#c9cede">${word.pinyin}</span></div>
    <div class="flash-translation">${escHtml(word.translation)}</div>
    ${word.hasRu ? '' : '<div style="margin-top:6px;font-size:12px;color:#9db4e8;font-weight:800">пока только EN — перевод можно получить в карточке слова</div>'}
    ${exampleBlock}
    <button class="btn btn-ghost btn-small" data-speak="${escAttr(word.hanzi)}" type="button">🔊 Ещё раз вслух</button>
  `

  inner.classList.toggle('flipped', flipped)
  $('flashProgress').textContent = `Карточка ${deckIndex + 1} из ${deck.length} · HSK ${word.level}${word.category ? ` · ${word.category}` : ''}`
}

function flipCard(): void {
  flipped = !flipped
  renderFlash()
}

function nextCard(step = 1): void {
  if (!deck.length) return
  deckIndex = (deckIndex + step + deck.length) % deck.length
  flipped = false
  renderFlash()
}

function rebuildDeck(): void {
  const level = $<HTMLSelectElement>('flashLevel').value
  deck = shuffle(poolForLevel(level))
  deckIndex = 0
  flipped = false
  renderFlash()
}

function markCurrentKnown(): void {
  known.add(currentCard().id)
  saveSet('hsk1-known', known)
  updateProgress()
  renderGrid()
  nextCard(1)
}

/* ============================== Порядок черт (stroke order) ============================== */

let strokeChars: string[] = []
let strokeDataMap = new Map<string, StrokeData | null>()
let strokeStep = 0
let strokeTimer: number | null = null

function strokeSpeed(): number {
  const v = parseFloat($<HTMLSelectElement>('strokeSpeed').value)
  return Number.isFinite(v) && v > 0 ? v : 1
}

function stopStrokeTimer(): void {
  if (strokeTimer !== null) {
    window.clearInterval(strokeTimer)
    strokeTimer = null
  }
}

function totalStrokeSteps(): number {
  let total = 0
  for (const ch of strokeChars) {
    const d = strokeDataMap.get(ch)
    if (d) total += d.strokes.length
  }
  return total
}

function renderStrokes(animate: boolean): void {
  const stage = $<HTMLDivElement>('strokeStage')
  const status = $('strokeStatus')
  if (!strokeChars.length) {
    stage.innerHTML = '<div class="stroke-missing">Введите китайское слово выше 👆</div>'
    status.textContent = ''
    return
  }
  const speed = strokeSpeed()
  let offset = 0
  let missing = 0
  const cells = strokeChars
    .map((ch) => {
      const data = strokeDataMap.get(ch)
      if (!data) {
        missing++
        return `<figure class="stroke-cell"><div class="stroke-missing"><span style="font-family:var(--font-zh);font-size:34px;color:var(--ink)">${ch}</span><span style="font-size:12px">нет данных</span></div><figcaption><b>${ch}</b></figcaption></figure>`
      }
      const total = data.strokes.length
      const shown = Math.max(0, Math.min(strokeStep - offset, total))
      offset += total
      return `<figure class="stroke-cell">${strokeCellSvg(data, shown, animate)}<figcaption><b>${ch}</b> · черта ${shown}/${total}</figcaption></figure>`
    })
    .join('')
  stage.innerHTML = cells
  if (animate) animateMedians(stage, Math.round(620 / speed))
  const total = totalStrokeSteps()
  status.textContent =
    `Показано черт: ${strokeStep} из ${total}` +
    (missing > 0 ? ` · для ${missing} симв. данные не найдены (CDN недоступен?)` : '')
}

async function setStrokeWord(text: string, autoplay: boolean): Promise<void> {
  stopStrokeTimer()
  const chars = [...text]
    .filter((ch) => /[\u3400-\u9FFF]/.test(ch))
    .slice(0, 10)
  strokeChars = chars
  $<HTMLInputElement>('strokeInput').value = chars.join('')
  strokeStep = 0
  strokeDataMap = new Map()

  if (!chars.length) {
    renderStrokes(false)
    return
  }
  const stage = $<HTMLDivElement>('strokeStage')
  stage.innerHTML = chars
    .map((ch) => `<div class="stroke-loading"><span>Загрузка «${ch}»…</span></div>`)
    .join('')
  $('strokeStatus').textContent = 'Загружаем данные черт: локальная копия HSK1 или CDN jsDelivr…'

  const results = await Promise.all(chars.map((c) => loadStrokeData(c)))
  chars.forEach((c, i) => strokeDataMap.set(c, results[i]))
  renderStrokes(false)
  if (autoplay) playStrokes()
}

function playStrokes(): void {
  stopStrokeTimer()
  const total = totalStrokeSteps()
  if (total === 0) return
  if (strokeStep >= total) strokeStep = 0
  renderStrokes(false)
  const intervalMs = Math.round(700 / strokeSpeed())
  strokeTimer = window.setInterval(() => {
    strokeStep++
    renderStrokes(true)
    if (strokeStep >= totalStrokeSteps()) stopStrokeTimer()
  }, intervalMs)
}

/* ============================== Тест ============================== */

interface QuizState {
  word: VocabWord
  mode: 'toRu' | 'toZh'
  options: string[]
  correct: string
  answered: boolean
  score: number
  streak: number
  total: number
}

const quiz: QuizState = {
  word: allWords[0],
  mode: 'toRu',
  options: [],
  correct: '',
  answered: false,
  score: 0,
  streak: 0,
  total: 0,
}

function updateQuizHud(): void {
  $('quizScore').textContent = `Счёт: ${quiz.score}`
  $('quizStreak').textContent = `Серия: ${quiz.streak} 🔥`
  $('quizTotal').textContent = `Вопросов: ${quiz.total}`
}

function distinctOptions(pool: VocabWord[], word: VocabWord, mode: 'toRu' | 'toZh'): string[] {
  const valueOf = (w: VocabWord) => (mode === 'toRu' ? w.translation : w.hanzi)
  const correct = valueOf(word)
  const used = new Set<string>([correct])
  const options: string[] = [correct]
  for (const cand of shuffle(pool)) {
    if (options.length >= 4) break
    const v = valueOf(cand)
    if (!used.has(v)) {
      used.add(v)
      options.push(v)
    }
  }
  return shuffle(options)
}

function newQuizQuestion(): void {
  const level = $<HTMLSelectElement>('quizLevel').value
  const pool = ruPoolForLevel(level)
  const word = pool[Math.floor(Math.random() * pool.length)]
  quiz.word = word
  quiz.answered = false
  quiz.mode = Math.random() < 0.5 ? 'toRu' : 'toZh'
  quiz.correct = quiz.mode === 'toRu' ? word.translation : word.hanzi
  quiz.options = distinctOptions(pool, word, quiz.mode)

  const promptVisual = word.image
    ? `<div class="quiz-visual"><img src="${word.image}" alt="" /></div>`
    : `<div class="quiz-emoji">${word.emoji}</div>`

  const prompt =
    quiz.mode === 'toRu'
      ? `${promptVisual}
         <div class="quiz-hanzi">${word.hanzi}</div>
         <div class="quiz-pinyin">${word.pinyin}</div>
         <div class="quiz-speak-row"><button class="btn btn-ghost btn-small" data-speak="${escAttr(word.hanzi)}" type="button">🔊 Послушать</button></div>`
      : `${promptVisual}
         <div class="quiz-translation">«${escHtml(word.translation)}»</div>`

  const label = quiz.mode === 'toRu' ? 'ЧТО ОЗНАЧАЕТ ЭТО СЛОВО?' : 'КАК ЭТО СКАЗАТЬ ПО-КИТАЙСКИ?'

  $('quizBody').innerHTML = `
    <div class="quiz-question">
      <div class="quiz-label">${label}</div>
      ${prompt}
    </div>
    <div class="quiz-options">
      ${quiz.options
        .map((opt) => {
          const inner = quiz.mode === 'toZh' ? `<span class="opt-zh">${escHtml(opt)}</span>` : escHtml(opt)
          return `<button class="quiz-option" data-option="${escAttr(opt)}" type="button">${inner}</button>`
        })
        .join('')}
    </div>
    <div class="quiz-feedback" id="quizFeedback"></div>
  `
  $<HTMLButtonElement>('quizNext').hidden = true
  updateQuizHud()
}

function answerQuiz(chosen: string, btn: HTMLButtonElement): void {
  if (quiz.answered) return
  quiz.answered = true
  quiz.total++
  const isCorrect = chosen === quiz.correct
  if (isCorrect) {
    quiz.score++
    quiz.streak++
  } else {
    quiz.streak = 0
  }
  document.querySelectorAll<HTMLButtonElement>('.quiz-option').forEach((b) => {
    b.disabled = true
    if (b.dataset.option === quiz.correct) b.classList.add('correct')
    else if (b === btn) b.classList.add('wrong')
    else b.classList.add('dim')
  })
  const feedback = $('quizFeedback')
  if (isCorrect) {
    feedback.className = 'quiz-feedback good'
    const cheers = ['Правильно! 太棒了! 🎉', 'Верно! Отличная работа! 👍', 'Да! Выучено ещё одно слово ✅']
    feedback.textContent = cheers[Math.floor(Math.random() * cheers.length)]
    if (quiz.mode === 'toRu') speak(quiz.word.hanzi)
  } else {
    feedback.className = 'quiz-feedback bad'
    feedback.textContent =
      quiz.mode === 'toRu'
        ? `Не совсем. ${quiz.word.hanzi} (${quiz.word.pinyin}) — это «${quiz.word.translation}».`
        : `Не совсем. «${quiz.word.translation}» по-китайски — ${quiz.word.hanzi} (${quiz.word.pinyin}).`
  }
  $<HTMLButtonElement>('quizNext').hidden = false
  updateQuizHud()
}

/* ============================== Диктант ============================== */

type DictMode = 'hanzi' | 'ru' | 'pinyin'

interface DictState {
  score: number
  streak: number
  total: number
  current: VocabWord | null
  mode: DictMode
  answered: boolean
  prevId: string
}

const dict: DictState = {
  score: 0,
  streak: 0,
  total: 0,
  current: null,
  mode: 'hanzi',
  answered: false,
  prevId: '',
}

function updateDictHud(): void {
  $('dictScore').textContent = `Счёт: ${dict.score}`
  $('dictStreak').textContent = `Серия: ${dict.streak} 🔥`
  $('dictTotal').textContent = `Вопросов: ${dict.total}`
}

function normalizePinyin(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function dictAnswerHtml(word: VocabWord): string {
  return `<span class="da-zh">${word.hanzi}</span> <span class="da-py">${word.pinyin}</span><div class="da-ru">${escHtml(word.translation)}</div>`
}

function newDictation(autoplay: boolean): void {
  stopAudio()
  if ('speechSynthesis' in window) speechSynthesis.cancel()

  const modeInput = document.querySelector<HTMLInputElement>('input[name="dictMode"]:checked')
  dict.mode = (modeInput?.value as DictMode) || 'hanzi'
  const level = $<HTMLSelectElement>('dictLevel').value
  const pool = dict.mode === 'ru' ? ruPoolForLevel(level) : poolForLevel(level)
  const effPool = pool.length >= 4 ? pool : allWords

  let word = effPool[Math.floor(Math.random() * effPool.length)]
  if (effPool.length > 1) {
    while (word.id === dict.prevId) {
      word = effPool[Math.floor(Math.random() * effPool.length)]
    }
  }
  dict.prevId = word.id
  dict.current = word
  dict.answered = false
  $<HTMLButtonElement>('dictNext').hidden = true

  const modeLabel =
    dict.mode === 'hanzi'
      ? 'Выберите иероглиф по звучанию'
      : dict.mode === 'ru'
        ? 'Выберите русский перевод по звучанию'
        : 'Напишите пиньинь услышанного слова (тоны можно опустить)'

  let answerArea = ''
  if (dict.mode === 'pinyin') {
    answerArea = `
      <div class="dict-input-row">
        <input id="dictInput" type="text" placeholder="например: bei jing" autocomplete="off" />
        <button class="btn btn-primary" id="dictCheck" type="button">Проверить</button>
      </div>
      <div style="text-align:center;margin-top:10px">
        <button class="btn btn-ghost btn-small" id="dictHintBtn" type="button">💡 Подсказка</button>
      </div>
      <div class="dict-hint-text" id="dictHintText"></div>`
  } else {
    const valueOf = (w: VocabWord) => (dict.mode === 'hanzi' ? w.hanzi : w.translation)
    const correct = valueOf(word)
    const used = new Set<string>([correct])
    const options: Array<{ value: string; pinyin: string }> = [{ value: correct, pinyin: word.pinyin }]
    for (const cand of shuffle(effPool)) {
      if (options.length >= 4) break
      const v = valueOf(cand)
      if (!used.has(v)) {
        used.add(v)
        options.push({ value: v, pinyin: cand.pinyin })
      }
    }
    const shuffled = shuffle(options)
    answerArea = `
      <div class="dict-options">
        ${shuffled
          .map((opt) =>
            dict.mode === 'hanzi'
              ? `<button class="dict-option" data-dict-value="${escAttr(opt.value)}" type="button"><span class="opt-zh">${escHtml(opt.value)}</span><small style="opacity:.65;font-weight:800">${escHtml(opt.pinyin)}</small></button>`
              : `<button class="dict-option" data-dict-value="${escAttr(opt.value)}" type="button">${escHtml(opt.value)}</button>`,
          )
          .join('')}
      </div>`
  }

  $('dictBody').innerHTML = `
    <div class="dict-play-row">
      <button class="dict-play-btn" data-speak="${escAttr(word.hanzi)}" type="button" aria-label="Прослушать слово">🔊</button>
      <div class="dict-play-label">${modeLabel} · HSK ${word.level}</div>
    </div>
    ${answerArea}
    <div class="quiz-feedback" id="dictFeedback"></div>
    <div class="dict-answer" id="dictAnswer"></div>
  `
  updateDictHud()
  if (dict.mode === 'pinyin') {
    const input = document.getElementById('dictInput') as HTMLInputElement | null
    if (input) input.focus()
  }
  if (autoplay) {
    window.setTimeout(() => speak(word.hanzi), 280)
  }
}

function finishDictation(correct: boolean): void {
  const word = dict.current
  if (!word) return
  dict.total++
  if (correct) {
    dict.score++
    dict.streak++
  } else {
    dict.streak = 0
  }
  const answer = $('dictAnswer')
  answer.innerHTML = dictAnswerHtml(word)
  $<HTMLButtonElement>('dictNext').hidden = false
  updateDictHud()
}

function answerDictOption(value: string, btn: HTMLButtonElement): void {
  if (dict.answered || !dict.current) return
  dict.answered = true
  const word = dict.current
  const correctValue = dict.mode === 'hanzi' ? word.hanzi : word.translation
  const isCorrect = value === correctValue

  document.querySelectorAll<HTMLButtonElement>('.dict-option').forEach((b) => {
    b.disabled = true
    if (b.dataset.dictValue === correctValue) b.classList.add('correct')
    else if (b === btn) b.classList.add('wrong')
    else b.classList.add('dim')
  })

  const feedback = $('dictFeedback')
  feedback.className = `quiz-feedback ${isCorrect ? 'good' : 'bad'}`
  feedback.textContent = isCorrect ? 'Правильно! 太棒了! 🎉' : 'Не совсем — смотрите правильный ответ ниже.'
  finishDictation(isCorrect)
}

function checkDictationPinyin(): void {
  if (dict.answered || !dict.current) return
  const input = document.getElementById('dictInput') as HTMLInputElement | null
  if (!input) return
  dict.answered = true
  const word = dict.current
  const val = input.value.trim()
  const ok = val.length > 0 && normalizePinyin(val) === normalizePinyin(word.pinyin)
  input.disabled = true
  const checkBtn = document.getElementById('dictCheck') as HTMLButtonElement | null
  if (checkBtn) checkBtn.disabled = true
  const feedback = $('dictFeedback')
  feedback.className = `quiz-feedback ${ok ? 'good' : 'bad'}`
  feedback.textContent = ok
    ? 'Верно! 🎉'
    : `Не совсем. Вы написали «${val || '—'}», правильно: ${word.pinyin}.`
  finishDictation(ok)
}

function showDictHint(): void {
  if (!dict.current || dict.answered) return
  const word = dict.current
  const syllables = word.pinyin.trim().split(/\s+/).filter(Boolean)
  const norm = syllables.map(normalizePinyin)
  const parts = norm
    .map((s, i) => `слог ${i + 1}: буква «${s.charAt(0) || '?'}»`)
    .join(' · ')
  const el = $('dictHintText')
  el.textContent = `Подсказка: слогов — ${syllables.length} (${parts}). Тоны можно писать или не писать.`
}

/* ============================== Переводчик (MyMemory API + pinyin-pro) ============================== */

async function translateCustom(): Promise<void> {
  const textEl = $<HTMLTextAreaElement>('trText')
  const resultEl = $('trResult')
  const btn = $<HTMLButtonElement>('trBtn')
  const text = textEl.value.trim()
  if (!text) {
    resultEl.innerHTML = '<p class="tr-error">Введите текст для перевода.</p>'
    return
  }
  const dir = $<HTMLSelectElement>('trDir').value
  const pair = dir === 'zh-ru' ? 'zh-CN|ru-RU' : 'en|zh-CN'
  btn.disabled = true
  btn.textContent = 'Переводим…'
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(pair)}`
    const res = await fetch(url)
    const data = (await res.json()) as {
      responseStatus?: string | number
      responseData?: { translatedText?: string }
    }
    const translated = (data.responseData?.translatedText ?? '').trim()
    if (!translated || /MYMEMORY WARNING/i.test(translated) || String(data.responseStatus) !== '200') {
      throw new Error('quota')
    }
    const zhSide = dir === 'zh-ru' ? text : translated
    let py = ''
    try {
      py = pinyin(zhSide, { toneType: 'symbol' })
    } catch {
      py = ''
    }
    resultEl.innerHTML = `
      <div class="tr-main">${escHtml(translated)}</div>
      ${py ? `<div class="tr-pinyin">${escHtml(py)}</div>` : ''}
      <div style="margin-top:10px"><button class="btn btn-primary btn-small" data-speak="${escAttr(zhSide)}" type="button">🔊 Прослушать китайский</button></div>
      <p class="tr-note">Перевод: бесплатный MyMemory Translation Memory API (без ключа) · Пиньинь: локальная библиотека pinyin-pro</p>
    `
  } catch {
    resultEl.innerHTML =
      '<p class="tr-error">Не удалось перевести: скорее всего, исчерпана бесплатная дневная квота MyMemory API (лимит по IP). Попробуйте завтра или сократите текст.</p>'
  } finally {
    btn.disabled = false
    btn.textContent = '🌐 Перевести'
  }
}

/* ============================== События ============================== */

function toggleFav(id: string): void {
  if (favorites.has(id)) favorites.delete(id)
  else favorites.add(id)
  saveSet('hsk1-favs', favorites)
  renderLevelChips()
  renderGrid()
  if (!modalOverlay.hidden) {
    const w = wordById.get(id)
    if (w) openModal(w)
  }
}

function toggleKnown(id: string): void {
  if (known.has(id)) known.delete(id)
  else known.add(id)
  saveSet('hsk1-known', known)
  updateProgress()
  renderGrid()
  if (!modalOverlay.hidden) {
    const w = wordById.get(id)
    if (w) openModal(w)
  }
}

searchInput.addEventListener('input', () => {
  query = searchInput.value
  visibleCount = PAGE_SIZE
  renderGrid()
})

levelChipsEl.addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-level-filter]')
  if (!chip) return
  activeLevel = chip.dataset.levelFilter as LevelFilter
  visibleCount = PAGE_SIZE
  renderLevelChips()
  renderGrid()
})

themeChipsEl.addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-theme-filter]')
  if (!chip) return
  activeTheme = chip.dataset.themeFilter ?? 'Все'
  visibleCount = PAGE_SIZE
  renderThemeChips()
  renderGrid()
})

$('grammarChips').addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-grammar-filter]')
  if (!chip) return
  grammarLevel = chip.dataset.grammarFilter ?? 'all'
  renderGrammarChips()
  renderGrammar()
})

$('showMoreBtn').addEventListener('click', () => {
  visibleCount += PAGE_SIZE
  renderGrid()
})

$('resetFilters').addEventListener('click', () => {
  query = ''
  searchInput.value = ''
  activeLevel = 'all'
  activeTheme = 'Все'
  visibleCount = PAGE_SIZE
  renderLevelChips()
  renderThemeChips()
  renderGrid()
})

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement

  const speakBtn = target.closest<HTMLElement>('[data-speak]')
  if (speakBtn) {
    e.preventDefault()
    e.stopPropagation()
    speak(speakBtn.dataset.speak ?? '')
    return
  }

  const translateBtn = target.closest<HTMLElement>('[data-translate-word]')
  if (translateBtn && translateBtn instanceof HTMLButtonElement) {
    e.preventDefault()
    e.stopPropagation()
    void translateWordById(translateBtn.dataset.translateWord ?? '', translateBtn)
    return
  }

  const strokeLink = target.closest<HTMLElement>('[data-stroke-word-link]')
  if (strokeLink) {
    e.preventDefault()
    e.stopPropagation()
    closeModal()
    void setStrokeWord(strokeLink.dataset.strokeWordLink ?? '', true)
    document.getElementById('strokes')?.scrollIntoView({ behavior: 'smooth' })
    return
  }

  const dictOption = target.closest<HTMLButtonElement>('.dict-option')
  if (dictOption && dictOption.dataset.dictValue !== undefined) {
    answerDictOption(dictOption.dataset.dictValue, dictOption)
    return
  }

  if (target.closest('#dictCheck')) {
    checkDictationPinyin()
    return
  }
  if (target.closest('#dictHintBtn')) {
    showDictHint()
    return
  }

  const favBtn = target.closest<HTMLElement>('[data-fav]')
  if (favBtn) {
    e.preventDefault()
    e.stopPropagation()
    toggleFav(favBtn.dataset.fav ?? '')
    return
  }

  const knownBtn = target.closest<HTMLElement>('[data-known]')
  if (knownBtn) {
    e.preventDefault()
    e.stopPropagation()
    toggleKnown(knownBtn.dataset.known ?? '')
    return
  }

  const optionBtn = target.closest<HTMLButtonElement>('.quiz-option')
  if (optionBtn && optionBtn.dataset.option !== undefined) {
    answerQuiz(optionBtn.dataset.option, optionBtn)
    return
  }

  if (target.closest('#flashCard')) {
    flipCard()
  }
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal()
  const t = e.target as HTMLElement
  if (t && t.id === 'dictInput' && e.key === 'Enter') {
    e.preventDefault()
    checkDictationPinyin()
  }
})

gridEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button')) return
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-open]')
  if (!card) return
  const word = wordById.get(card.dataset.open ?? '')
  if (word) openModal(word)
})

gridEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-open]')
  if (!card) return
  e.preventDefault()
  const word = wordById.get(card.dataset.open ?? '')
  if (word) openModal(word)
})

/* ----- флеш-карточки ----- */
$('flashCard').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    flipCard()
  }
  if (e.key === 'ArrowRight') nextCard(1)
  if (e.key === 'ArrowLeft') nextCard(-1)
})
$('flashPrev').addEventListener('click', () => nextCard(-1))
$('flashNext').addEventListener('click', () => nextCard(1))
$('flashAgain').addEventListener('click', () => nextCard(1))
$('flashKnow').addEventListener('click', markCurrentKnown)
$('flashShuffle').addEventListener('click', () => {
  deck = shuffle(deck)
  deckIndex = 0
  flipped = false
  renderFlash()
})
$<HTMLSelectElement>('flashLevel').addEventListener('change', rebuildDeck)

/* ----- тест ----- */
$('quizNext').addEventListener('click', newQuizQuestion)
$('quizRestart').addEventListener('click', () => {
  quiz.score = 0
  quiz.streak = 0
  quiz.total = 0
  newQuizQuestion()
})
$<HTMLSelectElement>('quizLevel').addEventListener('change', () => {
  quiz.score = 0
  quiz.streak = 0
  quiz.total = 0
  newQuizQuestion()
})

/* ----- диктант ----- */
$('dictNext').addEventListener('click', () => newDictation(true))
$('dictRestart').addEventListener('click', () => {
  dict.score = 0
  dict.streak = 0
  dict.total = 0
  dict.prevId = ''
  newDictation(true)
})
$<HTMLSelectElement>('dictLevel').addEventListener('change', () => newDictation(true))
document.querySelectorAll<HTMLInputElement>('input[name="dictMode"]').forEach((r) => {
  r.addEventListener('change', () => newDictation(true))
})

/* ----- черты ----- */
$('strokePlay').addEventListener('click', playStrokes)
$('strokePrev').addEventListener('click', () => {
  stopStrokeTimer()
  strokeStep = Math.max(0, strokeStep - 1)
  renderStrokes(true)
})
$('strokeNext').addEventListener('click', () => {
  stopStrokeTimer()
  strokeStep = Math.min(totalStrokeSteps(), strokeStep + 1)
  renderStrokes(true)
})
$('strokeAll').addEventListener('click', () => {
  stopStrokeTimer()
  strokeStep = totalStrokeSteps()
  renderStrokes(false)
})
$('strokeReset').addEventListener('click', () => {
  stopStrokeTimer()
  strokeStep = 0
  renderStrokes(false)
})
$<HTMLInputElement>('strokeInput').addEventListener('change', (e) => {
  void setStrokeWord((e.target as HTMLInputElement).value, false)
})
$<HTMLInputElement>('strokeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    void setStrokeWord((e.target as HTMLInputElement).value, true)
  }
})
document.querySelector('.stroke-quick')?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-stroke-word]')
  if (!btn) return
  void setStrokeWord(btn.dataset.strokeWord ?? '', true)
})

/* ----- переводчик ----- */
$('trBtn').addEventListener('click', () => void translateCustom())

/* ----- голос ----- */
$<HTMLSelectElement>('engineSel').addEventListener('change', (e) => {
  settings.engine = (e.target as HTMLSelectElement).value as TtsEngine
  saveSettings()
  syncVoiceUi()
})
$<HTMLSelectElement>('voiceSel').addEventListener('change', (e) => {
  settings.voiceURI = (e.target as HTMLSelectElement).value
  saveSettings()
})
$<HTMLInputElement>('rateRange').addEventListener('input', (e) => {
  settings.rate = parseFloat((e.target as HTMLInputElement).value)
  $('rateVal').textContent = `${settings.rate.toFixed(2)}×`
  saveSettings()
})
$<HTMLInputElement>('pitchRange').addEventListener('input', (e) => {
  settings.pitch = parseFloat((e.target as HTMLInputElement).value)
  $('pitchVal').textContent = settings.pitch.toFixed(2)
  saveSettings()
})
$('voiceTest').addEventListener('click', () => {
  speak('你好，我是小明。很高兴认识你！')
})
if ('speechSynthesis' in window) {
  speechSynthesis.addEventListener('voiceschanged', populateVoices)
}

/* ----- модалка ----- */
$('modalClose').addEventListener('click', closeModal)
modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay) closeModal()
})

/* ============================== Ключи (部首) ============================== */

let keysLevel: string = 'all'
let keysQuery = ''

function renderKeysChips(): void {
  const chips: Array<{ value: string; label: string; count: number }> = [
    { value: 'all', label: 'Все уровни', count: radicals.length },
    ...[1, 2, 3, 4, 5].map((l) => ({
      value: String(l),
      label: `HSK ${l}`,
      count: radicals.filter((r) => r.level === l).length,
    })),
  ]
  $('keysChips').innerHTML = chips
    .map(
      (c) => `<button type="button" class="chip${keysLevel === c.value ? ' active' : ''}" data-keys-level="${c.value}">${c.label}<span class="chip-count">${c.count}</span></button>`,
    )
    .join('')
  document.querySelectorAll<HTMLButtonElement>('[data-keys-level]').forEach((b) => {
    b.addEventListener('click', () => {
      keysLevel = b.dataset.keysLevel ?? 'all'
      renderKeysChips()
      renderKeys()
    })
  })
}

function renderKeys(): void {
  const q = keysQuery.trim().toLowerCase()
  const list = radicals.filter((r) => {
    if (keysLevel !== 'all' && r.level !== Number(keysLevel)) return false
    if (!q) return true
    return (
      r.symbol.includes(q) ||
      r.pinyin.toLowerCase().includes(q) ||
      r.ru.toLowerCase().includes(q) ||
      r.en.toLowerCase().includes(q)
    )
  })
  $('keysCount').textContent = `Показано ключей: ${list.length} из ${radicals.length}`
  $('keysGrid').innerHTML = list
    .map((r) => {
      const examples = r.examples
        .map(
          (ex) => `<button type="button" class="key-example" data-word-id="${escAttr(ex.id)}" title="Открыть карточку слова"><span class="key-example-hanzi">${escHtml(ex.hanzi)}</span><span class="key-example-trans">${escHtml(ex.translation)}</span></button>`,
        )
        .join('')
      return `
      <article class="key-card">
        <div class="key-card-top">
          <span class="key-symbol">${escHtml(r.symbol)}</span>
          <span class="key-level">HSK ${r.level}</span>
        </div>
        <div class="key-pinyin">${escHtml(r.pinyin)}</div>
        <div class="key-ru">${escHtml(r.ru)}</div>
        <div class="key-count">В словаре HSK: ${r.count} иероглифов</div>
        <div class="key-examples">${examples}</div>
        <button type="button" class="btn btn-ghost btn-small key-speak" data-speak="${escAttr(r.symbol)}">🔊 Ключ</button>
      </article>`
    })
    .join('')
  document.querySelectorAll<HTMLButtonElement>('.key-example').forEach((b) => {
    b.addEventListener('click', () => {
      const w = wordById.get(b.dataset.wordId ?? '')
      if (w) openModal(w)
    })
  })
}

$('keysSearch').addEventListener('input', (e) => {
  keysQuery = (e.target as HTMLInputElement).value
  renderKeys()
})

/* ============================== Игра «Собери иероглиф» ============================== */

type GameChar = (typeof gameChars)[number]

interface KeyGameState {
  current: GameChar | null
  mode: 'key' | 'base'
  options: string[]
  selected: string | null
  answered: boolean
  score: number
  streak: number
  total: number
}

const kg: KeyGameState = {
  current: null,
  mode: 'key',
  options: [],
  selected: null,
  answered: false,
  score: 0,
  streak: 0,
  total: 0,
}

function kgBest(): number {
  try {
    return Number(localStorage.getItem('hsk1-kg-best') ?? '0') || 0
  } catch {
    return 0
  }
}

function kgSaveBest(v: number): void {
  try {
    localStorage.setItem('hsk1-kg-best', String(v))
  } catch {
    /* localStorage недоступен */
  }
}

function kgLoadRuCache(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem('hsk1-kg-ru') ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

const kgRuCache: Record<string, string> = kgLoadRuCache()

function kgSaveRu(char: string, ru: string): void {
  kgRuCache[char] = ru
  try {
    localStorage.setItem('hsk1-kg-ru', JSON.stringify(kgRuCache))
  } catch {
    /* кэш недоступен */
  }
  // если этот иероглиф — отдельное слово словаря, сохраним перевод и туда
  for (let l = 1; l <= 5; l++) {
    const id = `${l}:${char}`
    const w = wordById.get(id)
    if (w && !w.hasRu) {
      w.translation = ru
      w.hasRu = true
      saveRuTranslation(id, ru)
    }
  }
}

let kgRuPending = false

function kgUpdateRuButton(g: GameChar): void {
  const btn = $<HTMLButtonElement>('kgRuBtn')
  const haveRu = Boolean(g.ru || kgRuCache[g.char])
  btn.hidden = haveRu
  btn.disabled = kgRuPending
  btn.textContent = kgRuPending ? 'Переводим…' : '🌐 Перевести на русский'
}

async function kgFetchRu(g: GameChar): Promise<void> {
  if (kgRuPending || g.ru || kgRuCache[g.char]) return
  kgRuPending = true
  kgUpdateRuButton(g)
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(g.en)}&langpair=en|ru`
    const res = await fetch(url)
    const data = (await res.json()) as {
      responseStatus?: string | number
      responseData?: { translatedText?: string }
    }
    const ru = (data.responseData?.translatedText ?? '').trim()
    if (!ru || /MYMEMORY WARNING/i.test(ru) || String(data.responseStatus) !== '200') {
      throw new Error('quota')
    }
    kgSaveRu(g.char, ru)
    if (kg.current === g) {
      $('kgMeaning').textContent = ru
    }
  } catch {
    /* квота MyMemory или сеть: останется английский глосс и кнопка повтора */
  } finally {
    kgRuPending = false
    if (kg.current) kgUpdateRuButton(kg.current)
  }
}

function kgPool(): GameChar[] {
  const v = $<HTMLSelectElement>('kgLevel').value
  if (v === 'all') return gameChars
  return gameChars.filter((g) => g.level === Number(v))
}

function kgDistractors(pool: GameChar[], correct: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([correct])
  let guard = 0
  while (out.length < 5 && guard < 200) {
    guard += 1
    const g = pool[Math.floor(Math.random() * pool.length)]
    const cand = kg.mode === 'key' ? g.key : g.base
    const info = keyInfo[cand]
    if (!cand || seen.has(cand) || !info?.pinyin) continue
    seen.add(cand)
    out.push(cand)
  }
  return out
}

function kgTargetText(g: GameChar): string {
  return g.ru || kgRuCache[g.char] || g.en
}

function renderKeyGame(): void {
  $('kgScore').textContent = `Счёт: ${kg.score}`
  $('kgStreak').textContent = `Серия: ${kg.streak} 🔥`
  $('kgTotal').textContent = `Вопросов: ${kg.total}`
  $('kgBest').textContent = `Рекорд: ${kgBest()}`
}

function newKeyGame(): void {
  const pool = kgPool()
  if (!pool.length) return
  const g = pool[Math.floor(Math.random() * pool.length)]
  kg.current = g
  kg.answered = false
  kg.selected = null
  const correct = kg.mode === 'key' ? g.key : g.base
  kg.options = shuffle([correct, ...kgDistractors(pool, correct)])
  $('kgPinyin').textContent = g.pinyin
  $('kgMeaning').textContent = kgTargetText(g)
  kgUpdateRuButton(g)
  void kgFetchRu(g)
  const fb = $('kgFeedback')
  fb.textContent = ''
  fb.className = 'kg-feedback'
  const result = $('kgTileResult')
  result.textContent = '?'
  result.classList.remove('kg-correct')
  if (kg.mode === 'key') {
    $('kgTileA').textContent = g.base
    $('kgTileSlot').textContent = '?'
  } else {
    $('kgTileA').textContent = '?'
    $('kgTileSlot').textContent = g.key
  }
  $('kgOptions').innerHTML = kg.options
    .map((sym) => {
      const info = keyInfo[sym]
      return `<button type="button" class="kg-option" data-kg-sym="${escAttr(sym)}"><span class="kg-option-char">${escHtml(sym)}</span><span class="kg-option-pinyin">${escHtml(info?.pinyin ?? '')}</span><span class="kg-option-ru">${escHtml(info?.ru || info?.en || '')}</span></button>`
    })
    .join('')
  document.querySelectorAll<HTMLButtonElement>('.kg-option').forEach((b) => {
    b.addEventListener('click', () => selectKeyOption(b.dataset.kgSym ?? ''))
  })
  $('kgCheck').hidden = false
  $('kgNext').hidden = true
  renderKeyGame()
}

function selectKeyOption(sym: string): void {
  if (!kg.current || kg.answered) return
  kg.selected = sym
  document.querySelectorAll<HTMLButtonElement>('.kg-option').forEach((b) => {
    b.classList.toggle('selected', b.dataset.kgSym === sym)
  })
  if (kg.mode === 'key') $('kgTileSlot').textContent = sym
  else $('kgTileA').textContent = sym
}

function checkKeyGame(): void {
  const g = kg.current
  if (!g || kg.answered) return
  const f = $('kgFeedback')
  if (!kg.selected) {
    f.textContent = 'Сначала выберите карточку ниже 👇'
    f.className = 'kg-feedback kg-feedback-warn'
    return
  }
  kg.answered = true
  kg.total += 1
  const correctSym = kg.mode === 'key' ? g.key : g.base
  const ok = kg.selected === correctSym
  const result = $('kgTileResult')
  if (ok) {
    kg.score += 100
    kg.streak += 1
    if (kg.score > kgBest()) kgSaveBest(kg.score)
    result.textContent = g.char
    result.classList.add('kg-correct')
    const info = keyInfo[correctSym]
    f.textContent = `✅ Верно! ${g.base} + ${g.key} = ${g.char} (${g.pinyin}) — ${kgTargetText(g)}. Ключ ${correctSym}: ${info?.pinyin ?? ''} — ${info?.ru || info?.en || ''}.`
    f.className = 'kg-feedback kg-feedback-ok'
    speak(g.char)
  } else {
    kg.streak = 0
    f.textContent = `❌ Не то. ${g.base} + ${g.key} = ${g.char} (${g.pinyin}) — ${kgTargetText(g)}.`
    f.className = 'kg-feedback kg-feedback-bad'
  }
  document.querySelectorAll<HTMLButtonElement>('.kg-option').forEach((b) => {
    const sym = b.dataset.kgSym ?? ''
    b.classList.toggle('correct', sym === correctSym)
    b.classList.toggle('wrong', !ok && sym === kg.selected)
    b.disabled = true
  })
  $('kgCheck').hidden = true
  $('kgNext').hidden = false
  renderKeyGame()
}

$('kgRuBtn').addEventListener('click', () => {
  if (kg.current) void kgFetchRu(kg.current)
})
$('kgCheck').addEventListener('click', checkKeyGame)
$('kgNext').addEventListener('click', newKeyGame)
$('kgRestart').addEventListener('click', () => {
  kg.score = 0
  kg.streak = 0
  kg.total = 0
  newKeyGame()
})
$<HTMLSelectElement>('kgLevel').addEventListener('change', newKeyGame)
document.querySelectorAll<HTMLInputElement>('input[name="kgMode"]').forEach((r) => {
  r.addEventListener('change', () => {
    kg.mode = r.value === 'base' ? 'base' : 'key'
    newKeyGame()
  })
})

/* ============================== Кнопка «наверх» ============================== */

function wireToTop(): void {
  const btn = $('toTop')
  window.addEventListener(
    'scroll',
    () => {
      btn.classList.toggle('visible', window.scrollY > 600)
    },
    { passive: true },
  )
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }))
}

/* ============================== Инициализация ============================== */

function init(): void {
  populateVoices()
  syncVoiceUi()
  renderLevelChips()
  renderThemeChips()
  renderGrid()
  renderGrammarChips()
  renderGrammar()
  renderPhraseChips()
  renderPhrases()
  renderKeysChips()
  renderKeys()
  newKeyGame()
  wireToTop()
  rebuildDeck()
  newQuizQuestion()
  newDictation(false)
  updateProgress()
  void setStrokeWord('你好中国', false)
}

init()
