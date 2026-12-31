import type { Metadata } from 'next'
import { Logo, Scene } from '@/components/Shared'
import results from '@/eval/results.json'

export const metadata: Metadata = { title: 'Readback: how accurate is it?', description: 'Our test results, cost, speed and known limits.' }

type Value = number | null
const NONE = 'Not measured yet'
const percent = (v: Value) => (v === null ? NONE : `${(v * 100).toFixed(1)}%`)
const r = results as Record<string, unknown> as {
  date: string | null; requests: Value; points: Value; leftOut: Value
  falseConfirmed: Record<'readback' | 'rules', Value>; gapsMissed: Record<'readback' | 'rules', Value>; overAsked: Record<'readback' | 'rules', Value>
  centsPerRequest: Value; centsRequests: Value; secondsMedian: Value; secondsSlowest: Value; secondsRequests: Value; usersFinished: Value; usersTotal: Value
}

export default function Proof() {
  const accuracy = [
    { name: 'Marked Confirmed when the client hadn’t settled it', target: '2% or less', ...r.falseConfirmed },
    { name: 'Real gaps it missed', target: '10% or less', ...r.gapsMissed },
    { name: 'Asked about something the client did say', target: 'No target, always shown', ...r.overAsked },
  ]
  const rest = [
    { name: 'Cost of one review', target: 'About 4 US cents', value: r.centsPerRequest === null ? NONE : `${r.centsPerRequest.toFixed(1)} US cents, the average of ${r.centsRequests} public requests` },
    { name: 'Time from paste to reply', target: '20 seconds or less', value: r.secondsMedian === null || r.secondsSlowest === null ? NONE : `${r.secondsMedian.toFixed(1)} seconds in the middle case, ${r.secondsSlowest.toFixed(1)} at most, for ${r.secondsRequests} public requests on this site` },
    { name: 'First-time users who finished alone', target: '4 of 5', value: r.usersFinished === null ? NONE : `${r.usersFinished} of ${r.usersTotal}` },
  ]
  return (
    <Scene>
    <main className="proof">
      <header>
        <Logo home />
        <div>
          <h1 className="paint">How accurate is it?</h1>
          <p className="lead">We set these targets before we wrote any code. We publish what we measured, good or bad.</p>
        </div>
      </header>
      <div className="report">

      <section>
        <h2>Labels</h2>
        <p>
          {r.requests === null
            ? 'We are testing on 60 public website requests. Two people label each one by hand, without seeing each other’s answers or ours.'
            : `Tested once on ${r.requests} public website requests that we never tuned on. Two people labelled each one by hand. We scored the ${r.points} points where they agreed and left out ${r.leftOut} where they didn’t.`}
        </p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Accuracy results">
          <table>
            <thead><tr><th scope="col">What we counted</th><th scope="col">Target</th><th scope="col">Readback</th><th scope="col">Simple word rules</th></tr></thead>
            <tbody>{accuracy.map(a => <tr key={a.name}><th scope="row">{a.name}</th><td data-label="Target">{a.target}</td><td data-label="Readback">{percent(a.readback)}</td><td data-label="Simple word rules">{percent(a.rules)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Cost, speed and people</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Cost, speed and user results">
          <table>
            <thead><tr><th scope="col">What we measured</th><th scope="col">Target</th><th scope="col">Result</th></tr></thead>
            <tbody>{rest.map(a => <tr key={a.name}><th scope="row">{a.name}</th><td data-label="Target">{a.target}</td><td data-label="Result">{a.value}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>What it can’t do</h2>
        <ul className="limits">
          <li>It only knows which questions to ask about websites.</li>
          <li>It checks nine decisions. A job can hang on something else, so read the message yourself too.</li>
          <li>It is built for messages in English. Other languages may work worse.</li>
          <li>It hides emails, phone numbers and links, but not names or street addresses. Remove those if they matter.</li>
          <li>Backup mode uses simple rules and can confirm only an exact page count or a date.</li>
        </ul>
      </section>
      </div>
    </main>
    </Scene>
  )
}
