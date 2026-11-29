import { sendSuccess } from '../utils/apiResponse.js';

export function createPortfolioController({ portfolioService }) {
  return {
    async getSummary(req, res) {
      const summary = await portfolioService.getSummary(req.auth.userId);
      return sendSuccess(res, 200, { summary });
    },

    async getHoldings(req, res) {
      const result = await portfolioService.getHoldings(req.auth.userId);
      return sendSuccess(res, 200, result);
    },

    async getAllocation(req, res) {
      const allocation = await portfolioService.getAllocation(req.auth.userId);
      return sendSuccess(res, 200, { allocation });
    },

    async getPerformance(req, res) {
      const performance = await portfolioService.getPerformance(req.auth.userId, req.query);
      return sendSuccess(res, 200, { performance });
    },

    async listTransactions(req, res) {
      const { transactions, meta } = await portfolioService.listTransactions(
        req.auth.userId,
        req.query,
      );
      return sendSuccess(res, 200, { transactions }, meta);
    },

    async listTrades(req, res) {
      const { trades, meta } = await portfolioService.listTrades(req.auth.userId, req.query);
      return sendSuccess(res, 200, { trades }, meta);
    },
  };
}
