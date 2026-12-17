#!/usr/bin/env node
/**
 * Expo `web.output: "single"` não aplica +html.tsx no index.html estático.
 * Injeta meta PWA, manifest e registro do service worker após o export.
 */
import fs from 'node:fs';
import path from 'node:path';

const distIndex = path.resolve('dist/index.html');
if (!fs.existsSync(distIndex)) {
  console.error('dist/index.html não encontrado. Rode npm run export:web antes.');
  process.exit(1);
}

let html = fs.readFileSync(distIndex, 'utf8');

const inject = `
    <meta name="application-name" content="Contas em Dia" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Contas" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="#E6F7F1" />
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0D1411" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('/sw.js').catch(function () {});
        });
      }
    </script>
`.trim();

if (!html.includes('manifest.webmanifest')) {
  html = html.replace('</head>', `  ${inject}\n</head>`);
  // viewport-fit for iOS notch
  html = html.replace(
    'content="width=device-width, initial-scale=1, shrink-to-fit=no"',
    'content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"'
  );
  fs.writeFileSync(distIndex, html);
  console.log('PWA tags injetadas em dist/index.html');
} else {
  console.log('dist/index.html já tem tags PWA');
}
