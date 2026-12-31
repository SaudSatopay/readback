import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo, Scene } from '@/components/Shared'
import { cells, tally, type Line, type Outcome } from '@/eval/cells'
import kinds from '@/eval/kinds-4.json'
import olderKinds from '@/eval/kinds-3.json'
import first from '@/eval/predictions-final.json'
import second from '@/eval/predictions-second.json'
import fourth from '@/eval/predictions-fourth.json'
import third from '@/eval/predictions-third.json'
import result from '@/eval/results-4.json'
import type { Run } from '@/eval/score'
import { decision } from '@/lib/decisions'

export const metadata: Metadata = { title: 'Readback: every label we tested', description: 'Our accuracy test, request by request, with every mistake marked.' }

/** Everything here comes from files in the repository, so the page is built once. */
const labels = (file: string) => readFileSync(join(process.cwd(), 'eval', `${file}.csv`), 'utf8')
const CODE = 'https://github.com/SaudSatopay/readback/blob/main/eval/'

const MARK: Record<Outcome, { sign: string; says: string }> = {
  right: { sign: '✓', says: 'The client said it, and we confirmed it' },
  open: { sign: '·', says: 'The client hadn’t settled it, and we left it open' },
  asked: { sign: '?', says: 'The client said it, but we asked anyway' },
  wrong: { sign: '✕', says: 'We confirmed it, but the client hadn’t settled it' },
  split: { sign: '–', says: 'Our two labellers disagreed, so it isn’t scored' },
}
const ORDER: Outcome[] = ['right', 'open', 'asked', 'wrong', 'split']

function Grid({ lines, kind, name }: { lines: Line[]; kind?: Record<string, string>; name: string }) {
  const columns = lines[0].cells.map(c => c.decision)
  return (
    <div className="grid-wrap" tabIndex={0} role="region" aria-label={name}>
      <table className="grid">
        <thead><tr><th scope="col">Request</th>{columns.map(d => <th key={d} scope="col"><span>{decision(d)!.title}</span></th>)}{kind && <th scope="col" className="kept"><span>Other requests kept</span></th>}</tr></thead>
        <tbody>
          {lines.map(l => (
            <tr key={l.no}>
              <th scope="row">{kind?.[l.no] ?? `Request ${l.no}`}</th>
              {l.cells.map(c => <td key={c.decision} className={c.outcome}><span aria-hidden>{MARK[c.outcome].sign}</span><span className="sr">{MARK[c.outcome].says}</span></td>)}
              {kind && <td className="kept">{l.requests!.kept} of {l.requests!.stated}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Eval() {
  const lines = cells(labels('labels-4'), fourth as unknown as Run[], 'fourth'), n = tally(lines)
  const find = (o: Outcome) => lines.flatMap(l => l.cells.filter(c => c.outcome === o).map(c => ({ kind: (kinds as Record<string, string>)[l.no], point: decision(c.decision)!.title })))
  const asked = Object.entries(Object.groupBy(find('asked'), x => x.point)).sort((a, b) => b[1]!.length - a[1]!.length)
  const earlier: { name: string; lines: Line[]; kind?: Record<string, string> }[] = [
    { name: 'Third test', lines: cells(labels('labels-3'), third as unknown as Run[], 'third'), kind: olderKinds },
    { name: 'First test', lines: cells(labels('labels'), first as unknown as Run[], 'final') },
    { name: 'Second test', lines: cells(labels('labels-2'), second as unknown as Run[], 'second') },
  ]
  return (
    <Scene>
    <main className="proof">
      <header>
        <Logo home />
        <div>
          <h1 className="paint">Every label.</h1>
          <p className="lead">{lines.length} public requests we had never seen, one row each. We ran them once, and every mistake is marked.</p>
        </div>
      </header>
      <div className="report">
        <section>
          <h2>Our last test, request by request</h2>
          <ul className="legend">{ORDER.map(o => <li key={o}><b className={o} aria-hidden>{MARK[o].sign}</b>{MARK[o].says}: {n[o]}</li>)}</ul>
          <Grid lines={lines} kind={kinds} name="Every label of the fourth test" />
          <p>
            <b>AI made the labels, not people.</b> {result.labelledBy.join(' and ')} each read every request alone, without our answers. We publish what kind of job each request was, but not its text, because it belongs to the person who wrote it.
          </p>
        </section>

        <section>
          <h2>Where it went wrong</h2>
          <ul className="limits">
            {find('wrong').length ? find('wrong').map(x => <li key={x.kind}><b>Wrongly confirmed:</b> {x.point.toLowerCase()}, in “{x.kind}”.</li>) : <li><b>Wrongly confirmed:</b> nothing in this test. The test before had one, and it is still shown below.</li>}
            <li><b>Asked although the client had said it:</b> {asked.map(([point, all]) => `${point.toLowerCase()} (${all!.length})`).join(', ')}.</li>
            <li><b>Lost {result.requestsKept.stated - result.requestsKept.kept} of {result.requestsKept.stated} other requests.</b> For example, analytics in a redesign and backups in a move to WordPress. The client’s message always stays beside the brief.</li>
          </ul>
        </section>

        <section>
          <h2>The three tests before</h2>
          <p>They used other requests and older versions, so the four don’t show which version is best.</p>
          {earlier.map(t => {
            const m = tally(t.lines)
            return (
              <details key={t.name}>
                <summary>{t.name}: {t.lines.length} requests, {m.wrong} of {m.right + m.wrong} wrongly confirmed, asked about {m.asked} of {m.right + m.asked} things the client had said</summary>
                <Grid lines={t.lines} kind={t.kind} name={`Every label of the ${t.name.toLowerCase()}`} />
              </details>
            )
          })}
        </section>

        <section>
          <h2>Check it yourself</h2>
          <p>
            The page is counted from two files: <a href={`${CODE}predictions-fourth.json`}>our answers</a> and <a href={`${CODE}labels-4.csv`}>the labels</a>, made with <a href={`${CODE}label-instructions-4.md`}>these instructions</a>.
            In the code, <code>npm test</code> counts them again and fails if a total is off. It needs no key.
          </p>
          <p><Link href="/proof" transitionTypes={['proof']}>Targets, cost, speed and limits</Link></p>
        </section>
      </div>
    </main>
    </Scene>
  )
}
