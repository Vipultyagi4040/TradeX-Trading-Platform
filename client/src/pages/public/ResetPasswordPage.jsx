import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, TrendingUp } from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { extractErrorMessage } from '../../lib/formatters.js';

const resetSchema = z.object({
  token: z.string().trim().min(10, 'Valid reset token is required'),
  password: z.string().min(12, 'Minimum 12 characters').max(128),
});

function ResetSuccessView() {
  return (
    <div className="space-y-5">
      <div className="neu-inset rounded-xl border border-gain-border bg-gain-surface p-4 text-xs text-gain-text flex items-start gap-3">
        <CheckCircle2 className="h-5 w-5 text-gain-text shrink-0 mt-0.5" aria-hidden="true" />
        <span>Password updated. You can now sign in with your new password.</span>
      </div>
      <Link
        to="/login"
        className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-bold tracking-wide"
      >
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
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div>
        <label
          htmlFor="reset-token"
          className="mb-2 block text-xs font-semibold text-content-secondary"
        >
          Reset token
        </label>
        <input
          id="reset-token"
          type="text"
          aria-invalid={errors.token ? 'true' : undefined}
          aria-describedby={errors.token ? 'reset-token-error' : undefined}
          {...register('token')}
          className={`neu-inset w-full rounded-2xl px-4 py-3 font-mono text-xs text-content-primary ${
            errors.token ? 'neu-inset-error' : ''
          }`}
          placeholder="Paste reset token"
        />
        {errors.token ? (
          <p id="reset-token-error" className="mt-1.5 text-xs text-loss-text">
            {errors.token.message}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="reset-password"
          className="mb-2 block text-xs font-semibold text-content-secondary"
        >
          New password
        </label>
        <div className="relative flex items-center">
          <input
            id="reset-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            aria-invalid={errors.password ? 'true' : undefined}
            aria-describedby={errors.password ? 'reset-password-error' : undefined}
            {...register('password')}
            className={`neu-inset w-full rounded-2xl pl-4 pr-12 py-3 text-sm text-content-primary ${
              errors.password ? 'neu-inset-error' : ''
            }`}
            placeholder="Minimum 12 characters"
          />
          <button
            type="button"
            onClick={onTogglePassword}
            aria-label={showPassword ? 'Hide secret' : 'Show secret'}
            className="neu-btn absolute right-2 flex h-8 w-8 items-center justify-center rounded-xl text-content-secondary hover:text-content-primary"
          >
            {showPassword ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
        {errors.password ? (
          <p id="reset-password-error" className="mt-1.5 text-xs text-loss-text">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-bold tracking-wide disabled:opacity-50"
      >
        <span>{isSubmitting ? 'Updating...' : 'Reset password'}</span>
        {!isSubmitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
      </button>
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
    <div className="min-h-screen neu-page flex flex-col">
      <DisclaimerBanner />

      <main className="flex-1 flex flex-col justify-center items-center px-4 py-16 sm:px-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <Link to="/" className="inline-flex items-center gap-2.5 mb-4">
              <div className="neu-pill flex h-10 w-10 items-center justify-center rounded-2xl text-brand">
                <TrendingUp className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-2xl font-extrabold tracking-tight text-content-primary">
                Trade<span className="text-brand">X</span>
              </span>
            </Link>
          </div>

          <div className="neu-card rounded-xl p-7 sm:p-10">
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
                className="neu-inset mb-5 rounded-xl border border-loss-border bg-loss-surface p-3.5 text-xs text-loss-text flex items-start gap-2.5"
              >
                <span className="h-4 w-4 rounded-full bg-loss-surface text-loss-text flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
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
              <div className="mt-6 pt-5 border-t border-border-subtle text-center text-xs">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-brand transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to sign in</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
