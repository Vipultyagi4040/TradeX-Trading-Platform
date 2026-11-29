import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDispatch } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { getBoundApiClient } from '../../app/api.js';
import { DisclaimerBanner } from '../../components/DisclaimerBanner.jsx';
import { setCredentials } from '../../features/auth/authSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractErrorMessage } from '../../lib/formatters.js';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

function LoginHeroPane() {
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
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>US Paper Trading Simulator</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-content-primary leading-tight">
            Practice trading stocks with confidence.
          </h2>
          <p className="text-sm text-content-secondary leading-relaxed">
            Place simulated market and limit orders, follow your watchlist, and track your USD
            portfolio and ledger.
          </p>
        </div>

        <div className="mt-10 grid gap-3.5 max-w-sm">
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>$100,000 virtual cash balance</span>
          </div>
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>Candlestick & volume charts</span>
          </div>
          <div className="neu-card flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-medium text-content-secondary">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span>Order tracking & cash ledger history</span>
          </div>
        </div>
      </div>

      <div className="pt-8 border-t border-border-subtle flex items-center justify-between text-xs text-content-muted">
        <span>TradeX Paper Simulator</span>
        <span>Educational Use Only</span>
      </div>
    </aside>
  );
}

function LoginServerError({ serverError }) {
  if (!serverError) return null;
  return (
    <div
      role="alert"
      className="neu-inset mb-5 rounded-xl border border-loss-border bg-loss-surface p-3.5 text-xs text-loss-text flex items-start gap-2.5"
    >
      <span className="h-4 w-4 rounded-full bg-loss-surface text-loss-text flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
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
    <div className="min-h-screen neu-page flex flex-col">
      <DisclaimerBanner />

      <div className="flex-1 grid lg:grid-cols-12">
        <LoginHeroPane />

        <main className="col-span-12 lg:col-span-7 xl:col-span-6 flex flex-col justify-center px-5 py-12 sm:px-12 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <div className="lg:hidden mb-8">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="neu-pill flex h-9 w-9 items-center justify-center rounded-xl text-brand">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="text-xl font-bold tracking-tight text-content-primary">
                  Trade<span className="text-brand">X</span>
                </span>
              </Link>
            </div>

            <div className="neu-card rounded-xl p-7 sm:p-10">
              <div className="mb-7">
                <h1 className="text-2xl font-extrabold tracking-tight text-content-primary">
                  Sign in
                </h1>
                <p className="mt-1.5 text-xs text-content-secondary">
                  Access your paper-trading portfolio.
                </p>
              </div>

              <LoginServerError serverError={serverError} />

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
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
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      aria-invalid={errors.email ? 'true' : undefined}
                      aria-describedby={errors.email ? 'login-email-error' : undefined}
                      {...register('email')}
                      className={`neu-inset w-full rounded-2xl pl-10 pr-4 py-3 text-sm text-content-primary ${
                        errors.email ? 'neu-inset-error' : ''
                      }`}
                      placeholder="name@example.com"
                    />
                  </div>
                  {errors.email ? (
                    <p id="login-email-error" className="mt-1.5 text-xs text-loss-text">
                      {errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-content-secondary"
                    >
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="neu-btn rounded-lg px-2.5 py-1 text-[11px] font-semibold text-brand"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative flex items-center">
                    <Lock
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-content-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      aria-invalid={errors.password ? 'true' : undefined}
                      aria-describedby={errors.password ? 'login-password-error' : undefined}
                      {...register('password')}
                      className={`neu-inset w-full rounded-2xl pl-10 pr-12 py-3 text-sm text-content-primary ${
                        errors.password ? 'neu-inset-error' : ''
                      }`}
                      placeholder="Enter your password"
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
                  {errors.password ? (
                    <p id="login-password-error" className="mt-1.5 text-xs text-loss-text">
                      {errors.password.message}
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-bold tracking-wide disabled:opacity-50 mt-3"
                >
                  <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
                  {!isSubmitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
              </form>

              <div className="mt-7 pt-5 border-t border-border-subtle flex items-center justify-center gap-2.5 text-xs text-content-secondary">
                <span>Don&apos;t have an account?</span>
                <Link
                  to="/register"
                  className="neu-btn inline-flex items-center rounded-xl px-3.5 py-1.5 font-semibold text-brand"
                >
                  Create account
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
