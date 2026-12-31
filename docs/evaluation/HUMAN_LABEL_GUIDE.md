# Labelling by people

**Status: ready, not done.** No person has labelled a test request yet. The published accuracy uses labels made by AI.

## What you need

- Two people who don't discuss their answers until both have finished.
- Requests that nobody used while building Readback. The 60 requests behind [`eval/labels.csv`](../../eval/labels.csv) are used up: we tuned on 20, and have since read the mistakes in the other 40.
- No AI, and no look at what Readback answers.

## The labels

| Letter | Meaning |
|---|---|
| S | Said. The words settle it |
| U | Unclear. The client touches on it, but you would still have to ask |
| N | Not said |

For every S, copy the client's words that settle it. If you can't copy them, it isn't S.

| Point | S | U |
|---|---|---|
| Deadline | "by Friday", "within a month" | "ASAP", "5 to 7 days", "Can you do it in 2 weeks?" |
| Pages | "Home, About, Contact", "one page" | "5-10 pages", "every page" |
| Payments | "customers pay by UPI", "no payments on the site" | "online store", a cart or a checkout without a word about paying, cash on delivery |
| Page text | "I will provide the content" | "content will be discussed" |
| Photos | "I have the photos" | "use good images" |
| Logo | "we have a logo", "please design a logo" | "our branding is in progress" |
| Rounds of changes | "two revisions" | "a few changes", "unlimited" |
| What counts as finished | "live on my domain", "hand over the source code" | "when I am happy" |
| Contact form | "contact form", "quote form" | "customers can get in touch" |
| Editing it later | "admin panel", "I can update it myself" | "easy to manage" |

**Two rows differ from the guide behind the published test.** That guide took "checkout" as proof of payment, and asked about photos and a logo together. Scores made with this guide can't be compared directly with the old ones.

## How

1. `python eval/label-page.py <folder>` makes one offline page for each person. Press S, U or N.
2. Each person sends their line. `python eval/collect-labels.py <folder>` joins them.
3. Report how often the two agree **before** they talk.
4. They discuss every disagreement. Record the final label and one line of why. Points that stay open are left out and counted.
5. `npm run eval -- final <folder>` runs once.

`label-page.py` still asks the nine old points. Add the logo to its list first.
