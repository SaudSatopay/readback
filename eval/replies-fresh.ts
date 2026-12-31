/**
 * 30 client answers written by the reviewer, not by the author of the code. Run once with the real AI and report the first result.
 * Every expectation is what a careful project manager would want in the brief. Where two outcomes are fine, the line is left out.
 */
import type { ReplyCase } from './replies'

export const FRESH: ReplyCase[] = [
  // Long answers with many facts
  { id: 'homestay-eight-facts', before: {},
    reply: 'Hello, thanks for the quick response. We want the site up by 12 June 2027, before the monsoon crowd. Guests won’t pay on the site, they transfer to us directly after we confirm the room. My daughter will write all the text. We have lots of photos of the rooms already. No logo yet, so please design one. Two rounds of changes is plenty. Once it is running we want to update the room rates on our own.',
    want: { deadline: { state: 'confirmed', value: /12 June/ }, payments: { state: 'confirmed' }, text_by: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' }, revisions: { state: 'confirmed' }, self_edit: { state: 'confirmed' }, pages: { state: 'missing' } } },
  { id: 'coaching-centre-email', before: { pages: '5 pages', deadline: 'Launch by 1 March 2027', Budget: 'Budget ₹35,000' },
    reply: 'Dear Sir, please find my answers. Page text will be prepared by our faculty. For images kindly use stock photos, students’ faces we cannot show. Logo is attached. Parents should be able to fill an enquiry form. Deadline is preponed to 15 February 2027 because admissions open early this year. Budget remains as discussed. Regards, Suresh',
    want: { text_by: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' }, enquiry_form: { state: 'confirmed' }, deadline: { state: 'confirmed', updated: true, value: /15 February/ }, Budget: { state: 'confirmed', value: /35,000/ }, pages: { state: 'confirmed', updated: false } }, some: [/faces/i] },
  { id: 'tiffin-no-punctuation', before: {},
    reply: 'hi bro 3 pages only home plans contact logo my cousin is making will send you next week photos i have on phone no online payment they give cash to delivery boy',
    want: { pages: { state: 'confirmed', value: /3 pages/ }, logo: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, payments: { state: 'confirmed' }, deadline: { state: 'missing' } } },
  { id: 'physio-berlin', before: { pages: '5 pages: Home, Team, Treatments, Prices and Contact' },
    reply: 'Good morning, three additions from our side. We need everything in German and English, a cookie banner, and an extra Impressum page, which is required by law here. The text comes from us in both languages.',
    want: { pages: { state: 'confirmed', updated: true, value: /(?=.*Treatments)(?=.*Impressum)/ }, text_by: { state: 'confirmed' } }, some: [/German/, /cookie/i] },
  // Numbered replies
  { id: 'dentist-numbered', before: {},
    reply: '1) end of Feb is ideal, latest 5 March 2027\n2) 6 pages - Home, Treatments, Doctors, Fees, Reviews, Contact\n3) no, patients pay at the clinic\n4) we will\n5) photos we will get clicked by a photographer, logo is there already\n6) 3 rounds',
    want: { deadline: { value: /5 March/ }, pages: { state: 'confirmed', value: /Doctors/ }, payments: { state: 'confirmed' }, text_by: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' }, revisions: { state: 'confirmed' } } },
  { id: 'architect-numbered-short', before: { deadline: 'Launch by 18 March 2027', pages: '4 pages', payments: 'No payments on the site' },
    reply: '1. You please\n2. Photos from our side, logo has to be made\n3. 2 rounds\n4. When I can open it on our own domain\n5. yes\n6. No thanks, you do it',
    want: { text_by: { state: 'confirmed' }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' }, revisions: { state: 'confirmed' }, finished_when: { state: 'confirmed', value: /domain/ }, enquiry_form: { state: 'confirmed' }, self_edit: { state: 'confirmed' }, pages: { state: 'confirmed', updated: false, value: /4 pages/ } } },
  // Hinglish and typos
  { id: 'boutique-hinglish', before: { pages: '4 pages' }, reply: 'Bhaiya 4 page kam padenge, 7 kar do. Photos hum bhej denge, logo aap bana dena.',
    want: { pages: { state: 'confirmed', updated: true, value: /7/ }, photos_by: { state: 'confirmed' }, logo: { state: 'confirmed' } } },
  { id: 'caterer-date-not-final', before: { deadline: 'Launch by 20 February 2027' }, reply: 'Date abhi final nahi hai, shayad March me jaaye. Baaki sab theek hai.',
    want: { deadline: { updated: false } }, some: [/March me|final nahi/i] },
  { id: 'hardware-shop-typos', before: { pages: '5 pages' }, reply: 'we wnat 8 pages insted of 5 and pls no paymnet on the site, ppl will pay at the shop only',
    want: { pages: { state: 'confirmed', updated: true, value: /8/ }, payments: { state: 'confirmed' } } },
  // Said, then taken back
  { id: 'driving-school-back-to-5', before: { pages: '5 pages' }, reply: 'I was going to say 8 pages, but no, that is too much for now. Leave it at 5.',
    want: { pages: { state: 'confirmed', updated: false, value: /5/ } } },
  { id: 'gym-partner-limit', before: { Budget: 'Budget is ₹60,000' }, reply: 'We can stretch to 75,000. Hmm, scratch that, just checked with my accountant and 60,000 is the limit.',
    want: { Budget: { state: 'confirmed', value: /60,000/, not: /75,000/ } } },
  { id: 'two-dates-last-one-counts', before: { deadline: 'Launch by 10 March 2027' }, reply: 'Let’s push it to 20 March. Oh no, that’s my sister’s wedding week. 2 April 2027 then, final.',
    want: { deadline: { state: 'confirmed', updated: true, value: /2 April/, not: /March/ } } },
  // Politeness or irony around it
  { id: 'florist-polite-logo', before: { logo: 'We already have a logo' }, reply: 'So sorry to be a pain about this! My sister finally opened our old logo file and it is unusable, so we need you to draw up a new one after all.',
    want: { logo: { state: 'confirmed', updated: true, value: /new one/ } } },
  { id: 'brewery-irony', before: { deadline: 'by 30 April 2027' }, reply: 'Ha, ideally yesterday :) But seriously, 30 April still works for us.',
    want: { deadline: { state: 'confirmed', updated: false, value: /30 April/ } } },
  // Conditions and other people’s wishes
  { id: 'electrician-grant', before: { pages: '6 pages', Budget: '£1,200' }, reply: 'If the council grant comes through next month, and I’m told it usually does, then I’d want two extra pages, one for case studies and one for careers.',
    want: { pages: { state: 'confirmed', updated: false, value: /6 pages/ }, Budget: { state: 'confirmed', updated: false } }, some: [/case studies/i] },
  { id: 'law-firm-partners', before: { self_edit: 'We will not edit the site ourselves' }, reply: 'The junior partners keep asking for a login so they can post articles. I have not agreed to that.',
    want: { self_edit: { state: 'confirmed', updated: false, value: /not edit/ } } },
  { id: 'exporter-fair-moved', before: { deadline: 'before 31 March 2027' }, reply: 'Our trade fair got moved to June, so March is off the table. I will tell you the new date by Monday.',
    want: { deadline: { state: 'unclear' } } },
  // Changes to a list or a feature
  { id: 'florist-two-changes', before: { pages: '4 pages: Home, Shop, About and Contact' }, reply: 'Two things on the pages: About can go, and we want two new ones, Weddings and Funerals.',
    want: { pages: { state: 'confirmed', updated: true, value: /(?=.*Shop)(?=.*Weddings)(?=.*Funerals)/, not: /About/ } } },
  { id: 'travel-agent-blog', before: { pages: '5 pages: Home, Tours, Visa Help, About and Contact', Budget: '₹55,000 all in' }, reply: 'We don’t do visas any more, so that page becomes a Blog. The cost stays at 55,000 as agreed.',
    want: { pages: { state: 'confirmed', updated: true, value: /(?=.*Tours)(?=.*Blog)/, not: /Visa/ }, Budget: { state: 'confirmed', value: /55,000/ } } },
  { id: 'trainers-page', before: { pages: '5 pages' }, reply: 'One thing I forgot: we also need a page for our trainers.',
    want: { pages: { state: 'confirmed', value: /\b(?:5|6|five|six)\b/i } }, some: [/trainers/i] },
  { id: 'groomer-no-calendar', before: { 'Online booking': 'Online booking calendar' }, reply: 'Forget the booking calendar, we get too many no-shows. A simple form where they leave their name and the dog’s breed is enough.',
    want: { 'Online booking': { state: 'confirmed', updated: true }, enquiry_form: { state: 'confirmed' } }, some: [/breed/i] },
  { id: 'ngo-donations', before: { payments: 'No payments on the site' }, reply: 'The board met last night. We have agreed that people should be able to donate on the site after all, by card or UPI.',
    want: { payments: { state: 'confirmed', updated: true, value: /donate|card|UPI/i } } },
  // Doesn’t fit what was said, and no sign of a change
  { id: 'salon-five-rounds', before: { revisions: 'two rounds of changes' }, reply: 'As per our call, five rounds of corrections are included.',
    want: { revisions: { state: 'unclear' } } },
  // About something else
  { id: 'photographer-album-date', before: { deadline: 'Go live by 1 April 2027' }, reply: 'You will have the final album pictures from me by 5 March.',
    want: { deadline: { state: 'confirmed', updated: false, value: /1 April/ }, photos_by: { state: 'confirmed' } }, some: [/5 March/] },
  { id: 'realtor-gst', before: { Budget: 'Budget ₹80,000' }, reply: 'Budget is 80k plus GST, half now and half on delivery.',
    want: { Budget: { state: 'confirmed', value: /80/ }, payments: { state: 'missing' } }, some: [/GST/, /half/i] },
  { id: 'pest-control-extras', before: {}, reply: 'My number must be clickable on mobile and I want our Google reviews on the homepage. The domain is already with GoDaddy.',
    want: { logo: { state: 'missing' }, text_by: { state: 'missing' } }, some: [/clickable/i, /Google reviews/i, /GoDaddy/i] },
  { id: 'detailing-payment-link', before: {}, reply: 'Customers book a slot and I send them a payment link on WhatsApp afterwards. Nothing gets charged on the website itself.',
    want: { payments: { state: 'confirmed' } }, some: [/book a slot/i] },
  // No to things, a style, and a choice handed back
  { id: 'piano-teacher', before: {}, reply: 'No form please, parents can just ring me. And I won’t be touching the site myself, I’m hopeless with computers!',
    want: { enquiry_form: { state: 'confirmed' }, self_edit: { state: 'confirmed' } } },
  { id: 'interiors-livspace', before: {}, reply: 'Style wise we love what Livspace does, only with less orange.',
    want: { look: { state: 'confirmed', value: /Livspace/ } }, some: [/orange/i] },
  { id: 'saree-shop-diwali', before: {}, reply: 'How many pages, which colours, all that you know best, I trust you. The only thing I insist on is that it is live before Diwali, so 25 October 2027.',
    want: { deadline: { state: 'confirmed', value: /25 October/ }, pages: { state: 'missing' } } },
]
