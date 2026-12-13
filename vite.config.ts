import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` produces ONE self-contained HTML file (demo/local mode, hash
// routing, inlined media) used for the interactive preview. The default build
// produces a normal multi-file SPA served by the Express API on Hostinger.
export default defineConfig(({ mode }) => {
  const preview = mode === 'preview';
  return {
    plugins: [react(), tailwindcss(), ...(preview ? [viteSingleFile()] : [])],
    define: {
      __PREVIEW__: JSON.stringify(preview),
    },
    build: {
      outDir: preview ? 'dist-preview' : 'dist',
      assetsInlineLimit: preview ? 100_000_000 : 4096,
    },
    server: { proxy: { '/api': 'http://localhost:3000' } },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    },
  };
});
