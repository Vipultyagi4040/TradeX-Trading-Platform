import { z } from 'zod';

const publicEnvSchema = z.object({
  VITE_API_URL: z.string().trim().min(1).default('/api/v1'),
  VITE_WS_URL: z.string().trim().default(''),
  VITE_APP_ENV: z.string().trim().default('development'),
});

/* global __TRADEX_PUBLIC_ENV__ */
const injected =
  typeof __TRADEX_PUBLIC_ENV__ !== 'undefined'
    ? __TRADEX_PUBLIC_ENV__
    : {
        VITE_API_URL: globalThis.__TRADEX_TEST_ENV__?.VITE_API_URL || '/api/v1',
        VITE_WS_URL: globalThis.__TRADEX_TEST_ENV__?.VITE_WS_URL || '',
        VITE_APP_ENV: globalThis.__TRADEX_TEST_ENV__?.VITE_APP_ENV || 'test',
      };

export const clientEnv = publicEnvSchema.parse(injected);
