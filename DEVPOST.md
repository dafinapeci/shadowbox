# Devpost submission draft

Copy each section into the matching Devpost field. Replace everything in [brackets].

---

**Project name:** Shadowbox

**Tagline (short, max ~60 characters):** Harassment evidence that holds up, hidden in a plant app

**Challenge track:** Safety & Accessibility

**Try it:** https://sprout-garden-app.vercel.app/welcome. On that page, follow the "2-minute tour" (demo passphrase `garden-demo-2026`, code word `moonflower`, safety passphrase `just-my-plants`).

**Source code:** https://github.com/dafinapeci/shadowbox

**Built with:** react, typescript, vite, claude, anthropic-api, webcrypto, pkijs, rfc-3161, pdf-lib, indexeddb, vercel, vitest

---

## Inspiration

Online harassment rarely starts with a threat. It starts with "why aren't you answering me?", then a new account after a block, then "I saw you at the library", then "I still have the photos". Women and girls facing it run into the same three walls:

1. *Not knowing if it is "serious enough" to report.*
2. *Being told that screenshots can be faked.*
3. *Not being able to keep anything on a phone that the abuser checks.*

[Add your own story here, in your words: why you two chose this problem. Judges value a real reason.]

38% of women have personally experienced online violence, and 85% have seen it happen to other women (EIU, 2021). Shadowbox breaks down all three walls at once.

## What it does

**The problem.** Victims of online harassment struggle to recognise and name what is happening, to keep evidence that police, schools and platforms will accept, to notice when it is escalating toward real danger, and to do any of this safely when their phone may be checked by the person hurting them.

**Why it matters.** Evidence and timing decide outcomes. Unverifiable screenshots get dismissed, posts get deleted, and escalation (more frequent and more serious contact, knowing where she is, new accounts after blocks, threats to share images) is one of the clearest warning signs of offline danger.

**Three ideas make Shadowbox different:**

1. **🌱 It hides in plain sight.** Shadowbox *is* a working plant-watering app called Sprout. Adding a plant named with her secret code word opens it. If she is forced to unlock it, a **safety passphrase** opens an empty, normal-looking space. "Leave quickly", Esc twice or shaking the phone returns to the plants instantly.
2. **🔒 Its evidence holds up.** Every item is fingerprinted, signed, chained to the one before and stamped by an independent timestamp authority (DigiCert, RFC 3161). One timestamp on the newest item proves every earlier item already existed. Anyone can drop the evidence file into the public verifier and see **INTACT**, or **BROKEN** with the exact item that was changed, all in their own browser.
3. **📈 It sees the pattern before it becomes danger.** The escalation radar reads the whole history (frequency, severity trend, danger flags, time of day, one person behind several accounts) and explains every warning in plain words, then points to help.

**Everything else, by what she needs:**

