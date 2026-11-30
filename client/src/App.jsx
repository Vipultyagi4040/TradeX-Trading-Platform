import { lazy, Suspense, useEffect } from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { store } from './app/store.js';
import { AppShell } from './components/AppShell.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { SkeletonRows } from './components/FeedbackStates.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { AdminRoute } from './features/auth/AdminRoute.jsx';
import { ProtectedRoute } from './features/auth/ProtectedRoute.jsx';
import { useAuthBootstrap } from './features/auth/useAuthBootstrap.js';
import { initThemeOnStartup, subscribeToSystemThemeChange } from './lib/theme.js';
import LandingPage from './pages/public/LandingPage.jsx';

const LoginPage = lazy(() => import('./pages/public/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/public/RegisterPage.jsx'));
const HeroPreviewPage = lazy(() => import('./pages/public/HeroPreviewPage.jsx'));
const RoyalLandingPage = lazy(() => import('./pages/public/RoyalLandingPage.jsx'));
const GlassyPreviewPage = lazy(() => import('./pages/public/GlassyPreviewPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/public/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/public/ResetPasswordPage.jsx'));

const DashboardPage = lazy(() => import('./pages/user/DashboardPage.jsx'));
const MarketPage = lazy(() => import('./pages/user/MarketPage.jsx'));
const StockDetailPage = lazy(() => import('./pages/user/StockDetailPage.jsx'));
const TerminalPage = lazy(() => import('./pages/user/TerminalPage.jsx'));
const PortfolioPage = lazy(() => import('./pages/user/PortfolioPage.jsx'));
const FundsPage = lazy(() => import('./pages/user/FundsPage.jsx'));
const ReferralPage = lazy(() => import('./pages/user/ReferralPage.jsx'));
const WatchlistPage = lazy(() => import('./pages/user/WatchlistPage.jsx'));
const OrdersPage = lazy(() => import('./pages/user/OrdersPage.jsx'));
const HistoryPage = lazy(() => import('./pages/user/HistoryPage.jsx'));
const ProfilePage = lazy(() => import('./pages/user/ProfilePage.jsx'));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage.jsx'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage.jsx'));
const AdminStocksPage = lazy(() => import('./pages/admin/AdminStocksPage.jsx'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage.jsx'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage.jsx'));

function RouteSuspense({ children }) {
  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl p-6">
            <SkeletonRows rows={5} label="Loading page" />
          </div>
        }
      >
        <div className="animate-page-enter">{children}</div>
      </Suspense>
    </ErrorBoundary>
  );
}

export function AppRoutes() {
  useAuthBootstrap();

  useEffect(() => {
    initThemeOnStartup();
    return subscribeToSystemThemeChange();
  }, []);

  return (
    <>
      <ToastContainer />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/royal"
          element={
            <RouteSuspense>
              <RoyalLandingPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/hero"
          element={
            <RouteSuspense>
              <HeroPreviewPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/glassy"
          element={
            <RouteSuspense>
              <GlassyPreviewPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/login"
          element={
            <RouteSuspense>
              <LoginPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/register"
          element={
            <RouteSuspense>
              <RegisterPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <RouteSuspense>
              <ForgotPasswordPage />
            </RouteSuspense>
          }
        />
        <Route
          path="/reset-password"
          element={
            <RouteSuspense>
              <ResetPasswordPage />
            </RouteSuspense>
          }
        />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route
              path="/dashboard"
              element={
                <RouteSuspense>
                  <DashboardPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/market"
              element={
                <RouteSuspense>
                  <MarketPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/stocks/:symbol"
              element={
                <RouteSuspense>
                  <StockDetailPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/terminal"
              element={
                <RouteSuspense>
                  <TerminalPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/portfolio"
              element={
                <RouteSuspense>
                  <PortfolioPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/positions"
              element={
                <RouteSuspense>
                  <PortfolioPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/funds"
              element={
                <RouteSuspense>
                  <FundsPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/referral"
              element={
                <RouteSuspense>
                  <ReferralPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/watchlist"
              element={
                <RouteSuspense>
                  <WatchlistPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/orders"
              element={
                <RouteSuspense>
                  <OrdersPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/history"
              element={
                <RouteSuspense>
                  <HistoryPage />
                </RouteSuspense>
              }
            />
            <Route
              path="/profile"
              element={
                <RouteSuspense>
                  <ProfilePage />
                </RouteSuspense>
              }
            />

            <Route element={<AdminRoute />}>
              <Route
                path="/admin"
                element={
                  <RouteSuspense>
                    <AdminDashboardPage />
                  </RouteSuspense>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <RouteSuspense>
                    <AdminUsersPage />
                  </RouteSuspense>
                }
              />
              <Route
                path="/admin/stocks"
                element={
                  <RouteSuspense>
                    <AdminStocksPage />
                  </RouteSuspense>
                }
              />
              <Route
                path="/admin/orders"
                element={
                  <RouteSuspense>
                    <AdminOrdersPage />
                  </RouteSuspense>
                }
              />
              <Route
                path="/admin/audit"
                element={
                  <RouteSuspense>
                    <AdminAuditPage />
                  </RouteSuspense>
                }
              />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </Provider>
  );
}
