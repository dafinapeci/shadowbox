# Shadowbox

**Turn online harassment into evidence that holds up. Safely, privately, and in your own hands.**

Shadowbox is a web app for women and girls who are being harassed online. It explains what is happening in plain words, seals every message and screenshot so nobody can claim it was edited, warns when the harassment is escalating, and produces a report that the police, a school or a platform can verify. It hides inside a working plant-care app called **Sprout**, so it is safe to keep on a phone that someone else checks.

Built for **InnovateHER 2026 (Girls Who Code)**, track **Safety & Accessibility**.

> **Try it in 2 minutes:** open [the live demo](https://sprout-garden-app.vercel.app/welcome) and press **Try the demo**. A fictional case (Lena, 22) opens with 9 sealed, timestamped items. Then follow the tour on that page: the **Radar**, add a message under **New**, download a **Report**, catch a tampered file on **Verify**, then **Leave quickly** and reopen with code word `moonflower` and safety passphrase `just-my-plants` to see the empty decoy space. Demo passphrase: `garden-demo-2026`.

## The problem

- 38% of women have personally experienced online violence, and 85% have seen it happen to other women (Economist Intelligence Unit, 2021).
- Screenshots are easy to fake, so police, schools and platforms often dismiss them. Abusers delete their posts.
- Many victims don't know whether what they're facing "counts", how serious it is, or which report button to press.
- Keeping evidence on your phone is risky when the person hurting you checks it.

## What it does

| | Feature | How |
|---|---|---|
| 🌱 | **Disguised as Sprout** | A real, working plant-watering tracker. Adding a plant named with the secret code word opens Shadowbox. **Esc twice** or **Leave quickly** returns to the plants instantly. Nothing in the address bar, tab title or browser storage names it. |
| 🔍 | **Understand it** | Paste a message. Shadowbox names the kind of abuse (threat, sextortion, stalking, doxxing, impersonation…), rates its severity 0–5, flags danger signs, and gives next steps, the right report option on that platform and a one-line legal note, in English, Albanian or Spanish, **on the device** (nothing is uploaded). An optional **Claude** AI mode (Anthropic, with vision) gives richer answers and reads screenshots; switch it on with an API key. |
| 🔒 | **Seal it** | Each item gets a SHA-256 fingerprint, an ECDSA P-256 signature, a link to the previous item (a hash chain), and a **trusted RFC 3161 timestamp** from an independent authority (DigiCert, with FreeTSA as fallback). Only the fingerprint is sent. Because every record contains the hash of the one before it, one timestamp on the newest item also proves that every earlier item already existed, so 500 imported messages need a single timestamp. The verifier shows which later item covers each one. |
| 📈 | **Escalation radar** | Looks across everything saved: frequency this week vs. last, severity trend (least-squares slope), and danger flags such as "knows where you are", weapons, threats to share images or new accounts after a block. It explains every warning. Escalation is one of the strongest predictors of danger, and this is the moment to reach out. |
| 📄 | **Evidence report** | A PDF tailored to the police, a school, a lawyer or a platform: summary, escalation, severity chart, timeline with screenshots, seals and timestamps, and a QR code to the verifier. Can be made **with fingerprints only**, which proves what she has without showing it. |
| ✅ | **Public verifier** (`/verify`) | Anyone can drop in the evidence file and see **INTACT** or **BROKEN**, down to the exact item and field that changed. It checks content, file, seal, signature, chain and the timestamp authority's signature, entirely in the browser. You can also drop in an original screenshot to see which sealed item it is. |
| 🛡️ | **Safety passphrase** | If she is forced to unlock it, a second passphrase opens a separate, empty space that works the same. The browser's storage always has the same size and looks random, so it does not show whether a second space is used ([how, and the limits](docs/deniability.md)). |
| 💾 | **Encrypted backup** | A one-file backup, still locked with her passphrase and named like a plant-app backup, can be restored on a new phone if hers is lost or taken. |
| 📋 | **Report helper** | Under each explanation: a link to that platform's help centre and a ready-made factual statement (account, date, message, type, evidence fingerprint) to paste into a report form, an email or a police form. |
| 🔎 | **Find anything** | Search messages, accounts and notes (accent-insensitive), filter by platform or "serious and dangerous only", oldest or newest first. Paste (Ctrl+V) or drag a screenshot straight onto the New screen. |
| 🚨 | **Radar alerts** | When a newly saved message raises the danger level, she is told immediately, and the Radar tab shows a warning dot. |
| 📝 | **Offline incidents** | Log what happened in person (followed home, waiting outside school) in her own words; it is explained, sealed and counted by the radar like any message. |
| 🤝 | **Trusted person + SOS** | Save one trusted contact (encrypted). From Get help, one tap prepares an SOS text or WhatsApp message, with her current location if she wants, or calls them. |
| 🔐 | **Locked share package** | Send the evidence to a lawyer, counsellor or friend as a locked file plus a 12-character code said separately (e.g. on a call). The verifier opens it with the code. Without it, the file reveals nothing. |
| 💬 | **Ask for advice** | Built-in answers to the four most common questions in all three languages, working offline. With the optional AI mode it becomes a private chat with Claude (never saved), and she can choose to include a short summary of her situation (radar level and types, no messages). |
| 🔊 | **Read aloud** | Every explanation and advice answer can be read aloud with the device's own voice. |
| 📥 | **WhatsApp chat import** | Import a whole exported chat (Android .txt or iPhone .zip), pick the person harassing her, and up to 500 messages are explained on the device and sealed in order. The original export file is kept as evidence too. |
| 🕙 | **When it happens** | The radar charts incidents by hour and spots patterns ("85% happen between 20:00 and 00:00"), which helps with safety planning and with reports. |
| ✅ | **Case tracking** | For each item: reported to the platform, blocked, reported to the police, told someone, each with its date. Shown as chips and included in the PDF. |
| ⬛ | **Hide parts for reports** | Drag black boxes over her own number or a friend's name to make a copy for the PDF. The sealed original stays untouched in the evidence file. |
| 🌙 | **Dark mode** | Follows the device or a setting, including a dark Sprout. High contrast always wins. |
| 👥 | **Linked accounts** | Mark several accounts as the same person. The radar then flags "one person is using N accounts" (a strong sign of block evasion) and the report groups them. |
| 🌤️ | **Wellbeing check-in** | "How are you feeling today?": five faces and an optional note, a two-week strip, and a gentle nudge toward support after several hard days. Private and never in reports. |
| 📳 | **Shake to leave** | On phones, two strong shakes go straight back to the plants (opt-in; asks for motion permission on iPhone). |
| 🗂️ | **Choose report items** | Pick which items appear in a PDF or share package (e.g. only serious ones). The rest stay in the evidence file as fingerprints only, so the chain still verifies with no gaps. |
| 👋 | **First-time guide** | A short welcome card explains each section the first time she opens her space. |
| 🆘 | **Get help** | Helplines by country (Kosovo, Albania, North Macedonia, US, UK, Ireland, Canada, Australia, Germany, Spain, India), global services (StopNCII, Take It Down…), and a safety-plan checklist. |
| ♿ | **Accessible** | Three languages, plain language, keyboard and screen-reader friendly (labels, live regions, skip link, chart data table), text size, high contrast, reduced motion, mobile first. |

### Safety rules built in

- **No content showing anyone under 18 in a sexual or intimate way is ever stored or sent.** Before any screenshot is saved, she is asked. If the answer is yes, the image is discarded and she is pointed to Take It Down, the police and a trusted adult.
- Evidence is encrypted on the device (AES-256-GCM, key from her passphrase with PBKDF2-SHA-256, 600,000 rounds). The server never stores evidence.
- The vault auto-locks after 5 minutes in the background.
- Without an API key, or if the AI fails or declines, the app falls back to the on-device analyzer automatically.

## How it works

```mermaid
flowchart LR
    A["Sprout plant app"] -->|"code word as plant name"| B["Unlock with passphrase"]
    B --> C["Add message / screenshot / link"]
    C --> D{"Explain"}
    D -->|"with AI"| E["/api/analyze → Claude"]
    D -->|"on device"| F["Local analyzer"]
    E --> G["Seal: SHA-256 + ECDSA + hash chain"]
    F --> G
    G --> H["/api/timestamp → DigiCert RFC 3161 (fingerprint only)"]
    H --> I["Encrypted vault (IndexedDB)"]
    I --> J["Escalation radar"]
    I --> M["Locked share package"]
    M --> L
    I --> K["PDF report + evidence file"]
    K --> L["/verify: INTACT or BROKEN, in the browser"]
```

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, React Router, plain CSS (no UI framework)
- **Crypto:** WebCrypto (SHA-256, AES-GCM, PBKDF2, ECDSA P-256), [PKI.js](https://pkijs.org) + asn1js for RFC 3161 timestamps
- **Storage:** IndexedDB via [idb](https://github.com/jakearchibald/idb), encrypted inside two regions that always have the same size
- **AI:** [Claude](https://www.anthropic.com/claude) via the official Anthropic TypeScript SDK, with structured outputs (zod schema) and vision
- **PDF:** [pdf-lib](https://pdf-lib.js.org), [qrcode](https://github.com/soldair/node-qrcode)
- **API:** serverless functions on Vercel: `api/analyze.ts`, `api/advice.ts`, `api/timestamp.ts`, `api/health.ts`. Vercel runs them as plain Node ESM, so every relative import names its file (`./types.js`); `tsconfig.server.json` checks this as part of `npm run typecheck` and `npm run build`.
- **Tests:** Vitest (102 tests: linked accounts, wellbeing, shake detection, partial reports, chat import (Android, iPhone, US formats, zip), timestamp cover with a real DigiCert token, time-of-day patterns, sealing, tamper detection, vault encryption, safety space, backup and restore, share packages, SOS links, classifier in 3 languages, radar, filters, statements, both AI endpoints)

## Repository layout

```text
api/          Vercel serverless functions (analyze, advice, timestamp, health)
server/       server-side logic: Claude calls, timestamp authority client
src/
  disguise/   Sprout, the plant app
  vault/      the private app: New, Evidence, Radar, Report, Get help, Settings
  pages/      public pages: /welcome and /verify
  lib/        crypto, sealing, evidence bundle + verifier, timestamps, radar,
              on-device classifier, PDF report, vault storage, demo case
  i18n/       English, Albanian, Spanish
  data/       helplines by country
public/tsa/   timestamp authorities' root certificates
public/samples/  intact and tampered sample evidence files for the verifier
test/         unit tests
scripts/      sample-file generator and dev helpers
```

## Getting started

Needs Node 22.

```bash
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY to turn on AI explanations (optional)
npm run dev                 # http://localhost:5173
```

- `http://localhost:5173/welcome`: landing page with **Try the demo** (passphrase `garden-demo-2026`)
- `http://localhost:5173/`: Sprout. Add a plant called **moonflower** to open Shadowbox.
- `http://localhost:5173/verify`: the public verifier, with sample files

```bash
npm test          # unit tests
npm run build     # type-check and production build
npx tsx scripts/make-samples.ts   # regenerate the verifier's sample files (needs internet)
```

## Deploy (Vercel, free)

1. Push the repo to GitHub and import it in Vercel. It detects Vite; the `api/` folder becomes serverless functions.
2. Optional, to switch on the AI mode: in **Settings → Environment Variables**, add `ANTHROPIC_API_KEY` (and optionally `CLAUDE_MODEL`, default `claude-opus-5-5`), then redeploy. Without it, everything works on the device.
3. Deploy. Share `https://<your-app>.vercel.app/welcome` with judges.

## Limitations and next steps

- The signing key lives in her vault, so a signature proves the record wasn't changed after sealing, not who wrote it. The independent timestamp proves *when* it existed.
- Shake-to-leave needs motion sensors; desktop browsers and some phones refuse them, and the app says so.
- One copy of the browser's storage does not show whether a second space is used, but comparing two copies made at different times shows that something changed, and nothing here helps against spyware. See [docs/deniability.md](docs/deniability.md).
- A screenshot can't prove that a platform really showed the message. A next step is capturing posts directly from the platform (for example with TLSNotary proofs).
- Next: sending the encrypted backup straight to a trusted contact, a share-with-advocate link, more languages and countries, a native app with a share-sheet "Save to Sprout", and partnerships with helplines.

## Acknowledgments

- **AI assistance:** this project was built with help from **Claude Code** (Anthropic), which wrote code, tests and documentation together with the team. The optional AI mode uses **Claude** through the Anthropic API; the public demo runs without it.
- **Timestamps:** [DigiCert](https://www.digicert.com) and [FreeTSA](https://freetsa.org) public RFC 3161 services.
- **Open-source libraries:** React, Vite, PKI.js, asn1js, pdf-lib, qrcode, idb, zod, the Anthropic SDK, Fraunces and Inter fonts (SIL OFL), and Vitest.
- **Statistic:** Economist Intelligence Unit, *Measuring the prevalence of online violence against women* (2021).

## Team

- **Dafina Peci** ([@dafinapeci](https://github.com/dafinapeci))
- **Zana Ademi** ([@Zanaad](https://github.com/Zanaad))

## License

MIT, see [LICENSE](LICENSE).
