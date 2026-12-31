import { extremes, type Site } from '@/lib/extremes'
import type { Review } from '@/lib/types'

const MOST = 20

/** Small page outlines. Yellow pages exist only in the larger site. */
function Pages({ count, shared }: { count: number; shared: number }) {
  const shown = Math.min(count, MOST)
  return (
    <svg viewBox={`0 0 200 ${Math.ceil(shown / 5) * 50}`} aria-hidden className="pages">
      {Array.from({ length: shown }, (_, i) => (
        <g key={i} transform={`translate(${(i % 5) * 40} ${Math.floor(i / 5) * 50})`} className={i >= shared ? 'extra' : ''}>
          <rect x="2" y="2" width="32" height="42" /><path d="M8 12h20M8 20h20M8 28h12" />
        </g>
      ))}
    </svg>
  )
}

function list(s: Site) {
  const has = [s.payments ? 'online payments' : 'no payments', s.form ? 'a contact form' : 'no contact form', s.selfEdit ? 'client can edit it' : 'only you can edit it']
  return `${s.pages} ${s.pages === 1 ? 'page' : 'pages'}, ${has.join(', ')}, ${s.days} ${s.days === 1 ? 'day' : 'days'}`
}

export function TwoSites({ review }: { review: Review }) {
  const sites = extremes(review)
  if (!sites) return null
  const { small, large } = sites
  return (
    <section className="two" aria-labelledby="two-title">
      <svg className="sr" aria-hidden>
        <filter id="chalk" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency=".38" numOctaves="3" seed="9" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.6 2.05" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" />
        </filter>
      </svg>
      <h2 id="two-title">Two websites fit this message</h2>
      <div><Pages count={small.pages} shared={small.pages} /><p><b>Smallest</b>{list(small)}</p></div>
      <div><Pages count={large.pages} shared={small.pages} /><p><b>Largest</b>{list(large)}</p></div>
    </section>
  )
}
