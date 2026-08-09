'use client';

import { format, formatDistanceToNow } from 'date-fns';
import { Pencil, Trash2, Tag } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { knowledgeCategoryMeta } from './knowledge-category-config';
import type { KnowledgeBase } from '@/types/database';

interface ArticleDetailSheetProps {
  article: KnowledgeBase | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (article: KnowledgeBase) => void;
  onDelete: (article: KnowledgeBase) => void;
}

export function ArticleDetailSheet({
  article,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: ArticleDetailSheetProps) {
  if (!article) return null;

  const category = knowledgeCategoryMeta(article.category);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl">
        <SheetHeader>
          <div className="min-w-0">
            <SheetTitle className="truncate">{article.title}</SheetTitle>
            <SheetDescription className="truncate">
              <Badge variant={category.variant} className="mr-2">
                <span className={`mr-1 h-1.5 w-1.5 rounded-full ${category.color}`} />
                {category.label}
              </Badge>
              Updated {formatDistanceToNow(new Date(article.updated_at), { addSuffix: true })}
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {/* Tags */}
          {article.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-muted-foreground" />
              {article.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <Separator className="my-4" />

          {/* Content */}
          {article.content ? (
            <div className="whitespace-pre-wrap rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed">
              {article.content}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No content yet.
            </p>
          )}

          <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
            <span>Created {format(new Date(article.created_at), 'MMM d, yyyy')}</span>
            <span>Updated {format(new Date(article.updated_at), 'MMM d, yyyy')}</span>
          </div>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onDelete(article)}>
            <Trash2 className="mr-2 h-4 w-4 text-destructive" />
            <span className="text-destructive">Delete</span>
          </Button>
          <Button variant="outline" onClick={() => onEdit(article)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
