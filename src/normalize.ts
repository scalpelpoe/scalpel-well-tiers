function stripMarkup(text: string): string {
  return (text || '').replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1')
}

export function normKey(text: string): string {
  return stripMarkup(text)
    .toUpperCase()
    .replace(/[+-]?\([0-9.]+-[0-9.]+\)/g, '#')
    .replace(/[+-]?[0-9][0-9.,]*/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The rolled value of a mod line. Prefer the number attached to `%` or a leading
 *  `+`, so OCR junk (e.g. a stray "[4" before "169%") doesn't steal the value. */
export function extractValue(text: string): number | null {
  // "Adds 5 to 12 ... Damage": tier by the average of the two rolls, matching the
  // averaged added-damage ladder (the Craft of Exile / trade convention). Must run
  // before the generic single-number path, which would return only the first ("min").
  const pair = text.match(/\badds\s+([+-]?\d[\d.,]*)\s+to\s+([+-]?\d[\d.,]*)/i)
  if (pair) {
    const lo = Number(pair[1].replace(/,/g, ''))
    const hi = Number(pair[2].replace(/,/g, ''))
    return (lo + hi) / 2
  }
  const tagged = text.match(/([+-]?\d[\d.,]*)\s*%/) || text.match(/\+\s*(\d[\d.,]*)/)
  if (tagged) return Number(tagged[1].replace(/,/g, ''))
  const any = text.match(/[+-]?\d[\d.,]*/)
  return any ? Number(any[0].replace(/,/g, '')) : null
}
