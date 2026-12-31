# The audit, and what we changed

On 31 December 2026, Parva had our live site audited with the help of an AI, looking for anything that breaks our own promise. This page says what was found, what we changed, and what we left alone. The version before the changes is [`2ae66b0`](https://github.com/SaudSatopay/readback/tree/2ae66b0a2d3f21dcd93b188fa35c3b1b1047511f).

Every failure in the audit was real. We could repeat all of them.

## Three failures that mattered most

**1. A guess reached the client.** Paste "Build a modern website quickly." and the old reply said:

> The site would have 5 pages. Is that right?

Nobody had said five pages. That is the very mistake Readback exists to catch. Now it asks:

> Which pages do you need, and how many in total?

What the AI readers assumed is still shown, but only to you.

**2. A quote settled something it didn't talk about.** "No online orders" was taken to mean "no payments", and "we will supply all photos" settled the logo too. Now code checks that a quote is about the point, whatever the AI says. Logo became a decision of its own, so there are ten.

**3. A clear change was treated as a contradiction.** The client wrote "The launch date has changed to 30 April", and the old version asked which date was right. Now:

| The client writes | What happens |
|---|---|
| "Make it 4 pages, adding About" | The brief changes. The old answer stays on record, and one click brings it back |
| "6 pages if the budget allows" | Nothing changes. You see it as a note |
| "6 pages", after "4 pages", with no sign of a change | The client is asked which one is right |
| "Replace Menu with About. Still 3 pages." | The list changes, although the number is the same |

After any change the site reminds you to check your price. It never touches a price itself.

## Problems the audit didn't have

We checked the audit before following it, and found more:

- New details in a client's answer, such as "we also need a blog", vanished without a word. They are now added.
- "Four pages: Home, Services, About" could be confirmed. Now it is Unclear, because four and three don't match.
- What you had typed yourself could be wiped by the client's next answer. Now it stays.
- When several people used the site in the same second, some landed in backup mode. The AI service refuses bursts, so the site now waits a moment and tries again. We tested 18 reviews at once and all of them finished.
- `npm run typecheck` failed on a fresh copy of the code.

## What we didn't follow

- **More payment and design decisions.** The audit suggested separate states for checkout, links, deposits, fonts and more. That would mean more questions for every client. We added one decision, the logo.
- **Changing the old score.** At least one of the 14 mismatches in our first accuracy test looks like a wrong label, not a wrong answer. We left the published result as it was.
- **Proving the 2% target.** With about 40 confirmed points no test can do that. It would take about 184 of them without a single mistake.

<!-- RESULTS -->

## How to check this yourself

| What | Where |
|---|---|
| The three failures as tests | [`audit-reply`](../tests/audit-reply.test.ts), [`audit-evidence`](../tests/audit-evidence.test.ts), [`corrections`](../tests/corrections.test.ts) |
| 29 hard messages for the real AI | [`eval/cases.ts`](../eval/cases.ts), run with `npm run cases` |
| Both accuracy tests, every label and every answer | [`eval/`](../eval) |
| Instructions for testing with people | [`docs/evaluation/`](evaluation) |

No old test was removed or switched off. Where the behaviour changed on purpose, the old expectation changed with it, for example from "nine decisions" to "ten".

## Still open

- People haven't labelled the test or tried the site for the first time. Both are prepared, and neither has happened.
- A list of pages written as bullets can't be quoted in one piece, so the site asks about pages once more than it should.
- Changes are recognised in English only.
- We don't ask about a missing budget, domain or hosting.
