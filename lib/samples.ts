import detailed from '@/data/samples/detailed.json'
import typical from '@/data/samples/typical.json'
import vague from '@/data/samples/vague.json'
import type { Review } from './types'

/** Messages we wrote ourselves. `review` holds a real AI result once saved; until then the message is read live. */
export interface Sample { id: string; title: string; message: string; review: Review | null }

export const SAMPLES = [vague, typical, detailed] as unknown as Sample[]
