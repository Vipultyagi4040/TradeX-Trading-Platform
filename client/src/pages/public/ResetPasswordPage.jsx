import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { GlassyAuthShell } from '../../components/layout/GlassyShell.jsx';
import { GlassButton, GlassInput, GlassPanel } from '../../components/ui/index.js';
import { extractErrorMessage } from '../../lib/formatters.js';

const resetSchema = z.object({
  token: z.string().trim().min(10, 'Valid reset token is required'),
  password: z.string().min(12, 'Minimum 12 characters').max(128),
});

function ResetSuccessView() {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-gain-border bg-gain-surface p-4 text-xs text-gain-text">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gain-text" aria-hidden="true" />
        <span>Password updated. You can now sign in with your new password.</span>
      </div>
      <Link to="/login" className="gd-primary w-full justify-center">
        <span>Go to sign in</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

function ResetPasswordForm({
  register,
  errors,
  isSubmitting,
  showPassword,
  onTogglePassword,
  onSubmit,
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <GlassInput
        id="reset-token"
        type="text"
        label="Reset token"
        icon={KeyRound}
        inputClassName="font-mono text-xs"
        placeholder="Paste reset token"
        error={errors.token?.message}
        errorRole={undefined}
        {...register('token')}
      />

      <GlassInput
        id="reset-password"
        type={showPassword ? 'text' : 'password'}
        label="New password"
        autoComplete="new-password"
        icon={Lock}
        placeholder="Minimum 12 characters"
        error={errors.password?.message}
        errorRole={undefined}
        suffix={
          <button
            type="button"
            onClick={onTogglePassword}
            aria-label={showPassword ? 'Hide secret' : 'Show secret'}
            className="rounded-lg p-1 text-content-secondary hover:text-content-primary"
          >
            {showPassword ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        }
        {...register('password')}
      />

      <GlassButton type="submit" loading={isSubmitting} rightIcon={ArrowRight} className="w-full">
        {isSubmitting ? 'Updating...' : 'Reset password'}
      </GlassButton>
    </form>
  );
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      token: searchParams.get('token') || '',
      password: '',
    },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      const client = getBoundApiClient();
      await client.post('/auth/reset-password', values);
      setDone(true);
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Invalid or expired reset token.'));
    }
  }

  return (
    <GlassyAuthShell
      subtitle="Update Credentials"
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
              Choose a new password
            </h1>
            <p className="mt-1 text-xs text-content-secondary">
              Enter your reset token and select a password of at least 12 characters.
            </p>
          </div>

          {serverError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-loss-border bg-loss-surface p-3.5 text-xs text-loss-text"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-loss-surface text-[10px] font-bold text-loss-text">
                !
              </span>
              <span>{serverError}</span>
            </div>
          ) : null}

          {done ? (
            <ResetSuccessView />
          ) : (
            <ResetPasswordForm
              register={register}
              errors={errors}
              isSubmitting={isSubmitting}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((prev) => !prev)}
              onSubmit={handleSubmit(onSubmit)}
            />
          )}

          {done ? null : (
            <div className="mt-6 border-t border-border-subtle pt-5 text-center text-xs">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary transition-colors hover:text-brand"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to sign in</span>
              </Link>
            </div>
          )}
        </GlassPanel>
      </div>
    </GlassyAuthShell>
  );
}
