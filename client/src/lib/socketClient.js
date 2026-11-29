import { useEffect } from 'react';
import { api } from '../app/api.js';
import { clearCredentials } from '../features/auth/authSlice.js';
import {
  resetRealtime,
  setConnectionStatus,
  setLastOrderEvent,
  setMarketStatus,
  upsertQuote,
} from '../features/realtime/realtimeSlice.js';
import { addToast } from '../features/ui/toastSlice.js';
import { clientEnv } from './env.js';

const MAX_CLIENT_SUBSCRIPTIONS = 50;
const AUTH_ERROR_MESSAGES = new Set([
  'UNAUTHENTICATED',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_NOT_ACTIVE',
  'ROLE_CHANGED',
]);

let customSocketFactory = null;
let activeSocket = null;
let boundStore = null;
let currentToken = null;
let lastConnectedToken = null;
let isConnecting = false;
const symbolRefCounts = new Map();

/**
 * Allows tests to inject a deterministic fake `io` factory without network sockets.
 */
export function setSocketFactoryForTest(factory) {
  customSocketFactory = factory || null;
}

/**
 * Tears down any active socket and clears client subscription ref-counts (used on logout/tests).
 */
export function resetSocketClientForTest() {
  if (activeSocket) {
    activeSocket.removeAllListeners?.();
    activeSocket.disconnect?.();
    activeSocket = null;
  }
  boundStore = null;
  currentToken = null;
  lastConnectedToken = null;
  isConnecting = false;
  symbolRefCounts.clear();
}

function getActiveSymbols() {
  return [...symbolRefCounts.keys()].slice(0, MAX_CLIENT_SUBSCRIPTIONS);
}

async function resolveIoFactory() {
  if (customSocketFactory) return customSocketFactory;
  const mod = await import('socket.io-client');
  return mod.io;
}

function notifyOrderToast(store, order) {
  if (!order?.symbol) return;
  if (order.status === 'EXECUTED') {
    store.dispatch(
      addToast({
        type: 'success',
        title: `${order.symbol} Order Executed`,
        message: `${order.side} ${order.quantity} filled${order.avgFillPrice ? ` @ $${order.avgFillPrice}` : ''}.`,
      }),
    );
  } else if (order.status === 'EXPIRED') {
    store.dispatch(
      addToast({
        type: 'info',
        title: `${order.symbol} Order Expired`,
        message: `${order.side} ${order.quantity} limit order expired.`,
      }),
    );
  }
}

function handleSocketAuthError(store, message) {
  store.dispatch(setConnectionStatus({ status: 'disconnected', error: message }));
  if (message === 'ACCOUNT_SUSPENDED' || message === 'ROLE_CHANGED') {
    store.dispatch(
      addToast({
        type: 'error',
        title: 'Session terminated',
        message:
          message === 'ACCOUNT_SUSPENDED'
            ? 'Your account has been suspended.'
            : 'Your permissions changed. Please sign in again.',
      }),
    );
    store.dispatch(clearCredentials());
  }
}

function bindSocketEvents(socket, store) {
  socket.on('connect', () => {
    lastConnectedToken = currentToken;
    store.dispatch(setConnectionStatus({ status: 'connected', error: null }));
    const symbols = getActiveSymbols();
    if (symbols.length > 0) {
      socket.emit('stock:subscribe', { symbols });
    }
  });

  socket.on('disconnect', (reason) => {
    if (
      reason === 'io server disconnect' &&
      currentToken &&
      lastConnectedToken &&
      currentToken !== lastConnectedToken
    ) {
      store.dispatch(setConnectionStatus({ status: 'reconnecting', error: null }));
      socket.auth = (cb) => cb({ token: currentToken });
      socket.connect();
      return;
    }
    const nextStatus = reason === 'io server disconnect' ? 'disconnected' : 'reconnecting';
    store.dispatch(setConnectionStatus({ status: nextStatus, error: reason || null }));
  });

  socket.on('connect_error', (err) => {
    const msg = err?.message || 'Socket connection error';
    if (AUTH_ERROR_MESSAGES.has(msg)) {
      handleSocketAuthError(store, msg);
      return;
    }
    store.dispatch(setConnectionStatus({ status: 'reconnecting', error: msg }));
  });

  socket.io?.on?.('reconnect_attempt', () => {
    store.dispatch(setConnectionStatus({ status: 'reconnecting', error: null }));
  });

  socket.io?.on?.('reconnect_failed', () => {
    store.dispatch(setConnectionStatus({ status: 'disconnected', error: 'Reconnection failed' }));
  });

  socket.on('quote:update', (quote) => {
    store.dispatch(upsertQuote(quote));
  });

  socket.on('order:update', (payload) => {
    const order = payload?.order || payload;
    store.dispatch(setLastOrderEvent(order));
    store.dispatch(api.util.invalidateTags(['Order', 'Trade', 'Portfolio', 'Transaction']));
    notifyOrderToast(store, order);
  });

  socket.on('portfolio:update', () => {
    store.dispatch(api.util.invalidateTags(['Portfolio', 'Transaction']));
  });

  socket.on('market:status', (payload) => {
    store.dispatch(setMarketStatus(payload?.status || payload));
    store.dispatch(api.util.invalidateTags(['MarketStatus']));
  });

  socket.on('system:notice', (notice) => {
    store.dispatch(
      addToast({
        type: notice?.severity === 'warning' ? 'warning' : 'info',
        title: notice?.title || 'Platform Notice',
        message: notice?.message || '',
      }),
    );
    store.dispatch(api.util.invalidateTags(['Stock']));
  });
}

