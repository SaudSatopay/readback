import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo, Scene } from '@/components/Shared'
import first from '@/eval/results.json'
import second from '@/eval/results-2.json'
import third from '@/eval/results-3.json'
import results from '@/eval/results-4.json'
import { interval } from '@/eval/score'

export const metadata: Metadata = { title: 'Readback: how accurate is it?', description: 'Our test results, cost, speed and known limits.' }

type Value = number | null
const NONE = 'Not measured yet'
const percent = (v: Value) => (v === null ? NONE : `${(v * 100).toFixed(1)}%`)
const r = results as Record<string, unknown> as {
  date: string | null; requests: Value; points: Value; leftOut: Value; labelledBy: string[] | null
  counts: { confirmed: number; wrong: number; gaps: number; said: number; asked: number } | null
  /** What the client asks for beyond the ten decisions, and how much of it reached the brief. */
  requestsKept?: { stated: number; kept: number }
  /** AI agents who had never seen the site and used it alone. They are not people, so they have a row of their own. */
  aiVisitorsFinished: Value; aiVisitorsTotal: Value
  falseConfirmed: Record<'readback' | 'rules', Value>; gapsMissed: Record<'readback' | 'rules', Value>; overAsked: Record<'readback' | 'rules', Value>
  centsPerRequest: Value; centsRequests: Value; secondsMedian: Value; secondsSlowest: Value; secondsRequests: Value; usersFinished: Value; usersTotal: Value
}

/** Each test has its own file and never changes afterwards. results-4.json belongs to this version. */
const share = (v: number, part: number, whole: number) => `${percent(v)} (${part} of ${whole})`

/** Says who made the labels. If an AI did, that comes first. */
function method() {
  if (r.requests === null || !r.labelledBy) return 'We are testing on 60 public website requests, each labelled twice by labellers who don’t see each other’s answers or ours.'
  const start = `Tested once on ${r.requests} public website requests that we never tuned on.`
  const scored = `We scored the ${r.points} points where they agreed and left out ${r.leftOut} where they didn’t.`
  if (r.labelledBy[0].startsWith('person')) return `${start} Two people labelled each one by hand. ${scored}`
  return `${start} The labels were made by AI, not by people. Every request was read once by ${r.labelledBy.join(' and once by ')}, working alone with the same written instructions, and without our answers. ${scored} Readback also runs on Claude, so it may share their blind spots.`
}

/** Every Confirmed label of all four tests. */
const total = { wrong: first.counts.wrong + second.counts.wrong + third.counts.wrong + results.counts.wrong, confirmed: first.counts.confirmed + second.counts.confirmed + third.counts.confirmed + results.counts.confirmed }

const range = (part: number, whole: number) => interval(part, whole).map(x => (x * 100).toFixed(1)).join('% to ') + '%'

