import { GoogleGenAI } from "@google/genai";
import type {
  AIResearchResult,
  AIEmailDraft,
  AILinkedinDraft,
  Lead,
  PersonalizationSignal,
  ReplyClassificationResult,
  ReplyDraft,
} from "@/types/outreach";
import { RESEARCH_SYSTEM_PROMPT, buildResearchUserPrompt } from "./prompts/research";
import { EMAIL_SYSTEM_PROMPT, buildEmailUserPrompt } from "./prompts/email";
import { LINKEDIN_SYSTEM_PROMPT, buildLinkedinUserPrompt } from "./prompts/linkedin";
import { buildScoringFactors } from "./prompts/scoring";
import type { RewriteAction } from "./prompts/rewrite";
import { REWRITE_SYSTEM_PROMPT, buildRewriteUserPrompt } from "./prompts/rewrite";
import { CLASSIFY_SYSTEM_PROMPT, buildClassifyUserPrompt } from "./prompts/classify";
import { REPLY_SYSTEM_PROMPT, buildReplyUserPrompt } from "./prompts/reply";

export interface AIProvider {
  researchLead(lead: Lead, context?: string): Promise<AIResearchResult>;
  generateEmail(lead: Lead, research: AIResearchResult, tone?: string): Promise<AIEmailDraft>;
  generateLinkedInMessage(lead: Lead, research: AIResearchResult): Promise<AILinkedinDraft>;
  rewriteMessage(subject: string, body: string, action: RewriteAction): Promise<{ subject: string; body: string }>;
  classifyReply(content: string): Promise<{ classification: string; confidence: number; summary: string }>;
  classifyIncomingReply(params: {
    leadName: string;
    leadCompany: string | null;
    originalSubject: string | null;
    originalBody: string | null;
    replyBody: string;
    replySubject: string | null;
  }): Promise<ReplyClassificationResult>;
  generateReply(params: {
    leadName: string;
    leadCompany: string | null;
    leadJobTitle: string | null;
    originalSubject: string | null;
    originalBody: string | null;
    incomingSubject: string | null;
    incomingBody: string;
    classification: string;
    objectionType: string | null;
    bookingLink: string | null;
    tone: string;
  }): Promise<ReplyDraft>;
  scoreLead(lead: Lead, hasResearch: boolean): { score: number; factors: { factor: string; points: number; reason: string }[] };
  isConfigured(): boolean;
}

/**
 * Gemini AI provider using the official Google GenAI SDK.
 * All API calls happen server-side. GEMINI_API_KEY is never exposed to the browser.
 */
