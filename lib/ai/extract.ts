import { z } from 'zod'
import { callClaude, READ_ONLY, READER_MODEL, wrap } from './client'

const Stated = z.object({
  scope: z.enum(['website', 'other', 'not_a_request']),
  items: z.array(z.object({
    category: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility']),
    text: z.string(),
    quote: z.string(),
  })),
})
export type Stated = z.infer<typeof Stated>

const SYSTEM = `You list what a client has actually stated in a project request.

scope: "website" if they want a website, web page, online shop or web app. "other" if they want different work, such as a logo or a phone app. "not_a_request" if the text does not ask for any work.

items: requirements the client states in so many words, at most 12, most important first.
- Leave out these points, because they are handled elsewhere: how many pages, the deadline, whether people pay on the site, who writes the text, who supplies photos, whether there is a logo, rounds of changes, what counts as finished, whether there is a contact form, and who edits the site later.
- Leave out words about style or speed that mean different things to different people, such as "modern", "classy", "make it pop" or "quickly".
- Do include: named pages, budget, what a form must ask for, other features, technology, and anything else they ask you to build, use, avoid or hand over. Include what they rule out, such as online ordering.
- category: deliverable (something to hand over), feature (something it must do or show), constraint (budget, technology, style rule), date, or responsibility (who does or supplies what).
- text: a short name for it, one to four words, as a noun phrase such as "Budget", "Page list" or "Booking calendar". Apart from plain headings like those, use only words from the message.
- quote: one unbroken piece of the message, copied character for character, at most 20 words.

Never add anything the client did not write, and never list something they only might want. Leave items empty when nothing is stated.

${READ_ONLY}`

/** Lists the deliverables, features, constraints, dates and responsibilities the client stated. */
export const extractStated = (message: string, signal?: AbortSignal): Promise<Stated> =>
  callClaude({ model: READER_MODEL, system: SYSTEM, user: wrap('client_message', message), schema: Stated, signal })
