import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { GlassyAuthShell } from '../../components/layout/GlassyShell.jsx';
import { GlassButton, GlassInput, GlassPanel } from '../../components/ui/index.js';

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export default function ForgotPasswordPage() {
  const [submittedMsg, setSubmittedMsg] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values) {
    try {
      const client = getBoundApiClient();
      await client.post('/auth/forgot-password', values);
    } finally {
      setSubmittedMsg('If an account exists for that email, a password reset link has been sent.');
    }
  }

  return (
    <GlassyAuthShell
      subtitle="Account Recovery"
      topBanner={<DisclaimerBanner />}
      headerActions={
        <Link to="/login" className="gd-secondary">
          Sign in
        </Link>
      }
    >
      <div className="mx-auto flex max-w-md items-center justify-center py-8">
        <GlassPanel className="w-full p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-content-primary">
              Reset your password
            </h1>
            <p className="mt-1 text-xs text-content-secondary">
              Enter your account email and we will send reset instructions.
            </p>
          </div>

          {submittedMsg ? (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-gain-border bg-gain-surface p-3.5 text-xs text-gain-text"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gain-text" aria-hidden="true" />
              <span>{submittedMsg}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <GlassInput
              id="forgot-email"
              type="email"
              label="Email address"
              autoComplete="email"
              icon={Mail}
              placeholder="name@example.com"
              error={errors.email?.message}
              errorRole={undefined}
              {...register('email')}
            />

            <GlassButton
              type="submit"
              loading={isSubmitting}
              rightIcon={ArrowRight}
              className="w-full"
            >
              {isSubmitting ? 'Sending...' : 'Send reset instructions'}
            </GlassButton>
          </form>

          <div className="mt-6 border-t border-border-subtle pt-5 text-center text-xs">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-semibold text-content-secondary transition-colors hover:text-brand"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to sign in</span>
            </Link>
          </div>
        </GlassPanel>
      </div>
    </GlassyAuthShell>
  );
}
