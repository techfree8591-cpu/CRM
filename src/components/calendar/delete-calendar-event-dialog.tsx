'use client';

import { AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useCalendarStore } from '@/stores/calendar-store';
import { useDeleteCalendarEvent } from '@/hooks/use-calendar';

export function DeleteCalendarEventDialog() {
  const { isDeleteOpen, selectedEvent, closeDelete } = useCalendarStore();
  const deleteEventMutation = useDeleteCalendarEvent();

  const handleDelete = async () => {
    if (!selectedEvent) return;
    await deleteEventMutation.mutateAsync(selectedEvent);
    closeDelete();
  };

  return (
    <Dialog open={isDeleteOpen} onOpenChange={(open) => !open && closeDelete()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 sm:mx-0">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle className="text-center sm:text-left">Delete Event</DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">{selectedEvent?.title}</span>?
            This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete}>
            Delete Event
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
