<a href="https://readback-rouge.vercel.app"><img src="docs/banner.webp" width="100%" alt="Nobody said it. Paste your client's message. Readback finds what they forgot to tell you, and writes the reply that asks."></a>

<p align="center">
  <a href="https://readback-rouge.vercel.app"><img src="docs/try.webp" height="58" alt="Try it live"></a>
</p>
<p align="center">
  Free, no sign-up. Pick an example if you have no message at hand.<br>
  <sub>Built by <b>ALL STARS</b> for BuildWithBold India 2026, on the brief "BriefReady: Project Brief Review".</sub>
</p>
<p align="center">
  <a href="https://github.com/SaudSatopay/readback/actions/workflows/tests.yml"><img src="https://github.com/SaudSatopay/readback/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
</p>

<p align="center">
  <a href="https://readback-rouge.vercel.app/demo.mp4"><img src="docs/demo.webp" width="78%" alt="Watch the demo: 84 seconds, with captions. A bakery's message, the open points, the reply, and what happens when the client changes their mind."></a><br>
  <sub><b>Watch the demo</b>, 84 seconds, with captions and no sound. Both AI results in it are real, recorded on 31 December and replayed for the film.</sub>
</p>

<h2><img src="docs/1-problem.webp" width="100%" alt="1. The problem"></h2>

A client writes: **"Build a modern website quickly."** How many pages? By when? Who writes the text?

We gave that one sentence to five AI readers and asked each for eight decisions. They planned anything from **1 to 5 pages**. None of their 40 answers was backed by the client's words. When people guess like that, they quote the wrong price and build the wrong thing.

The dangerous guess is the one everybody shares. If all five readers agree, it feels like a fact. **Nobody said it.**

<h2><img src="docs/2-what-you-get.webp" width="100%" alt="2. What you get"></h2>

<img src="docs/three-steps.webp" width="100%" alt="Three phones on a wet road at night. The first shows the paste box, the second one open question, the third the finished reply.">

<table>
<tr>
<td width="33%" valign="top"><b>1. Paste</b><br>One message from a client, as they sent it.</td>
<td width="33%" valign="top"><b>2. Check</b><br>Every point they left open, one at a time, with the question to ask.</td>
<td width="33%" valign="top"><b>3. Reply</b><br>A short reply with at most six questions. Copy it and send it yourself.</td>
</tr>
</table>

There is one rule: **only the client's own words can settle a point.** Agreement never does.

| | Label | What it means | What Readback does |
|:-:|---|---|---|
| <img src="docs/confirmed.webp" width="34" alt=""> | **Confirmed** | The client's words settle it | Puts it in the brief, with the quote |
| <img src="docs/unclear.webp" width="34" alt=""> | **Unclear** | Their words leave room: "5–10 pages", "ASAP", "modern" | Asks which one they mean |
| <img src="docs/missing.webp" width="34" alt=""> | **Missing** | They never mentioned it | Asks an open question, and shows you what the readers assumed |

<img src="docs/laptop.webp" width="100%" alt="A laptop shows the brief beside the client's message: eight things still open. A phone shows the reply.">

**A message can contradict itself.** "Our budget is 15k", and later "20k max". Both are real quotes, so Readback confirms neither and asks one question that quotes both. The same goes for two page counts, two dates, online payments that are ruled out and then required, or a blog that is wanted and then not.

When the client answers, paste that too:

- **A clear change is taken.** "Make it 4 pages, adding About" updates the brief. The old answer stays on record, and one click brings it back.
- **A maybe changes nothing.** "6 pages if the budget allows" is shown to you, and the agreed answer stays.
- **A contradiction is asked about.** A different answer without any sign of a change goes back to the client.
- **A question to you waits for you.** "Can you do it under 15k?" is never sent back. Type your answer, and the reply carries it.
- **Anything new is added.** "We also need a blog" becomes a new line, and words that change nothing are listed.

<details>
<summary><b>Everything else inside</b></summary>
<br>

- An editable brief. Anything unsettled reads "To be confirmed".
- One click adds a question about the budget, or the domain and hosting. If the client asked for bookings or payments, you can also ask how those should work.
- "New message" by mistake? One click brings the last brief back.
- A checklist with every named page, every feature, and the work that falls to you, such as writing the text or making the logo.
- Guess first: say what you would build while the AI reads, then see which answers the client really gave.
- Two websites: the smallest and the largest one that fit the same message.
- "How we decided" for every label.
- The reply never contains a guess, a price or a promise. What the AI readers assumed is shown only to you.
- Three tones for the reply, and copy, download and print for the brief.
- Backup mode: if the AI doesn't answer, simple rules read the message, and the site says so.

