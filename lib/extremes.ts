import { commonAnswer } from './answers'
import type { DecisionId, Review } from './types'

export interface Site { pages: number; payments: boolean; form: boolean; selfEdit: boolean; days: number }

/** The smallest and largest website that fit what the client wrote. No AI call: it uses the readers' answers. */
export function extremes(review: Review): { small: Site; large: Site } | null {
  const answers = (id: DecisionId): string[] => {
    const p = review.points.find(x => x.id === id)
    if (!p) return []
    const common = commonAnswer(p)
    if (p.label === 'confirmed') return common ? [common] : []
    // The client's own range counts too: five readers may all pick 5 from "5–10 pages".
    const range = id === 'pages' && p.quote ? p.quote.match(/\d+/g) ?? [] : []
    return [...p.answers.map(a => a.answer), ...range]
  }
  const numbers = (id: DecisionId) => answers(id).map(Number).filter(n => n > 0)
  const pages = numbers('pages'), days = numbers('deadline')
  if (!pages.length || !days.length) return null

  const site = (pick: (...n: number[]) => number, every: boolean): Site => {
    const yes = (id: DecisionId) => { const a = answers(id); return a.length > 0 && (every ? a.every(x => x === 'yes') : a.includes('yes')) }
    return { pages: pick(...pages), days: pick(...days), payments: yes('payments'), form: yes('enquiry_form'), selfEdit: yes('self_edit') }
  }
  const small = site(Math.min, true), large = site(Math.max, false)
  return JSON.stringify(small) === JSON.stringify(large) ? null : { small, large }
}
