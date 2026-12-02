import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
  User,
} from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { GlassyAuthShell } from '../../components/layout/GlassyShell.jsx';
import { GlassButton, GlassInput, GlassPanel, StatusBadge } from '../../components/ui/index.js';
import { setCredentials } from '../../features/auth/authSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage, scorePasswordStrength } from '../../lib/formatters.js';

const registerSchema = z.object({
  displayName: z.string().trim().min(1, 'Display name is required').max(60),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,30}$/, '3-30 alphanumeric or underscore characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128, 'Password must be 128 characters or fewer'),
});

const STRENGTH_COLORS = ['bg-[var(--gd-track)]', 'bg-loss', 'bg-warn', 'bg-warn', 'bg-gain'];

function RegisterHeroPane() {
  return (
    <GlassPanel
      variant="subtle"
      className="hidden lg:flex lg:col-span-5 flex-col justify-between p-8"
      aria-label="Platform overview"
    >
      <div className="space-y-6">
        <StatusBadge status="SIMULATED" tone="teal">
          <Sparkles className="h-3 w-3" aria-hidden="true" /> Virtual Trading Account
        </StatusBadge>
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight text-content-primary leading-tight">
            Start with $100,000.00 in virtual USD.
          </h2>
          <p className="mt-3 text-xs text-content-secondary leading-relaxed">
            Open a paper-trading account to test order types, follow US equities, and review your
            portfolio performance without risking real money.
          </p>
        </div>

        <div className="grid gap-3">
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>Zero real money required</span>
          </div>
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>Candlestick charts &amp; volume bars</span>
          </div>
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>Market &amp; Day/GTC limit orders</span>
          </div>
        </div>
      </div>

      <div className="pt-6 border-t border-border-subtle flex items-center justify-between text-[11px] text-content-muted">
        <span>TradeX Paper Simulator</span>
        <span>Educational Environment</span>
      </div>
    </GlassPanel>
  );
}

function PasswordStrengthBar({ strength }) {
  return (
    <div className="mt-2.5 space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-content-secondary font-medium">Strength: {strength.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 rounded-full bg-[var(--gd-track)] p-1">
        {[1, 2, 3, 4].map((step) => {
          const filled = strength.score >= step;
          const bg = filled ? STRENGTH_COLORS[strength.score] || 'bg-gain' : 'bg-transparent';
          return <div key={step} className={`h-1.5 rounded-full transition-colors ${bg}`} />;
        })}
      </div>
    </div>
  );
}

function RegisterAlerts({ serverError, infoMessage }) {
  return (
    <>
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

      {infoMessage ? (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-gain-border bg-gain-surface p-3.5 text-xs text-gain-text"
        >
          <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0 mt-0.5" aria-hidden="true" />
          <span>{infoMessage}</span>
        </div>
      ) : null}
    </>
  );
}

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', username: '', email: '', password: '' },
  });

  const pwValue = watch('password');
  const strength = scorePasswordStrength(pwValue);

  async function onSubmit(values) {
    setServerError('');
    setInfoMessage('');
    try {
      const client = getBoundApiClient();
      const res = await client.post('/auth/register', values);
      const data = res.data.data || {};
      if (data.accessToken && data.user) {
        dispatch(setCredentials({ accessToken: data.accessToken, user: data.user }));
        dispatch(
          addToast({
            type: 'success',
            title: 'Account created',
            message: 'Funded with $100,000.00 virtual starting cash.',
          }),
        );
        navigate('/dashboard', { replace: true });
      } else {
        setInfoMessage('Registration received. Check your email to verify your account.');
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Registration could not be completed.'));
    }
  }

  return (
    <GlassyAuthShell
      subtitle="Open Account"
      topBanner={<DisclaimerBanner />}
      headerActions={
        <Link to="/login" className="gd-secondary">
          Sign in
        </Link>
      }
    >
      <div className="mx-auto grid max-w-5xl gap-6 py-4 lg:grid-cols-12 lg:items-stretch">
        <RegisterHeroPane />

        <div className="lg:col-span-7 flex items-center justify-center">
          <GlassPanel className="w-full max-w-md p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-extrabold tracking-tight text-content-primary">
                Create account
              </h1>
              <p className="mt-1 text-xs text-content-secondary">
                Start with $100,000.00 in virtual USD cash.
              </p>
            </div>

            <RegisterAlerts serverError={serverError} infoMessage={infoMessage} />

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <GlassInput
                id="reg-display-name"
                label="Display name"
                placeholder="e.g. Alex Trader"
                autoComplete="name"
                icon={User}
                error={errors.displayName?.message}
                errorRole={undefined}
                {...register('displayName')}
              />

              <GlassInput
                id="reg-username"
                label="Username"
                placeholder="e.g. alex_trader"
                autoComplete="username"
                icon={AtSign}
                error={errors.username?.message}
                errorRole={undefined}
                {...register('username')}
              />

              <GlassInput
                id="reg-email"
                type="email"
                label="Email address"
                placeholder="alex@example.com"
                autoComplete="email"
                icon={Mail}
                error={errors.email?.message}
                errorRole={undefined}
                {...register('email')}
              />

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-content-secondary"
                  >
                    Password (12+ chars)
                  </label>
                  <span className="text-[11px] text-content-muted tabular-nums">
                    {pwValue?.length || 0} chars
                  </span>
                </div>
                <GlassInput
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  icon={Lock}
                  placeholder="Minimum 12 characters"
                  error={errors.password?.message}
                  errorRole={undefined}
                  suffix={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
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
                <PasswordStrengthBar strength={strength} />
              </div>

              <GlassButton
                type="submit"
                loading={isSubmitting}
                rightIcon={ArrowRight}
                className="w-full mt-2"
              >
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </GlassButton>
            </form>

            <div className="mt-6 flex items-center justify-center gap-2.5 border-t border-border-subtle pt-5 text-xs text-content-secondary">
              <span>Already have an account?</span>
              <Link to="/login" className="font-bold text-brand hover:underline">
                Sign in
              </Link>
            </div>
          </GlassPanel>
        </div>
      </div>
    </GlassyAuthShell>
  );
}
