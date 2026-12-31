// The disguise: a real, working plant-watering tracker.
// Adding a plant named with the code word opens the vault instead.
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n, LOCALES, type Locale } from '../i18n';
import { deletePlant, getPref, isCodeWord, listPlants, prepareStorage, putPlant, setPref, type Plant } from '../lib/vault';
import { randomId } from '../lib/crypto';
import { useVault } from '../state/vault';

const ICONS = ['🪴', '🌿', '🌵', '🌱', '🌸', '🌻', '🌷', '🍀'];
const ICON_NAMES = ['Potted plant', 'Herb', 'Cactus', 'Seedling', 'Blossom', 'Sunflower', 'Tulip', 'Clover'];
const DAY = 86_400_000;

function daysUntil(p: Plant): number {
  const next = new Date(p.lastWatered).getTime() + p.everyDays * DAY;
  return Math.ceil((next - Date.now()) / DAY);
}

const SEED: Array<Pick<Plant, 'name' | 'icon' | 'everyDays'> & { ago: number }> = [
  { name: 'Monstera', icon: '🪴', everyDays: 7, ago: 5 },
  { name: 'Aloe vera', icon: '🌵', everyDays: 14, ago: 3 },
  { name: 'Basil', icon: '🌿', everyDays: 2, ago: 2 },
];

// Runs once per page load, even when React mounts the component twice.
let seeding: Promise<void> | undefined;
function seedOnce(): Promise<void> {
  seeding ??= (async () => {
    if (await getPref('seeded')) return;
    await setPref('seeded', true);
    const now = Date.now();
    for (const s of SEED) {
      await putPlant({
        id: randomId(), name: s.name, icon: s.icon, everyDays: s.everyDays,
        lastWatered: new Date(now - s.ago * DAY).toISOString(), createdAt: new Date(now - (10 - s.ago) * DAY).toISOString(),
      });
    }
  })();
  return seeding;
}

export function Sprout() {
  const { t, locale, setLocale } = useI18n();
  const { setScreen } = useVault();
  const [plants, setPlants] = useState<Plant[]>([]);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(ICONS[0]!);
  const [every, setEvery] = useState(7);
  const [tip] = useState(() => 1 + Math.floor(Math.random() * 4));

  async function reload() {
    setPlants(await listPlants());
  }

  useEffect(() => {
    seedOnce().then(reload);
    // In the background. If it fails, for example on a full disk, unlocking tries again and says so.
    prepareStorage().catch(() => {});
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (await isCodeWord(trimmed)) {
      setName('');
      setScreen('unlock');
      return;
    }
    await putPlant({ id: randomId(), name: trimmed, icon, everyDays: Math.max(1, every), lastWatered: new Date().toISOString(), createdAt: new Date().toISOString() });
    setName('');
    await reload();
  }

  async function water(p: Plant) {
    await putPlant({ ...p, lastWatered: new Date().toISOString() });
    await reload();
  }

  const happy = plants.filter((p) => daysUntil(p) >= 0).length;

  return (
    <div className="sprout">
      <header>
        <div className="wrap">
          <span className="logo" aria-hidden="true">🌱</span>
          <span className="logo">{t('sprout.name')}</span>
          <span style={{ flex: 1 }} />
          <label className="sr-only" htmlFor="sprout-lang">{t('common.language')}</label>
          <select id="sprout-lang" className="lang-select" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </header>
      <main className="wrap stack" style={{ padding: '24px 20px 60px' }}>
        <div>
          <h1 style={{ color: '#1d3b24' }}>{t('sprout.tagline')}</h1>
          {plants.length > 0 && <p className="tagline">{t('sprout.healthy', { n: happy, total: plants.length })}</p>}
        </div>

        {plants.length === 0 ? (
          <p>{t('sprout.empty')}</p>
        ) : (
          <ul className="plants" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {plants.map((p) => {
              const d = daysUntil(p);
              const filled = Math.max(0, Math.min(5, Math.round((d / p.everyDays) * 5)));
              return (
                <li key={p.id} className="card plant">
                  <button className="remove" aria-label={t('sprout.remove', { name: p.name })} onClick={async () => { await deletePlant(p.id); await reload(); }}>×</button>
                  <div className="pot" aria-hidden="true">{p.icon}</div>
                  <h3>{p.name}</h3>
                  <div className="drops" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < filled ? 'full' : ''} />)}</div>
                  <div className={`due ${d < 0 ? 'overdue' : ''}`}>
                    {d < 0 ? t('sprout.overdue', { n: -d }) : d === 0 ? t('sprout.waterToday') : d === 1 ? t('sprout.waterTomorrow') : t('sprout.waterIn', { n: d })}
                  </div>
                  <button className="btn btn-primary btn-small" onClick={() => water(p)}>💧 {t('sprout.water')}</button>
                </li>
              );
            })}
          </ul>
        )}

        <form className="card stack" onSubmit={add} aria-labelledby="add-plant">
          <h2 id="add-plant" style={{ fontSize: '1.2rem' }}>{t('sprout.add')}</h2>
          <div className="field">
            <label htmlFor="plant-name">{t('sprout.plantName')}</label>
            <input id="plant-name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoCapitalize="words" spellCheck={false} />
          </div>
          <fieldset className="icon-pick" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="sr-only">Icon</legend>
            {ICONS.map((i, idx) => (
              <label key={i}>
                <input type="radio" name="icon" value={i} aria-label={ICON_NAMES[idx]} checked={icon === i} onChange={() => setIcon(i)} />
                <span aria-hidden="true">{i}</span>
              </label>
            ))}
          </fieldset>
          <div className="row">
            <label htmlFor="plant-every">{t('sprout.every')}</label>
            <input id="plant-every" type="number" min={1} max={60} value={every} onChange={(e) => setEvery(Number(e.target.value))} style={{ width: 90 }} />
            <span>{t('sprout.days')}</span>
          </div>
          <div><button className="btn btn-primary" type="submit">{t('sprout.addButton')}</button></div>
        </form>

        <aside className="tip">
          <strong>🌤 {t('sprout.tipTitle')}</strong>
          <p style={{ margin: '4px 0 0' }}>{t(`sprout.tip${tip}` as 'sprout.tip1')}</p>
        </aside>
      </main>
    </div>
  );
}
