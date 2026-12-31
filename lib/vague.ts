import type { Span } from './types'

export interface Vague { word: string; span: Span; about: 'look' | 'time' }

const LOOK = ['modern', 'simple', 'clean', 'nice', 'attractive', 'professional', 'premium', 'stunning', 'high[- ]quality', 'user[- ]friendly',
  'classy', 'elegant', 'sleek', 'stylish', 'beautiful', 'trendy', 'eye[- ]catching', 'minimal', 'minimalist', 'sophisticated', 'polished', 'visually appealing', 'intuitive']
const TIME = ['quickly', 'quick', 'fast', 'urgently', 'urgent', 'soon', 'asap']
/** "Fast loading" and "a quick question" say nothing about the deadline. "Nice day" says nothing about the look. */
const NOT_LOOK = '(?![\\s-]+(?:day|evening|weekend|week|to meet))'
const NOT_TIME = '(?![\\s-]+(?:load\\w*|page|site|speed|performance|response|question|call|chat|reply|note|check))'
const WORDS = new RegExp(`(?<![\\p{L}\\p{N}])(?:(${LOOK.join('|')})(?![\\p{L}\\p{N}])${NOT_LOOK}|(${TIME.join('|')})(?![\\p{L}\\p{N}])${NOT_TIME})`, 'giu')

/** Finds words that sound clear but can mean different things to different people. */
export function findVague(message: string): Vague[] {
  return [...message.matchAll(WORDS)].map(m => ({
    word: m[0],
    span: { start: m.index, end: m.index + m[0].length },
    about: m[1] ? 'look' : 'time',
  }))
}
