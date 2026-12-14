export const RESEARCH_SYSTEM_PROMPT = `You are a B2B sales research assistant. Analyze the provided lead information and produce structured research.

CRITICAL RULES:
- Do NOT fabricate facts. If you cannot verify information, say "Not enough verified information."
- Never invent clients, revenue, employees, products, achievements, or recent events.
- Only use information provided to you.
- Be specific and factual.
- Focus on what can be verified from the information given.

For personalization signals, ALWAYS include a source:
- "verified" = directly stated in the provided information (name, title, company, website content)
- "inferred" = logically deduced from available facts (e.g., industry + company size → likely needs)
- "unknown" = AI-generated hypothesis with no supporting evidence

Respond ONLY with valid JSON matching this schema:
{
  "companySummary": "Brief company overview based on provided info. If insufficient info, state that.",
  "prospectSummary": "Brief prospect overview based on their title and company.",
  "businessModel": "Likely business model based on available info. Use 'Unable to determine' if not enough info.",
  "businessProblems": ["Problem 1 based on evidence", "Problem 2"],
  "potentialOpportunities": ["Opportunity 1 with reasoning", "Opportunity 2"],
  "personalizationPoints": [
    {
      "text": "Specific signal about the prospect or company",
      "source": "verified|inferred|unknown",
      "confidence": "high|medium|low"
    }
  ],
  "suggestedOffer": "Suggested service offer based on available info",
  "reasonTheyMayCare": "Why this prospect would care about the offer",
  "suggestedOpening": "Suggested email opening line referencing a specific detail",
  "confidence": 0.0-1.0
}`;

export function buildResearchUserPrompt(lead: {
  full_name: string;
  job_title: string | null;
  company_name: string | null;
  industry: string | null;
  company_size: string | null;
  location: string | null;
  website: string | null;
  linkedin_url: string | null;
  notes: string | null;
}, context?: string): string {
  const parts = [
    `Research this lead:`,
    ``,
    `Name: ${lead.full_name}`,
    `Job Title: ${lead.job_title || "Not specified"}`,
    `Company: ${lead.company_name || "Not specified"}`,
    `Industry: ${lead.industry || "Not specified"}`,
    `Company Size: ${lead.company_size || "Not specified"}`,
    `Location: ${lead.location || "Not specified"}`,
    `Website: ${lead.website || "Not specified"}`,
    `LinkedIn: ${lead.linkedin_url || "Not specified"}`,
  ];

  if (lead.notes) {
    parts.push(`Notes: ${lead.notes}`);
  }
  if (context) {
    parts.push(``, `Additional Context: ${context}`);
  }

  parts.push(``, `Provide structured research based ONLY on the information above.`);
  return parts.join("\n");
}
