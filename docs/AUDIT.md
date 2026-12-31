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

Our first fix for this was a list of change words. An independent review broke it with ordinary sentences: "Swap Menu for About" wasn't seen as a change, and "we expect 4 rounds of changes" was. So we threw the list away. Now the stronger model says what a sentence does to a point: it repeats, adds, replaces, contradicts, or only wishes. Code holds the brakes:

- Every word and number in the new line must come from the client. A date the AI worked out itself is refused.
- "Maybe" and a question never change anything, whatever the AI says.
- An agreed price never disappears because something else changed.

## Problems the audit didn't have

We checked the audit before following it, and found more:

- New details in a client's answer, such as "we also need a blog", vanished without a word. They are now added, and sentences that change nothing are listed.
- "Four pages: Home, Services, About" could be confirmed. Now it is Unclear, because four and three don't match.
- What you had typed yourself could be wiped by the client's next answer. Now it stays.
- When several people used the site in the same second, some landed in backup mode. The AI service refuses bursts, so the site now waits a moment and tries again. We tested 18 reviews at once and all of them finished.
- "Try again" after a client's answer threw that answer away. It is no longer offered then.
- `npm run typecheck` failed on a fresh copy of the code.

## What we didn't follow

- **More payment and design decisions.** The audit suggested separate states for checkout, links, deposits, fonts and more. That would mean more questions for every client. We added one decision, the logo.
- **Changing the old score.** At least one of the 14 mismatches in our first accuracy test looks like a wrong label, not a wrong answer. We left the published result as it was.
- **Proving the 2% target.** With 23 to 44 confirmed points no test can do that. It would take about 180 of them without a single mistake.

## Accuracy after the changes

For each test we collected new public requests, had two AI models label them alone, froze the code, and ran it once.

| | First test, before the audit | Second, after the audit | Third, after the judges | Fourth, after the rivals |
|---|---|---|---|---|
| Wrongly Confirmed | 2.3% (1 of 44) | 0% (0 of 30) | 4% (1 of 25) | 0% (0 of 23) |
| Real gaps missed | 0.3% (1 of 286) | 0% (0 of 328) | 0.5% (1 of 204) | 0% (0 of 211) |
| Said, but still asked | 23% (13 of 56) | 27% (11 of 41) | 27% (9 of 33) | 26% (8 of 31) |
| Other requests that reached the brief | Not measured | Not measured | 81% (130 of 160) | 84% (130 of 154) |

The requests differ, so this doesn't show which version is best. The third test misses our 2% target, the fourth meets it, and all four are too small to prove or rule it out: together, 2 of 122 Confirmed labels were wrong. In the third test, one text described finished work, not a request. Readback said so, and its 11 "requests" count as missed.

Client answers aren't part of that test, so we checked them apart. All 48 answers in [`eval/replies.ts`](../eval/replies.ts) came out right with the real AI, but we had tuned on them. An AI reviewer who hadn't written the code then wrote 30 more, and 29 came out right on the first run. The miss was "a new logo" where the check looked for the words "new one".

## Then four AI judges

After the audit, three AI judges and GPT scored the live site with the event's own scoring. We didn't tell them whose entry it was or what we thought of it. One of the three said that notes on our computer gave it a hint, and that it ignored them. All four landed between 7.6 and 8.1 out of 10. They found faults that our tests could not see:

| They wrote | What went wrong | Now |
|---|---|---|
| "online appointment booking and a WhatsApp button" | The button was lost | Both have a line |
| "a WordPress website live by 15 March" | WordPress was hidden in the deadline | It has its own line |
| "Photos - we have around 200 on the phone" | It still asked who supplies the photos | Recognised |
| "It is finished when a customer can book and pay" | Dropped, because it fits none of three usual answers | Taken |
| "can you do it under 15k?" | Not shown | Waits for the freelancer's answer, and is never sent back |
| "could you maybe also do Instagram posts?" | Not shown | The reply asks if it should be included |
| "I only want a logo and posts, no website" | It asked about pages and payments | Only the questions that fit |

The checklist had two or three items. Now it names every page and the work that falls to the freelancer.

