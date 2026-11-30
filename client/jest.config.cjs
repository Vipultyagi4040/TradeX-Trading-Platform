module.exports = {
  testEnvironment: 'jsdom',
  testTimeout: 15000,
  setupFilesAfterEnv: ['<rootDir>/tests/setupTests.js'],
  transform: {
    '^.+\\.jsx?$': 'babel-jest',
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@fontsource(-variable)?/.*$': 'identity-obj-proxy',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '^lightweight-charts$':
      '<rootDir>/../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js',
  },
  testMatch: ['**/tests/**/*.test.{js,jsx}'],
  coverageThreshold: {
    global: {
      statements: 75,
      branches: 60,
      functions: 65,
      lines: 80,
    },
  },
};