export class GeminiProvider implements AIProvider {
  private apiKey: string;
  private model: string;
  private genAI: GoogleGenAI | null = null;

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey;
    this.model = model || "gemini-2.5-flash";
  }

  isConfigured(): boolean {
    return !!this.apiKey && this.apiKey.length > 10 && !this.apiKey.startsWith("placeholder");
  }

  private getClient(): GoogleGenAI {
    if (!this.genAI) {
      this.genAI = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.genAI;
  }

  private async chat(systemPrompt: string, userPrompt: string, _temperature = 0.7): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("Gemini AI not configured. Add GEMINI_API_KEY to your environment variables.");
    }

    try {
      const client = this.getClient();
      const response = await client.models.generateContent({
        model: this.model,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          temperature: _temperature,
        },
      });

      const content = response.text;
      if (!content) {
        throw new Error("Gemini returned an empty response.");
      }
      return content;
    } catch (err) {
      if (err instanceof Error) {
        // Map Gemini-specific errors to user-friendly messages
        if (err.message.includes("API_KEY_INVALID") || err.message.includes("invalidApiKey")) {
          throw new Error("Invalid Gemini API key. Check your GEMINI_API_KEY.");
        }
        if (err.message.includes("429") || err.message.includes("RESOURCE_EXHAUSTED")) {
          throw new Error("Rate limit exceeded. Please wait a moment and try again.");
        }
        if (err.message.includes("408") || err.message.includes("DEADLINE_EXCEEDED")) {
          throw new Error("Gemini request timed out. Please try again.");
        }
        if (err.message.includes("503") || err.message.includes("UNAVAILABLE")) {
          throw new Error("Gemini AI is temporarily unavailable. Please try again.");
        }
        // Re-throw with Gemini context if not already mapped
        if (!err.message.includes("Gemini")) {
          throw new Error(`Gemini error: ${err.message}`);
        }
      }
      throw err;
    }
  }

  private parseJSON<T>(response: string, fallback: T): T {
    try {
      const cleaned = response.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      return JSON.parse(cleaned);
    } catch {
      return fallback;
    }
  }

  async researchLead(lead: Lead, context?: string): Promise<AIResearchResult> {
    const userPrompt = buildResearchUserPrompt(lead, context);
    const response = await this.chat(RESEARCH_SYSTEM_PROMPT, userPrompt, 0.5);

    const fallback: AIResearchResult = {
      companySummary: response.slice(0, 500),
      prospectSummary: "AI analysis available",
      businessModel: "Unable to determine",
      businessProblems: [],
      potentialOpportunities: [],
      personalizationPoints: [],
      suggestedOffer: "Custom consulting services",
      reasonTheyMayCare: "Unable to determine from available information",
      suggestedOpening: `Hi ${lead.first_name},`,
      confidence: 0.3,
    };

    const parsed = this.parseJSON<Partial<AIResearchResult>>(response, fallback);

    const personalizationPoints: PersonalizationSignal[] = Array.isArray(parsed.personalizationPoints)
      ? parsed.personalizationPoints.map((p: Partial<PersonalizationSignal> | string) => {
          if (typeof p === "string") {
            return { text: p, source: "inferred" as const, confidence: "medium" as const };
          }
          return {
            text: p.text || "",
            source: p.source || "unknown",
            confidence: p.confidence || "medium",
          };
        })
      : [];

    return {
      companySummary: parsed.companySummary || fallback.companySummary,
      prospectSummary: parsed.prospectSummary || fallback.prospectSummary,
      businessModel: parsed.businessModel || fallback.businessModel,
      businessProblems: parsed.businessProblems || fallback.businessProblems,
      potentialOpportunities: parsed.potentialOpportunities || fallback.potentialOpportunities,
      personalizationPoints,
      suggestedOffer: parsed.suggestedOffer || fallback.suggestedOffer,
      reasonTheyMayCare: parsed.reasonTheyMayCare || fallback.reasonTheyMayCare,
      suggestedOpening: parsed.suggestedOpening || fallback.suggestedOpening,
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : fallback.confidence,
    };
  }

  async generateEmail(lead: Lead, research: AIResearchResult, tone?: string): Promise<AIEmailDraft> {
    const userPrompt = buildEmailUserPrompt(lead, research, tone);
    const response = await this.chat(EMAIL_SYSTEM_PROMPT, userPrompt, 0.8);

    const fallback: AIEmailDraft = {
      subject: `Quick question about ${lead.company_name || "your team"}`,
      opening: `Hi ${lead.first_name},`,
      personalization: research.personalizationPoints[0]?.text || "",
      valueProposition: research.suggestedOffer,
      cta: "Would you be open to a brief call this week?",
      signature: "Best regards,\n[Your Name]",
      fullBody: response,
    };

    const parsed = this.parseJSON<Partial<AIEmailDraft>>(response, fallback);

    return {
      subject: parsed.subject || fallback.subject,
      opening: parsed.opening || fallback.opening,
      personalization: parsed.personalization || fallback.personalization,
      valueProposition: parsed.valueProposition || fallback.valueProposition,
      cta: parsed.cta || fallback.cta,
      signature: parsed.signature || fallback.signature,
      fullBody: parsed.fullBody || `${parsed.opening || fallback.opening}\n\n${parsed.personalization || fallback.personalization}\n\n${parsed.valueProposition || fallback.valueProposition}\n\n${parsed.cta || fallback.cta}\n\n${parsed.signature || fallback.signature}`,
    };
  }

  async generateLinkedInMessage(lead: Lead, research: AIResearchResult): Promise<AILinkedinDraft> {
    const userPrompt = buildLinkedinUserPrompt(lead, research);
    const response = await this.chat(LINKEDIN_SYSTEM_PROMPT, userPrompt, 0.8);
    const parsed = this.parseJSON<{ message?: string }>(response, { message: response });
    return { message: parsed.message || response };
  }

  async rewriteMessage(subject: string, body: string, action: RewriteAction): Promise<{ subject: string; body: string }> {
    const userPrompt = buildRewriteUserPrompt(subject, body, action);
    const response = await this.chat(REWRITE_SYSTEM_PROMPT, userPrompt, 0.8);
    const parsed = this.parseJSON<{ subject?: string; body?: string }>(response, { subject, body });
    return { subject: parsed.subject || subject, body: parsed.body || body };
  }

  async classifyReply(content: string): Promise<{ classification: string; confidence: number; summary: string }> {
    const systemPrompt = `Classify this email reply. Respond ONLY with valid JSON:
{
  "classification": "positive|neutral|negative|question|unsubscribe|out_of_office",
  "confidence": 0.0-1.0,
  "summary": "Brief summary of the reply"
}`;
    const response = await this.chat(systemPrompt, `Classify this reply:\n\n${content}`, 0.3);
    return this.parseJSON(response, { classification: "neutral", confidence: 0.5, summary: content.slice(0, 200) });
  }

  async classifyIncomingReply(params: {
    leadName: string;
    leadCompany: string | null;
    originalSubject: string | null;
    originalBody: string | null;
    replyBody: string;
    replySubject: string | null;
  }): Promise<ReplyClassificationResult> {
    const userPrompt = buildClassifyUserPrompt(
      params.leadName,
      params.leadCompany,
      params.originalSubject,
      params.originalBody,
      params.replyBody,
      params.replySubject
    );
    const response = await this.chat(CLASSIFY_SYSTEM_PROMPT, userPrompt, 0.3);

    const fallback: ReplyClassificationResult = {
      classification: "unknown",
      confidence: 0.3,
      sentiment: "neutral",
      buying_intent: "low",
      urgency: "low",
      summary: params.replyBody.slice(0, 200),
      reason: "AI classification unavailable",
    };

    const parsed = this.parseJSON<Partial<ReplyClassificationResult>>(response, fallback);

    const validClassifications = [
      "positive", "question", "objection", "neutral", "negative",
      "unsubscribe", "out_of_office", "wrong_person", "referral",
      "meeting_request", "unknown",
    ];

    return {
      classification: validClassifications.includes(parsed.classification || "")
        ? (parsed.classification as ReplyClassificationResult["classification"])
        : "unknown",
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.3,
      sentiment: ["positive", "neutral", "negative"].includes(parsed.sentiment || "")
        ? (parsed.sentiment as ReplyClassificationResult["sentiment"])
        : "neutral",
      buying_intent: ["high", "medium", "low"].includes(parsed.buying_intent || "")
        ? (parsed.buying_intent as ReplyClassificationResult["buying_intent"])
        : "low",
      urgency: ["high", "medium", "low"].includes(parsed.urgency || "")
        ? (parsed.urgency as ReplyClassificationResult["urgency"])
        : "low",
      objection_type: parsed.objection_type || undefined,
      summary: parsed.summary || fallback.summary,
      reason: parsed.reason || fallback.reason,
    };
  }

  async generateReply(params: {
    leadName: string;
    leadCompany: string | null;
    leadJobTitle: string | null;
    originalSubject: string | null;
    originalBody: string | null;
    incomingSubject: string | null;
    incomingBody: string;
    classification: string;
    objectionType: string | null;
    bookingLink: string | null;
    tone: string;
  }): Promise<ReplyDraft> {
    const userPrompt = buildReplyUserPrompt(
      params.leadName,
      params.leadCompany,
      params.leadJobTitle,
      params.originalSubject,
      params.originalBody,
      params.incomingSubject,
      params.incomingBody,
      params.classification,
      params.objectionType,
      params.bookingLink,
      params.tone
    );
    const response = await this.chat(REPLY_SYSTEM_PROMPT, userPrompt, 0.7);

    const fallback: ReplyDraft = {
      subject: `Re: ${params.incomingSubject || "Your message"}`,
      body: response,
      tone: params.tone,
      reasoning: "Generated from incoming reply context",
      confidence: 0.5,
    };

    const parsed = this.parseJSON<Partial<ReplyDraft>>(response, fallback);

    return {
      subject: parsed.subject || fallback.subject,
      body: parsed.body || fallback.body,
      tone: parsed.tone || fallback.tone,
      reasoning: parsed.reasoning || fallback.reasoning,
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.5,
    };
  }

  scoreLead(lead: Lead, hasResearch: boolean): { score: number; factors: { factor: string; points: number; reason: string }[] } {
    return buildScoringFactors({ ...lead, has_research: hasResearch });
  }
}

/**
 * Create the Gemini AI provider.
 * GEMINI_API_KEY must be set server-side. Never exposed to browser.
 */
export function createAIProvider(
  _provider?: string,
  apiKey?: string,
  _baseUrl?: string,
  model?: string
): AIProvider {
  const key = apiKey || process.env.GEMINI_API_KEY || "";
  const mdl = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  return new GeminiProvider(key, mdl);
}
