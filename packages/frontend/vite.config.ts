import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import manifest from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'release-version',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { name: 'app-version', content: manifest.version }, injectTo: 'head' },
      ],
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  // Optimize icon library imports for smaller bundles
  optimizeDeps: {
    include: ['lucide-react'],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|react-router|react-router-dom)\// },
            { name: 'vendor-ui', test: /node_modules\/(lucide-react|clsx|tailwind-merge)\// },
            { name: 'vendor-query', test: /node_modules\/@tanstack\/(react-query|query-core)\// },
          ],
        },
      },
    },
  },
  server: {
    port: 5000,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
});
