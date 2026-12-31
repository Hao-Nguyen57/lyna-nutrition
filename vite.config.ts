import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

const appVersion = pkg.version;

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-app-version-html',
      transformIndexHtml(html) {
        return html.replace(/%APP_VERSION%/g, appVersion);
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) return 'icons';
            if (id.includes('recharts')) return 'charts-recharts';
            if (id.includes('d3-') || id.includes('victory-vendor') || id.includes('lodash')) {
              return 'charts-vendor';
            }
            if (id.includes('@supabase')) return 'supabase-vendor';
            if (id.includes('react-dom') || id.includes('react/') || id.includes('scheduler')) {
              return 'react-vendor';
            }
          }
          if (id.includes('/src/data/') || id.includes('\\src\\data\\')) {
            return 'nutrition-data';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
