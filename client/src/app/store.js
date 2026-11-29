import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice.js';
import realtimeReducer from '../features/realtime/realtimeSlice.js';
import toastReducer from '../features/ui/toastSlice.js';
import { api, bindStoreToApiClient } from './api.js';

export function createAppStore(preloadedState) {
  const store = configureStore({
    reducer: {
      auth: authReducer,
      realtime: realtimeReducer,
      toast: toastReducer,
      [api.reducerPath]: api.reducer,
    },
    ...(preloadedState ? { preloadedState } : {}),
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
  bindStoreToApiClient(store);
  return store;
}

export const store = createAppStore();
