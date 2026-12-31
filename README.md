# Readback

**Paste a client's message. We find what they forgot to tell you, and write the reply that asks.**

Readback is our answer to the "BriefReady: Project Brief Review" brief, built by team ALL STARS for BuildWithBold India 2026.

- Live site: **https://readback-rouge.vercel.app** (no sign-in needed)
- Accuracy, cost and limits: https://readback-rouge.vercel.app/proof

## Why

Freelancers get requests such as "Build a modern website quickly". We gave that sentence to five AI readers and asked each for eight decisions. They planned anything from 1 to 5 pages, and none of the 40 answers was backed by the client's words. When everyone makes the same guess, it feels like a fact.

So Readback has one rule: **only the client's own words can confirm a point.** Agreement never does.

## What it does

1. **Paste** one request. The original wording stays on screen.
2. **Read** the review. Every point is Confirmed, Unclear or Missing, with the client's phrase marked in the message. Vague words such as "modern" and "ASAP" are flagged.
3. **Edit** the brief and the checklist. Anything unsettled reads "To be confirmed".
4. **Copy** a short reply with at most six questions, most important first.
5. **Paste the client's answer** and the settled points clear. If the answer contradicts the first message, that point opens again.

Also inside: guess first and compare, the smallest and largest website that fit the message, a one-point-at-a-time walk-through, "How we decided" for every label, three reply styles, download, print, and a backup mode that works without AI.

## Run it

You need Node 22.

```
npm install
npm run dev
```

Open http://localhost:3000. Without an API key the site runs in backup mode, which uses simple rules.

For the full version, copy `.env.example` to `.env.local` and add a [Claude API key](https://platform.claude.com).

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests. Uses made-up answers, so it never spends credit. Run `npx playwright install chromium` first |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run eval -- tune <folder>` | Accuracy test. Uses credit |

## How it works

```
message -> hide contact details -> drop older quoted emails
        -> 5 Claude Haiku readers + 1 extractor, at the same time
        -> code finds each quote in the message, word for word
        -> 1 Claude Opus call checks whether each quote settles its question
        -> fixed rules set the label
        -> brief, checklist and reply, built in the browser
```

| Part | Where |
|---|---|
| Hiding contacts, dropping quoted emails | [`lib/mask.ts`](lib/mask.ts), [`lib/quoted.ts`](lib/quoted.ts) |
| Finding quotes, reading the sentence around them | [`lib/match.ts`](lib/match.ts), [`lib/context.ts`](lib/context.ts) |
| Label rules | [`lib/label.ts`](lib/label.ts) |
| Claude calls | [`lib/ai/`](lib/ai) |
| Joining the steps | [`lib/review.ts`](lib/review.ts), [`lib/reply.ts`](lib/reply.ts) |
| Backup mode | [`lib/rules-only.ts`](lib/rules-only.ts) |
| Screens | [`components/`](components), [`lib/session.ts`](lib/session.ts) |
| 3D scenes | [`art/`](art) |

**Main decisions**

- **The AI collects evidence and code decides.** The label rules are plain functions, so we can test them exactly.
- **Failure never confirms.** If the check fails, is refused or times out, the point is Unclear at best. If the readers fail or 45 seconds pass, the site says so and uses simple rules.
- **A quote is judged with its sentence.** "We do not want a blog" must not confirm "a blog".
- **Nine fixed decisions.** Deadline, pages, payments, page text, photos, rounds of changes, what "finished" means, contact form, and who edits the site later.

## Models, libraries and services

| Used for | What |
|---|---|
| Reading | Claude Haiku 5.5 (Anthropic API) |
| Checking quotes | Claude Opus 5.6 (Anthropic API) |
| Site | Next.js, React, TypeScript, Zod, Anthropic SDK |
| Tests | Vitest, Playwright, axe |
| Fonts | Big Shoulders Stencil and Overpass (SIL Open Font License) |
| 3D pictures and film | Blender, rendered by us. Road surface: [Asphalt 02](https://polyhaven.com/a/asphalt_02). Dawn sky: [Aarfontein Sunrise](https://polyhaven.com/a/aarfontein_sunrise). Both from Poly Haven, CC0 |

## Privacy and safety

- The browser hides emails, payment ids, phone numbers and links **before** anything is sent. The server hides them again. Names and street addresses are not hidden.
- We store nothing on a server. Your work stays in your browser tab until you close it. The AI provider may keep the cleaned text for up to 30 days.
- The message is treated as text to read, never as instructions.
- Each visitor can send 20 AI requests in 10 minutes. A Vercel firewall rule enforces this.
- The API key stays on the server. Logs hold error types only, never message text.
- A person edits everything and sends the reply themselves.

## Accessibility

Labels differ by word and shape, not only colour. Everything works by keyboard. The browser tests scan the start, brief, reply and one-at-a-time screens with axe at three sizes. Motion stops when the visitor asks for less of it.

## Test results

Accuracy, cost and speed are **not measured yet**. They will appear here and on `/proof` after the one final run on 40 requests we never tuned on. Each request is labelled by hand by two people who don't see each other's answers.

Our Round 1 research is in [`data/research/`](data/research): 20 labelled public requests and 280 reader answers.

## Known limits

- It knows which questions to ask about websites only.
- It checks nine decisions. A job can hang on something else.
- It is built for messages in English.
- Backup mode can confirm only an exact page count or a date.

## What's next

1. Decision lists for apps, branding and events.
2. A sign-off page, so the client confirms the final brief in writing.
3. Hindi and Hinglish messages.

## Team

| Person | Role | What they did |
|---|---|---|
| Saud Satopay | Leader, AI / ML | _to be written by Saud_ |
| Harsh Mishra | Backend | _to be written by Harsh_ |
| Parva Panchal | Frontend and design | _to be written by Parva_ |

## What we reused, and how AI helped

- **Starter:** the project began from `create-next-app`.
- **Made before the build window:** the research data in `data/research/` and the written plan, both from our Round 1 submission. No earlier code or picture is used.
- **AI:** Claude (Anthropic) wrote most of the code, tests and 3D scene scripts under our direction, and an independent AI review found bugs that we fixed.
- Hand labels are made by people only.
