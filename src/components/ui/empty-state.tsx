import { type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
  /** Compact sizing for empty areas inside cards/tables. */
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'px-4 py-8' : 'px-6 py-14',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-lg border border-border bg-surface-2/50',
          compact ? 'h-9 w-9' : 'h-12 w-12'
        )}
      >
        <Icon
          className={cn('text-muted-foreground', compact ? 'h-4 w-4' : 'h-5 w-5')}
          strokeWidth={1.75}
        />
      </div>
      <h3
        className={cn(
          'font-medium tracking-tight text-foreground',
          compact ? 'mt-2.5 text-[13px]' : 'mt-3 text-sm'
        )}
      >
        {title}
      </h3>
      <p
        className={cn(
          'mt-1 text-muted-foreground',
          compact ? 'max-w-xs text-xs' : 'max-w-sm text-[13px] leading-relaxed'
        )}
      >
        {description}
      </p>
      {action && (
        <Button
          onClick={action.onClick}
          className={compact ? 'mt-3' : 'mt-4'}
          size="sm"
          variant="outline"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
