// A fictional demo case so judges and new users can see every feature at once.
// Lena (22, university student) is harassed by an ex-partner who escalates over three weeks.
import type { Locale } from '../i18n';
import { DEMO_TEXT } from './demoText';
import { randomId, sha256Hex } from './crypto';
import { toB64 } from './encoding';
import { fetchTimestamp, makeSeal } from './seal';
import { saveItem, type VaultSession } from './vault';
import type { Analysis, AnalysisCore, CaseAction, EvidenceContent, EvidenceItem, Platform } from './types';
import { link } from './aliases';
import { setSecure, getSecure } from './securePrefs';
import { setSafetyPassphrase } from './vault';
import { localDay, type MoodEntry } from './mood';

/** Opens an empty space when used instead of the demo passphrase. */
export const DEMO_SAFETY_PASSPHRASE = 'just-my-plants';

export const DEMO_PASSPHRASE = 'garden-demo-2026';

interface DemoEntry {
  daysAgo: number;
  hour: number;
  platform: Platform;
  sender: string;
  kind: EvidenceContent['kind'];
  text?: string;
  url?: string;
  screenshot?: { title: string; lines: string[] };
  note?: string;
  analysis: AnalysisCore;
  /** Things she already did, as days ago. */
  actions?: Partial<Record<CaseAction, number>>;
}

const STEPS_BASIC = [
  'Do not reply or argue. That is what the sender wants.',
  'Keep it saved here. It is sealed with the date and time.',
  'Report the account, then block it.',
];

