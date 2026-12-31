import { STYLES } from '@/lib/export'
import { newSession, view } from '@/lib/session'
import { describe, expect, test } from 'vitest'
import { buildBrief } from '@/lib/brief'
import { findQuote } from '@/lib/match'
import { SAMPLES } from '@/lib/samples'

describe.each(SAMPLES)('saved example: $id', ({ message, review }) => {
  test('is a real, complete AI result', () => {
    expect(review).toMatchObject({ mode: 'saved', readers: 5, scope: 'website' })
    expect(review!.failed).toBeUndefined()
    expect(review!.points.filter(p => p.kind === 'decision')).toHaveLength(10)
  })
  test('every quote is in the message, exactly where it says', () => {
    for (const p of review!.points.filter(p => p.quote)) {
      expect(findQuote(message, p.quote!)).not.toBeNull()
      expect(message.slice(p.span!.start, p.span!.end)).toBe(p.quote)
    }
  })
  test('builds a brief with at most six questions', () => expect(buildBrief(review!).questions.length).toBeLessThanOrEqual(6))
})
test('the official example confirms nothing', () => {
  const vague = SAMPLES.find(s => s.id === 'vague')!
  expect(vague.message).toBe('Build a modern website quickly')
  expect(vague.review!.points.filter(p => p.label === 'confirmed')).toEqual([])
})

test('no saved example carries a guess or a promise into the reply', () => {
  for (const s of SAMPLES) if (s.review) for (const style of STYLES) {
    const v = view({ ...newSession(s.message, s.review), style })
    expect(v.reply).not.toMatch(/is that right|exact quote|you.ll get|covers everything/i)
  }
})
