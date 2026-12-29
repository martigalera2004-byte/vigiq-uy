// El mapa: fondo, colores de las zonas y qué iconos se ven.
'use strict';
// ---------- mapa ----------
const mapa = L.map('mapa', { zoomControl: false, minZoom: 3, zoomSnap: 0.5, worldCopyJump: true }).fitBounds(pais().vista);
mapa.attributionControl.setPrefix(false);
mapa.attributionControl.getContainer().addEventListener('click', (e) => { if (e.target.closest('.creditos')) abrirAcerca('fuentes'); }); // el resto de los créditos, en «Acerca de»
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
let fondo = null;
// Si el mapa moderno no arranca (móvil antiguo o servicio caído), se usa el clásico.
function fondoClasico() {
  if (fondo?.clasico) return;
  try { fondo?.capa?.remove(); } catch (e) { console.warn(e); }
  fondo = { clasico: true, capa: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM }).addTo(mapa) };
}
// Los dibujitos de tiendas y demás que trae el mapa de fondo.
function iconosFondo() {
  const g = fondo?.capa?.getMaplibreMap?.();
  try { for (const l of g?.getStyle()?.layers || []) if (/^poi/.test(l.id)) g.setLayoutProperty(l.id, 'visibility', sinVer.has('comercios') ? 'none' : 'visible'); } catch (e) { console.warn(e); } // a medio cargar: se repite al acabar
}
function ponerFondo(m) {
  if (fondo?.clasico || fondo?.m === m) return;
  if (fondo) {
    fondo.m = m;
    if (fondo.capa) Mapa.estilo(m).then((s) => { if (fondo?.m === m && fondo.capa) fondo.capa.getMaplibreMap().setStyle(s, { diff: false }); }).catch((e) => console.warn(e));
    return;
  }
  const este = fondo = { m };
  Mapa.estilo(m).then((s) => {
    if (fondo !== este) return;
    const c = L.maplibreGL({ style: s, attributionControl: { customAttribution: OSM + ' <button type="button" class="creditos">y otros</button>' } }).addTo(mapa), g = c.getMaplibreMap();
    este.capa = c;
    let listo = false;
    g.on('style.load', () => {
      listo = true; iconosFondo();
    });
    g.on('error', (e) => { console.warn(e.error?.message); if (!listo) fondoClasico(); });
    setTimeout(() => { if (!listo) fondoClasico(); }, 12000);
    if (este.m !== m) { const n = este.m; este.m = m; ponerFondo(n); }
  }).catch((e) => {
    console.warn(e);
    if (fondo !== este) return;
    // Sin conexión y sin mapa guardado: se ven las zonas sobre fondo liso, y se reintenta al volver la conexión.
    fondo = null;
    if (navigator.onLine) fondoClasico();
  });
}
mapa.on('dragstart', () => { siguiendo = false; });
mapa.on('click', (e) => { if (guia) return; if (panel === 'nueva') return ponerPunto(e.latlng.lat, e.latlng.lng); if (panel === 'marcar') return marcarEn(e.latlng.lat, e.latlng.lng); const q = dibujitoEn(e.latlng); if (q) return abrirDibujito(q); panel = null; verTodos = false; elegido = { zona: zonaEn(e.latlng.lat, e.latlng.lng), lat: e.latlng.lat, lon: e.latlng.lng }; mensaje = ''; siguiendo = false; ponerHoja(false); pintar(); });
dibujo.addTo(mapa);

