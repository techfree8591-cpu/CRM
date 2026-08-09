import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

interface CardSkeletonProps {
  className?: string;
}

export function CardSkeleton({ className }: CardSkeletonProps) {
  return (
    <div className={cn('rounded-lg border bg-card p-6', className)}>
      <Skeleton className="h-4 w-[140px] mb-3" />
      <Skeleton className="h-8 w-[100px] mb-2" />
      <Skeleton className="h-3 w-[200px]" />
    </div>
  );
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({ rows = 5, columns = 4, className }: TableSkeletonProps) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center space-x-4">
          {Array.from({ length: columns }).map((_, j) => (
            <Skeleton
              key={j}
              className={cn(
                'h-4',
                j === 0 ? 'w-[200px]' : 'w-[100px]'
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function StatsCardSkeleton({ className }: CardSkeletonProps) {
  return (
    <div className={cn('rounded-lg border bg-card p-6', className)}>
      <Skeleton className="h-4 w-[120px] mb-2" />
      <Skeleton className="h-8 w-[80px] mb-1" />
      <Skeleton className="h-3 w-[100px]" />
    </div>
  );
}

export function PageHeaderSkeleton({ className }: CardSkeletonProps) {
  return (
    <div className={cn('flex items-center justify-between', className)}>
      <div className="space-y-2">
        <Skeleton className="h-8 w-[200px]" />
        <Skeleton className="h-4 w-[300px]" />
      </div>
      <Skeleton className="h-10 w-[120px]" />
    </div>
  );
}
