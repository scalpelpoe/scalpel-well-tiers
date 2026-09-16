import { expect, test } from 'vitest'
import { decodeRowText } from './decode-row'

test.each(['Skill level 20: Hollow Shell', 'Skill (Level 20): Hollow Shell', 'Skill: Hollow Shell (Level 20)'])('reads levelled reward %s without a quantity prefix', text => {
  expect(decodeRowText(text)).toMatchObject({ qty: 1, name: 'Hollow Shell (Level 20)', explicit: true })
})

test('preserves Flux level for pricing', () => {
  expect(decodeRowText('1x Thaumaturgic Flux (Level 20)')).toMatchObject({ name: 'Thaumaturgic Flux (Level 20)', explicit: true })
})

test('decodeRowText maps truncated jeweller orb OCR', () => {
  expect(decodeRowText('1x Greater Orb')?.name).toBe("Greater Jeweller's Orb")
  expect(decodeRowText('3x Prism 158')?.name).toBe("Gemcutter's Prism")
})