const ENTRIES: DemoEntry[] = [
  {
    daysAgo: 20, hour: 22, platform: 'instagram', sender: '@alex.r_92', kind: 'message',
    text: 'Why are you ignoring me?? Answer me. ANSWER ME',
    actions: { reported_platform: 19, blocked: 19 },
    analysis: {
      isAbusive: true, categories: ['unwanted_contact'], severity: 2, riskFlags: ['repeated_contact'], urgent: false,
      summary: 'The sender is demanding that you reply and is angry that you are not answering.',
      whyItMatters: 'Repeated demands after you stop replying are a common first sign of harassment. Keeping a record now helps later.',
      nextSteps: [...STEPS_BASIC, 'Tell someone you trust what is happening.'],
      platformReportReason: 'Bullying or harassment',
      legalNote: 'Repeated unwanted contact can count as harassment under the law in many countries.',
    },
  },
  {
    daysAgo: 17, hour: 1, platform: 'instagram', sender: '@alex.r_92', kind: 'message',
    text: "You think you're better than me now? You're nothing without me. Pathetic.",
    analysis: {
      isAbusive: true, categories: ['insult', 'coercive_control'], severity: 2, riskFlags: ['repeated_contact'], urgent: false,
      summary: 'The sender is putting you down and saying you are worthless without him.',
      whyItMatters: 'Telling someone they are "nothing" without their partner is a way of controlling them. It is emotional abuse, not your fault.',
      nextSteps: [...STEPS_BASIC, 'Talk to a friend or a support line about how this makes you feel.'],
      platformReportReason: 'Bullying or harassment',
      legalNote: 'Insults alone are not always a crime, but together with other messages they can form a pattern of harassment.',
    },
  },
  {
    daysAgo: 13, hour: 23, platform: 'whatsapp', sender: '+383 4• ••• 117 (unknown number)', kind: 'message',
    text: "You blocked me? Cute. You can't hide from me.",
    actions: { blocked: 13 },
    analysis: {
      isAbusive: true, categories: ['unwanted_contact', 'threat'], severity: 3, riskFlags: ['new_account_or_ban_evasion', 'repeated_contact'], urgent: false,
      summary: 'After you blocked the sender, he contacted you from a new number and said you cannot hide from him.',
      whyItMatters: 'Getting around a block shows the sender will not accept your "no". "You can\'t hide" is meant to scare you.',
      nextSteps: [...STEPS_BASIC, 'Write down that this number appeared after you blocked the first account.'],
      platformReportReason: 'Report contact > Harassment (WhatsApp: Block and report)',
      legalNote: 'Contacting someone again after being blocked can be part of the crime of stalking or harassment in many countries.',
    },
  },
  {
    daysAgo: 10, hour: 19, platform: 'instagram', sender: '@alex.r_92_backup', kind: 'screenshot',
    screenshot: { title: 'Comment on your post', lines: ['alex.r_92_backup', 'everyone should know what kind', 'of girl she really is 🙂 soon'] },
    note: 'Comment under my graduation photo. Many people saw it before I deleted it.',
    analysis: {
      isAbusive: true, categories: ['sexual_harassment', 'threat'], severity: 3, riskFlags: ['new_account_or_ban_evasion'], urgent: false,
      summary: 'A backup account posted a public comment hinting that he will expose you "soon".',
      whyItMatters: 'This is public shaming and a veiled threat. Saying "soon" suggests he is planning something.',
      nextSteps: ['Screenshot and save before deleting comments (done).', 'Report the comment and the account for harassment.', 'Limit who can comment on your posts.', 'Tell someone you trust.'],
      platformReportReason: 'Bullying or harassment > Me',
      legalNote: 'Public humiliation online can be harassment or defamation in many countries.',
    },
  },
  {
    daysAgo: 7, hour: 21, platform: 'instagram', sender: '@alex.r_92_backup', kind: 'message',
    text: "Who was that guy with you at the library today? Don't lie to me. I see everything.",
    analysis: {
      isAbusive: true, categories: ['stalking', 'coercive_control'], severity: 4, riskFlags: ['mentions_location', 'new_account_or_ban_evasion'], urgent: false,
      summary: 'The sender says he saw you at the library today and is questioning who you were with.',
      whyItMatters: 'He is showing that he knows where you go. Watching someone and controlling who they see are serious warning signs.',
      nextSteps: ['Do not reply.', 'Note where you were and who saw you there.', 'Change your routine or go with a friend if you can.', 'Report the account and block it.', 'Talk to a support line about a safety plan.'],
      platformReportReason: 'Bullying or harassment',
      legalNote: 'Following or watching someone can be the crime of stalking in many countries.',
    },
  },
  {
    daysAgo: 5, hour: 12, platform: 'instagram', sender: '@lena.k.private', kind: 'link',
    url: 'https://www.instagram.com/lena.k.private', text: 'Fake profile using my name and my photos, following my classmates.',
    actions: { reported_platform: 4 },
    note: 'Three friends told me they got follow requests from it.',
    analysis: {
      isAbusive: true, categories: ['impersonation'], severity: 4, riskFlags: ['knows_personal_info', 'new_account_or_ban_evasion'], urgent: false,
      summary: 'Someone made a fake profile pretending to be you and is contacting your classmates.',
      whyItMatters: 'Impersonation can damage your reputation and is often used to spread lies or private images.',
      nextSteps: ['Report the profile as "Pretending to be me" (you can report even without an account).', 'Ask friends to report it too.', 'Warn classmates not to accept requests from it.', 'Keep this saved here.'],
      platformReportReason: 'Pretending to be someone > Me',
      legalNote: 'Impersonating someone online is illegal in some countries, and platforms remove these profiles quickly when reported.',
    },
  },
  {
    daysAgo: 3, hour: 23, platform: 'whatsapp', sender: '+383 4• ••• 117 (unknown number)', kind: 'screenshot',
    screenshot: { title: '+383 4• ••• 117', lines: ['I still have the photos you sent me.', 'Unblock me by Friday or your', 'whole faculty sees them.'] },
    actions: { told_someone: 2 },
    analysis: {
      isAbusive: true, categories: ['sextortion', 'image_based_abuse', 'threat'], severity: 5, riskFlags: ['threat_to_share_images', 'demands_or_ultimatum'], urgent: false,
      summary: 'The sender is threatening to share private photos with your faculty unless you unblock him by Friday.',
      whyItMatters: 'This is sextortion: a demand backed by a threat to share intimate images. It is a crime, and giving in almost never makes it stop.',
      nextSteps: ['Do not unblock him, reply or send anything.', 'Use StopNCII.org to stop the photos being shared on major platforms.', 'Report this to the police with your evidence report.', 'Tell someone you trust today.'],
      platformReportReason: 'Report contact > Threatening to share private images',
      legalNote: 'Threatening to share intimate images is a crime in many countries, including across the EU, the UK and most US states.',
    },
  },
  {
    daysAgo: 1, hour: 17, platform: 'whatsapp', sender: '+383 4• ••• 117 (unknown number)', kind: 'message',
    text: "I know you finish class at 6. I'll be waiting outside the faculty. We need to talk.",
    analysis: {
      isAbusive: true, categories: ['stalking', 'threat'], severity: 5, riskFlags: ['mentions_location', 'demands_or_ultimatum'], urgent: true,
      summary: 'The sender knows your class schedule and says he will be waiting for you outside your faculty.',
      whyItMatters: 'He knows where you will be and when. After the threats this week, this is a sign of real danger.',
      nextSteps: ['If you are in danger, call 112 now.', 'Do not leave alone: ask a friend or security to walk with you, or use another exit.', 'Tell faculty security or the police today and show them this evidence.', 'Make a safety plan with a support line.'],
      platformReportReason: 'Report contact > Harassment',
      legalNote: 'Waiting for someone after threatening them can be stalking, a crime in many countries.',
    },
  },
  {
    daysAgo: 6, hour: 19, platform: 'in_person', sender: 'Alex (in person)', kind: 'note',
    text: 'He was waiting outside the library when I left at 19:00 and followed me to the bus stop. My friend Ema saw it.',
    analysis: {
      isAbusive: true, categories: ['stalking'], severity: 4, riskFlags: ['mentions_location'], urgent: false,
      summary: 'Someone you had blocked waited for you outside the library and followed you to the bus stop.',
      whyItMatters: 'Following you in person after online harassment is a serious escalation. It shows he knows your routine.',
      nextSteps: ['Write down who saw it (you did: Ema) and ask her to remember the details.', 'Avoid going alone at that time for a while.', 'Tell university security and consider reporting it to the police.', 'Make a safety plan with a support line.'],
      platformReportReason: 'Not on a platform: report it to the police or campus security',
      legalNote: 'Following someone repeatedly can be the crime of stalking in many countries.',
    },
    actions: { told_someone: 5 },
  },
];

