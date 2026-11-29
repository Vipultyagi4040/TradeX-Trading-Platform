import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  status: 'idle',
  lastError: null,
  quotesBySymbol: {},
  marketStatus: null,
  lastOrderEvent: null,
};

const realtimeSlice = createSlice({
  name: 'realtime',
  initialState,
  reducers: {
    setConnectionStatus(state, action) {
      const { status, error = null } = action.payload || {};
      state.status = status || 'idle';
      state.lastError = error;
    },
    upsertQuote(state, action) {
      const quote = action.payload;
      if (!quote?.symbol) return;
      state.quotesBySymbol[quote.symbol.toUpperCase()] = quote;
    },
    setMarketStatus(state, action) {
      state.marketStatus = action.payload || null;
    },
    setLastOrderEvent(state, action) {
      state.lastOrderEvent = action.payload || null;
    },
    resetRealtime() {
      return initialState;
    },
  },
});

export const {
  setConnectionStatus,
  upsertQuote,
  setMarketStatus,
  setLastOrderEvent,
  resetRealtime,
} = realtimeSlice.actions;

export const selectRealtimeStatus = (state) => state.realtime?.status || 'idle';
export const selectLiveMarketStatus = (state) => state.realtime?.marketStatus || null;
export const selectLiveQuotesMap = (state) => state.realtime?.quotesBySymbol || {};
export const selectLiveQuote = (symbol) => (state) =>
  symbol ? state.realtime?.quotesBySymbol?.[symbol.toUpperCase()] || null : null;

export default realtimeSlice.reducer;
