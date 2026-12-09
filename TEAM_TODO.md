# Before the deadline: Dafina & Zana

Deadline: **Dec 13, 23:00 (GMT+1)**, the earlier of the two times Devpost shows. Aim to submit on Dec 13 by noon.

## Must do (in order)

1. **Make the GitHub repo.** Create a new public repo (for example `shadowbox`), then from this folder:
   `git init && git add . && git commit -m "Shadowbox" && git branch -M main && git remote add origin <url> && git push -u origin main`
   Make sure `.env` is **not** committed (it is in `.gitignore`).
2. **Deploy on Vercel** (free): import the repo and deploy. Open `/welcome`, `/verify` and `/` to check.
3. **Get an Anthropic API key** at console.anthropic.com (a few dollars of credit is plenty for judging), add it in Vercel as `ANTHROPIC_API_KEY`, and redeploy.
4. **Test the AI explanation live.** It was built and unit-tested with a mocked API, but it could not be called for real here (no key on this machine). Try a message and a screenshot in English, Albanian and Spanish. If anything fails, the app falls back to the on-device analyzer, so the demo never breaks.
5. **Check the helpline numbers** in `src/data/resources.ts`. Entries marked `checked: false` (Kosovo DV line `0800 11 112`, North Macedonia SOS `15 315`) must be confirmed or removed. Also confirm Albania's emergency number (set to `112`; police `129`).
6. **Read the Albanian translation** (`src/i18n/sq.ts`) and fix anything that sounds unnatural. Spanish (`es.ts`) is lower priority.
7. **Record the video** using `DEMO_SCRIPT.md` (2–3 min). Upload to YouTube (unlisted is fine).
8. **Take screenshots** (Devpost needs at least one): landing hero, Sprout, an AI result with the urgent banner, Evidence timeline, Radar, a PDF page, and the verifier showing BROKEN.
9. **Fill Devpost** from `DEVPOST.md`: replace the [brackets], add your own "why we built this" in your words, pick the Safety & Accessibility track, and add both team members.

## Good to do

- Change `DEFAULT_CODE_WORD` or the demo passphrase if you like (`src/lib/vault.ts`, `src/lib/demo.ts`).
- Translate the demo case's explanations (`src/lib/demo.ts`) into Albanian if you will demo in Albanian. They are English only now.
- Double-check the statistic (EIU 2021: 38% experienced, 85% witnessed) against the source before quoting it in the video.
- Regenerate the verifier samples right before submitting so their dates are fresh: `npx tsx scripts/make-samples.ts`.
- Run `npm test` and `npm run build` once more after any change.

## About originality

This is a new codebase written for InnovateHER. It reuses ideas you explored before (a disguised app, sealed evidence, a public verifier) and the public root certificates of the timestamp authorities (`public/tsa/`). Nothing else was copied. The user is different (the person targeted, not an organisation), and the AI analysis, escalation radar, encrypted personal vault, reports, helplines and translations are new. If you want to be fully transparent, add one line to the Devpost acknowledgments: "builds on ideas from our earlier project".

## Things only you can decide

- Final name (Shadowbox is a working title) and whether the disguise should be a plant app.
- Which helplines and countries to show by default.
