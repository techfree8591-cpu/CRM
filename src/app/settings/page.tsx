'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, UserCog } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileForm } from '@/components/onboarding/profile-form';
import { useAuth } from '@/components/providers/auth-provider';

export default function SettingsPage() {
  const router = useRouter();
  const { user, isLoading: authLoading, isProfileComplete } = useAuth();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  if (authLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!user) return null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          title="Settings"
          description="Manage your profile, timezone, and default currency."
          icon={<UserCog className="h-6 w-6" />}
        />

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Profile & Preferences</CardTitle>
            <CardDescription>
              Your timezone and currency drive date ranges and formatting across
              the entire app.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm
              submitLabel="Save Changes"
              continueLabel="Continue"
              onComplete={() => {
                // Stay on settings after a save; auth provider refreshes the profile.
                router.refresh();
              }}
            />
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
