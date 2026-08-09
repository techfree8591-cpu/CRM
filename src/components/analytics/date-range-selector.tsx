'use client';

import { AlertCircle, CalendarRange } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ANALYTICS_PRESET_LABELS, analyticsPresetOrder } from '@/validations/analytics';
import { useAnalyticsStore } from '@/stores/analytics-store';
import { cn } from '@/lib/utils';

interface DateRangeSelectorProps {
  rangeLabel: string | null;
}

export function DateRangeSelector({ rangeLabel }: DateRangeSelectorProps) {
  const preset = useAnalyticsStore((s) => s.preset);
  const customStart = useAnalyticsStore((s) => s.customStart);
  const customEnd = useAnalyticsStore((s) => s.customEnd);
  const setPreset = useAnalyticsStore((s) => s.setPreset);
  const setCustomRange = useAnalyticsStore((s) => s.setCustomRange);

  const invalidCustom =
    preset === 'custom' &&
    customStart !== '' &&
    customEnd !== '' &&
    customStart > customEnd;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:flex">
          <CalendarRange className="h-3.5 w-3.5" />
          Range
        </span>
        {analyticsPresetOrder.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPreset(p)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              preset === p
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            {ANALYTICS_PRESET_LABELS[p]}
          </button>
        ))}
      </div>

      {preset === 'custom' ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={customStart}
            aria-label="Custom start date"
            onChange={(e) => setCustomRange(e.target.value, customEnd)}
            className="w-[150px]"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            value={customEnd}
            aria-label="Custom end date"
            onChange={(e) => setCustomRange(customStart, e.target.value)}
            className="w-[150px]"
          />
          {invalidCustom ? (
            <span className="flex items-center gap-1 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              Start must be on or before end
            </span>
          ) : null}
        </div>
      ) : null}

      {rangeLabel ? (
        <p className="text-xs text-muted-foreground">
          Comparing current period vs the equally-long period before it
        </p>
      ) : null}
    </div>
  );
}
