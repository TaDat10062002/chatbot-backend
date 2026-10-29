import type OpenAI from 'openai';
import { describe, expect, it, vi } from 'vitest';
import { OpenAIService } from '@/services/openai.service.js';

describe('OpenAIService', () => {
  it('uses the configured model and returns the response text', async () => {
    const create = vi.fn().mockResolvedValue({ output_text: 'Generated text' });
    const client = { responses: { create } } as unknown as OpenAI;
    const service = new OpenAIService({
      OPENAI_API_KEY: 'test-openai-api-key',
      OPENAI_MODEL: 'configured-model',
    }, client);

    await expect(service.generateText('Hello')).resolves.toBe('Generated text');
    expect(create).toHaveBeenCalledWith({
      model: 'configured-model',
      input: 'Hello',
    });
  });
});
