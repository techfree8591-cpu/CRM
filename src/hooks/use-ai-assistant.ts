'use client';

import { useMutation } from '@tanstack/react-query';
import type { AiEngineAnswer } from '@/lib/ai/types';

export interface AssistantApiError {
  error: string;
}

async function askAssistant(question: string): Promise<AiEngineAnswer> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });

  const body = (await res.json().catch(() => null)) as
    | (AiEngineAnswer & { error?: string })
    | null;

  if (!res.ok || !body || 'error' in body && body.error) {
    throw new Error(
      body && 'error' in body && body.error
        ? body.error
        : 'The assistant could not answer right now. Please try again.'
    );
  }
  return body as AiEngineAnswer;
}

/** Mutation for asking the AI assistant a single question. */
export function useAiAssistant() {
  return useMutation<AiEngineAnswer, Error, string>({
    mutationFn: askAssistant,
  });
}