- **Understand it.** Shadowbox explains a pasted message right on her phone: the type of abuse, severity 0–5, danger signs, what to do next, which report option to choose on that platform, and a one-line legal note, in English, Albanian or Spanish, always starting with *this is not your fault*. Nothing is uploaded. An optional **Claude AI mode** (built and tested, switched on with one API key) gives richer answers and can read screenshots. "Ask for advice" answers the most common questions, and every answer can be read aloud.
- **Collect it.** Paste or drop screenshots, log offline incidents (followed home, waiting outside school), or **import a whole WhatsApp chat** and seal hundreds of messages in seconds, keeping the original export. Search, filter, link accounts to one person, and hide parts of screenshots (her own number, a friend's name) for reports while the sealed original stays intact.
- **Act on it.** A PDF report tailored to the police, a school, a lawyer or a platform, with only the items she chooses. A ready-made statement to paste into any report form. A **locked share package** for a lawyer, opened with a code she says on the phone. Case tracking (reported, blocked, police, told someone).
- **Stay safe.** One-tap SOS to a trusted person with her location, help lines for 11 countries, a safety plan, a private daily wellbeing check-in with a gentle nudge toward support, encrypted backup and restore, and an under-18 safeguard that never stores intimate images of minors.

## How we built it

- **React 19 + TypeScript + Vite** single-page app with a hand-made CSS design system (light, dark and high contrast), lazy-loaded so the disguise appears first. After the first visit it also works offline.
- **WebCrypto** for everything sensitive: AES-256-GCM with a PBKDF2 key (600,000 rounds), SHA-256, ECDSA P-256. The vault lives in **IndexedDB** under plant-app names; the safety space is a second, separately encrypted space.
- **RFC 3161 timestamps:** a tiny serverless function builds the request with **PKI.js** and forwards only the hash to DigiCert (FreeTSA as fallback). The browser verifies the authority's CMS signature and certificate chain against bundled roots. Because records are hash-chained, one timestamp covers the whole chain, and the verifier shows the coverage item by item.
- **Private by default, AI-ready:** the live demo explains everything on the device with multilingual rules (below), so it is free to run and nothing leaves the phone. An optional AI mode is built in: **Claude via the Anthropic API** (official TypeScript SDK) in serverless functions, with vision for screenshots, **structured outputs** validated by a zod schema, trauma-informed system prompts and server-side refusal fallback. Hosts switch it on by adding one environment variable; it is covered by mocked tests.
- **On-device analyzer:** multilingual rules (EN/SQ/ES) that combine signals, for example a threat to share images plus a deadline is sextortion.
- **Explainable radar:** frequency change, least-squares severity trend, danger flags, a time-of-day window and linked accounts. No black box.
- **pdf-lib + qrcode** build the report in the browser. **fflate** reads iPhone chat exports. **Vercel** hosts the app and functions. **Vitest**: 55 tests, including verifying a real DigiCert token.

## Challenges we ran into

- **Safety versus usefulness.** Evidence has to be kept, but not where an abuser can find it. The URL, tab title, browser storage names and history never reveal Shadowbox, and a forced unlock reveals only an empty space.
- **Making proof real, not decorative.** Verifying RFC 3161 tokens in the browser meant parsing CMS with PKI.js. DigiCert's tokens carry a cross-signed root that broke chain validation until we handled it. FreeTSA was down during development, so we built a fallback order.
- **Never storing child sexual abuse material.** Every screenshot passes a gate first. If it might show someone under 18 in a sexual way, it is discarded and she is guided to Take It Down and the police.
- **Explaining without frightening or blaming.** Every explanation, on the device or from the AI mode, never repeats slurs, never questions her choices, and only says "urgent" when there are real signs of immediate danger.
- **Real-world messiness.** WhatsApp exports differ by phone, language and clock format, and we parse Android, iPhone and US formats, with a manual switch for ambiguous dates.

## Accomplishments that we're proud of

- A tampered evidence file is caught at the **exact item** that was changed, and anyone can check it without an account.
- The disguise is a **genuinely working app**, and the safety passphrase holds up under pressure.
- It works **without AI, without an account and without internet**: explanations and sealing happen on the device, and the timestamp follows when she is back online.
- It is accessible by design: three languages, read aloud, keyboard and screen reader, large text, high contrast, dark mode, mobile first.

## What we learned

How digital evidence is judged (integrity, time, chain of custody), how trusted timestamping works, how to write AI instructions for sensitive, trauma-informed use, and how much safety and privacy decisions shape every single screen.

## What's next for Shadowbox

- Capture posts directly from platforms with cryptographic proofs (e.g. TLSNotary), so screenshots are no longer needed.
- Send the encrypted backup straight to a trusted contact, and a secure inbox for support organisations.
- More languages and countries, with help lines verified by local NGOs.
- A native app with a share-sheet "Save to Sprout".
- Partnerships with schools and help lines so reports reach someone who can act.

## Acknowledgments

- **AI assistance:** built with help from **Claude Code** (Anthropic) for code, tests and documentation. The optional AI mode uses **Claude** through the Anthropic API; the public demo runs without it.
- **Libraries and services:** React, Vite, PKI.js, asn1js, pdf-lib, qrcode, idb, zod, fflate, the Anthropic SDK, Vitest, the Fraunces and Inter fonts; DigiCert and FreeTSA timestamp services; Vercel.
- **Statistic:** Economist Intelligence Unit (2021), *Measuring the prevalence of online violence against women*.
- The demo case (Lena) is fictional.