An independent AI reviewer then broke our first fixes with ordinary sentences: a price of ₹45,000 was cut to ₹45, and "we don't want ads" lost its "don't". So the rule became: when unsure, keep the whole sentence. A repeated line is a small mistake, a lost request is a big one.

## Do five AI readers help?

The audit asked us to prove it. We ran the 60 requests from our first test through other set-ups on the same day:

| Set-up | Wrongly Confirmed | Said, but still asked | Cost of one review |
|---|---|---|---|
| Simple word rules | 0 of 1 | 76 of 77 | Nothing |
| One reader, no check | 37 of 103 | 11 of 77 | 0.05 US cents |
| One reader and the check | 1 of 55 | 23 of 77 | 0.48 US cents |
| Three readers and the check | 1 of 55 | 23 of 77 | 0.63 US cents |
| **Five readers and the check (Readback)** | 1 of 53 | 25 of 77 | 0.75 US cents |
| One strong model, one prompt | 1 of 53 | 25 of 77 | 0.89 US cents |

**Five readers don't make the labels more accurate.** The check does: without it, a third of the Confirmed labels were wrong. We keep five readers because they show you something one can't: what everybody assumes when nobody said it.

**A single good prompt labels just as well.** What it doesn't give you is a quote that code has found in the message, the readers' guesses kept apart from the facts, and a brief that keeps its history when the client changes their mind.

We had seen these requests during development, so compare the rows with each other and not with our accuracy result. The data is in [`eval/experiments/`](../eval/experiments).

## How to check this yourself

| What | Where |
|---|---|
| The three failures as tests | [`audit-reply`](../tests/audit-reply.test.ts), [`audit-evidence`](../tests/audit-evidence.test.ts), [`corrections`](../tests/corrections.test.ts) |
| 29 hard messages for the real AI | [`eval/cases.ts`](../eval/cases.ts), run with `npm run cases` |
| 48 client answers for the real AI | [`eval/replies.ts`](../eval/replies.ts), run with `npm run replies` |
| All four accuracy tests, every label and every answer | [`eval/`](../eval) |
| Instructions for testing with people | [`docs/evaluation/`](evaluation) |

No old test was removed or switched off. Where the behaviour changed on purpose, the old expectation changed with it, for example from "nine decisions" to "ten".

## Still open

- People haven't labelled the accuracy test. Four freelancers and designers have tried the site for the first time, and all four finished alone. That is our own report, and we publish no times or notes.
- A list of pages written as bullets can't be quoted in one piece, so the site asks about pages once more than it should.
- About one in five other requests still doesn't reach the brief as a line of its own. The client's message stays beside it.
- We ask about a missing budget, domain or hosting only when the user taps that question.
- The clash check knows budgets, page counts, dates, online payments, and one thing both wanted and ruled out. It was quiet on all 150 public requests we have, so it is tested on made-up messages only.

## After the audit

On the evening of 31 December we read four rival projects, let two AI reviewers compare three sites, and asked another AI what to improve. That showed more faults in ours, all fixed the same day:

| Fault | Now |
|---|---|
| "Our budget is 15k", then "20k max": both were Confirmed | Neither is. One question quotes both |
| A sentence about money and a date was quoted back to ask what "finished" means | The question is asked openly |
| "Skip the Hindi version" became a task on the checklist | It stays in the brief as a limit |
| "New message" threw the brief away | One click brings it back |
| "People need to be able to book a class" was taken for a contact form, and the booking was gone. Found by an anonymous ranking, after the fourth test | The booking keeps its own line, and the contact form is asked about openly. The same goes for new wishes in a client's answer |
| Text typed in the first moment after a refresh could lose to an older draft, on a slow computer | The newer text wins |
| Typed key by key, "Two rounds" in the brief became "Tworounds". Our tests had always pasted the text | The field keeps every space, and a test now types like a person |
| "No online payments", then "customers must pay online": nobody asked | One question quotes both |
| The AI names at most twelve requests, so a long "Features:" list was cut short | Code reads the list too, up to twenty lines. Each item must pass the same check |