export default function Proof() {
  const accuracy = [
    { name: 'Marked Confirmed when the client hadn’t settled it', target: '2% or less', of: r.counts && `${r.counts.wrong} of ${r.counts.confirmed}`, ...r.falseConfirmed },
    { name: 'Real gaps it missed', target: '10% or less', of: r.counts && `${r.counts.wrong} of ${r.counts.gaps}`, ...r.gapsMissed },
    { name: 'Asked about something the client did say', target: 'No target, always shown', of: r.counts && `${r.counts.asked} of ${r.counts.said}`, ...r.overAsked },
    ...(r.requestsKept ? [{ name: 'Other requests that reached the brief', target: 'No target, always shown', of: `${r.requestsKept.kept} of ${r.requestsKept.stated}`, readback: r.requestsKept.kept / r.requestsKept.stated, rules: null }] : []),
  ]
  const rest = [
    { name: 'Cost of one review', target: 'About 4 US cents', value: r.centsPerRequest === null ? NONE : `${r.centsPerRequest.toFixed(1)} US cents, the average of ${r.centsRequests} public requests` },
    { name: 'Time from paste to reply', target: '20 seconds or less', value: r.secondsMedian === null || r.secondsSlowest === null ? NONE : `${r.secondsMedian.toFixed(1)} seconds in the middle case, ${r.secondsSlowest.toFixed(1)} at most, for ${r.secondsRequests} public requests on this site` },
    { name: 'AI visitors who finished alone, on their first visit to an earlier version', target: 'None set', value: r.aiVisitorsFinished === null ? NONE : `${r.aiVisitorsFinished} of ${r.aiVisitorsTotal}` },
    { name: 'First-time users who finished alone, on an earlier version', target: '4 of 5', value: r.usersFinished === null ? 'Not tested with people yet' : `${r.usersFinished} of ${r.usersTotal}` },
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
          {method()}
        </p>
        <p className="miss">{r.falseConfirmed.readback !== null && r.falseConfirmed.readback > 0.02 ? 'We missed our first target. We ran this test once, so the number stays.' : `This test met both accuracy targets. The one before missed the first: ${third.counts.wrong} of ${third.counts.confirmed}. Over all four, ${total.wrong} of ${total.confirmed} Confirmed labels were wrong.`}</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Accuracy results">
          <table>
            <thead><tr><th scope="col">What we counted</th><th scope="col">Target</th><th scope="col">Readback</th><th scope="col">Simple word rules</th></tr></thead>
            <tbody>{accuracy.map(a => <tr key={a.name}><th scope="row">{a.name}</th><td data-label="Target">{a.target}</td><td data-label="Readback">{percent(a.readback)}{a.of && ` (${a.of})`}</td><td data-label="Simple word rules">{a.rules === null ? 'Not measured' : percent(a.rules)}</td></tr>)}</tbody>
          </table>
        </div>
        {r.counts && (
          <>
            <p><Link href="/eval" transitionTypes={['proof']}>See every label, request by request</Link></p>
            <p>
              <b>This sample is small.</b> With {r.counts.confirmed} confirmed points, the true rate of wrong ones could be anywhere from {range(r.counts.wrong, r.counts.confirmed)}. Points from one message are related, so the real range is wider still. This test can’t prove our 2% target. That would take about 180 confirmed points without a mistake.
            </p>
            <details>
              <summary>More about these numbers</summary>
              <p>
                <b>The first two rows count the same mistakes.</b> {r.counts.wrong} of {r.counts.confirmed} asks how often a Confirmed label is wrong. {r.counts.wrong} of {r.counts.gaps} asks how many real gaps were closed by mistake.
                The last row counts points left open in the brief. When Readback is unsure it asks, so it also asks about some things the client did say. A reply holds at most six questions, so fewer reach the client.
              </p>
              <p>
                <b>It is our fourth test.</b> Each one used new requests and a newer version, and ran once. Wrongly Confirmed: {share(first.falseConfirmed.readback, first.counts.wrong, first.counts.confirmed)} in the first, {share(second.falseConfirmed.readback, second.counts.wrong, second.counts.confirmed)} in the second, {share(third.falseConfirmed.readback, third.counts.wrong, third.counts.confirmed)} in the third, {share(r.falseConfirmed.readback!, r.counts.wrong, r.counts.confirmed)} in this one. The requests differ, so this doesn’t show which version is best.
              </p>
              <p>
                <b>Other requests</b> are what a client asks for beyond the ten decisions, such as a booking page or a language. We counted those that both labellers had listed.
              </p>
              <p>
                <b>One fix came after this test.</b> A booking could be taken for a contact form and then go missing from the brief. It now keeps its own line. The numbers here belong to the version before that.
              </p>
              <p>
                <b>How we chose the 25.</b> The newest public posts that no earlier test had used. A separate AI first said yes or no to one question: does this ask for work on a website? Some are upkeep or marketing jobs, where the client settles little.
              </p>
            </details>
          </>
        )}
      </section>

      <section>
        <h2>Do five AI readers help?</h2>
        <p>
          Not with accuracy. On 60 earlier requests, one reader with the second check did as well: 1 wrong of 55 Confirmed labels, against 1 of 53 with five readers. One strong model with a single prompt also had 1 of 53.
          The second check matters most. Without it, 37 of 103 were wrong. We keep five readers because they show what everybody assumes when nobody said it.
        </p>
      </section>

      <section>
        <h2>Cost, speed and people</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Cost, speed and user results">
          <table>
            <thead><tr><th scope="col">What we measured</th><th scope="col">Target</th><th scope="col">Result</th></tr></thead>
            <tbody>{rest.map(a => <tr key={a.name}><th scope="row">{a.name}</th><td data-label="Target">{a.target}</td><td data-label="Result">{a.value}</td></tr>)}</tbody>
          </table>
        </div>
        {r.usersFinished !== null && (
          <p>
            <b>The first-time users are real people.</b> They are freelancers and designers outside our team. Nobody explained the site to them, and each had a reply ready without help.
            We planned five people and reached four. This is our own team’s report, not an outside study.
          </p>
        )}
      </section>

      <section>
        <h2>What it can’t do</h2>
        <ul className="limits">
          <li>It only knows which questions to ask about websites.</li>
          <li>It checks ten decisions, plus the details a client states. It asks about a missing budget, domain or hosting only when you tap that question, so read the message yourself too.</li>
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
