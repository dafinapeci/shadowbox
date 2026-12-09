// The Claude call is mocked: this checks our request and response handling, not the model.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const parse = vi.fn();
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error { status = 500; }
  class RateLimitError extends APIError {}
  class AuthenticationError extends APIError {}
  class Anthropic {
    static APIError = APIError;
    static RateLimitError = RateLimitError;
    static AuthenticationError = AuthenticationError;
    beta = { messages: { parse } };
  }
  return { default: Anthropic };
});

const good = {
  isAbusive: true, categories: ['threat'], severity: 4, riskFlags: ['mentions_location'], urgent: false,
  summary: 'The sender says they know where you live.', whyItMatters: 'x', nextSteps: ['a', 'b', 'c'],
  platformReportReason: 'Bullying or harassment', legalNote: 'y',
};

describe('POST /api/analyze', () => {
  beforeEach(() => {
    parse.mockReset();
    process.env.ANTHROPIC_API_KEY = 'test-key';
  });

  const call = async (body: unknown) => {
    const { POST } = await import('../server/routes/analyze');
    return POST(new Request('http://x/api/analyze', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': String(Math.random()) } }));
  };

  it('sends the text, the platform and the language, and returns the analysis', async () => {
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: good, model: 'claude-opus-5-5' });
    const res = await call({ text: 'I know where you live', platform: 'instagram', locale: 'sq' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { analysis: typeof good; model: string };
    expect(body.analysis.severity).toBe(4);
    const req = parse.mock.calls[0]![0];
    expect(req.model).toBe('claude-opus-5-5');
    expect(req.system).toContain('Albanian');
    expect(req.fallbacks).toBe('default');
    expect(JSON.stringify(req.messages)).toContain('<message>I know where you live</message>');
  });

  it('puts an image before the text', async () => {
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: good, model: 'm' });
    await call({ image: { mime: 'image/png', dataB64: 'AAAA' }, platform: 'whatsapp', locale: 'en' });
    const content = parse.mock.calls[0]![0].messages[0].content;
    expect(content[0].type).toBe('image');
    expect(content[1].type).toBe('text');
  });

  it('reports a refusal so the app can fall back to the device', async () => {
    parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null, model: 'm' });
    const res = await call({ text: 'x', platform: 'other', locale: 'en' });
    expect(res.status).toBe(422);
  });

  it('rejects empty requests without calling the model', async () => {
    const res = await call({ platform: 'other', locale: 'en' });
    expect(res.status).toBe(400);
    expect(parse).not.toHaveBeenCalled();
  });

  it('says when no key is configured', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const res = await call({ text: 'x', platform: 'other', locale: 'en' });
    expect(res.status).toBe(503);
  });
});

describe('POST /api/analyze with an offline note', () => {
  it('tells the model it is her own account, not a received message', async () => {
    parse.mockReset();
    process.env.ANTHROPIC_API_KEY = 'test-key';
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: good, model: 'm' });
    const { POST } = await import('../server/routes/analyze');
    await POST(new Request('http://x/api/analyze', { method: 'POST', body: JSON.stringify({ text: 'He followed me home', kind: 'note', platform: 'in_person', locale: 'en' }) }));
    const text = JSON.stringify(parse.mock.calls[0]![0].messages);
    expect(text).toContain('<account>He followed me home</account>');
    expect(text).not.toContain('<message>');
  });
});
