/* Guarda la app entera en el móvil para que funcione sin conexión.
   Cada versión se guarda completa y comprobada, o no se guarda: así nunca se mezclan archivos de dos versiones.
   VERSION y ARCHIVOS los escribe herramientas/poner_version.py. */
const VERSION = '87b54c3aa8';
const ARCHIVOS = {"index.html": "87fe95ca01", "manifest.webmanifest": "b5fbeba091", "css/app.css": "03c7fe7f04", "data/avisos.json": "713a34a991", "data/buses-largos.json": "83ed0a34c1", "data/buses-montevideo.json": "99d1cf91c8", "data/carreteras-mallorca.json": "bb1dd15401", "data/carreteras-uruguay.json": "44d5b3f0ce", "data/comisarias.json": "460a08619d", "data/enlaces.json": "5083b0206d", "data/eventos.json": "e7e072b124", "data/fotos.json": "017c3e07e6", "data/lugares.json": "fda237660d", "data/mapa.json": "2f03a62ac3", "data/pueblos.json": "74b6a3578b", "data/red-maldonado.json": "d8c02a4635", "data/red-montevideo.json": "48d486ca40", "data/red-rocha.json": "d1ead955f3", "data/sitios.json": "968318190f", "data/taxi.json": "47b2341300", "data/zonas-mallorca.geojson": "cd4996d763", "data/zonas.geojson": "d13f1c09bd", "img/icono-180.png": "9d2e475aff", "img/icono-192.png": "ff095c3939", "img/icono-512.png": "1646972d00", "img/icono.svg": "d20160f317", "js/app/arranque.js": "a9616796ac", "js/app/avisos.js": "f1773848a7", "js/app/base.js": "19ff248a96", "js/app/buscador.js": "1a16b3d4de", "js/app/camino.js": "55fda554f0", "js/app/capas.js": "bfbfad055c", "js/app/consultas.js": "c62af4a3d1", "js/app/emergencias.js": "70efff52ff", "js/app/estancia.js": "648eeb7ef9", "js/app/explorar.js": "0adec9dd2e", "js/app/fichas.js": "0e8b623ba1", "js/app/locales.js": "fe53f0b935", "js/app/mas.js": "e6fd2198e9", "js/app/noticias.js": "88b53863bc", "js/app/pantalla.js": "f0cc79db7b", "js/app/pestanas.js": "a340cdfd68", "js/app/plano.js": "371ac0024c", "js/app/transporte.js": "74043a5525", "js/app/ubicacion.js": "1b34572eac", "js/app/viaje.js": "82a988be32", "js/chat.js": "01715996d9", "js/coche.js": "5c5d193248", "js/enlace.js": "f6e155e83a", "js/estancia.js": "f7cd2097d3", "js/horario.js": "4dc12f18b9", "js/lugares.js": "65a3b7efe5", "js/mapa.js": "7eb2fc7d93", "js/plan.js": "b38981c618", "js/recorrido.js": "ce7d29cc46", "js/rutas.js": "7a47d31596", "js/sol.js": "aadaa6792a", "js/tarjetas.js": "7c796b33df", "js/tierras.js": "77e552a442", "js/transporte.js": "b4c8b550d8", "js/viajes.js": "be10216a3c", "vendor/gabarito/gabarito.woff2": "3f68614d6f", "vendor/leaflet/leaflet.css": "a783710282", "vendor/leaflet/leaflet.js": "dc71f8a688", "vendor/maplibre/leaflet-maplibre-gl.js": "1e6cf8cb3e", "vendor/maplibre/maplibre-gl.css": "ab1e70d59e", "vendor/maplibre/maplibre-gl.js": "b7943ba423"};
// Estos se guardan la primera vez que se usan (Mallorca, restaurantes…), y ya valen sin conexión.
const LUEGO = {"data/contacto-mallorca.json": "67d45f4ba0", "data/contacto-uruguay.json": "8285565835", "data/fichas-mallorca.json": "846f7a4fbc", "data/fichas-uruguay.json": "17e95db63d", "data/locales-mallorca.json": "53837f1980", "data/locales-uruguay.json": "8c488bad67", "data/red-mallorca.json": "773cd13d05", "data/transporte-mallorca.json": "86d37c5848", "data/trazos-mallorca.json": "db4dc07989"};
const APP = 'vigia-app-' + VERSION, DATOS = 'vigia-datos', FOTOS = 'vigia-fotos', MAX_FOTOS = 150;
const RAIZ = self.registration.scope;
const huella = (p) => ARCHIVOS[p] || LUEGO[p];
const llave = (p) => `${RAIZ}${p}?v=${huella(p)}`;

async function bajar(cache, p) {
  const k = llave(p), ya = await caches.match(k);
  if (ya) return cache.put(k, ya);
  const r = await fetch(k, { cache: 'reload' });
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!h.startsWith(huella(p))) throw new Error(`${p}: todavía no es la versión nueva`);
  return cache.put(k, r);
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(APP), l = Object.keys(ARCHIVOS);
  reciente('data/noticias.json').catch(() => {}); // cambian solas: van aparte de la versión
  while (l.length) await Promise.all(l.splice(0, 5).map((p) => bajar(c, p)));
  // Los que ya se usaban en este móvil se traen también, para no perderlos al cambiar de versión.
  const usados = new Set();
  for (const n of await caches.keys()) if (n.startsWith('vigia-app-') && n !== APP) for (const k of await (await caches.open(n)).keys()) usados.add(k.url.slice(RAIZ.length).split('?')[0]);
  for (const p of Object.keys(LUEGO)) if (usados.has(p)) await bajar(c, p).catch(() => {});
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vigia-app-') && k !== APP).map((k) => caches.delete(k)))).then(() => self.clients.claim()))); // desde la primera visita, lo que se abre se guarda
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
  if (LUEGO[p]) {
    e.respondWith((async () => {
      const ya = await caches.match(llave(p));
      if (ya) return ya;
      try { const c = await caches.open(APP); await bajar(c, p); return (await c.match(llave(p))) || fetch(r); } catch { return fetch(r); }
    })());
    return;
  }
  // Un itinerario compartido («?v=1») se abre siempre con la última versión; sin conexión, con la guardada.
  if (p === 'index.html' && v && r.mode === 'navigate') { e.respondWith(fetch(r).catch(async () => (await caches.match(llave(p))) || Response.error())); return; }
  if (!ARCHIVOS[p] || (v && v !== ARCHIVOS[p] && !p.startsWith('img/'))) return;
  e.respondWith(caches.match(llave(p)).then((x) => x || fetch(r)));
});
