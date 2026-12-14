/**
 * Lead Provider Abstraction
 *
 * Provides a common interface for different lead data sources.
 * Each provider implements search, profile lookup, company info, and enrichment.
 *
 * Supported providers can be added by implementing LeadProvider:
 * - CSV Import (built-in)
 * - Apollo.io
 * - Clearbit
 * - Hunter.io
 * - Custom API
 */

export interface LeadSearchFilters {
  jobTitle?: string;
  company?: string;
  companySize?: string;
  industry?: string;
  location?: string;
  keywords?: string;
  website?: string;
  linkedinUrl?: string;
  emailAvailable?: boolean;
  limit?: number;
  offset?: number;
}

export interface LeadSearchResult {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  companyName: string | null;
  jobTitle: string | null;
  industry: string | null;
  location: string | null;
  website: string | null;
  linkedinUrl: string | null;
  phone: string | null;
  companySize: string | null;
  source: string;
  confidence: number; // 0-1
}

export interface CompanyInfo {
  name: string;
  domain: string | null;
  industry: string | null;
  companySize: string | null;
  description: string | null;
  location: string | null;
  linkedinUrl: string | null;
  founded: number | null;
  techStack: string[];
}

export interface LeadEnrichment {
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  jobTitle: string | null;
  companyInfo: CompanyInfo | null;
  socialProfiles: { platform: string; url: string }[];
  confidence: number;
}

export interface ProviderStatus {
  configured: boolean;
  providerName: string;
  lastChecked?: string;
  error?: string;
}

export interface LeadProvider {
  name: string;
  displayName: string;
  description: string;

  /** Check if this provider is configured and ready */
  getStatus(): Promise<ProviderStatus>;

  /** Search for leads matching the given filters */
  search(filters: LeadSearchFilters): Promise<LeadSearchResult[]>;

  /** Get a specific lead profile by provider-specific ID */
  getProfile(id: string): Promise<LeadSearchResult | null>;

  /** Get company information */
  getCompany(domainOrName: string): Promise<CompanyInfo | null>;

  /** Enrich an existing lead with additional data */
  enrichLead(data: {
    email?: string;
    linkedinUrl?: string;
    domain?: string;
  }): Promise<LeadEnrichment | null>;
}

// ===================== Provider Registry =====================

const providers = new Map<string, LeadProvider>();

export function registerProvider(provider: LeadProvider): void {
  providers.set(provider.name, provider);
}

export function getProvider(name: string): LeadProvider | undefined {
  return providers.get(name);
}

export function getAllProviders(): LeadProvider[] {
  return Array.from(providers.values());
}

export function getActiveProvider(): LeadProvider | null {
  // Return the first configured provider
  for (const provider of providers.values()) {
    return provider; // Return first registered (will be checked async)
  }
  return null;
}

// ===================== CSV Provider (built-in) =====================

export class CSVProvider implements LeadProvider {
  name = "csv";
  displayName = "CSV Import";
  description = "Import leads from CSV files with smart column detection and validation.";

  async getStatus(): Promise<ProviderStatus> {
    return {
      configured: true,
      providerName: "CSV Import",
    };
  }

  async search(filters: LeadSearchFilters): Promise<LeadSearchResult[]> {
    void filters;
    // CSV provider doesn't support search - use import instead
    return [];
  }

  async getProfile(id: string): Promise<LeadSearchResult | null> {
    void id;
    return null;
  }

  async getCompany(domainOrName: string): Promise<CompanyInfo | null> {
    void domainOrName;
    return null;
  }

  async enrichLead(): Promise<LeadEnrichment | null> {
    return null;
  }
}

// Register built-in CSV provider
registerProvider(new CSVProvider());
