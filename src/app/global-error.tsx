'use client';

import { useEffect } from 'react';
import './globals.css';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global error boundary]', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <span className="text-2xl" aria-hidden>
              ⚠️
            </span>
          </div>
          <h1 className="mt-5 text-xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            The application hit an unexpected error. Your data is safe — try reloading the page.
          </p>
          <button
            onClick={reset}
            className="mt-8 inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
