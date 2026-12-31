const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// A full link, a www address, or a bare address with a path (instagram.com/name, wa.me/91...).
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>()"']+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>()"']+/gi
const PHONE = /(?<![\w₹$€£.,•])(?:\+|\()?\d[\d \t().-]{7,}\d(?![\w,])/g
const DATE = /(?<!\d)\d{1,2}[-./]\d{1,2}[-./]\d{2,4}(?!\d)/

/** Fills the match with a tag of exactly the same length, so every later offset still fits. */
function cover(found: string, tag: string) {
  if (found.length < tag.length + 3) return '•'.repeat(found.length)
  return `[${tag}${'•'.repeat(found.length - tag.length - 2)}]`
}

function isPhone(found: string) {
  const digits = found.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15 || DATE.test(found)) return false
  // "10000-20000" is a budget, not a number to call.
  return !/^\d*00\s*-\s*\d*00$/.test(found.trim())
}

/** Hides emails, phone numbers and links. The result is always as long as the input. */
export function mask(text: string): string {
  return text
    .replace(EMAIL, m => cover(m, 'email'))
    .replace(LINK, m => {
      const end = m.match(/[.,;:!?]+$/)?.[0] ?? ''
      return cover(m.slice(0, m.length - end.length), 'link') + end
    })
    .replace(PHONE, m => (isPhone(m) ? cover(m, 'phone') : m))
}
