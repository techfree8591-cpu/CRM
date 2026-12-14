'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { Sheet, SheetContent, SheetClose } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

/**
 * RecordSheet — the shared record drawer used by every detail view.
 *
 * Canonical geometry (do not diverge per module):
 *   • right-side slide-over, full width on mobile, capped at max-w-2xl
 *   • sticky title bar with hairline rule, optional media tile + badge + actions
 *   • scrollable body, sticky footer for primary/secondary actions
 *
 * Usage:
 *   <RecordSheet open={open} onOpenChange={setOpen}>
 *     <RecordSheetHeader title="Acme" description="Client" actions={<Button />} />
 *     <RecordSheetBody>…</RecordSheetBody>
 *     <RecordSheetFooter>…</RecordSheetFooter>
 *   </RecordSheet>
 */

interface RecordSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** Extra classes on the sliding surface (rarely needed). */
  className?: string;
}

export function RecordSheet({ open, onOpenChange, children, className }: RecordSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={cn(
          'w-full gap-0 border-border bg-surface-1 p-0 sm:max-w-2xl',
          className
        )}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}

interface RecordSheetHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Leading tile — avatar, colour swatch, icon, etc. */
  media?: React.ReactNode;
  /** Badges / meta chips rendered under the title. */
  meta?: React.ReactNode;
  /** Right-aligned actions (edit, delete, copy link). */
  actions?: React.ReactNode;
  className?: string;
}

export function RecordSheetHeader({
  title,
  description,
  media,
  meta,
  actions,
  className,
}: RecordSheetHeaderProps) {
  return (
    <div
      className={cn(
        'sticky top-0 z-10 flex shrink-0 flex-col gap-3 border-b border-border bg-surface-1/95 px-5 py-4 backdrop-blur-sm',
        className
      )}
    >
      <div className="flex items-start gap-3">
        {media}
        <div className="min-w-0 flex-1">
          <div
            role="heading"
            aria-level={2}
            className="truncate text-[15px] font-semibold leading-6 tracking-tight text-foreground"
          >
            {title}
          </div>
          {description && (
            <p className="truncate text-xs text-muted-foreground">{description}</p>
          )}
          {meta && <div className="mt-2 flex flex-wrap items-center gap-1.5">{meta}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <SheetClose
            render={<button type="button" />}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </SheetClose>
        </div>
      </div>
    </div>
  );
}

interface RecordSheetBodyProps {
  children: React.ReactNode;
  className?: string;
}

export function RecordSheetBody({ children, className }: RecordSheetBodyProps) {
  return (
    <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4', className)}>
      {children}
    </div>
  );
}

interface RecordSheetFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function RecordSheetFooter({ children, className }: RecordSheetFooterProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-between gap-2 border-t border-border bg-surface-1 px-5 py-3',
        className
      )}
    >
      {children}
    </div>
  );
}

/** Sticky tab strip that sits directly under a RecordSheetHeader. */
export function RecordSheetTabBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'shrink-0 border-b border-border px-3',
        'overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      {children}
    </div>
  );
}

/** Label/value row used across record bodies. */
export function RecordSheetField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2', className)}>
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right text-[13px] text-foreground">{children}</span>
    </div>
  );
}
