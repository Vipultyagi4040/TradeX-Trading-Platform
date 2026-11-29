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
  TrendingUp,
  User,
} from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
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

const STRENGTH_COLORS = ['bg-app-subtle', 'bg-loss', 'bg-warn', 'bg-warn', 'bg-gain'];

function RegisterHeroPane() {
  return (
    <aside
      aria-label="Platform overview"
      className="hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between p-12 border-r border-border-subtle relative overflow-hidden"
    >
      <div>
        <Link to="/" className="inline-flex items-center gap-3 group">
          <div className="neu-pill flex h-11 w-11 items-center justify-center rounded-2xl text-brand transition-transform group-hover:scale-105">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-content-primary">
            Trade<span className="text-brand">X</span>
          </span>
        </Link>

        <div className="mt-14 max-w-md space-y-5">
          <div className="neu-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-brand">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Virtual Trading Account</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-content-primary leading-tight">
            Start with $100,000.00 in virtual USD.
          </h2>
          <p className="text-sm text-content-secondary leading-relaxed">
            Open a paper-trading account to test order types, follow US equities, and review your
            portfolio performance without risking real money.
          </p>
        </div>

        <div className="mt-10 grid gap-3.5 max-w-sm">
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>Zero real money required</span>
          </div>
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>Candlestick charts & volume bars</span>
          </div>
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>Market & Day/GTC limit orders</span>
          </div>
        </div>
      </div>

      <div className="pt-8 border-t border-border-subtle flex items-center justify-between text-xs text-content-muted">
        <span>TradeX Paper Simulator</span>
        <span>Educational Environment</span>
      </div>
    </aside>
  );
}

function PasswordStrengthBar({ strength }) {
  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-content-secondary font-medium">Strength: {strength.label}</span>
      </div>
      <div className="neu-inset grid grid-cols-4 gap-1.5 rounded-full p-1">
        {[1, 2, 3, 4].map((step) => {
          const filled = strength.score >= step;
          const bg = filled ? STRENGTH_COLORS[strength.score] || 'bg-gain' : 'bg-transparent';
          return <div key={step} className={`h-1.5 rounded-full transition-colors ${bg}`} />;
        })}
      </div>
    </div>
  );
}

function RegisterTextInput({
  id,
  label,
  error,
  registerProps,
  placeholder,
  icon: Icon,
  type = 'text',
  autoComplete,
}) {
  const errId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-content-secondary">
        {label}
      </label>
      <div className="relative flex items-center">
        {Icon ? (
          <Icon
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-content-muted"
            aria-hidden="true"
          />
        ) : null}
        <input
          id={id}
          type={type}
          autoComplete={autoComplete}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errId : undefined}
          {...registerProps}
          className={`neu-inset w-full rounded-2xl ${Icon ? 'pl-10 pr-4' : 'px-4'} py-3 text-sm text-content-primary ${
            error ? 'neu-inset-error' : ''
          }`}
          placeholder={placeholder}
        />
      </div>
      {error ? (
        <p id={errId} className="mt-1.5 text-xs text-loss-text">
          {error.message}
        </p>
      ) : null}
    </div>
  );
}

function RegisterAlerts({ serverError, infoMessage }) {
  return (
    <>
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

      {infoMessage ? (
        <div
          role="status"
          className="neu-inset mb-5 rounded-xl border border-gain-border bg-gain-surface p-3.5 text-xs text-gain-text flex items-start gap-2.5"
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
    <div className="min-h-screen neu-page flex flex-col">
      <DisclaimerBanner />

      <div className="flex-1 grid lg:grid-cols-12">
        <RegisterHeroPane />

        <main className="col-span-12 lg:col-span-7 xl:col-span-6 flex flex-col justify-center px-5 py-10 sm:px-12 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <div className="lg:hidden mb-6">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="neu-pill flex h-9 w-9 items-center justify-center rounded-xl text-brand">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="text-xl font-bold tracking-tight text-content-primary">
                  Trade<span className="text-brand">X</span>
                </span>
              </Link>
            </div>

            <div className="neu-card rounded-xl p-7 sm:p-9">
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
                <RegisterTextInput
                  id="reg-display-name"
                  label="Display name"
                  placeholder="e.g. Alex Trader"
                  autoComplete="name"
                  icon={User}
                  registerProps={register('displayName')}
                  error={errors.displayName}
                />

                <RegisterTextInput
                  id="reg-username"
                  label="Username"
                  placeholder="e.g. alex_trader"
                  autoComplete="username"
                  icon={AtSign}
                  registerProps={register('username')}
                  error={errors.username}
                />

                <RegisterTextInput
                  id="reg-email"
                  type="email"
                  label="Email address"
                  placeholder="alex@example.com"
                  autoComplete="email"
                  icon={Mail}
                  registerProps={register('email')}
                  error={errors.email}
                />

                <div>
                  <div className="flex items-center justify-between mb-1.5">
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
                  <div className="relative flex items-center">
                    <Lock
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-content-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      aria-invalid={errors.password ? 'true' : undefined}
                      aria-describedby={errors.password ? 'reg-password-error' : undefined}
                      {...register('password')}
                      className={`neu-inset w-full rounded-2xl pl-10 pr-12 py-3 text-sm text-content-primary ${
                        errors.password ? 'neu-inset-error' : ''
                      }`}
                      placeholder="Minimum 12 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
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

                  <PasswordStrengthBar strength={strength} />

                  {errors.password ? (
                    <p id="reg-password-error" className="mt-1.5 text-xs text-loss-text">
                      {errors.password.message}
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-bold tracking-wide disabled:opacity-50 mt-2"
                >
                  <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
                  {!isSubmitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-border-subtle flex items-center justify-center gap-2.5 text-xs text-content-secondary">
                <span>Already have an account?</span>
                <Link
                  to="/login"
                  className="neu-btn inline-flex items-center rounded-xl px-3.5 py-1.5 font-semibold text-brand"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
