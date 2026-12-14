import {
  normalizeEmail,
  normalizeLinkedIn,
  normalizeWebsite,
  normalizeName,
  normalizeCompany,
  splitFullName,
  createDedupeKey,
} from "./normalize";

// ===================== Types =====================

export interface ColumnMapping {
  csvColumn: string;
  leadField: string;
}

export interface ParsedLead {
  first_name: string;
  last_name: string;
  email: string;
  company_name: string;
  job_title: string;
  company_size: string;
  industry: string;
  location: string;
  website: string;
  linkedin_url: string;
  phone: string;
  source: string;
  status: string;
  temperature: string;
  score: number;
  notes: string;
}

export interface ImportRow extends ParsedLead {
  rowIndex: number;
  isValid: boolean;
  isDuplicate: boolean;
  duplicateType?: "email" | "linkedin" | "company_name" | "csv_internal";
  errors: string[];
}

export interface ImportPreview {
  totalRows: number;
  newLeads: number;
  duplicates: number;
  invalid: number;
  rows: ImportRow[];
}

export interface ImportResults {
  imported: number;
  updated: number;
  skippedDuplicates: number;
  invalid: number;
}

// ===================== Constants =====================

export const LEAD_FIELDS = [
  { value: "first_name", label: "First Name", required: true },
  { value: "last_name", label: "Last Name", required: false },
  { value: "email", label: "Email", required: false },
  { value: "company_name", label: "Company", required: false },
  { value: "job_title", label: "Job Title", required: false },
  { value: "company_size", label: "Company Size", required: false },
  { value: "industry", label: "Industry", required: false },
  { value: "location", label: "Location", required: false },
  { value: "website", label: "Website", required: false },
  { value: "linkedin_url", label: "LinkedIn URL", required: false },
  { value: "phone", label: "Phone", required: false },
  { value: "source", label: "Source", required: false },
  { value: "status", label: "Status", required: false },
  { value: "temperature", label: "Temperature", required: false },
  { value: "score", label: "Score", required: false },
  { value: "notes", label: "Notes", required: false },
] as const;

const VALID_STATUSES = ["new", "researched", "contacted", "replied", "positive_reply", "meeting_scheduled", "proposal", "client", "lost", "do_not_contact"];
const VALID_TEMPERATURES = ["hot", "warm", "cold"];

// Smart header alias mapping for auto-detection
const HEADER_ALIASES: Record<string, string[]> = {
  first_name: ["first_name", "first", "fname", "given name", "first name"],
  last_name: ["last_name", "last", "lname", "surname", "family name", "last name"],
  email: ["email", "e-mail", "email address", "work email", "personal email"],
  company_name: ["company", "organization", "organisation", "company name", "org", "employer"],
  job_title: ["title", "job_title", "job title", "position", "role", "designation"],
  company_size: ["company_size", "company size", "employees", "team size", "headcount", "size"],
  industry: ["industry", "sector", "vertical"],
  location: ["location", "city", "region", "address", "country", "geo"],
  website: ["website", "url", "company website", "domain", "web"],
  linkedin_url: ["linkedin", "linkedin_url", "linkedin url", "linkedin profile", "li url", "profile"],
  phone: ["phone", "mobile", "phone number", "tel", "telephone", "cell"],
  source: ["source", "lead source", "origin", "where"],
  status: ["status", "stage", "lead status"],
  temperature: ["temperature", "temp", "hotness", "priority"],
  score: ["score", "lead score", "rating", "ranking"],
  notes: ["notes", "comments", "description", "memo"],
};

// ===================== Parsing Functions =====================

/**
 * Parse CSV text into rows of raw column data.
 */
export function parseCSVText(text: string): string[][] {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        lines.push(current);
        current = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        lines.push(current);
        current = "";
        // Only push row if we have actual content
        if (lines.some((l) => l.trim())) {
          // Already pushing
        }
      } else {
        current += ch;
      }
    }
  }
  // Push last field
  lines.push(current);

  // Now split into rows based on line breaks
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim());
  if (rawLines.length === 0) return [];

  return rawLines.map((line) => {
    const fields: string[] = [];
    let field = "";
    let inQ = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQ = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQ = true;
        } else if (ch === ",") {
          fields.push(field);
          field = "";
        } else {
          field += ch;
        }
      }
    }
    fields.push(field);
    return fields;
  });
}

/**
 * Detect the best mapping from CSV headers to lead fields.
 */
export function detectColumnMapping(csvHeaders: string[]): ColumnMapping[] {
  const mappings: ColumnMapping[] = [];
  const usedHeaders = new Set<string>();

  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      const match = csvHeaders.find(
        (h) => h.toLowerCase().trim() === alias && !usedHeaders.has(h)
      );
      if (match) {
        mappings.push({ csvColumn: match, leadField: field });
        usedHeaders.add(match);
        break;
      }
    }
  }

  // Add unmapped columns as "skip"
  for (const header of csvHeaders) {
    if (!usedHeaders.has(header)) {
      mappings.push({ csvColumn: header, leadField: "_skip" });
    }
  }

  return mappings;
}

/**
 * Map raw CSV row to a parsed lead using column mappings.
 */
