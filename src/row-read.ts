import type { GameCapture } from '@scalpelpoe/plugin-sdk'
import { detectRewardRowBands } from './panel-layout'
import { TEXT_LEFT_IN_PANEL, TEXT_RIGHT_IN_PANEL, type PanelRect } from './panel-geometry'
import { pickBestRowDecode, RUNESHAPE_READER_VERSION } from './decode-row'
import { ocrRegion, stabilizeRewardLines } from './ocr'
import { expandTruncatedRewardName, type Candidate } from './rewards'
import type { Box, Line } from './segment'
import { matchCanonicalRewardName } from './rewards-catalog'

/** Scan the full parchment, including rows below the usual eight-row layout. */
export function rewardColumn(frame: Pick<GameCapture, 'height'>): Box {
  return { x: frame.height * 0.20, y: frame.height * 0.135, w: frame.height * 0.303, h: frame.height * 0.565 }
}

/** Cheap routing hint; callers also require recognized rewards before selecting runes. */
export function hasRuneParchment(frame: Pick<GameCapture, 'pixels' | 'width' | 'height'>): boolean {
  let light = 0
  let sampled = 0
  const region = rewardColumn(frame)
  for (let y = Math.round(region.y); y < Math.min(frame.height, region.y + region.h); y += 12) {
    for (let x = Math.round(region.x); x < Math.min(frame.width, region.x + region.w); x += 12) {
      const i = (y * frame.width + x) * 4
      if (Math.min(frame.pixels[i]!, frame.pixels[i + 1]!, frame.pixels[i + 2]!) > 120) light++
      sampled++
    }
  }
  // Empty parchment below a short list is considerably darker than reward strips.
  return sampled > 0 && light / sampled > 0.30
}

/** Locate dark lettering on the light parchment without OCR or a guessed row grid. */
export function parchmentRows(frame: Pick<GameCapture, 'pixels' | 'width' | 'height'>): Box[] {
  const region = rewardColumn(frame)
  const rows: Box[] = []
  let start = -1
  let last = -1
  const gap = Math.max(2, Math.round(frame.height * 0.004))
  const flush = () => {
    if (start >= 0 && last - start >= frame.height * 0.007 && last - start < frame.height * 0.035) {
      rows.push({ x: region.x, y: start - 3, w: region.w, h: last - start + 7 })
    }
    start = last = -1
  }
  for (let y = Math.round(region.y); y < Math.min(frame.height, region.y + region.h); y++) {
    let count = 0
    for (let x = Math.round(frame.height * 0.32); x < Math.min(frame.width, region.x + region.w); x++) {
      const offset = (y * frame.width + x) * 4
      if (Math.max(frame.pixels[offset]!, frame.pixels[offset + 1]!, frame.pixels[offset + 2]!) < 75) count++
    }
    if (count >= 4 && count < frame.height * 0.10) {
      if (start < 0) start = y
      last = y
    } else if (start >= 0 && y - last > gap) flush()
  }
  flush()
  return rows
}

export async function readRewardColumn(frame: GameCapture): Promise<RowReadResult> {
  const rows = parchmentRows(frame)
  const lines: Line[] = []
  const candidates: Candidate[] = []
  for (const box of rows) {
    const result = await ocrRegion(frame, box, 900, 'line', 'parchment')
    const row = { text: result.words.map(word => word.text).join(' '), box }
    let decoded = pickBestRowDecode([row.text])
    // Paper texture can look like text; only explicit quantities identify rewards.
    if (!decoded?.explicit || !matchCanonicalRewardName(decoded.name)) {
      const retry = await ocrRegion(frame, box, 1800, 'line')
      decoded = pickBestRowDecode([retry.words.map(word => word.text).join(' '), row.text]) ?? decoded
    }
    if (!decoded?.explicit) continue
    lines.push({ text: decoded.raw, box: row.box })
    candidates.push({ qty: decoded.qty, name: decoded.name, box: row.box, explicit: decoded.explicit })
  }
  return { lines, candidates, method: `full-panel text bands (${candidates.length} rows, selective retries)` }
}

