/**
 * AI Provider Abstraction
 *
 * Gemini is the sole AI provider. All AI operations go through the Gemini provider.
 * GEMINI_API_KEY must be set server-side. Never exposed to browser.
 */
export { GeminiProvider, createAIProvider } from "./gemini";
export type { AIProvider } from "./gemini";
