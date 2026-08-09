'use client';

import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useTimeTrackerStore } from '@/stores/time-tracker-store';
import { useDeleteTimeEntry } from '@/hooks/use-time-tracker';

export function DeleteTimeEntryDialog() {
  const { isDeleteOpen, deleteTarget, closeDelete } = useTimeTrackerStore();
  const deleteMutation = useDeleteTimeEntry();

  const onConfirm = async () => {
    if (!deleteTarget) return;
    await deleteMutation.mutateAsync(deleteTarget);
    closeDelete();
  };

  return (
    <Dialog open={isDeleteOpen} onOpenChange={(open) => !open && closeDelete()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Delete time entry?</DialogTitle>
          <DialogDescription>
            {deleteTarget?.description
              ? `"${deleteTarget.description}" (${deleteTarget.duration_minutes ?? 0} min) will be permanently removed.`
              : 'This time entry will be permanently removed.'}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
