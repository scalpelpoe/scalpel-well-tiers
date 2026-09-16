import { buildPriceIndex, priceRewards, type Candidate, type PriceIndex, type PriceLike } from './rewards'

/** Enrich only explicitly identified skills, sequentially and after the fast
 * snapshot has rendered. A closed/replaced result must never receive updates. */
export async function enrichSkillPrices(
  candidates: Candidate[],
  index: PriceIndex,
  lookup: (name: string, level: number) => Promise<(PriceLike & { sampleSize: number }) | null>,
  active: () => Promise<boolean>,
  update: (index: PriceIndex, note: string) => Promise<void>,
): Promise<void> {
  const seen = new Set<string>()
  for (const candidate of candidates) {
    if (!candidate.skill || priceRewards([candidate], index)[0]?.value != null) continue
    const { name, level } = candidate.skill
    const key = `${name.toLowerCase()}:${level}`
    if (seen.has(key)) continue
    seen.add(key)
    if (!await active()) return
    try {
      const quote = await lookup(name, level)
      if (!await active()) return
      if (quote && Number.isFinite(quote.chaosValue) && quote.chaosValue > 0) {
        index = buildPriceIndex([...Array.from(index.values()).flat(), { ...quote, name: candidate.name, estimated: true }])
        await update(index, `~ Skill estimates: lowest listings, 0% quality, uncorrupted (${quote.sampleSize} offers for ${name}).`)
      } else {
        await update(index, `No matching listings for ${candidate.name}.`)
      }
    } catch {
      if (await active()) await update(index, 'Skill price lookup unavailable. Other prices remain available.')
      // A login/rate-limit/network error should not fan out across every row.
      return
    }
  }
}
