/**
 * Stroke-order data loading and SVG rendering.
 *
 * Data format (hanzi-writer-data / Make Me A Hanzi project):
 *   { strokes: string[] (SVG path fills), medians: number[][][] (centerlines) }
 * Coordinates live in a 1024x1024 box with origin at the bottom-left, so
 * everything is drawn inside a <g transform="translate(0 1024) scale(1 -1)">.
 *
 * Loading order: local files in public/data/strokes/ (downloaded for HSK1
 * characters by scripts/download_strokes.py), then the free jsDelivr CDN
 * copy of hanzi-writer-data for any other character.
 */

export interface StrokeData {
  strokes: string[]
  medians: number[][][]
}

const LOCAL_BASE = '/data/strokes/'
const CDN_BASE = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/'

const cache = new Map<string, Promise<StrokeData | null>>()

export function loadStrokeData(char: string): Promise<StrokeData | null> {
  const existing = cache.get(char)
  if (existing) return existing
  const promise = (async (): Promise<StrokeData | null> => {
    for (const base of [LOCAL_BASE, CDN_BASE]) {
      try {
        const res = await fetch(base + encodeURIComponent(char) + '.json')
        if (!res.ok) continue
        const data = (await res.json()) as StrokeData
        if (data && Array.isArray(data.strokes) && data.strokes.length > 0) {
          return data
        }
      } catch {
        /* try next source */
      }
    }
    return null
  })()
  cache.set(char, promise)
  return promise
}

/**
 * Builds one character cell (田字格 background + strokes).
 * `shown` strokes are visible: completed ones are dark, the newest one is
 * highlighted and (when `animate` is true) its median centerline is drawn
 * with a stroke-dash animation class that the caller can trigger.
 */
export function strokeCellSvg(data: StrokeData, shown: number, animate: boolean): string {
  const total = data.strokes.length
  const clamped = Math.max(0, Math.min(shown, total))

  const fills = data.strokes
    .map((d, i) => {
      if (i < clamped - 1) return `<path d="${d}" fill="#232838"/>`
      if (i === clamped - 1) return `<path d="${d}" fill="#e8543f"/>`
      return `<path d="${d}" fill="#dde1ea"/>`
    })
    .join('')

  let median = ''
  const cur = clamped - 1
  if (animate && cur >= 0 && data.medians && data.medians[cur]) {
    const pts = data.medians[cur].map((p) => `${p[0]},${p[1]}`).join(' ')
    median = `<polyline class="median-anim" points="${pts}" fill="none" stroke="#b92c1e" stroke-width="86" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>`
  }

  return `<svg viewBox="0 0 1024 1024" class="stroke-svg" aria-hidden="true">
    <rect x="0" y="0" width="1024" height="1024" fill="#fffdf7"/>
    <line x1="512" y1="0" x2="512" y2="1024" stroke="#f0dfc2" stroke-width="6" stroke-dasharray="28 22"/>
    <line x1="0" y1="512" x2="1024" y2="512" stroke="#f0dfc2" stroke-width="6" stroke-dasharray="28 22"/>
    <line x1="0" y1="0" x2="1024" y2="1024" stroke="#f7ead0" stroke-width="4" stroke-dasharray="20 24"/>
    <line x1="1024" y1="0" x2="0" y2="1024" stroke="#f7ead0" stroke-width="4" stroke-dasharray="20 24"/>
    <g transform="translate(0 1024) scale(1 -1)">${fills}${median}</g>
  </svg>`
}

/** Runs the draw-on animation for every .median-anim polyline in `root`. */
export function animateMedians(root: HTMLElement, durationMs: number): void {
  root.querySelectorAll<SVGPolylineElement>('.median-anim').forEach((el) => {
    try {
      const len = el.getTotalLength()
      el.style.strokeDasharray = `${len}`
      el.style.strokeDashoffset = `${len}`
      // force reflow so the transition applies
      void el.getBoundingClientRect()
      el.style.transition = `stroke-dashoffset ${durationMs}ms linear`
      el.style.strokeDashoffset = '0'
    } catch {
      /* polyline without geometry - ignore */
    }
  })
}
