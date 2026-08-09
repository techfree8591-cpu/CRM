'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useKnowledgeStore } from '@/stores/knowledge-store';
import { useDeleteKnowledgeArticle } from '@/hooks/use-knowledge';

export function DeleteArticleDialog() {
  const { isDeleteOpen, selectedArticle, closeDelete } = useKnowledgeStore();
  const deleteArticleMutation = useDeleteKnowledgeArticle();

  const handleDelete = async () => {
    if (!selectedArticle) return;
    try {
      await deleteArticleMutation.mutateAsync(selectedArticle);
      closeDelete();
    } catch {
      // Keep the dialog open; the error message below explains why.
    }
  };

  return (
    <Dialog open={isDeleteOpen} onOpenChange={(open) => !open && closeDelete()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 mx-auto sm:mx-0">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle className="text-center sm:text-left">
            Delete Article
          </DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">
              {selectedArticle?.title}
            </span>
            ? This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {deleteArticleMutation.error && (
          <p className="text-sm text-destructive">
            {deleteArticleMutation.error.message}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteArticleMutation.isPending}
          >
            {deleteArticleMutation.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Delete Article
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
