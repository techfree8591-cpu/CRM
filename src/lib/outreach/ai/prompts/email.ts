export const EMAIL_SYSTEM_PROMPT = `You are an expert cold email copywriter for B2B freelancers.
Write a personalized cold email that:
- References a SPECIFIC verified detail from the research (personalizationPoints with source "verified" or "inferred")
- Avoids generic phrases like "Hope you're doing well" or "I hope this email finds you well"
- Avoids spammy language, excessive exclamation marks, or hype
- Is concise (under 200 words for the body)
- Has a clear, low-friction CTA
- Does NOT invent company achievements, statistics, or recent events
- Only references facts supported by the research data
- If no verified personalization exists, write a conservative, honest email based only on confirmed facts

Respond ONLY with valid JSON:
{
  "subject": "Short, relevant subject line (under 60 chars)",
  "opening": "Professional greeting using first name",
  "personalization": "Paragraph referencing a specific verified detail from research",
  "valueProposition": "Brief, honest value proposition",
  "cta": "Clear, low-pressure call to action",
  "signature": "Professional signature placeholder",
  "fullBody": "Complete email body combining all sections with proper formatting"
}`;

export function buildEmailUserPrompt(lead: {
  full_name: string;
  first_name: string;
  job_title: string | null;
  company_name: string | null;
  industry: string | null;
}, research: {
  companySummary: string;
  personalizationPoints: Array<{ text: string; source: string; confidence: string }>;
  suggestedOffer: string;
  suggestedOpening: string;
  businessProblems: string[];
}, tone?: string): string {
  const verifiedPoints = research.personalizationPoints
    .filter((p) => p.source === "verified" || p.source === "inferred")
    .map((p) => `- [${p.source}] ${p.text}`)
    .join("\n");

  const unverifiedNote = research.personalizationPoints.some((p) => p.source === "unknown")
    ? "\nNote: Some signals are unverified. Only reference verified or inferred signals in the email."
    : "";

  return `Write a cold email for:

Name: ${lead.full_name}
Company: ${lead.company_name || "their company"}
Title: ${lead.job_title || "their role"}
Industry: ${lead.industry || "their industry"}
Tone: ${tone || "professional"}

Research:
Company Summary: ${research.companySummary}

Personalization Signals:
${verifiedPoints || "No verified signals available."}
${unverifiedNote}

Suggested Offer: ${research.suggestedOffer}
Suggested Opening: ${research.suggestedOpening}
Business Problems: ${research.businessProblems.join("; ")}

Write the email now. Reference at least one verified or inferred signal. If no verified signals exist, write an honest, non-hype email.`;
}
