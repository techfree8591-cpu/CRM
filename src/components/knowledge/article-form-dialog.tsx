'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useKnowledgeStore } from '@/stores/knowledge-store';
import {
  useCreateKnowledgeArticle,
  useUpdateKnowledgeArticle,
} from '@/hooks/use-knowledge';
import { knowledgeFormSchema, type KnowledgeFormData } from '@/validations/knowledge';
import { knowledgeCategoryOptions } from './knowledge-category-config';

export function ArticleFormDialog() {
  const { isFormOpen, editingArticle, closeForm } = useKnowledgeStore();
  const createArticle = useCreateKnowledgeArticle();
  const updateArticle = useUpdateKnowledgeArticle();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<KnowledgeFormData>({
    resolver: zodResolver(knowledgeFormSchema),
    defaultValues: {
      title: '',
      category: 'general',
      tags: '',
      content: '',
    },
  });

  const selectedCategory = watch('category') as string;

  // Reset form when dialog opens/closes or editing article changes
  useEffect(() => {
    if (isFormOpen && editingArticle) {
      reset({
        title: editingArticle.title,
        category: editingArticle.category || 'general',
        tags: (editingArticle.tags || []).join(', '),
        content: editingArticle.content || '',
      });
    } else if (isFormOpen) {
      reset({
        title: '',
        category: 'general',
        tags: '',
        content: '',
      });
    }
  }, [isFormOpen, editingArticle, reset]);

  const onSubmit = async (data: KnowledgeFormData) => {
    if (editingArticle) {
      await updateArticle.mutateAsync({ id: editingArticle.id, data });
    } else {
      await createArticle.mutateAsync(data);
    }
    closeForm();
  };

  const mutationError = editingArticle ? updateArticle.error : createArticle.error;

  return (
    <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            {editingArticle ? 'Edit Article' : 'New Article'}
          </DialogTitle>
          <DialogDescription>
            {editingArticle
              ? 'Update the article details below.'
              : 'Capture reusable knowledge for your business.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">
              Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="title"
              placeholder="e.g. Client onboarding checklist"
              {...register('title')}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{String(errors.title.message)}</p>
            )}
          </div>

          {/* Category & Tags */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select
                value={selectedCategory}
                onValueChange={(v: string | null) => {
                  if (v) setValue('category', v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {knowledgeCategoryOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tags">Tags (comma-separated)</Label>
              <Input
                id="tags"
                placeholder="e.g. onboarding, client, checklist"
                {...register('tags')}
              />
            </div>
          </div>

          {/* Content */}
          <div className="space-y-2">
            <Label htmlFor="content">Content</Label>
            <Textarea
              id="content"
              placeholder="Write the article body here... (plain text, blank lines preserved)"
              rows={12}
              className="font-mono text-sm"
              {...register('content')}
            />
            {errors.content && (
              <p className="text-xs text-destructive">{String(errors.content.message)}</p>
            )}
          </div>

          {mutationError && (
            <p className="text-sm text-destructive">{mutationError.message}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingArticle ? 'Save Changes' : 'Create Article'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
