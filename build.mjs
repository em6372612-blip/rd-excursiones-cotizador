// Compila la app: www/index.html (todo en un archivo) + archivos para instalarla (PWA)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';

const r = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2019',
  write: false, legalComments: 'none', external: ['html2canvas', 'dompurify', 'canvg'],
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const logo = 'data:image/jpeg;base64,' + readFileSync('src/logo.jpg').toString('base64');
const html = readFileSync('src/index.html', 'utf8').replaceAll('%%LOGO%%', logo).replace('%%SCRIPT%%', () => js);
mkdirSync('www', { recursive: true });
writeFileSync('www/index.html', html);
cpSync('src/public', 'www', { recursive: true });

writeFileSync('www/manifest.webmanifest', JSON.stringify({
  name: 'RD Excursiones – Cotizador',
  short_name: 'RD Excursiones',
  description: 'Cotizaciones de excursiones de RD Excursiones',
  lang: 'es',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#000000',
  theme_color: '#000000',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

const version = createHash('sha1').update(html).digest('hex').slice(0, 10);
writeFileSync('www/sw.js', `// Permite abrir la app sin internet. Versión ${version}
const CACHE = 'rdx-${version}';
const ARCHIVOS = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-32.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return;
  // Primero la red (para recibir actualizaciones); sin internet, la copia guardada
  e.respondWith(fetch(e.request).then((r) => {
    const copia = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copia));
    return r;
  }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html'))));
});
`);
console.log('www/ listo ·', (html.length / 1024).toFixed(0), 'KB · versión', version);
