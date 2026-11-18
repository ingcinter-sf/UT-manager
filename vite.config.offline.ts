import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

const offlineSingleFilePlugin = (): Plugin => {
  const offlineWorkerPath = path.resolve(
    import.meta.dirname,
    'src/pdfWorkerInit.offline.ts'
  );

  return {
    name: 'cinter-offline-singlefile',
    enforce: 'pre',
    resolveId(source, importer) {
      if (
        source === './pdfWorkerInit' ||
        source === './pdfWorkerInit.ts' ||
        source.endsWith('/pdfWorkerInit') ||
        source.endsWith('/pdfWorkerInit.ts')
      ) {
        if (importer && !importer.endsWith('pdfWorkerInit.offline.ts')) {
          return offlineWorkerPath;
        }
      }
      return null;
    },
    transformIndexHtml(html) {
      // Remove external Google Fonts links so offline HTML makes zero external network requests
      return html
        .replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '')
        .replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');
    },
  };
};

export default defineConfig(() => {
  return {
    base: './',
    plugins: [offlineSingleFilePlugin(), react(), tailwindcss(), viteSingleFile()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    define: {
      'import.meta.env.VITE_OFFLINE_SINGLEFILE': JSON.stringify('true'),
    },
    build: {
      outDir: 'dist-offline',
      emptyOutDir: true,
      assetsInlineLimit: 100_000_000,
      cssCodeSplit: false,
    },
  };
});
