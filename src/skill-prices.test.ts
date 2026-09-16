import { expect, test, vi } from 'vitest'
import { enrichSkillPrices } from './skill-prices'
import { buildPriceIndex, priceRewards, type Candidate } from './rewards'

const skill: Candidate = { name: 'Hollow Shell (Level 20)', qty: 1, explicit: true, box: { x: 0, y: 0, w: 1, h: 1 }, skill: { name: 'Hollow Shell', level: 20 } }
const quote = { name: skill.name, chaosValue: 50, sampleSize: 5 }

test('fills skill prices once per skill while keeping existing currency prices', async () => {
  const lookup = vi.fn().mockResolvedValue(quote)
  const update = vi.fn()
  await enrichSkillPrices([skill, skill], buildPriceIndex([{ name: 'Chaos Orb', chaosValue: 10 }]), lookup, async () => true, update)
  expect(lookup).toHaveBeenCalledOnce()
  expect(lookup).toHaveBeenCalledWith('Hollow Shell', 20)
  expect(priceRewards([skill], update.mock.calls[0][0])[0].text).toBe('~50 ex')
  expect(update.mock.calls[0][0].get('chaos orb')[0].chaosValue).toBe(10)
})

test('never publishes a response after the overlay closes or is replaced', async () => {
  let active = true
  const update = vi.fn()
  const lookup = vi.fn(async () => { active = false; return quote })
  await enrichSkillPrices([skill], buildPriceIndex([]), lookup, async () => active, update)
  expect(update).not.toHaveBeenCalled()
})

test('does not query ordinary rewards or already priced skills', async () => {
  const lookup = vi.fn()
  await enrichSkillPrices([skill, { ...skill, skill: undefined, name: 'Thaumaturgic Flux (Level 20)' }], buildPriceIndex([quote]), lookup, async () => true, vi.fn())
  expect(lookup).not.toHaveBeenCalled()
})

test('stops further lookups after a transport error', async () => {
  const lookup = vi.fn().mockRejectedValue(new Error('Rate limited'))
  const update = vi.fn()
  await enrichSkillPrices([skill, { ...skill, skill: { name: 'Another Skill', level: 20 } }], buildPriceIndex([]), lookup, async () => true, update)
  expect(lookup).toHaveBeenCalledOnce()
  expect(update.mock.calls[0][1]).toContain('unavailable')
})
