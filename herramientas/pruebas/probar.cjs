// Pasa todas las pruebas de esta carpeta con un móvil simulado, en Uruguay y en Mallorca. Tarda alrededor de un minuto.
// Uso:  node herramientas/pruebas/probar.cjs [parte del nombre]      Sale con error si algo falla.
// Los datos de las pruebas son inventados: nada de aquí es de nadie.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const RAIZ = path.resolve(__dirname, '../..'), A_LA_VEZ = Math.max(2, Math.min(4, require('os').cpus().length)), TOPE = 90000;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const LUGAR = {
  uruguay: { tz: 'America/Montevideo', sos: '911', centro: [-34.9059, -56.1913], salida: [-34.8935, -56.1045], destino: 'Teatro Solís', zona: 'Ciudad Vieja' },
  mallorca: { tz: 'Europe/Madrid', sos: '112', centro: [39.5696, 2.6501], salida: [39.5755, 2.6545], destino: 'Son Gotleu', zona: 'Son Gotleu' },
};
// Hoy a esa hora, en la hora del sitio.
function instante(tz, hora) {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()), u = new Date(`${hoy}T${hora}:00Z`);
  const alli = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }).format(u).replace(' ', 'T') + 'Z');
  return { hoy, t: new Date(2 * u - alli) };
}

(async () => {
  const servidor = http.createServer((q, r) => {
    const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const url = `http://localhost:${servidor.address().port}/`, nav = await chromium.launch();

  // Un móvil nuevo y vacío. o: {hora, gps: [lat, lon] | null, guarda: {clave: valor}, android, sw, hash, ruta: (página) => …}
  async function movil(k, cx, o = {}) {
    const L = LUGAR[k], { hoy, t } = instante(L.tz, o.hora || '12:00');
    const c = await nav.newContext({ ...devices[o.android ? 'Pixel 7' : 'iPhone 13'], defaultBrowserType: undefined, viewport: { width: 393, height: 760 }, deviceScaleFactor: 1, locale: 'es-ES', serviceWorkers: o.sw ? 'allow' : 'block',
      ...(o.gps ? { permissions: ['geolocation'], geolocation: { latitude: o.gps[0], longitude: o.gps[1] } } : {}) });
    cx.push(c);
    const p = await c.newPage();
    p.setDefaultTimeout(12000); p.hoy = hoy; p.fallos = []; p.fuera = []; p.contexto = c;
    p.on('pageerror', (e) => p.fallos.push(e.message));
    await c.route((u) => u.hostname !== 'localhost', (r) => { p.fuera.push(r.request().url() + ' ' + (r.request().postData() || '')); return /open\.er-api\.com/.test(r.request().url()) ? r.fulfill({ json: { rates: { USD: 0.025, EUR: 0.021, UYU: 1 }, time_last_update_unix: t / 1000, time_next_update_unix: t / 1000 + 86400 } }) : r.abort(); });
    if (o.ruta) await o.ruta(p, c);
    if (!o.sinReloj) { await p.clock.install({ time: t }); await p.clock.resume(); } // con reloj inventado, el navegador no cuenta qué ha descargado
    await p.addInitScript(([k2, g]) => { if (sessionStorage.getItem('prueba')) return; sessionStorage.setItem('prueba', '1'); localStorage.setItem('tierra', k2); localStorage.setItem('recorrido', '2'); for (const [a, b] of Object.entries(g)) localStorage.setItem(a, typeof b === 'string' ? b : JSON.stringify(b)); }, [k, o.guarda || {}]);
    await p.goto(url + (o.hash || ''));
    if (!o.sinEsperar) await p.waitForSelector('#contenido .gordo, .cabecera');
    p.texto = () => p.evaluate(() => document.getElementById('contenido').innerText.replace(/\s+/g, ' '));
    p.hasta = (re, ms = 12000) => p.waitForFunction(([s, i]) => new RegExp(s, i).test(document.getElementById('contenido').innerText.replace(/\s+/g, ' ')), [re.source, re.flags], { timeout: ms });
    p.irA = async (t2) => { await p.tap('#abrir-busca'); await p.fill('#q', t2); await p.locator('#lista .fila', { hasText: t2 }).first().tap(); await p.waitForSelector('.modos, #contenido h2'); };
    p.modo = async (n) => { await p.waitForSelector('.modos button'); if (n > 1) { const m = p.locator('.modos button[aria-label^="Ver más"]'); if (await m.count()) await m.tap(); } await p.locator('.modos button').nth(n).tap(); await p.waitForTimeout(400); };
    p.pestana = async (t2) => { await p.locator('#pestanas button', { hasText: t2 }).tap(); await p.waitForTimeout(200); };
    p.linea = async (t2) => { await p.locator('#contenido .linea-lista', { hasText: t2 }).first().tap(); await p.waitForTimeout(250); };
    p.volver = async () => { await p.locator('.cabecera button').and(p.locator('[aria-label=Volver],[aria-label=Cerrar]')).first().tap(); await p.waitForTimeout(250); };
    p.cielo = () => p.evaluate(() => document.querySelector('.cielo button[aria-pressed=true]').textContent);
    return p;
  }

  const filtro = process.argv[2] || '', cola = [];
  for (const f of fs.readdirSync(__dirname).filter((x) => /^\d.*\.cjs$/.test(x)).sort()) for (const x of require('./' + f)) {
    for (const k of x.una ? ['uruguay'] : ['uruguay', 'mallorca']) if (`${f} ${x.nombre} ${k}`.includes(filtro)) cola.push({ ...x, k });
  }
  const total = cola.length, mal = [], t0 = Date.now(), hechas = [];
  const correr = async () => {
    for (let x; (x = cola.shift());) {
      const cx = [], n = `${x.nombre}${x.una ? '' : ` (${x.k === 'uruguay' ? 'Uruguay' : 'Mallorca'})`}`, malas = [], paginas = [];
      let i = 0, reloj;
      const ok = (que, si, vio = '') => { i++; if (!si) malas.push(`${que}${vio !== '' ? ` — ${typeof vio === 'string' ? vio : JSON.stringify(vio)}`.slice(0, 700) : ''}`); };
      try {
        await Promise.race([x.prueba({ k: x.k, L: LUGAR[x.k], RAIZ, ok, url, movil: async (o) => { const p = await movil(o?.tierra || x.k, cx, o); paginas.push(p); return p; } }), new Promise((_, no) => { reloj = setTimeout(() => no(new Error('ha tardado demasiado')), TOPE); })]);
        for (const p of paginas) if (p.fallos.length) malas.push('error en la app: ' + p.fallos[0]);
      } catch (e) { malas.push('se ha parado: ' + e.message.split('\n').slice(0, 4).join(' ').slice(0, 500)); }
      clearTimeout(reloj);
      await Promise.all(cx.map((c) => c.close().catch(() => {})));
      hechas.push([n, i, malas]); if (malas.length) mal.push(n);
      console.log(`${malas.length ? 'MAL ' : 'bien'}  ${n} · ${i} comprobaciones${malas.map((m) => '\n        ' + m).join('')}`);
    }
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, correr));
  await nav.close(); servidor.close();
  console.log(`\n${total - mal.length} de ${total} pruebas bien, ${hechas.reduce((s, x) => s + x[1], 0)} comprobaciones, ${Math.round((Date.now() - t0) / 1000)} s.${mal.length ? ' FALLAN: ' + mal.join('; ') : ''}`);
  process.exit(mal.length || !total ? 1 : 0);
})();
