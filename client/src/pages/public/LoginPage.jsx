import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDispatch } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { GlassyAuthShell } from '../../components/layout/GlassyShell.jsx';
import { GlassButton, GlassInput, GlassPanel, StatusBadge } from '../../components/ui/index.js';
import { setCredentials } from '../../features/auth/authSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage } from '../../lib/formatters.js';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

function LoginHeroPane() {
  return (
    <GlassPanel
      variant="subtle"
      className="hidden lg:flex lg:col-span-5 flex-col justify-between p-8"
      aria-label="Platform overview"
    >
      <div className="space-y-6">
        <StatusBadge status="SIMULATED" tone="teal">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" /> US Paper Trading Simulator
        </StatusBadge>
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight text-content-primary leading-tight">
            Practice trading stocks with confidence.
          </h2>
          <p className="mt-3 text-xs text-content-secondary leading-relaxed">
            Place simulated market and limit orders, follow your watchlist, and track your USD
            portfolio and ledger.
          </p>
        </div>

        <div className="grid gap-3">
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>$100,000 virtual cash balance</span>
          </div>
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>Candlestick &amp; volume charts</span>
          </div>
          <div className="gd-panel flex items-center gap-3 p-3.5 text-xs font-semibold text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain-text shrink-0" aria-hidden="true" />
            <span>Order tracking &amp; cash ledger history</span>
          </div>
        </div>
      </div>

      <div className="pt-6 border-t border-border-subtle flex items-center justify-between text-[11px] text-content-muted">
        <span>TradeX Paper Simulator</span>
        <span>Educational Use Only</span>
      </div>
    </GlassPanel>
  );
}

function LoginServerError({ serverError }) {
  if (!serverError) return null;
  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-2.5 rounded-xl border border-loss-border bg-loss-surface p-3.5 text-xs text-loss-text"
    >
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-loss-surface text-[10px] font-bold text-loss-text">
        !
      </span>
      <span>{serverError}</span>
    </div>
  );
}

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      const client = getBoundApiClient();
      const res = await client.post('/auth/login', values);
      const { accessToken, user } = res.data.data;
      dispatch(setCredentials({ accessToken, user }));
      dispatch(
        addToast({
          type: 'success',
          title: 'Signed in',
          message: `Welcome back, ${user.displayName}.`,
        }),
      );
      const dest = location.state?.from?.pathname || '/dashboard';
      navigate(dest, { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Invalid credentials or account unavailable.'));
    }
  }

  return (
    <GlassyAuthShell
      subtitle="Member Access"
      topBanner={<DisclaimerBanner />}
      headerActions={
        <Link to="/register" className="gd-secondary">
          Create account
        </Link>
      }
    >
      <div className="mx-auto grid max-w-5xl gap-6 py-4 lg:grid-cols-12 lg:items-stretch">
        <LoginHeroPane />

        <div className="lg:col-span-7 flex items-center justify-center">
          <GlassPanel className="w-full max-w-md p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-extrabold tracking-tight text-content-primary">
                Sign in
              </h1>
              <p className="mt-1.5 text-xs text-content-secondary">
                Access your paper-trading portfolio.
              </p>
            </div>

            <LoginServerError serverError={serverError} />

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <GlassInput
                id="login-email"
                type="email"
                label="Email address"
                autoComplete="email"
                icon={Mail}
                placeholder="name@example.com"
                error={errors.email?.message}
                errorRole={undefined}
                {...register('email')}
              />

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-semibold text-content-secondary"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[11px] font-semibold text-brand hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <GlassInput
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  icon={Lock}
                  placeholder="Enter your password"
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
              </div>

              <GlassButton
                type="submit"
                loading={isSubmitting}
                rightIcon={ArrowRight}
                className="w-full mt-2"
              >
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </GlassButton>
            </form>

            <div className="mt-6 flex items-center justify-center gap-2.5 border-t border-border-subtle pt-5 text-xs text-content-secondary">
              <span>Don&apos;t have an account?</span>
              <Link to="/register" className="font-bold text-brand hover:underline">
                Create account
              </Link>
            </div>
          </GlassPanel>
        </div>
      </div>
    </GlassyAuthShell>
  );
}
