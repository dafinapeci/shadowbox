// Reads text aloud with the device's own speech engine (nothing is sent anywhere).
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';

const VOICE_LANG = { en: 'en-GB', sq: 'sq-AL', es: 'es-ES' } as const;

export function ReadAloud({ text }: { text: string }) {
  const { t, locale } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);
  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = VOICE_LANG[locale];
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(locale));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = u.onerror = () => setSpeaking(false);
    synth.speak(u);
    setSpeaking(true);
  }

  return (
    <button type="button" className="btn btn-ghost btn-small" onClick={toggle} aria-pressed={speaking}>
      {speaking ? `■ ${t('result.stopReading')}` : `🔊 ${t('result.readAloud')}`}
    </button>
  );
}
