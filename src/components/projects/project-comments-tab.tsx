'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Send, MessageSquare, Trash2, Loader2, Pencil, Save, AlertCircle } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { projectCommentSchema, type ProjectCommentFormData } from '@/validations/project';
import {
  useProjectComments,
  useCreateProjectComment,
  useUpdateProjectComment,
  useDeleteProjectComment,
} from '@/hooks/use-project-detail';
import type { ProjectComment } from '@/types/database';

export function ProjectCommentsTab({ projectId }: { projectId: string }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useProjectComments(projectId);
  const createComment = useCreateProjectComment(projectId);
  const updateComment = useUpdateProjectComment(projectId);
  const deleteComment = useDeleteProjectComment(projectId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProjectCommentFormData>({
    resolver: zodResolver(projectCommentSchema),
    defaultValues: { content: '' },
  });

  const onSubmit = async (data: ProjectCommentFormData) => {
    setActionError(null);
    try {
      await createComment.mutateAsync(data);
      reset({ content: '' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add comment');
    }
  };

  const handleUpdate = async () => {
    if (!editingId) return;
    const comment = data?.find((c) => c.id === editingId);
    if (!comment || !editContent.trim()) return;
    setActionError(null);
    try {
      await updateComment.mutateAsync({ comment, content: editContent.trim() });
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update comment');
    }
  };

  const handleDelete = async (comment: ProjectComment) => {
    setBusyId(comment.id);
    setActionError(null);
    try {
      await deleteComment.mutateAsync(comment);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete comment');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Add comment */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-2">
        <Textarea
          placeholder="Write a comment or update for this project..."
          rows={3}
          {...register('content')}
          aria-label="New comment"
        />
        {errors.content && <p className="text-xs text-destructive">{errors.content.message}</p>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isSubmitting || createComment.isPending}>
            {createComment.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Add Comment
          </Button>
        </div>
      </form>

      {actionError && (
        <div role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[72px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load comments"
          message={error?.message || 'Could not load project comments.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Keep a running log of decisions, questions, and updates here."
          className="py-8"
        />
      ) : (
        <div className="space-y-3">
          {data.map((comment) => (
            <div key={comment.id} className="rounded-lg border p-4">
              {editingId === comment.id ? (
                <div className="space-y-2">
                  <Textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={3}
                    aria-label="Edit comment"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={updateComment.isPending || !editContent.trim()}
                      onClick={handleUpdate}
                    >
                      {updateComment.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="whitespace-pre-wrap text-sm">{comment.content}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-xs text-muted-foreground" title={format(new Date(comment.created_at), 'MMM d, yyyy h:mm a')}>
                      {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
                    </p>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={busyId === comment.id}
                        onClick={() => {
                          setEditingId(comment.id);
                          setEditContent(comment.content);
                          setActionError(null);
                        }}
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={busyId === comment.id}
                        onClick={() => handleDelete(comment)}
                        title="Delete"
                      >
                        {busyId === comment.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                        ) : (
                          <Trash2 className="h-4 w-4 text-destructive" />
                        )}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
