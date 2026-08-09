'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useUpsertProfile } from '@/hooks/use-profile';

const profileFormSchema = z.object({
  full_name: z.string().min(1, 'Full name is required'),
  company_name: z.string().optional(),
  job_title: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  timezone: z.string(),
  currency: z.string(),
});

type ProfileFormData = z.infer<typeof profileFormSchema>;

const timezones = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'Europe/London', label: 'GMT (London)' },
  { value: 'Europe/Paris', label: 'CET (Paris, Berlin)' },
  { value: 'Europe/Moscow', label: 'MSK (Moscow)' },
  { value: 'Asia/Dubai', label: 'GST (Dubai)' },
  { value: 'Asia/Kolkata', label: 'IST (India)' },
  { value: 'Asia/Shanghai', label: 'CST (China)' },
  { value: 'Asia/Tokyo', label: 'JST (Tokyo)' },
  { value: 'Australia/Sydney', label: 'AEST (Sydney)' },
];

const currencies = [
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'CAD', label: 'CAD ($)' },
  { value: 'AUD', label: 'AUD ($)' },
  { value: 'JPY', label: 'JPY (¥)' },
  { value: 'INR', label: 'INR (₹)' },
];

interface ProfileFormProps {
  onComplete: () => void;
  /** Overrides the final submit button label (e.g. "Save Changes"). */
  submitLabel?: string;
  /** Overrides the step-1 continue button label. */
  continueLabel?: string;
}

export function ProfileForm({ onComplete, submitLabel = 'Complete Setup', continueLabel = 'Continue' }: ProfileFormProps) {
  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const upsertProfile = useUpsertProfile();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      full_name: '',
      company_name: '',
      job_title: '',
      phone: '',
      website: '',
      timezone: 'UTC',
      currency: 'USD',
    },
  });

  const selectedTimezone = watch('timezone');
  const selectedCurrency = watch('currency');

  const onSubmit = async (data: ProfileFormData) => {
    try {
      setSubmitError(null);
      await upsertProfile.mutateAsync(data);
      onComplete();
    } catch (error) {
      // Surface the error so a database failure is never silent
      const message = error instanceof Error ? error.message : 'Failed to save profile.';
      setSubmitError(message);
      console.error('Error saving profile:', error);
    }
  };

  const isSubmitting = upsertProfile.isPending;

  return (
    <div className="w-full max-w-lg">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">
                Full Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="full_name"
                placeholder="John Doe"
                {...register('full_name')}
              />
              {errors.full_name && (
                <p className="text-xs text-destructive">{errors.full_name.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="company_name">Company Name</Label>
              <Input
                id="company_name"
                placeholder="Acme Corporation"
                {...register('company_name')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="job_title">Job Title</Label>
              <Input
                id="job_title"
                placeholder="Senior Developer"
                {...register('job_title')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                placeholder="+1 (555) 123-4567"
                {...register('phone')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                placeholder="https://example.com"
                {...register('website')}
              />
            </div>

            <Button
              type="button"
              onClick={() => setStep(2)}
              className="w-full"
            >
              {continueLabel}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {submitError && (
              <div
                role="alert"
                className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              >
                {submitError}
              </div>
            )}
            <div className="space-y-2">
              <Label>Timezone</Label>
              <Select
                value={selectedTimezone}
                onValueChange={(v: string | null) => {
                  if (v) setValue('timezone', v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timezones.map((tz) => (
                    <SelectItem key={tz.value} value={tz.value}>
                      {tz.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Default Currency</Label>
              <Select
                value={selectedCurrency}
                onValueChange={(v: string | null) => {
                  if (v) setValue('currency', v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((curr) => (
                    <SelectItem key={curr.value} value={curr.value}>
                      {curr.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="flex-1"
              >
                Back
              </Button>
              <Button type="submit" disabled={isSubmitting} className="flex-1">
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <Check className="mr-2 h-4 w-4" />
                {submitLabel}
              </Button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
