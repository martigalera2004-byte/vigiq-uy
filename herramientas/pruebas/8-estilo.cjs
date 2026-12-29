// Colores, letra, iconos de nivel y movimiento.
// Mira el texto que se ve en la pantalla: su contraste con lo que tiene detrás y su tamaño.
const mirar = () => {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const color = (s) => { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = s; lienzo.fillRect(0, 0, 1, 1); const d = lienzo.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const luz = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const malos = [], tallas = new Set(), abierto = document.querySelector('dialog[open]');
  for (const e of (abierto || document.body).querySelectorAll('*')) {
    if (!e.offsetParent || e.closest('.leaflet-container,.visor') || e.closest('[aria-pressed]:disabled')) continue;
    const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join('');
    if (!t) continue;
    const s = getComputedStyle(e); tallas.add(s.fontSize);
    let f = null; for (let x = e; x; x = x.parentElement) { const c = color(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) { f = c; break; } }
    if (!f) continue;
    const a = luz(color(s.color).slice(0, 3)), b = luz(f.slice(0, 3)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < (parseFloat(s.fontSize) >= 24 ? 3 : 4.5)) malos.push(`${t.slice(0, 30)} ${r.toFixed(2)}`);
  }
  return { malos: [...new Set(malos)], tallas: [...tallas] };
};
const PANTALLAS = [['Mapa'], ['Explorar'], ['Mi viaje'], ['Más'], ['Más', 'Noticias'], ['Más', 'Divisas'], ['Más', 'Taxis y bici'], ['Mi viaje', 'Mi estancia']];
module.exports = [
  { nombre: 'Colores y letra', prueba: async ({ L, ok, movil }) => {
    const p = await movil({ gps: L.centro }), tallas = new Set();
    await p.tap('#ubicar'); await p.hasta(/Estás/);
    // 0: día. 1: noche. En medio, el atardecer: justo antes y justo después de pasar a los colores de noche.
    for (const o of [0, 0.49, 0.5, 1]) {
      await p.evaluate((v) => { Sol.oscuro = () => v; aMano = false; pintarCielo(); }, o); await p.waitForTimeout(1100);
      const malos = [], ver = async (n) => { const r = await p.evaluate(mirar); malos.push(...r.malos.map((x) => `${n}: ${x}`)); r.tallas.forEach((x) => tallas.add(x)); };
      for (const [t, l] of o === 0 || o === 1 ? PANTALLAS : PANTALLAS.slice(0, 4)) { await p.pestana(t); if (l) await p.linea(l); await ver(l || t); }
      await p.pestana('Mapa'); await p.tap('#abrir-sos'); await ver('SOS'); await p.tap('#cerrar-sos'); await p.tap('#abrir-capas'); await ver('Capas'); await p.tap('#abrir-capas');
      ok(`se lee bien todo (oscuridad ${o})`, !malos.length, malos);
    }
    ok('4 tamaños de letra como mucho', tallas.size <= 4, [...tallas]);
    const niveles = await p.evaluate(() => [3, 2, 1, 'bien', 'gen', 0].map((n) => { const e = document.createElement('div'); e.className = 'cartel'; e.dataset.n = n; e.innerHTML = '<h2>x</h2>'; document.body.append(e); const s = getComputedStyle(e), r = [s.backgroundColor, s.color, getComputedStyle(e.firstChild, '::before').maskImage || getComputedStyle(e.firstChild, '::before').webkitMaskImage]; e.remove(); return r; }));
    ok('cada nivel tiene su color y su dibujo', new Set(niveles.map((x) => x[0])).size === 6 && new Set(niveles.map((x) => x[2])).size === 6 && niveles.every((x) => /svg/.test(x[2])), niveles.map((x) => x[0]));
    ok('texto blanco solo sobre el rojo', niveles.map((x) => x[1] === 'rgb(255, 255, 255)').join() === 'true,false,false,false,false,false', niveles.map((x) => x[1]));
  } },
  { nombre: 'Dibujo del nivel en las zonas', prueba: async ({ L, ok, movil }) => {
    const p = await movil({}); await p.waitForTimeout(500);
    const r = await p.evaluate(async () => {
      const mal = []; let vistos = 0;
      for (const z of zonas.filter((x) => nivel(x) >= 2).slice(0, 8)) {
        const [s, o, n, e] = z.caja; mapa.fitBounds([[s, o], [n, e]], { animate: false }); acomodarYa();
        for (const [q, v] of niveles) { vistos++; const c = v.marca.getLatLng(); if (!dentro(q, c.lat, c.lng) || v.marca.getElement().dataset.n !== String(clase(q))) mal.push(q.properties.nombre); }
      }
      soloColores.add('bien'); filtrar(); acomodarYa(); const otras = [...niveles.keys()].filter((q) => clase(q) !== 'bien').length; soloColores.clear(); filtrar();
      return { mal, vistos, otras };
    });
    ok('sale dentro de su zona y con su nivel', r.vistos > 4 && !r.mal.length, r); ok('hace caso del filtro por color', r.otras === 0, r);
    await p.evaluate(() => abrirAcerca('fuentes')); ok('los créditos del mapa están en «Acerca de»', /OpenFreeMap.*OpenMapTiles.*OpenStreetMap/s.test(await p.locator('#fuentes').innerText()));
  } },
  { nombre: 'Letra grande y sin movimiento', prueba: async ({ L, ok, movil }) => {
    const p = await movil({ gps: L.centro }); await p.tap('#ubicar'); await p.hasta(/Estás/);
    const talla = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.cartel .que')).fontSize)), antes = await talla();
    await p.addStyleTag({ content: 'html{font-size:30px!important}' }); ok('la letra crece con la del móvil', await talla() > antes * 1.25, [antes, await talla()]);
    for (const [t, l] of PANTALLAS) {
      await p.pestana(t); if (l) await p.linea(l);
      const fuera = await p.evaluate(() => { const c = document.getElementById('contenido'); return [c.scrollWidth - c.clientWidth, ...[...document.querySelectorAll('#contenido button,#pestanas button')].filter((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 2).map((b) => b.innerText)]; });
      ok(`${l || t}: cabe con letra grande`, fuera.length === 1 && fuera[0] <= 0, fuera);
    }
    await p.emulateMedia({ reducedMotion: 'reduce' });
    const mueve = await p.evaluate(() => { const e = document.createElement('div'); e.className = 'huecos'; e.innerHTML = '<i></i>'; document.body.append(e); const r = [...document.querySelectorAll('*')].filter((x) => { const s = getComputedStyle(x); return s.animationName !== 'none' || !/^(0s(, )?)+$/.test(s.transitionDuration); }).map((x) => x.className || x.tagName); e.remove(); return r.slice(0, 5); });
    ok('nada se mueve si el móvil pide menos movimiento', !mueve.length, mueve);
  } },
];
