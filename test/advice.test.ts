// The Claude call is mocked: this checks our request and response handling, not the model.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error { status = 500; }
  class RateLimitError extends APIError {}
  class AuthenticationError extends APIError {}
  class Anthropic {
    static APIError = APIError;
    static RateLimitError = RateLimitError;
    static AuthenticationError = AuthenticationError;
    beta = { messages: { create } };
  }
  return { default: Anthropic };
});

const call = async (body: unknown) => {
  const { POST } = await import('../server/routes/advice');
  return POST(new Request('http://x/api/advice', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': String(Math.random()) } }));
};

describe('POST /api/advice', () => {
  beforeEach(() => {
    create.mockReset();
    process.env.ANTHROPIC_API_KEY = 'test-key';
  });

  it('answers in her language with her emergency number and the summary she chose to share', async () => {
    create.mockResolvedValue({ stop_reason: 'end_turn', model: 'm', content: [{ type: 'text', text: 'Ruaje fillimisht.' }] });
    const res = await call({
      messages: [{ role: 'user', content: 'A duhet ta bllokoj?' }],
      locale: 'sq',
      emergency: '112',
      context: { level: 'rising', categories: ['stalking'], incidents: 5, days: 12 },
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { reply: string }).reply).toBe('Ruaje fillimisht.');
    const req = create.mock.calls[0]![0];
    expect(req.system).toContain('Write in Albanian');
    expect(req.system).toContain('call 112 now');
    expect(req.system).toContain('5 saved incidents over 12 days');
    expect(req.system).toContain('"rising"');
  });

  it('sends no situation summary unless she opts in', async () => {
    create.mockResolvedValue({ stop_reason: 'end_turn', model: 'm', content: [{ type: 'text', text: 'ok' }] });
    await call({ messages: [{ role: 'user', content: 'hi' }], locale: 'en' });
    expect(create.mock.calls[0]![0].system).not.toContain('saved incidents');
  });

  it('rejects conversations that do not end with her message', async () => {
    const res = await call({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], locale: 'en' });
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('reports a refusal', async () => {
    create.mockResolvedValue({ stop_reason: 'refusal', model: 'm', content: [] });
    expect((await call({ messages: [{ role: 'user', content: 'x' }], locale: 'en' })).status).toBe(422);
  });
});
