// Arranque: carga los datos y enseña la primera pantalla.
'use strict';
// ---------- arranque ----------
const leer = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
// Lo que no es imprescindible para abrir: si falla, la app arranca igual y se vuelve a pedir después.
const suelto = (n, poner, que) => leer(`data/${n}.json`).catch((e) => { console.error(e); cae(n, `No se han podido cargar ${que}.`, () => suelto(n, poner, que).then((d) => { if (d) { poner(d); pintar(); } })); return null; });
function nombrarSitios() {
  const yaEsta = new Set(lugares.map((x) => Rutas.normal(x[0])));
  for (const x of sitios) { x.zona = zonaEn(x.lat, x.lon); if (!yaEsta.has(Rutas.normal(x.n))) lugares.push([x.n, x.lat, x.lon]); }
}
const prensaLista = leer('data/noticias.json').catch((e) => { console.warn(e); return null; });
pedidas = Date.now();
Promise.all([Promise.all(Object.values(TIERRAS).map((t) => leer(t.zonas))), leer('data/avisos.json'), leer('data/lugares.json'), suelto('sitios', (d) => { sitios = d.sitios; nombrarSitios(); acomodar(); }, 'los sitios para visitar'), suelto('enlaces', (d) => { enlaces = d; }, 'las entradas y billetes'), suelto('eventos', (d) => { eventos = d.eventos; }, 'los eventos'), prensaLista, suelto('pueblos', (d) => { pueblos = d; }, 'los pueblos')]).then(([gs, a, l, s, web, ev, np, pu]) => {
  if (ev) eventos = ev.eventos;
  if (pu) pueblos = pu;
  if (web) enlaces = web;
  zonas = gs.flatMap((g, i) => g.features.map((z) => Object.assign(z, { tierra: Object.keys(TIERRAS)[i] }))); meta = gs.find((g) => g.periodo) || {}; avisos = a.avisos; lugares = l.lugares; sitios = s?.sitios || [];
  for (const g of gs) lugares.push(...(g.lugares || []));
  if (np) ponerNoticias(np); else sinPrensa();
  for (const z of zonas) {
    tierraZona.set(z.properties.nombre, z.tierra);
    const p = anillos(z.geometry).map((x) => x[0]).reduce((m, r) => (r.length > m.length ? r : m)), todos = anillos(z.geometry).flat(2);
    const xs = todos.map((c) => c[0]), ys = todos.map((c) => c[1]);
    z.caja = [Math.min(...ys), Math.min(...xs), Math.max(...ys), Math.max(...xs)];
    z.centro = z.properties.centro || centro(p);
  }
  momento = base = sol = segunHora();
  nombrarSitios();
  capa = L.geoJSON({ type: 'FeatureCollection', features: zonas }, { style: estilo, interactive: false }).addTo(mapa);
  pintarAvisos(); pedirComisarias(true);
  ponerMomento(momento);
  if (posicion && !destino) { ponerTierra(tierraDe(posicion.lat, posicion.lon)); encuadrar([[posicion.lat, posicion.lon]], 16); } // el GPS ha contestado antes que los datos
  else if (!destino) encuadrar(pais().vista);
  cargarRedes();
  if (pais().transbordos) pedirViajes();
  pedirCambio();
  pintarRed(); pintarTierra();
  // La primera vez, el recorrido; no si se abre desde un aviso o un enlace a algo concreto.
  if (!Recorrido.visto() && !location.hash) Recorrido.empezar();
  irAviso(location.hash); pintarCapas();
  if (avisa.si) mirarAvisos();
}).catch((e) => {
  console.error(e);
  $('contenido').replaceChildren(el('p', { class: 'cerca' }, el('i', { n: 1 }), 'No se han podido cargar los datos. Comprueba la conexión.'), el('div', { class: 'par' }, boton('Reintentar', () => location.reload(), 'gordo', 'cambio')));
  addEventListener('online', () => location.reload());
});
// Punto interior de una zona: en la horizontal del medio, el centro del trozo más ancho.
function centro(r) {
  const ys = r.map((c) => c[1]), y = (Math.min(...ys) + Math.max(...ys)) / 2 + 1e-7, xs = [];
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y) xs.push(((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]);
  xs.sort((a, b) => a - b);
  let m = [0, 0];
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > m[1] - m[0]) m = [xs[i], xs[i + 1]];
  return [y, (m[0] + m[1]) / 2];
}
