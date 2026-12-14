/**
 * LinkedIn Provider Abstraction
 *
 * Provides a common interface for LinkedIn messaging providers.
 * Each provider implements send, conversation, and profile methods.
 *
 * IMPORTANT: This system ONLY uses legitimate/authorized provider APIs.
 * - No scraping
 * - No credential harvesting
 * - No CAPTCHA bypass
 * - No proxy rotation
 * - No account rotation
 * - No platform protection bypass
 * - No browser automation to bypass LinkedIn restrictions
 */

export interface LinkedInProfile {
  linkedinUrl: string;
  firstName: string;
  lastName: string;
  fullName: string;
  headline: string | null;
  jobTitle: string | null;
  companyName: string | null;
  location: string | null;
  industry: string | null;
  profileImageUrl: string | null;
}

export interface LinkedInMessageResult {
  success: boolean;
  providerMessageId?: string;
  conversationId?: string;
  error?: string;
  errorCode?: LinkedInErrorCode;
}

export type LinkedInErrorCode =
  | "not_connected"
  | "unauthorized"
  | "rate_limited"
  | "provider_error"
  | "invalid_recipient"
  | "message_failed"
  | "temporary_failure"
  | "profile_not_found"
  | "not_configured";

export interface LinkedInConversation {
  id: string;
  participantName: string;
  participantUrl: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface LinkedInMessage {
  id: string;
  conversationId: string;
  body: string;
  direction: "outbound" | "inbound";
  sentAt: string;
  readAt: string | null;
}

export type LinkedInProviderStatus =
  | "not_configured"
  | "connected"
  | "connection_error"
  | "rate_limited";

export interface LinkedInProviderConfig {
  name: string;
  displayName: string;
  description: string;
  requiresApiKey: boolean;
  supportsInbound: boolean;
}

export interface LinkedInProvider {
  /** Provider metadata */
  readonly config: LinkedInProviderConfig;

  /** Check if provider is configured and ready */
  getStatus(userId: string): Promise<{
    status: LinkedInProviderStatus;
    error?: string;
    connectedAt?: string;
  }>;

  /** Get a LinkedIn profile by URL */
  getProfile(linkedinUrl: string): Promise<LinkedInProfile | null>;

  /** Send a LinkedIn message */
  sendMessage(params: {
    userId: string;
    recipientLinkedInUrl: string;
    messageBody: string;
  }): Promise<LinkedInMessageResult>;

  /** Get conversation history (if supported) */
  getConversation?(params: {
    userId: string;
    participantLinkedInUrl: string;
  }): Promise<LinkedInMessage[]>;

  /** Get message status (if supported) */
  getMessageStatus?(params: {
    userId: string;
    providerMessageId: string;
  }): Promise<{ delivered: boolean; read: boolean; error?: string }>;
}

// ===================== Provider Registry =====================

const linkedinProviders = new Map<string, LinkedInProvider>();

export function registerLinkedInProvider(provider: LinkedInProvider): void {
  linkedinProviders.set(provider.config.name, provider);
}

export function getLinkedInProvider(name: string): LinkedInProvider | undefined {
  return linkedinProviders.get(name);
}

export function getAllLinkedInProviders(): LinkedInProvider[] {
  return Array.from(linkedinProviders.values());
}

/**
 * No-Op LinkedIn provider — used when no real provider is configured.
 * All methods return appropriate "not configured" responses.
 */
export class NoOpLinkedInProvider implements LinkedInProvider {
  readonly config: LinkedInProviderConfig = {
    name: "none",
    displayName: "No Provider",
    description: "Configure a LinkedIn provider to enable messaging.",
    requiresApiKey: false,
    supportsInbound: false,
  };

  async getStatus(): Promise<{ status: LinkedInProviderStatus; error?: string }> {
    return {
      status: "not_configured",
      error: "No LinkedIn provider configured. Please add a provider in Settings → Integrations → LinkedIn.",
    };
  }

  async getProfile(): Promise<LinkedInProfile | null> {
    return null;
  }

  async sendMessage(): Promise<LinkedInMessageResult> {
    return {
      success: false,
      error: "LinkedIn provider not configured. Please add a provider in Settings → Integrations → LinkedIn.",
      errorCode: "not_configured",
    };
  }
}

// Register the no-op provider as fallback
registerLinkedInProvider(new NoOpLinkedInProvider());

/**
 * Factory: create the appropriate LinkedIn provider
 */
export function createLinkedInProvider(
  providerName?: string
): LinkedInProvider {
  const name = providerName || process.env.LINKEDIN_PROVIDER || "none";
  return linkedinProviders.get(name) || new NoOpLinkedInProvider();
}

/**
 * Check if LinkedIn sending is configured
 */
export function isLinkedInConfigured(): {
  configured: boolean;
  provider: string;
  error?: string;
} {
  const providerName = process.env.LINKEDIN_PROVIDER;
  if (!providerName) {
    return {
      configured: false,
      provider: "none",
      error: "LINKEDIN_PROVIDER environment variable not set",
    };
  }

  const provider = linkedinProviders.get(providerName);
  if (!provider) {
    return {
      configured: false,
      provider: providerName,
      error: `Unknown LinkedIn provider: ${providerName}`,
    };
  }

  return {
    configured: true,
    provider: providerName,
  };
}

/**
 * Normalize a LinkedIn URL to a consistent format.
 * Removes tracking parameters, trailing slashes, and normalizes the domain.
 */
export function normalizeLinkedInUrl(url: string): string {
  if (!url) return "";

  let normalized = url.trim().toLowerCase();

  // Remove trailing slashes
  normalized = normalized.replace(/\/+$/, "");

  // Ensure https://
  if (!normalized.startsWith("http")) {
    normalized = "https://" + normalized;
  }

  // Normalize domain
  normalized = normalized.replace(
    /^https?:\/\/(www\.)?(linkedin\.com|linkedin\.com)/,
    "https://www.linkedin.com"
  );

  // Remove tracking parameters (?utm_*, etc.)
  const questionMarkIdx = normalized.indexOf("?");
  if (questionMarkIdx > 0) {
    normalized = normalized.substring(0, questionMarkIdx);
  }

  // Remove fragments
  const hashIdx = normalized.indexOf("#");
  if (hashIdx > 0) {
    normalized = normalized.substring(0, hashIdx);
  }

  return normalized;
}

/**
 * Validate a LinkedIn URL format
 */
export function isValidLinkedInUrl(url: string): boolean {
  if (!url) return false;
  const normalized = normalizeLinkedInUrl(url);
  return /^https:\/\/www\.linkedin\.com\/in\/[a-z0-9\-]+\/?$/.test(normalized);
}

/**
 * Extract LinkedIn profile slug from URL
 */
export function extractLinkedInSlug(url: string): string | null {
  const normalized = normalizeLinkedInUrl(url);
  const match = normalized.match(/\/in\/([a-z0-9\-]+)\/?$/);
  return match ? match[1] : null;
}
