// GET /api/health — tells the app whether AI analysis is available.
import { hasApiCredentials, MODEL } from '../server/analyze.js';
import { json } from '../server/http.js';

export function GET(): Response {
  return json({ ai: hasApiCredentials(), model: hasApiCredentials() ? MODEL : undefined });
}
