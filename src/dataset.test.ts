import { BASE_NAMES, buildTierMap } from './dataset'
import { normKey } from './normalize'

test('buildTierMap exposes the desecrated cost-Life ladder', () => {
  const map = buildTierMap()
  const ladders = map.get(normKey('(148-178)% increased Spell Damage with Spells that cost Life'))
  expect(ladders?.length).toBeGreaterThanOrEqual(1)
  const tiers = ladders![0]
  expect(tiers.at(-1)).toMatchObject({ min: 148, max: 178 })
  expect(tiers[0]).toMatchObject({ min: 74, max: 89 })
})

test('BASE_NAMES maps uppercased OCR text back to the original base name', () => {
  expect(BASE_NAMES.get('GELID STAFF')).toBe('Gelid Staff')
})

test('buildTierMap exposes averaged "Adds # to # Damage" ladders (issue #456)', () => {
  // "Adds (a-b) to (c-d) Damage" is a two-stat (minimum_added + maximum_added) item
  // mod. It used to be dropped by the single-stat-only guard, so the OCR line had no
  // ladder to match. It must now tier by the average of the two rolls.
  const key = normKey('Adds (2-3) to (4-6) Cold Damage')
  expect(key).toBe('ADDS # TO # COLD DAMAGE')
  const ladders = buildTierMap('Keyblade').get(key)
  expect(ladders?.length).toBeGreaterThanOrEqual(1)
  const tiers = ladders!.flat()
  // (2-3)+(4-6) averages to {min:3, max:4.5}; the top tier (112-124)+(168-189) to {min:140, max:156.5}.
  expect(tiers).toContainEqual({ min: 3, max: 4.5, lvl: 1 })
  expect(tiers).toContainEqual({ min: 140, max: 156.5, lvl: 81 })
})

test('base-scoping yields a narrower mana pool than the merged fallback', () => {
  const key = normKey('+(60-69) to maximum Mana')
  const mergedLadders = buildTierMap().get(key) ?? []
  const scopedLadders = buildTierMap('Gelid Staff').get(key) ?? []
  const mergedTiers = mergedLadders.flat().length
  const scopedTiers = scopedLadders.flat().length
  expect(mergedTiers).toBeGreaterThan(0)
  expect(scopedTiers).toBeGreaterThan(0)
  expect(scopedTiers).toBeLessThanOrEqual(mergedTiers)
})
