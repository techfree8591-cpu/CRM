// ============================================================
// AI PROVIDER (SERVER-ONLY)
//
// Integration boundary for a chat-completions LLM provider.
// Provider-specific code lives ONLY in this file so it can be
// swapped later without touching the rest of the AI layer.
//
// Required environment variable (server-side, never in the
// browser):
//   AI_API_KEY    — API key for the OpenAI-compatible endpoint
//   AI_BASE_URL   — optional, defaults to https://api.openai.com/v1
//   AI_MODEL      — optional, defaults to gpt-4o-mini
//
// If AI_API_KEY is missing the app uses the deterministic
// engine only (answers are still computed from real data).
//
// This module MUST NOT be imported from client components.
// ============================================================

export interface AiProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function getAiConfig(): AiProviderConfig | null {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, ''),
    model: process.env.AI_MODEL ?? 'gpt-4o-mini',
  };
}

export function isAiConfigured(): boolean {
  return getAiConfig() !== null;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

/**
 * Call the configured chat-completions endpoint.
 * Throws AiProviderError on any failure — callers fall back to
 * the deterministic engine.
 */
export async function generateCompletion(options: GenerateOptions): Promise<string> {
  const config = getAiConfig();
  if (!config) {
    throw new AiProviderError('AI_API_KEY is not configured.');
  }

  const controller = options.signal ? null : new AbortController();
  const timeout = setTimeout(() => controller?.abort(), 20_000);
  const signal = options.signal ?? controller?.signal;

  try {
    const res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens ?? 700,
      }),
      signal,
      cache: 'no-store',
    });

    if (!res.ok) {
      let detail = '';
      try {
        const body = await res.json();
        detail = (body as { error?: { message?: string } })?.error?.message ?? '';
      } catch {
        /* ignore parse failure */
      }
      throw new AiProviderError(
        `AI provider responded with ${res.status}${detail ? `: ${detail}` : ''}`,
        res.status
      );
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new AiProviderError('AI provider returned an empty response.');
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}
