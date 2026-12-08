import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

/** The one place the real Anthropic client is built (route tests mock this module). */
export function createAnthropic(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY must be set');
  return new Anthropic({ apiKey, timeout: 15_000, maxRetries: 1 });
}
