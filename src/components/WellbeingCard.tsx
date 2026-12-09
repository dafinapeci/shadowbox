// "How are you feeling today?": five faces, an optional note, two weeks at a glance.
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { getSecure, setSecure } from '../lib/securePrefs';
import { lastDays, localDay, needsSupport, upsertMood, type MoodEntry } from '../lib/mood';

const FACES = ['😣', '😟', '😐', '🙂', '😊'] as const;
const COLORS = ['#d1352a', '#e0803a', '#c5a312', '#5aa66b', '#2c8a8b'];

export function WellbeingCard({ onHelp }: { onHelp: () => void }) {
  const { t, formatDate } = useI18n();
  const { session } = useVault();
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const today = localDay();
  const todays = moods.find((m) => m.date === today);

  useEffect(() => {
    if (!session) return;
    getSecure<MoodEntry[]>(session, 'petals', []).then((m) => {
      setMoods(m);
      setNote(m.find((x) => x.date === localDay())?.note ?? '');
    });
  }, [session]);

  async function save(mood: MoodEntry['mood'], withNote = note) {
    if (!session) return;
    const next = upsertMood(moods, { date: today, mood, ...(withNote.trim() ? { note: withNote.trim() } : {}) });
    setMoods(next);
    await setSecure(session, 'petals', next);
    setSaved(true);
  }

  const days = lastDays(moods, 14);
  return (
    <section className="card stack" aria-labelledby="mood-h">
      <div>
        <h3 id="mood-h" style={{ margin: 0 }}>{t('mood.title')}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t('mood.help')}</p>
      </div>
      <div className="mood-faces" role="group" aria-labelledby="mood-h">
        {FACES.map((f, i) => (
          <button key={f} type="button" className="mood-face" aria-pressed={todays?.mood === i + 1} onClick={() => save((i + 1) as MoodEntry['mood'])}>
            <span aria-hidden="true">{f}</span>
            <span className="small">{t(`mood.${i + 1}` as 'mood.1')}</span>
          </button>
        ))}
      </div>
      {todays && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); save(todays.mood); }}>
          <label htmlFor="mood-note" className="sr-only">{t('mood.note')}</label>
          <input id="mood-note" type="text" autoComplete="off" value={note} onChange={(e) => { setNote(e.target.value); setSaved(false); }} placeholder={t('mood.note')} style={{ flex: '1 1 240px' }} />
          <button className="btn btn-ghost btn-small">{t('common.save')}</button>
          {saved && <span className="small" role="status" style={{ color: 'var(--ok)' }}>✓ {t('mood.saved')}</span>}
        </form>
      )}
      {moods.length > 0 && (
        <figure style={{ margin: 0 }}>
          <figcaption className="small muted">{t('mood.history')}</figcaption>
          <div className="mood-strip">
            {days.map((d) => (
              <span key={d.date} title={`${formatDate(d.date, false)}: ${d.mood ? t(`mood.${d.mood}` as 'mood.1') : '–'}`}
                style={{ background: d.mood ? COLORS[d.mood - 1] : 'var(--line)', height: d.mood ? 8 + d.mood * 6 : 6 }} />
            ))}
          </div>
          <table className="sr-only"><tbody>{days.filter((d) => d.mood).map((d) => <tr key={d.date}><td>{d.date}</td><td>{t(`mood.${d.mood}` as 'mood.1')}</td></tr>)}</tbody></table>
        </figure>
      )}
      {needsSupport(moods) && (
        <div className="callout callout-plum" role="status">
          <p style={{ margin: '0 0 8px' }}>{t('mood.support')}</p>
          <button className="btn btn-primary btn-small" onClick={onHelp}>{t('mood.talk')}</button>
        </div>
      )}
    </section>
  );
}
