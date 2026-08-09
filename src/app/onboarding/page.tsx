'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { ProfileForm } from '@/components/onboarding/profile-form';
import { useProfileComplete } from '@/hooks/use-profile';
import { useAuth } from '@/components/providers/auth-provider';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { isComplete, isLoading: profileLoading } = useProfileComplete();

  // Redirect to dashboard if profile is already complete
  useEffect(() => {
    if (!authLoading && !profileLoading && isComplete) {
      router.push('/dashboard');
    }
  }, [isComplete, authLoading, profileLoading, router]);

  // Show loading state
  if (authLoading || profileLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!user) {
    router.push('/login');
    return null;
  }

  const handleComplete = () => {
    router.push('/dashboard');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-lg space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome to Freelancer CRM
          </h1>
          <p className="text-muted-foreground">
            Let&apos;s set up your profile to get started. This will only take a minute.
          </p>
        </div>

        {/* Progress indicator */}
        <div className="flex items-center justify-center gap-2">
          <div className="h-2 w-12 rounded-full bg-primary" />
          <div className="h-2 w-12 rounded-full bg-muted" />
        </div>

        {/* Profile Form */}
        <ProfileForm onComplete={handleComplete} />

        {/* Skip option */}
        <div className="text-center">
          <button
            type="button"
            onClick={handleComplete}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip for now →
          </button>
        </div>
      </div>
    </div>
  );
}
