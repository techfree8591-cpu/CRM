export function buildScoringFactors(lead: {
  job_title: string | null;
  company_name: string | null;
  industry: string | null;
  email: string | null;
  linkedin_url: string | null;
  website: string | null;
  company_size: string | null;
  status: string;
  has_research: boolean;
}): { score: number; factors: { factor: string; points: number; reason: string }[] } {
  const factors: { factor: string; points: number; reason: string }[] = [];
  let total = 0;

  // Job title relevance (0-20)
  if (lead.job_title) {
    const titles = ["ceo", "cto", "cfo", "founder", "co-founder", "director", "vp", "head", "chief", "president"];
    const isDecisionMaker = titles.some((t) => lead.job_title!.toLowerCase().includes(t));
    const points = isDecisionMaker ? 20 : 10;
    factors.push({
      factor: "Job Relevance",
      points,
      reason: isDecisionMaker ? `Decision maker role: ${lead.job_title}` : `Has title: ${lead.job_title}`,
    });
    total += points;
  }

  // Company relevance (0-15)
  if (lead.company_name) {
    const points = 15;
    factors.push({ factor: "Company", points, reason: `Company identified: ${lead.company_name}` });
    total += points;
  }

  // Industry relevance (0-10)
  if (lead.industry) {
    const points = 10;
    factors.push({ factor: "Industry", points, reason: `Industry known: ${lead.industry}` });
    total += points;
  }

  // Available contact info (0-15)
  if (lead.email) {
    factors.push({ factor: "Email", points: 10, reason: "Verified email available" });
    total += 10;
  }
  if (lead.linkedin_url) {
    factors.push({ factor: "LinkedIn", points: 5, reason: "LinkedIn profile available" });
    total += 5;
  }

  // Website signals (0-10)
  if (lead.website) {
    const points = 10;
    factors.push({ factor: "Website", points, reason: "Company website available for research" });
    total += points;
  }

  // Personalization strength (0-15)
  if (lead.has_research) {
    const points = 15;
    factors.push({ factor: "AI Research", points, reason: "Research completed — personalization signals available" });
    total += points;
  }

  // Engagement signals (0-30)
  const engagementMap: Record<string, { points: number; reason: string }> = {
    positive_reply: { points: 25, reason: "Positive reply received" },
    meeting_scheduled: { points: 30, reason: "Meeting scheduled" },
    replied: { points: 15, reason: "Reply received" },
    proposal: { points: 20, reason: "Proposal stage" },
    contacted: { points: 5, reason: "Already contacted" },
  };

  const engagement = engagementMap[lead.status];
  if (engagement) {
    factors.push({ factor: "Engagement", ...engagement });
    total += engagement.points;
  }

  return { score: Math.min(total, 100), factors };
}
