import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/lib/canonical';
import { generateSigningKey, sha256Hex } from '../src/lib/crypto';
import { toB64, utf8 } from '../src/lib/encoding';
import { makeSeal } from '../src/lib/seal';
import { buildBundle, matchFile, verifyBundle } from '../src/lib/bundle';
import { analyzeLocally } from '../src/lib/classifier';
import { computeRadar } from '../src/lib/radar';
import { translate } from '../src/i18n';
import { createVault, listItems, saveItem, unlockVault, WrongPassphraseError, isCodeWord, setCodeWord } from '../src/lib/vault';
import type { Analysis, EvidenceContent, EvidenceItem } from '../src/lib/types';

const t = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('en', k, p);

async function chain(n: number, withFile = false) {
  const { privateJwk, publicJwk } = await generateSigningKey();
  const items: EvidenceItem[] = [];
  for (let i = 0; i < n; i++) {
    const fileBytes = utf8(`fake screenshot ${i}`);
    const content: EvidenceContent = {
      kind: withFile ? 'screenshot' : 'message',
      platform: 'instagram',
      occurredAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
      sender: '@someone',
      text: `message ${i}`,
      ...(withFile ? { fileHash: await sha256Hex(fileBytes) } : {}),
    };
    const seal = await makeSeal(content, items[i - 1]?.seal, privateJwk);
    items.push({ id: String(i), content, seal, ...(withFile ? { file: { name: `s${i}.png`, mime: 'image/png', dataB64: toB64(fileBytes) } } : {}) });
  }
  return { items, publicJwk };
}

describe('canonical JSON', () => {
  it('sorts keys and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: [2, 'x'] } })).toBe('{"a":{"c":[2,"x"]},"b":1}');
  });
});

describe('sealing and verification', () => {
  it('reports an untouched bundle as intact apart from missing timestamps', async () => {
    const { items, publicJwk } = await chain(3, true);
    const bundle = await buildBundle(items, publicJwk, true);
    const report = await verifyBundle(JSON.parse(JSON.stringify(bundle)), []);
    expect(report.ok).toBe(true);
    expect(report.items.map((i) => [i.content, i.file, i.seal, i.signature, i.chain])).toEqual(
      Array(3).fill(['pass', 'pass', 'pass', 'pass', 'pass']),
    );
    expect(report.items.every((i) => i.timestamp === 'warn')).toBe(true);
  });

  it('marks edited text, a removed item and a forged signature', async () => {
    const { items, publicJwk } = await chain(4);
    const bundle = JSON.parse(JSON.stringify(await buildBundle(items, publicJwk, true)));

    const edited = structuredClone(bundle);
    edited.items[1].content.text = 'something else';
    const r1 = await verifyBundle(edited, []);
    expect(r1.ok).toBe(false);
    expect(r1.items[1]!.content).toBe('fail');
    expect(r1.items[0]!.content).toBe('pass');

    const removed = structuredClone(bundle);
    removed.items.splice(1, 1);
    const r2 = await verifyBundle(removed, []);
    expect(r2.items[1]!.chain).toBe('fail');
    expect(r2.items[1]!.problems).toContain('verify.problem.gap');

    const reSealed = structuredClone(bundle);
    reSealed.items[2].record.savedAt = '2020-01-01T00:00:00.000Z';
    const r3 = await verifyBundle(reSealed, []);
    expect(r3.items[2]!.seal).toBe('fail');
    expect(r3.items[2]!.signature).toBe('fail');
  });

  it('works with fingerprints only and matches original files', async () => {
    const { items, publicJwk } = await chain(2, true);
    const slim = await buildBundle(items, publicJwk, false);
    expect(slim.items[0]!.content).toBeUndefined();
    expect((await verifyBundle(slim, [])).ok).toBe(true);
    const full = await buildBundle(items, publicJwk, true);
    expect(await matchFile(full, utf8('fake screenshot 1'))).toBe(1);
    expect(await matchFile(full, utf8('fake screenshot 1 edited'))).toBeUndefined();
  });

  it('rejects files that are not bundles', async () => {
    const r = await verifyBundle({ hello: 'world' }, []);
    expect(r.formatOk).toBe(false);
  });
});

