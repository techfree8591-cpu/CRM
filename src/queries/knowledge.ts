import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type { Activity, KnowledgeBase } from '@/types/database';
import type { KnowledgeFormData } from '@/validations/knowledge';

const supabase = createClient();

// ============================================================
// KNOWLEDGE BASE (articles: title, content, category, tags)
// ============================================================

export async function fetchKnowledgeArticles(): Promise<KnowledgeBase[]> {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('Error fetching knowledge articles:', error);
    throw new Error(error.message);
  }

  return (data || []) as KnowledgeBase[];
}

export async function fetchKnowledgeArticle(
  articleId: string
): Promise<KnowledgeBase | null> {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('*')
    .eq('id', articleId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching knowledge article:', error);
    throw new Error(error.message);
  }

  return data as KnowledgeBase | null;
}

export async function createKnowledgeArticle(
  input: KnowledgeFormData
): Promise<KnowledgeBase> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: article, error } = await supabase
    .from('knowledge_base')
    .insert({
      user_id: user.id,
      title: input.title,
      category: input.category || 'general',
      tags: parseTags(input.tags),
      content: input.content || null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating knowledge article:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'knowledge',
    entityId: article.id,
    action: 'created',
    description: `Created article: ${article.title}`,
    metadata: {
      article_id: article.id,
      title: article.title,
      category: article.category,
    },
  });

  return article;
}

export async function updateKnowledgeArticle(
  articleId: string,
  input: KnowledgeFormData
): Promise<KnowledgeBase> {
  const { data: article, error } = await supabase
    .from('knowledge_base')
    .update({
      title: input.title,
      category: input.category || 'general',
      tags: parseTags(input.tags),
      content: input.content || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', articleId)
    .select()
    .single();

  if (error) {
    console.error('Error updating knowledge article:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'knowledge',
    entityId: article.id,
    action: 'updated',
    description: `Updated article: ${article.title}`,
    metadata: {
      article_id: article.id,
      title: article.title,
      category: article.category,
    },
  });

  return article;
}

export async function deleteKnowledgeArticle(article: KnowledgeBase): Promise<void> {
  const { error } = await supabase
    .from('knowledge_base')
    .delete()
    .eq('id', article.id);

  if (error) {
    console.error('Error deleting knowledge article:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'knowledge',
    entityId: article.id,
    action: 'deleted',
    description: `Deleted article: ${article.title}`,
    metadata: { article_id: article.id, title: article.title },
  });
}

// ============================================================
// ACTIVITY TIMELINE (article-scoped)
// ============================================================

export async function fetchKnowledgeActivities(
  articleId: string
): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'knowledge')
    .eq('entity_id', articleId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Error fetching knowledge activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

// ============================================================
// HELPERS
// ============================================================

function parseTags(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);
}
