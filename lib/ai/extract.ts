import { z } from 'zod'
import { callClaude, READ_ONLY, READER_MODEL, wrap } from './client'

const Stated = z.object({
  scope: z.enum(['website', 'other', 'not_a_request']),
  items: z.array(z.object({
    category: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility']),
    text: z.string(),
    quote: z.string(),
  })),
  wishes: z.array(z.object({ text: z.string(), quote: z.string() })),
  asked: z.array(z.object({ text: z.string(), quote: z.string() })),
})
export type Stated = Pick<z.infer<typeof Stated>, 'scope' | 'items'> & Partial<z.infer<typeof Stated>>

const SYSTEM = `You list what a client has actually stated in a project request.

scope: "website" if they want a website, web page, online shop or web app. "other" if they want different work, such as a logo or a phone app. "not_a_request" if the text does not ask for any work.

items: requirements the client states in so many words, at most 12, most important first.
- Leave out these points, because they are handled elsewhere: how many pages, the deadline, whether people pay on the site, who writes the text, who supplies photos, whether there is a logo, rounds of changes, what counts as finished, whether there is a contact form, and who edits the site later.
- Leave out words about style or speed that mean different things to different people, such as "modern", "classy", "make it pop" or "quickly".
- Do include: named pages, budget, what a form must ask for, other features, technology, and anything else they ask you to build, use, avoid or hand over. What they rule out is an item too: for "we don't need a blog", text is "No blog" and quote is "we don't need a blog".
- category: deliverable (something to hand over), feature (something it must do or show), constraint (budget, technology, style rule), date, or responsibility (who does or supplies what).
- text: a short name for it, one to four words, as a noun phrase such as "Budget", "Page list" or "Booking calendar". Apart from plain headings like those, use only words from the message.
- quote: one unbroken piece of the message, copied character for character, at most 20 words. Take the shortest piece that holds this one item: in "a clean site with a booking page and a chat button", quote "a booking page" for one and "a chat button" for the other.
- List a platform or a feature on its own, also when its sentence is about something else, such as the deadline.

wishes: things they might want, or ask if you could also do, such as "could you maybe do social posts too?" or "a blog later, if possible". These are not items.

asked: questions they ask you and that need your answer, about price, time or how you work, such as "can you do it under 20k?", "how much will it cost?" or "when can you start?". These are not items, and not wishes.

For both, text is a short name and quote follows the same rules. Never add anything the client did not write. Leave a list empty when there is nothing for it.

${READ_ONLY}`

/** Lists the deliverables, features, constraints, dates and responsibilities the client stated. */
export const extractStated = (message: string, signal?: AbortSignal): Promise<Stated> =>
  callClaude({ model: READER_MODEL, system: SYSTEM, user: wrap('client_message', message), schema: Stated, signal })
