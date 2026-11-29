import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();
import { connectDb, disconnectDb } from './config/db.js';
import { isWeakOrPlaceholderSecret, loadEnvOrExit } from './config/env.js';
import { logger } from './config/logger.js';
import { startBackgroundScheduler } from './jobs/scheduler.js';
import { createSocketServer } from './realtime/socketServer.js';
import { auditService } from './services/audit.service.js';

const env = loadEnvOrExit();
let devReplSet;

async function seedDevelopmentData() {
  const { syncAllIndexesAndValidators } = await import('./scripts/syncIndexes.js');
  await syncAllIndexesAndValidators();

  const { seedStocksAndSettings } = await import('./scripts/seedStocks.js');
  await seedStocksAndSettings({ defaultSimulationMode: env.PAPER_TRADING_SIMULATION_MODE });

  const { seedAdminBootstrap, seedDemoTraderIfMissing } = await import('./scripts/seedAdmin.js');
  if (
    env.ADMIN_BOOTSTRAP_EMAIL &&
    env.ADMIN_BOOTSTRAP_PASSWORD &&
    !isWeakOrPlaceholderSecret(env.ADMIN_BOOTSTRAP_PASSWORD)
  ) {
    try {
      await seedAdminBootstrap({
        email: env.ADMIN_BOOTSTRAP_EMAIL,
        password: env.ADMIN_BOOTSTRAP_PASSWORD,
      });
      logger.info('Default admin user bootstrapped successfully');
    } catch (adminErr) {
      logger.debug({ err: adminErr.message }, 'Admin bootstrap skipped (may already exist)');
    }
  } else {
    logger.debug(
      'Admin bootstrap skipped: configure strong ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD to seed an admin',
    );
  }

  try {
    await seedDemoTraderIfMissing();
    logger.info('Default demo trader user and activity verified');
  } catch (traderErr) {
    logger.debug({ err: traderErr.message }, 'Demo trader bootstrap skipped');
  }
}

async function connectPrimaryOrFallbackDb() {
  try {
    await connectDb(env.MONGODB_URI, { nodeEnv: env.NODE_ENV, serverSelectionTimeoutMS: 5000 });
    return;
  } catch (err) {
    if (env.NODE_ENV === 'development' && process.env.MONGODB_ALLOW_MEMORY_FALLBACK === 'true') {
      logger.warn(
        { err: err.message },
        'Could not connect to external MongoDB. Starting embedded MongoMemoryReplSet for local development...',
      );
      const { MongoMemoryReplSet } = await import('mongodb-memory-server');
      devReplSet = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: 'wiredTiger', name: 'rs0' },
      });
      const localUri = devReplSet.getUri(env.MONGODB_DB_NAME || 'stock_trading_platform');
      logger.info({ db: env.MONGODB_DB_NAME }, 'Embedded MongoDB replica set started');
      await connectDb(localUri, { nodeEnv: env.NODE_ENV });
      return;
    }

    logger.fatal(
      { err: err.message, db: env.MONGODB_DB_NAME },
      'Unable to connect to MongoDB before starting Express server',
    );
    throw err;
  }
}

async function bootstrap() {
  await connectPrimaryOrFallbackDb();

  if (env.NODE_ENV === 'development') {
    await seedDevelopmentData();
  }

  const app = createApp(env);
  const httpServer = http.createServer(app);
  const socketGateway = createSocketServer({ httpServer, env });
  app.locals.realtime.attachGateway(socketGateway);

  const scheduler =
    env.NODE_ENV === 'test'
      ? null
      : startBackgroundScheduler({
          marketDataService: app.locals.marketDataService,
          tradingService: app.locals.tradingService,
          portfolioService: app.locals.portfolioService,
          auditService,
          socketGateway,
          realtime: app.locals.realtime,
        });

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'TradeX API + Socket.IO server started');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    scheduler?.stop();
    app.locals.realtime?.detachGateway();
    await socketGateway.close();
    httpServer.close(async () => {
      await disconnectDb();
      if (devReplSet) {
        await devReplSet.stop();
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.fatal({ err: err.message }, 'Server failed to start');
  process.exit(1);
});
