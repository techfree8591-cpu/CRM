'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, StickyNote, Trash2, Loader2, Pin } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { clientNoteSchema, type ClientNoteFormData } from '@/validations/client';
import {
  useClientNotes,
  useCreateClientNote,
  useDeleteClientNote,
} from '@/hooks/use-client-detail';
import type { Note } from '@/types/database';

const noteTypeConfig: Record<Note['note_type'], { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  meeting: { label: 'Meeting', variant: 'default' },
  general: { label: 'General', variant: 'secondary' },
  research: { label: 'Research', variant: 'outline' },
  template: { label: 'Template', variant: 'outline' },
  sop: { label: 'SOP', variant: 'outline' },
};

export function ClientNotesTab({ clientId }: { clientId: string }) {
  const [showForm, setShowForm] = useState(false);
  const { data, isLoading, isError, error, refetch } = useClientNotes(clientId);
  const createNote = useCreateClientNote(clientId);
  const deleteNote = useDeleteClientNote(clientId);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ClientNoteFormData>({
    resolver: zodResolver(clientNoteSchema),
    defaultValues: { title: '', content: '', note_type: 'meeting' },
  });

  const selectedType = watch('note_type');

  const onSubmit = async (data: ClientNoteFormData) => {
    await createNote.mutateAsync(data);
    reset({ title: '', content: '', note_type: 'meeting' });
    setShowForm(false);
  };

  const handleDelete = async (note: Note) => {
    setDeleteId(note.id);
    try {
      await deleteNote.mutateAsync(note);
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4">
      {!showForm && (
        <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Note
        </Button>
      )}

      {showForm && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">New Note</Label>
            <Select
              value={selectedType}
              onValueChange={(v: string | null) => {
                if (v) setValue('note_type', v as ClientNoteFormData['note_type']);
              }}
            >
              <SelectTrigger className="w-[140px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="meeting">Meeting</SelectItem>
                <SelectItem value="general">General</SelectItem>
                <SelectItem value="research">Research</SelectItem>
                <SelectItem value="template">Template</SelectItem>
                <SelectItem value="sop">SOP</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Input
              placeholder="Note title"
              {...register('title')}
              aria-label="Note title"
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>
          <Textarea
            placeholder="Write your note..."
            rows={3}
            {...register('content')}
            aria-label="Note content"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false);
                reset({ title: '', content: '', note_type: 'meeting' });
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createNote.isPending}>
              {createNote.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Note
            </Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[72px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load notes"
          message={error?.message || 'Could not load client notes.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title="No notes yet"
          description="Capture meeting notes and client details here."
          className="py-8"
        />
      ) : (
        <div className="space-y-3">
          {data.map((note) => (
            <div key={note.id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {note.is_pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  <h4 className="text-sm font-medium truncate">{note.title}</h4>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={noteTypeConfig[note.note_type].variant}>
                    {noteTypeConfig[note.note_type].label}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={deleteId === note.id}
                    onClick={() => handleDelete(note)}
                  >
                    {deleteId === note.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-destructive" />
                    )}
                  </Button>
                </div>
              </div>
              {note.content && (
                <p className="mt-1.5 text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">
                  {note.content}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {format(new Date(note.created_at), 'MMM d, yyyy h:mm a')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
