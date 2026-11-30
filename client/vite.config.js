import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const loaded = loadEnv(mode, process.cwd(), 'VITE_');
  const publicEnv = {
    VITE_API_URL: loaded.VITE_API_URL || process.env.VITE_API_URL || '/api/v1',
    VITE_WS_URL: loaded.VITE_WS_URL || process.env.VITE_WS_URL || '',
    VITE_APP_ENV: loaded.VITE_APP_ENV || process.env.VITE_APP_ENV || mode || 'development',
  };

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      __TRADEX_PUBLIC_ENV__: JSON.stringify(publicEnv),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
        '/socket.io': {
          target: 'http://localhost:5000',
          ws: true,
          changeOrigin: true,
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            redux: ['@reduxjs/toolkit', 'react-redux', 'axios'],
            'charts-tv': ['lightweight-charts'],
            'charts-recharts': ['recharts'],
          },
        },
      },
    },
  };
});
