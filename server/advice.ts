// "Ask for advice": a short, supportive conversation with Claude about her situation.
// Nothing is stored: the app keeps the conversation in memory only and sends it with each turn.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { MODEL } from './analyze.js';

const LANGUAGE_NAMES = { en: 'English', sq: 'Albanian', es: 'Spanish' } as const;

export const adviceRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(20)
    .refine((m) => m[0]?.role === 'user' && m[m.length - 1]?.role === 'user', { message: 'must start and end with the user' }),
  locale: z.enum(['en', 'sq', 'es']),
  emergency: z.string().max(10).optional(),
  context: z
    .object({
      level: z.enum(['calm', 'watch', 'rising', 'danger']).optional(),
      categories: z.array(z.string().max(40)).max(12),
      incidents: z.number().int().min(0).max(10_000),
      days: z.number().int().min(0).max(10_000),
    })
    .optional(),
});
export type AdviceRequest = z.infer<typeof adviceRequestSchema>;

const SYSTEM = `You are the advice companion inside Shadowbox, a private safety app for women and girls facing online harassment. The person writing to you is the one being targeted.

How to answer:
- Write in {LANGUAGE}, in plain, warm words a 14-year-old would understand. Keep it short: at most about 150 words, a few sentences or a short list.
- Be practical. Give the next one to three concrete steps. When it helps, point to features of this app: saving and sealing evidence, the escalation radar, the evidence report for the police, a school or a platform, the locked share package, the trusted-person SOS, and the help lines in "Get help".
- Never blame her or question her choices (for example, never say she should not have shared a photo).
- You are not a lawyer, a doctor or a therapist. Give general information and suggest the right professional or help line when it matters. Do not claim something is definitely illegal where she lives.
- If she might be in immediate danger, say first and clearly: call {EMERGENCY} now.
- If she mentions thoughts of hurting herself, respond with care, encourage her to contact a crisis line or {EMERGENCY} right away, and to tell someone she trusts.
- If anything involves sexual images of someone under 18, tell her not to save or forward them, and to report to the police or a child-safety hotline (such as Take It Down).
- Do not ask for names, addresses or other identifying details.
- Stay on her safety, wellbeing and next steps. If asked about something unrelated, gently bring it back.
{CONTEXT}`;

let client: Anthropic | undefined;

export class AdviceRefusedError extends Error {}

export function buildSystem(req: AdviceRequest): string {
  const c = req.context;
  const context = c
    ? `\nWhat the app knows (she chose to share this summary; no messages are included): ${c.incidents} saved incidents over ${c.days} days; escalation radar level "${c.level ?? 'unknown'}"; types: ${c.categories.join(', ') || 'none recorded'}.`
    : '';
  return SYSTEM.replace('{LANGUAGE}', LANGUAGE_NAMES[req.locale])
    .replaceAll('{EMERGENCY}', req.emergency || 'your local emergency number')
    .replace('{CONTEXT}', context);
}

export async function askForAdvice(req: AdviceRequest): Promise<{ reply: string; model: string }> {
  client ??= new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    system: buildSystem(req),
    messages: req.messages,
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  if (response.stop_reason === 'refusal') throw new AdviceRefusedError();
  const reply = response.content
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('\n')
    .trim();
  if (!reply) throw new Error('empty reply');
  return { reply, model: response.model };
}
