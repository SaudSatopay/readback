/** Reads what a client's sentence does to something they settled before. Plain rules, so that we can test them exactly. */

export type Change = 'replace' | 'maybe'

/** Words that leave a door open: a wish, a condition, or a choice handed back. */
const HEDGE = /\b(?:maybe|might|perhaps|possibly|probably|could|ideally|hopefully|preferably|if|unless|depend(?:s|ing)?|provided|subject to|as long as|not sure|unsure|undecided|still (?:deciding|thinking|discussing)|thinking (?:of|about)|considering|would be (?:great|nice|good|ideal|fine)|also (?:fine|ok|okay|works?)|either|only (?:after|if|when|once)|whatever|up to you)\b/i
/** Someone else's wish is not the client's decision. */
const SOMEONE = /\b(?:team|boss|partner|manager|director|colleague|wife|husband|brother|sister|friend|investor)s?\b[^.!?]{0,30}\b(?:wants?|prefers?|suggests?|thinks?|asks?|asked|likes?)\b/i
/** Words that announce a change. Without one, a different answer is a contradiction, and we ask. */
const CHANGES = /\b(?:instead|replac\w*|chang\w*|correct(?:ion|ed)|actually|make (?:it|that)|updat\w*|switch\w*|rather than|no longer|any ?more|forget|drop|remov\w*|scratch|ignore|stay with|stick (?:with|to)|(?:go|going) back to|new (?:date|deadline|budget)|after all|on second thoughts?|(?:we|i)(?:['’]ve| have) decided|extend\w*|mov(?:e|ed|ing)(?: it)? to|push\w*(?: it)? (?:to|back)|postpon\w*)\b/i
/** The same, one sentence earlier. Only words that clearly point ahead, or one change would leak into the next topic. */
const ANNOUNCES = /\b(?:no longer|forget|scratch|ignore|correction|change of plan)\b/i

/** "maybe" wins over "replace": a condition is never a decision. Undefined means a plain statement. */
export function changeIn(sentence: string, before = ''): Change | undefined {
  if (HEDGE.test(sentence) || SOMEONE.test(sentence) || /\?\s*$/.test(sentence)) return 'maybe'
  if (CHANGES.test(sentence) || ANNOUNCES.test(before)) return 'replace'
  return undefined
}
