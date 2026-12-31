export type DecisionId =
  | 'deadline' | 'pages' | 'payments' | 'text_by' | 'photos_by' | 'logo'
  | 'revisions' | 'finished_when' | 'enquiry_form' | 'self_edit'

export type ReaderId = 'freelancer' | 'studio' | 'shop' | 'budget' | 'agency'

/** One reader's answer to one decision. `quote` is null when the client never said it. */
export interface Reading { reader: ReaderId; decision: DecisionId; answer: string; quote: string | null }

/** Offsets into the message the user pasted. */
export interface Span { start: number; end: number }

export type Verdict = 'settles' | 'partly' | 'unrelated' | 'failed'

/** What a later sentence does to one point of the brief. */
export type Does = 'answers' | 'same' | 'adds' | 'replaces' | 'differs' | 'wish' | 'partly' | 'unrelated'

/** `assumed` and `open` both display as "Missing" and ask the same neutral question. `assumed` means every reader made the same guess. */
export type Label = 'confirmed' | 'unclear' | 'assumed' | 'open'

export type Category = 'deliverable' | 'feature' | 'constraint' | 'date' | 'responsibility'

/** Why a point got its label. */
export interface Trace { quoted: number; total: number; verdict: Verdict; rule: string }

export interface Point {
  id: string
  kind: 'decision' | 'stated' | 'vague'
  title: string
  label: Label
  category: Category | null
  quote: string | null
  /** Where the quote sits in the pasted message. Null once it comes from the client's later reply. */
  span: Span | null
  answers: { reader: ReaderId; answer: string }[]
  /** The other place in the first message, when it gives two different answers. */
  also?: { quote: string; span: Span }
  question: string | null
  trace: Trace | null
  /** Set when the quote came from the client's later reply, with the answer we read in it. */
  from?: 'reply'
  value?: string
  /** How the brief writes it when the quote alone would read badly, as in "replace the old deadline with 30 April". Still the client's words. */
  text?: string
  /** The client asks the user something here, such as "can you do it under 15k?". Only the user can answer it, so the reply never sends it back. */
  asks?: true
  /** The page names behind a count, once the client has changed them. */
  names?: string[]
  /** What the client settled before, oldest first. Nothing is thrown away. */
  was?: Past[]
  /** The round in which the client replaced an earlier answer. */
  changed?: number
  /** A wish or a condition about a settled point. It changes nothing until the client decides. */
  maybe?: string
  /** Only on the way from the server: what the client's words do to this point, and their whole sentence. */
  does?: Does
  said?: string
  /** Where that sentence sits in the reply, so that the browser can put hidden contact details back. */
  place?: Span
  /** The old words still hold, so the brief shows them and the new ones. */
  joined?: boolean
}

/** One earlier answer. Round 1 is the first message. */
export interface Past { point: Omit<Point, 'was'>; round: number; by: 'client' | 'you' }

export interface Review {
  mode: 'ai' | 'rules' | 'saved'
  scope: 'website' | 'other' | 'not_a_request'
  readers: number
  points: Point[]
  /** AI steps that failed while the rest worked. The screen tells the user. */
  failed?: ('extract' | 'check')[]
  /** True when older messages quoted below the client's own words were left out. */
  older?: boolean
}
