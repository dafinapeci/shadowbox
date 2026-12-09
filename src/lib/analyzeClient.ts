// Gets an explanation: from the AI through our API, or on the device.
import type { Locale, TFunction } from '../i18n';
import { analyzeLocally } from './classifier';
import type { Analysis, Platform } from './types';

export interface AnalyzeInput {
  text?: string;
  image?: { mime: string; dataB64: string };
  platform: Platform;
  kind?: 'message' | 'screenshot' | 'link' | 'note';
  context?: string;
}

export interface AnalyzeOutcome {
  analysis: Analysis;
  /** True when AI was asked for but the device made the explanation instead. */
  fellBack: boolean;
}

export async function getAnalysis(
  input: AnalyzeInput,
  useAi: boolean,
  locale: Locale,
  t: TFunction,
  emergency: string,
): Promise<AnalyzeOutcome> {
  if (useAi) {
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, locale }),
      });
      if (res.ok) {
        const body = (await res.json()) as { analysis: Omit<Analysis, 'source' | 'analyzedAt' | 'locale'>; model: string };
        return { analysis: { ...body.analysis, source: 'ai', model: body.model, analyzedAt: new Date().toISOString(), locale }, fellBack: false };
      }
    } catch {
      // fall through to the on-device explanation
    }
  }
  const local = analyzeLocally([input.text, input.context].filter(Boolean).join('\n'), t, emergency);
  return { analysis: { ...local, source: 'local', analyzedAt: new Date().toISOString(), locale }, fellBack: useAi };
}
