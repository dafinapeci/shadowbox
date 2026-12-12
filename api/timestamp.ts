// POST /api/timestamp — Vercel function. Body: { hash }. Reply: { tsa, token, genTime }.
// Only a SHA-256 fingerprint is sent; the evidence itself never reaches the server.
import { json, rateLimited } from '../server/http.js';
import { requestTimestamp } from '../server/tsa.js';

export async function POST(request: Request): Promise<Response> {
  if (rateLimited(request, 60)) return json({ error: 'rate_limited' }, 429);
  let hash: unknown;
  try {
    hash = ((await request.json()) as { hash?: unknown }).hash;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return json({ error: 'bad_request' }, 400);
  try {
    return json(await requestTimestamp(hash));
  } catch {
    return json({ error: 'tsa_unavailable' }, 502);
  }
}
