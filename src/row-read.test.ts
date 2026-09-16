import { describe, expect, test, vi } from 'vitest'
import { hasRuneParchment, parchmentRows, readRewardColumn, rewardColumn } from './row-read'
import type { GameCapture } from '@scalpelpoe/plugin-sdk'
import { ocrRegion } from './ocr'

vi.mock('./ocr', async (original) => ({
  ...await original<typeof import('./ocr')>(),
  ocrRegion: vi.fn(),
}))

function fullPanel(height = 1080, count = 14): GameCapture {
  const width = Math.round(height * 16 / 9)
  const pixels = new Uint8ClampedArray(width * height * 4).fill(210)
  const region = rewardColumn({ height })
  for (let row = 0; row < count; row++) {
    const top = Math.round(region.y + 10 + row * (region.h - 35) / Math.max(1, count - 1))
    for (let y = top; y < top + Math.round(height * 0.014); y++) {
      for (let x = Math.round(height * 0.4); x < Math.round(height * 0.46); x += 2) {
        pixels.fill(30, (y * width + x) * 4, (y * width + x) * 4 + 3)
      }
    }
  }
  return { pixels, width, height, origin: { x: 0, y: 0 }, scale: 1 } as GameCapture
}

describe('full rune parchment', () => {
  test.each([1080, 1440, 2160])('keeps all fourteen rows at %ip, including bottom rows', height => {
    const rows = parchmentRows(fullPanel(height))
    expect(rows).toHaveLength(14)
    expect(rows[13]!.y).toBeGreaterThan(height * 0.65)
    expect(rows.every((row, index) => index === 0 || row.y > rows[index - 1]!.y)).toBe(true)
  })

  test('empty parchment does not invent an eight-row grid', () => {
    expect(parchmentRows(fullPanel(1080, 0))).toEqual([])
  })

  test('dark Well backgrounds do not enter the parchment path', () => {
    const frame = fullPanel()
    expect(hasRuneParchment(frame)).toBe(true)
    frame.pixels.fill(30)
    expect(hasRuneParchment(frame)).toBe(false)
  })

  test('reads all fourteen recognized rewards with one pass each', async () => {
    vi.mocked(ocrRegion).mockReset().mockResolvedValue({
      words: [{ text: '2x Exalted Orb', confidence: 95, bbox: { x0: 0, y0: 0, x1: 100, y1: 20 } }], lines: [],
    })
    const result = await readRewardColumn(fullPanel())
    expect(result.candidates).toHaveLength(14)
    expect(result.candidates.every(row => row.qty === 2 && row.name === 'Exalted Orb')).toBe(true)
    expect(ocrRegion).toHaveBeenCalledTimes(14)
  })

  test('retries an unreadable band and preserves its actual position', async () => {
    vi.mocked(ocrRegion).mockReset()
      .mockResolvedValueOnce({ words: [], lines: [] })
      .mockResolvedValueOnce({ words: [{ text: '3x Regal Orb', confidence: 95, bbox: { x0: 0, y0: 0, x1: 100, y1: 20 } }], lines: [] })
    const frame = fullPanel(1080, 1)
    const result = await readRewardColumn(frame)
    expect(result.candidates[0]?.qty).toBe(3)
    expect(result.candidates[0]?.box).toEqual(parchmentRows(frame)[0])
    expect(ocrRegion).toHaveBeenCalledTimes(2)
  })
})
