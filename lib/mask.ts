// Also catches payment ids such as name@okbank.
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*/g
const ENDING = '(?:com|in|org|net|co|io|me|app|dev|ai|info|biz|shop|store|site|online|edu|gov|uk|us|ly|be|tv)'
// A full link, a www address, a bare address with a path (wa.me/91...), or a plain .com-style address.
const LINK = new RegExp(`\\b(?:https?://|www\\.)[^\\s<>()"']+|\\b(?:[a-z0-9-]+\\.)+${ENDING}/[^\\s<>()"']+|\\b(?:[a-z0-9-]+\\.)+(?:com|org|net|io|co\\.in)\\b`, 'gi')
const PHONE = /(?<![\d₹$€£•]|\d[.,]|[a-z](?=\d))(?:\+|\()?\d[\d \t().-]{7,}\d(?!\w|,\d)/gi
const DATE = /^\(?(?:\d{1,2}[-./]\d{1,2}[-./](?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2})(?=\s|$)/

/** Fills the match with a tag of exactly the same length, so every later offset still fits. */
function cover(found: string, tag: string) {
  if (found.length < tag.length + 3) return '•'.repeat(found.length)
  return `[${tag}${'•'.repeat(found.length - tag.length - 2)}]`
}

function isPhone(found: string) {
  const digits = found.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15 || DATE.test(found)) return false
  // "12500-17999" is a budget. Indian mobile numbers start with 6 to 9 and rarely end in 00.
  const pair = found.trim().match(/^(\d{4,6})\s*-\s*(\d{4,6})$/)
  return !pair || (/^[6-9]/.test(pair[1]) && pair[1].length === 5 && !(/(?:00|99)$/.test(pair[1]) && /(?:00|99)$/.test(pair[2]))) || /^0/.test(pair[1])
}

/** Hides emails, payment ids, phone numbers and links. The result is always as long as the input. */
export function mask(text: string): string {
  return text
    .replace(EMAIL, m => cover(m, 'email'))
    .replace(LINK, m => {
      const end = m.match(/[.,;:!?]+$/)?.[0] ?? ''
      return cover(m.slice(0, m.length - end.length), 'link') + end
    })
    .replace(PHONE, m => (isPhone(m) ? cover(m, 'phone') : m))
}
