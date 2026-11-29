import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { buildCorsOptions } from '../config/cors.js';
import { logger } from '../config/logger.js';
import { USER_STATUSES } from '../constants/roles.js';
import { Stock, User } from '../models/index.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { SYMBOL_PARAM_RE } from '../validators/market.validator.js';

const MAX_SYMBOLS_PER_SOCKET = 50;
const MAX_SOCKETS_PER_USER = 5;
const SOCKET_EVENT_WINDOW_MS = 10_000;
const SOCKET_EVENT_MAX_PER_WINDOW = 20;
const QUOTE_THROTTLE_MS = 1_000;
const MAX_PAYLOAD_BYTES = 10 * 1024;

function normalizeSymbolList(payload) {
  if (typeof payload === 'string') return [payload];
  if (Array.isArray(payload)) return payload.filter((s) => typeof s === 'string');
  if (payload && typeof payload === 'object') {
    if (typeof payload.symbol === 'string') return [payload.symbol];
    if (Array.isArray(payload.symbols)) {
      return payload.symbols.filter((s) => typeof s === 'string');
    }
  }
  return null;
}

function checkSocketRateLimit(socket, nowFn) {
  const now = nowFn();
  const recent = (socket.data.eventTimestamps || []).filter(
    (ts) => now - ts < SOCKET_EVENT_WINDOW_MS,
  );
  if (recent.length >= SOCKET_EVENT_MAX_PER_WINDOW) {
    socket.data.eventTimestamps = recent;
    return false;
  }
  recent.push(now);
  socket.data.eventTimestamps = recent;
  return true;
}

function sanitizeQuotePayload(symbol, quote) {
  return {
    symbol: symbol.toUpperCase(),
    price: quote.price,
    previousClose: quote.previousClose ?? null,
    change: quote.change ?? null,
    changePercent: quote.changePercent ?? null,
    asOf: quote.asOf,
    source: quote.source,
    isStale: Boolean(quote.isStale),
  };
}

/**
 * Attaches an authenticated Socket.IO server to `httpServer` implementing:
 * - Handshake JWT + DB active-status/tokenVersion verification (PRD 10.6.1, 19.6)
 * - Auto-joined `user:{userId}` room; `stock:{SYMBOL}` subscriptions validated & capped at 50
 * - Per-socket event rate limiting (20 events / 10 s), 10 KB buffer cap, strict CORS allow-list
 * - Per-symbol quote update throttling (`<= 1/sec/symbol`)
 */