export const PANEL_TOP_FRAC = 0.05
export const PANEL_W_FRAC = 0.56
export const PANEL_H_FRAC = 0.82

const ROW_TARGET_W = 1800

export function panelRect(frame: Pick<GameCapture, 'height'>): PanelRect {
  const y = frame.height * PANEL_TOP_FRAC
  const h = frame.height * PANEL_H_FRAC - y
  return { x: 0, y, w: frame.height * PANEL_W_FRAC, h }
}

function textColumn(slot: { y: number; h: number }, panel: PanelRect): { x: number; y: number; w: number; h: number } {
  return {
    x: panel.x + panel.w * TEXT_LEFT_IN_PANEL,
    y: slot.y,
    w: panel.w * (TEXT_RIGHT_IN_PANEL - TEXT_LEFT_IN_PANEL),
    h: slot.h,
  }
}

function pickRowText(lines: Line[], words: import('./segment').Word[], lineGap: number): string {
  const stable = stabilizeRewardLines(lines, words, lineGap)
  const pool = stable.length > 0 ? stable : lines
  const fromLine = pool
    .map((l) => l.text.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0]
  if (fromLine) return fromLine
  return words
    .map((w) => w.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function ocrRowPasses(frame: GameCapture, region: { x: number; y: number; w: number; h: number }): Promise<string[]> {
  const lineGap = Math.max(6, region.h * 0.35)
  const [block, line, column, masked] = await Promise.all([
    ocrRegion(frame, region, ROW_TARGET_W, 'block'),
    ocrRegion(frame, region, ROW_TARGET_W, 'line'),
    ocrRegion(frame, region, ROW_TARGET_W, 'column'),
    ocrRegion(frame, region, ROW_TARGET_W, 'block', 'reward-text'),
  ])
  const reads: string[] = []
  for (const pass of [block, line, column, masked]) {
    const stable = stabilizeRewardLines(pass.lines, pass.words, lineGap)
    for (const l of stable) reads.push(l.text.trim())
    reads.push(pickRowText(pass.lines, pass.words, lineGap))
  }
  return [...new Set(reads.filter((r) => r.length > 2))]
}

export interface RowReadResult {
  lines: Line[]
  candidates: Candidate[]
  method: string
}

/** Detect all visible reward rows, OCR each band, decode against catalog. */
export async function readRewardRows(
  frame: GameCapture,
  onRow?: (index: number, total: number) => void,
): Promise<RowReadResult> {
  const fast = await readRewardColumn(frame)
  if (fast.candidates.length) return fast
  const panel = panelRect(frame)
  const { bands, method: detectMethod, peakCount } = detectRewardRowBands(frame, panel)
  const lines: Line[] = []
  const candidates: Candidate[] = []

  for (let i = 0; i < bands.length; i++) {
    onRow?.(i + 1, bands.length)
    const region = textColumn(bands[i]!, panel)
    const reads = await ocrRowPasses(frame, region)
    const decoded = pickBestRowDecode(reads)
    const box: Box = { x: region.x, y: region.y, w: region.w, h: region.h }

    if (decoded) {
      const name = expandTruncatedRewardName(decoded.name)
      lines.push({ text: decoded.raw, box })
      candidates.push({ qty: decoded.qty, name, box, explicit: true })
    } else {
      const fallback = reads.find((r) => r.length > 2) ?? ''
      lines.push({ text: fallback || `(row ${i + 1})`, box })
      candidates.push({ qty: 1, name: fallback || 'Unread reward', box, explicit: true })
    }
  }

  const detectLabel = detectMethod === 'layout-count' ? `layout-count(${peakCount})` : `fixed-fallback(${bands.length})`
  return {
    lines,
    candidates,
    method: `v${RUNESHAPE_READER_VERSION} ${detectLabel}+masked-ocr (${bands.length} rows)`,
  }
}
