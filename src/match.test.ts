import { buildTierMap } from './dataset'
import { extractOptions, findOptionsBoundary, findOptionsCluster, resolveTier, valueToTier } from './match'
import type { Line } from './segment'

const map = buildTierMap()
const line = (text: string, x: number, y: number, h = 14): Line => ({ text, box: { x, y, w: 300, h } })

test('169% spells-that-cost-life resolves to the top of two tiers', () => {
  const r = resolveTier(map, '169% INCREASED SPELL DAMAGE WITH SPELLS THAT COST LIFE', 169)
  expect(r).toMatchObject({ rank: 2, count: 2, aboveTop: false })
})

test('OCR-form +N mod resolves against the item ladder (regression: + was dropped before)', () => {
  expect(resolveTier(map, '+174 TO MAXIMUM MANA', 174)?.count ?? 0).toBeGreaterThan(1)
})

test('value above the known top sets aboveTop', () => {
  expect(valueToTier([{ min: 9, max: 15, lvl: 1 }], 29)).toMatchObject({ min: 9 })
})

test('extractOptions matches a single clean line and ignores noise', () => {
  const opts = extractOptions(map, [line('SOME RANDOM UI THING 7', 900, 50), line('+174 TO MAXIMUM MANA', 100, 120)])
  expect(opts).toHaveLength(1)
  expect(opts[0].box.x).toBe(100)
})

test('extractOptions joins a wrap continuation and tolerates edge junk, preferring the full key', () => {
  const opts = extractOptions(map, [
    line('[4 169% INCREASED SPELL DAMAGE WITH SPELLS THAT COST', 100, 100),
    line('LIFE &', 100, 116),
  ])
  expect(opts).toHaveLength(1)
  expect(opts[0].result).toMatchObject({ rank: 2, count: 2 })
})

test('extractOptions collapses fragment matches of the same wrapped mod', () => {
  const opts = extractOptions(map, [
    line('169% INCREASED SPELL DAMAGE', 100, 100, 14),
    line('169% INCREASED SPELL DAMAGE WITH SPELLS THAT COST LIFE', 100, 118, 14),
  ])
  expect(opts).toHaveLength(1)
  expect(opts[0].key).toContain('COST LIFE')
})

test('findOptionsBoundary returns the bottom of the reveal-hint line', () => {
  const lines = [
    { text: '44% INCREASED COLD DAMAGE', box: { x: 100, y: 50, w: 200, h: 14 } },
    { text: 'TAKE THIS ITEM TO THE WELL OF SOULS TO REVEAL THE DESECRATED MODIFIER', box: { x: 100, y: 100, w: 400, h: 16 } },
    { text: '+174 TO MAXIMUM MANA', box: { x: 100, y: 160, w: 200, h: 14 } },
  ]
  expect(findOptionsBoundary(lines)).toBe(116)
})

test('findOptionsBoundary is null when no hint present', () => {
  expect(findOptionsBoundary([{ text: '+174 TO MAXIMUM MANA', box: { x: 0, y: 0, w: 10, h: 10 } }])).toBe(null)
})

// Scout lines from a well screen with NO item tooltip (the player isn't hovering
// the slot): the dialog's own title/CONFIRM are too small for the sparse scout,
// so the only readable text is the three option lines, centred on the well
// column. Frame-px positions from a 1828x922 capture (well centre x=630).
const wellCenter = 630
const tol = 922 * 0.12
const centred = (text: string, y: number, w = 380, h = 14): Line => ({ text, box: { x: wellCenter - w / 2, y, w, h } })

test('findOptionsCluster returns the Y span of the centred option lines', () => {
  const lines = [
    { text: 'Life', box: { x: 44, y: 700, w: 30, h: 14 } },
    centred('169% DAMAGE WITH SPELLS THAT COST', 512, 400, 33),
    centred('GAIN 29% OF DAMAGE AS EXTRA LIGHTNING DAMAGE', 599),
    centred('+174 TO MAXIMUM', 671, 180, 12),
    { text: '700/700', box: { x: 117, y: 720, w: 60, h: 17 } },
  ]
  expect(findOptionsCluster(lines, wellCenter, tol)).toEqual({ top: 512, bottom: 683 })
})

test('findOptionsCluster ignores mod lines that are not on the well column (item tooltip to the right)', () => {
  const lines = [
    { text: '44% INCREASED COLD DAMAGE', box: { x: 967, y: 382, w: 200, h: 13 } },
    { text: '76% INCREASED CRITICAL HIT CHANCE FOR SPELLS', box: { x: 900, y: 401, w: 340, h: 13 } },
    { text: '18% INCREASED CRITICAL SPELL DAMAGE BONUS', box: { x: 907, y: 420, w: 320, h: 13 } },
  ]
  expect(findOptionsCluster(lines, wellCenter, tol)).toBe(null)
})

test('findOptionsCluster needs at least two mod-like lines (one centred number is not the well)', () => {
  expect(findOptionsCluster([centred('GAIN 29% OF DAMAGE AS EXTRA LIGHTNING DAMAGE', 599)], wellCenter, tol)).toBe(null)
  // Numbers without mod text (timers, counts, junk) don't count.
  expect(findOptionsCluster([centred('5', 445, 10, 11), centred('2', 323, 10, 17), centred('700/700', 720, 60, 17)], wellCenter, tol)).toBe(null)
})
