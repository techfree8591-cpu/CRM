'use client';

import { useMemo } from 'react';
import {
  BookOpen,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { ArticleFormDialog } from '@/components/knowledge/article-form-dialog';
import { ArticleDetailSheet } from '@/components/knowledge/article-detail-sheet';
import { DeleteArticleDialog } from '@/components/knowledge/delete-article-dialog';
import { knowledgeCategoryConfig, knowledgeCategoryMeta } from '@/components/knowledge/knowledge-category-config';
import { useKnowledgeStore } from '@/stores/knowledge-store';
import { useKnowledgeArticles } from '@/hooks/use-knowledge';

export default function KnowledgePage() {
  const {
    searchParams,
    setSearchParams,
    selectedArticle,
    setSelectedArticle,
    openForm,
    openDelete,
    getFilteredArticles,
  } = useKnowledgeStore();

  const { data: articles = [], isLoading, error, refetch } = useKnowledgeArticles();

  // NOTE: intentionally NOT memoized on [articles, getFilteredArticles] — the
  // store action reads searchParams internally, so it must run on every render
  // (same pattern as useTaskStore.getFilteredTasks in the tasks page).
  const filtered = getFilteredArticles(articles);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles) {
      counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
    }
    return counts;
  }, [articles]);

  const allCategories = useMemo(() => {
    const seen = new Set<string>(Object.keys(knowledgeCategoryConfig));
    for (const a of articles) seen.add(a.category);
    return [...seen];
  }, [articles]);

  // Loading state
  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-[180px]" />
              <Skeleton className="h-4 w-[280px]" />
            </div>
            <Skeleton className="h-9 w-[120px]" />
          </div>
          <Skeleton className="h-9 w-full" />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[160px]" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Error state
  if (error) {
    return (
      <DashboardLayout>
        <ErrorState
          title="Failed to load Knowledge Hub"
          message={error.message || 'Something went wrong while fetching articles.'}
          onRetry={() => refetch()}
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <PageHeader
          title="Knowledge Hub"
          description="Your reusable playbooks, templates, and notes — searchable and always at hand."
          actions={
            <Button onClick={() => openForm()}>
              <Plus className="mr-2 h-4 w-4" />
              New Article
            </Button>
          }
        />

        {/* Category Filter Chips */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={!searchParams.category ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSearchParams({ category: '' })}
          >
            All
            <Badge variant="secondary" className="num ml-2 h-5 px-1.5 text-xs">
              {articles.length}
            </Badge>
          </Button>
          {allCategories.map((cat) => {
            const meta = knowledgeCategoryMeta(cat);
            return (
              <Button
                key={cat}
                variant={searchParams.category === cat ? 'default' : 'outline'}
                size="sm"
                onClick={() =>
                  setSearchParams({
                    category: searchParams.category === cat ? '' : cat,
                  })
                }
              >
                <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${meta.color}`} />
                {meta.label}
                <Badge variant="secondary" className="num ml-2 h-5 px-1.5 text-xs">
                  {categoryCounts.get(cat) ?? 0}
                </Badge>
              </Button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search articles by title, content, or tag..."
            className="pl-9"
            value={searchParams.query || ''}
            onChange={(e) => setSearchParams({ query: e.target.value })}
          />
        </div>

        {/* Article Grid */}
        {filtered.length === 0 ? (
          <EmptyState
            compact
            icon={BookOpen}
            title="No articles found"
            description={
              searchParams.query || searchParams.category
                ? 'Try adjusting your search or filters.'
                : 'Create your first article to start building your knowledge base.'
            }
            action={
              !searchParams.query && !searchParams.category
                ? { label: 'New Article', onClick: () => openForm() }
                : undefined
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((article) => {
              const meta = knowledgeCategoryMeta(article.category);
              return (
                <Card
                  key={article.id}
                  className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20"
                  onClick={() => setSelectedArticle(article)}
                >
                  <CardContent className="flex h-full flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold">{article.title}</h3>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            openForm(article);
                          }}
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Delete"
                          className="text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDelete(article);
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2">
                      <Badge variant={meta.variant}>
                        <span className={`mr-1 h-1.5 w-1.5 rounded-full ${meta.color}`} />
                        {meta.label}
                      </Badge>
                      <span className="num text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(article.updated_at), { addSuffix: true })}
                      </span>
                    </div>

                    {article.content && (
                      <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">
                        {article.content}
                      </p>
                    )}

                    {article.tags.length > 0 && (
                      <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                        {article.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                          >
                            <Tag className="h-2.5 w-2.5" />
                            {tag}
                          </span>
                        ))}
                        {article.tags.length > 4 && (
                          <span className="text-[11px] text-muted-foreground">
                            +{article.tags.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Sheet */}
      <ArticleDetailSheet
        article={selectedArticle}
        open={!!selectedArticle}
        onOpenChange={(open) => {
          if (!open) setSelectedArticle(null);
        }}
        onEdit={(article) => {
          setSelectedArticle(null);
          openForm(article);
        }}
        onDelete={(article) => {
          setSelectedArticle(null);
          openDelete(article);
        }}
      />

      {/* Form & Delete Dialogs */}
      <ArticleFormDialog />
      <DeleteArticleDialog />
    </DashboardLayout>
  );
}