const estilo = (z) => {
  const n = clase(z);
  if (n === 'sd' || !seVe(z)) return { opacity: 0, fillOpacity: 0 };
  const dia = tema === 'dia';
  return { color: (dia ? BORDE : COLOR)[n], weight: n === 0 ? 1 : 1.4, opacity: dia ? 0.8 : n === 0 ? 0.3 : 0.7, dashArray: z.properties.aprox ? '7 6' : null, fillColor: COLOR[n], fillOpacity: (dia ? { 3: 0.52, 2: 0.52, 1: 0.5, bien: 0.5, gen: 0.45, 0: 0.2 } : { 3: 0.5, 2: 0.42, 1: 0.32, bien: 0.26, gen: 0.22, 0: 0.06 })[n] };
};
let altoHoja = 0; // mientras la hoja se mueve, dónde va a acabar
// Deja libre lo que tapan el buscador y la hoja.
let encuadre = null; // Leaflet no hace caso de un cambio de vista mientras dura el anterior: se deja para cuando acabe
mapa.on('zoomend', () => { if (encuadre) { const [p, z] = encuadre; encuadre = null; setTimeout(() => encuadrar(p, z)); } });
function encuadrar(puntos, zoom = 17) {
  if (mapa._animatingZoom) { encuadre = [puntos, zoom]; return; }
  encuadre = null;
  const h = $('hoja').getBoundingClientRect(), ancho = innerWidth >= 800;
  // En un móvil bajito los botones quedan a los lados del hueco; en los demás, arriba y abajo.
  const bajito = innerHeight < 640, abajo = altoHoja ? altoHoja + innerHeight - h.bottom : innerHeight - h.top, lado = bajito ? 66 : 34;
  const arriba = document.querySelector(bajito ? '.busca' : '.mandos').getBoundingClientRect().bottom + (bajito ? 34 : 22);
  mapa.fitBounds(L.latLngBounds(puntos), { maxZoom: zoom, paddingTopLeft: ancho ? [h.right + 90, 40] : [lado, arriba], paddingBottomRight: ancho ? [40, 40] : [lado, Math.min(abajo + (bajito ? 18 : 78), innerHeight - arriba - 60)] });
}
mapa.createPane('yo').style.zIndex = 640; // tu punto azul, siempre por encima de los demás dibujos
mapa.getPane('yo').style.pointerEvents = 'none';
const pin = (lat, lon, c) => L.marker([lat, lon], { icon: L.divIcon({ className: c, iconSize: [36, 36], iconAnchor: c === 'meta' ? [18, 34] : [18, 18] }), interactive: false, keyboard: false });

