/* Guarda la app entera en el móvil para que funcione sin conexión.
   Cada versión se guarda completa y comprobada, o no se guarda: así nunca se mezclan archivos de dos versiones.
   VERSION y ARCHIVOS los escribe herramientas/poner_version.py. */
const VERSION = '2162546534';
const ARCHIVOS = {"index.html": "dadc431231", "manifest.webmanifest": "f12e6b7e53", "css/app.css": "3b748fe2cc", "data/avisos.json": "3a3043c615", "data/buses-largos.json": "83ed0a34c1", "data/buses-montevideo.json": "99d1cf91c8", "data/comisarias.json": "a90f4c4fc5", "data/enlaces.json": "9a1459911f", "data/fotos.json": "865885b5a2", "data/lugares.json": "78a66010da", "data/mapa.json": "f914591440", "data/red-maldonado.json": "d8c02a4635", "data/red-montevideo.json": "48d486ca40", "data/red-rocha.json": "d1ead955f3", "data/sitios.json": "db4ba26350", "data/zonas.geojson": "21dad18906", "img/icono-180.png": "22a24d3e9c", "img/icono-192.png": "99ac7bc758", "img/icono-512.png": "43ce9c5c8d", "img/icono.svg": "6f38f27fd8", "js/app.js": "3c24217ef8", "js/mapa.js": "09494e3402", "js/recorrido.js": "84dccfd756", "js/rutas.js": "64ff13fee7", "js/sol.js": "0704eefb85", "js/transporte.js": "13741abfd7", "vendor/gabarito/gabarito.woff2": "3f68614d6f", "vendor/leaflet/leaflet.css": "a783710282", "vendor/leaflet/leaflet.js": "dc71f8a688", "vendor/maplibre/leaflet-maplibre-gl.js": "1e6cf8cb3e", "vendor/maplibre/maplibre-gl.css": "ab1e70d59e", "vendor/maplibre/maplibre-gl.js": "b7943ba423"};
const APP = 'vigia-app-' + VERSION, DATOS = 'vigia-datos', FOTOS = 'vigia-fotos', MAX_FOTOS = 150;
const RAIZ = self.registration.scope;
const llave = (p) => `${RAIZ}${p}?v=${ARCHIVOS[p]}`;

async function bajar(cache, p) {
  const k = llave(p), ya = await caches.match(k);
  if (ya) return cache.put(k, ya);
  const r = await fetch(k, { cache: 'reload' });
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!h.startsWith(ARCHIVOS[p])) throw new Error(`${p}: todavía no es la versión nueva`);
  return cache.put(k, r);
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(APP), l = Object.keys(ARCHIVOS);
  reciente('data/noticias.json').catch(() => {}); // cambian solas: van aparte de la versión
  while (l.length) await Promise.all(l.splice(0, 5).map((p) => bajar(c, p)));
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vigia-app-') && k !== APP).map((k) => caches.delete(k))))));
self.addEventListener('message', (e) => { if (e.data === 'activar') self.skipWaiting(); });

// Los avisos se piden siempre a internet; si no contesta en 4 segundos, valen los últimos guardados.
async function reciente(p) {
  const c = await caches.open(DATOS), k = RAIZ + p;
  try {
    const r = await fetch(k, { cache: 'no-cache', signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
    if (!r.ok) throw new Error(String(r.status));
    await c.put(k, r.clone());
    return r;
  } catch (e) { return (await c.match(k)) || (ARCHIVOS[p] && (await caches.match(llave(p)))) || Response.error(); }
}
// Las fotos que ya se han visto se quedan guardadas.
async function foto(req) {
  const c = await caches.open(FOTOS), ya = await c.match(req.url);
  if (ya) return ya;
  let r;
  try { r = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(req); }
  if (r.ok) {
    await c.put(req.url, r.clone()).catch(() => {});
    const ks = await c.keys();
    if (ks.length > MAX_FOTOS) await Promise.all(ks.slice(0, ks.length - MAX_FOTOS).map((k) => c.delete(k)));
  }
  return r;
}
// Avisos de noticias (los manda avisos/). El iPhone exige enseñar algo siempre que llega uno.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sin texto */ }
  const u = typeof d.u === 'string' && d.u.startsWith('./#') ? d.u : './#noticias';
  e.waitUntil(self.registration.showNotification(String(d.t || 'Noticia nueva'), { body: String(d.b || 'Ábrela en Vigía.'), icon: 'img/icono-192.png', lang: 'es', tag: u, data: { u } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const u = e.notification.data?.u || './#noticias';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (cs) => {
    const c = cs.find((x) => x.url.startsWith(RAIZ));
    if (!c) return self.clients.openWindow(new URL(u, RAIZ).href);
    c.postMessage({ ir: u });
    return c.focus();
  }));
});
self.addEventListener('fetch', (e) => {
  const { request: r } = e, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (r.destination === 'image' && /^(thumb|upload)\.wikimedia\.org$/.test(u.hostname)) { e.respondWith(foto(r)); return; }
  if (!r.url.startsWith(RAIZ)) return;
  const p = u.pathname.slice(new URL(RAIZ).pathname.length) || 'index.html', v = u.searchParams.get('v');
  if (p === 'data/avisos.json' || p === 'data/noticias.json') { e.respondWith(reciente(p)); return; }
  if (!ARCHIVOS[p] || (v && v !== ARCHIVOS[p] && !p.startsWith('img/'))) return;
  e.respondWith(caches.match(llave(p)).then((x) => x || fetch(r)));
});
