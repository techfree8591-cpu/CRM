'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Square, Timer } from 'lucide-react';
import { useActiveTimer, useStopTimer } from '@/hooks/use-time-tracker';
import { cn } from '@/lib/utils';
import type { TimeEntryWithRelations } from '@/types/database';

/** Live HH:MM:SS elapsed for a running timer (1s tick). */
function useElapsed(startIso: string): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now - new Date(startIso).getTime()) / 1000)
  );
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':');
}

function timerLabel(entry: TimeEntryWithRelations): string {
  return entry.project?.name || entry.task?.title || entry.description || 'Untitled timer';
}

/**
 * Running state of the header pill. Keyed on `start_time` by its parent, so a
 * newly started timer mounts with a fresh clock.
 */
function RunningTimerPill({ active }: { active: TimeEntryWithRelations }) {
  const stopTimer = useStopTimer();
  const router = useRouter();
  const elapsed = useElapsed(active.start_time);

  return (
    <div className="flex h-8 items-center overflow-hidden rounded-full border border-border bg-surface-2/60 pl-2.5 pr-1">
      <button
        type="button"
        onClick={() => router.push('/time-tracker')}
        className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
        aria-label={`Active timer: ${timerLabel(active)} — open time tracker`}
      >
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </span>
        <span className="num max-w-[9rem] truncate text-[11px] font-semibold tabular-nums text-foreground">
          {elapsed}
        </span>
        <span className="hidden max-w-[11rem] truncate text-[11px] md:inline">
          {timerLabel(active)}
        </span>
      </button>
      <button
        type="button"
        onClick={() => stopTimer.mutate(active)}
        disabled={stopTimer.isPending}
        className={cn(
          'ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors',
          'hover:bg-destructive/15 hover:text-destructive',
          stopTimer.isPending && 'opacity-50'
        )}
        aria-label="Stop timer"
        title="Stop timer"
      >
        <Square className="h-3 w-3 fill-current" />
      </button>
    </div>
  );
}

/**
 * Persistent running-timer pill for the app header.
 * Shows the live elapsed time of the user's active time entry, links to the
 * Time Tracker, and allows stopping without leaving the current page.
 */
export function TimerPill() {
  const { data: active } = useActiveTimer();
  const router = useRouter();

  if (!active) {
    return (
      <button
        type="button"
        onClick={() => router.push('/time-tracker')}
        className="hidden h-8 items-center gap-1.5 rounded-full border border-border bg-surface-2/40 px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground sm:inline-flex"
        aria-label="Open time tracker"
      >
        <Timer className="h-3.5 w-3.5" />
        Start timer
      </button>
    );
  }

  return <RunningTimerPill key={active.start_time} active={active} />;
}
