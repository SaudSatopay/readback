import type { Span } from './types'

export interface Vague { word: string; span: Span; about: 'look' | 'time' }

const LOOK = ['modern', 'simple', 'clean', 'nice', 'attractive', 'professional', 'premium', 'stunning', 'high[- ]quality', 'user[- ]friendly']
const TIME = ['quickly', 'quick', 'fast', 'urgently', 'urgent', 'soon', 'asap']
const WORDS = new RegExp(`(?<![\\p{L}\\p{N}])(?:(${LOOK.join('|')})|(${TIME.join('|')}))(?![\\p{L}\\p{N}])`, 'giu')

/** Finds words that sound clear but can mean different things to different people. */
export function findVague(message: string): Vague[] {
  return [...message.matchAll(WORDS)].map(m => ({
    word: m[0],
    span: { start: m.index, end: m.index + m[0].length },
    about: m[1] ? 'look' : 'time',
  }))
}
