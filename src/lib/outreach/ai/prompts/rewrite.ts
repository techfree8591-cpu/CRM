export type RewriteAction =
  | "shorten"
  | "rewrite"
  | "more_conversational"
  | "more_professional"
  | "stronger_cta"
  | "less_salesy"
  | "new_version";

export const REWRITE_SYSTEM_PROMPT = `You are an expert email copywriter. Rewrite the provided message according to the specified action.

Rules:
- Preserve the core meaning and key details
- Keep all verified facts and personalization signals intact
- Do NOT add invented claims, statistics, or achievements
- Maintain the same general structure unless asked to rewrite
- If shortening, cut filler while keeping substance
- If making more conversational, use natural language without being unprofessional

Respond ONLY with valid JSON:
{
  "subject": "Updated subject (if applicable)",
  "body": "The rewritten message body"
}`;

export function buildRewriteUserPrompt(
  originalSubject: string,
  originalBody: string,
  action: RewriteAction
): string {
  const actionDescriptions: Record<RewriteAction, string> = {
    shorten: "Make this message significantly shorter while keeping the key points. Cut filler and redundancy.",
    rewrite: "Rewrite this message from scratch while keeping the same intent and key details.",
    more_conversational: "Make this message sound more natural and conversational, like a real person wrote it. Keep it professional.",
    more_professional: "Make this message more formal and professional in tone.",
    stronger_cta: "Improve the call-to-action to be clearer and more compelling, but keep it low-pressure.",
    less_salesy: "Remove salesy language, hype, and exaggeration. Make it honest and straightforward.",
    new_version: "Write a completely different version of this message with the same intent.",
  };

  return `Action: ${actionDescriptions[action]}

Subject: ${originalSubject}

Body:
${originalBody}

Rewrite according to the action above. Return the updated subject and body.`;
}
