import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail, TrendingUp } from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';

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
                Reset your password
              </h1>
              <p className="mt-1 text-xs text-content-secondary">
                Enter your account email and we will send reset instructions.
              </p>
            </div>

            {submittedMsg ? (
              <div
                role="status"
                className="neu-inset mb-5 rounded-xl border border-gain-border bg-gain-surface p-3.5 text-xs text-gain-text flex items-start gap-2.5"
              >
                <CheckCircle2
                  className="h-4 w-4 text-gain-text shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{submittedMsg}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="forgot-email"
                  className="mb-2 block text-xs font-semibold text-content-secondary"
                >
                  Email address
                </label>
                <div className="relative flex items-center">
                  <Mail
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-content-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    aria-invalid={errors.email ? 'true' : undefined}
                    aria-describedby={errors.email ? 'forgot-email-error' : undefined}
                    {...register('email')}
                    className={`neu-inset w-full rounded-2xl pl-10 pr-4 py-3 text-sm text-content-primary ${
                      errors.email ? 'neu-inset-error' : ''
                    }`}
                    placeholder="name@example.com"
                  />
                </div>
                {errors.email ? (
                  <p id="forgot-email-error" className="mt-1.5 text-xs text-loss-text">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-bold tracking-wide disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Sending...' : 'Send reset instructions'}</span>
                {!isSubmitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-border-subtle text-center text-xs">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-semibold text-content-secondary hover:text-brand transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to sign in</span>
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
