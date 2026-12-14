import { createServiceClient } from "@/lib/supabase/server";
import {
  normalizeEmail,
  normalizeLinkedInUrl,
  normalizeWebsiteUrl,
  normalizeCompanyName,
} from "@/lib/outreach/utils";
import type { Lead, LeadStatus } from "@/types/outreach";

export class LeadService {
  /**
   * Check for duplicate leads based on email, LinkedIn URL, company+name, or website
   */
  static async findDuplicates(
    userId: string,
    email?: string | null,
    linkedinUrl?: string | null,
    companyName?: string | null,
    fullName?: string,
    website?: string | null
  ): Promise<{ isDuplicate: boolean; existingLeadId?: string; matchType?: string }> {
    const supabase = await createServiceClient();

    // Check by email
    if (email) {
      const normalizedEmail = normalizeEmail(email);
      const { data } = await supabase
        .from("leads")
        .select("id")
        .eq("user_id", userId)
        .ilike("email", normalizedEmail)
        .limit(1)
        .single();

      if (data) {
        return { isDuplicate: true, existingLeadId: data.id, matchType: "email" };
      }
    }

    // Check by LinkedIn URL
    if (linkedinUrl) {
      const normalizedLinkedIn = normalizeLinkedInUrl(linkedinUrl);
      const { data } = await supabase
        .from("leads")
        .select("id")
        .eq("user_id", userId)
        .limit(1)
        .single();

      // Manual check since we can't do complex normalization in SQL
      if (data) {
        const { data: allLeads } = await supabase
          .from("leads")
          .select("id, linkedin_url")
          .eq("user_id", userId)
          .not("linkedin_url", "is", null);

        if (allLeads) {
          for (const lead of allLeads) {
            if (lead.linkedin_url && normalizeLinkedInUrl(lead.linkedin_url) === normalizedLinkedIn) {
              return { isDuplicate: true, existingLeadId: lead.id, matchType: "linkedin" };
            }
          }
        }
      }
    }

    // Check by company + full name
    if (companyName && fullName) {
      const normalizedCompany = normalizeCompanyName(companyName);
      const { data: companyLeads } = await supabase
        .from("leads")
        .select("id, full_name, company_name")
        .eq("user_id", userId);

      if (companyLeads) {
        for (const lead of companyLeads) {
          if (
            lead.company_name &&
            normalizeCompanyName(lead.company_name) === normalizedCompany &&
            lead.full_name?.toLowerCase().trim() === fullName.toLowerCase().trim()
          ) {
            return { isDuplicate: true, existingLeadId: lead.id, matchType: "company+name" };
          }
        }
      }
    }

    // Check by website
    if (website) {
      const normalizedWebsite = normalizeWebsiteUrl(website);
      const { data: websiteLeads } = await supabase
        .from("leads")
        .select("id, website")
        .eq("user_id", userId)
        .not("website", "is", null);

      if (websiteLeads) {
        for (const lead of websiteLeads) {
          if (lead.website && normalizeWebsiteUrl(lead.website) === normalizedWebsite) {
            return { isDuplicate: true, existingLeadId: lead.id, matchType: "website" };
          }
        }
      }
    }

    return { isDuplicate: false };
  }

