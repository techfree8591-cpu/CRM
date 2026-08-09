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
        compact ? 'px-4 py-8' : 'px-6 py-12',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-full bg-muted',
          compact ? 'h-11 w-11' : 'h-16 w-16'
        )}
      >
        <Icon className={cn('text-muted-foreground', compact ? 'h-5 w-5' : 'h-8 w-8')} />
      </div>
      <h3 className={cn('font-semibold', compact ? 'mt-3 text-sm' : 'mt-4 text-lg')}>
        {title}
      </h3>
      <p
        className={cn(
          'mt-1 text-sm text-muted-foreground',
          compact ? 'max-w-xs text-[13px]' : 'max-w-sm'
        )}
      >
        {description}
      </p>
      {action && (
        <Button onClick={action.onClick} className={compact ? 'mt-4' : 'mt-6'} size={compact ? 'sm' : 'default'}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
