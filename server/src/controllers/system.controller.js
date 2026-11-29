import mongoose from 'mongoose';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createSystemController(env) {
  return {
    health(_req, res) {
      return sendSuccess(res, 200, { status: 'ok' });
    },

    async ready(_req, res) {
      const dbConnected = mongoose.connection.readyState === 1;
      if (!dbConnected) {
        throw new AppError(ERROR_CODES.PROVIDER_UNAVAILABLE, 503, 'Service dependencies not ready');
      }
      if (env.NODE_ENV === 'production') {
        return sendSuccess(res, 200, { status: 'ready' });
      }
      return sendSuccess(res, 200, {
        status: 'ready',
        dependencies: {
          database: 'up',
          marketProvider: env.MARKET_PROVIDER,
        },
      });
    },
  };
}
