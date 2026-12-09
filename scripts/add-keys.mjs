// Dev helper: inserts new i18n keys after an anchor key in en/sq/es.
// Usage: node scripts/add-keys.mjs <keys.json>   where keys.json = { anchor, en: {...}, sq: {...}, es: {...} }
import { readFileSync, writeFileSync } from 'node:fs';
const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const lang of ['en', 'sq', 'es']) {
  const file = `src/i18n/${lang}.ts`;
  let s = readFileSync(file, 'utf8');
  const missing = Object.keys(spec.en).filter((k) => !(k in spec[lang]));
  if (missing.length) throw new Error(`${lang} is missing ${missing.join(', ')}`);
  const out = Object.entries(spec[lang]).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n');
  const anchor = `\n  '${spec.anchor}':`;
  const at = s.indexOf(anchor);
  if (at < 0) throw new Error(`anchor ${spec.anchor} not found in ${lang}`);
  const lineEnd = s.indexOf('\n', at + 1);
  s = s.slice(0, lineEnd + 1) + out + '\n' + s.slice(lineEnd + 1);
  writeFileSync(file, s);
}
console.log('added', Object.keys(spec.en).length, 'keys');