export function mapRowToLead(
  rawRow: string[],
  csvHeaders: string[],
  mappings: ColumnMapping[]
): ParsedLead {
  const lead: ParsedLead = {
    first_name: "",
    last_name: "",
    email: "",
    company_name: "",
    job_title: "",
    company_size: "",
    industry: "",
    location: "",
    website: "",
    linkedin_url: "",
    phone: "",
    source: "",
    status: "new",
    temperature: "cold",
    score: 0,
    notes: "",
  };

  for (const mapping of mappings) {
    if (mapping.leadField === "_skip") continue;

    const headerIndex = csvHeaders.indexOf(mapping.csvColumn);
    if (headerIndex < 0 || headerIndex >= rawRow.length) continue;

    const value = rawRow[headerIndex]?.trim() || "";

    // Handle full_name → split into first/last
    if (mapping.leadField === "first_name" && value) {
      const { firstName, lastName } = splitFullName(value);
      lead.first_name = firstName;
      // Only set last_name if there's no explicit last_name mapping
      if (!mappings.some((m) => m.leadField === "last_name" && csvHeaders.indexOf(m.csvColumn) >= 0 && rawRow[csvHeaders.indexOf(m.csvColumn)]?.trim())) {
        lead.last_name = lastName;
      }
      continue;
    }

    if (mapping.leadField === "last_name" && value) {
      lead.last_name = normalizeName(value);
      continue;
    }

    switch (mapping.leadField) {
      case "email":
        lead.email = normalizeEmail(value);
        break;
      case "company_name":
        lead.company_name = normalizeCompany(value);
        break;
      case "job_title":
        lead.job_title = normalizeName(value);
        break;
      case "company_size":
        lead.company_size = value;
        break;
      case "industry":
        lead.industry = value;
        break;
      case "location":
        lead.location = value;
        break;
      case "website":
        lead.website = normalizeWebsite(value);
        break;
      case "linkedin_url":
        lead.linkedin_url = normalizeLinkedIn(value);
        break;
      case "phone":
        lead.phone = value;
        break;
      case "source":
        lead.source = value;
        break;
      case "status":
        lead.status = value.toLowerCase().replace(/\s+/g, "_");
        break;
      case "temperature":
        lead.temperature = value.toLowerCase();
        break;
      case "score":
        lead.score = parseInt(value, 10) || 0;
        break;
      case "notes":
        lead.notes = value;
        break;
    }
  }

  return lead;
}

/**
 * Validate a single parsed lead row.
 */
export function validateRow(lead: ParsedLead): string[] {
  const errors: string[] = [];

  if (!lead.first_name) {
    errors.push("Missing first name");
  }

  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
    errors.push("Invalid email format");
  }

  if (lead.website && lead.website && !/^https?:\/\/.+/.test(lead.website)) {
    errors.push("Invalid website URL");
  }

  if (lead.linkedin_url && lead.linkedin_url && !/^https?:\/\/.+/.test(lead.linkedin_url)) {
    errors.push("Invalid LinkedIn URL");
  }

  if (lead.status && !VALID_STATUSES.includes(lead.status)) {
    errors.push(`Invalid status: "${lead.status}"`);
  }

  if (lead.temperature && !VALID_TEMPERATURES.includes(lead.temperature)) {
    errors.push(`Invalid temperature: "${lead.temperature}"`);
  }

  return errors;
}

/**
 * Check for duplicates within the CSV itself.
 */
export function detectInternalDuplicates(rows: ImportRow[]): ImportRow[] {
  const seen = new Map<string, number>(); // dedupeKey → first occurrence index

  return rows.map((row, idx) => {
    if (!row.isValid) return row;

    const keys = createDedupeKey({
      email: row.email,
      linkedin_url: row.linkedin_url,
      company_name: row.company_name,
      first_name: row.first_name,
      last_name: row.last_name,
    });

    for (const key of keys) {
      if (seen.has(key)) {
        return {
          ...row,
          isDuplicate: true,
          duplicateType: key.startsWith("email:") ? "email" : key.startsWith("linkedin:") ? "linkedin" : "csv_internal",
          errors: [...row.errors, `Duplicate of row ${(seen.get(key) || 0) + 2} (within CSV)`],
        };
      }
    }

    // Mark all keys as seen
    for (const key of keys) {
      seen.set(key, idx);
    }

    return row;
  });
}

/**
 * Full CSV parsing pipeline: parse → map → validate → detect within-CSV duplicates.
 */
export function processCSVUpload(
  csvText: string,
  customMappings?: ColumnMapping[]
): { headers: string[]; mappings: ColumnMapping[]; rows: ImportRow[] } | { error: string } {
  const rawRows = parseCSVText(csvText);
  if (rawRows.length < 2) {
    return { error: "CSV must have a header row and at least one data row." };
  }

  const csvHeaders = rawRows[0].map((h) => h.trim());
  const dataRows = rawRows.slice(1);

  const mappings = customMappings || detectColumnMapping(csvHeaders);

  // Check that at least first_name is mapped
  const hasFirstName = mappings.some((m) => m.leadField === "first_name" || m.leadField === "last_name");
  if (!hasFirstName) {
    return { error: "Could not detect a name column. Please map a column to First Name." };
  }

  const rows: ImportRow[] = dataRows.map((rawRow, idx) => {
    const lead = mapRowToLead(rawRow, csvHeaders, mappings);
    const errors = validateRow(lead);
    return {
      ...lead,
      rowIndex: idx,
      isValid: errors.length === 0,
      isDuplicate: false,
      errors,
    };
  });

  return { headers: csvHeaders, mappings, rows };
}
