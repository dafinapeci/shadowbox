// Dev helper: renders a sample PDF report from the verifier sample to check the layout.
// Run: npx tsx scripts/render-report.ts <out.pdf>
import { readFileSync, writeFileSync } from 'node:fs';
import { buildReportPdf } from '../src/lib/report.js';
import { translate } from '../src/i18n/index.js';
import { analyzeLocally } from '../src/lib/classifier.js';
import type { Bundle } from '../src/lib/bundle.js';
import type { EvidenceItem } from '../src/lib/types.js';

const locale = (process.argv[3] ?? 'en') as 'en' | 'sq' | 'es';
const t = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate(locale, k, p);
const bundle = JSON.parse(readFileSync('public/samples/intact.json', 'utf8')) as Bundle;
const items: EvidenceItem[] = bundle.items.map((b, i) => ({
  id: String(i),
  content: b.content!,
  seal: { record: b.record, sealHash: b.sealHash, signature: b.signature, timestamp: b.timestamp },
  analysis: { ...analyzeLocally(b.content!.text ?? '', t, '112'), source: 'local', analyzedAt: '', locale },
  ...(i === 1 ? { note: 'Second account after I blocked the first one.' } : {}),
}));
const bytes = await buildReportPdf(items, {
  audience: 'police', name: '', includeContent: true, verifyUrl: 'https://shadowbox.example/verify', keyFingerprint: bundle.keyFingerprint, t,
  formatDate: (iso, withTime = true) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }),
});
writeFileSync(process.argv[2] ?? 'report.pdf', bytes);
console.log('wrote', bytes.length, 'bytes');
