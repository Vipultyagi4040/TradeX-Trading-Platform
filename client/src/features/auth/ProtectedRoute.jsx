import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { SkeletonRows } from '../../components/FeedbackStates.jsx';

export function ProtectedRoute() {
  const location = useLocation();
  const { accessToken, bootstrapped } = useSelector((state) => state.auth);

  if (!bootstrapped) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <SkeletonRows rows={4} label="Restoring session" />
      </main>
    );
  }

  if (!accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
