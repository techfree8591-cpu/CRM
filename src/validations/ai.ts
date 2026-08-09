import { z } from 'zod';

// ============================================================
// AI VALIDATION SCHEMAS
//
// User input is validated before it reaches the engine or any
// external AI provider. Question length is bounded to keep
// provider calls small and cheap.
// ============================================================

export const assistantQuestionSchema = z
  .string()
  .trim()
  .min(2, 'Ask a question (at least 2 characters).')
  .max(400, 'Keep questions under 400 characters.');

export const assistantRequestSchema = z.object({
  question: assistantQuestionSchema,
});

export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