</details>

<h2><img src="docs/3-how-it-works.webp" width="100%" alt="3. How it works"></h2>

<img src="docs/pipeline.webp" width="100%" alt="AI finds, code decides. 1 Hide: emails, phone numbers and links never leave the browser. 2 Read: five AI readers plan the job, each on its own. 3 Match: code finds every quote in the message, word for word. 4 Check: a stronger model asks if the quote really settles it. 5 Label: fixed rules decide. If the check fails, nothing gets confirmed.">

- **The AI collects evidence and code decides.** The label rules are plain functions, so we can test them exactly.
- **A failed check never confirms.** If it fails, is refused or times out, the point is Unclear at best. If the readers fail, backup mode takes over: simple rules that can confirm only one exact page count or one exact date, and the site says so.
- **A quote settles only what it talks about.** "No online orders" says nothing about payments, and "we'll send photos" says nothing about a logo. Code checks this, whatever the AI says.
- **A quote is judged with its sentence.** "We do not want a blog" must not confirm "a blog".
- **A client's answer goes through the same steps.** The stronger model says what each sentence does to a point: repeat, add, replace, contradict or only wish. Code can only hold it back: every word of a new line must be the client's, "maybe" changes nothing, and an agreed price never disappears.

<details>
<summary><b>Where each step lives in the code</b></summary>
<br>

| Step | Code |
|---|---|
| Hide contact details, drop older quoted emails | [`lib/mask.ts`](lib/mask.ts), [`lib/quoted.ts`](lib/quoted.ts) |
| Read: 5 Claude Haiku readers and 1 extractor, at the same time | [`lib/ai/readers.ts`](lib/ai/readers.ts), [`lib/ai/extract.ts`](lib/ai/extract.ts) |
| Match quotes, and read the sentence around them | [`lib/match.ts`](lib/match.ts), [`lib/context.ts`](lib/context.ts) |
| Check: 1 Claude Opus call | [`lib/ai/check.ts`](lib/ai/check.ts) |
| Label rules | [`lib/label.ts`](lib/label.ts) |
| Read a client's answer, and hold it back | [`lib/reply.ts`](lib/reply.ts), [`lib/change.ts`](lib/change.ts), [`lib/merge.ts`](lib/merge.ts) |
| Join the steps, 45-second limit | [`lib/review.ts`](lib/review.ts) |
| Two answers in one message | [`lib/clash.ts`](lib/clash.ts) |
| Lists such as "Features:", which the AI may cut short | [`lib/listed.ts`](lib/listed.ts) |
| Questions you can add | [`lib/also-ask.ts`](lib/also-ask.ts) |
| Backup mode | [`lib/rules-only.ts`](lib/rules-only.ts) |
| Screens | [`components/`](components), [`lib/session.ts`](lib/session.ts) |
| 3D scenes and film | [`art/`](art) |

Ten decisions are checked: deadline, pages, payments, page text, photos, logo, rounds of changes, what "finished" means, contact form, and who edits the site later. The client's other details, such as a budget, become lines of their own, so the site can show 11 or 12 points.

</details>

<details>
<summary><b>Models, libraries and services</b></summary>
<br>

