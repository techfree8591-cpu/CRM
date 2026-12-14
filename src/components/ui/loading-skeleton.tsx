import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

interface CardSkeletonProps {
  className?: string;
}

/** Matches the default <Card> geometry: 1px hairline, p-4, title/value/footnote. */
export function CardSkeleton({ className }: CardSkeletonProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-border',
        className
      )}
    >
      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="h-7 w-24" />
      <Skeleton className="h-3 w-36" />
    </div>
  );
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

/** Matches a dense data table: header hairline + rows with a leading column. */
export function TableSkeleton({ rows = 5, columns = 4, className }: TableSkeletonProps) {
  return (
    <div className={cn('overflow-hidden rounded-xl ring-1 ring-border', className)}>
      <div className="flex items-center gap-4 border-b border-border bg-surface-2/40 px-4 py-2.5">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className={cn('h-3', i === 0 ? 'w-32' : 'w-16')} />
        ))}
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, row) => (
          <div key={row} className="flex items-center gap-4 px-4 py-3">
            {Array.from({ length: columns }).map((_, col) => (
              <Skeleton
                key={col}
                className={cn('h-3.5', col === 0 ? 'w-40' : 'w-20')}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatsCardSkeleton({ className }: CardSkeletonProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-border',
        className
      )}
    >
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

export function PageHeaderSkeleton({ className }: CardSkeletonProps) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="space-y-2">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-3.5 w-64" />
      </div>
      <Skeleton className="h-8 w-28" />
    </div>
  );
}
