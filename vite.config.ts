import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Let chapter and balance patches reuse the browser's cached React runtime.
  build: {
    rollupOptions: {
      output: { manualChunks: { react: ['react', 'react-dom/client'] } },
    },
  },
  // Windows can hold an exclusive lock while copying the source artwork.
  // Live reload only needs the exported assets in public/.
  server: { watch: { ignored: ['**/release/**', '**/art/**', '**/docs/qa/**'] } },
});
