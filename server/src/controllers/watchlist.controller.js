import { sendSuccess } from '../utils/apiResponse.js';

export function createWatchlistController({ watchlistService }) {
  return {
    async list(req, res) {
      const items = await watchlistService.list(req.auth.userId);
      return sendSuccess(res, 200, { items });
    },

    async add(req, res) {
      const { created, item } = await watchlistService.add(req.auth.userId, req.body.symbol);
      return sendSuccess(res, created ? 201 : 200, { item });
    },

    async remove(req, res) {
      await watchlistService.remove(req.auth.userId, req.params.symbol);
      return res.status(204).send();
    },
  };
}