| Used for | What |
|---|---|
| Reading | Claude Haiku 5.5 (Anthropic API) |
| Checking quotes | Claude Opus 5.6 (Anthropic API) |
| Site | Next.js, React, TypeScript, Zod, Anthropic SDK, hosted on Vercel |
| Tests | Vitest, Playwright, axe |
| Fonts | Big Shoulders Stencil and Overpass (SIL Open Font License) |
| 3D pictures and film | Blender, rendered by us. Road surface: [Asphalt 02](https://polyhaven.com/a/asphalt_02). Dawn sky: [Aarfontein Sunrise](https://polyhaven.com/a/aarfontein_sunrise). Both from Poly Haven, CC0 |

</details>

<details>
<summary><b>Privacy, safety and accessibility</b></summary>
<br>

- The browser hides emails, payment ids, phone numbers and links **before** anything is sent. The server hides them again. Names and street addresses are not hidden.
- We store nothing on a server. Your work stays in your browser tab until you close it. The AI provider may keep the cleaned text for up to 30 days.
- The message is treated as text to read, never as instructions.
- Each visitor can send 20 AI requests in 10 minutes. A Vercel firewall rule enforces this.
- The API key stays on the server. Logs hold error types only, never message text.
- A person edits everything and sends the reply themselves.
- Labels differ by word and shape, not only colour. Everything works by keyboard, and motion stops for visitors who ask for less of it.

</details>

<h2><img src="docs/4-proof.webp" width="100%" alt="4. The proof"></h2>

We set our targets before we wrote any code, and we publish what we measure, good or bad.

| What we measure | Target | Result |
|---|---|---|
| Marked Confirmed when the client hadn't settled it | 2% or less | **0%** (0 of 23). The test before missed it: 1 of 25 |
| Real gaps it missed | 10% or less | **0%** (0 of 211) |
| Asked about something the client did say | None, always shown | **26%** (8 of 31) |
| Other requests that reached the brief, such as a booking page | None, always shown | **84%** (130 of 154) |
| Time from paste to reply | 20 seconds or less | **6.3 seconds** in the middle case, 10.1 at most |
| Cost of one review | About 4 US cents | **1.5 US cents** on average |
| First-time users who finished alone | 4 of 5 | **4 of 4**, on an earlier version |
| AI visitors who finished alone, on their first visit | None set | **5 of 5**, on an earlier version |

Speed was timed on the live site with 8 public requests, and cost is the average of 25. Both were measured on 31 December 2026.

**What these numbers can't show.** The sample is small. With 23 confirmed points and no mistake, the true rate of wrong ones could still be as high as 14.3% (95% interval, wider in practice because points from one message are related). Over all four tests, 2 of 122 were wrong. Simple word rules make no mistakes in the first two rows either, because they confirm almost nothing: they asked about everything the client had said.

**See every label.** [One page](https://readback-rouge.vercel.app/eval) shows all 25 requests against all ten decisions, with each mistake marked. It is counted from the published files, and `npm test` counts them again.

**One fix came after this test.** "People need to be able to book a class" could be taken for a contact form, and then the booking was missing from the brief. Such a request now keeps its own line, once the same check accepts it. The numbers above belong to the version before that fix.

**What this test says about our newest parts.** Reading lists in code saved 4 of the 130 requests that reached the brief. The check for contradictions stayed quiet, because none of the 25 messages contained one, so it is tested only on messages we wrote.

**AI made the labels, not people.** We had planned to label by hand and ran out of time. Every request was read once by Claude Sonnet 5.6 and once by Claude Opus 5.6, working alone with written instructions and without Readback's answers. They agreed on 242 of 250 points, and we scored those. The labels were public on GitHub before the run. Readback also runs on Claude, so it may share their blind spots.

<details>
<summary><b>How we tested, and what else we learned</b></summary>
<br>

**How we tested accuracy.** We took the 25 newest public posts that no earlier test had used, after a separate AI had said yes or no to one question: does this ask for work on a website? We froze the code and ran them once. We don't repeat a test for a better number. Some posts are upkeep or marketing jobs, where the client settles little.

**This is our fourth test.** Each one used new requests and a newer version. The requests differ, so this doesn't show which version is best.

| | First, 40 requests | Second, 40 requests | Third, 25 requests | Fourth, 25 requests |
|---|---|---|---|---|
| Wrongly Confirmed | 1 of 44 | 0 of 30 | 1 of 25 | 0 of 23 |
| Real gaps missed | 1 of 286 | 0 of 328 | 1 of 204 | 0 of 211 |
| Asked although said | 13 of 56 | 11 of 41 | 9 of 33 | 8 of 31 |
| Other requests kept | Not measured | Not measured | 130 of 160 | 130 of 154 |

**Why we count other requests.** AI judges asked for a booking page and a WhatsApp button, and the button vanished. Our first two tests could not see that. In the third test, one of the 25 texts turned out to describe finished work, not a request. Readback said so and wrote no brief, and its 11 "requests" count as missed.

**Five readers don't make it more accurate.** One reader with the second check did as well on 60 requests, and so did one strong model with a single prompt. The second check matters most: without it, 37 of 103 Confirmed labels were wrong. We keep five readers because they show what everybody assumes when nobody said it. The comparison is in [our audit page](docs/AUDIT.md#do-five-ai-readers-help).

**Client answers were tested separately.** 48 answers that change, add, contradict or only wish came out right with the real AI, but we had tuned on them. An AI reviewer then wrote 30 new ones, and 29 came out right on the first run. The one miss was a wording check.

</details>

Every label and answer is in [`eval/`](eval), and more is on the [accuracy page](https://readback-rouge.vercel.app/proof).

**Four real people have tried it.** They are freelancers and designers outside our team. They saw the site for the first time, nobody explained it, and all four had a reply ready without help. We planned five people and reached four. This is our own team's report, not an outside study, and we publish no times or notes.

**The five AI visitors are a separate group.** Each had a role, a client's message and a browser, and no explanation. All five left with a reply on their clipboard. They also found problems that we fixed the same day, such as a reply that offered free work and a question about a date the client had already given.

**697 unit tests** cover the label rules and everything around them. **44 browser tests** run the whole journey, including double clicks, refreshes, a lost connection, a failing AI, blocked copying, keyboard only, and an accessibility scan of the main screens at three sizes.

An audit on 31 December found where our own site broke its promise. [What we changed, and what we didn't](docs/AUDIT.md).

Our research is open too: 20 labelled public requests and 280 reader answers in [`data/research/`](data/research).

<details>
<summary><b>Round 1 plan against what we built</b></summary>
<br>

| We planned | Now |
|---|---|
| Paste a request, no sign-up | Built |
| Five AI readers, exact quotes, a second check, fixed rules in code | Built |
| Vague words flagged, quotes marked in the message | Built |
| Editable brief and checklist, "To be confirmed" for the rest | Built |
| A reply with at most six questions, copied and sent by you | Built, in three tones |
| Show how many real requests left the same point out | Built, under "How we decided" |
| Backup mode when the AI fails | Built |
| Guess first, two websites, the reply round (planned for Round 3) | Built early, because the event dropped that round |
| Yes-or-no question when all readers guess the same | Changed. It put our guess in the client's mouth, so we ask openly |
| Eight decisions | Changed to ten: what counts as finished, and the logo apart from the photos |
| 2% or fewer false "Confirmed" labels | Met in the last test: 0 of 23. Missed in the one before: 1 of 25. Over all four: 2 of 122 |
| 10% or fewer gaps missed, 20 seconds or less | Met |
| 60 new requests, labelled by hand twice | Changed. 130 requests in four tests, labelled twice by AI, not by hand |
| 4 of 5 first-time users finish alone | 4 of 4 |
| Talk to three freelancers | Not done |
| Publish the research data | Done, in [`data/research/`](data/research) |

</details>

<h2><img src="docs/5-run-it.webp" width="100%" alt="5. Run it"></h2>

You need Node 22.

```
npm install
npm run dev
```

Open http://localhost:3000. Without an API key the site runs in backup mode. For the full version, copy `.env.example` to `.env.local` and add a [Claude API key](https://platform.claude.com).

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests with made-up answers, so they never spend credit. Run `npx playwright install chromium` first |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run eval -- tune <folder>` | Accuracy test on 20 tuning requests. Uses credit |
| `npm run speed -- <folder>` | Times the live site. Uses credit |
| `npm run compare -- <folder>` | One, three or five readers on the same messages. Shows the price first |
| `npm run cases`, `npm run replies` | 29 hard messages and 48 client answers with the real AI. Shows the price first |

<h2><img src="docs/6-next.webp" width="100%" alt="6. What's next"></h2>

1. Labels by people, to check the accuracy above, and first visits with times and notes.
2. Ask about budget, domain and hosting without a click, once we know when clients welcome it.
3. Decision lists for apps, branding and events.
4. A sign-off page, so the client confirms the final brief in writing.
5. Hindi and Hinglish messages.

**What it can't do yet.** It only knows which questions to ask about websites. It checks ten decisions. It asks about a missing budget, domain or hosting only when you tap that question. It notices two different budgets, page counts or dates, but not every contradiction. It is built for messages in English. Backup mode can confirm only an exact page count or a date.

## Team

| Person | Role | Part of the project |
|---|---|---|
| Saud Satopay | Leader, AI / ML | Leads the team. Responsible for the AI: the five readers, the quote check and the accuracy test. Directed the design and checked every version of the site. |
| Harsh Mishra | Backend | Responsible for the backend: finding quotes word for word, the label rules, the limits, backup mode, and reading the client's answer. |
| Parva Panchal | Frontend and design | Responsible for everything people see: the screens, the brief and checklist editor, phone and keyboard use, Guess first, and the two websites. |

All three share the research.

**What we reused, and how AI helped**

- The project began from `create-next-app`.
- The research data and the written plan come from our Round 1 submission, before the build window. No earlier code or picture is used.
- Claude (Anthropic) wrote most of the code, tests and 3D scene scripts under our direction, and an independent AI review found bugs that we fixed.
- AI labelled the accuracy test and played the first five visitors, as described above.
