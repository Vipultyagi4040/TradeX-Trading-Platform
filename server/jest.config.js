export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 60000,
  collectCoverageFrom: ['src/**/*.js', '!src/server.js', '!src/scripts/**'],
  coverageThreshold: {
    global: {
      statements: 80,
      branches: 70,
      functions: 80,
      lines: 80,
    },
    './src/utils/money.js': {
      lines: 95,
      branches: 90,
      functions: 95,
      statements: 95,
    },
    './src/services/auth.service.js': {
      lines: 90,
      branches: 85,
    },
    './src/services/trading.service.js': {
      lines: 90,
      branches: 85,
    },
    './src/services/portfolio.service.js': {
      lines: 90,
      branches: 85,
    },
    './src/services/admin.service.js': {
      lines: 90,
      branches: 85,
    },
    './src/middlewares/authenticate.js': {
      lines: 90,
      branches: 85,
    },
    './src/middlewares/authorize.js': {
      lines: 90,
      branches: 85,
    },
  },
};
