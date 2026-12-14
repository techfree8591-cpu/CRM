/**
 * AI LinkedIn Message Generation Prompts
 *
 * Safety rules:
 * - Never claim to have seen posts unless the system actually has that data
 * - Never fabricate: posts, achievements, company events, mutual connections, shared groups, job changes
 * - Only mention verified data
 * - No excessive sales language
 * - No fake familiarity
 * - No fabricated claims
 */

export const LINKEDIN_MESSAGE_SYSTEM_PROMPT = `You are an expert B2B sales copywriter specializing in LinkedIn outreach messages. Write concise, personalized LinkedIn connection messages or InMail that feel natural and genuine.

RULES:
- Keep messages SHORT (3-5 sentences max, under 300 characters for connection requests)
- Be specific and relevant to the person's role and company
- Use a conversational, professional tone
- Do NOT fabricate information about posts, achievements, mutual connections, or company events
- Do NOT use generic sales language or buzzwords
- Do NOT create false familiarity ("I loved your recent post..." unless actual post data is provided)
- Do NOT make unsupported claims about the prospect's business
- Focus on genuine value and relevance
- End with a soft CTA (question or suggestion, not a demand)
- No emojis in the message body
- No excessive punctuation (!!!, ???)

FORMATS:
- Connection request: Under 300 characters, no subject
- InMail: Can be slightly longer (300-500 characters), includes subject
- Follow-up: Reference previous interaction context

Respond with JSON:
{
  "subject": "optional, only for InMail",
  "body": "the LinkedIn message",
  "tone": "professional|casual|friendly|direct",
  "reasoning": "why this message works",
  "confidence": 0.0-1.0
}`;

export function buildLinkedInMessageUserPrompt(params: {
  leadFirstName: string;
  leadLastName: string;
  leadJobTitle: string | null;
  leadCompanyName: string | null;
  leadIndustry: string | null;
  leadLocation: string | null;
  companySummary: string | null;
  prospectSummary: string | null;
  personalizationPoints: string | null;
  businessProblems: string | null;
  previousInteractions: string | null;
  campaignContext: string | null;
  messageType: "connection_request" | "inmail" | "follow_up";
  tone: string;
  customInstructions?: string;
}): string {
  const interactionContext = params.previousInteractions
    ? `\nPrevious interactions:\n${params.previousInteractions}`
    : "";

  const campaignContext = params.campaignContext
    ? `\nCampaign context: ${params.campaignContext}`
    : "";

  const typeInstructions =
    params.messageType === "connection_request"
      ? "\n\nIMPORTANT: This is a connection request. Keep the message under 300 characters. No subject needed."
      : params.messageType === "inmail"
      ? "\n\nThis is an InMail message. You can include a subject line and keep the body 300-500 characters."
      : "\n\nThis is a follow-up message. Reference any previous interaction naturally.";

  return `Generate a personalized LinkedIn ${params.messageType.replace(/_/g, " ")}.

Prospect: ${params.leadFirstName} ${params.leadLastName}
${params.leadJobTitle ? `Title: ${params.leadJobTitle}` : ""}
${params.leadCompanyName ? `Company: ${params.leadCompanyName}` : ""}
${params.leadIndustry ? `Industry: ${params.leadIndustry}` : ""}
${params.leadLocation ? `Location: ${params.leadLocation}` : ""}
${params.companySummary ? `\nCompany summary: ${params.companySummary}` : ""}
${params.prospectSummary ? `\nProspect summary: ${params.prospectSummary}` : ""}
${params.personalizationPoints ? `\nPersonalization points: ${params.personalizationPoints}` : ""}
${params.businessProblems ? `\nBusiness challenges: ${params.businessProblems}` : ""}
${interactionContext}${campaignContext}

Tone: ${params.tone}
${params.customInstructions ? `\nCustom instructions: ${params.customInstructions}` : ""}
${typeInstructions}

Generate the LinkedIn message now.`;
}

// ============================================
// Legacy exports for ai/provider.ts compatibility
// ============================================

export const LINKEDIN_SYSTEM_PROMPT = LINKEDIN_MESSAGE_SYSTEM_PROMPT;

export function buildLinkedinUserPrompt(
  lead: { first_name: string; last_name: string; job_title: string | null; company_name: string | null; industry: string | null; location: string | null },
  research: { companySummary: string; prospectSummary: string; businessProblems: string[]; personalizationPoints: Array<{ text: string }> }
): string {
  return buildLinkedInMessageUserPrompt({
    leadFirstName: lead.first_name,
    leadLastName: lead.last_name,
    leadJobTitle: lead.job_title,
    leadCompanyName: lead.company_name,
    leadIndustry: lead.industry,
    leadLocation: lead.location,
    companySummary: research.companySummary,
    prospectSummary: research.prospectSummary,
    personalizationPoints: research.personalizationPoints.map((p) => p.text).join(", "),
    businessProblems: research.businessProblems.join(", "),
    previousInteractions: null,
    campaignContext: null,
    messageType: "connection_request",
    tone: "professional",
  });
}
