import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { getBoundApiClient } from '../../app/api.js';
import { clearCredentials, setBootstrapped, setCredentials } from './authSlice.js';

/**
 * Silently restores an access token in Redux memory on initial app load using the HttpOnly refresh cookie.
 */
export function useAuthBootstrap() {
  const dispatch = useDispatch();
  const { accessToken, bootstrapped } = useSelector((state) => state.auth);

  useEffect(() => {
    if (bootstrapped) return undefined;
    if (accessToken) {
      dispatch(setBootstrapped(true));
      return undefined;
    }

    let cancelled = false;
    (async () => {
      try {
        const client = getBoundApiClient();
        const refreshRes = await client.post('/auth/refresh');
        const token = refreshRes?.data?.data?.accessToken;
        if (!token) {
          if (!cancelled) dispatch(clearCredentials());
          return;
        }
        const meRes = await client.get('/users/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!cancelled) {
          dispatch(
            setCredentials({
              accessToken: token,
              user: meRes?.data?.data?.user || null,
            }),
          );
        }
      } catch {
        if (!cancelled) {
          dispatch(clearCredentials());
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken, bootstrapped, dispatch]);
}
