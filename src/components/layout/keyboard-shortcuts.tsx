'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useUIStore } from '@/stores/ui-store';
import { useClientStore } from '@/stores/client-store';
import { useProjectStore } from '@/stores/project-store';
import { useTaskStore } from '@/stores/task-store';
import { useFinanceStore } from '@/stores/finance-store';
import { useKnowledgeStore } from '@/stores/knowledge-store';

/**
 * Global keyboard shortcuts:
 *   C    — create the primary record for the current module
 *          (Client / Project / Task / Invoice / Article); elsewhere it opens
 *          the command palette focused on quick actions.
 *   /    — open the command palette.
 *   Esc  — close the command palette / blur the focused field.
 *
 * Shortcuts never fire while typing in a field, with a modifier held, or while
 * a dialog/sheet is already open.
 */
export function KeyboardShortcuts() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable ||
        target.closest('[role="dialog"], [data-slot="sheet-content"]') !== null
      );
    };

    const isDialogOpen = (): boolean =>
      document.querySelector(
        '[role="dialog"], [data-slot="sheet-content"], [data-slot="dialog-content"]'
      ) !== null;

    const openCreateForCurrentRoute = (): boolean => {
      if (pathname.startsWith('/clients')) {
        useClientStore.getState().openForm();
        return true;
      }
      if (pathname.startsWith('/projects')) {
        useProjectStore.getState().openForm();
        return true;
      }
      if (pathname.startsWith('/tasks')) {
        useTaskStore.getState().openForm();
        return true;
      }
      if (pathname.startsWith('/finance')) {
        useFinanceStore.getState().openInvoiceForm();
        return true;
      }
      if (pathname.startsWith('/knowledge')) {
        useKnowledgeStore.getState().openForm();
        return true;
      }
      if (pathname.startsWith('/time-tracker')) {
        router.push('/time-tracker');
        return true;
      }
      return false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const { key, metaKey, ctrlKey, altKey } = event;
      const ui = useUIStore.getState();

      if (key === 'Escape') {
        if (ui.commandPaletteOpen) {
          event.preventDefault();
          ui.closeCommandPalette();
          return;
        }
        if (isTypingTarget(event.target)) {
          (event.target as HTMLElement).blur();
        }
        return;
      }

      if (metaKey || ctrlKey || altKey) return;
      if (isTypingTarget(event.target) || isDialogOpen()) return;

      if (key === '/') {
        event.preventDefault();
        ui.openCommandPalette();
        return;
      }

      if (key.toLowerCase() === 'c') {
        // Only bare "c" — never swallow Cmd/Ctrl+C or Shift+C.
        if (event.shiftKey) return;
        event.preventDefault();
        if (!openCreateForCurrentRoute()) ui.openCommandPalette();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname, router]);

  return null;
}
