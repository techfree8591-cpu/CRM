// ============================================================
// KNOWLEDGE CATEGORIES
// Article category presets (the DB column is free-text with a
// 'general' default; these presets drive the form options and
// badge styling, with a graceful fallback for custom values).
// ============================================================

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'ghost' | 'link';

interface CategoryMeta {
  label: string;
  variant: BadgeVariant;
  color: string; // tailwind text/dot color
}

export const knowledgeCategoryConfig: Record<string, CategoryMeta> = {
  general: { label: 'General', variant: 'outline', color: 'text-muted-foreground' },
  template: { label: 'Templates', variant: 'secondary', color: 'text-blue-500' },
  process: { label: 'Processes & SOPs', variant: 'default', color: 'text-violet-500' },
  research: { label: 'Research', variant: 'secondary', color: 'text-emerald-500' },
  client: { label: 'Client', variant: 'default', color: 'text-amber-500' },
  onboarding: { label: 'Onboarding', variant: 'secondary', color: 'text-cyan-500' },
  notes: { label: 'Notes', variant: 'outline', color: 'text-orange-500' },
};

export const knowledgeCategoryOptions: Array<{ value: string; label: string }> =
  Object.entries(knowledgeCategoryConfig).map(([value, meta]) => ({
    value,
    label: meta.label,
  }));

export function knowledgeCategoryMeta(category: string): CategoryMeta {
  return (
    knowledgeCategoryConfig[category] ?? {
      label: category || 'General',
      variant: 'outline',
      color: 'text-muted-foreground',
    }
  );
}
