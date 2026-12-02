import { describe, expect, it, vi } from 'vitest';
import { generateCommentDm } from '../src/ai.ts';

describe('AI comment DM generation', () => {
  it('uses the comment and rule instructions and returns only the generated message', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ output_text: 'Hey! I can share the guide with you: https://example.com/guide' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await generateCommentDm(
        'Can you send me the guide?',
        'Be friendly and answer questions about the guide.',
        'Here is the guide: https://example.com/guide',
        { apiKey: 'test-key' },
      );
      expect(result).toBe('Hey! I can share the guide with you: https://example.com/guide');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.openai.com/v1/responses');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer test-key' });
      const body = JSON.parse(String(init.body));
      expect(body.store).toBe(false);
      expect(body.input).toContain('Can you send me the guide?');
      expect(body.instructions).toContain('Be friendly');
      expect(body.instructions).toContain('https://example.com/guide');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects failed or unusable AI responses so the caller can use its fixed DM', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 })));
    try {
      await expect(
        generateCommentDm('guide please', 'Send the guide politely.', 'Fixed DM', { apiKey: 'test-key' }),
      ).rejects.toThrow('HTTP 503');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects a generated DM that drops a URL from the fixed message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ output_text: 'Here are the details!' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));
    try {
      await expect(
        generateCommentDm(
          'Please send the guide',
          'Be concise.',
          'Here is the guide: https://example.com/guide',
          { apiKey: 'test-key' },
        ),
      ).rejects.toThrow('omitted a URL');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects a generated DM that drops the username placeholder', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ output_text: 'Here is your guide.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));
    try {
      await expect(
        generateCommentDm(
          'Please send the guide',
          'Be concise.',
          'Hey {username}, here is the guide: https://example.com/guide',
          { apiKey: 'test-key' },
        ),
      ).rejects.toThrow('omitted the {username} placeholder');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not call OpenAI when the API key is absent', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(generateCommentDm('hello', 'Be friendly.', 'Fixed DM', {})).rejects.toThrow('not configured');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
