'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Keep the full technical detail in the console for debugging — never on screen.
  useEffect(() => {
    console.error('[error boundary]', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
        <AlertTriangle className="h-8 w-8 text-destructive" />
      </div>
      <h1 className="mt-5 text-xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        We hit an unexpected problem loading this page. Try again — if it keeps happening, the
        issue is likely temporary.
      </p>
      <div className="mt-8 flex items-center gap-3">
        <Button onClick={reset} variant="outline">
          Try Again
        </Button>
        <Button nativeButton={false} render={<a href="/dashboard" />}>Back to Dashboard</Button>
      </div>
    </div>
  );
}