export function createSocketServer({
  httpServer,
  env,
  nowFn = () => Date.now(),
  maxConnectionsPerUser = MAX_SOCKETS_PER_USER,
}) {
  const io = new Server(httpServer, {
    cors: buildCorsOptions(env.CORS_ORIGINS_LIST),
    maxHttpBufferSize: MAX_PAYLOAD_BYTES,
    pingTimeout: 20_000,
    pingInterval: 25_000,
  });

  const quoteThrottleState = new Map();
  const activeSocketsByUser = new Map();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string') {
        return next(new Error('UNAUTHENTICATED'));
      }

      const payload = verifyAccessToken(token, env);
      const user = await User.findById(payload.sub)
        .select('_id role status tokenVersion passwordChangedAt')
        .lean();

      if (!user || user.status !== USER_STATUSES.ACTIVE) {
        return next(new Error('UNAUTHENTICATED'));
      }
      if (typeof payload.tv !== 'number' || user.tokenVersion !== payload.tv) {
        return next(new Error('UNAUTHENTICATED'));
      }
      if (user.passwordChangedAt && typeof payload.iat === 'number') {
        const changedSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
        if (changedSec > payload.iat) {
          return next(new Error('UNAUTHENTICATED'));
        }
      }

      socket.data.auth = {
        userId: user._id.toString(),
        role: user.role,
        expMs: typeof payload.exp === 'number' ? payload.exp * 1000 : null,
      };
      socket.data.subscribedSymbols = new Set();
      socket.data.eventTimestamps = [];
      return next();
    } catch {
      return next(new Error('UNAUTHENTICATED'));
    }
  });

  function scheduleExpiryDisconnect(socket) {
    const expMs = socket.data.auth?.expMs;
    if (!expMs) return null;
    const remainingMs = Math.max(100, expMs - nowFn());
    // Cap timer to avoid 32-bit setTimeout overflow (~24.8 days max)
    const boundedMs = Math.min(remainingMs, 2_000_000_000);
    const timer = setTimeout(() => {
      socket.emit('system:notice', {
        code: 'TOKEN_EXPIRED',
        message: 'Access token expired; reconnect with a fresh token.',
      });
      socket.disconnect(true);
    }, boundedMs);
    timer.unref?.();
    return timer;
  }

  async function handleSubscribe(socket, payload, ack) {
    const respond = typeof ack === 'function' ? ack : () => {};
    if (!checkSocketRateLimit(socket, nowFn)) {
      return respond({
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Socket event rate limit exceeded',
      });
    }

    const rawSymbols = normalizeSymbolList(payload);
    if (!rawSymbols || rawSymbols.length === 0) {
      return respond({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Provide symbols to subscribe',
      });
    }

    const upperSymbols = [...new Set(rawSymbols.map((s) => s.trim().toUpperCase()))];
    if (upperSymbols.some((sym) => !SYMBOL_PARAM_RE.test(sym))) {
      return respond({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid stock symbol format',
      });
    }

    const newOnes = upperSymbols.filter((s) => !socket.data.subscribedSymbols.has(s));
    if (socket.data.subscribedSymbols.size + newOnes.length > MAX_SYMBOLS_PER_SOCKET) {
      return respond({
        ok: false,
        code: 'LIMIT_EXCEEDED',
        message: `Maximum ${MAX_SYMBOLS_PER_SOCKET} stock subscriptions allowed per socket`,
      });
    }

    const catalogMatches = await Stock.find({
      symbol: mongoose.trusted({ $in: upperSymbols }),
      isActive: true,
    })
      .select('symbol')
      .lean();
    const validSet = new Set(catalogMatches.map((d) => d.symbol));
    const unknown = upperSymbols.filter((s) => !validSet.has(s));
    if (unknown.length > 0) {
      return respond({
        ok: false,
        code: 'NOT_FOUND',
        message: `Unknown stock symbol(s): ${unknown.join(', ')}`,
      });
    }

    for (const sym of upperSymbols) {
      socket.data.subscribedSymbols.add(sym);
      socket.join(`stock:${sym}`);
    }

    return respond({ ok: true, subscribed: [...socket.data.subscribedSymbols] });
  }

  function handleUnsubscribe(socket, payload, ack) {
    const respond = typeof ack === 'function' ? ack : () => {};
    if (!checkSocketRateLimit(socket, nowFn)) {
      return respond({
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Socket event rate limit exceeded',
      });
    }

    const rawSymbols = normalizeSymbolList(payload);
    if (!rawSymbols) {
      return respond({ ok: false, code: 'VALIDATION_ERROR', message: 'Invalid payload' });
    }

    for (const raw of rawSymbols) {
      const sym = raw.trim().toUpperCase();
      socket.data.subscribedSymbols.delete(sym);
      socket.leave(`stock:${sym}`);
    }
    return respond({ ok: true, subscribed: [...socket.data.subscribedSymbols] });
  }

  io.on('connection', (socket) => {
    const userId = socket.data.auth.userId;
    const currentConns = activeSocketsByUser.get(userId) || 0;
    if (currentConns >= maxConnectionsPerUser) {
      socket.emit('system:notice', {
        code: 'CONNECTION_LIMIT_EXCEEDED',
        message: 'Maximum concurrent real-time connections reached for this account.',
      });
      socket.disconnect(true);
      return;
    }
    activeSocketsByUser.set(userId, currentConns + 1);
    socket.join(`user:${userId}`);
    const expiryTimer = scheduleExpiryDisconnect(socket);

    socket.on('stock:subscribe', (payload, ack) => {
      handleSubscribe(socket, payload, ack).catch((err) => {
        logger.error({ err, userId }, 'Socket subscribe failed');
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'INTERNAL_ERROR', message: 'Subscription failed' });
        }
      });
    });

    socket.on('stock:unsubscribe', (payload, ack) => {
      handleUnsubscribe(socket, payload, ack);
    });

    socket.on('disconnect', () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      socket.data.subscribedSymbols.clear();
      const remaining = (activeSocketsByUser.get(userId) || 1) - 1;
      if (remaining <= 0) {
        activeSocketsByUser.delete(userId);
      } else {
        activeSocketsByUser.set(userId, remaining);
      }
    });
  });

  function emitQuoteUpdate(symbol, quote) {
    const upper = symbol.toUpperCase();
    const room = `stock:${upper}`;
    const payload = sanitizeQuotePayload(upper, quote);
    const now = nowFn();

    let state = quoteThrottleState.get(upper);
    if (!state) {
      state = { lastSentAt: 0, pendingTimer: null, latestPayload: null };
      quoteThrottleState.set(upper, state);
    }

    const elapsed = now - state.lastSentAt;
    if (elapsed >= QUOTE_THROTTLE_MS) {
      if (state.pendingTimer) {
        clearTimeout(state.pendingTimer);
        state.pendingTimer = null;
      }
      state.lastSentAt = now;
      state.latestPayload = null;
      io.to(room).emit('quote:update', payload);
      return true;
    }

    state.latestPayload = payload;
    if (!state.pendingTimer) {
      state.pendingTimer = setTimeout(() => {
        const pending = state.latestPayload;
        state.pendingTimer = null;
        state.latestPayload = null;
        if (pending) {
          state.lastSentAt = nowFn();
          io.to(room).emit('quote:update', pending);
        }
      }, QUOTE_THROTTLE_MS - elapsed);
      state.pendingTimer.unref?.();
    }
    return false;
  }

  function getActiveSubscribedSymbols() {
    const active = [];
    for (const roomName of io.sockets.adapter.rooms.keys()) {
      if (roomName.startsWith('stock:')) {
        active.push(roomName.slice(6));
      }
    }
    return active;
  }

  return {
    io,
    getActiveSubscribedSymbols,
    emitQuoteUpdate,
    emitOrderUpdate(userId, order) {
      io.to(`user:${userId}`).emit('order:update', { order });
    },
    emitPortfolioUpdate(userId, summary) {
      io.to(`user:${userId}`).emit('portfolio:update', { summary });
    },
    emitMarketStatus(status) {
      io.emit('market:status', { status });
    },
    emitSystemNotice(userIdOrNull, notice) {
      if (userIdOrNull) {
        io.to(`user:${userIdOrNull}`).emit('system:notice', notice);
      } else {
        io.emit('system:notice', notice);
      }
    },
    disconnectUser(userId, reason = 'Account session terminated') {
      const room = `user:${userId}`;
      io.to(room).emit('system:notice', { code: 'SESSION_TERMINATED', message: reason });
      io.in(room).disconnectSockets(true);
    },
    async close() {
      for (const state of quoteThrottleState.values()) {
        if (state.pendingTimer) clearTimeout(state.pendingTimer);
      }
      quoteThrottleState.clear();
      await new Promise((resolve) => io.close(() => resolve()));
    },
  };
}
