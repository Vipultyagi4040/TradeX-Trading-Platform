import { createApi } from '@reduxjs/toolkit/query/react';
import { createApiClient } from '../lib/apiClient.js';
import { clearCredentials, setCredentials } from '../features/auth/authSlice.js';

let boundClient = null;

export function bindStoreToApiClient(store) {
  boundClient = createApiClient({
    getAccessToken: () => store.getState().auth.accessToken,
    onTokenRefreshed: ({ accessToken, user }) => {
      store.dispatch(setCredentials({ accessToken, ...(user ? { user } : {}) }));
    },
    onAuthFailed: () => {
      store.dispatch(clearCredentials());
    },
  });
  return boundClient;
}

export function getBoundApiClient() {
  if (!boundClient) {
    boundClient = createApiClient();
  }
  return boundClient;
}

const axiosBaseQuery =
  () =>
  async ({ url, method = 'GET', data, params, headers }) => {
    try {
      const client = getBoundApiClient();
      const result = await client({ url, method, data, params, headers });
      return { data: result.data };
    } catch (axiosError) {
      return {
        error: {
          status: axiosError?.response?.status || 500,
          data: axiosError?.response?.data || {
            success: false,
            error: { code: 'NETWORK_ERROR', message: axiosError?.message || 'Request failed' },
          },
        },
      };
    }
  };

