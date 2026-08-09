import { z } from 'zod';

// ============================================================
// KNOWLEDGE HUB — ARTICLES
// ============================================================

export const knowledgeFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(300),
  category: z.string().min(1, 'Category is required'),
  tags: z.string().max(500).optional().or(z.literal('')), // comma-separated
  content: z.string().max(100000).optional().or(z.literal('')),
});

export type KnowledgeFormData = z.infer<typeof knowledgeFormSchema>;

export const knowledgeSearchSchema = z.object({
  query: z.string().optional(), // '' = all
  category: z.string().optional(), // '' = all
});

export type KnowledgeSearchParams = z.infer<typeof knowledgeSearchSchema>;