describe('on-device classifier', () => {
  it('finds threats and location in English, Albanian and Spanish', () => {
    const en = analyzeLocally('I know where you live. You will regret this, watch your back', t, '112');
    expect(en.categories).toEqual(expect.arrayContaining(['stalking', 'threat']));
    expect(en.riskFlags).toContain('mentions_location');
    expect(en.urgent).toBe(true);
    const sq = analyzeLocally('E di ku jeton. Do të të vras', t, '112');
    expect(sq.riskFlags).toEqual(expect.arrayContaining(['mentions_location', 'threat_to_life']));
    expect(sq.severity).toBe(5);
    const es = analyzeLocally('Si no me pagas, todos verán tus fotos', t, '112');
    expect(es.categories).toEqual(expect.arrayContaining(['sextortion', 'image_based_abuse']));
  });

  it('does not flag an ordinary message', () => {
    const r = analyzeLocally('See you at the library at 5?', t, '112');
    expect(r.isAbusive).toBe(false);
    expect(r.severity).toBe(0);
  });
});

describe('escalation radar', () => {
  const now = new Date(Date.UTC(2026, 11, 8));
  const mk = (daysAgo: number, severity: number, flags: Analysis['riskFlags'] = [], cats: Analysis['categories'] = ['insult'], sender = '@a'): EvidenceItem => ({
    id: String(daysAgo),
    content: { kind: 'message', platform: 'instagram', occurredAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(), sender },
    seal: { record: { v: 1, index: 0, savedAt: '', contentHash: '', prev: '' }, sealHash: '', signature: '' },
    analysis: { isAbusive: true, categories: cats, severity, riskFlags: flags, urgent: false, summary: '', whyItMatters: '', nextSteps: [], platformReportReason: '', legalNote: '', source: 'local', analyzedAt: '', locale: 'en' },
  });

  it('needs two incidents', () => {
    expect(computeRadar([mk(1, 2)], now).enough).toBe(false);
  });

  it('stays calm for a couple of old insults', () => {
    expect(computeRadar([mk(40, 2), mk(30, 2)], now).level).toBe('calm');
  });

  it('rises when incidents get more frequent and more serious', () => {
    const r = computeRadar([mk(20, 2), mk(12, 2), mk(6, 3), mk(4, 3, ['new_account_or_ban_evasion'], ['unwanted_contact'], '@b'), mk(2, 4, ['threat_to_share_images'], ['image_based_abuse'])], now);
    expect(['rising', 'danger']).toContain(r.level);
    expect(r.reasons.map((x) => x.key)).toEqual(expect.arrayContaining(['radar.reason.severityRising', 'radar.reason.highSeverity']));
  });

  it('is danger when there is a threat to life', () => {
    expect(computeRadar([mk(3, 2), mk(1, 5, ['threat_to_life'], ['threat'])], now).level).toBe('danger');
  });
});

