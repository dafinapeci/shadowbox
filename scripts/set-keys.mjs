// Dev helper: replaces the text of existing i18n keys in en/sq/es.
// Usage: node scripts/set-keys.mjs <keys.json>   where keys.json = { en: {...}, sq: {...}, es: {...} }
import { readFileSync, writeFileSync } from 'node:fs';
const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const lang of ['en', 'sq', 'es']) {
  const file = `src/i18n/${lang}.ts`;
  const lines = readFileSync(file, 'utf8').split('\n');
  for (const [key, value] of Object.entries(spec[lang] ?? {})) {
    const i = lines.findIndex((l) => l.startsWith(`  '${key}':`));
    if (i < 0) throw new Error(`${lang}: ${key} not found`);
    lines[i] = `  '${key}': ${JSON.stringify(value)},`;
  }
  writeFileSync(file, lines.join('\n'));
}
console.log('updated', Object.keys(spec.en).length, 'keys');
