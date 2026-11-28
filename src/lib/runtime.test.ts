import { describe, expect, it } from 'vitest';
import { anthropicModelId, modelMode } from './runtime';

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe('modelMode', () => {
  it('uses the agency\'s own Anthropic key when one is set', () => {
    expect(modelMode(env({ ANTHROPIC_API_KEY: 'k', VERCEL: '1' }))).toBe('anthropic');
  });

  it('keeps the stand-in while OMEGA_DEMO is on, even with a key', () => {
    expect(modelMode(env({ OMEGA_DEMO: '1', ANTHROPIC_API_KEY: 'k' }))).toBe('demo');
  });

  it('falls back to the gateway on Vercel without a key', () => {
    expect(modelMode(env({ VERCEL: '1' }))).toBe('gateway');
  });

  it('reports a production server with nothing configured', () => {
    expect(modelMode(env({ NODE_ENV: 'production' }))).toBe('unconfigured');
  });
});

describe('anthropicModelId', () => {
  it('turns the stored model name into the one Anthropic\'s API expects', () => {
    expect(anthropicModelId('anthropic/claude-haiku-5.5')).toBe('claude-haiku-5-5');
    expect(anthropicModelId('anthropic/claude-sonnet-5.5')).toBe('claude-sonnet-5-5');
  });
});
