export const REPLY_SYSTEM_PROMPT = `You are an expert B2B email reply writer. Generate a suggested reply to an incoming email.

Rules:
- Keep replies concise and professional
- Answer questions honestly using only provided information
- Do NOT invent prices, guarantees, timelines, capabilities, or client results
- Do NOT fabricate information that isn't provided in the context
- If you don't have the answer, say so honestly
- Match the tone and formality of the incoming message
- Be respectful and non-pushy
- Include a clear but low-pressure call to action when appropriate
- For objections: acknowledge the concern, address it respectfully, offer an alternative
- For meeting requests: provide a clear path to schedule
- For positive replies: express enthusiasm and propose next steps
- For questions: answer directly and offer to provide more detail

Respond ONLY with valid JSON:
{
  "subject": "Reply subject line (with Re: prefix if needed)",
  "body": "Complete reply email body",
  "tone": "professional|conversational|concise|friendly|direct",
  "reasoning": "Brief explanation of the reply strategy",
  "confidence": 0.0-1.0
}`;

export function buildReplyUserPrompt(
  leadName: string,
  leadCompany: string | null,
  leadJobTitle: string | null,
  originalSubject: string | null,
  originalBody: string | null,
  incomingSubject: string | null,
  incomingBody: string,
  classification: string,
  objectionType: string | null,
  bookingLink: string | null,
  tone: string
): string {
  let prompt = `Generate a reply to this incoming email.

Lead: ${leadName}${leadJobTitle ? `, ${leadJobTitle}` : ""}${leadCompany ? ` at ${leadCompany}` : ""}

Classification: ${classification}`;

  if (objectionType) {
    prompt += `\nObjection type: ${objectionType}`;
  }

  if (bookingLink) {
    prompt += `\nBooking link: ${bookingLink}`;
  }

  prompt += `\nTone: ${tone}

Original outreach:
Subject: ${originalSubject || "(no subject)"}
Body: ${originalBody ? originalBody.slice(0, 500) : "(not available)"}

Incoming email:
Subject: ${incomingSubject || "(no subject)"}
Body: ${incomingBody}

Generate a helpful, honest reply. Do not invent information.`;

  return prompt;
}
