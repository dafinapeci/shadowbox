// POST /api/analyze — Vercel function. Body: AnalyzeRequest. Reply: { analysis, model } or { error }.
import Anthropic from '@anthropic-ai/sdk';
import { AnalysisRefusedError, analyzeRequestSchema, analyzeWithClaude, hasApiCredentials } from '../server/analyze.js';
import { json, rateLimited } from '../server/http.js';

export async function POST(request: Request): Promise<Response> {
  if (rateLimited(request, 20)) return json({ error: 'rate_limited' }, 429);
  if (!hasApiCredentials()) return json({ error: 'not_configured' }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const parsed = analyzeRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: 'bad_request' }, 400);

  try {
    return json(await analyzeWithClaude(parsed.data));
  } catch (e) {
    if (e instanceof AnalysisRefusedError) return json({ error: 'refused' }, 422);
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 503);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'not_configured' }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: 'upstream', status: e.status }, 502);
    // Never log the content itself.
    console.error('analyze failed:', e instanceof Error ? e.name : 'unknown');
    return json({ error: 'failed' }, 500);
  }
}
