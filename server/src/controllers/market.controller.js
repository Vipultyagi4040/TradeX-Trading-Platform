import { createHash } from 'node:crypto';
import { sendSuccess } from '../utils/apiResponse.js';

export function createMarketController({ marketDataService }) {
  return {
    async listStocks(req, res) {
      const { stocks, meta } = await marketDataService.listStocks(req.query);
      return sendSuccess(res, 200, { stocks }, meta);
    },

    async getStockDetails(req, res) {
      const stock = await marketDataService.getStockDetails(req.params.symbol);
      return sendSuccess(res, 200, { stock });
    },

    async getHistory(req, res) {
      const history = await marketDataService.getHistory(req.params.symbol, req.query.range);
      const etag = `"${createHash('sha256').update(JSON.stringify(history)).digest('hex').slice(0, 16)}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'private, max-age=60');
      if (req.get('if-none-match') === etag) {
        return res.status(304).send();
      }
      return sendSuccess(res, 200, history);
    },

    async getCompanyProfile(req, res) {
      const profile = await marketDataService.getCompanyProfile(req.params.symbol);
      return sendSuccess(res, 200, { profile });
    },

    async getOverview(_req, res) {
      const overview = await marketDataService.getOverview();
      return sendSuccess(res, 200, overview);
    },

    async getTrending(_req, res) {
      const stocks = await marketDataService.getTrending();
      return sendSuccess(res, 200, { stocks });
    },

    async getMovers(req, res) {
      const stocks = await marketDataService.getMovers(req.query.type);
      return sendSuccess(res, 200, { type: req.query.type, stocks });
    },

    async getMarketStatus(_req, res) {
      const status = await marketDataService.getMarketStatus();
      return sendSuccess(res, 200, { marketStatus: status });
    },
  };
}
