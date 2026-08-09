'use client';

import { Sparkles, X } from 'lucide-react';
import { useAssistantStore } from '@/stores/assistant-store';
import { cn } from '@/lib/utils';

/**
 * Floating trigger for the AI Business Assistant. ⌘K now opens the global
 * command palette; the assistant stays reachable from this button and from
 * the palette's "Ask AI" entry.
 */
export function AssistantTrigger() {
  const { open, openAssistant, closeAssistant } = useAssistantStore();

  return (
    <button
      type="button"
      onClick={() => (open ? closeAssistant() : openAssistant())}
      aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
      title={open ? 'Close assistant' : 'AI Business Assistant'}
      className={cn(
        'fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full shadow-dialog transition-all duration-200',
        open
          ? 'bg-muted text-foreground hover:bg-muted/80'
          : 'bg-primary text-primary-foreground hover:scale-105 hover:bg-primary/90'
      )}
    >
      {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
    </button>
  );
}
