# Devpost submission draft

Copy each section into the matching Devpost field. Replace everything in [brackets].

---

**Project name:** Shadowbox

**Tagline (short):** Turn online harassment into evidence that holds up, hidden inside a plant app.

**Challenge track:** Safety & Accessibility

**Try it:** [https://your-app.vercel.app/welcome] → **Try the demo** (passphrase `garden-demo-2026`; code word `moonflower`)

**Source code:** [https://github.com/your-org/shadowbox]

**Built with:** react, typescript, vite, claude, anthropic-api, webcrypto, pkijs, rfc-3161, pdf-lib, indexeddb, vercel, vitest

---

## Inspiration

Online harassment rarely starts with a threat. It starts with "why aren't you answering me?", then a new account after a block, then "I saw you at the library", then "I still have the photos". Women and girls facing it run into the same three walls:

1. *Not knowing if it is "serious enough" to report.*
2. *Being told that screenshots can be faked.*
3. *Not being able to keep anything on a phone that the abuser checks.*

[Add your own story here, in your words: why you two chose this problem. Judges value a real reason.]

38% of women have personally experienced online violence, and 85% have seen it happen to other women (EIU, 2021). We wanted one tool that answers all three problems: it explains what is happening, makes the evidence trustworthy, and stays invisible.

## What it does (the problem and why it matters)

**The problem:** victims of online harassment struggle to (a) recognise and name what is happening, (b) keep evidence that police, schools and platforms will accept, (c) see when things are escalating toward real danger, and (d) do any of this safely when their phone may be checked by the person hurting them.

**Why it's important:** evidence and timing decide outcomes. Unverifiable screenshots get dismissed, deleted posts disappear, and escalation (more frequent and more serious contact, knowing where she is, threats to share images) is one of the clearest warning signs of offline danger. Young women are among the most targeted, and often the least sure of their options.

**Shadowbox:**

- **🌱 Hides in plain sight.** It looks and works like *Sprout*, a plant-watering tracker. Adding a plant named with her secret code word opens Shadowbox. Pressing Esc twice, or tapping "Leave quickly", returns to the plants instantly. Everything is encrypted on her device with her passphrase.
- **🔍 Explains the abuse.** She pastes a message or adds a screenshot. Claude names the type of abuse (threat, sextortion, stalking, doxxing, impersonation, controlling behaviour and more), rates severity 0–5, flags danger signs, and tells her what to do next, which option to choose on that platform's report menu, and a one-line legal note, in plain language, in English, Albanian or Spanish. Every explanation says: *this is not your fault*. An on-device analyzer is always available if she doesn't want anything to leave her phone.
- **🔒 Seals the evidence.** Each item is fingerprinted (SHA-256), signed (ECDSA), chained to the previous one, and timestamped by an independent RFC 3161 authority (DigiCert). Only the fingerprint leaves the device.
- **📈 Warns about escalation.** The radar reads the whole history and explains its level: *Calm, Keep watching, Getting worse, Danger signs*. Each reason is listed: "4 incidents in the last 7 days (the week before: 2)", "the sender knows where you are", "threats to share private images".
- **📄 Builds the report.** One tap creates a PDF for the police, a school, a lawyer or a platform, with timeline, screenshots, severity chart, seals, timestamps and a QR code. It can be made with fingerprints only, to prove what she has without revealing it.
- **✅ Lets anyone verify it.** The public verifier shows **INTACT** or **BROKEN** and pinpoints the exact item that was edited, removed or reordered, all inside the browser.
- **🛡️ Protects her under pressure.** A second "safety passphrase" opens an empty, normal-looking space if she is forced to unlock the app. An encrypted backup lets her restore everything on a new phone.
- **📋 Helps her report it.** Each explanation links to the platform's help centre and gives a ready-made factual statement to paste into a report form, an email or a police form.
- **🔎 Keeps it manageable.** She can search messages, accounts and notes, filter by platform or seriousness, and paste or drop screenshots straight in. If a new message raises the danger level, the app tells her immediately.
- **💬 Answers her questions.** "Ask for advice" is a private chat with Claude that is never saved. Built-in answers to the four most common questions work even offline.
- **🤝 Brings help fast.** One trusted contact, one tap: an SOS text or WhatsApp message with her location. She can log offline incidents too, such as being followed home or someone waiting outside her school.
- **🔐 Shares safely.** A locked evidence package for a lawyer or counsellor, opened on the verifier with a code she says over the phone.
- **🔊 Reads aloud.** Every explanation can be listened to, for accessibility and for moments when reading is too much.
- **📥 Imports a whole WhatsApp chat.** Long chats are where most harassment lives. She exports the chat, picks the person, and hundreds of messages are explained and sealed in seconds, with the original export kept as evidence.
- **🕙 Shows when it happens,** for example "85% of incidents happen between 20:00 and 00:00", to plan around it and to strengthen a report.
- **✅ Tracks what she has done** (reported, blocked, police, told someone) per item, and puts it in the report.
- **⬛ Hides parts of screenshots** for reports, such as her own number or a friend's name, while the sealed original stays intact.
- **🌙 Dark mode** for comfort and discretion at night.
- **👥 Sees through new accounts.** She can link accounts that belong to the same person; the radar then flags block evasion, one of the clearest signs someone won't stop.
- **🌤️ Checks in on her.** A private daily "How are you feeling?" with a two-week view, and gentle encouragement to reach out after several hard days.
- **📳 Shake to leave** on phones, in addition to the Leave button and Esc twice.
- **🗂️ Shares only what's needed.** She chooses which items go into a report; the rest remain as fingerprints so the record is still provably complete.
- **🆘 Connects her to help.** Helplines for 11 countries plus global services (StopNCII, Take It Down), and a safety-plan checklist.

## How we built it (how the solution works and technologies used)

- **React 19 + TypeScript + Vite** single-page app, plain CSS design system, lazy-loaded so the disguise loads first.
- **WebCrypto** for everything sensitive: AES-256-GCM encryption with a PBKDF2 key (600k iterations), SHA-256 fingerprints, ECDSA P-256 signatures. The vault lives in **IndexedDB** under plant-app names.
- **One timestamp covers the whole chain:** each record contains the hash of the previous one, so a trusted timestamp on the newest record proves every earlier record already existed. The verifier checks the chain and shows the coverage item by item.
- **RFC 3161 trusted timestamps:** a tiny serverless function builds the timestamp request with **PKI.js** and forwards only the hash to DigiCert (FreeTSA as fallback). The browser verifies the authority's CMS signature and certificate chain against bundled root certificates.
- **Claude (Anthropic API)** through the official TypeScript SDK in a serverless function: vision for screenshots, **structured outputs** validated with a zod schema, a trauma-informed system prompt, and server-side refusal fallback. Nothing is logged or stored.
- **On-device analyzer:** multilingual pattern rules (EN/SQ/ES) that combine signals (for example, a threat to share images plus a deadline is sextortion), used offline, by choice, or as a fallback.
- **Escalation radar:** explainable scoring from frequency change, a least-squares severity trend, and danger flags.
- **pdf-lib + qrcode** generate the report fully in the browser; **Vercel** hosts the app and functions; **Vitest** covers sealing, tamper detection, encryption, the safety space, backup and restore, share packages, the classifier, the radar and both AI endpoints (53 tests).

## Challenges we ran into

- **Safety vs. usefulness.** Evidence must be kept, but not where an abuser can find it. We designed the disguise so that the URL, tab title, browser storage names and history never reveal Shadowbox, and added quick exit and auto-lock.
- **Making "proof" real, not decorative.** Getting RFC 3161 tokens verified in the browser meant parsing CMS with PKI.js. DigiCert's tokens include a cross-signed root that broke chain validation until we handled it. FreeTSA was down during development, so we built in a fallback order.
- **Never storing child sexual abuse material.** Every screenshot passes a gate first: if it might show someone under 18 in a sexual way, it is discarded and she is guided to Take It Down and the police.
- **Explaining without frightening or blaming.** We wrote the AI instructions so it never repeats slurs, never questions her choices, and only marks "urgent" when there are real signs of immediate danger.
- **Three languages, one codebase,** with TypeScript enforcing that every string exists in every language.

## Accomplishments that we're proud of

- A tampered evidence file is caught at the **exact item** that was changed, and anyone can check it without an account.
- The disguise is a **genuinely working app**, not a fake screen.
- It works **without AI and without internet**: sealing still happens offline, and the timestamps are added later.
- It is accessible by design: keyboard, screen reader, text size, high contrast, reduced motion, mobile first.

## What we learned

How digital evidence is actually judged (integrity, time, chain of custody), how trusted timestamping works, how to write AI instructions for sensitive, trauma-informed use, and how much privacy decisions shape every screen.

## What's next for Shadowbox (what we would improve or add)

- Capture posts directly from platforms with cryptographic proofs (e.g. TLSNotary), so screenshots aren't needed.
- Send the encrypted backup straight to a trusted contact or advocate, and a share link for support organisations.
- More languages and countries, verified with local NGOs and helplines.
- A native app with a share-sheet "Save to Sprout" and a panic gesture.
- Partnerships with schools and helplines so reports land with someone who can act.

## Acknowledgments

- **AI assistance:** built with help from **Claude Code** (Anthropic) for code, tests and documentation. In-app explanations are generated by **Claude** via the Anthropic API.
- **Libraries and services:** React, Vite, PKI.js, asn1js, pdf-lib, qrcode, idb, zod, Anthropic SDK, Vitest, Fraunces & Inter fonts; DigiCert and FreeTSA timestamp services; Vercel.
- **Statistic:** Economist Intelligence Unit (2021), *Measuring the prevalence of online violence against women*.
- The demo case (Lena) is fictional.