export const api = createApi({
  reducerPath: 'tradexApi',
  baseQuery: axiosBaseQuery(),
  tagTypes: [
    'User',
    'Sessions',
    'Stock',
    'MarketStatus',
    'Watchlist',
    'Order',
    'Portfolio',
    'Transaction',
    'Trade',
    'AdminStats',
    'AdminUsers',
    'AdminStocks',
    'AdminOrders',
    'AdminAudit',
    'AdminSettings',
  ],
  endpoints: (builder) => ({
    getMe: builder.query({
      query: () => ({ url: '/users/me' }),
      providesTags: ['User'],
    }),
    updateMe: builder.mutation({
      query: (data) => ({ url: '/users/me', method: 'PATCH', data }),
      invalidatesTags: ['User'],
    }),
    getSessions: builder.query({
      query: () => ({ url: '/auth/sessions' }),
      providesTags: ['Sessions'],
    }),
    revokeSession: builder.mutation({
      query: (id) => ({ url: `/auth/sessions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Sessions'],
    }),
    changePassword: builder.mutation({
      query: (data) => ({ url: '/auth/change-password', method: 'POST', data }),
      invalidatesTags: ['Sessions'],
    }),
    logoutAll: builder.mutation({
      query: () => ({ url: '/auth/logout-all', method: 'POST' }),
    }),
    getMarketOverview: builder.query({
      query: () => ({ url: '/market/overview' }),
      providesTags: ['Stock'],
    }),
    getMarketStatus: builder.query({
      query: () => ({ url: '/market/status' }),
      providesTags: ['Stock', 'MarketStatus'],
    }),
    getMarketMovers: builder.query({
      query: (type = 'gainers') => ({ url: '/market/movers', params: { type } }),
      providesTags: ['Stock'],
    }),
    getMarketTrending: builder.query({
      query: () => ({ url: '/market/trending' }),
      providesTags: ['Stock'],
    }),
    getStocks: builder.query({
      query: (params) => ({ url: '/stocks', params }),
      providesTags: ['Stock'],
    }),
    getStockDetail: builder.query({
      query: (symbol) => ({ url: `/stocks/${encodeURIComponent(symbol)}` }),
      providesTags: (_r, _e, symbol) => [{ type: 'Stock', id: symbol }],
    }),
    getStockHistory: builder.query({
      query: ({ symbol, range = '1M' }) => ({
        url: `/stocks/${encodeURIComponent(symbol)}/history`,
        params: { range },
      }),
    }),
    getStockProfile: builder.query({
      query: (symbol) => ({ url: `/stocks/${encodeURIComponent(symbol)}/profile` }),
    }),
    getWatchlist: builder.query({
      query: () => ({ url: '/watchlist' }),
      providesTags: ['Watchlist'],
    }),
    addWatchlist: builder.mutation({
      query: (symbol) => ({ url: '/watchlist', method: 'POST', data: { symbol } }),
      invalidatesTags: ['Watchlist'],
    }),
    removeWatchlist: builder.mutation({
      query: (symbol) => ({ url: `/watchlist/${encodeURIComponent(symbol)}`, method: 'DELETE' }),
      invalidatesTags: ['Watchlist'],
    }),
    estimateOrder: builder.mutation({
      query: (data) => ({ url: '/orders/estimate', method: 'POST', data }),
    }),
    placeOrder: builder.mutation({
      query: ({ body, idempotencyKey }) => ({
        url: '/orders',
        method: 'POST',
        data: body,
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
      invalidatesTags: ['Order', 'Portfolio', 'Transaction', 'Trade'],
    }),
    getOrders: builder.query({
      query: (params) => ({ url: '/orders', params }),
      providesTags: ['Order'],
    }),
    cancelOrder: builder.mutation({
      query: (id) => ({ url: `/orders/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Order', 'Portfolio', 'Transaction'],
    }),
    getPortfolioSummary: builder.query({
      query: () => ({ url: '/portfolio/summary' }),
      providesTags: ['Portfolio'],
    }),
    getPortfolioHoldings: builder.query({
      query: () => ({ url: '/portfolio/holdings' }),
      providesTags: ['Portfolio'],
    }),
    getPortfolioAllocation: builder.query({
      query: () => ({ url: '/portfolio/allocation' }),
      providesTags: ['Portfolio'],
    }),
    getPortfolioPerformance: builder.query({
      query: (range = '1M') => ({ url: '/portfolio/performance', params: { range } }),
      providesTags: ['Portfolio'],
    }),
    getTransactions: builder.query({
      query: (params) => ({ url: '/transactions', params }),
      providesTags: ['Transaction'],
    }),
    getTrades: builder.query({
      query: (params) => ({ url: '/trades', params }),
      providesTags: ['Trade'],
    }),
    getAdminStats: builder.query({
      query: () => ({ url: '/admin/stats' }),
      providesTags: ['AdminStats'],
    }),
    getAdminUsers: builder.query({
      query: (params) => ({ url: '/admin/users', params }),
      providesTags: ['AdminUsers'],
    }),
    updateAdminUserStatus: builder.mutation({
      query: ({ id, status, reason }) => ({
        url: `/admin/users/${id}/status`,
        method: 'PATCH',
        data: { status, reason },
      }),
      invalidatesTags: ['AdminUsers', 'AdminStats', 'AdminAudit'],
    }),
    updateAdminUserRole: builder.mutation({
      query: ({ id, role, password }) => ({
        url: `/admin/users/${id}/role`,
        method: 'PATCH',
        data: { role, password },
      }),
      invalidatesTags: ['AdminUsers', 'AdminAudit'],
    }),
    revokeAdminUserSessions: builder.mutation({
      query: (id) => ({ url: `/admin/users/${id}/revoke-sessions`, method: 'POST' }),
      invalidatesTags: ['AdminAudit'],
    }),
    adjustAdminUserBalance: builder.mutation({
      query: ({ id, amount, reason }) => ({
        url: `/admin/users/${id}/adjust-balance`,
        method: 'POST',
        data: { amount, reason },
      }),
      invalidatesTags: ['AdminUsers', 'AdminAudit'],
    }),
    getAdminStocks: builder.query({
      query: (params) => ({ url: '/admin/stocks', params }),
      providesTags: ['AdminStocks'],
    }),
    createAdminStock: builder.mutation({
      query: (data) => ({ url: '/admin/stocks', method: 'POST', data }),
      invalidatesTags: ['AdminStocks', 'Stock', 'AdminAudit'],
    }),
    toggleAdminStockTrading: builder.mutation({
      query: ({ symbol, isTradable, reason, password }) => ({
        url: `/admin/stocks/${encodeURIComponent(symbol)}/trading`,
        method: 'PATCH',
        data: { isTradable, reason, ...(password ? { password } : {}) },
      }),
      invalidatesTags: ['AdminStocks', 'Stock', 'AdminOrders', 'AdminAudit'],
    }),
    getAdminOrders: builder.query({
      query: (params) => ({ url: '/admin/orders', params }),
      providesTags: ['AdminOrders'],
    }),
    getAdminSuspicious: builder.query({
      query: () => ({ url: '/admin/suspicious' }),
      providesTags: ['AdminAudit'],
    }),
    getAdminAuditLogs: builder.query({
      query: (params) => ({ url: '/admin/audit-logs', params }),
      providesTags: ['AdminAudit'],
    }),
    getAdminSettings: builder.query({
      query: () => ({ url: '/admin/settings' }),
      providesTags: ['AdminSettings'],
    }),
    updateAdminSettings: builder.mutation({
      query: (data) => ({ url: '/admin/settings', method: 'PATCH', data }),
      invalidatesTags: ['AdminSettings', 'AdminAudit', 'Stock', 'MarketStatus'],
    }),
  }),
});

export const {
  useGetMeQuery,
  useUpdateMeMutation,
  useGetSessionsQuery,
  useRevokeSessionMutation,
  useChangePasswordMutation,
  useLogoutAllMutation,
  useGetMarketOverviewQuery,
  useGetMarketStatusQuery,
  useGetMarketMoversQuery,
  useGetMarketTrendingQuery,
  useGetStocksQuery,
  useGetStockDetailQuery,
  useGetStockHistoryQuery,
  useGetStockProfileQuery,
  useGetWatchlistQuery,
  useAddWatchlistMutation,
  useRemoveWatchlistMutation,
  useEstimateOrderMutation,
  usePlaceOrderMutation,
  useGetOrdersQuery,
  useCancelOrderMutation,
  useGetPortfolioSummaryQuery,
  useGetPortfolioHoldingsQuery,
  useGetPortfolioAllocationQuery,
  useGetPortfolioPerformanceQuery,
  useGetTransactionsQuery,
  useGetTradesQuery,
  useGetAdminStatsQuery,
  useGetAdminUsersQuery,
  useUpdateAdminUserStatusMutation,
  useUpdateAdminUserRoleMutation,
  useRevokeAdminUserSessionsMutation,
  useAdjustAdminUserBalanceMutation,
  useGetAdminStocksQuery,
  useCreateAdminStockMutation,
  useToggleAdminStockTradingMutation,
  useGetAdminOrdersQuery,
  useGetAdminSuspiciousQuery,
  useGetAdminAuditLogsQuery,
  useGetAdminSettingsQuery,
  useUpdateAdminSettingsMutation,
} = api;
