import fs from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

const offlineSingleFilePlugin = (): Plugin => {
  const rootDir = import.meta.dirname;
  const offlineWorkerPath = path.resolve(rootDir, 'src/pdfWorkerInit.offline.ts');
  const distHtmlPath = path.resolve(rootDir, 'dist-offline/index.html');
  const publicOfflinePath = path.resolve(rootDir, 'public/offline/cinter-ut-offline.html');
  const repoRootOfflinePath = path.resolve(rootDir, 'CINTER-END-UT-Offline.html');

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
    closeBundle() {
      if (!fs.existsSync(distHtmlPath)) return;
      const html = fs.readFileSync(distHtmlPath, 'utf8');

      const headEndIdx = html.lastIndexOf('</head>');
      if (headEndIdx === -1) return;

      const headHtml = html.slice(0, headEndIdx);
      const scriptOpenMatch = headHtml.match(/<script\b[^>]*>/i);
      if (!scriptOpenMatch || scriptOpenMatch.index === undefined) return;

      const scriptTagStart = scriptOpenMatch.index;
      const scriptBodyStart = scriptTagStart + scriptOpenMatch[0].length;
      const scriptTagEnd = headHtml.lastIndexOf('</script>');
      if (scriptTagEnd <= scriptBodyStart) return;

      const rawJsCode = headHtml.slice(scriptBodyStart, scriptTagEnd);
      const base64Js = Buffer.from(rawJsCode, 'utf8').toString('base64');

      // Remove the raw inline <script type="module"> from <head> (so HTML tags inside JS strings
      // such as SheetJS </body></html> or <table> can never interfere with the HTML parser).
      const cleanHead =
        headHtml.slice(0, scriptTagStart) + headHtml.slice(scriptTagEnd + '</script>'.length);
      const afterHead = html.slice(headEndIdx);

      const bootstrapper = [
        '    <script id="cinter-offline-seed" type="application/json">{}</script>',
        `    <script id="cinter-app-code" type="text/plain">${base64Js}</script>`,
        '    <script>',
        '      (function () {',
        '        try {',
        "          var el = document.getElementById('cinter-app-code');",
        "          var b64 = (el ? el.textContent : '').trim();",
        '          var bin = atob(b64);',
        '          var bytes = new Uint8Array(bin.length);',
        '          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);',
        "          var code = new TextDecoder('utf-8').decode(bytes);",
        "          var s = document.createElement('script');",
        "          s.type = 'module';",
        '          s.textContent = code;',
        '          document.body.appendChild(s);',
        '        } catch (err) {',
        "          var root = document.getElementById('root');",
        '          if (root) {',
        '            root.innerHTML = \'<div style="font-family:sans-serif;padding:24px;color:#b91c1c;">Error iniciando aplicación offline: \' + (err && err.message ? err.message : err) + \'</div>\';',
        '          }',
        '        }',
        '      })();',
        '    </script>',
      ].join('\n');

      const bodyCloseIdx = afterHead.lastIndexOf('</body>');
      if (bodyCloseIdx === -1) return;

      const finalHtml =
        cleanHead +
        afterHead.slice(0, bodyCloseIdx) +
        '\n' +
        bootstrapper +
        '\n  ' +
        afterHead.slice(bodyCloseIdx);

      fs.writeFileSync(distHtmlPath, finalHtml, 'utf8');
      fs.mkdirSync(path.dirname(publicOfflinePath), {recursive: true});
      fs.writeFileSync(publicOfflinePath, finalHtml, 'utf8');
      fs.writeFileSync(repoRootOfflinePath, finalHtml, 'utf8');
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
      copyPublicDir: false,
      assetsInlineLimit: 100_000_000,
      cssCodeSplit: false,
    },
  };
});