  /**
   * Create a lead with duplicate detection
   */
  static async createLead(
    userId: string,
    leadData: Partial<Lead>
  ): Promise<{ success: boolean; lead?: Lead; error?: string; duplicateOf?: string }> {
    // Check for duplicates
    const duplicate = await this.findDuplicates(
      userId,
      leadData.email,
      leadData.linkedin_url,
      leadData.company_name,
      leadData.full_name,
      leadData.website
    );

    if (duplicate.isDuplicate) {
      // Merge missing information into existing lead
      if (duplicate.existingLeadId) {
        const supabase = await createServiceClient();
        const updates: Record<string, unknown> = {};

        const { data: existing } = await supabase
          .from("leads")
          .select("*")
          .eq("id", duplicate.existingLeadId)
          .single();

        if (existing) {
          // Merge only empty fields
          if (!existing.email && leadData.email) updates.email = normalizeEmail(leadData.email);
          if (!existing.linkedin_url && leadData.linkedin_url) updates.linkedin_url = leadData.linkedin_url;
          if (!existing.company_name && leadData.company_name) updates.company_name = leadData.company_name;
          if (!existing.job_title && leadData.job_title) updates.job_title = leadData.job_title;
          if (!existing.website && leadData.website) updates.website = leadData.website;
          if (!existing.phone && leadData.phone) updates.phone = leadData.phone;
          if (!existing.industry && leadData.industry) updates.industry = leadData.industry;
          if (!existing.location && leadData.location) updates.location = leadData.location;

          if (Object.keys(updates).length > 0) {
            await supabase.from("leads").update(updates).eq("id", duplicate.existingLeadId);
          }
        }

        return {
          success: false,
          error: `Lead already exists (${duplicate.matchType} match)`,
          duplicateOf: duplicate.existingLeadId,
        };
      }
    }

    // Create new lead
    const supabase = await createServiceClient();
    const newLead = {
      user_id: userId,
      first_name: leadData.first_name || "",
      last_name: leadData.last_name || "",
      email: leadData.email ? normalizeEmail(leadData.email) : null,
      company_name: leadData.company_name || null,
      job_title: leadData.job_title || null,
      company_size: leadData.company_size || null,
      industry: leadData.industry || null,
      location: leadData.location || null,
      website: leadData.website || null,
      linkedin_url: leadData.linkedin_url || null,
      phone: leadData.phone || null,
      source: leadData.source || "manual",
      status: "new" as LeadStatus,
      temperature: "cold" as const,
      score: 0,
    };

    const { data, error } = await supabase
      .from("leads")
      .insert(newLead)
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, lead: data as Lead };
  }

  /**
   * Update lead status and create interaction record
   */
  static async updateStatus(
    leadId: string,
    userId: string,
    newStatus: LeadStatus
  ): Promise<{ success: boolean; error?: string }> {
    const supabase = await createServiceClient();

    const { error } = await supabase
      .from("leads")
      .update({ status: newStatus })
      .eq("id", leadId);

    if (error) return { success: false, error: error.message };

    // Create interaction record
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      user_id: userId,
      type: "status_change",
      content: `Status changed to ${newStatus.replace(/_/g, " ")}`,
      direction: "outbound",
    });

    return { success: true };
  }

  /**
   * Get lead with all related data
   */
  static async getLeadDetail(leadId: string, userId: string) {
    const supabase = await createServiceClient();

    const { data: lead, error } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .eq("user_id", userId)
      .single();

    if (error || !lead) return null;

    const [{ data: interactions }, { data: research }, { data: messages }] =
      await Promise.all([
        supabase
          .from("lead_interactions")
          .select("*")
          .eq("lead_id", leadId)
          .order("occurred_at", { ascending: false }),
        supabase
          .from("ai_research")
          .select("*")
          .eq("lead_id", leadId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("outreach_messages")
          .select("*")
          .eq("lead_id", leadId)
          .order("created_at", { ascending: false }),
      ]);

    return {
      lead,
      interactions: interactions || [],
      research: research,
      messages: messages || [],
    };
  }

  /**
   * Bulk import leads with duplicate detection
   */
  static async bulkImport(
    userId: string,
    leads: Partial<Lead>[]
  ): Promise<{
    imported: number;
    duplicates: number;
    invalid: number;
    errors: string[];
  }> {
    let imported = 0;
    let duplicates = 0;
    let invalid = 0;
    const errors: string[] = [];

    for (const leadData of leads) {
      if (!leadData.first_name) {
        invalid++;
        errors.push("Missing first name");
        continue;
      }

      const result = await this.createLead(userId, leadData);

      if (result.success) {
        imported++;
      } else if (result.duplicateOf) {
        duplicates++;
      } else {
        invalid++;
        errors.push(result.error || "Unknown error");
      }
    }

    return { imported, duplicates, invalid, errors };
  }
}