describe('vault', () => {
  it('encrypts, unlocks and rejects a wrong passphrase', async () => {
    const s = await createVault('correct horse battery', { iterations: 1000 });
    const { items } = await chain(1);
    await saveItem(s, items[0]!);
    const again = await unlockVault('correct horse battery', 1000);
    expect((await listItems(again))[0]!.content.text).toBe('message 0');
    await expect(unlockVault('wrong passphrase', 1000)).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('accepts the default code word until one is set', async () => {
    expect(await isCodeWord('  Moonflower ')).toBe(true);
    await setCodeWord('Fern');
    expect(await isCodeWord('moonflower')).toBe(false);
    expect(await isCodeWord('fern')).toBe(true);
  });
});

describe('on-device classifier: harder cases', () => {
  it('detects image blackmail with a deadline as sextortion', () => {
    const r = analyzeLocally('I still have the photos you sent me. Unblock me by Friday or your whole faculty sees them.', t, '112');
    expect(r.categories).toEqual(expect.arrayContaining(['image_based_abuse', 'sextortion']));
    expect(r.riskFlags).toEqual(expect.arrayContaining(['threat_to_share_images', 'demands_or_ultimatum']));
    expect(r.severity).toBe(5);
  });
  it('treats waiting outside her faculty as urgent stalking', () => {
    const r = analyzeLocally("I know you finish class at 6. I'll be waiting outside the faculty.", t, '112');
    expect(r.categories).toContain('stalking');
    expect(r.urgent).toBe(true);
  });
  it('does not call a plain deadline sextortion', () => {
    const r = analyzeLocally('Answer me by tomorrow', t, '112');
    expect(r.categories).not.toContain('sextortion');
  });
  it('works in Albanian', () => {
    const r = analyzeLocally('I kam ende fotot. Më zhblloko deri të premten.', t, '112');
    expect(r.categories).toContain('sextortion');
  });
});

describe('report statement', () => {
  it('lists the facts and the evidence fingerprint', async () => {
    const { buildStatement } = await import('../src/lib/statement');
    const { items } = await chain(1);
    const item = { ...items[0]!, analysis: { ...analyzeLocally('I know where you live', t, '112'), source: 'local' as const, analyzedAt: '', locale: 'en' } };
    const s = buildStatement(item, t, (iso) => iso.slice(0, 10));
    expect(s).toContain('Platform: Instagram');
    expect(s).toContain('Account: @someone');
    expect(s).toContain('Message: "message 0"');
    expect(s).toContain(item.seal.sealHash.slice(0, 16));
    expect(s).toContain('Stalking');
  });
});

describe('evidence filters', () => {
  it('searches text and accounts, ignores accents, filters severity and sorts', async () => {
    const { filterEvidence, NO_FILTER } = await import('../src/lib/filter');
    const { items } = await chain(3);
    items[0]!.content.text = 'Të pashë sot';
    items[2]!.analysis = { ...analyzeLocally('I will kill you', t, '112'), source: 'local', analyzedAt: '', locale: 'en' };
    expect(filterEvidence(items, { ...NO_FILTER, query: 'te pashe' }).map((i) => i.id)).toEqual(['0']);
    expect(filterEvidence(items, { ...NO_FILTER, query: '@SOMEONE' })).toHaveLength(3);
    expect(filterEvidence(items, { ...NO_FILTER, seriousOnly: true }).map((i) => i.id)).toEqual(['2']);
    expect(filterEvidence(items, { ...NO_FILTER, newestFirst: true }).map((i) => i.id)).toEqual(['2', '1', '0']);
    expect(filterEvidence(items, { ...NO_FILTER, platform: 'whatsapp' })).toEqual([]);
  });
});

describe('demo translations', () => {
  it('has an Albanian and a Spanish explanation for every demo item', async () => {
    const { DEMO_TEXT } = await import('../src/lib/demoText');
    expect(DEMO_TEXT.sq).toHaveLength(9);
    expect(DEMO_TEXT.es).toHaveLength(9);
    for (const d of [...DEMO_TEXT.sq, ...DEMO_TEXT.es]) expect(d.nextSteps.length).toBeGreaterThanOrEqual(3);
  });
});

describe('offline incident notes', () => {
  it('recognises stalking told in her own words', () => {
    expect(analyzeLocally('He waited outside my building at 9 pm and followed me to the bus stop.', t, '112').categories).toContain('stalking');
    expect(analyzeLocally('Më priti jashtë pallatit dhe më ndoqi.', t, '112').categories).toContain('stalking');
    expect(analyzeLocally('Me siguió hasta mi casa.', t, '112').categories).toContain('stalking');
  });
});

describe('SOS links', () => {
  it('needs a trusted number with enough digits, not just enough characters', async () => {
    const { hasEnoughDigits } = await import('../src/lib/contact');
    for (const bad of ['', '+++++', 'abcdef', '+38 (0)-', '12 34']) expect(hasEnoughDigits(bad), bad).toBe(false);
    for (const good of ['+383 44 123 456', '12345']) expect(hasEnoughDigits(good), good).toBe(true);
  });

  it('builds SMS and WhatsApp links with the location', async () => {
    const { smsLink, whatsappLink, sosMessage, dialable } = await import('../src/lib/contact');
    expect(dialable('+383 44 123-456')).toBe('+38344123456');
    const body = sosMessage('I need help. I am here:', { lat: 42.66291, lng: 21.16551 });
    expect(body).toBe('I need help. I am here: https://maps.google.com/?q=42.66291,21.16551');
    expect(smsLink('+383 44 123 456', 'hi there')).toBe('sms:+38344123456?body=hi%20there');
    expect(whatsappLink('+383 44 123 456', 'hi')).toBe('https://wa.me/38344123456?text=hi');
  });
});

describe('share package', () => {
  it('opens only with the right code, ignoring case and dashes', async () => {
    const s = await import('../src/lib/share');
    const { items, publicJwk } = await chain(2);
    const bundle = await buildBundle(items, publicJwk, true);
    const code = s.generateShareCode();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const pkg = JSON.parse(JSON.stringify(await s.createSharePackage(bundle, code, 1000)));
    expect(s.isSharePackage(pkg)).toBe(true);
    expect(JSON.stringify(pkg)).not.toContain('message 0');
    const opened = await s.openSharePackage(pkg, code.toLowerCase().replace(/-/g, ' '));
    expect((await verifyBundle(opened, [])).ok).toBe(true);
    await expect(s.openSharePackage(pkg, 'AAAA-BBBB-CCCC')).rejects.toBeInstanceOf(s.WrongShareCodeError);
  });
});

describe('timestamp cover', () => {
  it('a timestamp on the newest item covers earlier items in the chain', async () => {
    const { timestampCover } = await import('../src/lib/coverage');
    const { items } = await chain(4);
    items[2]!.seal.timestamp = { tsa: 'x', token: 't', genTime: '2026-12-09T00:00:00.000Z' };
    const cover = timestampCover(items);
    expect([...cover.keys()]).toEqual(['1', '0']);
    expect(cover.get('0')!.index).toBe(2);
    expect(cover.has('3')).toBe(false); // newer than the timestamp: not covered
  });
});

describe('radar: time of day', () => {
  it('finds a late-night window, wrapping past midnight', async () => {
    const { timeOfDay } = await import('../src/lib/radar');
    const at = (h: number) => ({ content: { occurredAt: new Date(2026, 11, 5, h, 10).toISOString() } }) as EvidenceItem;
    const r = timeOfDay([at(23), at(0), at(1), at(23), at(14)]);
    expect(r.hours[23]).toBe(2);
    expect(r.peak).toEqual({ from: 22, to: 2, share: 0.8 });
    expect(timeOfDay([at(1), at(7), at(13), at(19)]).peak).toBeUndefined();
  });
});

describe('wellbeing check-in', () => {
  it('keeps one entry per day and suggests support after several hard days', async () => {
    const { upsertMood, needsSupport, lastDays } = await import('../src/lib/mood');
    let list = upsertMood([], { date: '2026-12-05', mood: 4 });
    list = upsertMood(list, { date: '2026-12-06', mood: 2 });
    list = upsertMood(list, { date: '2026-12-06', mood: 1 });
    expect(list).toHaveLength(2);
    expect(needsSupport(list)).toBe(false);
    list = upsertMood(list, { date: '2026-12-07', mood: 2 });
    list = upsertMood(list, { date: '2026-12-08', mood: 1 });
    expect(needsSupport(list)).toBe(true);
    const days = lastDays(list, 3, new Date(2026, 11, 8, 12));
    expect(days.map((d) => d.mood)).toEqual([1, 2, 1]);
  });
});

describe('linked accounts', () => {
  it('groups accounts into one person and the radar flags it', async () => {
    const { link, people } = await import('../src/lib/aliases');
    const aliases = link({}, ['@alex.r_92', '@alex.r_92_backup'], 'Alex');
    const groups = people(['@alex.r_92', '@ALEX.r_92_backup ', '+383 44', '@alex.r_92'], aliases);
    expect(groups[0]).toEqual({ person: 'Alex', accounts: ['@alex.r_92', '@ALEX.r_92_backup'], count: 3 });
    const now = new Date(Date.UTC(2026, 11, 8));
    const mk = (days: number, sender: string): EvidenceItem => ({
      id: sender + days,
      content: { kind: 'message', platform: 'instagram', occurredAt: new Date(now.getTime() - days * 86_400_000).toISOString(), sender },
      seal: { record: { v: 1, index: 0, savedAt: '', contentHash: '', prev: '' }, sealHash: '', signature: '' },
      analysis: { isAbusive: true, categories: ['insult'], severity: 2, riskFlags: [], urgent: false, summary: '', whyItMatters: '', nextSteps: [], platformReportReason: '', legalNote: '', source: 'local', analyzedAt: '', locale: 'en' },
    });
    const items = [mk(5, '@alex.r_92'), mk(2, '@alex.r_92_backup')];
    expect(computeRadar(items, now).reasons.map((r) => r.key)).not.toContain('radar.reason.samePerson');
    expect(computeRadar(items, now, aliases).reasons.map((r) => r.key)).toContain('radar.reason.samePerson');
  });
});

describe('shake to leave', () => {
  it('needs two strong shakes close together, not one jolt or normal movement', async () => {
    const { shakeDetector } = await import('../src/lib/shake');
    const d = shakeDetector();
    expect(d({ x: 2, y: 9.8, z: 1, t: 0 })).toBe(false); // holding the phone
    expect(d({ x: 30, y: 10, z: 5, t: 100 })).toBe(false); // first shake
    expect(d({ x: 31, y: 10, z: 5, t: 150 })).toBe(false); // same jolt
    expect(d({ x: -29, y: 12, z: 4, t: 500 })).toBe(true); // second shake
    const slow = shakeDetector();
    expect(slow({ x: 30, y: 10, z: 5, t: 0 })).toBe(false);
    expect(slow({ x: 30, y: 10, z: 5, t: 2000 })).toBe(false); // too far apart
  });
});

describe('report item selection', () => {
  it('exports unselected items as fingerprints only and the chain still verifies', async () => {
    const { items, publicJwk } = await chain(4);
    const bundle = JSON.parse(JSON.stringify(await buildBundle(items, publicJwk, true, new Set(['1', '3']))));
    expect(bundle.items.map((i: { content?: unknown }) => !!i.content)).toEqual([false, true, false, true]);
    const r = await verifyBundle(bundle, []);
    expect(r.ok).toBe(true);
    expect(r.items.map((i) => i.chain)).toEqual(['pass', 'pass', 'pass', 'pass']);
    expect(r.items[0]!.content).toBe('skip');
  });
});

describe('on-device classifier: controlling and threatening phrases', () => {
  it('catches possessive, "I will find you" and weapon emoji in three languages', () => {
    expect(analyzeLocally("You're mine. If I can't have you no one will.", t, '112').categories).toContain('coercive_control');
    expect(analyzeLocally("I'll find you wherever you go", t, '112').categories).toContain('threat');
    expect(analyzeLocally('Do të të gjej kudo që të shkosh', t, '112').categories).toContain('threat');
    expect(analyzeLocally('Te voy a arruinar la vida', t, '112').severity).toBeGreaterThanOrEqual(4);
    const knife = analyzeLocally('see you tomorrow 🔪', t, '112');
    expect(knife.riskFlags).toContain('mentions_weapon');
    expect(knife.urgent).toBe(true);
  });
  it('still leaves ordinary messages alone', () => {
    for (const msg of ['Can you send me the notes from class?', 'I found your keys at the library', 'Happy birthday! 🎉', 'Do të vij nesër në mësim', 'Nos vemos en la biblioteca']) {
      expect(analyzeLocally(msg, t, '112').isAbusive).toBe(false);
    }
  });
});

describe('PDF text', () => {
  it('keeps characters the PDF font can show, including bullets and Albanian letters', async () => {
    const { pdfSafe } = await import('../src/lib/report');
    expect(pdfSafe('+383 4• ••• 117')).toBe('+383 4• ••• 117');
    expect(pdfSafe('Çfarë ndodhi? Ëndërr. Señal €5')).toBe('Çfarë ndodhi? Ëndërr. Señal €5');
    expect(pdfSafe('“quoted” — dash…')).toBe('"quoted" - dash...');
    expect(pdfSafe('emoji 🔪 here')).toBe('emoji ? here');
  });
});

describe('help lines', () => {
  it('shows only confirmed numbers, and every country keeps its emergency number', async () => {
    const { COUNTRIES } = await import('../src/data/resources');
    expect(COUNTRIES.filter((c) => c.code !== 'OTHER')).toHaveLength(11);
    for (const c of COUNTRIES) {
      expect(c.emergency).toMatch(/\d/);
      for (const r of c.resources) expect(r.checked, `${c.name}: ${r.name}`).toBe(true);
    }
  });
});
