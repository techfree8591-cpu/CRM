import { z } from 'zod';

export const clientFormSchema = z.object({
  name: z.string().min(1, 'Client name is required').max(100),
  company: z.string().max(100).optional().or(z.literal('')),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  website: z.string().url('Invalid URL').optional().or(z.literal('')),
  address: z.string().max(200).optional().or(z.literal('')),
  notes: z.string().max(1000).optional().or(z.literal('')),
  status: z.enum(['active', 'inactive', 'archived']),
  color: z.string(),
});

export type ClientFormData = z.infer<typeof clientFormSchema>;

export const clientSearchSchema = z.object({
  query: z.string().optional(),
  status: z.enum(['all', 'active', 'inactive', 'archived']),
  sort: z.enum(['name', 'company', 'created_at', 'updated_at']),
  order: z.enum(['asc', 'desc']),
});

export type ClientSearchParams = z.infer<typeof clientSearchSchema>;

// ============================================================
// CLIENT NOTES (meeting notes, general notes, etc.)
// ============================================================

export const clientNoteSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  content: z.string().max(10000).optional().or(z.literal('')),
  note_type: z.enum(['general', 'meeting', 'research', 'template', 'sop']),
});

export type ClientNoteFormData = z.infer<typeof clientNoteSchema>;

// ============================================================
// CLIENT CONTRACTS
// ============================================================

export const clientContractSchema = z.object({
  title: z.string().min(1, 'Contract title is required').max(200),
  content: z.string().max(50000).optional().or(z.literal('')),
  status: z.enum(['draft', 'active', 'completed', 'terminated']),
  value: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine((v) => v === '' || !isNaN(Number(v)), 'Value must be a number'),
  start_date: z.string().optional().or(z.literal('')),
  end_date: z.string().optional().or(z.literal('')),
});

export type ClientContractFormData = z.infer<typeof clientContractSchema>;