async function ensureConnected(store, accessToken) {
  boundStore = store;
  currentToken = accessToken;

  if (activeSocket) {
    activeSocket.auth = (cb) => cb({ token: currentToken });
    if (!activeSocket.connected) {
      activeSocket.connect();
    }
    return;
  }

  if (isConnecting) return;
  isConnecting = true;
  try {
    const ioFactory = await resolveIoFactory();
    if (!currentToken || !boundStore) return;
    const { VITE_WS_URL } = clientEnv;
    const socket = ioFactory(VITE_WS_URL || undefined, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      randomizationFactor: 0.25,
      auth: (cb) => cb({ token: currentToken }),
    });
    activeSocket = socket;
    bindSocketEvents(socket, boundStore);
  } finally {
    isConnecting = false;
  }
}

export function subscribeSymbols(symbols) {
  const added = [];
  for (const raw of symbols) {
    const sym = String(raw || '')
      .trim()
      .toUpperCase();
    if (!sym) continue;
    const prev = symbolRefCounts.get(sym) || 0;
    if (prev === 0 && symbolRefCounts.size < MAX_CLIENT_SUBSCRIPTIONS) {
      added.push(sym);
    }
    symbolRefCounts.set(sym, prev + 1);
  }

  if (added.length > 0 && activeSocket?.connected) {
    activeSocket.emit('stock:subscribe', { symbols: added });
  }
}

export function unsubscribeSymbols(symbols) {
  const removed = [];
  for (const raw of symbols) {
    const sym = String(raw || '')
      .trim()
      .toUpperCase();
    if (!sym) continue;
    const prev = symbolRefCounts.get(sym) || 0;
    if (prev <= 1) {
      symbolRefCounts.delete(sym);
      removed.push(sym);
    } else {
      symbolRefCounts.set(sym, prev - 1);
    }
  }

  if (removed.length > 0 && activeSocket?.connected) {
    activeSocket.emit('stock:unsubscribe', { symbols: removed });
  }
}

/**
 * Syncs Socket.IO connection lifecycle cleanly with the Redux auth accessToken.
 */
export function useRealtimeConnection(store, accessToken) {
  useEffect(() => {
    if (!accessToken) {
      if (activeSocket) {
        activeSocket.removeAllListeners?.();
        activeSocket.disconnect?.();
        activeSocket = null;
      }
      currentToken = null;
      store.dispatch(resetRealtime());
      return undefined;
    }

    store.dispatch(setConnectionStatus({ status: 'reconnecting', error: null }));
    void ensureConnected(store, accessToken);
    return undefined;
  }, [store, accessToken]);
}

/**
 * Ref-counted symbol subscription hook for Watchlist, Stock Detail, and Trade Terminal.
 */
export function useStockSubscription(symbolsInput) {
  const list = Array.isArray(symbolsInput) ? symbolsInput : [symbolsInput];
  const unique = [
    ...new Set(
      list
        .map((s) =>
          String(s || '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  ].sort();
  const key = unique.join(',');

  useEffect(() => {
    if (!key) return undefined;
    const symbols = key.split(',');
    subscribeSymbols(symbols);
    return () => {
      unsubscribeSymbols(symbols);
    };
  }, [key]);
}
