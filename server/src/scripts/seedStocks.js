import { pathToFileURL } from 'node:url';
import { connectDb, disconnectDb } from '../config/db.js';
import { loadEnvOrExit } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Setting, Stock } from '../models/index.js';

export const DEFAULT_STOCKS = [
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    exchange: 'NASDAQ',
    sector: 'Technology',
    industry: 'Consumer Electronics',
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    exchange: 'NASDAQ',
    sector: 'Technology',
    industry: 'Software',
  },
  {
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    exchange: 'NASDAQ',
    sector: 'Communication Services',
    industry: 'Interactive Media',
  },
  {
    symbol: 'AMZN',
    name: 'Amazon.com, Inc.',
    exchange: 'NASDAQ',
    sector: 'Consumer Discretionary',
    industry: 'E-Commerce',
  },
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    exchange: 'NASDAQ',
    sector: 'Technology',
    industry: 'Semiconductors',
  },
  {
    symbol: 'META',
    name: 'Meta Platforms, Inc.',
    exchange: 'NASDAQ',
    sector: 'Communication Services',
    industry: 'Interactive Media',
  },
  {
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    exchange: 'NASDAQ',
    sector: 'Consumer Discretionary',
    industry: 'Automobiles',
  },
  {
    symbol: 'BRK.B',
    name: 'Berkshire Hathaway Inc.',
    exchange: 'NYSE',
    sector: 'Financials',
    industry: 'Multi-Sector Holdings',
  },
  {
    symbol: 'JPM',
    name: 'JPMorgan Chase & Co.',
    exchange: 'NYSE',
    sector: 'Financials',
    industry: 'Diversified Banks',
  },
  {
    symbol: 'V',
    name: 'Visa Inc.',
    exchange: 'NYSE',
    sector: 'Financials',
    industry: 'Transaction Processing',
  },
  {
    symbol: 'JNJ',
    name: 'Johnson & Johnson',
    exchange: 'NYSE',
    sector: 'Healthcare',
    industry: 'Pharmaceuticals',
  },
  {
    symbol: 'WMT',
    name: 'Walmart Inc.',
    exchange: 'NYSE',
    sector: 'Consumer Staples',
    industry: 'Retail',
  },
  {
    symbol: 'PG',
    name: 'Procter & Gamble Co.',
    exchange: 'NYSE',
    sector: 'Consumer Staples',
    industry: 'Household Products',
  },
  {
    symbol: 'MA',
    name: 'Mastercard Incorporated',
    exchange: 'NYSE',
    sector: 'Financials',
    industry: 'Transaction Processing',
  },
  {
    symbol: 'HD',
    name: 'The Home Depot, Inc.',
    exchange: 'NYSE',
    sector: 'Consumer Discretionary',
    industry: 'Home Improvement',
  },
  {
    symbol: 'DIS',
    name: 'The Walt Disney Company',
    exchange: 'NYSE',
    sector: 'Communication Services',
    industry: 'Entertainment',
  },
  {
    symbol: 'NFLX',
    name: 'Netflix, Inc.',
    exchange: 'NASDAQ',
    sector: 'Communication Services',
    industry: 'Streaming',
  },
  {
    symbol: 'AMD',
    name: 'Advanced Micro Devices, Inc.',
    exchange: 'NASDAQ',
    sector: 'Technology',
    industry: 'Semiconductors',
  },
  {
    symbol: 'INTC',
    name: 'Intel Corporation',
    exchange: 'NASDAQ',
    sector: 'Technology',
    industry: 'Semiconductors',
  },
  {
    symbol: 'KO',
    name: 'The Coca-Cola Company',
    exchange: 'NYSE',
    sector: 'Consumer Staples',
    industry: 'Beverages',
  },
  {
    symbol: 'RELIANCE',
    name: 'Reliance Industries Limited',
    exchange: 'NSE',
    sector: 'Energy',
    industry: 'Oil, Gas & Petrochemicals',
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services Limited',
    exchange: 'NSE',
    sector: 'Technology',
    industry: 'IT Services',
  },
  {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Limited',
    exchange: 'NSE',
    sector: 'Financials',
    industry: 'Banking',
  },
  {
    symbol: 'INFY',
    name: 'Infosys Limited',
    exchange: 'NSE',
    sector: 'Technology',
    industry: 'IT Services',
  },
  {
    symbol: 'ICICIBANK',
    name: 'ICICI Bank Limited',
    exchange: 'NSE',
    sector: 'Financials',
    industry: 'Banking',
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Limited',
    exchange: 'NSE',
    sector: 'Consumer Discretionary',
    industry: 'Automobiles',
  },
  {
    symbol: 'ITC',
    name: 'ITC Limited',
    exchange: 'NSE',
    sector: 'Consumer Staples',
    industry: 'FMCG & Hospitality',
  },
  {
    symbol: 'SBIN',
    name: 'State Bank of India',
    exchange: 'NSE',
    sector: 'Financials',
    industry: 'Public Sector Banking',
  },
  {
    symbol: 'WIPRO',
    name: 'Wipro Limited',
    exchange: 'NSE',
    sector: 'Technology',
    industry: 'IT Services',
  },
  {
    symbol: 'ETERNAL',
    name: 'Eternal Limited',
    exchange: 'NSE',
    sector: 'Consumer Discretionary',
    industry: 'Food Delivery & Quick Commerce',
  },
];

export const DEFAULT_SETTINGS = [
  { key: 'startingCash', value: '100000.00' },
  { key: 'commission', value: '0.00' },
  { key: 'orderMaxGtcDays', value: 30 },
  { key: 'staleQuoteSeconds', value: 60 },
  { key: 'registrationEnabled', value: true },
  { key: 'marketHoursOverride', value: 'default' },
  { key: 'paperTradingSimulationMode', value: false },
  { key: 'suspiciousNotionalThreshold', value: '50000.00' },
];

/**
 * Idempotently seeds the initial stock catalog and platform settings.
 * @param {{ defaultSimulationMode?: boolean }} [options]
 * @returns {Promise<{ stocksCount: number, settingsCount: number }>}
 */
export async function seedStocksAndSettings({ defaultSimulationMode } = {}) {
  for (const stock of DEFAULT_STOCKS) {
    await Stock.updateOne(
      { symbol: stock.symbol },
      {
        $setOnInsert: {
          ...stock,
          currency: 'USD',
          isActive: true,
          isTradable: true,
          providerSymbol: stock.symbol,
        },
      },
      { upsert: true },
    );
  }

  const initialSimMode = Boolean(defaultSimulationMode);

  for (const setting of DEFAULT_SETTINGS) {
    const seedValue = setting.key === 'paperTradingSimulationMode' ? initialSimMode : setting.value;
    await Setting.updateOne(
      { key: setting.key },
      { $setOnInsert: { key: setting.key, value: seedValue } },
      { upsert: true },
    );
  }

  return {
    stocksCount: DEFAULT_STOCKS.length,
    settingsCount: DEFAULT_SETTINGS.length,
  };
}

async function main() {
  await import('dotenv/config');
  const env = loadEnvOrExit();
  await connectDb(env.MONGODB_URI, { nodeEnv: env.NODE_ENV });
  try {
    const result = await seedStocksAndSettings({
      defaultSimulationMode: env.PAPER_TRADING_SIMULATION_MODE,
    });
    logger.info(result, 'Seeded default stocks and settings');
  } finally {
    await disconnectDb();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    logger.error({ err }, 'Stock seeding failed');
    process.exit(1);
  });
}