const dias = (iso) => Math.floor((Date.now() - Date.parse(iso + 'T12:00:00-03:00')) / 864e5);
// Qué pasó, según las palabras del titular (o del motivo, en los avisos hechos a mano). Si no está claro, «Otro suceso».
const CLASES = [['disparos', 'Disparos o muertes'], ['robo', 'Robos'], ['queja', 'Quejas de vecinos'], ['otro', 'Otros sucesos']];
function claseAviso(a) {
  if (a.que) return a;
  const t = (a.titular || a.motivo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tiros = /\b(balea|balacer|balazo|tirote|disparo|dispararon|a tiros|un tiro|de bala\b)/.test(t), muerte = /\b(asesin|homicid|femicid|mataron|mato a|muert[oea]|murio)/.test(t);
  const arma = /\bapunal/.test(t), robo = /\b(robo|robos|robar|robaron|robada|robado|roban|hurt|rapin|asalt|arrebat|copamiento|motochorro|ladron|se llevaron|se llevo)/.test(t);
  const l = [a.tipo === 'queja' && 'Queja de vecinos', tiros && 'Disparos', muerte && 'Muerte violenta', arma && 'Ataque con cuchillo', !arma && !tiros && !muerte && a.tipo !== 'queja' && /\b(corta el cuello|cuter|navaj|cuchill|machete|golpea|punetazo|botellazo|paliza|agred|reyerta)/.test(t) && 'Agresión o amenaza', robo && (a.tipo === 'queja' ? 'Robos' : 'Robo')].filter(Boolean);
  a.k = tiros || muerte || arma ? 'disparos' : a.tipo === 'queja' ? 'queja' : robo ? 'robo' : 'otro';
  a.que = l.join(' · ') || 'Otro suceso';
  return a;
}
const pinAviso = (k) => `<span class="gota" data-k="${k}"><svg class="i" aria-hidden="true"><use href="#i-a-${k}"/></svg></span>`;
function dibujoAviso(k) { const s = el('span', { class: 'gota', role: 'img', 'aria-hidden': 'true' }, icono('a-' + k)); s.dataset.k = k; return s; }
// Sirve también para las noticias nuevas: cada aviso tiene su marca, y «acomodar» decide cómo se ve.
function pintarAvisos() {
  for (const a of avisos) {
    a.vigente = dias(a.fecha) <= CADUCA[a.tipo];
    const { k, que } = claseAviso(a);
    a.marca ||= L.marker([a.lat, a.lon], { icon: L.divIcon({ className: 'aviso', iconSize: [40, 40], html: pinAviso(k) }), title: `${que}: ${a.lugar}`, alt: `${que}: ${a.lugar}` })
      .on('click', () => { if (guia) return; panel = null; elegido = { aviso: a }; siguiendo = false; abrirHoja(); pintar(); });
  }
  acomodar();
}

// ---------- qué iconos se ven, y cómo ----------
// Como en Apple Maps y Google Maps: de lejos, un punto pequeño; al acercarse, el dibujo, si cabe sin pisar a otro más importante; más cerca, también el nombre. El que se toca se agranda.
const capas = {}, ORDEN = { disparos: 0, robo: 1, queja: 2, otro: 3 };
const tamano = (z) => Math.max(0.62, Math.min(0.94, 0.62 + (z - 11) * 0.055));
let acomoda = 0;
function acomodar() { acomoda ||= requestAnimationFrame(() => { acomoda = 0; acomodarYa(); }); }
function candidatos(z) {
  const l = [], pon = (x) => l.push(x);
  if (guia) for (const a of vigentes()) { if (!sinVer.has('avisos')) pon({ capa: 'avisos', x: a, r: 14, dibujo: a.k === 'disparos' ? 0 : 12 }); }
  else {
    const locs = panel === 'locales' || elegido?.local ? cercanos?.l : null;
    if (locs && !destino) for (const { x } of locs) pon({ capa: 'locales', x, r: 15, dibujo: 0, nombre: x.n });
    if (!sinVer.has('avisos')) for (const a of vigentes().sort((a, b) => ORDEN[a.k] - ORDEN[b.k])) pon({ capa: 'avisos', x: a, r: 14, dibujo: a.k === 'disparos' ? 0 : 12 });
    // Las comisarías sin dirección conocida no se dibujan: el punto sería inventado.
    if (z >= 12.5 && !sinVer.has('comisarias') && comisarias) for (const c of comisarias.lista) if (!c.sin) pon({ capa: 'sitios', x: c, r: 13, dibujo: DE_CERCA });
    if (z >= 12 && !sinVer.has('sitios')) sitios.forEach((s, i) => { if (!(soloColores.size && !(s.zona && soloColores.has(clase(s.zona))))) pon({ capa: 'sitios', x: s, r: 15, dibujo: i < 30 ? 12.5 : DE_CERCA, nombre: s.n }); });
    if (z >= 15 && !locs && !sinVer.has('sitios') && Viajes.datos && pais().transbordos) { const b = mapa.getBounds().pad(0.3); for (const p of Viajes.datos.paradas) if (p.rutas.length && b.contains([p.lat, p.lon])) pon({ capa: 'paradas', x: p, r: 12, dibujo: 16 }); }
  }
  return l;
}
const MARCAS = {
  sitios: (x) => (TIPOS[x.t] ? L.marker([x.lat, x.lon], { pane: 'sitios', title: x.n, alt: `${TIPOS[x.t]}: ${x.n}`, icon: L.divIcon({ className: 'sitio', iconSize: [38, 38], html: `<svg class="i" aria-hidden="true"><use href="#i-${x.t}"/></svg>` }) })
    .on('click', () => { if (guia) return; panel = null; mensaje = ''; elegido = { sitio: x, lat: x.lat, lon: x.lon }; siguiendo = false; cerrarCapas(); abrirHoja(); pintar(); })
    : L.marker([x.lat, x.lon], { pane: 'sitios', title: 'Comisaría: ' + x.n, alt: 'Comisaría: ' + x.n, icon: L.divIcon({ className: 'sitio policia', iconSize: [36, 36], html: '<svg class="i" aria-hidden="true"><use href="#i-policia"/></svg>' }) })
      .on('click', () => { if (guia) return; panel = null; mensaje = ''; elegido = { puesto: x, lat: x.lat, lon: x.lon }; siguiendo = false; cerrarCapas(); abrirHoja(); pintar(); })),
  locales: (x) => L.marker([x.lat, x.lon], { title: x.n, alt: x.n, icon: L.divIcon({ className: 'local', iconSize: [38, 38], html: `<svg class="i" aria-hidden="true"><use href="#i-${CATS[x.c][2]}"/></svg>` }) }).on('click', () => abrirLocal(x)),
  paradas: (x) => { const t = Math.max(...x.rutas.map(([r]) => (r.linea.tipo === 3 ? 0 : r.linea.tipo))); return L.marker([x.lat, x.lon], { pane: 'paradas', title: 'Parada: ' + x.nombre, alt: 'Parada: ' + x.nombre, icon: L.divIcon({ className: 'parada', iconSize: [34, 34], html: `<svg class="i" aria-hidden="true"><use href="#i-${ICONO_VIAJE[t]}"/></svg>` }) }).on('click', () => { if (!guia) abrirParada(x); }); },
};
// Dónde cabe el dibujo del nivel: los puntos de dentro de la zona más alejados de sus bordes. Se calculan una vez, cuando la zona se ve.
function centros(z) {
  if (z.centros) return z.centros;
  const [s, o, n, e] = z.caja, k = Math.cos((s * Math.PI) / 180), l = [];
  const bordes = (z.geometry.type === 'Polygon' ? [z.geometry.coordinates] : z.geometry.coordinates).flat();
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const lat = s + ((n - s) * i) / 12, lon = o + ((e - o) * j) / 12;
    if (!dentro(z, lat, lon)) continue;
    let r = Infinity;
    for (const b of bordes) for (let q = 1; q < b.length; q++) {
      const ax = (b[q - 1][0] - lon) * k, ay = b[q - 1][1] - lat, dx = (b[q][0] - b[q - 1][0]) * k, dy = b[q][1] - b[q - 1][1], t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      r = Math.min(r, Math.hypot(ax + t * dx, ay + t * dy));
    }
    l.push({ lat, lon, r: r / k }); // en grados de longitud, que son los que miden igual en todo el mapa
  }
  return (z.centros = l.sort((a, b) => b.r - a.r).slice(0, 8));
}
const niveles = new Map(); // zona: { clave, marca }
function pintarNiveles(l) {
  for (const [q, v] of niveles) if (!l.some(([z, n, x]) => z === q && v.clave === n + x.lat + x.lon)) { v.marca.remove(); niveles.delete(q); }
  for (const [q, n, x] of l) {
    if (niveles.has(q)) continue;
    const marca = L.marker([x.lat, x.lon], { pane: 'niveles', interactive: false, keyboard: false, icon: L.divIcon({ className: 'nivel', iconSize: [20, 20] }) }).addTo(mapa);
    marca.getElement().dataset.n = n; niveles.set(q, { clave: n + x.lat + x.lon, marca });
  }
}
mapa.on('moveend', () => { if (mapa.getZoom() >= 9) acomodar(); });
function acomodarYa() {
  const z = mapa.getZoom(), e = tamano(z), en = (x) => mapa.project([x.lat, x.lon], z), suyo = elegido && (elegido.aviso || elegido.sitio || elegido.puesto || elegido.parada || elegido.local);
  $('mapa').style.setProperty('--e', e.toFixed(3));
  // Lo que no se mueve: tu casa, a dónde vas y los puntos del viaje.
  const cajas = [destino, ...(Estancia.oculta ? [] : todasEstancias()), ...capaPlan.getLayers().filter((m) => m.getLatLng).map((m) => ({ lat: m.getLatLng().lat, lon: m.getLatLng().lng }))].filter(Boolean).map((x) => { const p = en(x); return [p.x - 15, p.y - 15, p.x + 15, p.y + 15]; });
  const libre = (c) => !cajas.some((b) => c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]), caja = (p, r) => [p.x - r, p.y - r, p.x + r, p.y + r];
  let l = candidatos(z);
  const suya = l.find((c) => c.x === suyo) || (elegido?.local ? { capa: 'locales', x: suyo, r: 15, dibujo: 0 } : elegido?.sitio || elegido?.puesto ? { capa: 'sitios', x: suyo, r: 15, dibujo: 0 } : elegido?.aviso?.marca ? { capa: 'avisos', x: suyo, r: 14, dibujo: 0 } : elegido?.parada ? { capa: 'paradas', x: suyo, r: 12, dibujo: 0 } : null);
  if (suya && !guia) l = [suya, ...l.filter((c) => c !== suya)]; else l = l.slice();
  const quiero = { avisos: new Map(), sitios: new Map(), locales: new Map(), paradas: new Map() }, pintados = [], motas = [];
  for (const c of l) {
    const p = en(c.x), r = c.r * e * (c === suya ? 1.3 : 1) + 1, b = caja(p, r), si = c === suya || (z >= c.dibujo && libre(b));
    if (si) { cajas.push(b); pintados.push([c, p, r]); } else motas.push([c, p]);
    quiero[c.capa].set(c.x, { mota: !si, suya: c === suya });
  }
  // El dibujo de su nivel, dentro de cada zona donde quepa: el color solo no basta.
  const marcas = [], vista = mapa.getBounds();
  if (z >= 9) for (const q of zonas) {
    const n = clase(q);
    if (n === 'sd' || !seVe(q) || !vista.intersects([[q.caja[0], q.caja[1]], [q.caja[2], q.caja[3]]])) continue;
    const s = centros(q).map((x) => [en(x), x]).find(([p, x]) => x.r * mapa.options.crs.scale(z) / 360 >= (nivel(q) >= 1 ? 12 : 24) && libre(caja(p, 11)));
    if (s) { cajas.push(caja(s[0], 11)); marcas.push([q, n, s[1]]); }
  }
  pintarNiveles(marcas);
  // Un punto que cae debajo de un dibujo sobra, salvo que sea una noticia.
  const vistas = [];
  for (const [c, p] of motas) {
    const tapado = c.capa !== 'avisos' && (!libre(caja(p, 1)) || vistas.some((q) => Math.abs(q.x - p.x) < 9 && Math.abs(q.y - p.y) < 9));
    if (tapado) quiero[c.capa].delete(c.x); else { vistas.push(p); cajas.push(caja(p, 5)); }
  }
  // Los nombres, al final: solo donde queda sitio.
  for (const [c, p, r] of pintados) {
    if (!c.nombre || (z < 15.5 && c !== suya)) continue;
    const corto = c.nombre.length > 34 ? c.nombre.slice(0, 32).trim() + '…' : c.nombre, w = Math.min(110, corto.length * 6.4 + 4) / 2, h = 15 * Math.ceil((corto.length * 6.4) / 106), b = [p.x - w, p.y + r + 1, p.x + w, p.y + r + 2 + h];
    if (c === suya || libre(b)) { cajas.push(b); quiero[c.capa].get(c.x).nombre = corto; }
  }
  for (const [k, m] of Object.entries(quiero)) {
    const capa = capas[k], quedan = new Set();
    for (const x of m.keys()) quedan.add((x.marca ||= MARCAS[k]?.(x)));
    capa.eachLayer((q) => { if (!quedan.has(q)) capa.removeLayer(q); });
    for (const [x, v] of m) {
      if (!capa.hasLayer(x.marca)) capa.addLayer(x.marca);
      const q = x.marca.getElement();
      q.classList.toggle('mota', v.mota); q.classList.toggle('elegida', v.suya);
      if (v.nombre) q.dataset.nombre = v.nombre; else delete q.dataset.nombre;
      x.marca.setZIndexOffset(v.suya ? 900 : v.mota ? -300 : k === 'locales' ? 300 : x.k === 'disparos' ? 200 : 0);
    }
  }
}