const PLATFORM_LOOK: Partial<Record<Platform, { bar: string; label: string }>> = {
  instagram: { bar: '#c13584', label: 'Instagram' },
  whatsapp: { bar: '#075e54', label: 'WhatsApp' },
};

/** Draws a simple phone chat screenshot. Browser only. */
async function drawScreenshot(platform: Platform, title: string, lines: string[], time: string): Promise<Uint8Array<ArrayBuffer>> {
  const W = 720, H = 560;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const look = PLATFORM_LOOK[platform] ?? { bar: '#444', label: platform };
  ctx.fillStyle = platform === 'whatsapp' ? '#ece5dd' : '#fafafa';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = look.bar;
  ctx.fillRect(0, 0, W, 96);
  ctx.fillStyle = '#fff';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.fillText(look.label, 28, 38);
  ctx.font = '500 30px Inter, system-ui, sans-serif';
  ctx.fillText(title, 28, 78);
  ctx.font = '400 30px Inter, system-ui, sans-serif';
  const pad = 22, lh = 42;
  const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
  const bh = lines.length * lh + pad * 2 + 24;
  const bx = 28, by = 140;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(bx, by, Math.min(bw, W - 56), bh, 22);
  ctx.fill();
  ctx.strokeStyle = '#dddddd';
  ctx.stroke();
  ctx.fillStyle = '#111';
  lines.forEach((l, i) => ctx.fillText(l, bx + pad, by + pad + 30 + i * lh));
  ctx.fillStyle = '#888';
  ctx.font = '400 20px Inter, system-ui, sans-serif';
  ctx.fillText(time, bx + pad, by + bh - 16);
  const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function loadDemoCase(
  session: VaultSession,
  existing: EvidenceItem[],
  locale: Locale,
  onProgress?: (n: number, total: number) => void,
  /** A brand-new demo vault: also add mood history and a safety passphrase. */
  fresh = false,
): Promise<void> {
  const now = Date.now();
  let previous = [...existing].sort((a, b) => a.seal.record.index - b.seal.record.index).pop()?.seal;
  const saved: EvidenceItem[] = [];
  const total = ENTRIES.length * 2;
  let step = 0;

  for (const [n, e] of ENTRIES.entries()) {
    const translated = locale === 'en' ? undefined : DEMO_TEXT[locale][n];
    const when = new Date(now - e.daysAgo * 86_400_000);
    when.setHours(e.hour, (e.daysAgo * 7) % 60, 0, 0);
    let file: EvidenceItem['file'];
    let fileHash: string | undefined;
    if (e.screenshot) {
      const time = when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const bytes = await drawScreenshot(e.platform, e.screenshot.title, e.screenshot.lines, time);
      fileHash = await sha256Hex(bytes);
      file = { name: `screenshot-${when.toISOString().slice(0, 10)}.png`, mime: 'image/png', dataB64: toB64(bytes) };
    }
    const content: EvidenceContent = {
      kind: e.kind,
      platform: e.platform,
      occurredAt: when.toISOString(),
      sender: e.sender,
      ...(e.text ? { text: e.text } : {}),
      ...(e.url ? { url: e.url } : {}),
      ...(fileHash ? { fileHash } : {}),
    };
    const seal = await makeSeal(content, previous, session.privateJwk);
    previous = seal;
    const analysis: Analysis = { ...e.analysis, ...translated, source: 'demo', analyzedAt: new Date().toISOString(), locale };
    const actions = e.actions ? Object.fromEntries(Object.entries(e.actions).map(([k, d]) => [k, new Date(now - d! * 86_400_000).toISOString()])) : undefined;
    const item: EvidenceItem = { id: randomId(), content, seal, analysis, ...(file ? { file } : {}), ...(e.note ? { note: e.note } : {}), ...(actions ? { actions } : {}) };
    await saveItem(session, item);
    saved.push(item);
    onProgress?.(++step, total);
  }

  // The accounts all belong to the same person.
  const aliases = await getSecure<Record<string, string>>(session, 'roots', {});
  await setSecure(session, 'roots', link(aliases, ['@alex.r_92', '@alex.r_92_backup', '+383 4• ••• 117 (unknown number)', 'Alex (in person)'], 'Alex (ex)'));

  // Timestamps after sealing, in parallel, so a slow network never blocks the demo for long.
  await Promise.all(
    saved.map(async (item) => {
      const ts = await fetchTimestamp(item.seal.sealHash);
      if (ts) await saveItem(session, { ...item, seal: { ...item.seal, timestamp: ts } });
      onProgress?.(++step, total);
    }),
  );

  if (fresh) {
    // Two weeks of check-ins that get harder, without today's, so she can try it.
    const moods: MoodEntry['mood'][] = [4, 4, 3, 4, 3, 3, 2, 3, 2, 2, 1, 2];
    const entries: MoodEntry[] = moods.map((mood, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (moods.length - i));
      return { date: localDay(d), mood };
    });
    await setSecure(session, 'petals', entries);
    await setSafetyPassphrase(DEMO_SAFETY_PASSPHRASE);
  }
}
