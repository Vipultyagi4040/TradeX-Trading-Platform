import { useSelector } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';

export function AdminRoute() {
  const { accessToken, user } = useSelector((state) => state.auth);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  if (user?.role !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
