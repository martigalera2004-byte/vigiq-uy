(() => {
  'use strict';
  const COLOR = { 3: '#d6203c', 2: '#ff8126', 1: '#ffcf33', bien: '#4fc981', gen: '#7d8ff0', 0: '#8f8aa6' };
  const NOMBRE = { 3: 'Evitar', 2: 'Mucha precaución', 1: 'Atención', bien: 'Buena fama', gen: 'Sin alertas oficiales', 0: 'Sin avisos destacados', sd: 'Sin datos' };
  const CADUCA = { queja: 90, suceso: 30 }; // días que un aviso sigue en el mapa
  const CERCA_ZONA = 200, CERCA_AVISO = 200; // metros
  const ANDAR_MAX = 40; // minutos a pie a partir de los que se abre el bus
  const PASO = 78; // metros por minuto andando (4,7 km/h)
  // Cuánto «alarga» cada metro una zona al buscar el camino que las evita.
  const PESO = { 3: 8, 2: 2.5, 1: 1.15, 0: 1 };
  // Tierra que se está mirando. La primera vez, por el reloj del móvil; luego, la última vista.
  let tierra = Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/Madrid' ? 'mallorca' : 'uruguay';
  try { if (TIERRAS[localStorage.getItem('tierra')]) tierra = localStorage.getItem('tierra'); } catch { /* navegación privada */ }
  const pais = () => TIERRAS[tierra], enMallorca = () => tierra === 'mallorca';
  const tierraDe = (lat, lon) => Object.keys(TIERRAS).find((k) => { const [s, o, n, e] = TIERRAS[k].caja; return lat >= s && lat <= n && lon >= o && lon <= e; });
  const $ = (id) => document.getElementById(id);

  let zonas = [], meta = {}, avisos = [], lugares = [], sitios = [], capa, momento = 'dia', base = 'dia'; // base: lo de ahora; momento: lo de la hora de salida, si se ha elegido una
  let posicion = null, marca = null, circulo = null, vigilando = null, siguiendo = false;
  let elegido = null; // {zona, lat, lon} | {aviso}
  let destino = null, origen = null, viaje = null, eligiendo = 'destino', guia = null;
  let mensaje = '';
  const ANDROID = /Android/i.test(navigator.userAgent), ESIPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const caidos = new Map(); // lo que no ha cargado: {t, fn}
  // Transporte: pestaña abierta, buses calculados, hora de salida elegida (null = ahora) y panel del menú.
  let modo = 'pie', elegidoModo = false, porLargo = false, porNoche = null, quiere = null, buses = null, cual = 0, cuando = null, panel = null, largo = null, verTodos = false;
  // Colores que se quieren ver (vacío = todos). No se guarda, para no abrir la app un día con las rojas ocultas.
  const soloColores = new Set();
  const seVe = (z) => !soloColores.size || soloColores.has(clase(z));
  let pintado = '', elegidoAntes = null, panelAntes = null;
  // Lo que se quiere ver en el mapa: cuatro interruptores. Se guardan los apagados.
  const CAPAS = { avisos: ['Avisos', 'Robos, disparos y quejas', 'robo'], sitios: ['Sitios', 'Qué ver, guardados y paradas', 'playa'], comercios: ['Comercios', 'Tiendas, bares y demás', 'carro'], comisarias: ['Comisarías', 'Dónde están', 'policia'] };
  const sinVer = new Set();
  try {
    // Antes se quitaban los iconos de uno en uno: un grupo queda apagado si se habían quitado todos los suyos.
    const DE_ANTES = { avisos: ['disparos', 'robo', 'queja', 'otro'], sitios: ['playa', 'museo', 'naturaleza', 'historia', 'faro', 'paseo'], comercios: ['fondo'], comisarias: ['policia'] };
    const g = JSON.parse(localStorage.getItem('iconos')), no = Array.isArray(g?.no) ? g.no : [...(localStorage.getItem('sitios') === 'no' ? DE_ANTES.sitios : []), ...(localStorage.getItem('policia') === 'no' ? ['policia'] : [])];
    for (const k in CAPAS) if (no.includes(k) || DE_ANTES[k].every((x) => no.includes(x))) sinVer.add(k);
    // La estancia que se había quitado del mapa sigue sin verse: ahora se cambia en «Mi estancia».
    if (no.includes('casa')) { if (sinVer.size < 4) Estancia.ocultar(true); localStorage.setItem('iconos', JSON.stringify({ no: [...sinVer] })); }
  } catch { /* navegación privada */ }
  const dibujo = L.layerGroup();

  // ---------- utilidades ----------
  // Todo el texto entra como texto, nunca como HTML.
  function el(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'n') e.dataset.n = v;
      else if (k.startsWith('aria') || k.startsWith('data-') || k === 'role' || k === 'style') e.setAttribute(k, v);
      else e[k] = v;
    }
    e.append(...hijos.flat(Infinity).filter((h) => h !== null && h !== undefined && h !== false));
    return e;
  }
  function icono(id) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + id); s.append(u);
    return s;
  }
  const boton = (texto, onclick, clase = 'gordo', ic) => el('button', { type: 'button', class: clase, onclick }, ic && icono(ic), texto);
  const enlace = (url, texto) => el('a', { href: url, target: '_blank', rel: 'noopener' }, texto);
  const fecha = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const nivel = (z, m = momento) => (z ? z.properties[m] : 0);
  // Clase de color: el verde solo aparece si nada sube el nivel.
  const clase = (z, m) => (!z || z.properties.sd ? 'sd' : nivel(z, m) || (z.properties.buena ? 'bien' : z.properties.general ? 'gen' : 0));
  const metros = (d) => (d >= 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : `${Math.max(10, Math.round(d / 10) * 10)} m`);
  const minutos = (m) => Math.max(1, Math.round(m / PASO));
  const tiempo = (m) => { const t = minutos(m); return t < 60 ? `${t} min` : `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
  const lista = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);
  const guardado = { // solo en este móvil
    leer: () => { try { return JSON.parse(localStorage.getItem('recientes')) || []; } catch { return []; } },
    poner: (l) => { try { localStorage.setItem('recientes', JSON.stringify(l)); } catch { /* navegación privada */ } },
  };

  // ---------- geometría ----------
  const anillos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
  function dentro(z, lat, lon) {
    const [s, o, n, e] = z.caja;
    if (lat < s || lat > n || lon < o || lon > e) return false;
    return anillos(z.geometry).some((pol) => {
      let si = false;
      for (const r of pol) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) si = !si;
      }
      return si;
    });
  }
  // En la orilla, un muelle o la rambla: si no cae dentro de ninguna, vale la más cercana a menos de 150 m, y se dice «junto a».
  const JUNTO = 150;
  function zonaEn(lat, lon) {
    const z = zonas.find((x) => dentro(x, lat, lon));
    if (z) return z;
    let mejor = null, d = JUNTO;
    for (const x of zonas) {
      const [s, o, n, e] = x.caja;
      if (lat < s - 0.002 || lat > n + 0.002 || lon < o - 0.002 || lon > e + 0.002) continue;
      const m = distancia(x, lat, lon);
      if (m < d) { d = m; mejor = x; }
    }
    return mejor;
  }
  const nombreEn = (z, lat, lon) => (dentro(z, lat, lon) ? '' : 'junto a ') + z.properties.nombre;
  const mayus = (t) => t[0].toUpperCase() + t.slice(1);
  const distancia = (z, lat, lon) => Math.min(...anillos(z.geometry).flat().map((r) => Rutas.proyectar(r.map(([x, y]) => [y, x]), lat, lon).d));
  const vigentes = () => avisos.filter((a) => a.vigente);

  // ---------- mapa ----------
  const mapa = L.map('mapa', { zoomControl: false, minZoom: 3, zoomSnap: 0.5, worldCopyJump: true }).fitBounds(pais().vista);
  mapa.attributionControl.setPrefix(false);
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
      const c = L.maplibreGL({ style: s, attributionControl: { customAttribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ' + OSM } }).addTo(mapa), g = c.getMaplibreMap();
      este.capa = c;
      let listo = false;
      g.on('style.load', () => {
        listo = true; iconosFondo();
        if (fondo?.m !== 'dia') return;
        // Mar azul claro y calles blancas: el amarillo y el naranja se reservan para las zonas.
        for (const l of g.getStyle().layers) {
          if (l.id === 'water') g.setPaintProperty(l.id, 'fill-color', '#a9dcf3');
          else if (l.type === 'line' && /^(road|bridge|tunnel)_/.test(l.id) && !/rail|path|pier|area/.test(l.id)) g.setPaintProperty(l.id, 'line-color', /casing/.test(l.id) ? '#cdd1e0' : '#ffffff');
        }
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
  mapa.on('click', (e) => { if (guia) return; if (panel === 'nueva') return ponerPunto(e.latlng.lat, e.latlng.lng); if (panel === 'marcar') return marcarEn(e.latlng.lat, e.latlng.lng); const q = dibujitoEn(e.latlng); if (q) return abrirDibujito(q); panel = null; verTodos = false; elegido = { zona: zonaEn(e.latlng.lat, e.latlng.lng), lat: e.latlng.lat, lon: e.latlng.lng }; mensaje = ''; siguiendo = false; abrirHoja(); pintar(); });
  dibujo.addTo(mapa);

  const estilo = (z) => {
    const n = clase(z);
    if (n === 'sd' || !seVe(z)) return { opacity: 0, fillOpacity: 0 };
    return { color: COLOR[n], weight: n === 0 ? 1 : 1.6, opacity: 0.85, dashArray: z.properties.aprox ? '7 6' : null, fillColor: COLOR[n], fillOpacity: { 3: 0.42, 2: 0.36, 1: 0.32, bien: 0.26, gen: 0.2, 0: 0.07 }[n] };
  };
  let altoHoja = 0; // mientras la hoja se mueve, dónde va a acabar
  // Deja libre lo que tapan el buscador y la hoja.
  let encuadre = null; // Leaflet no hace caso de un cambio de vista mientras dura el anterior: se deja para cuando acabe
  mapa.on('zoomend', () => { if (encuadre) { const [p, z] = encuadre; encuadre = null; setTimeout(() => encuadrar(p, z)); } });
  function encuadrar(puntos, zoom = 17) {
    if (mapa._animatingZoom) { encuadre = [puntos, zoom]; return; }
    encuadre = null;
    const h = $('hoja').getBoundingClientRect(), ancho = innerWidth >= 800;
    mapa.fitBounds(L.latLngBounds(puntos), { maxZoom: zoom, paddingTopLeft: ancho ? [h.right + 90, 40] : [34, document.querySelector('.mandos').getBoundingClientRect().bottom + 22], paddingBottomRight: ancho ? [40, 40] : [34, (altoHoja || h.height) + 78] });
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
      if (z >= 15 && !locs && !sinVer.has('sitios') && Viajes.datos && enMallorca()) { const b = mapa.getBounds().pad(0.3); for (const p of Viajes.datos.paradas) if (p.rutas.length && b.contains([p.lat, p.lon])) pon({ capa: 'paradas', x: p, r: 12, dibujo: 16 }); }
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

  // ---------- noticias automáticas (las escribe herramientas/noticias.py cada hora) ----------
  const tierraZona = new Map(); // nombre de zona → tierra
  let noticias = [], prensa = null, pedidas = 0;
  function ponerNoticias(d) {
    prensa = d;
    noticias = d.noticias.filter((n) => /^https:\/\//.test(n.url) && dias(n.fecha) <= CADUCA[n.tipo]);
    avisos = avisos.filter((a) => !a.auto);
    const aMano = avisos.filter((a) => dias(a.fecha) <= CADUCA[a.tipo]);
    // Si ya hay un aviso revisado a mano en ese cruce, no se pone otro encima.
    for (const n of noticias) if (n.lat && !aMano.some((a) => Rutas.metrosEntre([a.lat, a.lon], [n.lat, n.lon]) < 150)) avisos.push({ ...n, auto: true, zona: n.zonas.join(' / '), publicado: n.fecha });
  }
  function sinPrensa() { cae('noticias', 'No se han podido cargar las noticias.', () => pedirNoticias().then(() => { pintarAvisos(); if (panel === 'noticias' || (!guia && !panel && !elegido && !destino)) pintar(); })); }
  function pedirNoticias() {
    pedidas = Date.now();
    return leer('data/noticias.json').then(ponerNoticias).catch((e) => { console.warn(e); if (!prensa) sinPrensa(); });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && prensa && Date.now() - pedidas > 1200000) pedirNoticias().then(() => { pintarAvisos(); if (!guia && !panel && !elegido && !destino) pintar(); });
  });
  const medios = (n) => [n, ...(n.otros || [])].flatMap((o, i) => [i ? ' · ' : '', enlace(o.url, o.medio)]);
  const filaNoticia = (n, conZona) => el('li', {}, el('span', { class: 'que-es' }, dibujoAviso(claseAviso(n).k), n.que), el('b', {}, `«${n.titular}»`), el('span', { class: 'menor' }, `${fecha(n.fecha)}${conZona ? ' · ' + n.zonas.join(' / ') : ''} · `, medios(n), n.barrio_dudoso && `. Los medios no coinciden en el barrio: ${lista(n.zonas)}.`),
    n.lat && boton('Ver en el mapa', () => { panel = null; mensaje = ''; siguiendo = false; elegido = { aviso: avisos.find((a) => a.url === n.url) || avisos.find((a) => Rutas.metrosEntre([a.lat, a.lon], [n.lat, n.lon]) < 150) || { ...n, auto: true, zona: n.zonas.join(' / '), publicado: n.fecha } }; abrirHoja(); pintar(); encuadrar([[n.lat, n.lon]], 16); }, 'enlace'));
  function noticiasDe(z) {
    const l = noticias.filter((n) => n.zonas.includes(z.properties.nombre));
    if (!l.length) return null;
    return el('details', { class: 'solo-abierta' }, el('summary', {}, `En las noticias (${l.length})`), el('ul', { class: 'noticias' }, l.slice(0, 5).map((n) => filaNoticia(n))), l.length > 5 && boton('Ver todas las noticias', () => abrirPanel('noticias'), 'enlace'),
      el('p', { class: 'menor' }, 'Recogidas de forma automática. No cambian el color de la zona.'));
  }
  // Homicidios y tiroteos de los últimos 7 días, a la vista en la ficha. No cambian el color ni ponen un punto.
  const gravesDe = (z) => (z ? noticias.filter((n) => n.tipo !== 'queja' && dias(n.fecha) <= 7 && n.zonas.includes(z.properties.nombre) && /Disparos|Muerte violenta/.test(claseAviso(n).que)) : []);
  function graves(z) {
    const l = gravesDe(z);
    if (!l.length) return null;
    return el('div', { class: 'graves', role: 'note' }, el('h3', {}, dibujoAviso('disparos'), 'En los últimos 7 días'),
      l.slice(0, 2).map((n) => el('p', {}, `«${n.titular}» `, el('span', { class: 'menor' }, `${fecha(n.fecha)} · `, medios(n), n.barrio_dudoso && `. Los medios no coinciden en el barrio: ${lista(n.zonas)}.`))),
      l.length > 2 && el('p', { class: 'menor' }, `Y ${l.length - 2} más, en «En las noticias».`));
  }
  function vistaNoticias() {
    if (!pais().medios) return [cabecera('noticia', 'Últimas noticias', pais().nombre), nota('Todavía no leo noticias de aquí. Las zonas y los avisos revisados a mano sí están en el mapa.')];
    const fallos = (prensa?.fallos || []).filter((f) => pais().medios.includes(f)), deAqui = noticias.filter((n) => n.r === tierra || n.zonas.some((x) => tierraZona.get(x) === tierra));
    const v = verTodos ? deAqui : deAqui.slice(0, 10), h = prensa && new Date(prensa.revisado), horas = h && (Date.now() - h) / 36e5;
    const cuando = h && `${h.toLocaleDateString('es', { day: 'numeric', month: 'short' })} a las ${h.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
    return [cabecera('noticia', 'Últimas noticias', 'Robos y violencia en las zonas del mapa'),
      !prensa ? reintento('noticias') || nota('Cargando las noticias…') : el('p', { class: 'menor bloque' }, `Revisado el ${cuando}.`, horas > 24 && el('b', {}, ' Hace más de un día: puede faltar algo reciente.'), fallos.length > 0 && ` No se pudo leer: ${fallos.join(', ')}.`),
      prensa && !deAqui.length && el('p', { class: 'bloque' }, 'No hay noticias recientes. No significa que no pase nada.'),
      v.length > 0 && el('ul', { class: 'noticias bloque' }, v.map((n) => filaNoticia(n, true))),
      deAqui.length > v.length && boton(`Ver las ${deAqui.length}`, () => { verTodos = true; pintar(); }, 'enlace'),
      el('p', { class: 'menor bloque' }, `Se leen solas varias veces al día en ${pais().medios}. ${enMallorca() ? 'Es un solo medio, así que faltarán. ' : ''}Puede haber errores o faltar noticias. No cambian el color de las zonas.`)];
  }

  // ---------- qué recomendar ----------
  function recomienda(z, m = momento) {
    const n = nivel(z, m), noche = m === 'noche';
    if (!z || z.properties.sd) return 'No tengo información de aquí. No significa que sea segura.';
    if (n === 3) return 'Rodéala. Si tienes que ir, taxi o bus hasta la puerta.';
    if (n === 2) return noche ? 'De noche, mejor en taxi que a pie.' : 'Puedes ir, con mucha precaución.';
    if (n === 1) return noche ? 'Puedes ir, atento y por calles con gente.' : 'Puedes ir, pero atento.';
    if (z.properties.buena) return 'Puedes ir, con las precauciones de siempre.';
    if (z.properties.general) return 'Ninguna fuente oficial la señala. No significa que sea segura.';
    if (z.properties.region === 'montevideo') return `No está entre las que más robos tienen, pero hubo ${z.properties.rapinas} con violencia en un año. Ve atento.`;
    return 'Las fuentes no son claras. Ve atento.';
  }
  function precauciones(z, n = nivel(z)) {
    const p = z ? z.properties : {}, noche = momento === 'noche', l = [], costa = p.costa || p.region === 'maldonado' || p.region === 'rocha';
    if (n >= 2 || p.tirones) l.push('Lleva el móvil guardado. Para mirar el mapa, entra en un comercio.');
    else l.push('No camines mirando el móvil.');
    if (p.region ? p.region !== 'mallorca' : tierra === 'uruguay') l.push(['No lleves collares ni cadenas al cuello. ', enlace('https://www.exteriores.gob.es/Embajadas/montevideo/es/ViajarA/Paginas/Recomendaciones-de-viaje.aspx', 'Lo pide la Embajada de España')]);
    if (n >= 1 && !costa) l.push('Bolso cruzado y hacia la pared, no hacia la calle.');
    if (n >= 2) l.push('Si te piden las cosas, dalas. No te resistas.');
    if (noche) l.push('Ve por calles con luz y gente. La playa, mejor de día.');
    if (costa) l.push('En la playa, no dejes tus cosas solas. En la casa, cierra puertas y ventanas.');
    return el('ul', { class: 'consejos' }, l.map((t) => el('li', {}, el('span', {}, t))));
  }
  const bloque = (titulo, ...h) => el('div', { class: 'bloque solo-abierta' }, el('h3', {}, titulo), h);

  function porque(z) {
    const p = z.properties, ul = el('ul', { class: 'razones' });
    for (const f of p.fuentes) ul.append(el('li', {}, el('b', {}, f.quien + ': '), f.dice + ' ', enlace(f.url, f.consulta ? `Ver (consultado el ${fecha(f.fecha)})` : `Ver (${fecha(f.fecha)})`)));
    if (p.sd) return el('p', { class: 'menor bloque solo-abierta' }, 'No he encontrado ninguna fuente fiable que hable de este sitio, ni para bien ni para mal.');
    if (p.general) ul.append(el('li', {}, el('b', {}, 'Ojo: '), 'lo que hay habla del país o de la costa en general, no de este sitio.'));
    if (!p.fuentes.length) ul.append(el('li', {}, el('b', {}, 'Opinión local: '), 'todavía no hay ninguna fuente revisada.'));
    if (p.region === 'mallorca') ul.append(el('li', {}, el('b', {}, 'Denuncias: '), 'no he encontrado cifras oficiales por barrio, solo de toda la isla. Por eso aquí cuentan la prensa y los vecinos.'));
    else if (p.region === 'montevideo') {
      ul.append(el('li', {}, el('b', {}, 'Denuncias: '), `${p.rapinas} robos con violencia (${meta.periodo}). Es el n.º ${p.puesto_total} de 62 barrios, y el n.º ${p.puesto_rapinas} por superficie.`));
      ul.append(el('li', {}, el('b', {}, 'A quien va a pie: '), `${p.a_pie} tirones y atracos, n.º ${p.puesto_a_pie} de 62 por superficie.` + (p.pct_noche === null ? '' : ` El ${p.pct_noche} % fue entre las 20:00 y las 6:00.` + (p.sube_noche ? ' Por eso sube un nivel de noche.' : ''))));
    } else if (p.comisaria) {
      const c = p.comisaria;
      ul.append(el('li', {}, el('b', {}, 'Denuncias: '), `la comisaría de ${c.sede} registró ${c.hurtos} hurtos y ${c.rapinas} robos con violencia (${meta.periodo}). Cubre una zona más grande que esta, así que no cambia el nivel.`));
    } else ul.append(el('li', {}, el('b', {}, 'Denuncias: '), 'sin cifra propia para este lugar.'));
    return el('details', { class: 'solo-abierta' }, el('summary', {}, '¿Por qué?'), ul, p.nota && el('p', { class: 'menor' }, p.nota), p.aprox && el('p', { class: 'menor' }, 'El borde es aproximado: lo he dibujado yo a partir de las calles que nombran las fuentes.'));
  }

  // ---------- carteles ----------
  function cartel(n, donde, titulo, que, quitar) {
    return el('div', { class: 'cartel', n }, donde && el('p', { class: 'donde' }, donde), el('h2', {}, titulo), que && el('p', { class: 'que' }, que),
      quitar && el('button', { type: 'button', class: 'quitar', 'aria-label': 'Cerrar', onclick: quitar }, icono('cerrar')));
  }
  const cartelZona = (z, donde, quitar) => cartel(clase(z), donde, z ? `${z.properties.nombre}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos', recomienda(z), quitar);
  const quitarElegido = () => { panel = elegido?.vuelve || null; elegido = null; mensaje = ''; pintar(); };

  function vistaZona() {
    const { zona, lat, lon } = elegido;
    return [
      cartelZona(zona, !zona ? 'Este punto' : dentro(zona, lat, lon) ? 'Has tocado' : 'Has tocado junto a', quitarElegido),
      graves(zona),
      el('div', { class: 'par' }, boton('Ir a este punto', () => irA({ nombre: 'Punto en el mapa', lat, lon }), 'gordo', 'lugar')), el('div', { class: 'acciones' }, alViaje(cercaDe(lat, lon, zona), lat, lon), accion('sitios', 'Guardar', () => apuntar(lat, lon), { 'aria-label': 'Guardar este punto' })),
      zona && bloque('Si vas', precauciones(zona)),
      zona && noticiasDe(zona), zona && porque(zona),
    ];
  }
  // ---------- fotos de los sitios (Wikimedia Commons) ----------
  let fotos = null, pidiendo = false;
  function pedirFotos() {
    if (fotos || pidiendo) return;
    pidiendo = true;
    leer('data/fotos.json').then((d) => { fotos = d.fotos; pintar(); }).catch((e) => console.warn(e)).finally(() => { pidiendo = false; });
  }
  // Cada foto: [archivo, carpeta en Commons, ancho, autor, licencia, enlace a la licencia].
  const urlFoto = ([archivo, carpeta, ancho], w) => {
    const a = encodeURIComponent(archivo.replace(/ /g, '_')), b = 'wikimedia.org/wikipedia/commons/';
    return ancho > w ? `https://thumb.${b}thumb/${carpeta}/${a}/${w}px-${a}` : `https://upload.${b}${carpeta}/${a}`;
  };
  const credito = ([archivo, , , autor, lic, url]) => [enlace('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(archivo.replace(/ /g, '_')), autor), ' · ', url ? enlace(url, lic) : lic];
  // El sitio que corresponde a un destino buscado: mismo nombre, o a menos de 40 m.
  const isla = (p) => (p && p.lat !== undefined && Object.values(TIERRAS).flatMap((t) => t.islas).find((x) => x.p.some((q) => Rutas.metrosEntre(q, [p.lat, p.lon]) < x.r))) || null;
  const sitioDe = (d) => sitios.find((s) => Math.hypot(s.lat - d.lat, (s.lon - d.lon) * 0.82) * 111320 < (Rutas.normal(s.n) === Rutas.normal(d.nombre) ? 2000 : 40));
  // Si una miniatura falla, se prueba una vez más en la dirección antigua de Wikimedia antes de darla por perdida.
  const otraVez = (alFallar) => (e) => {
    const img = e.target;
    if (img.dataset.otra) return alFallar(img);
    img.dataset.otra = '1';
    setTimeout(() => { const u = img.src.replace('//thumb.', '//upload.'); img.removeAttribute('src'); img.src = u; }, 1500);
  };
  function tiraFotos(s, corta) {
    const l = fotos?.[s.n];
    if (!l || s.sinFotos) { pedirFotos(); return null; }
    const tira = (s.tira ||= el('div', { class: 'fotos', tabIndex: 0, role: 'region', 'aria-label': 'Fotos de ' + s.n }, l.map((f, i) => el('figure', {},
      el('button', { type: 'button', 'aria-label': `Ampliar foto ${i + 1} de ${l.length}`, onclick: () => verFoto(s, i) },
        el('img', { loading: i > 1 ? 'lazy' : 'eager', decoding: 'async', alt: `${s.n}, foto ${i + 1}`, src: urlFoto(f, 500), onerror: otraVez((img) => { img.closest('figure').remove(); if (!s.tira.children.length) { s.tira.remove(); s.tira = null; s.sinFotos = true; } }) })),
      el('figcaption', {}, credito(f))))));
    tira.classList.toggle('corta', !!corta);
    return tira;
  }
  function verFoto(s, i) {
    const l = fotos[s.n], d = $('visor'), t = $('visor-tira');
    $('visor-titulo').textContent = s.n;
    t.replaceChildren(...l.map((f, k) => el('figure', {}, el('img', { loading: 'lazy', decoding: 'async', alt: `${s.n}, foto ${k + 1}`, src: urlFoto(f, 1280), onerror: otraVez((img) => img.replaceWith(el('p', { class: 'no-carga' }, 'Esta foto no ha cargado. Prueba otra vez en un rato.'))) }), el('figcaption', {}, `${k + 1} de ${l.length} · `, credito(f)))));
    d.showModal();
    t.scrollLeft = i * t.clientWidth;
  }
  $('cerrar-visor').onclick = () => $('visor').close();
  $('visor').addEventListener('close', () => $('visor-tira').replaceChildren());

  // Webs oficiales y precios comprobados a mano (data/enlaces.json), siempre con la fecha en que se miraron.
  let enlaces = { empresas: {}, sitios: {} };
  function entradas(s) {
    const e = enlaces.sitios[s.n];
    if (!e) return s.t === 'museo' && nota('No sé los horarios ni el precio. Mira si está abierto antes de ir.');
    return el('div', { class: 'bloque entradas' }, el('h3', {}, 'Entradas y horario'), e.nota && el('p', {}, conCambio(e.nota)),
      el('div', { class: 'botones' }, e.enlaces.map(([t, u]) => el('a', { class: 'gordo claro', href: u, target: '_blank', rel: 'noopener' }, t))),
      cambio && /\{\d/.test(e.nota) && el('p', { class: 'menor' }, `Cambio del ${fecha(cambio.fecha)}: `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. Es aproximado.'),
      el('p', { class: 'menor' }, e.nota ? `Mirado en su web el ${fecha(enlaces.revisado)}. Puede cambiar.` : 'No sé el horario ni el precio: míralos en su web.'));
  }
  // En data/enlaces.json los precios van en pesos uruguayos entre llaves: {400}. El cambio se pide una vez al día y se guarda en el móvil.
  let cambio = null;
  try { cambio = JSON.parse(localStorage.getItem('cambio')); } catch { /* navegación privada */ }
  function pedirCambio() {
    if (cambio?.r && Date.now() < cambio.hasta) return;
    fetch('https://open.er-api.com/v6/latest/UYU').then((r) => { if (!r.ok) throw new Error('cambio ' + r.status); return r.json(); }).then((d) => {
      if (!(d.rates?.USD > 0 && d.rates?.EUR > 0)) throw new Error('cambio sin datos');
      cambio = { usd: d.rates.USD, eur: d.rates.EUR, r: Object.fromEntries(Object.entries(d.rates).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && v > 0)), fecha: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10), hasta: d.time_next_update_unix * 1000 };
      try { localStorage.setItem('cambio', JSON.stringify(cambio)); } catch { /* navegación privada */ }
      if (document.querySelector('.entradas') || cercanos?.cat === 8 || panel === 'divisas') pintar();
    }).catch((e) => { console.warn(e); if (!cambio) cae('cambio', 'No se ha podido mirar a cuánto está cada moneda.', pedirCambio); if (panel === 'divisas') pintar(); });
  }
  const conCambio = (t) => t.replace(/\{(\d+)\}/g, (_, n) => {
    const v = (c) => (n * c).toLocaleString('es', { maximumFractionDigits: n * c < 100 ? 1 : 0 });
    return `${n} pesos` + (cambio ? ` (unos ${v(cambio.usd)} US$ o ${v(cambio.eur)} €)` : '');
  });
  const billete = (empresa) => { const [t, u] = enlaces.empresas[empresa] || enlaces.resto || []; return u && el('a', { class: 'billete', href: u, target: '_blank', rel: 'noopener', 'aria-label': `${t} en ${empresa}` }, t); };

  function vistaSitio() {
    const s = elegido.sitio, z = zonaEn(s.lat, s.lon), n = clase(z);
    return [
      cartel(n, `${TIPOS[s.t]} · ${z ? `${nombreEn(z, s.lat, s.lon)}: ${NOMBRE[n].toLowerCase()}` : 'Sin datos de la zona'}`, s.n, recomienda(z), quitarElegido),
      graves(z),
      tiraFotos(s),
      el('div', { class: 'par' }, boton('Ir aquí', () => irA({ nombre: s.n, lat: s.lat, lon: s.lon }), 'gordo', 'lugar')), botonesPlan(s.n, s.lat, s.lon, alViaje(s.n, s.lat, s.lon)),
      el('p', { class: 'bloque' }, s.d ? s.d + ' ' : 'Solo tengo la ubicación, sin descripción. ', enlace(s.u, s.f)),
      datosDe(s, false),
      entradas(s),
      z && bloque('Si vas', precauciones(z)), z && noticiasDe(z), z && porque(z),
    ];
  }
  function vistaAviso() {
    const a = elegido.aviso, z = zonaEn(a.lat, a.lon);
    const tipo = el('p', { class: 'bloque que-es grande' }, dibujoAviso(claseAviso(a).k), a.que);
    const zonaDice = z ? `Zona: ${NOMBRE[clase(z)].toLowerCase()}.` : 'Zona sin datos.';
    if (a.auto) return [
      cartel(clase(z), 'En las noticias · ' + a.zona, a.lugar, zonaDice, quitarElegido), tipo,
      el('p', { class: 'bloque' }, el('b', {}, `«${a.titular}»`)),
      el('p', { class: 'bloque' }, `${fecha(a.fecha)}. `, medios(a)),
      el('p', { class: 'menor bloque solo-abierta' }, `La app ha leído la noticia y ha puesto el punto sola, así que puede equivocarse. Se quita ${CADUCA[a.tipo]} días después.`),
    ];
    return [
      cartel(clase(z), 'Calle mencionada · ' + a.zona, a.lugar, a.tipo === 'queja' ? 'Los vecinos la nombran. Mejor pasa por otra calle.' : zonaDice, quitarElegido), tipo,
      el('p', { class: 'bloque' }, a.motivo),
      el('p', { class: 'bloque' }, `Último hecho: ${fecha(a.fecha)}. `, enlace(a.url, `${a.medio}, ${fecha(a.publicado)}`)),
      el('p', { class: 'menor bloque solo-abierta' }, `Se quita solo ${CADUCA[a.tipo]} días después del último hecho.`),
    ];
  }
  function vistaInicio() {
    return [el('div', { class: 'par' }, boton('Ver dónde estoy', ubicar, 'gordo', 'aqui'))];
  }

  // Cambia de tierra: teléfono de emergencias, callejero, reloj y textos.
  function ponerTierra(k) {
    if (!k || k === tierra) return;
    tierra = k;
    try { localStorage.setItem('tierra', k); } catch { /* navegación privada */ }
    sol = ''; // sin el aviso de «ha atardecido»
    pintarTierra(); cargarRedes(); mirarSol();
    if (enMallorca()) pedirViajes();
    if (!destino && !guia) pintar();
  }
  function viajarA(k) { panel = null; elegido = null; siguiendo = false; if (destino) quitarDestino(); ponerTierra(k); pintar(); encuadrar(pais().vista); }
  // El botón de emergencias mira dónde estás de verdad, no qué mapa ves.
  const dondeEstoy = () => (posicion && tierraDe(posicion.lat, posicion.lon)) || tierra;
  // Si no se sabe dónde está la persona, no se da por hecho el país: salen los dos números.
  const paisSeguro = () => (posicion ? tierraDe(posicion.lat, posicion.lon) : null) || null;
  const emergencias = () => (paisSeguro() ? [paisSeguro()] : Object.keys(TIERRAS)).map((k) => ({ n: TIERRAS[k].sos, pais: TIERRAS[k].nombre, solo: !!paisSeguro() }));
  const sosTexto = () => { const l = emergencias(); return l.length === 1 ? l[0].n : lista(l.map((x) => `${x.n} en ${x.pais}`)).replace(' y ', ' o al '); };
  const botonesSos = () => emergencias().map((x) => llamar(x.n, x.solo ? `Llamar al ${x.n}` : `Llamar al ${x.n} (${x.pais})`, 'gordo'));
  function vistaSos() {
    if (paisSeguro()) return [cabecera('telefono', 'Emergencias', `Estás en ${emergencias()[0].pais}`), el('div', { class: 'par' }, botonesSos())];
    return [cabecera('telefono', 'Emergencias', '¿Dónde estás?'), el('div', { class: 'par', id: 'sos-dos' }, botonesSos()),
      nota('No sé dónde estás. Si activas la ubicación, sale solo el número del país en el que estés.'), el('div', { class: 'par' }, boton('Activar la ubicación', () => { ubicar(); abrirPanel('sos'); }, 'gordo claro', 'aqui'))];
  }
  function pintarTierra() {
    const b = document.querySelector('.sos'), l = emergencias(), uno = l.length === 1;
    b.textContent = uno ? l[0].n : 'SOS'; b.href = uno ? 'tel:' + l[0].n : '#sos';
    b.onclick = uno ? null : (e) => { e.preventDefault(); abrirPanel('sos'); };
    b.setAttribute('aria-label', uno ? `Llamar al ${l[0].n}, emergencias en ${l[0].pais}` : 'Números de emergencias');
    document.title = 'Vigía · ' + pais().nombre;
    document.body.dataset.tierra = tierra;
  }
  mapa.on('moveend', () => { if (guia || mapa.getZoom() < 7.5) return; const c = mapa.getCenter(); ponerTierra(tierraDe(c.lat, c.lng)); });

  function alrededor() {
    const { lat, lon } = posicion, actual = zonaEn(lat, lon), base = nivel(actual);
    const zona = zonas.filter((z) => z !== actual && nivel(z) >= 2 && nivel(z) > base)
      .map((z) => ({ z, d: distancia(z, lat, lon) })).filter((x) => x.d <= CERCA_ZONA).sort((a, b) => nivel(b.z) - nivel(a.z) || a.d - b.d)[0];
    const aviso = vigentes().map((a) => ({ a, d: Rutas.metrosEntre([lat, lon], [a.lat, a.lon]) }))
      .filter((x) => x.d <= CERCA_AVISO).sort((a, b) => a.d - b.d)[0];
    return { actual, zona, aviso };
  }
  function tirasCerca() {
    const { zona, aviso } = alrededor(), t = [];
    if (zona) t.push(el('p', { class: 'cerca' }, el('i', { n: nivel(zona.z) }), el('span', {}, el('b', {}, `A ${metros(zona.d)}: ${zona.z.properties.nombre}. `), NOMBRE[nivel(zona.z)] + '.')));
    if (aviso) t.push(el('p', { class: 'cerca' }, el('i', { class: 'punto' }), el('span', {}, el('b', {}, `A ${metros(aviso.d)}: ${aviso.a.lugar}. `), aviso.a.tipo === 'queja' ? 'La nombran los vecinos.' : 'La nombran por un suceso reciente.')));
    return t;
  }
  function vistaAqui() {
    const z = zonaEn(posicion.lat, posicion.lon);
    return [...tirasCerca(), cartelZona(z, posicion.precision > 300 ? 'Quizá estás en' : z && !dentro(z, posicion.lat, posicion.lon) ? 'Estás junto a' : 'Estás en'),
      graves(z),
      posicion.precision > 100 && el('p', { class: 'menor bloque' }, `Ubicación poco precisa: puede fallar unos ${metros(posicion.precision)}.`, posicion.precision > 500 && ANDROID ? ' Mira que la ubicación del móvil esté activada y que el navegador tenga permiso para la ubicación precisa.' : ' En el iPhone, mira que «Ubicación exacta» esté activada: Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari.'),
      z && bloque('Mientras caminas', precauciones(z)), z && noticiasDe(z), z && porque(z)];
  }

  // ---------- destino y camino ----------
  const nivelDe = (red) => { const m = new Map(zonas.map((z) => [z.properties.nombre, z])); return red.zonas.map((n) => m.get(n)); };
  function calcular() {
    aplicarHora(true);
    calcularCamino();
    if (porLargo || porNoche) { modo = 'pie'; porLargo = false; porNoche = null; }
    // Una caminata de más de 40 minutos se abre en el bus, salvo que se haya elegido otra cosa.
    if (viaje?.fallo === 'lejos' && modo === 'pie') modo = 'bus';
    else if (viaje && !viaje.fallo && modo === 'pie' && !elegidoModo && !guia && (minutos(actual().metros) > ANDAR_MAX || (destino.casa && momento === 'noche'))) { modo = 'bus'; porLargo = true; }
    calcularBuses();
  }
  function calcularCamino() {
    const de = origen || (posicion && { nombre: 'Mi ubicación', lat: posicion.lat, lon: posicion.lon });
    viaje = destino && de ? trazar(de, destino) : null;
  }
  // El camino entre dos puntos, sin tocar la pantalla. Lo usan el destino y las propuestas de «Qué hacer».
  function trazar(de, destino) {
    if (isla(de) || isla(destino)) { return { de, fallo: 'isla' }; }
    const ta = tierraDe(de.lat, de.lon), tb = tierraDe(destino.lat, destino.lon);
    if (tb && ta !== tb) { return { de, fallo: 'fuera' }; }
    const red = Rutas.redDe(de.lat, de.lon), otra = Rutas.redDe(destino.lat, destino.lon);
    if (!red) { return { de, fallo: pais().redes.some((r) => !Rutas.redes[r]) ? 'cargando' : 'fuera' }; }
    if (red !== otra) { return { de, fallo: 'lejos' }; }
    if (Rutas.metrosEntre([de.lat, de.lon], [destino.lat, destino.lon]) > 15000) { return { de, fallo: 'lejos' }; }
    const zs = nivelDe(red), puntosAviso = vigentes().filter((a) => a.tipo === 'queja');
    const porAviso = new Map(); // tramos junto a una calle con quejas
    for (const a of puntosAviso) for (let i = 0; i < red.off.length; i++) {
      const o = red.off[i], n = red.t[o], m = red.t[o + 1];
      if (Math.min(Rutas.metrosEntre([red.lat[n], red.lon[n]], [a.lat, a.lon]), Rutas.metrosEntre([red.lat[m], red.lon[m]], [a.lat, a.lon])) < 100) porAviso.set(i, a);
    }
    const via = [1, 1.3, 1.5];
    const base = (i) => via[red.t[red.off[i] + 4] & 3];
    // f baja la exigencia: por el borde de una zona cuenta la cuarta parte.
    const evita = (f) => (i) => { const o = red.off[i], z = red.t[o + 3], g = red.t[o + 4] & 4 ? f / 4 : f; return base(i) * (z < 0 ? 1 : 1 + (PESO[nivel(zs[z])] - 1) * g) * (porAviso.has(i) ? 1 + 3 * f : 1); };
    const resumir = (c) => {
      if (!c || c.saltoInicio > 800 || c.saltoFin > 800) return null;
      const malas = (m, de = c.zonas) => [...de].map(([n, d]) => ({ z: zonas.find((x) => x.properties.nombre === n), d })).filter((x) => nivel(x.z, m) >= 2 && x.d > 40).sort((a, b) => nivel(b.z, m) - nivel(a.z, m) || b.d - a.d);
      c.metros += c.saltoInicio + c.saltoFin;
      return { ...c, malas: malas(momento), malasNoche: malas('noche'), bordea: malas(momento, c.bordes), avisos: [...new Set(c.tramos.filter((i) => porAviso.has(i)).map((i) => porAviso.get(i)))] };
    };
    const A = [de.lat, de.lon], B = [destino.lat, destino.lon];
    const corto = resumir(Rutas.camino(red, A, B, base)), rodeos = [1, 0.4, 0.15].map((f) => resumir(Rutas.camino(red, A, B, evita(f))));
    // El que más evita, salvo que obligue a una vuelta enorme y haya otro razonable.
    const libre = corto && (rodeos.find((c) => c && c.metros <= corto.metros * 1.5 + 300) || rodeos[0]);
    if (!corto || !libre) { return { de, fallo: 'sin' }; }
    const riesgo = (c) => c.malas.reduce((s, x) => s + x.d * (nivel(x.z) === 3 ? 3 : 1), 0) + c.bordea.reduce((s, x) => s + x.d * (nivel(x.z) === 3 ? 0.7 : 0.2), 0) + c.avisos.length * 150;
    const distintos = riesgo(corto) - riesgo(libre) > 60;
    return { de, red, pesoEvita: evita(1), corto, libre: distintos ? libre : corto, distintos, cual: 'libre' };
  }
  const actual = () => viaje[viaje.cual];

  function dibujar() {
    dibujo.clearLayers();
    if (elegido?.parada && enParada?.p === elegido.parada) for (const x of salidasDe(enParada.p, enParada.l).slice(0, 12)) if (x.vivo?.gps) marcaVehiculo(x.vivo.gps, x.linea).addTo(dibujo);
    if (elegido && (guia || !(elegido.aviso || elegido.sitio || elegido.puesto || elegido.parada || elegido.local))) pin(elegido.lat, elegido.lon, 'meta').addTo(dibujo);
    if (!destino || panel) return;
    pin(destino.lat, destino.lon, 'meta').addTo(dibujo);
    if (viaje && origen) pin(origen.lat, origen.lon, 'meta salida').addTo(dibujo);
    if (modo === 'bus' && !guia) return dibujarBus();
    if (!viaje || viaje.fallo) return;
    const noche = tema === 'noche', c = actual();
    if (viaje.distintos && !guia) {
      const otro = viaje.cual === 'libre' ? 'corto' : 'libre';
      L.polyline(viaje[otro].linea, { color: noche ? '#fff' : '#201a3a', weight: 4, opacity: 0.55, dashArray: '2 9', interactive: false }).addTo(dibujo);
    }
    L.polyline(c.linea, { color: '#fff', weight: 11, interactive: false }).addTo(dibujo);
    L.polyline(c.linea, { color: '#1f6fd6', weight: 6.5, interactive: false }).addTo(dibujo);
  }

  const cruza = (c) => {
    const t = c.malas.map((x) => `${x.z.properties.nombre} (${metros(x.d)})`);
    const b = c.bordea.filter((x) => x.d > 100 && !c.malas.some((y) => y.z === x.z)).map((x) => x.z.properties.nombre);
    const a = c.avisos.map((x) => `pasa junto a ${x.lugar}`);
    const frases = [t.length ? 'cruza ' + lista(t) : '', b.length ? 'bordea ' + lista(b) : '', ...a].filter(Boolean).join('; ');
    return frases ? frases[0].toUpperCase() + frases.slice(1) : 'No cruza zonas naranjas ni rojas';
  };
  const sinDatos = (c) => 1 - zonas.reduce((s, z) => s + (clase(z) === 'sd' ? 0 : (c.zonas.get(z.properties.nombre) || 0) + (c.bordes.get(z.properties.nombre) || 0)), 0) / Math.max(1, c.metros);
  function vistaCamino() {
    if (!viaje) return [el('div', { class: 'bloque' }, el('h3', {}, '¿Desde dónde sales?'), el('div', { class: 'par' },
      boton('Desde donde estoy', ubicar, 'gordo', 'aqui'), boton('Elegir otro punto', () => abrirBusca('origen'), 'gordo claro', 'lupa')))];
    if (viaje.fallo) {
      if (viaje.fallo === 'cargando' && caidos.has('callejero')) return [reintento('callejero')];
      const t = { cargando: 'Preparando el callejero…', fuera: `La salida está fuera de lo que cubre la app en ${pais().nombre}. Elige desde dónde saldrías.`, lejos: 'Está demasiado lejos para ir andando. Mira el bus o el taxi.', sin: 'No encuentro un camino a pie hasta ahí.' }[viaje.fallo];
      return [el('p', { class: 'cerca bloque' }, el('i'), el('span', {}, t)), viaje.fallo === 'fuera' && boton('Elegir salida', () => abrirBusca('origen'), 'gordo', 'lupa')];
    }
    const { corto, libre, distintos } = viaje, c = actual(), extra = libre.metros - corto.metros;
    const todas = (r) => [...r.malas, ...r.bordea];
    const evitadas = [...new Set(todas(corto).filter((x) => !todas(libre).some((y) => y.z === x.z && y.d > x.d * 0.6)).map((x) => x.z))];
    const nombres = [...evitadas.map((z) => z.properties.nombre), ...corto.avisos.filter((a) => !libre.avisos.includes(a)).map((a) => a.lugar)];
    const enRojo = [viaje.de, destino].some((p) => nivel(zonaEn(p.lat, p.lon)) === 3);
    let titulo, texto = '';
    if (distintos) {
      titulo = nombres.length ? `Rodea ${lista(nombres.slice(0, 2))}` : 'Mejor da un rodeo';
      texto = minutos(extra) < 2 ? 'Tardas casi lo mismo.' : `Son ${minutos(extra)} minutos más.`;
      if (extra > 1200 || extra > corto.metros * 0.6) texto += ' Es un rodeo largo: mejor bus o taxi.';
      else if (libre.malas.length) texto += ` Aun así pasas ${lista(libre.malas.slice(0, 3).map((x) => `${metros(x.d)} por ${x.z.properties.nombre}`))}.`;
    } else if (corto.malas.length || corto.avisos.length) {
      titulo = 'No hay un rodeo que ayude';
      texto = `${cruza(corto)}. ` + (enRojo || corto.malas.some((x) => nivel(x.z) === 3) || momento === 'noche' ? 'Mejor bus o taxi.' : 'Ve atento en ese tramo.');
    } else titulo = 'No hace falta rodear nada';
    if (enRojo && distintos) texto += ' La salida o la llegada están en zona a evitar: mejor bus o taxi.';
    const op = (k, nombre) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(viaje.cual === k), onclick: () => { viaje.cual = k; pintar(); } },
      el('b', {}, nombre), el('strong', {}, tiempo(viaje[k].metros)), el('span', { class: 'menor' }, cruza(viaje[k])), el('span', { class: 'menor' }, metros(viaje[k].metros)));
    const peorNoche = momento === 'dia' && c.malasNoche.filter((x) => nivel(x.z, 'noche') > nivel(x.z, 'dia')).map((x) => x.z.properties.nombre);
    return [
      el('div', { class: 'bloque' }, el('h3', {}, titulo), texto && el('p', { style: 'margin:-4px 0 10px' }, texto),
        el('div', { class: 'caminos', role: 'radiogroup', 'aria-label': 'Caminos' }, distintos ? [op('libre', 'Evita zonas'), op('corto', 'Más corto')] : op('corto', 'Camino más corto'))),
      sinDatos(c) > 0.5 && el('p', { class: 'menor bloque' }, 'Más de la mitad del camino pasa por zonas de las que no tengo datos.'),
      c.metros > 5000 && el('p', { class: 'menor bloque' }, 'Es una caminata larga. Mira también el bus.'),
      momento === 'dia' && el('p', { class: 'bloque solo-abierta' }, el('b', {}, 'Si vuelves de noche: '), peorNoche.length ? `${lista(peorNoche)} ${peorNoche.length > 1 ? 'suben' : 'sube'} de nivel. Mejor taxi.` : c.malas.length ? 'por este camino, mejor taxi.' : 'hay menos gente. Mejor taxi.'),
    ];
  }
  function pasos() {
    if (!viaje || viaje.fallo) return null;
    return el('details', { class: 'solo-abierta' }, el('summary', {}, 'Calles del camino'), el('ol', { class: 'pasos' }, actual().calles.map((s) => el('li', {}, el('span', {}, s.nombre || 'Calle sin nombre'), el('span', { class: 'menor' }, metros(s.metros))))));
  }
  function vistaDestino() {
    const z = zonaEn(destino.lat, destino.lon), c = clase(z);
    const nombreZona = z ? z.properties.nombre : '', esZona = nombreZona === destino.nombre;
    const peor = viaje && !viaje.fallo ? Math.max(nivel(z), ...actual().malas.map((x) => nivel(x.z))) : nivel(z);
    const sitio = sitioDe(destino);
    return [
      el('div', { class: 'cartel', n: c },
        destino.casa && el('p', { class: 'donde' }, momento === 'noche' ? 'Volver a tu estancia, de noche' : 'Volver a tu estancia'),
        el('p', { class: 'donde' }, esZona || !z ? NOMBRE[c] : `${mayus(nombreEn(z, destino.lat, destino.lon))}: ${NOMBRE[c].toLowerCase()}`),
        el('h2', {}, destino.nombre), conHora() && el('p', { class: 'donde', id: 'para-hora' }, `Avisos de ${momento === 'noche' ? 'noche' : 'día'}, saliendo ${textoSalida()}`), el('p', { class: 'que' }, recomienda(z)),
        el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar destino', onclick: () => { const v = destino.deViaje; quitarDestino(); if (v) abrirHacer('viaje'); } }, icono('cerrar'))),
      graves(z),
      isla(destino) && vistaModos(),
      sitio && tiraFotos(sitio, true),
      destino.casa && momento === 'noche' && modo !== 'coche' && !isla(destino) && volverEnCoche(),
      ...(isla(destino) ? [] : vistaModos()),
      destino.casa && nota('Si tocas Uber o Google Maps, reciben la dirección de tu estancia.'),
      sitio && entradas(sitio),
      bloque('Precauciones', precauciones(z, peor)),
      sitio?.d && bloque('Qué es', [el('p', {}, sitio.d + ' ', enlace(sitio.u, sitio.f))]),
      pasos(), z && noticiasDe(z), z && porque(z),
      modo === 'pie' && viaje && !viaje.fallo && (destino.casa && momento === 'noche' ? el('div', { class: 'par' }, boton('Empezar a caminar', empezar, 'gordo claro', 'aqui')) : el('div', { class: 'par fija' }, boton('Empezar a caminar', empezar, 'gordo', 'aqui'))),
    ];
  }
  function irA(l) {
    modo = quiere || 'pie'; elegidoModo = !!quiere; porLargo = false; porNoche = null; quiere = null; panel = null; cual = 0; verTodos = false;
    destino = { nombre: l.nombre, lat: l.lat, lon: l.lon, casa: !!l.casa };
    ponerTierra(tierraDe(l.lat, l.lon));
    elegido = null; mensaje = ''; guia = null; siguiendo = false;
    if (!l.parada) recordar(l);
    abrirHoja();
    calcular(); pintar(); verCamino();
  }
  function salirDe(l) {
    origen = l && { nombre: l.nombre, lat: l.lat, lon: l.lon };
    if (l) recordar(l);
    calcular(); pintar(); verCamino();
  }
  const verCamino = () => modo === 'bus' && buses?.tipo === 'viajes' && buses.lista.length ? encuadrar([[viaje.de.lat, viaje.de.lon], [destino.lat, destino.lon], ...buses.lista[cual].tramos.flatMap((t) => t.paradas.map((p) => [p.lat, p.lon]))]) : modo === 'bus' && buses?.tipo === 'urbano' && buses.lista.length ? encuadrar([[viaje.de.lat, viaje.de.lon], [destino.lat, destino.lon], ...buses.lista[cual].paradas.map((p) => [p.lat, p.lon])]) : encuadrar(viaje && !viaje.fallo ? [...actual().linea, ...(viaje.distintos ? viaje.corto.linea : [])] : [[destino.lat, destino.lon]], viaje && !viaje.fallo ? 17 : 15);
  function quitarDestino() { destino = origen = viaje = guia = buses = cuando = null; modo = 'pie'; soltarPantalla(); pintar(); }
  const recordar = (l) => { if (l.nombre !== 'Punto en el mapa') guardado.poner([{ tipo: l.tipo || 'lugar', nombre: l.nombre, lat: l.lat, lon: l.lon }, ...guardado.leer().filter((x) => x.nombre !== l.nombre)].slice(0, 6)); };

  // ---------- otras formas de ir ----------
  const TAXIS = { url: 'https://www.elobservador.com.uy/nacional/junta-departamental-prohibio-que-los-taxis-continuen-trabajando-las-aplicaciones-uber-y-cabify-n6065295', fecha: '2026-11-26' };
  const regionDe = (p) => Rutas.redDe(p.lat, p.lon)?.region;
  const salidaBus = () => cuando || (enMallorca() ? Viajes : Transporte).ahora();
  // Carga los horarios la primera vez que hacen falta.
  function pedirBuses(n) {
    if (Transporte.datos[n]) return true;
    Transporte.cargar(n).then(() => { calcularBuses(); pintar(); if (modo === 'bus' && destino && viaje && !panel) verCamino(); })
      .catch((e) => { console.error(e); cae('horarios', 'No se han podido cargar los horarios.', () => (destino ? calcularBuses() : pedirBuses(n))); if (panel === 'largos' || destino) pintar(); });
    return false;
  }
  // Una parada en zona con aviso solo gana si ahorra bastante tiempo.
  const castigo = (m) => (la, lo) => ({ 3: 8, 2: m === 'noche' ? 6 : 2 }[nivel(zonaEn(la, lo), m)] || 0);
  function calcularBuses() {
    buscarBuses();
    // Si no hay ningún bus que sirva, se queda en el camino a pie.
    if (porLargo && buses && (buses.tipo === 'local' || (buses.lista && !buses.lista.length))) { modo = 'pie'; porLargo = false; }
    nocheEnCoche();
  }
  // Si es de noche a esa hora. Lo que se ha puesto a mano como noche, también cuenta.
  const momentoEn = (f, min) => (!cuando && aMano && base === 'noche' ? 'noche' : aEsaHora(instante(f, '00:00', tierra) + min * 6e4, ...alSol()));
  // De noche, si el destino o el último tramo a pie está en zona naranja o roja, se abre en coche, salvo que se haya elegido otra cosa.
  function nocheEnCoche() {
    if (elegidoModo || guia || porNoche || !destino || !viaje || ['fuera', 'cargando', 'isla'].includes(viaje.fallo)) return;
    const { fecha: f, min } = salidaBus(), z = zonaEn(destino.lat, destino.lon), malo = (y) => nivel(y, 'noche') >= 2;
    const o = modo === 'bus' && buses?.lista?.[0], llega = o ? o.llega : min + (viaje.fallo ? 0 : minutos(actual().metros));
    if (momentoEn(f, llega) !== 'noche') return;
    if (malo(z)) porNoche = { z, final: false };
    else if (o) {
      const baja = o.tramos ? o.tramos[o.tramos.length - 1].baja : o.baja, pie = (o.tramos ? piesDe(o) : piernas(o)).slice(-1)[0];
      const y = [zonaEn(baja.lat, baja.lon), ...(pie ? [...pie.zonas] : []).filter(([, d]) => d > 40).map(([n]) => zonas.find((x) => x.properties.nombre === n))].filter(malo).sort((p, q) => nivel(q, 'noche') - nivel(p, 'noche'))[0];
      if (y) porNoche = { z: y, final: true };
    } else if (modo === 'pie' && !viaje.fallo && actual().malasNoche.length) porNoche = { z: actual().malasNoche[0].z, final: true };
    if (porNoche) { modo = 'coche'; porLargo = false; }
  }
  const avisoNoche = () => porNoche && `De noche, ${porNoche.final ? `el tramo final a pie pasa por ${porNoche.z.properties.nombre}` : `${porNoche.z.properties.nombre}`}: ${NOMBRE[nivel(porNoche.z, 'noche')].toLowerCase()}. Mejor en taxi o coche hasta la puerta.`;
  // De noche no va primero un bus que te deja en zona roja o a más de 10 minutos a pie, si otro llega casi a la vez.
  const ordenNoche = (f) => (l, clave) => {
    const y = l.map((x) => {
      const p = x.tramos ? x.tramos[x.tramos.length - 1].baja : x.baja, noche = momentoEn(f, x.llega) === 'noche', roja = noche && nivel(zonaEn(p.lat, p.lon), 'noche') === 3, lejos = noche && x.wb > 10;
      return { x, malo: roja || lejos, k: clave(x) + (roja || lejos ? 15 : 0) + (roja ? 10 : 0) + (lejos ? x.wb - 10 : 0) };
    }).sort((p, q) => p.k - q.k);
    const i = y.length && y[0].malo ? y.findIndex((p) => !p.malo && p.x.llega <= y[0].x.llega + 15) : -1;
    if (i > 0) y.unshift(...y.splice(i, 1));
    return y.map((p) => p.x);
  };
  function buscarBuses() {
    buses = null; cual = 0;
    if (!destino || !viaje || ['fuera', 'cargando', 'isla'].includes(viaje.fallo)) return;
    if (enMallorca()) {
      if (!pedirViajes()) return;
      const { fecha: f, min: m } = salidaBus();
      buses = { tipo: 'viajes', min: m, fecha: f, lista: Viajes.buscar({ de: [viaje.de.lat, viaje.de.lon], a: [destino.lat, destino.lon], fecha: f, min: m, castigo: castigo(momentoEn(f, m)), orden: ordenNoche(f) }) };
      verVivo();
      return;
    }
    const { de } = viaje, ra = regionDe(de), rb = regionDe(destino), { fecha, min } = salidaBus();
    if (ra === 'montevideo' && rb === 'montevideo') {
      if (!pedirBuses('montevideo')) return;
      buses = { tipo: 'urbano', min, fecha, lista: Transporte.directos({ de: [de.lat, de.lon], a: [destino.lat, destino.lon], fecha, min, castigo: castigo(momentoEn(fecha, min)), orden: ordenNoche(fecha) }) };
      return;
    }
    if (!pedirBuses('largos')) return;
    const mvd = { i: Transporte.lugar('Montevideo'), d: 0, nombre: 'Montevideo' };
    const o = ra === 'montevideo' ? mvd : Transporte.lugarCerca(de.lat, de.lon), d = rb === 'montevideo' ? mvd : Transporte.paradaPara(destino.lat, destino.lon, o.i, false) || Transporte.lugarCerca(destino.lat, destino.lon);
    buses = o.i === d.i ? { tipo: 'local' } : { tipo: 'largo', o, d };
  }
  const tramoPie = (a, b) => { const c = viaje.red && Rutas.camino(viaje.red, [a.lat, a.lon], [b.lat, b.lon], viaje.pesoEvita); return c || { linea: [[a.lat, a.lon], [b.lat, b.lon]], zonas: new Map(), metros: 0 }; };
  function piernas(x) {
    return (x.pies ||= [tramoPie(viaje.de, x.sube), tramoPie(x.baja, destino)]);
  }
  function dibujarBus() {
    if (buses?.tipo === 'viajes') return dibujarViaje();
    if (buses?.tipo !== 'urbano' || !buses.lista.length || !viaje) return;
    const x = buses.lista[cual], l = x.paradas.map((p) => [p.lat, p.lon]);
    for (const p of piernas(x)) { L.polyline(p.linea, { color: '#fff', weight: 9, interactive: false }).addTo(dibujo); L.polyline(p.linea, { color: '#1f6fd6', weight: 5, dashArray: '1 9', interactive: false }).addTo(dibujo); }
    L.polyline(l, { color: '#fff', weight: 11, interactive: false }).addTo(dibujo);
    L.polyline(l, { color: '#0a8f7f', weight: 6.5, interactive: false }).addTo(dibujo);
    l.forEach((p, i) => L.circleMarker(p, { radius: i && i < l.length - 1 ? 2.5 : 7, color: '#0a8f7f', weight: i && i < l.length - 1 ? 0 : 4, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(dibujo));
  }
  function maps(como) {
    const p = new URLSearchParams({ api: '1', destination: `${destino.lat},${destino.lon}`, travelmode: como });
    if (viaje) p.set('origin', `${viaje.de.lat},${viaje.de.lon}`);
    return el('a', { class: 'gordo claro', href: 'https://www.google.com/maps/dir/?' + p, target: '_blank', rel: 'noopener' }, 'Comparar en Google Maps');
  }
  const duracion = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`);
  const nota = (...t) => el('p', { class: 'menor bloque' }, ...t);

  function elegirHora() {
    const { fecha, min } = salidaBus();
    return el('div', { class: 'cuando' }, el('label', { htmlFor: 'cuando' }, 'Salir'),
      el('input', { id: 'cuando', type: 'datetime-local', value: `${fecha}T${Transporte.hora(min)}`, onchange: (e) => {
        const [f, h] = e.target.value.split('T');
        cambiarHora(h ? { fecha: f, min: Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) } : null);
      } }),
      cuando && boton('Ahora', () => cambiarHora(null), 'enlace'));
  }
  function filaBus(x, i) {
    const si = i === cual, zs = zonaEn(x.sube.lat, x.sube.lon), zb = zonaEn(x.baja.lat, x.baja.lon), ms = momentoEn(buses.fecha, x.sale), mb = momentoEn(buses.fecha, x.llega);
    const cruzas = si ? piernas(x).map((p, k) => [...p.zonas].filter(([n, d]) => d > 40 && nivel(zonas.find((z) => z.properties.nombre === n), k ? mb : ms) >= 2).map(([n]) => n)) : [[], []];
    const ojo = [];
    if (nivel(zs, ms) >= 2) ojo.push([nivel(zs, ms), `Esperas en ${zs.properties.nombre}: ${NOMBRE[nivel(zs, ms)].toLowerCase()}.`]);
    else if (cruzas[0].length) ojo.push([2, `Hasta la parada cruzas ${lista(cruzas[0])}.`]);
    if (nivel(zb, mb) >= 2) ojo.push([nivel(zb, mb), `Te deja en ${zb.properties.nombre}: ${NOMBRE[nivel(zb, mb)].toLowerCase()}.`]);
    else if (cruzas[1].length) ojo.push([2, `Al bajar cruzas ${lista(cruzas[1])}.`]);
    return el('button', { type: 'button', class: 'bus', role: 'radio', 'aria-checked': String(si), onclick: () => { cual = i; pintar(); verCamino(); } },
      el('span', { class: 'linea' }, x.linea),
      el('span', {}, el('b', {}, `${Transporte.hora(x.sale)} → ${Transporte.hora(x.llega)}`), el('span', { class: 'menor' }, `Dirección ${x.destino}`)),
      el('strong', {}, duracion(x.llega - buses.min)),
      el('span', { class: 'detalle' },
        si ? el('span', {}, `Sube en ${x.sube.nombre}, a ${Math.max(1, Math.round(x.wa))} min andando.`) : null,
        si ? el('span', {}, `Baja en ${x.baja.nombre}, a ${Math.max(1, Math.round(x.wb))} min. ${x.paradas.length - 1} paradas.`) : null,
        si && x.luego.length ? el('span', { class: 'menor' }, `Después: ${x.luego.join(', ')}`) : null,
        ojo.map(([n, t]) => el('span', { class: 'ojo' }, el('i', { n }), t))));
  }
  function filasLargas(o, d, fecha) {
    const hoy = Transporte.ahora(), todos = Transporte.largos(o, d, fecha), desde = fecha === salidaBus().fecha ? salidaBus().min : fecha === hoy.fecha ? hoy.min : 0;
    const l = todos.filter((x) => x.sale >= desde), v = verTodos ? l : l.slice(0, 6);
    if (!Transporte.cubre(fecha)) return [nota('Los horarios que tengo no cubren ese día.')];
    if (!todos.length) return [nota('No hay ningún bus directo ese día entre estos dos sitios. Puede haberlo con transbordo.')];
    if (!l.length) return [nota('Ese día ya no queda ninguno a partir de esa hora.')];
    return [el('ul', { class: 'largos' }, v.map((x) => el('li', {}, el('b', {}, `${Transporte.hora(x.sale)} → ${Transporte.hora(x.llega)}`), el('strong', {}, duracion(x.dura)), el('span', { class: 'menor' }, x.empresa), billete(x.empresa)))),
      l.length > v.length && boton(`Ver los ${l.length}`, () => { verTodos = true; pintar(); }, 'enlace'),
      Transporte.feriado(fecha) && nota('Es feriado: confirma con la empresa.')];
  }
  const notaLargos = () => nota(`Horario oficial descargado el ${fecha(Transporte.datos.largos.fecha)}. Puede haber cambios: confirma con la empresa. «Comprar» abre su web; «Boletería», su ventanilla en la terminal Tres Cruces.`);
  function vistaBus() {
    if (viaje.fallo === 'fuera') return vistaCamino();
    if (viaje.fallo === 'cargando') return vistaCamino();
    if (!buses) return [reintento('horarios') || el('p', { class: 'bloque' }, 'Cargando los horarios…')];
    if (buses.tipo === 'viajes') return vistaViajes();
    if (buses.tipo === 'local') return [el('p', { class: 'bloque' }, 'No tengo horarios de los buses locales de aquí.'), el('div', { class: 'par' }, maps('transit'))];
    if (buses.tipo === 'largo') {
      const { o, d } = buses, lejos = (x) => x.d > 3000 && nota(`Este sitio no tiene horario propio. La parada con horario más cercana es ${x.nombre}, a ${metros(x.d)}. Pregunta a la empresa si para más cerca.`);
      return [el('div', { class: 'bloque' }, el('h3', {}, `De ${o.nombre} a ${d.nombre}`), elegirHora(), filasLargas(o.i, d.i, salidaBus().fecha)),
        lejos(o), lejos(d), o.nombre === 'Montevideo' && nota('Suelen salir de la Terminal Tres Cruces.'), notaLargos(),
        el('div', { class: 'par' }, maps('transit'))];
    }
    const l = buses.lista;
    return [el('div', { class: 'bloque' }, el('h3', {}, l.length ? 'Buses directos' : 'No encuentro un bus directo'), elegirHora(),
      l.length ? el('div', { class: 'buses', role: 'radiogroup', 'aria-label': 'Buses' }, l.map(filaBus)) : el('p', {}, 'Con transbordo puede haberlo: míralo en Google Maps.')),
      el('div', { class: 'par' }, l.length > 0 && boton('Llévame a la parada', () => { const p = l[cual].sube; irA({ nombre: 'Parada ' + p.nombre, lat: p.lat, lon: p.lon, parada: true }); }, 'gordo', 'pie'), maps('transit')),
      nota(`Horario oficial previsto, descargado el ${fecha(Transporte.datos.montevideo.fecha)}. No es en tiempo real: ve unos minutos antes.`)];
  }
  function vistaBici() {
    if (viaje.fallo) return vistaCamino();
    return [el('div', { class: 'bloque' }, el('h3', {}, `Unos ${duracion(Math.max(1, actual().metros / 233))}, ${metros(actual().metros)}`), el('p', {}, 'Es el mismo camino que a pie, a 14 km/h. No sé si las calles tienen carril bici ni en qué sentido van.')),
      el('div', { class: 'par' }, maps('bicycling')), notaBici()];
  }
  const notaBici = () => enMallorca() ? nota('En Palma hay bicis públicas, BiciPalma, con su propia app. Desde 2025 también las pueden usar turistas. ', enlace(app('biciPalma'), 'Ver la app'), ' · ', enlace('https://www.mallorcamagazin.com/nachrichten/lokales/2025/01/16/132149/verwaltungsrat-von-bicipalma-gibt-fahrradverleihsystem-fur-touristen-auf-mallorca-frei.html', 'Mallorca Magazin, 16 ene 2025')) : nota('Montevideo retiró sus bicis públicas y no me consta que haya otras. Tendrías que alquilar una. ', enlace('https://www.elobservador.com.uy/nacional/que-paso-los-monopatines-y-bicicletas-publicas-montevideo-el-problema-la-ultima-milla-y-que-fracasaron-n5954103', 'El Observador, 2 ago 2024'));

  // Apps oficiales, cada una en la tienda del móvil que se usa. Sin app oficial encontrada en Google Play, en Android no sale el enlace.
  const APPS = {
    taxisPalma: ['https://apps.apple.com/es/app/taxis-palma/id1225613772', 'com.autocab.taxibooker.taxislaspalmas.laspalmas'],
    cabify: ['https://apps.apple.com/app/id476087442', 'com.cabify.rider'],
    taxi141: ['https://apps.apple.com/uy/app/id1524856142', null],
    voyEnTaxi: ['https://apps.apple.com/uy/app/id939470696', 'info.voyentaxi'],
    biciPalma: ['https://apps.apple.com/es/app/bicipalma/id1627728861', 'net.nextbike.bicipalma'],
  };
  const app = (k) => (!ANDROID ? APPS[k][0] : APPS[k][1] && 'https://play.google.com/store/apps/details?id=' + APPS[k][1]);
  function filaServicio(ic, titulo, sub, href, onclick) {
    const h = [el('span', { class: 'ficho', n: 'yo' }, icono(ic)), el('span', {}, el('b', {}, titulo), el('span', { class: 'menor' }, sub))];
    if (href) return el('a', { class: 'fila', href, ...(href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener' }) }, h);
    return onclick ? el('button', { type: 'button', class: 'fila', onclick }, h) : el('div', { class: 'fila apagada' }, h);
  }
  function uberA() {
    const p = new URLSearchParams({ action: 'setPickup' }), de = origen || posicion;
    if (de && regionDe(de)) { p.set('pickup[latitude]', de.lat); p.set('pickup[longitude]', de.lon); if (origen) p.set('pickup[nickname]', origen.real || origen.nombre); } else p.set('pickup', 'my_location');
    if (destino && !isla(destino)) { p.set('dropoff[latitude]', destino.lat); p.set('dropoff[longitude]', destino.lon); p.set('dropoff[nickname]', destino.real || destino.nombre); }
    return 'https://m.uber.com/ul/?' + p;
  }
  function servicios() {
    const uber = uberA(), conDestino = destino && !isla(destino) ? `Se abre con el destino puesto: ${destino.nombre}` : 'Abre la app';
    if (enMallorca()) return [
      filaServicio('coche', 'Taxi en Palma: 971 401 414', 'Taxis Palma Radio, por teléfono', 'tel:+34971401414'),
      filaServicio('coche', 'Taxis Palma', 'Su app, para pedirlo sin llamar', app('taxisPalma')),
      filaServicio('coche', 'Taxi en otros pueblos', 'Teléfonos de cada municipio, en la web del TIB', 'https://www.tib.org/es/web/ctm/taxi'),
      filaServicio('coche', 'Uber', conDestino, uber),
      el('p', { class: 'menor servicio-nota' }, 'Uber lleva desde 2023 en Mallorca, pero no sé si hay coches en toda la isla: míralo en la app. ', enlace('https://www.mallorcamagazin.com/service/urlaub-und-freizeit-auf-mallorca/taxi-und-fahrdienste/2025/08/06/140557/taxifahren-palma-mallorca-rufen-sie-schnell-und-einfach-ein-taxi.html', 'Mallorca Magazin, 6 ago 2025')),
    ];
    return [
      filaServicio('coche', 'Uber', conDestino, uber),
      filaServicio('coche', 'Cabify', `Se abre en ${ANDROID ? 'Google Play' : 'el App Store'}. El destino lo pones tú`, app('cabify')),
      app('taxi141') && filaServicio('coche', 'Taxi 141', 'App de la Radio Taxi 141, de Montevideo', app('taxi141')),
      filaServicio('coche', 'Voy en Taxi', 'Otra app de taxis de Uruguay', app('voyEnTaxi')),
      el('p', { class: 'menor servicio-nota' }, 'Antes de subir, comprueba la matrícula y el nombre. Montevideo aprobó que, desde el 1 de enero de 2027, los taxis no trabajen dentro de Uber ni Cabify; los coches particulares siguen. ', enlace(TAXIS.url, `El Observador, ${fecha(TAXIS.fecha)}`)),
    ];
  }
  function vistaIsla() {
    const a = isla(viaje?.de), b = isla(destino), x = b || a;
    if (a && a === b) return [el('div', { class: 'bloque' }, el('h3', {}, 'Estás en la isla'), el('p', {}, 'De los caminos de dentro: sin datos.'))];
    return [el('div', { class: 'bloque' }, el('h3', {}, b ? 'Hay que ir en barco' : `Estás en ${x.n}: se sale en barco`), el('p', {}, x.t, x.u && [' ', enlace(x.u, x.f)]))];
  }
  function vistaModos() {
    if (isla(destino) || isla(viaje?.de)) return vistaIsla();
    if (!viaje) return vistaCamino();
    const ok = !viaje.fallo, b = (buses?.tipo === 'urbano' || buses?.tipo === 'viajes') && buses.lista[0];
    const op = [['pie', 'A pie', ok ? tiempo(actual().metros) : ''], ['bus', pais().bus, b ? duracion(b.dura ?? b.llega - buses.min) : ''], ['bici', 'Bici', ok ? duracion(Math.max(1, actual().metros / 233)) : ''], ['coche', 'Coche', ((c) => (c ? aojo(c.min) : ''))(cocheAlDestino())]];
    return [
      el('div', { class: 'modos', role: 'group', 'aria-label': 'Cómo ir' }, op.map(([k, n, t]) => el('button', { type: 'button', 'aria-pressed': String(modo === k), 'aria-label': `${n} ${t}`, onclick: () => { modo = k; elegidoModo = true; porLargo = false; porNoche = null; if (k === 'bus') buses ? verVivo() : calcularBuses(); pintar(); verCamino(); } }, icono(k), el('span', {}, t || n)))),
      el('p', { class: 'salida' }, el('span', {}, 'Desde: ', el('b', {}, viaje.de.nombre)), boton('Cambiar', () => abrirBusca('origen'), '')),
      cuando && modo !== 'bus' && el('div', { class: 'bloque' }, elegirHora()),
      ...(modo === 'pie' ? vistaCamino() : modo === 'bus' ? vistaBus() : modo === 'bici' ? vistaBici() : [porNoche && el('p', { class: 'cerca bloque' }, el('i', { n: nivel(porNoche.z, 'noche') }), el('span', {}, avisoNoche())), vistaCoche() || reintento('coche'), el('div', { class: 'bloque' }, el('h3', {}, 'Pide tu servicio fiable'), servicios()), el('div', { class: 'par' }, maps('driving'))]),
    ];
  }

  // Al volver a la app con la hora en «ahora», los buses se recalculan.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && buses && !cuando && !guia) { const era = cual; calcularBuses(); if (buses?.lista?.length > era) cual = era; pintar(); } });

  // ---------- Mallorca: bus, tren y metro con transbordos y tiempo real ----------
  const TIPO_VIAJE = ['Bus', 'Tren', 'Metro', 'A demanda'], ICONO_VIAJE = ['bus', 'tren', 'metro', 'bus'];
  function pedirViajes() {
    if (Viajes.datos) return true;
    Viajes.cargar().then(() => { acomodar(); if (destino) calcularBuses(); if (panel || destino || elegido?.parada) pintar(); if (modo === 'bus' && destino && viaje && !panel) verCamino(); })
      .catch((e) => { console.error(e); cae('horarios', 'No se han podido cargar los horarios.', pedirViajes); if (destino || panel === 'paradas') pintar(); });
    return false;
  }
  const horaDe = (m, f) => Transporte.hora(m) + (f && m >= 1440 ? ' (mañana)' : '');
  const placa = (l) => el('span', { class: 'placa', style: `background:${l.color};color:${l.letra}` }, l.tipo > 0 && icono(ICONO_VIAJE[l.tipo]), l.n);
  const paradaDe = (n) => n.replace(/ \((bus|tren i metro)\)$/, '').replace(/ Estació$/, '');
  const paraIr = (p) => ({ nombre: paradaDe(p.nombre), lat: p.lat, lon: p.lon, parada: true });

  // Tiempo real: se pide solo la parada donde empiezas (y los transbordos de la opción elegida), cada 25 segundos y con la app a la vista.
  let relojVivo = null;
  function verVivo() {
    clearTimeout(relojVivo);
    const b = buses;
    if (b?.tipo !== 'viajes' || cuando || !navigator.onLine) return;
    const hoy = Viajes.ahora(), pide = new Map();
    b.lista.forEach((o, i) => o.tramos.forEach((t, k) => { if ((!k || i === cual) && t.linea.tipo !== 1 && t.linea.tipo !== 2 && t.sale < hoy.min + 75) pide.set(t.sube.i, t.sube); }));
    if (modo === 'bus' && !document.hidden && !guia && !panel) Promise.allSettled([...pide.values()].slice(0, 6).map((p) => Viajes.vivo(p).then((l) => {
      for (const o of b.lista) for (const t of o.tramos) if (t.sube.i === p.i) t.vivo = Viajes.casar(l, t);
    }))).then((r) => {
      if (b !== buses || modo !== 'bus' || panel || guia || !destino) return;
      b.sinVivo = r.length > 0 && r.every((x) => x.status === 'rejected');
      if (r.length) pintar();
    });
    relojVivo = setTimeout(() => {
      // Si ya se ha pasado la hora de salir, se calcula otra vez.
      if (!cuando && destino && modo === 'bus' && !guia && !document.hidden && Viajes.ahora().min - b.min >= 3 && b === buses) { const era = b.lista[cual]?.tramos.map((t) => t.linea.n).join(); calcularBuses(); const i = buses?.lista?.findIndex((o) => o.tramos.map((t) => t.linea.n).join() === era); cual = i > 0 ? i : 0; pintar(); } else verVivo();
    }, 25000);
  }
  // «en directo» solo si la empresa localiza el vehículo; si no, es el horario.
  function estadoVivo(t) {
    const v = t.vivo;
    if (!v?.real) return null;
    const faltan = Math.round(v.h - Viajes.ahora().min), dif = Math.round(v.h - t.sale);
    return el('span', { class: 'directo' }, el('i'), faltan <= 0 ? 'Llegando' : faltan < 60 ? `En ${faltan} min` : `A las ${horaDe(v.h)}`, ' · en directo', dif >= 2 ? ` · ${dif} min tarde` : dif <= -2 ? ` · ${-dif} min antes` : '');
  }
  const puntoVehiculo = (t) => t.vivo?.gps ? { p: t.vivo.gps } : t.vivo?.metros ? { p: Viajes.atras(t.ruta, t.i, t.vivo.metros), aprox: true } : null;

  function dibujarViaje() {
    if (!buses.lista.length || !viaje) return;
    const o = buses.lista[cual], pies = piesDe(o);
    for (const p of pies) if (p) { L.polyline(p.linea, { color: '#fff', weight: 9, interactive: false }).addTo(dibujo); L.polyline(p.linea, { color: '#1f6fd6', weight: 5, dashArray: '1 9', interactive: false }).addTo(dibujo); }
    for (const t of o.tramos) {
      const l = Viajes.trazo(t.ruta, t.i, t.j);
      L.polyline(l, { color: '#fff', weight: 11, interactive: false }).addTo(dibujo);
      L.polyline(l, { color: t.linea.color, weight: 6.5, interactive: false }).addTo(dibujo);
      t.paradas.forEach((p, i, a) => { const punta = !i || i === a.length - 1; L.circleMarker([p.lat, p.lon], { radius: punta ? 7 : 2.5, color: t.linea.color, weight: punta ? 4 : 0, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(dibujo); });
      const v = puntoVehiculo(t);
      if (v?.p) marcaVehiculo(v.p, t.linea, v.aprox).addTo(dibujo);
    }
  }
  function marcaVehiculo(p, l, aprox) {
    const m = L.marker(p, { zIndexOffset: 400, title: `${TIPO_VIAJE[l.tipo]} ${l.n}${aprox ? ', posición aproximada' : ''}`, icon: L.divIcon({ className: 'vehiculo' + (aprox ? ' aprox' : ''), iconSize: [58, 30], html: '<svg class="i" aria-hidden="true"><use href="#i-bus"/></svg><b></b>' }), interactive: false, keyboard: false });
    m.on('add', () => { const e = m.getElement(); e.style.setProperty('--c', l.color); e.style.setProperty('--t', l.letra); e.querySelector('b').textContent = l.n; });
    return m;
  }
  // Tramos a pie: hasta la primera parada, entre paradas y desde la última.
  function piesDe(o) {
    if (o.pies) return o.pies;
    const pts = [viaje.de, ...o.tramos.flatMap((t) => [t.sube, t.baja]), destino], l = [];
    for (let i = 0; i < pts.length; i += 2) l.push(Rutas.metrosEntre([pts[i].lat, pts[i].lon], [pts[i + 1].lat, pts[i + 1].lon]) < 15 ? null : viaje.red ? tramoPie(pts[i], pts[i + 1]) : tramoPieLejos(pts[i], pts[i + 1]));
    return (o.pies = l);
  }
  function tramoPieLejos(a, b) { // el destino está lejos y no se ha calculado el camino a pie, pero el callejero sí sirve
    const red = Rutas.redDe(a.lat, a.lon);
    if (!red) return { linea: [[a.lat, a.lon], [b.lat, b.lon]], zonas: new Map(), metros: 0 };
    const zs = nivelDe(red);
    return Rutas.camino(red, [a.lat, a.lon], [b.lat, b.lon], (i) => { const z = red.t[red.off[i] + 3]; return z < 0 ? 1 : PESO[nivel(zs[z])]; }) || { linea: [[a.lat, a.lon], [b.lat, b.lon]], zonas: new Map(), metros: 0 };
  }

  function filaViaje(o, i) {
    const si = i === cual, seq = [], pie = (m) => Math.round(m) > 0 && el('span', { class: 'anda' }, icono('pie'), String(Math.round(m)));
    seq.push(pie(o.wa)); o.tramos.forEach((t, k) => { seq.push(placa(t.linea)); if (k < o.tramos.length - 1) seq.push(pie(t.despues)); }); seq.push(pie(o.wb));
    const p = o.tramos[0], n = Viajes.cada(p), ojo = [];
    for (const [k, q, h] of [['Esperas', p.sube, o.sale], ...o.tramos.slice(1).map((t) => ['Cambias', t.sube, t.sale]), ['Te deja', o.tramos[o.tramos.length - 1].baja, o.llega]]) { const z = zonaEn(q.lat, q.lon), v = nivel(z, momentoEn(buses.fecha, h)); if (v >= 2) ojo.push([v, `${k} en ${z.properties.nombre}: ${NOMBRE[v].toLowerCase()}.`]); }
    // Con el retraso de ahora, ¿da tiempo al transbordo?
    o.tramos.forEach((t, k) => { const s = o.tramos[k + 1]; if (s && t.vivo?.real && t.llega + Math.max(0, t.vivo.h - t.sale) + t.despues > (s.vivo?.real ? s.vivo.h : s.sale)) ojo.push([1, `Con el retraso de ahora puedes perder el ${s.linea.n}.`]); });
    return el('div', { class: 'viaje', 'aria-current': String(si) },
      el('button', { type: 'button', class: 'viaje-techo', 'aria-expanded': String(si), onclick: () => { cual = i; verVivo(); pintar(); verCamino(); } },
        el('span', { class: 'viaje-hora' }, el('b', {}, `${horaDe(o.sale, true)} – ${horaDe(o.llega)}`), el('strong', {}, duracion(o.dura))),
        el('span', { class: 'viaje-lineas' }, seq.filter(Boolean).flatMap((x, k) => (k ? [el('span', { class: 'flecha', 'aria-hidden': 'true' }, '›'), x] : [x]))),
        el('span', { class: 'menor' }, `${n ? `Cada ${n} min` : `Sale a las ${horaDe(p.sale, true)}`} desde ${paradaDe(p.sube.nombre)}`),
        estadoVivo(p), !si && ojo.map(([v, t]) => el('span', { class: 'ojo' }, el('i', { n: v }), t))),
      si && el('ol', { class: 'viaje-pasos' }, pasosViaje(o)),
      si && ojo.map(([v, t]) => el('p', { class: 'ojo' }, el('i', { n: v }), t)));
  }
  function pasosViaje(o) {
    const l = [], pies = piesDe(o), anda = (m, k, hasta) => { if (Math.round(m) > 0) l.push(el('li', { class: 'paso-pie' }, icono('pie'), el('span', {}, `Andas ${Math.round(m)} min${hasta ? ` hasta ${hasta}` : ''}.`, cruce(pies[k])))); };
    const m = momentoEn(buses.fecha, o.llega), cruce = (p) => { const x = p ? [...p.zonas].filter(([n, d]) => d > 40 && nivel(zonas.find((z) => z.properties.nombre === n), m) >= 2).map(([n]) => n) : []; return x.length ? el('span', { class: 'ojo' }, el('i', { n: 2 }), `Cruzas ${lista(x)}.`) : null; };
    anda(o.wa, 0, 'la parada');
    o.tramos.forEach((t, k) => {
      const v = puntoVehiculo(t), n = t.paradas.length - 1;
      l.push(el('li', {}, placa(t.linea), el('span', {},
        el('b', {}, `${horaDe(t.sale, true)} ${paradaDe(t.sube.nombre)}`),
        el('span', { class: 'menor' }, `${TIPO_VIAJE[t.linea.tipo]} dirección ${t.destino} · ${n} ${n === 1 ? 'parada' : 'paradas'}, ${duracion(t.llega - t.sale)}`),
        t.linea.tipo === 3 && el('span', { class: 'ojo' }, el('i', { n: 1 }), 'A demanda: hay que reservarlo antes en el TIB.'),
        estadoVivo(t) || (!cuando && el('span', { class: 'menor' }, t.linea.tipo === 1 || t.linea.tipo === 2 ? 'Según el horario: tren y metro no dan tiempo real.' : 'Según el horario.')),
        v?.p && boton(v.aprox ? 'Ver por dónde va (aproximado)' : 'Ver el bus en el mapa', () => { ponerHoja(false); encuadrar([v.p, [t.sube.lat, t.sube.lon]], 16); }, 'enlace'),
        el('b', {}, `${horaDe(t.llega, true)} ${paradaDe(t.baja.nombre)}`),
        t.luego.length > 0 && el('span', { class: 'menor' }, `Siguientes: ${t.luego.map((h) => horaDe(h)).join(', ')}`))));
      if (k < o.tramos.length - 1) anda(t.despues, k + 1, paradaDe(o.tramos[k + 1].sube.nombre));
    });
    anda(o.wb, o.tramos.length, 'tu destino');
    return l;
  }
  const notaHorario = (ops) => {
    const D = Viajes.datos, f = salidaBus().fecha, copia = ops.filter((op) => Viajes.copiado(f, op)).map((op) => ['TIB', 'EMT de Palma'][op]);
    return nota(`Horarios oficiales de ${lista(ops.map((o) => ['TIB (bus, tren y metro de la isla)', 'EMT (bus de Palma)'][o]))}, descargados el ${fecha(D.revisado)}.`, copia.length > 0 && el('b', {}, ` ${lista(copia)} aún no ha publicado los de ese día: uso los del mismo día de la última semana que tengo.`), Viajes.festivo(f) && ' Es festivo: confírmalo.');
  };
  function vistaViajes() {
    const l = buses.lista, ops = [...new Set(l.flatMap((o) => o.tramos.map((t) => t.linea.op)))].sort();
    return [el('div', { class: 'bloque' }, el('h3', {}, l.length ? 'Bus, tren y metro' : 'No encuentro transporte para ese viaje'), elegirHora(),
      l.length ? el('div', { class: 'viajes', role: 'group', 'aria-label': 'Opciones' }, l.map(filaViaje)) : el('p', {}, 'Puede que esté muy cerca, o que no haya paradas a menos de media hora andando. Prueba a pie, en taxi o a otra hora.')),
      buses.sinVivo && nota('Ahora no me llega el tiempo real. Las horas son las del horario.'),
      el('div', { class: 'par' }, l.length > 0 && boton('Llévame a la parada', () => irA(paraIr(l[cual].tramos[0].sube)), 'gordo', 'pie'), maps('transit')),
      l.length > 0 && notaHorario(ops)];
  }

  // ---------- paradas en el mapa y próximas salidas ----------
  mapa.createPane('paradas').style.zIndex = 580;
  capas.paradas = L.layerGroup().addTo(mapa);
  mapa.on('moveend', () => { if (enMallorca() && mapa.getZoom() >= 15) acomodar(); });
  let enParada = null; // {p, l, t, falla}
  function abrirParada(p) { panel = null; mensaje = ''; elegido = { parada: p, lat: p.lat, lon: p.lon }; siguiendo = false; enParada = null; abrirHoja(); pintar(); pedirParada(); }
  function pedirParada() {
    const p = elegido?.parada;
    if (!p || document.hidden) return;
    const sigue = () => setTimeout(() => { if (elegido?.parada === p) pedirParada(); }, 25000);
    Viajes.vivo(p).then((l) => { enParada = { p, l }; }).catch((e) => { console.warn(e); enParada = { p, l: [], falla: true }; }).finally(() => { if (elegido?.parada === p) { pintar(); sigue(); } });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pedirParada(); verVivo(); } });
  // Junta el horario con lo que llega en directo.
  function salidasDe(p, vivas) {
    const { fecha: f, min } = Viajes.ahora(), l = Viajes.proximas(p, f, min - 25, 40), usado = new Set(), porLinea = new Map();
    for (const v of vivas) {
      const linea = Viajes.datos.lineas.find((x) => x.op === p.op && Viajes.misma(x.n, v.linea)) || { n: v.linea, color: '#625d78', letra: '#fff', tipo: 0 };
      const c = l.map((x, i) => ({ x, i, d: Math.abs(x.h - (v.prevista ?? v.h)) })).filter((y) => !usado.has(y.i) && y.x.linea === linea).sort((a, b) => a.d - b.d)[0];
      if (c && c.d <= (v.prevista !== undefined ? 6 : 25)) { usado.add(c.i); Object.assign(c.x, { vivo: v, h: v.h }); } else l.push({ linea, destino: v.destino, h: v.h, vivo: v });
      porLinea.set(linea, Math.max(porLinea.get(linea) || 0, v.h));
    }
    return l.filter((x) => x.h >= min - 0.5 && (x.vivo || !(x.h < (porLinea.get(x.linea) || 0)))).sort((a, b) => a.h - b.h);
  }
  const filaSalida = (x) => { const m = Math.round(x.h - Viajes.ahora().min); return el('li', {}, placa(x.linea), el('span', {}, el('b', {}, x.destino), el('span', { class: x.vivo?.real ? 'directo' : 'menor' }, x.vivo?.real && el('i'), x.vivo?.real ? 'En directo' : x.linea.tipo === 3 ? 'A demanda: hay que reservar' : 'Según el horario')), el('strong', {}, m <= 0 ? 'Llegando' : m < 60 ? `${m} min` : horaDe(x.h))); };
  function vistaParada() {
    const p = elegido.parada, z = zonaEn(p.lat, p.lon), v = enParada?.p === p ? enParada : null, l = salidasDe(p, v?.l || []).slice(0, verTodos ? 20 : 8);
    const lineas = [...new Set(p.rutas.map(([r]) => r.linea))], gps = l.filter((x) => x.vivo?.gps);
    return [cabecera(ICONO_VIAJE[lineas[0]?.tipo || 0], paradaDe(p.nombre), `Parada ${p.op ? 'de la EMT' : 'del TIB'} n.º ${p.codigo}`, quitarElegido),
      el('div', { class: 'placas bloque' }, lineas.map(placa)),
      nivel(z) >= 2 && el('p', { class: 'cerca' }, el('i', { n: nivel(z) }), el('span', {}, `${z.properties.nombre}: ${NOMBRE[nivel(z)].toLowerCase()}. ${recomienda(z)}`)),
      el('div', { class: 'bloque' }, el('h3', {}, 'Próximas salidas'), l.length ? el('ul', { class: 'salidas' }, l.map(filaSalida)) : el('p', {}, 'No hay salidas en las próximas horas.'),
        !verTodos && l.length === 8 && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace')),
      gps.length > 0 && el('div', { class: 'par' }, boton('Ver los buses en el mapa', () => { ponerHoja(false); encuadrar([[p.lat, p.lon], ...gps.map((x) => x.vivo.gps)], 16); }, 'gordo claro', 'bus')),
      el('div', { class: 'par' }, boton('Ir a esta parada', () => irA(paraIr(p)), 'gordo', 'lugar')),
      !v ? nota('Pidiendo el tiempo real…') : v.falla && nota('Ahora no me llega el tiempo real. Las horas son las del horario.'),
      notaHorario([p.op])];
  }
  function vistaCercanas() {
    const cab = cabecera('hora', 'Próximas salidas cerca');
    if (!Viajes.datos) return [cab, reintento('horarios') || el('p', { class: 'bloque' }, 'Cargando los horarios…')];
    const aqui = posicion && tierraDe(posicion.lat, posicion.lon) === 'mallorca', c = mapa.getCenter(), de = aqui ? [posicion.lat, posicion.lon] : [c.lat, c.lng], { fecha: f, min } = Viajes.ahora();
    const l = Viajes.datos.paradas.filter((p) => p.rutas.length).map((p) => ({ p, d: Rutas.metrosEntre(de, [p.lat, p.lon]) })).sort((a, b) => a.d - b.d).slice(0, verTodos ? 12 : 6);
    return [cab, el('p', { class: 'bloque' }, aqui ? 'Las paradas más cercanas a ti. Toca una para ver el tiempo real:' : 'Aún no sé dónde estás. Estas son las del centro del mapa:'),
      ...l.map(({ p, d }) => el('button', { type: 'button', class: 'fila', onclick: () => { abrirParada(p); encuadrar([[p.lat, p.lon]], 17); } }, el('span', { class: 'ficho', n: 'yo' }, icono(ICONO_VIAJE[p.rutas[0][0].linea.tipo])),
        el('span', {}, el('b', {}, paradaDe(p.nombre)), el('span', { class: 'menor' }, `A ${metros(d)} · ${Viajes.proximas(p, f, min, 3).map((x) => `${x.linea.n} ${horaDe(x.h)}`).join(', ') || 'sin salidas pronto'}`)))),
      !verTodos && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace')];
  }

  // ---------- restaurantes, súper, farmacias… ----------
  const CATS = [['comer', 'Restaurantes', 'plato'], ['cafe', 'Cafés', 'cafe'], ['bar', 'Bares', 'copa'], ['super', 'Súper', 'carro'], ['farmacia', 'Farmacias', 'cruz'], ['dinero', 'Bancos y cajeros', 'billete'], ['gasolina', 'Gasolineras', 'gasolina'], ['hospital', 'Hospitales y clínicas', 'hospital'], ['cambio', 'Casas de cambio', 'divisas']];
  const EN_FILA = [0, 1, 2, 3, 4, 5, 8, 6, 7]; // cómo se ordenan los botones: el cambio, al lado de los bancos
  const locales = {}, pidiendoLocales = {};
  let cercanos = null; // {cat, ref, l, mas}
  capas.locales = L.layerGroup().addTo(mapa);
  function cargarLocales(k = tierra) {
    return (pidiendoLocales[k] ||= leer(`data/locales-${k}.json`).then((d) => (locales[k] = { version: d.version, l: d.l.map(([c, n, la, lo, t, tel], i) => ({ i, c, n, lat: la / 1e5, lon: lo / 1e5, tipo: d.tipos[t] || (c === 8 ? 'Casa de cambio' : ''), tel, k: Rutas.normal(n) })) }))
      .catch((e) => { delete pidiendoLocales[k]; throw e; }));
  }
  // Desde dónde se mide: donde estás, si estás en esta tierra y el mapa te enseña; si no, el centro de lo que se ve.
  function referencia(delMapa) {
    const alto = $('hoja').offsetHeight, c = innerWidth >= 800 ? mapa.getCenter() : mapa.containerPointToLatLng([innerWidth / 2, (150 + innerHeight - alto) / 2]);
    if (!delMapa && posicion && tierraDe(posicion.lat, posicion.lon) === tierra) return { p: [posicion.lat, posicion.lon], yo: true };
    return { p: [c.lat, c.lng] };
  }
  const losMasCerca = (cat, p, max) => locales[tierra].l.filter((x) => x.c === cat).map((x) => ({ x, d: Rutas.metrosEntre(p, [x.lat, x.lon]) })).sort((a, b) => a.d - b.d).slice(0, max);
  function verLocales(cat, delMapa) {
    const primero = !cercanos || cercanos.cat !== cat || delMapa;
    if (panel !== 'locales') { $('menu').close(); elegido = null; }
    panel = 'locales'; mensaje = ''; siguiendo = false; verTodos = false;
    vigilar(); // para ver tu punto y medir desde ti
    if (cat === 8 && tierra === 'uruguay') pedirCambio();
    const ref = referencia(delMapa);
    cercanos = { cat, ref, l: null };
    abrirHoja(); pintar();
    cargarLocales().then(() => {
      if (panel !== 'locales' || cercanos?.cat !== cat) return;
      cercanos.l = losMasCerca(cat, ref.p, 40); pedirFichas(tierra);
      pintar(); acomodar();
      if (primero && !delMapa && cercanos.l.length) encuadrar([ref.p, ...cercanos.l.slice(0, 8).map(({ x }) => [x.lat, x.lon])], 16);
    }).catch((e) => { console.warn(e); cae('locales', 'No se ha podido cargar la lista.', () => { if (panel === 'locales' && cercanos && !cercanos.l) verLocales(cercanos.cat, delMapa); }); if (panel === 'locales') pintar(); });
  }
  // Tocar otra vez el botón, o la X: se quita la lista y el mapa vuelve a ti.
  function cerrarLocales() {
    const volver = posicion && (cercanos?.ref.yo || elegido?.local) && tierraDe(posicion.lat, posicion.lon) === tierra;
    panel = null; cercanos = null; elegido = null; mensaje = '';
    if (volver) { siguiendo = true; encuadrar([[posicion.lat, posicion.lon]], 16); }
    pintar(); acomodar();
  }
  // Acerca el mapa a un sitio sin perder de vista tu punto, si está a mano.
  const verConmigo = (lat, lon) => encuadrar([[lat, lon], ...(posicion && Rutas.metrosEntre([posicion.lat, posicion.lon], [lat, lon]) < 3000 ? [[posicion.lat, posicion.lon]] : [])], 17);
  mapa.on('moveend', () => { const b = $('en-esta-zona'); if (b && cercanos) b.hidden = Rutas.metrosEntre(cercanos.ref.p, referencia(true).p) < 350; });
  function abrirLocal(x) { panel = null; mensaje = ''; elegido = { local: x, lat: x.lat, lon: x.lon }; siguiendo = false; abrirHoja(); pintar(); acomodar(); }
  // ---------- calculadora de divisas ----------
  // A la vista, la del destino, euros y dólares. Las demás, en «Otra moneda», de las que da Exchange Rate API. La lista de cada persona se queda en su móvil.
  const cuenta = { de: 'EUR', t: '100', busca: '', otra: false }, HABITUALES = ['UYU', 'EUR', 'USD', 'ARS', 'BRL', 'GBP', 'CHF', 'CLP', 'PYG', 'MXN'];
  const PAISES = { EUR: 'españa europa mallorca', USD: 'estados unidos eeuu', UYU: 'uruguay', ARS: 'argentina', BRL: 'brasil', CLP: 'chile', PYG: 'paraguay', BOB: 'bolivia', PEN: 'peru', COP: 'colombia', VES: 'venezuela', MXN: 'mexico', CUP: 'cuba', DOP: 'republica dominicana', CRC: 'costa rica', GBP: 'reino unido inglaterra gran bretaña', CHF: 'suiza', SEK: 'suecia', NOK: 'noruega', DKK: 'dinamarca', ISK: 'islandia', PLN: 'polonia', CZK: 'chequia', HUF: 'hungria', RON: 'rumania', TRY: 'turquia', MAD: 'marruecos', EGP: 'egipto', ZAR: 'sudafrica', JPY: 'japon', CNY: 'china', KRW: 'corea', INR: 'india', THB: 'tailandia', IDR: 'indonesia bali', VND: 'vietnam', PHP: 'filipinas', SGD: 'singapur', HKD: 'hong kong', AUD: 'australia', NZD: 'nueva zelanda', CAD: 'canada', AED: 'emiratos dubai', ILS: 'israel', RUB: 'rusia', UAH: 'ucrania' };
  let monedas = ['UYU', 'EUR', 'USD'], nombresMoneda = null;
  try { const l = JSON.parse(localStorage.getItem('monedas')); if (Array.isArray(l) && l.length > 1 && l.length <= 12 && l.every((x) => /^[A-Z]{3}$/.test(x))) monedas = [...new Set(l)]; } catch { /* navegación privada */ }
  const guardarMonedas = () => { try { localStorage.setItem('monedas', JSON.stringify(monedas)); } catch { /* navegación privada */ } };
  const tasas = () => cambio.r ? { UYU: 1, ...cambio.r } : { UYU: 1, EUR: cambio.eur, USD: cambio.usd };
  const moneda = (k) => { try { nombresMoneda ||= new Intl.DisplayNames('es', { type: 'currency' }); const n = nombresMoneda.of(k); return n === k ? '' : mayus(n); } catch { return { UYU: 'Peso uruguayo', EUR: 'Euro', USD: 'Dólar estadounidense' }[k] || ''; } };
  // «1.500», «1500,50» y «12.5»: el punto separa miles si detrás van justo tres cifras.
  const numero = (t) => { const s = t.replace(/[^\d.,]/g, ''), n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s); return s && Number.isFinite(n) ? Math.min(n, 1e12) : null; };
  const decimales = (k) => { try { return k === 'UYU' ? 0 : new Intl.NumberFormat('es', { style: 'currency', currency: k }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
  function enOtra(k) {
    const n = numero(cuenta.t), r = tasas();
    if (n === null || !r[k] || !r[cuenta.de]) return '';
    const v = n / r[cuenta.de] * r[k], d = decimales(k);
    return v.toLocaleString('es', { useGrouping: 'always', ...(v && v < 0.1 ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: d, maximumFractionDigits: d }) });
  }
  const aLaVista = () => [...new Set([pais().moneda, 'EUR', 'USD'])];
  function abrirDivisas() { pedirCambio(); otraMoneda(false); abrirPanel('divisas'); }
  // Al cerrar «Otra moneda», la cantidad pasa a una de las que se ven.
  function otraMoneda(si) {
    const [k] = aLaVista();
    if (!si && cambio && !aLaVista().includes(cuenta.de)) { const t = enOtra(k); cuenta.de = k; cuenta.t = t; }
    cuenta.otra = si; cuenta.busca = '';
  }
  function quitarMoneda(k) {
    if (cuenta.de === k) { const [otra] = aLaVista(), t = enOtra(otra); cuenta.de = otra; cuenta.t = t; }
    monedas = monedas.filter((x) => x !== k); guardarMonedas(); pintar();
  }
  function buscaMoneda() {
    const caja = el('div', { class: 'locales-moneda' }), poner = () => {
      const r = tasas(), w = Rutas.normal(cuenta.busca).trim(), libres = Object.keys(r).filter((k) => !monedas.includes(k) && !aLaVista().includes(k) && moneda(k));
      const l = w ? libres.filter((k) => Rutas.normal(`${k} ${moneda(k)} ${PAISES[k] || ''}`).split(' ').some((t, i, a) => a.slice(i).join(' ').startsWith(w))).sort((a, b) => moneda(a).localeCompare(moneda(b), 'es')).slice(0, 12) : HABITUALES.filter((k) => libres.includes(k));
      caja.replaceChildren(...(l.length ? l.map((k) => el('button', { type: 'button', class: 'fila', onclick: () => { monedas.push(k); guardarMonedas(); cuenta.busca = ''; mensaje = ''; pintar(); $('divisa-' + k.toLowerCase())?.scrollIntoView({ block: 'nearest' }); } }, el('span', { class: 'ficho', n: 'yo' }, el('b', {}, k)), el('span', {}, el('b', {}, moneda(k))))) : [el('p', { class: 'bloque' }, 'No la encuentro. Prueba con el nombre de la moneda o del país.')]));
    };
    poner();
    return el('div', { class: 'bloque' }, el('h3', {}, 'Añadir una moneda'), el('input', { class: 'caja-texto', id: 'busca-moneda', type: 'search', autocomplete: 'off', placeholder: 'Moneda o país', 'aria-label': 'Buscar una moneda', value: cuenta.busca, oninput: (e) => { cuenta.busca = e.target.value; poner(); } }), caja);
  }
  function vistaDivisas() {
    const cab = cabecera('divisas', 'Calculadora', 'Pon la cantidad en la que quieras', () => { panel = cercanos?.cat === 8 && !destino ? 'locales' : null; mensaje = ''; pintar(); });
    if (!cambio) return [cab, reintento('cambio') || el('p', { class: 'bloque' }, 'Mirando a cuánto está cada moneda…')];
    const casillas = {}, poner = () => { for (const k in casillas) if (k !== cuenta.de) casillas[k].value = enOtra(k); }, r = tasas(), l = aLaVista().filter((k) => r[k]), otras = monedas.filter((k) => r[k] && !l.includes(k));
    if (!l.includes(cuenta.de) && !(cuenta.otra && otras.includes(cuenta.de))) { cuenta.de = l[0]; cuenta.t = '100'; }
    const viejo = Date.now() - new Date(cambio.fecha + 'T12:00:00Z') > 3 * 864e5;
    const casilla = (k, sobra) => el('div', { class: 'divisa' }, el('label', {}, el('span', {}, moneda(k) || k, el('span', { class: 'menor' }, k)), casillas[k] = el('input', { class: 'caja-texto', id: 'divisa-' + k.toLowerCase(), type: 'text', inputMode: 'decimal', autocomplete: 'off', maxLength: 18, value: k === cuenta.de ? cuenta.t : enOtra(k), onfocus: (e) => { const x = e.target; setTimeout(() => x.select()); }, oninput: (e) => { cuenta.de = k; cuenta.t = e.target.value; poner(); } })),
      sobra && el('button', { type: 'button', class: 'papelera', 'aria-label': `Quitar ${moneda(k) || k}`, onclick: () => quitarMoneda(k) }, icono('cerrar')));
    return [cab, el('div', { class: 'divisas' }, l.map((k) => casilla(k))),
      el('div', { class: 'par' }, el('button', { type: 'button', class: 'gordo claro', id: 'otra-moneda', 'aria-expanded': String(cuenta.otra), onclick: () => { otraMoneda(!cuenta.otra); if (cuenta.otra && !cambio.r) pedirCambio(); pintar(); } }, icono(cuenta.otra ? 'cerrar' : 'anadir'), cuenta.otra ? 'Ocultar las otras' : 'Otra moneda')),
      cuenta.otra && otras.length > 0 && el('div', { class: 'divisas' }, otras.map((k) => casilla(k, true))),
      cuenta.otra && monedas.length < 12 && buscaMoneda(),
      viejo && nota(`Ojo: este cambio es del ${fecha(cambio.fecha)}. Con conexión se pone al día.`),
      nota(`Cambio medio del ${fecha(cambio.fecha)}, de `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. Es aproximado: la casa de cambio, el cajero o tu banco te darán algo menos. En Argentina y otros países con varios cambios, puede ser muy distinto. Funciona sin conexión con el último cambio guardado.'),
      el('div', { class: 'par' }, boton('Casas de cambio cerca', () => verLocales(8), 'gordo claro', 'lugar'))];
  }
  // Para comparar con lo que ofrece la casa de cambio, que siempre da algo menos.
  function cuantoVale() {
    if (tierra !== 'uruguay') return null;
    if (!cambio) return nota('Sin conexión no sé a cuánto está hoy el peso.');
    const v = (x) => (1 / x).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return el('div', { class: 'cerca vale' }, icono('divisas'), el('span', {}, el('b', {}, `1 € = ${v(cambio.eur)} pesos · 1 US$ = ${v(cambio.usd)} pesos`), el('span', { class: 'menor' }, `Precio medio del ${fecha(cambio.fecha)}, de `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. En la casa te darán algo menos: pregunta antes cuántos pesos recibes en total.')));
  }
  // En la lista: si está abierto, cuando se sabe.
  const estadoYa = (x) => { const f = Lugares.listo(tierra) && fichaDe(x); return (f && f.h && Horario.estado(f.h, ahoraEn(tierra))) || null; };
  function abiertoYa(x) { const f = Lugares.listo(tierra) && fichaDe(x), h = f && f.h && ahoraEn(tierra), e = h && Horario.estado(f.h, h); if (!e) return null; const t = textoEstado(e, h.fecha); return el('span', { class: 'menor' }, el('b', { class: e.abierto ? 'abierto' : '' }, t[0]), t[1] && ` · ${t[1]}`); }
  function vistaLocales() {
    const [, titulo, ic] = CATS[cercanos.cat], { ref, l } = cercanos, v = l && (verTodos ? l : l.slice(0, 10));
    const cab = cabecera(ic, titulo, ref.yo ? 'De más cerca a más lejos de ti' : 'De más cerca a más lejos del centro del mapa', cerrarLocales);
    const otraZona = el('button', { type: 'button', class: 'gordo claro', id: 'en-esta-zona', hidden: true, onclick: () => verLocales(cercanos.cat, true) }, 'Buscar en esta zona del mapa');
    if (!l) return [cab, reintento('locales') || el('p', { class: 'bloque' }, 'Buscando…')];
    return [cab, cercanos.cat === 8 && cuantoVale(), cercanos.cat === 8 && el('div', { class: 'par' }, boton('Calculadora de divisas', abrirDivisas, 'gordo claro', 'divisas')), el('div', { class: 'par' }, otraZona),
      l.length ? v.map(({ x, d }) => { const z = zonaEn(x.lat, x.lon), n = clase(z); return el('button', { type: 'button', class: 'fila', onclick: () => { abrirLocal(x); verConmigo(x.lat, x.lon); } },
        el('span', { class: 'ficho', n: n === 'sd' ? 'yo' : n }, icono(ic)), el('span', {}, el('b', {}, x.n), el('span', { class: 'menor' }, [x.tipo, `a ${metros(d)}`].filter(Boolean).join(' · ')), abiertoYa(x), nivel(z) >= 1 && el('span', { class: 'aviso-corto' }, `${z.properties.nombre}: ${NOMBRE[nivel(z)].toLowerCase()}`))); }) : el('p', { class: 'bloque' }, 'No tengo ninguno aquí.'),
      l.length > v.length && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace'),
      cercanos.cat === 8 && nota(tierra === 'uruguay' ? 'Solo están las que constan como casa de cambio en Montevideo, Maldonado y Rocha. Puede haber más.' : 'Solo están las que constan como casa de cambio. Puede haber más.'),
      nota('El horario sale si lo sé: muchos no lo tienen. Datos de ', enlace('https://www.openstreetmap.org/copyright', 'OpenStreetMap'), ' y ', enlace('https://overturemaps.org', 'Overture Maps'), `, versión del ${fecha(locales[tierra].version)}. Alguno puede haber cerrado.`)];
  }
  // ---------- la ficha de un sitio: horario, web, teléfono, dirección… Todo sale de archivos de la app: al abrirla no se avisa a nadie ----------
  const fichasMal = new Set(), SIN_HORARIO = /^(Parque|Jardín|Zona de juegos|Merendero|Obra de arte|Monumento|Mirador|Playa|Zona de baño|Parada de bus|Estación|Metro|Pista deportiva|Aparcamiento|Para visitar|Información|Sitio)$/;
  const ahoraEn = (k) => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: TIERRAS[k].tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return { fecha: hoyEn(k), min: h * 60 + m }; };
  function pedirFichas(k) {
    if (Lugares.listo(k) && locales[k]) return;
    fichasMal.delete(k);
    const listo = () => { if (elegido && !panel || panel === 'locales') pintar(); };
    Promise.all([Lugares.cargar(k), cargarLocales(k).catch((e) => console.warn(e))]).then(listo, (e) => { console.warn(e); fichasMal.add(k); cae('fichas', 'No se han podido cargar los datos del sitio.', () => pedirFichas(k)); listo(); });
  }
  // Los datos de un sitio. undefined: aún se están cargando. null: no se han podido cargar.
  function fichaDe(x) {
    const k = tierraDe(x.lat, x.lon);
    if (!k) return null;
    if (!Lugares.listo(k)) { if (fichasMal.has(k)) return null; pedirFichas(k); return undefined; }
    if (x.i === undefined && locales[k]) { const m = Lugares.pareja(x, locales[k].l, !/^(Rest|Com|Caf|Bar|Pub|Cerv|Helad|Panad|Pizz|Super|Farm|Hot|Host|Tienda|Banco)/.test(x.tipo || '')); return Lugares.ficha(k, m ? { ...x, ficha: null, i: m.i, tel: m.tel } : x); }
    return Lugares.ficha(k, x);
  }
  const aLas = (h) => `${/^1:/.test(h) ? 'a la' : 'a las'} ${h}`;
  function textoEstado(e, hoy) {
    if (e.abierto) return ['Abierto ahora', e.siempre ? 'todo el día' : e.sinCierre ? 'sin hora de cierre' : `${e.queda <= 45 ? 'cierra pronto, ' : 'cierra '}${aLas(e.hasta)}`];
    return ['Cerrado ahora', !e.abre ? '' : `abre ${e.enDias === 0 ? '' : e.enDias === 1 ? 'mañana ' : `el ${diaCorto(sumaDias(hoy, e.enDias), { weekday: 'long' })} `}${aLas(e.abre)}`];
  }
  const aTel = (tel) => 'tel:' + (tel[0] === '+' ? tel : pais().prefijo + tel.replace(/^0/, ''));
  // «siempre»: enseña también que no hay horario. En los sitios para visitar solo sale lo que se sabe.
  function datosDe(x, siempre = true) {
    const f = fichaDe(x), k = tierraDe(x.lat, x.lon), linea = (ic, ...h) => el('li', {}, icono(ic), el('div', {}, h));
    if (f === undefined) return siempre && el('p', { class: 'bloque' }, 'Buscando sus datos ', puntitos());
    if (!f) return siempre && k && (reintento('fichas') || nota('No hay más datos de este sitio.'));
    if (!f.hay && !siempre) return null;
    const hoy = ahoraEn(k), e = f.h && Horario.estado(f.h, hoy), s = f.h && Horario.semana(f.h, hoy.fecha), t = e && textoEstado(e, hoy.fecha), mes = f.visto && new Date(f.visto + '-15T12:00:00Z').toLocaleDateString('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const contacto = [f.tel && accion('telefono', 'Llamar', null, { href: aTel(f.tel) }), f.wa && accion('chat', 'WhatsApp', null, { href: f.wa }), f.web && accion('web', 'Web', null, { href: f.web }), f.carta && accion('plato', 'Carta', null, { href: f.carta }), f.ig && accion('camara', 'Instagram', null, { href: `https://www.instagram.com/${f.ig}/` }), f.fb && accion('gente', 'Facebook', null, { href: `https://www.facebook.com/${f.fb}` })].filter(Boolean).slice(0, 5);
    return [contacto.length > 0 && el('div', { class: 'acciones' }, contacto),
      el('ul', { class: 'datos' },
        s ? linea('hora', el('details', {}, el('summary', {}, el('span', {}, el('b', { class: e.abierto ? 'abierto' : '' }, t[0]), t[1] && ` · ${t[1]}`)), el('dl', {}, s.map((d, i) => [el('dt', {}, i ? mayus(diaCorto(d.fecha, { weekday: 'long' })) : 'Hoy'), el('dd', {}, d.t)]))))
          : f.h ? linea('hora', el('b', {}, 'Horario: '), Horario.crudo(f.h)) : siempre && !SIN_HORARIO.test(x.tipo || '') && linea('hora', el('b', {}, 'Horario: '), 'sin datos'),
        f.dir && linea('lugar', f.dir), f.tel && linea('telefono', el('a', { href: aTel(f.tel) }, f.tel)), f.cocina.length > 0 && linea('plato', mayus(f.cocina.join(', '))), f.estrellas > 0 && linea('sitios', `${f.estrellas} estrella${f.estrellas === 1 ? '' : 's'}`),
        f.extras.length > 0 && linea('ok', f.extras.join(' · ')), f.silla && linea('silla', f.silla), f.wiki && siempre && linea('web', enlace(f.wiki, 'Leer sobre este sitio en Wikipedia'))),
      f.h && nota(`Horario de OpenStreetMap${mes ? `, ficha cambiada en ${mes}` : ''}. ${f.visto && Number(hoy.fecha.slice(0, 4)) - Number(f.visto.slice(0, 4)) > 2 ? 'Es antiguo y puede haber cambiado. ' : ''}En festivos puede ser otro: si vas lejos, llama antes.`)];
  }
  // Los dibujitos del mapa de fondo también se tocan. Devuelve el más cercano al dedo, si tiene nombre.
  function dibujitoEn(ll) {
    const g = fondo?.capa?.getMaplibreMap?.();
    if (!g || sinVer.has('comercios') || !tierraDe(ll.lat, ll.lng)) return null;
    try {
      const c = g.project([ll.lng, ll.lat]), capasPoi = g.getStyle().layers.filter((l) => l['source-layer'] === 'poi').map((l) => l.id), lejos = (q) => { const p = g.project(q.geometry.coordinates); return Math.hypot(p.x - c.x, p.y - c.y); };
      return g.queryRenderedFeatures([[c.x - 12, c.y - 12], [c.x + 12, c.y + 12]], { layers: capasPoi }).filter((q) => q.properties.name && q.geometry.type === 'Point').sort((a, b) => lejos(a) - lejos(b))[0] || null;
    } catch (e) { console.warn(e); return null; }
  }
  function abrirDibujito(q) {
    const p = q.properties, [lon, lat] = q.geometry.coordinates, x = { n: p.name, lat, lon, osm: q.id, tipo: Lugares.tipo(p.class, p.subclass) }, s = Lugares.pareja(x, sitios, true);
    const parada = /^(bus|railway)$/.test(p.class) && enMallorca() && Viajes.datos?.paradas.filter((y) => y.rutas.length).map((y) => [y, Rutas.metrosEntre([lat, lon], [y.lat, y.lon])]).sort((a, b) => a[1] - b[1])[0];
    if (parada && parada[1] < 60) return abrirParada(parada[0]);
    panel = null; mensaje = ''; siguiendo = false; verTodos = false;
    elegido = { ...(s ? { sitio: s } : { lugar: x }), lat: s?.lat ?? lat, lon: s?.lon ?? lon };
    abrirHoja(); pintar();
  }
  // Lo mismo, en corto, para el chat.
  function datosChat(x) { const f = Lugares.listo(tierra) && fichaDe(x), h = f && f.h && ahoraEn(tierra), e = h && Horario.estado(f.h, h); return { telefono: (f && f.tel) || x.tel || undefined, ahora: e ? textoEstado(e, h.fecha).filter(Boolean).join(', ') : undefined, horario: (f && f.h && Horario.crudo(f.h).slice(0, 120)) || undefined, direccion: (f && f.dir) || undefined }; }
  function vistaLocal() {
    const x = elegido.local || elegido.lugar, z = zonaEn(x.lat, x.lon), n = clase(z), donde = z ? z.properties.nombre.replace(/ \(.*/, '') : pais().nombre, lejos = posicion && Rutas.metrosEntre([posicion.lat, posicion.lon], [x.lat, x.lon]);
    const volver = () => { if (elegido.vuelve) return quitarElegido(); const lista = elegido.local && cercanos; elegido = null; if (lista) panel = 'locales'; pintar(); acomodar(); };
    return [cartel(n, `${x.tipo || CATS[x.c][1].replace(/s$/, '')}${lejos && lejos < 1e5 ? ` a ${metros(lejos)}` : ''} · ${z ? `${nombreEn(z, x.lat, x.lon)}: ${NOMBRE[n].toLowerCase()}` : 'Sin datos de la zona'}`, x.n, recomienda(z), volver), graves(z),
      el('div', { class: 'par' }, boton('Ir aquí', () => irA({ nombre: x.n, lat: x.lat, lon: x.lon }), 'gordo', 'lugar')),
      datosDe(x),
      botonesPlan(x.n, x.lat, x.lon, alViaje(x.n, x.lat, x.lon)),
      nivel(z) >= 1 && bloque('Si vas', precauciones(z)), nivel(z) >= 1 && porque(z),
      nota('Datos: OpenStreetMap y Overture Maps. Puede haber cerrado o cambiado. Las fotos y las opiniones de la gente son de Google y no se pueden copiar aquí: ', enlace(enGoogle(`${x.n}, ${donde}`), 'verlas allí'), '.')];
  }
  // Chips debajo del buscador, solo en la pantalla principal.
  $('chips').replaceChildren(el('button', { type: 'button', class: 'pregunta', onclick: () => Chat.abrir() }, icono('chat'), 'Preguntar'), el('button', { type: 'button', id: 'chip-hacer', onclick: () => { if (panel === 'hacer') { panel = null; mensaje = ''; pintar(); } else abrirHacer(); } }), ...EN_FILA.map((i) => [i, ...CATS[i]]).map(([i, , t, ic]) => el('button', { type: 'button', onclick: () => (esteLocal(i) ? cerrarLocales() : verLocales(i)) }, icono(ic), t)));
  const esteLocal = (i) => cercanos?.cat === i && (panel === 'locales' || !!elegido?.local);
  function pintarChips() { $('chips').hidden = !!(guia || destino || (panel && !['locales', 'hacer'].includes(panel))); const on = Plan.viaje?.puntos.length > 0, b = $('chip-hacer'); if (b.dataset.on !== String(on)) { b.dataset.on = on; b.replaceChildren(icono(on ? 'viaje' : 'sitios'), on ? 'Mi viaje' : 'Qué hacer'); } b.setAttribute('aria-pressed', String(panel === 'hacer')); [...$('chips').children].slice(2).forEach((b, i) => b.setAttribute('aria-pressed', String(esteLocal(EN_FILA[i])))); }

  // ---------- mi estancia ----------
  let nueva = null, traer = false; // nueva: {punto, dir, nombre, otro, vieja}
  const capaEstancias = L.layerGroup().addTo(mapa);
  let casasPintadas = '';
  function colocarEstancias() {
    const p = panel === 'nueva' && nueva?.punto, l = p ? [{ ...p, borrador: true }] : Estancia.oculta ? [] : todasEstancias().filter((e) => !(destino?.casa && destino.lat === e.lat && destino.lon === e.lon));
    const ahora = JSON.stringify(l);
    if (ahora === casasPintadas) return;
    casasPintadas = ahora; capaEstancias.clearLayers();
    for (const e of l) {
      const m = L.marker([e.lat, e.lon], { title: e.nombre || 'Aquí', alt: e.nombre || 'Aquí', interactive: !e.borrador, keyboard: !e.borrador, zIndexOffset: 700, icon: L.divIcon({ className: 'casa-pin', iconSize: [40, 40], html: '<svg class="i" aria-hidden="true"><use href="#i-casa"/></svg>' }) }).addTo(capaEstancias);
      if (!e.borrador) m.on('click', () => { if (!guia && panel !== 'nueva') abrirEstancia(e); });
    }
  }
  // Donde se duerme en cada punto del viaje, si se sabe dónde está: también son sitios a los que volver.
  const alojamientos = () => (Plan.viaje ? Plan.porPuntos(Plan.viaje) : []).flatMap((x, q) => (x.noches && x.casa?.lat !== undefined ? [{ nombre: x.casa.n, lat: x.casa.lat, lon: x.casa.lon, dir: x.casa.dir || '', q, en: x.n, desde: x.desde, noches: x.noches }] : []));
  const todasEstancias = () => { const l = alojamientos(); return [...l, ...Estancia.lista.filter((e) => !l.some((y) => Rutas.metrosEntre([e.lat, e.lon], [y.lat, y.lon]) < 60))]; };
  // Donde se duerme hoy, según las fechas del viaje. El último día, de donde se sale.
  function dondeDuermoHoy() {
    const v = Plan.viaje;
    if (!v?.desde || !v.puntos.length) return null;
    const c = Math.round((Date.parse(hoyEn(tierraViaje(v))) - Date.parse(v.desde)) / 864e5), l = alojamientos();
    return l.find((x) => c >= x.desde && c < x.desde + x.noches) || (Plan.cuantos(v) - 1 === c && l.find((x) => c === x.desde + x.noches)) || null;
  }
  const candado = (t = 'Solo se guarda en este móvil.') => el('p', { class: 'candado' }, icono('candado'), t);
  const dondeCae = (e) => TIERRAS[tierraDe(e.lat, e.lon)]?.nombre || 'Fuera del mapa';
  function abrirEstancia(e) { panel = null; mensaje = ''; siguiendo = false; elegido = { estancia: e, lat: e.lat, lon: e.lon }; abrirHoja(); pintar(); }
  function volverA(e) {
    if (guia) { guia = null; soltarPantalla(); }
    origen = null; cuando = null; quiere = null;
    irA({ nombre: e.nombre, lat: e.lat, lon: e.lon, parada: true, casa: true });
    if (!posicion) ubicar();
  }
  // El botón de la casa: vuelve a donde duermes hoy según tu viaje o, con una sola estancia donde estás, a esa.
  $('casa').onclick = () => {
    const k = dondeEstoy(), todas = todasEstancias(), aqui = todas.filter((e) => tierraDe(e.lat, e.lon) === k), hoy = dondeDuermoHoy();
    if (!todas.length) nuevaEstancia(); else if (hoy && tierraDe(hoy.lat, hoy.lon) === k) volverA(hoy); else if (aqui.length === 1) volverA(aqui[0]); else abrirPanel('mios');
  };
  function nuevaEstancia(vieja) {
    const enCasa = enMallorca() === (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/Madrid');
    const nombre = vieja?.nombre || (enCasa && !Estancia.lista.some((e) => e.nombre === 'Casa') ? 'Casa' : 'Hotel');
    nueva = { vieja, nombre, otro: !['Casa', 'Hotel'].includes(nombre), punto: vieja && { lat: vieja.lat, lon: vieja.lon }, dir: vieja?.dir || '' };
    if (destino) quitarDestino();
    abrirPanel('nueva');
    if (vieja) encuadrar([[vieja.lat, vieja.lon]], 17);
  }
  function ponerPunto(lat, lon, dir) {
    if (!tierraDe(lat, lon)) { mensaje = 'Ese punto queda fuera de Uruguay y de Mallorca.'; return pintar(); }
    const z = zonaEn(lat, lon);
    nueva.punto = { lat, lon }; nueva.dir = dir || (z ? `Punto en el mapa, ${z.properties.nombre}` : 'Punto en el mapa'); mensaje = '';
    pintar();
  }
  // Dónde se duerme en el punto q del viaje: se escribe el nombre y, si se quiere, se busca o se toca en el mapa.
  function abrirAlojamiento(q) {
    const v = Plan.viaje, x = v.puntos[q], c = x.casa;
    nueva = { q, en: x, nombre: c?.n || '', dir: c?.dir || '', punto: c?.lat !== undefined ? { lat: c.lat, lon: c.lon } : null, dentro: panel === 'hacer' ? hacer.punto : null };
    if (destino) quitarDestino();
    if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    elegido = null; abrirPanel('nueva'); cont.scrollTop = 0;
    nueva.punto ? encuadrar([[c.lat, c.lon]], 16) : encuadrar([[x.lat, x.lon]], 14);
  }
  function ponerAlojamiento(q, casa) {
    const v = Plan.viaje, l = Plan.porPuntos(v); l[q] = { ...l[q], casa };
    hacer.antes = null; mensaje = ''; guardarViaje(Plan.dePuntos(v, l));
  }
  function vistaAlojamiento() {
    const n = nueva, x = n.en, z = n.punto && zonaEn(n.punto.lat, n.punto.lon), lejos = n.punto ? Rutas.metrosEntre([x.lat, x.lon], [n.punto.lat, n.punto.lon]) : 0;
    const salir = (t = '') => { nueva = null; hacer.vista = 'viaje'; hacer.punto = n.dentro; panel = 'hacer'; cont.scrollTop = 0; mensaje ||= t; pintar(); verDia(); };
    return [cabecera('casa', 'Dónde duermes', `En ${x.n}, ${conNoches(x.noches)}`, () => { mensaje = ''; salir(); }),
      el('div', { class: 'bloque' }, el('h3', {}, 'Nombre'), el('input', { class: 'caja-texto', id: 'nombre-alojamiento', type: 'text', maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'Hotel, apartamento, casa de…', value: n.nombre, 'aria-label': 'Nombre del alojamiento', oninput: (e) => { n.nombre = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
      el('div', { class: 'bloque' }, el('h3', {}, 'Dirección'),
        el('div', { class: 'punta', style: 'display:block' }, el('button', { type: 'button', id: 'buscar-estancia', style: 'width:100%', onclick: () => abrirBusca('estancia') }, icono('lupa'), el('span', {}, n.dir || 'Buscar calle y número'))),
        el('p', { class: 'menor', style: 'margin:8px 2px 0' }, n.punto ? 'Mira la casa en el mapa. Si no es ahí, toca el punto bueno.' : 'O toca el sitio en el mapa. Si aún no la sabes, guarda solo el nombre.'),
        n.punto && el('p', { class: 'cerca', style: 'margin-top:12px' }, el('i', { n: clase(z) }), el('span', {}, el('b', {}, z ? `${z.properties.nombre}: ` : ''), `${NOMBRE[clase(z)]}.`)),
        lejos > 25000 && nota(`Está a ${metros(lejos)} de ${x.n}. Comprueba que es ahí.`)),
      el('div', { class: `par${n.punto ? ' dos' : ''}` }, boton('Guardar', () => {
        const nombre = n.nombre.trim() || n.dir;
        if (!nombre) { mensaje = 'Escribe el nombre o pon la dirección.'; cont.scrollTop = 0; return pintar(); }
        ponerAlojamiento(n.q, { n: nombre, dir: n.dir, ...n.punto }); salir('Guardado.');
      }, 'gordo', 'ok'), n.punto && boton('Cómo llegar', () => { nueva = null; volverA({ nombre: n.nombre.trim() || n.dir || 'Tu estancia', ...n.punto }); destino.deViaje = true; }, 'gordo claro', 'aqui')),
      x.casa && el('div', { class: 'par' }, boton('Quitarlo', () => { ponerAlojamiento(n.q, null); salir('Quitado.'); }, 'gordo claro rojo')),
      candado('Solo en este móvil. No va en el enlace de «Compartir» ni le llega a Claude.')];
  }
  // La fila de cada sitio donde se pasa la noche.
  function filaDormir(x, q) {
    return x.noches > 0 && el('button', { type: 'button', class: 'dormir', onclick: () => abrirAlojamiento(q) }, icono('casa'), x.casa ? el('span', {}, el('b', {}, Estancia.oculta ? 'Alojamiento guardado' : x.casa.n), x.casa.lat === undefined && el('span', { class: 'menor' }, 'Falta la dirección')) : el('span', {}, 'Poner dónde duermes'));
  }
  function vistaNueva() {
    if (nueva.q !== undefined) return vistaAlojamiento();
    const n = nueva, otra = Object.keys(TIERRAS).find((k) => k !== tierra), cerrar = () => { panel = n.vieja || Estancia.lista.length ? 'mios' : null; nueva = null; mensaje = ''; pintar(); };
    const llamar = (t, otro) => el('button', { type: 'button', 'aria-pressed': String(otro ? n.otro : !n.otro && n.nombre === t), onclick: () => { n.otro = !!otro; n.nombre = otro ? '' : t; pintar(); if (otro) $('nombre-estancia').focus(); } }, t);
    return [cabecera('casa', n.vieja ? 'Cambiar la estancia' : 'Mi estancia', 'Para volver siempre con un toque', cerrar),
      el('div', { class: 'bloque' }, el('h3', {}, 'Dónde está'),
        el('div', { class: 'punta', style: 'display:block' }, el('button', { type: 'button', id: 'buscar-estancia', style: 'width:100%', onclick: () => abrirBusca('estancia') }, icono('lupa'), el('span', {}, n.dir || 'Buscar calle y número'))),
        el('p', { class: 'menor', style: 'margin:8px 2px 0' }, n.punto ? 'Mira la casa en el mapa. Si no es ahí, toca el punto bueno.' : `O toca el punto en el mapa. Si no sale tu hotel, pon su calle y número. Ahora buscas en ${pais().nombre}.`),
        el('div', { class: 'saltos elige', style: 'margin-top:8px' }, posicion && boton('Es donde estoy ahora', () => { ponerPunto(posicion.lat, posicion.lon); encuadrar([[posicion.lat, posicion.lon]], 17); if (posicion.precision > 100) { mensaje = `Tu ubicación puede fallar unos ${metros(posicion.precision)}. Comprueba el punto en el mapa.`; pintar(); } }, ''),
          !n.punto && boton(`Buscar en ${TIERRAS[otra].nombre}`, () => { ponerTierra(otra); encuadrar(pais().vista); pintar(); }, ''))),
      el('div', { class: 'bloque' }, el('h3', {}, 'Cómo la llamas'), el('div', { class: 'saltos elige', role: 'group', 'aria-label': 'Nombre' }, llamar('Casa'), llamar('Hotel'), llamar('Otro nombre', true)),
        n.otro && el('input', { class: 'caja-texto', id: 'nombre-estancia', type: 'text', maxLength: 40, autocomplete: 'off', placeholder: 'Escribe el nombre', value: n.nombre, 'aria-label': 'Nombre de la estancia', oninput: (e) => { n.nombre = e.target.value; } })),
      candado(),
      el('div', { class: 'par fija' }, boton('Guardar', () => {
        if (!n.punto) { mensaje = 'Falta decir dónde está: busca la calle o toca el mapa.'; $('contenido').scrollTop = 0; return pintar(); }
        if (!n.nombre.trim()) { mensaje = 'Falta el nombre.'; $('contenido').scrollTop = 0; return pintar(); }
        const r = Estancia.poner({ ...n.punto, nombre: n.nombre, dir: n.dir }, n.vieja);
        if (!r) { mensaje = `Puedes guardar hasta ${Estancia.MAX}. Quita alguna antes.`; return pintar(); }
        nueva = null; abrirPanel('mios');
        mensaje = r.guardada ? 'Guardada. Para volver, toca la casa en el mapa.' : 'Este navegador no deja guardar datos (¿navegación privada?). Se perderá al cerrar la app.';
        pintar();
      }, 'gordo', 'casa'))];
  }
  function vistaEstancia() {
    const e = elegido.estancia, z = zonaEn(e.lat, e.lon);
    return [cartel(clase(z), z ? `${mayus(nombreEn(z, e.lat, e.lon))}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos de la zona', e.nombre, recomienda(z), quitarElegido),
      el('div', { class: 'par' }, boton('Volver aquí', () => volverA(e), 'gordo', 'casa')), el('div', { class: 'par dos' }, boton('Cambiarla', () => (e.q !== undefined ? abrirAlojamiento(e.q) : nuevaEstancia(e)), 'gordo claro'),
        boton('Quitarla', () => { e.q !== undefined ? ponerAlojamiento(e.q, null) : Estancia.quitar(e); elegido = null; abrirPanel('mios'); mensaje = `«${e.nombre}» ya no está guardada.`; pintar(); }, 'gordo claro rojo')),
      !Estancia.oculta && e.dir && nota(e.dir), candado()];
  }
  function vistaMios() {
    const l = todasEstancias(), algo = l.length > 0 || !Plan.vacio;
    return [cabecera('casa', 'Mi estancia', 'Todo está solo en este móvil', () => { panel = null; traer = false; pintar(); }, () => [
        algo && { ic: 'enviar', t: 'Enviar el código', s: 'Para pasarlo a otro móvil. Lleva la dirección, tus sitios y tus viajes con sus fechas: mándalo solo a quien quieras', f: enviarCodigo },
        { ic: 'cambio', t: 'Tengo un código', s: 'El que has enviado desde el otro móvil', f: () => { traer = true; pintar(); $('codigo-estancia').focus(); } },
        { ic: 'cerrar', t: 'Borrar todos mis datos', rojo: true, f: () => abrirPanel('borrar') }]),
      l.length ? l.map((e) => el('button', { type: 'button', class: 'fila', onclick: () => { abrirEstancia(e); encuadrar([[e.lat, e.lon]], 16); } }, el('span', { class: 'ficho', n: 'yo' }, icono('casa')), el('span', {}, el('b', {}, e.nombre), el('span', { class: 'menor' }, e.q !== undefined ? `De tu viaje: ${e.en}` : dondeCae(e))))) : el('p', { class: 'bloque' }, 'Aún no has puesto ninguna. Guarda tu casa o tu hotel para volver con un toque.'),
      el('div', { class: 'par' }, boton(l.length ? 'Añadir otra' : 'Poner mi estancia', () => nuevaEstancia(), l.length ? 'gordo claro' : 'gordo', 'casa')),
      l.length > 0 && el('label', { class: 'casilla', style: 'margin-top:10px' }, el('input', { type: 'checkbox', checked: Estancia.oculta, onchange: (e) => { Estancia.ocultar(e.target.checked); pintar(); } }), 'Ocultarla en el mapa, para hacer capturas'),
      Estancia.oculta && l.length > 0 && el('p', { class: 'menor' }, 'Si pides el camino de vuelta, el mapa sí enseña dónde acaba.'),
      !instalada && ESIPHONE && nota('Esto es la web. Si usas la app desde el icono del móvil, ponla allí: el iPhone guarda los datos de cada una por separado.'),
      traer ? el('div', { class: 'bloque' }, el('h3', {}, 'Pega el código'), el('div', { class: 'par', style: 'margin-top:6px' }, el('input', { class: 'caja-texto', id: 'codigo-estancia', type: 'text', autocomplete: 'off', placeholder: 'Pega aquí el código', 'aria-label': 'Código del otro móvil' }), boton('Añadir a este móvil', traerCodigo))) : nota('¿Otro móvil? En los tres puntos puedes pasar tus datos con un código.')];
  }
  async function enviarCodigo() {
    const text = `Abre Vigía, menú, «Mi estancia», los tres puntos, «Tengo un código» y pega este mensaje entero:\n${Estancia.codigo()}`;
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text); mensaje = 'Código copiado. Pégalo en un mensaje.';
    } catch (e) { if (e.name === 'AbortError') return; console.warn(e.name); mensaje = 'No se ha podido enviar el código. Prueba otra vez.'; }
    $('contenido').scrollTop = 0; pintar();
  }
  function traerCodigo() {
    const n = Estancia.traer($('codigo-estancia').value);
    mensaje = n === null ? 'Ese código no vale. Copia el mensaje entero y pégalo otra vez.' : n ? `Añadida${n > 1 ? 's' : ''}: ${n}. Ya puedes borrar el mensaje.` : 'Ya lo tenías todo en este móvil.';
    if (n !== null) { traer = false; $('codigo-estancia').value = ''; }
    $('contenido').scrollTop = 0; pintar();
  }
  const vistaBorrar = () => [cabecera('candado', 'Borrar todos mis datos', 'De este móvil. No se puede deshacer'),
    el('p', { class: 'bloque' }, 'Se borran tus estancias, tus sitios guardados, tus viajes, tus búsquedas, tus ajustes y los avisos en el móvil. El mapa guardado sin conexión se queda: no dice nada de ti.'),
    el('div', { class: 'par' }, boton('Sí, borrar todo', borrarTodo, 'gordo claro rojo'), boton('No, dejarlo como está', () => { panel = null; pintar(); }))];
  async function borrarTodo() {
    avisa.si = false; Estancia.borrarTodo();
    try {
      const s = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
      // Si no hay conexión, el servicio de avisos olvida este móvil al primer aviso que no llegue.
      if (s) { const e = s.endpoint; await s.unsubscribe(); await Promise.race([servicio({ que: 'borrar', e }), new Promise((ok) => setTimeout(ok, 4000))]); }
    } catch (e) { console.warn(e); }
    Estancia.borrarTodo();
    location.replace(location.pathname);
  }
  // De noche, lo primero para volver es que te lleven.
  function volverEnCoche() {
    const de = posicion ? [posicion.lat, posicion.lon] : pais().centro, cerca = Rutas.metrosEntre(de, pais().centro) < 12000, fuera = { class: 'gordo claro', target: '_blank', rel: 'noopener' };
    return el('div', { class: 'par' }, el('a', { ...fuera, class: 'gordo', href: uberA() }, icono('coche'), 'Pedir Uber hasta aquí'),
      enMallorca() ? (cerca ? el('a', { class: 'gordo claro', href: 'tel:+34971401414' }, icono('coche'), 'Llamar a un taxi de Palma') : el('a', { ...fuera, href: 'https://www.tib.org/es/web/ctm/taxi' }, icono('coche'), 'Teléfonos de taxi de cada pueblo'))
        : cerca && el('a', { ...fuera, href: app('taxi141') || app('voyEnTaxi') }, icono('coche'), `Pedir un taxi (app ${app('taxi141') ? 'Taxi 141' : 'Voy en Taxi'})`));
  }

  // ---------- qué hacer y mi viaje ----------
  let hacer = { vista: '', rato: 'tarde', tipo: '', cuantos: 4, l: null, clave: '', dia: 0, par: null, anadir: null, haciendo: '', antes: null, punto: null, tramos: new Set(), borro: null };
  let eventos = [], apunte = null, pueblos = { uruguay: [], mallorca: [] };
  const RATOS = { hora: ['1 hora', 0, 1400], tarde: ['2-3 horas', 0, 3600], dia: ['Todo el día', 4000, 75000] }; // metros en línea recta
  const GUSTOS = { playa: 'Playa', comer: 'Comer', paseo: 'Paseos', museo: 'Museos', historia: 'Historia', naturaleza: 'Naturaleza', faro: 'Miradores', noche: 'Salir de noche', raro: 'Poco conocidos' };
  const RITMOS = { tranquilo: 'Tranquilo', normal: 'Normal', tope: 'A tope' };
  const pausa = () => new Promise((ok) => setTimeout(ok));
  const elige = (nombre, ops, puesto, poner, clase = 'saltos elige') => el('div', { class: clase, role: 'group', 'aria-label': nombre }, Object.entries(ops).map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(puesto(k)), onclick: () => { poner(k); pintar(); } }, t)));
  const enGoogle = (texto) => 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: texto });
  const hoyEn = (k) => new Intl.DateTimeFormat('en-CA', { timeZone: TIERRAS[k].tz }).format(new Date());
  const sumaDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const conDias = (n) => (n === 1 ? '1 día' : `${n} días`);
  const diaCorto = (iso, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(iso + 'T12:00:00Z').toLocaleDateString('es', { ...o, timeZone: 'UTC' });
  // De una hora de allí al instante, y si entonces es de noche.
  function instante(iso, h, k) {
    const t = Date.parse(`${iso}T${h}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TIERRAS[k].tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map((x) => [x.type, x.value]));
    return 2 * t - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  }
  const aEsaHora = (t, lat, lon) => (Sol.arriba(t, lat, lon) ? 'dia' : 'noche');
  const horaEn = (t, k) => new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', timeZone: TIERRAS[k].tz }).format(t);
  const tierraViaje = (v) => (v?.puntos.length ? tierraDe(v.puntos[0].lat, v.puntos[0].lon) : null) || tierra;
  const puntoDelDia = (v, i) => Plan.porPuntos(v).findIndex((x) => i >= x.i0 && i < x.i0 + x.d);
  const fechaDia = (v, c) => sumaDias(v.desde || hoyEn(tierraViaje(v)), c); // «c»: día del calendario. Sin fecha de llegada se cuenta desde hoy, y no se enseña
  const enCal = Plan.enCalendario; // de un hueco de «dias» a su día del calendario
  const conNoches = (n) => (n === 1 ? '1 noche' : `${n} noches`);

  function abrirHacer(vista) {
    const v = Plan.viaje;
    hacer = { ...hacer, vista: vista || (v?.puntos.length ? 'viaje' : 'cerca'), punto: null, anadir: null, par: null, cuantos: 4 };
    // Durante el viaje se abre por el día de hoy.
    if (hacer.vista === 'viaje' && v?.desde && !vista) { const i = Math.round((Date.parse(hoyEn(tierraViaje(v))) - Date.parse(v.desde)) / 864e5); const l = Plan.porPuntos(v), q = l.findLastIndex((x) => i >= x.desde && i < x.desde + x.d); if (q >= 0) { hacer.dia = l[q].i0 + i - l[q].desde; hacer.punto = q; } }
    if (hacer.vista === 'cerca') vigilar();
    if (destino) quitarDestino();
    abrirPanel('hacer');
    if (hacer.vista === 'viaje' && v) verDia();
  }
  // Dibuja en el mapa los sitios del día del viaje, con su número, y los guardados con una estrella.
  const capaPlan = L.layerGroup().addTo(mapa);
  let planPintado = '';
  const enViaje = () => hacer.vista === 'viaje' && (panel === 'marcar' || (['hacer', 'parada-viaje', 'compartir'].includes(panel) && !!Plan.viaje));
  const diaVisto = () => (enViaje() && panel !== 'marcar' && hacer.punto !== null && Plan.viaje.dias[hacer.dia]) || null;
  const situados = (d) => (d ? d.p.map((x, i) => ({ ...x, i })).filter((x) => x.lat !== undefined) : []);
  // En «Mi viaje», la línea que une los puntos; dentro de un punto, los sitios del día si ya hay alguno.
  function colocarPlan() {
    const llega = panel === 'recibido' && recibido ? recibido.puntos : null;
    const d = guia || llega ? [] : situados(diaVisto()), ruta = guia ? [] : llega ? llega : !enViaje() || d.length ? [] : panel === 'marcar' ? conMarca() : Plan.viaje.puntos;
    const l = d.length ? d : ruta.length ? ruta.map((x, i) => ({ ...x, i })) : guia || enViaje() || Estancia.oculta || sinVer.has('sitios') || mapa.getZoom() < DE_CERCA ? [] : Plan.guardados.filter((x) => x.lat !== undefined);
    const ahora = JSON.stringify([d.length, ruta.length, panel === 'marcar', hacer.punto, tema, l.map((x) => [x.n, x.lat, x.lon, x.i, x.noches])]);
    if (ahora === planPintado) return;
    planPintado = ahora; capaPlan.clearLayers();
    if (ruta.length > 1) for (const [color, weight] of [['#fff', 9], ['#1f6fd6', 5]]) L.polyline(ruta.map((x) => [x.lat, x.lon]), { color, weight, interactive: false, className: 'linea-viaje' }).addTo(capaPlan);
    for (const x of l) L.marker([x.lat, x.lon], { title: x.n, alt: x.n, zIndexOffset: 500 - (x.i || 0), icon: L.divIcon({ className: 'mio-pin' + (d.length || ruta.length ? ' num' : '') + (ruta.length && x.i === (panel === 'marcar' ? dedo.i ?? Plan.viaje?.puntos.length ?? 0 : hacer.punto) ? ' este' : ''), iconSize: [34, 34], html: d.length || ruta.length ? `<b>${x.i + 1}</b>${ruta.length ? `<small>${x.noches ? conNoches(x.noches) : 'de día'}</small>` : ''}` : '<svg class="i" aria-hidden="true"><use href="#i-sitios"/></svg>' }) })
      .on('click', () => { if (guia || llega) return; if (d.length) abrirParadaViaje(x.i); else if (ruta.length) abrirPunto(x.i); else abrirGuardado(x); }).addTo(capaPlan);
    acomodar();
  }
  mapa.on('zoomend', colocarPlan);
  function verDia() {
    const v = Plan.viaje;
    if (!v) return;
    if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    const d = situados(diaVisto()), x = hacer.punto === null ? null : v.puntos[hacer.punto];
    if (d.length) encuadrar(d.map((y) => [y.lat, y.lon]), 16);
    else if (x) encuadrar([[x.lat, x.lon]], 12);
    else if (v.puntos.length) encuadrar(v.puntos.map((y) => [y.lat, y.lon]), 11);
  }

  // Guardar y «ya he ido»: iguales en todas las fichas.
  // Debajo del botón principal, una sola fila con lo demás.
  const accion = (ic, t, f, x = {}) => el(x.href ? 'a' : 'button', { ...(x.href ? { target: x.href.startsWith('tel:') ? null : '_blank', rel: 'noopener' } : { type: 'button' }), onclick: f || null, ...x }, icono(ic), t);
  function botonesPlan(n, lat, lon, ...mas) {
    const x = { n, lat, lon }, uno = (k, si, no, ic) => { const p = Plan.esta(k, x); return accion(p ? 'ok' : ic, p ? si : no, () => { Plan.alternar(k, x); hacer.clave = ''; pintar(); }, { 'aria-pressed': String(p) }); };
    return el('div', { class: 'acciones' }, ...mas, uno('guardados', 'Guardado', 'Guardar', 'sitios'), uno('idos', 'Ya he ido', 'Ya he ido', 'historia'));
  }
  function abrirGuardado(x) {
    const s = sitios.find((y) => Plan.mismo(x, y));
    panel = null; mensaje = ''; siguiendo = false; cerrarCapas(); elegido = { ...(s ? { sitio: s } : { apunte: x }), lat: x.lat, lon: x.lon, vuelve: 'hacer' };
    abrirHoja(); pintar(); if (x.lat !== undefined) verConmigo(x.lat, x.lon);
  }
  function vistaApunte() {
    const x = elegido.apunte, hay = x.lat !== undefined, z = hay && zonaEn(x.lat, x.lon);
    return [cartel(clase(z), z ? `${mayus(nombreEn(z, x.lat, x.lon))}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos de la zona', x.n, recomienda(z), quitarElegido),
      hay && graves(z), hay && el('div', { class: 'par' }, boton('Ir aquí', () => irA({ nombre: x.n, lat: x.lat, lon: x.lon, parada: true }), 'gordo', 'lugar')), botonesPlan(x.n, x.lat, x.lon),
      hay && datosDe({ n: x.n, lat: x.lat, lon: x.lon }, false),
      z && nivel(z) >= 1 && bloque('Si vas', precauciones(z)), candado()];
  }
  // Poner nombre a un punto propio.
  function apuntar(lat, lon, n = '') { apunte = { lat, lon, n }; abrirPanel('apunte'); if (!n) $('nombre-apunte')?.focus(); }
  function vistaPonerNombre() {
    const cerrar = () => { apunte = null; panel = null; mensaje = ''; pintar(); };
    return [cabecera('sitios', 'Guardar este sitio', nombreDeZona(apunte.lat, apunte.lon), cerrar),
      el('div', { class: 'bloque' }, el('h3', {}, 'Cómo lo llamas'), el('input', { class: 'caja-texto', id: 'nombre-apunte', type: 'text', maxLength: 60, autocomplete: 'off', value: apunte.n, placeholder: 'Por ejemplo: heladería rica', 'aria-label': 'Nombre del sitio', oninput: (e) => { apunte.n = e.target.value; } })),
      candado(),
      el('div', { class: 'par' }, boton('Guardar', () => {
        const x = { n: apunte.n.trim(), lat: apunte.lat, lon: apunte.lon };
        if (!x.n) { mensaje = 'Falta el nombre.'; return pintar(); }
        if (!Plan.esta('guardados', x)) Plan.alternar('guardados', x);
        apunte = null; hacer.vista = 'guardados'; hacer.anadir = null; abrirPanel('hacer'); mensaje = `Guardado: ${x.n}.`; pintar();
      }, 'gordo', 'sitios'))];
  }
  const nombreDeZona = (la, lo) => { const z = zonaEn(la, lo); return z ? z.properties.nombre : 'Zona sin datos'; };

  // ---------- cerca, ahora ----------
  function desdeDonde() {
    if (posicion && tierraDe(posicion.lat, posicion.lon) === tierra) return { lat: posicion.lat, lon: posicion.lon, t: 'Cerca de ti, ahora' };
    const h = dondeDuermoHoy(), e = h && tierraDe(h.lat, h.lon) === tierra ? h : todasEstancias().find((x) => tierraDe(x.lat, x.lon) === tierra);
    if (e) return { lat: e.lat, lon: e.lon, t: 'Cerca de tu estancia' };
    return { lat: pais().centro[0], lon: pais().centro[1], t: `Cerca d${pais().deCentro}` };
  }
  // Las propuestas de la app: sin zonas rojas; de noche, solo lo que consta como abierto, y tampoco playas, parques ni caminos por zonas naranjas. Claude sí puede proponer cualquiera, avisando.
  async function proponer() {
    const o = desdeDonde(), noche = momento === 'noche', h = hacer, clave = [tierra, o.lat.toFixed(3), o.lon.toFixed(3), momento, h.rato, h.tipo, pais().redes.filter((r) => Rutas.redes[r]).length].join();
    if (clave === h.clave) return;
    h.clave = clave; h.l = null; h.sale = null; h.cuantos = 4;
    // De noche hacen falta los horarios: para no proponer un museo cerrado ni un bar que ya ha cerrado.
    if (noche) { await Promise.allSettled([cargarLocales(), Lugares.cargar(tierra)]); if (!locales[tierra]) cae('propuestas', 'No se han podido cargar los sitios abiertos de noche.', () => { h.clave = ''; if (panel === 'hacer' && h.vista === 'cerca') pintar(); }); if (h.clave !== clave) return; if (!h.tipo) { await proponerNoche(o, clave); if (h.clave !== clave) return; } }
    const [, min, max] = RATOS[h.rato], por = {};
    let l = sitios.map((s, i) => ({ s, i, d: Rutas.metrosEntre([o.lat, o.lon], [s.lat, s.lon]) }))
      .filter(({ s, d }) => tierraDe(s.lat, s.lon) === tierra && d >= min && d <= max && (!h.tipo || s.t === h.tipo) && nivel(s.zona) < (noche ? 2 : 3) && !(noche && ['playa', 'naturaleza', 'paseo', 'faro'].includes(s.t)) && !(noche && !estadoYa(s)?.abierto) && !Plan.esta('idos', s))
      .sort((a, b) => (h.rato === 'dia' ? a.i - b.i : a.d + a.i * 5 - b.d - b.i * 5));
    // Variado: los del mismo tipo se van alternando.
    if (!h.tipo) l = l.map((x) => ({ ...x, v: (por[x.s.t] = (por[x.s.t] || 0) + 1) })).sort((a, b) => Math.floor((a.v - 1) / 2) - Math.floor((b.v - 1) / 2));
    l = l.slice(0, 16);
    const r = [];
    for (const x of l) {
      const v = h.rato === 'dia' ? null : trazar(o, x.s), c = v && !v.fallo ? v[v.cual] : null;
      if (noche && c && c.malas.length) continue;
      r.push({ ...x, c, rodea: v?.distintos ? v.corto.malas.map((y) => y.z.properties.nombre) : [], m: c ? c.metros * (1 + 0.4 * nivel(x.s.zona)) + c.malas.length * 800 + x.i * 5 : x.d });
      await pausa();
      if (h.clave !== clave) return;
    }
    if (h.rato !== 'dia') r.sort((a, b) => a.m - b.m);
    h.l = r;
    if (panel === 'hacer' && h.vista === 'cerca') pintar();
  }
  // Cenar y tomar algo: con el horario por delante, sin zonas naranjas ni rojas, y con un camino que tampoco las cruce.
  async function proponerNoche(o, clave) {
    const max = Math.min(3600, RATOS[hacer.rato][2]), sale = {};
    for (const cat of [0, 2]) {
      const l = !locales[tierra] ? [] : losMasCerca(cat, [o.lat, o.lon], 150).filter(({ x, d }) => d <= max && !/^(Desayunos|Dulces)/.test(x.tipo) && nivel(zonaEn(x.lat, x.lon)) < 2).map((y) => ({ ...y, e: estadoYa(y.x) })).filter(({ e }) => !e || e.abierto).sort((a, b) => !!b.e - !!a.e || a.d - b.d);
      sale[cat] = [];
      for (const y of l.slice(0, 8)) {
        const v = trazar(o, y.x), c = v.fallo ? null : v[v.cual];
        if (c && !c.malas.length) sale[cat].push({ ...y, c });
        await pausa();
        if (hacer.clave !== clave) return;
        if (sale[cat].length === 3) break;
      }
    }
    hacer.sale = sale;
  }
  function bloqueNoche(cat, titulo) {
    const l = hacer.sale[cat], ic = CATS[cat][2];
    return el('div', { class: 'bloque' }, el('h3', {}, titulo),
      l.length ? l.map(({ x, c }) => { const z = zonaEn(x.lat, x.lon); return el('button', { type: 'button', class: 'fila', onclick: () => { abrirLocal(x); elegido.vuelve = 'hacer'; verConmigo(x.lat, x.lon); } }, el('span', { class: 'ficho', n: clase(z) }, icono(ic)), el('span', {}, el('b', {}, x.n), el('span', { class: 'menor' }, [x.tipo, `a ${tiempo(c.metros)} a pie`].filter(Boolean).join(' · ')), abiertoYa(x) || el('span', { class: 'menor' }, 'Horario: sin datos'), nivel(z) >= 1 && el('span', { class: 'aviso-corto' }, `${z.properties.nombre}: ${NOMBRE[nivel(z)].toLowerCase()}`))); })
        : el('p', {}, 'No te propongo ninguno: los que tengo cerca están cerrados, o en zona naranja o roja, o hay que cruzar una para llegar.'),
      boton('Ver todos', () => verLocales(cat), 'enlace'));
  }
  function porQue({ s, c, d, rodea }) {
    const l = [isla(s) ? `A ${metros(d)} en línea recta: hay que ir en barco.` : c ? (minutos(c.metros) > ANDAR_MAX ? `A ${metros(c.metros)}, mejor en bus.` : `A ${tiempo(c.metros)} a pie.`) : `A ${metros(d)} en línea recta: bus o coche.`];
    const cae = Sol.cambio(Date.now(), s.lat, s.lon);
    if (c?.malas.length) l.push(`El camino cruza ${lista(c.malas.slice(0, 2).map((x) => x.z.properties.nombre))}.`);
    else if (rodea.length) l.push(`El camino rodea ${lista([...new Set(rodea)].slice(0, 2))}.`);
    if (['playa', 'naturaleza', 'paseo', 'faro'].includes(s.t) && momento === 'dia' && cae - Date.now() < 5 * 36e5) l.push(`Mejor antes de las ${horaEn(cae, tierra)}, cuando anochece.`);
    if (momento === 'noche') { const e = estadoYa(s); if (e?.abierto) l.push(textoEstado(e, hoyEn(tierra)).filter(Boolean).join(', ') + '.'); }
    else if (s.t === 'museo' && !enlaces.sitios[s.n]?.nota) l.push('Mira el horario antes de ir.');
    return l.join(' ');
  }
  const filaSitio = (s, texto, alTocar, m) => { const z = s.lat === undefined ? null : zonaEn(s.lat, s.lon), n = clase(z, m), k = sitios.find((y) => Plan.mismo(s, y))?.t; return el('button', { type: 'button', class: 'fila', onclick: alTocar }, el('span', { class: 'ficho', n }, icono(k || 'sitios')), el('span', {}, el('b', {}, s.n), texto && el('span', { class: 'menor' }, texto), z && nivel(z, m) >= 1 && el('span', { class: 'aviso-corto' }, `${z.properties.nombre}: ${NOMBRE[nivel(z, m)].toLowerCase()}`))); };
  function proximos(desde, hasta) { return tierra === 'uruguay' || panel !== 'hacer' ? eventos.filter((e) => e.hasta >= desde && e.desde <= hasta) : []; }
  const cuandoEs = (e) => (e.desde === e.hasta ? diaCorto(e.desde) : `${diaCorto(e.desde)} y ${diaCorto(e.hasta)}`);
  const filaEvento = (e) => el('div', { class: 'fila suelta' }, el('span', { class: 'ficho', n: 'yo' }, icono('hora')), el('span', {}, el('b', {}, e.n), el('span', { class: 'menor' }, `${mayus(cuandoEs(e))}. ${e.lugar}.`), el('span', { class: 'menor' }, 'Horas y cortes: ', enlace(e.url, 'web de la Intendencia'), '.')));
  function vistaCerca() {
    const h = hacer, hoy = hoyEn(tierra), noche = momento === 'noche', deHoy = eventos.filter((e) => tierra === 'uruguay' && e.desde <= hoy && e.hasta >= hoy), ev = proximos(hoy, sumaDias(hoy, 14)).filter((e) => !noche || h.tipo || !deHoy.includes(e));
    proponer();
    const l = h.l, salir = noche && !h.tipo && h.sale;
    const pregunta = `Dime planes guays para ${{ hora: 'una hora', tarde: 'dos o tres horas', dia: 'todo el día' }[h.rato]}${h.tipo ? `, de ${TIPOS[h.tipo].toLowerCase()}` : ''}, cerca de donde estoy. También ideas tuyas.`;
    return [
      elige('Cuánto tiempo', Object.fromEntries(Object.entries(RATOS).map(([k, x]) => [k, x[0]])), (k) => h.rato === k, (k) => { h.rato = k; }),
      l && salir && [bloqueNoche(0, 'Cenar'), bloqueNoche(2, 'Tomar algo'), el('div', { class: 'bloque' }, el('h3', {}, 'Eventos de hoy'), deHoy.length ? deHoy.map(filaEvento) : el('p', {}, tierra === 'uruguay' ? 'Hoy no tengo ninguno apuntado.' : 'Sin datos de eventos en Mallorca.'))],
      !l ? el('p', { class: 'bloque' }, 'Buscando…') : l.length > 0 && el('div', { class: 'bloque' }, salir && el('h3', {}, 'Otros sitios'), l.slice(0, h.cuantos).map((x) => filaSitio(x.s, porQue(x), () => abrirGuardado(x.s)))),
      l && !l.length && !salir && el('p', { class: 'bloque' }, noche ? 'De noche solo te propongo sitios que sé que están abiertos, y nunca playas, parques, zonas rojas ni caminos por zonas naranjas. No me queda nada cerca: prueba con más tiempo, o pide ideas a Claude.' : 'No me queda nada de esto cerca. Prueba con más tiempo u otro tipo.'),
      l && l.length > h.cuantos && boton('Ver más ideas', () => { h.cuantos += 4; pintar(); }, 'enlace'),
      l && el('div', { class: 'bloque' }, el('h3', {}, 'Solo un tipo'), elige('Qué tipo', { '': 'De todo', ...TIPOS }, (k) => h.tipo === k, (k) => { h.tipo = k; cont.scrollTop = 0; }, 'saltos tira-elige')),
      el('div', { class: 'par' }, boton('Pedir ideas a Claude', () => Chat.abrir(pregunta), 'gordo', 'chispa'), !salir && boton('Dónde comer cerca', () => verLocales(0), 'gordo claro', 'plato')),
      ev.length > 0 && el('div', { class: 'bloque' }, el('h3', {}, 'Con fecha'), ev.map(filaEvento)),
      nota('Ordenado por lo que se tarda, la hora y los avisos de la zona. ' + (noche ? 'Los horarios son de OpenStreetMap: pueden haber cambiado.' : 'No sé si están abiertos.')),
    ];
  }

  // ---------- guardados ----------
  function vistaGuardados() {
    const l = Plan.guardados, i = hacer.anadir, meter = (x) => { ponerEnDia(i, { ...x, h: '12:00', mio: true }); hacer.anadir = null; hacer.vista = 'viaje'; hacer.dia = i; hacer.punto = puntoDelDia(Plan.viaje, i); pintar(); verDia(); };
    return [
      i !== null && el('p', { class: 'bloque' }, el('b', {}, `¿Qué añado al día ${enCal(Plan.viaje, i) + 1}?`), ' Toca uno o busca otro.'),
      el('div', { class: 'par' }, boton(i === null ? 'Añadir un sitio mío' : 'Buscar un sitio', () => abrirBusca('plan'), i === null && l.length ? 'gordo claro' : 'gordo', 'lupa')),
      l.length ? el('div', { class: 'bloque' }, l.map((x) => filaSitio(x, x.lat === undefined ? 'No sale en mi mapa' : nombreDeZona(x.lat, x.lon), () => (i === null ? abrirGuardado(x) : meter(x))))) : el('p', { class: 'bloque' }, 'Aún no has guardado nada. Toca «Guardar» en cualquier sitio, o busca uno tuyo.'),
      i === null && Plan.idos.length > 0 && el('details', {}, el('summary', {}, `Ya he ido (${Plan.idos.length})`), Plan.idos.map((x) => filaSitio(x, 'No te lo vuelvo a proponer', () => abrirGuardado(x)))),
      candado(), nota('Para llevarlo a otro móvil: menú, «Mi estancia», los tres puntos.'),
    ];
  }

  // ---------- mi viaje ----------
  const mesDe = (iso) => iso.slice(0, 7), fechaCorta = (iso, mes) => diaCorto(iso, { weekday: 'short', day: 'numeric', ...(mes ? { month: 'short' } : {}) }).replace(',', '');
  const fechasDe = (v, x) => {
    const a = x.desde, b = x.desde + x.noches;
    if (!v.desde) return x.noches ? `Días ${a + 1} ${x.noches === 1 ? 'y' : 'a'} ${b + 1} · ${conNoches(x.noches)}` : `Día ${a + 1} · solo el día`;
    const A = fechaDia(v, a), B = fechaDia(v, b);
    return x.noches ? `${fechaCorta(A, mesDe(A) !== mesDe(B))} – ${fechaCorta(B, true)} · ${conNoches(x.noches)}` : `${fechaCorta(A, true)} · solo el día`;
  };
  function vistaHacer() {
    const h = hacer, v = Plan.viaje, viajando = h.vista === 'viaje';
    if (h.punto !== null && !v?.puntos[h.punto]) h.punto = null;
    const x = viajando && v && h.punto !== null && Plan.porPuntos(v)[h.punto], n = v?.puntos.length || 0;
    const titulo = x ? x.n : viajando ? 'Mi viaje' : 'Qué hacer';
    const sub = x ? `Punto ${h.punto + 1} · ${mayus(fechasDe(v, x)).replace(/ · .*/, '')}` : viajando ? (n ? `${n === 1 ? '1 punto' : n + ' puntos'} · ${conDias(Plan.cuantos(v))}` : 'Tu ruta, punto a punto') : h.vista === 'guardados' ? 'Tus sitios' : desdeDonde().t;
    return [cabecera(viajando ? 'viaje' : 'sitios', titulo, sub, null, x ? () => opcionesPunto(h.punto) : viajando ? opcionesViaje : null),
      !x && elige('Qué ver', { cerca: 'Cerca, ahora', viaje: 'Mi viaje', guardados: 'Guardados' }, (k) => h.vista === k, (k) => { h.vista = k; if (k === 'cerca') vigilar(); h.anadir = null; h.punto = null; mensaje = ''; cont.scrollTop = 0; if (k === 'viaje' && v) setTimeout(verDia); }, 'pestanas'),
      h.haciendo && pensando(h.haciendo),
      ...(viajando ? (x ? vistaPunto(v, x) : vistaRuta()) : h.vista === 'guardados' ? vistaGuardados() : vistaCerca())];
  }
  // Mientras Claude piensa: se mueve y cuenta los segundos, para que se vea que sigue. Es siempre la misma pieza, para que no vuelva a empezar al repintar.
  const puntitos = () => el('span', { class: 'puntitos', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
  let piensa = null;
  function pensando(t) {
    if (!piensa) {
      const que = el('b', { role: 'status' }), cuanto = el('span', { class: 'menor' }), barra = el('i'), desde = Date.now();
      const late = () => {
        if (!hacer.haciendo) { clearInterval(piensa.reloj); piensa = null; return; }
        const s = Math.round((Date.now() - desde) / 1000);
        cuanto.textContent = s < 35 ? `${s} s · suele tardar unos 20. No salgas de la app.` : `${s} s · está tardando más de lo normal, pero sigue en ello.`;
        barra.style.width = `${Math.round(96 * (1 - Math.exp(-s / 11)))}%`;
      };
      piensa = { que, e: el('div', { class: 'pensando' }, el('span', { class: 'ficho', n: 'yo' }, icono('chispa')), el('div', {}, el('p', {}, que, puntitos()), cuanto), el('div', { class: 'avance', 'aria-hidden': 'true' }, barra)), reloj: setInterval(late, 500) };
      late();
    }
    if (piensa.que.textContent !== t) piensa.que.textContent = t;
    return piensa.e;
  }
  const viajeNuevo = () => ({ desde: '', puntos: [], gustos: [], ritmo: 'normal', dias: [] });
  function guardarViaje(v) { if (!Plan.ponerViaje(v)) mensaje = 'Este navegador no deja guardar datos (¿navegación privada?). Se perderá al cerrar la app.'; }
  function nuevoPunto(r) {
    const v = Plan.viaje || viajeNuevo(), n = r.nombre.replace(/ \(.*?\)$/, ''), ult = v.puntos[v.puntos.length - 1];
    hacer.vista = 'viaje'; hacer.punto = null; hacer.antes = null; mensaje = '';
    if (v.puntos.length && tierraDe(r.lat, r.lon) !== tierraViaje(v)) mensaje = `Este viaje es por ${TIERRAS[tierraViaje(v)].nombre}. Para otro sitio, empieza otro en «Mis viajes».`;
    else if (v.puntos.length >= Plan.MAX_PUNTOS) mensaje = `Caben ${Plan.MAX_PUNTOS} puntos como mucho.`;
    else if (ult && Plan.mismo(ult, { n, lat: r.lat, lon: r.lon })) mensaje = `${n} ya es tu último punto.`;
    else { const l = Plan.porPuntos(v); const cabe = Plan.cuantos(v) < Plan.MAX_DIAS; guardarViaje({ ...Plan.dePuntos(v, [...l, { n, lat: r.lat, lon: r.lon, noches: cabe ? 1 : 0, o: cabe ? 0 : Plan.MAX_DIAS, dias: [] }]) }); hacer.abre = l.length; }
    panel = 'hacer'; elegido = null; abrirHoja(); pintar(); verDia();
    if (!mensaje) $('ruta-fin')?.scrollIntoView({ block: 'nearest' });
  }
  // ---------- poner un punto con el dedo ----------
  let dedo = null; // {i: qué punto se mueve, o null si es nuevo; n: nombre; suyo: si el nombre lo ha puesto la persona; lat, lon}
  const conMarca = () => { const l = (Plan.viaje?.puntos || []).slice(), x = { n: dedo.n, lat: dedo.lat, lon: dedo.lon, noches: l[dedo.i]?.noches ?? 1 }; if (dedo.lat !== undefined) dedo.i === null ? l.push(x) : (l[dedo.i] = x); return l; };
  function marcar(m) {
    const v = Plan.viaje; dedo = { i: null, n: '', suyo: !!m.n, ...m };
    hacer.vista = 'viaje'; abrirPanel('marcar');
    if (v?.puntos.length && tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    if (dedo.lat !== undefined) encuadrar([[dedo.lat, dedo.lon]], 16);
    else encuadrar(v?.puntos.length ? v.puntos.map((x) => [x.lat, x.lon]) : pais().entera, 11);
  }
  function marcarEn(lat, lon) {
    const v = Plan.viaje, k = tierraDe(lat, lon), otros = (v?.puntos.length || 0) - (dedo.i === null ? 0 : 1);
    if (!k || (otros > 0 && k !== tierraViaje(v))) { mensaje = `Ese punto está fuera de ${otros > 0 ? TIERRAS[tierraViaje(v)].nombre : 'Uruguay y Mallorca'}.`; return pintar(); }
    dedo.lat = lat; dedo.lon = lon; mensaje = '';
    if (!dedo.suyo) dedo.n = cercaDe(lat, lon, zonaEn(lat, lon));
    pintar();
    // De lejos el dedo no atina: se acerca para poder afinar.
    const z = mapa.getZoom();
    if (z < 14) encuadrar([[lat, lon]], Math.min(15, z + 4));
  }
  function vistaMarcar() {
    const m = dedo, hay = m.lat !== undefined, z = hay && zonaEn(m.lat, m.lon), nuevo = m.i === null;
    const salir = () => { hacer.punto = m.i; dedo = null; panel = 'hacer'; mensaje = ''; cont.scrollTop = 0; pintar(); verDia(); };
    const guardar = () => {
      const n = m.n.replace(/\s+/g, ' ').trim() || cercaDe(m.lat, m.lon, z);
      if (nuevo) { dedo = null; return nuevoPunto({ nombre: n, lat: m.lat, lon: m.lon }); }
      const v = Plan.viaje, l = Plan.porPuntos(v); l[m.i] = { ...l[m.i], n, lat: m.lat, lon: m.lon };
      guardarViaje(Plan.dePuntos(v, l)); salir(); mensaje = 'Punto movido.'; pintar();
    };
    return [cabecera('lugar', nuevo ? 'Nuevo punto' : `Mover el punto ${m.i + 1}`, hay ? '¿Es aquí? Si no, toca el sitio bueno.' : 'Toca el mapa donde está', salir),
      !hay && el('p', { class: 'bloque' }, 'Mueve el mapa, acércalo con dos dedos y toca el sitio.'),
      hay && el('div', { class: 'par' }, boton(nuevo ? 'Añadir aquí' : 'Guardar aquí', guardar, 'gordo', 'ok')),
      hay && el('div', { class: 'bloque' }, el('h3', {}, 'Cómo se llama'), el('input', { class: 'caja-texto', id: 'nombre-marca', type: 'text', maxLength: 60, autocomplete: 'off', value: m.n, 'aria-label': 'Nombre del punto', oninput: (e) => { m.n = e.target.value; m.suyo = !!m.n.trim(); } })),
      hay && el('p', { class: 'cerca', style: 'margin-top:12px' }, el('i', { n: clase(z) }), el('span', {}, el('b', {}, z ? `${z.properties.nombre}: ` : ''), `${NOMBRE[clase(z)]}.`)),
      nuevo && el('div', { class: 'par' }, boton('Buscar por nombre', () => abrirBusca('punto'), 'gordo claro', 'lupa')), candado()];
  }
  // Para añadirlo desde el mapa, cuando ya se está preparando un viaje.
  const alViaje = (n, lat, lon) => (Plan.viaje?.puntos.length || hacer.vista === 'viaje') && accion('viaje', 'A mi viaje', () => nuevoPunto({ nombre: n, lat, lon }), { 'aria-label': 'Añadir a mi viaje' });
  function cercaDe(lat, lon, z) {
    if (z && z.properties.nombre !== 'Palma (otras zonas)') return z.properties.nombre;
    const p = (pueblos[tierraDe(lat, lon)] || []).map((x) => [x[0], Rutas.metrosEntre([lat, lon], [x[1], x[2]])]).sort((a, b) => a[1] - b[1])[0];
    return p ? (p[1] < 2000 ? p[0] : `Cerca de ${p[0]}`) : 'Punto en el mapa';
  }
  // Cambia un punto entero. Quitar noches no borra lo apuntado: pasa al último día que queda.
  function cambiarPunto(i, f) {
    const v = Plan.viaje, l = Plan.porPuntos(v), x = l[i], y = { ...x, ...f }, j = hacer.punto === i ? hacer.dia - x.i0 : 0, n = y.noches + 1, dias = x.dias.slice(0, n), sobran = x.dias.slice(n).flatMap((d) => d.p);
    mensaje = '';
    if (sobran.length && dias[n - 1].p.length + sobran.length > 12) { mensaje = `Antes quita algo de lo que tienes apuntado en ${x.n}: no cabe todo en un día.`; return pintar(); }
    if (sobran.length) dias[n - 1] = { ...dias[n - 1], p: [...dias[n - 1].p, ...sobran].sort((a, b) => a.h.localeCompare(b.h)) };
    l[i] = { ...y, dias };
    // Las excursiones del día que se sale de aquí siguen siendo ese día aunque cambien las noches.
    if (x.noches && y.noches) for (let q = i + 1; q < l.length && !l[q].noches; q++) if (l[q].o === x.noches) l[q] = { ...l[q], o: y.noches };
    const w = Plan.dePuntos(v, l);
    if (Plan.cuantos(w) > Plan.MAX_DIAS) { mensaje = `Caben ${Plan.MAX_DIAS} días como mucho.`; return pintar(); }
    hacer.antes = null; guardarViaje(w);
    if (hacer.punto !== null) { const z = Plan.porPuntos(Plan.viaje)[hacer.punto]; if (hacer.punto === i) hacer.dia = z.i0 + Math.min(j, z.d - 1); }
    pintar();
  }
  // Días o noches en fila: se elige de un toque.
  const enFila = (que, l, vale, poner) => el('div', { class: 'cuantos' }, el('h4', {}, que), el('div', { class: 'saltos fila-dias', role: 'group', 'aria-label': que }, l.map(([k, t, largo]) => el('button', { type: 'button', 'aria-pressed': String(k === vale), 'aria-label': largo || null, onclick: () => { if (k !== vale) poner(k); } }, t))));
  // Lo que haces en un punto, en corto: al tocarlo se abren las opciones.
  const pastilla = (x, i) => el('button', { type: 'button', class: 'pastilla', 'aria-expanded': String(hacer.abre === i), 'aria-label': `${x.noches ? conNoches(x.noches) : 'Solo el día'} en ${x.n}. Cambiar`, onclick: () => { hacer.abre = hacer.abre === i ? null : i; mensaje = ''; pintar(); } }, icono(x.noches ? 'luna' : 'sol'), x.noches ? conNoches(x.noches) : 'De día');
  // Dormir allí y cuántas noches, o solo pasar el día y cuál.
  function estar(v, x, i) {
    const l = Plan.porPuntos(v), dia = (c) => [v.desde ? mayus(diaCorto(fechaDia(v, c), { weekday: 'short', day: 'numeric' }).replace(',', '')) : `Día ${c + 1}`, v.desde ? mayus(diaCorto(fechaDia(v, c), { weekday: 'long', day: 'numeric', month: 'long' })) : null], sinBase = !x.noches ? !x.base : !l.slice(0, i).some((y) => y.noches);
    // Al pasar de dormir a pasar el día, cae el mismo día que el punto anterior: lo normal en una excursión.
    const soloDia = () => { const a = l[i - 1], q = a && l.slice(0, i).findLast((y) => y.noches); cambiarPunto(i, { noches: 0, o: a ? a.desde + a.noches - (q ? q.desde : 0) : 0 }); };
    const serie = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, j) => a + j), ultimo = Math.min(Plan.MAX_DIAS - 1, Math.max(Plan.cuantos(v) + 1, x.desde + 2));
    const min = x.noches && sinBase ? Math.max(0, ...l.slice(0, i).map((y) => y.desde)) : 0;
    return el('div', { class: 'estar', 'data-quieto': '' },
      el('div', { class: 'saltos elige', role: 'group', 'aria-label': `Qué haces en ${x.n}` },
        el('button', { type: 'button', 'aria-pressed': String(x.noches > 0), onclick: () => { if (!x.noches) cambiarPunto(i, { noches: 1, o: x.base ? 0 : x.desde }); } }, icono('luna'), 'Duermo aquí'),
        el('button', { type: 'button', 'aria-pressed': String(!x.noches), onclick: () => { if (x.noches) soloDia(); } }, icono('sol'), 'Solo el día')),
      boton('Cambiar fechas', () => abrirFechas(i), 'gordo claro', 'hora'),
      x.noches ? enFila('Cuántas noches', serie(1, Math.min(Plan.MAX_DIAS - 1, Math.max(10, x.noches + 3))).map((k) => [k, String(k), conNoches(k)]), x.noches, (k) => cambiarPunto(i, { noches: k })) : null,
      i > 0 && !x.noches ? enFila('Qué día vas', serie(0, x.base ? x.base.noches : ultimo).map((k) => [k, ...dia((x.base ? x.base.desde : 0) + k)]), x.o, (k) => cambiarPunto(i, { o: k })) : null,
      i > 0 && x.noches && sinBase ? enFila('Qué día llegas', serie(min, ultimo).map((k) => [k, ...dia(k)]), x.desde, (k) => cambiarPunto(i, { o: k })) : null,
      !hacer.nombra && el('button', { type: 'button', class: 'enlace renombra', onclick: () => nombrar(i) }, icono('lapiz'), 'Cambiar nombre'));
  }
  // ---------- mover las tarjetas: se cogen y se sueltan en otro día ----------
  function tableroDe(q) {
    const v = Plan.viaje, l = Plan.porPuntos(v), x = l[q], T = Plan.tablero(v), suyos = new Set([q]);
    if (x.noches) for (let i = q + 1; i < l.length && !l[i].noches; i++) suyos.add(i); // sus excursiones van con ella
    const f = T.filter((t) => t.q === undefined || !suyos.has(t.q)), sitio = T.slice(0, T.findIndex((t) => t.q === q)).filter((t) => t.q === undefined || !suyos.has(t.q)).length;
    const en = (g) => Plan.mover(v, q, f.slice(0, g).findLast((t) => t.q === undefined).c, f.slice(0, g).filter((t) => t.q !== undefined).map((t) => t.q));
    return { v, l, x, f, sitio, con: suyos.size - 1, en };
  }
  function soltarTarjeta(q, g) {
    const { v, x, en } = tableroDe(q), r = en(g);
    hacer.abre = null;
    if (Plan.cuantos(r.v) > Plan.MAX_DIAS) mensaje = `Caben ${Plan.MAX_DIAS} días como mucho.`;
    else { guardarViaje(r.v); hacer.antes = v; mensaje = `${x.n}: ahora ${fechasDe(Plan.viaje, Plan.porPuntos(Plan.viaje)[r.q])}.`; if (hacer.punto !== null) { hacer.punto = r.q; hacer.dia = Plan.porPuntos(Plan.viaje)[r.q].i0; } }
    pintar();
  }
  // Lo mismo sin arrastrar: el puesto siguiente en el que cambia algo.
  function otroPuesto(q, a) {
    const { l, x, f, sitio, en } = tableroDe(q), pinta = (w) => Plan.porPuntos(w).map((y) => `${y.n}${y.desde}`).join('|'), ya = l.map((y) => `${y.n}${y.desde}`).join('|');
    for (let g = sitio + a; g >= 1 && g <= f.length; g += a) { const w = en(g).v; if (pinta(w) !== ya && Plan.porPuntos(w).find((y) => y.n === x.n)) return g; }
    return null;
  }
  const mirarTablero = () => { hacer.abre = null; hacer.nombra = null; tira = null; };
  Tarjetas.montar($('contenido'), {
    alCoger: () => mirarTablero(), alDejar: () => pintar(), soltar: soltarTarjeta,
    datos(q) {
      if (hacer.haciendo || !Plan.viaje?.puntos[q]) return null;
      const { v, l, x, f, sitio, con, en } = tableroDe(q), dia = (c) => (v.desde ? mayus(diaCorto(fechaDia(v, c), { weekday: 'long', day: 'numeric', month: 'short' })) : `Día ${c + 1}`);
      const lleva = con ? `, con ${con === 1 ? 'su excursión' : `sus ${con} excursiones`}` : '';
      return { titulo: 'Suéltala en el día que quieras', nombre: x.n, detalle: mayus(fechasDe(v, x)) + lleva, con: lleva, sitio,
        filas: f.map((t) => (t.q === undefined ? { dia: true, t: dia(t.c), s: l.filter((y) => y !== x && y.noches && t.c > y.desde && t.c <= y.desde + y.noches).map((y) => `en ${y.n}`).join(' y ') } : { t: l[t.q].n, s: l[t.q].noches ? conNoches(l[t.q].noches) : 'Solo el día' })),
        en: (g) => { const r = en(g); return mayus(fechasDe(r.v, Plan.porPuntos(r.v)[r.q])); } };
    },
  });
  function quitarPunto(q) {
    const v = Plan.viaje, l = Plan.porPuntos(v), [x] = l.splice(q, 1);
    guardarViaje(Plan.dePuntos(v, l)); hacer.punto = null; hacer.abre = null; hacer.antes = v; mensaje = `${x.n} ya no está en tu ruta.`; cont.scrollTop = 0; pintar(); verDia();
  }
  // Cambiar el nombre de un punto, ahí mismo. Vacío: vuelve el de verdad.
  const claveNombre = (x, q) => [q, x.n, x.lat, x.lon].join();
  function nombrar(q) { const x = Plan.viaje.puntos[q]; hacer.nombra = { k: claveNombre(x, q), t: x.n }; mensaje = ''; pintar(); const c = $('nombre-punto'); c?.focus(); c?.select(); c?.scrollIntoView({ block: 'nearest' }); }
  function editaNombre(x, q) {
    const h = hacer.nombra;
    if (!h || h.k !== claveNombre(x, q)) return null;
    const real = nombreReal(x), fuera = () => { hacer.nombra = null; pintar(); };
    const guardar = () => {
      const v = Plan.viaje, l = Plan.porPuntos(v), n = h.t.replace(/\s+/g, ' ').trim() || real;
      hacer.nombra = null;
      if (n !== x.n) { l[q] = { ...l[q], n }; guardarViaje(Plan.dePuntos(v, l)); }
      pintar();
    };
    return el('div', { class: 'nombra', 'data-quieto': '' }, el('input', { class: 'caja-texto', id: 'nombre-punto', type: 'text', maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', value: h.t, placeholder: real, 'aria-label': `Nombre del punto ${q + 1}`, oninput: (e) => { h.t = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') fuera(); } }),
      el('div', { class: 'par dos' }, boton('Cancelar', fuera, 'gordo claro'), boton('Guardar', guardar)));
  }
  function opcionesPunto(q) {
    const x = Plan.viaje.puntos[q];
    return [{ ic: 'hora', t: 'Cambiar fechas', s: 'Los demás se recolocan solos', f: () => abrirFechas(q) }, { ic: 'lapiz', t: 'Cambiar nombre', f: () => nombrar(q) },
      { ic: 'lugar', t: 'Corregirlo en el mapa', s: 'Si no cae donde es', f: () => marcar({ i: q, n: x.n, lat: x.lat, lon: x.lon }) }, { ic: 'cerrar', t: 'Quitar de mi ruta', rojo: true, f: () => quitarPunto(q) }];
  }
  // Cambiar las fechas de un punto. Antes de guardar se ve cómo queda el viaje entero.
  function abrirFechas(q) {
    const v = Plan.viaje, l = Plan.porPuntos(v), x = l[q], m = $('mas'), hoy = hoyEn(tierraViaje(v)), dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
    // Sin fecha de llegada, la primera que se pone vale para todo el viaje.
    let base = v.desde, a = base ? sumaDias(base, x.desde) : '', b = base ? sumaDias(base, x.desde + x.noches) : '', r = null;
    const campo = (id, t, poner) => { const i = el('input', { class: 'caja-texto', type: 'date', id, onchange: (e) => { if (/^20\d\d-\d\d-\d\d$/.test(e.target.value)) poner(e.target.value); ver(); } }); return [el('label', { for: id }, el('span', {}, t), i), i]; };
    const [ca, ia] = campo('fecha-llegas', 'Llegas', (f) => { const n = a ? dias(a, b) : x.noches; a = f; b = sumaDias(f, n); base ||= sumaDias(f, -x.desde); });
    const [cb, ib] = campo('fecha-vas', 'Te vas', (f) => { if (!a) { a = sumaDias(f, -x.noches); base = sumaDias(a, -x.desde); } b = f; if (b < a) a = b; });
    const cuanto = el('p', { class: 'fechas-cuanto', role: 'status' }), queda = el('ol', { class: 'fechas-queda' }), ok = boton('Guardar', () => {
      m.close(); hacer.abre = null; guardarViaje(r.v); hacer.antes = v; mensaje = `${x.n}: ahora ${fechasDe(Plan.viaje, Plan.porPuntos(Plan.viaje)[r.q])}.`;
      if (hacer.punto !== null) { hacer.punto = r.q; hacer.dia = Plan.porPuntos(Plan.viaje)[r.q].i0; }
      pintar(); verDia();
    }, 'gordo');
    function ver() {
      ia.value = a; ib.value = b; ib.min = a;
      r = a ? Plan.fechas({ ...v, desde: base }, q, dias(base, a), dias(base, b)) : null;
      const n = a ? dias(a, b) : x.noches, nuevos = r?.v && Plan.porPuntos(r.v), bien = nuevos?.[r.q], justo = bien && sumaDias(r.v.desde, bien.desde) === a && bien.noches === n;
      ok.disabled = !r?.v || (v.desde === r.v.desde && JSON.stringify(v.puntos) === JSON.stringify(r.v.puntos));
      cuanto.textContent = !a ? 'Pon el día y se ponen las fechas de todo el viaje.' : r.fallo || `${n ? conNoches(n) : 'Solo el día'}${justo ? '' : `. Ese día ya no estás de viaje: queda en el ${diaCorto(sumaDias(r.v.desde, bien.desde))}`}${a < hoy ? '. Ojo: es una fecha pasada' : ''}.`;
      // Los puntos no llevan número propio: se reconocen por nombre, sitio y vez que salen.
      const clave = (p, i, t) => `${p.n}|${p.lat}|${p.lon}|${t.slice(0, i).filter((y) => y.n === p.n && y.lat === p.lat).length}`, antes = new Map(l.map((p, i) => [clave(p, i, l), p]));
      queda.replaceChildren(...(nuevos || []).map((p, i) => {
        const o = antes.get(clave(p, i, nuevos)), otras = i !== r.q && o && o.noches !== p.noches;
        return el('li', { class: i === r.q ? 'este' : '' }, el('b', {}, p.n), el('span', {}, fechasDe(r.v, p)), otras && el('span', { class: 'cambia' }, `Pasa de ${conNoches(o.noches)} a ${p.noches}, para que cuadre`));
      }));
    }
    $('mas-titulo').textContent = 'Fechas de ' + x.n;
    $('mas-cuerpo').replaceChildren(el('div', { class: 'cambia-fechas' }, el('div', { class: 'fechas-dos' }, ca, cb), cuanto, el('h3', {}, 'Así queda tu viaje'), queda, ok));
    ver(); m.showModal();
  }
  // Los otros puntos que caen el mismo día. Al que se llega o del que se sale también cuenta.
  const mismoDia = (v, c, q) => Plan.porPuntos(v).filter((y, i) => i !== q && c >= y.desde && c <= y.desde + y.noches);
  function conQuien(v, x, q) {
    if (x.noches) return '';
    const l = mismoDia(v, x.desde, q), ex = l.filter((y) => !y.noches).map((y) => y.n), base = l.find((y) => y.noches);
    return ex.length ? `Mismo día que ${ex.join(' y ')}` : base ? `Mismo día que estás en ${base.n}` : '';
  }
  function abrirPunto(i) { const v = Plan.viaje; hacer.vista = 'viaje'; hacer.punto = i; hacer.dia = Plan.porPuntos(v)[i].i0; hacer.antes = null; hacer.abre = null; hacer.nombra = null; panel = 'hacer'; mensaje = ''; abrirHoja(); pintar(); verDia(); }
  // Las paradas de bus entre ciudades que tocan para ir de un punto a otro.
  function paradasLargas(a, b) {
    const en = (x) => zonaEn(x.lat, x.lon)?.properties.region === 'montevideo', mvd = { i: Transporte.lugar('Montevideo'), d: 0, nombre: 'Montevideo' };
    const o = en(a) ? mvd : Transporte.paradaPara(a.lat, a.lon, en(b) ? mvd.i : Transporte.paradaPara(b.lat, b.lon)?.i, true), d = o && (en(b) ? mvd : Transporte.paradaPara(b.lat, b.lon, o.i, false));
    if (!o || !d) return { fallo: 'No tengo ninguna parada de bus con horario cerca de uno de los dos puntos.' };
    return o.i === d.i ? { fallo: `${a.n} y ${b.n} comparten la misma parada de bus: están muy cerca.` } : { o, d };
  }
  // Cómo ir de un punto al siguiente, el día que toca.
  async function irDePunto(v, i) {
    const [a, b] = Plan.porPuntos(v).slice(i, i + 2), k = tierraViaje(v), hoy = hoyEn(k), f = diaDelTramo(v, b);
    const enMvd = (x) => zonaEn(x.lat, x.lon)?.properties.region === 'montevideo';
    if (tierra !== k) ponerTierra(k);
    if (k === 'mallorca' || (enMvd(a) && enMvd(b))) {
      quiere = 'bus'; origen = { nombre: a.n, real: nombreReal(a), lat: a.lat, lon: a.lon }; // a Uber, el nombre real y no el que le haya puesto la persona
      if (f !== hoy) cuando = { fecha: f, min: 600 };
      irA({ nombre: b.n, lat: b.lat, lon: b.lon, parada: true }); destino.deViaje = true; destino.real = nombreReal(b);
      return;
    }
    try { await Transporte.cargar('largos'); } catch { mensaje = 'No se han podido cargar los horarios. Comprueba la conexión.'; return pintar(); }
    const { o, d, fallo } = paradasLargas(a, b);
    if (fallo) { mensaje = fallo; cont.scrollTop = 0; return pintar(); }
    const ojo = (x, p) => (p.d > 3000 ? `La parada con horario más cercana a ${x.n} está a ${metros(p.d)}: ${p.nombre}.` : '');
    largo = { o: o.i, d: d.i, fecha: f, notao: ojo(a, o), notad: ojo(b, d), vuelve: true };
    abrirPanel('largos');
  }
  const rutaGoogle = (l) => { const p = l.map((x) => `${x.lat},${x.lon}`), medio = p.slice(1, -1).slice(0, 9); return 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', origin: p[0], destination: p[p.length - 1], ...(medio.length ? { waypoints: medio.join('|') } : {}), travelmode: 'driving' }); };
  // ---------- compartir el itinerario: un mensaje con un enlace que lo abre en Vigía. La persona lo ve antes y lo envía ella ----------
  const comparte = { fechas: false, planes: false, lista: false }; // por defecto, el enlace más corto
  // Los pueblos y sitios que trae la app: en el enlace van con una clave corta.
  const conocidos = () => [...pueblos.uruguay, ...pueblos.mallorca].map(([n, lat, lon]) => ({ n, lat, lon })).concat(sitios).map((x) => ({ n: x.n.replace(/ \(.*?\)$/, ''), lat: x.lat, lon: x.lon }));
  // «?v=1»: un móvil con una versión vieja guardada pide así la nueva, que es la que entiende el enlace.
  const enlaceDe = (v, que = comparte) => { const x = Enlace.hacer(v, conocidos(), que); return { url: `${location.origin}${location.pathname.replace(/index\.html$/, '')}?v=1#v=${x.t}`, cortado: x.cortado }; };
  function textoViaje(v) {
    const l = Plan.porPuntos(v), sin = comparte.fechas ? v : { ...v, desde: '' };
    const t = [`Mi viaje por ${TIERRAS[tierraViaje(v)].nombre}: ${nombreViaje(v)} (${conDias(Plan.cuantos(v))})`, '', 'Ábrelo en Vigía:', enlaceDe(v).url];
    if (!comparte.lista) return t.join('\n');
    l.forEach((x, i) => {
      t.push('', `${i + 1}. ${x.n}: ${fechasDe(sin, x)}`);
      if (comparte.planes) x.dias.forEach((d, j) => { if (d.p.length) t.push(`   ${comparte.fechas && v.desde ? mayus(diaCorto(fechaDia(v, x.desde + j))) : `Día ${x.desde + j + 1}`}`, ...d.p.map((s) => `   - ${s.h} ${s.n}`)); });
    });
    if (l.length > 1 && l.length < 12) t.push('', 'La ruta en Google Maps:', rutaGoogle(l));
    return t.join('\n');
  }
  function vistaCompartir() {
    const v = Plan.viaje, volver = () => { panel = 'hacer'; mensaje = ''; pintar(); }, t = textoViaje(v), planes = v.dias.some((d) => d.p.length), casilla = (k, n) => el('label', { class: 'casilla' }, el('input', { type: 'checkbox', checked: comparte[k], onchange: (e) => { comparte[k] = e.target.checked; mensaje = ''; pintar(); } }), n);
    const copiarlo = () => copiar(t, () => { mensaje = 'Copiado. Pégalo en un mensaje.'; cont.scrollTop = 0; pintar(); });
    const enviar = () => (navigator.share ? navigator.share({ text: t }).catch((e) => { if (e.name !== 'AbortError') copiarlo(); }) : copiarlo());
    return [cabecera('compartir', 'Compartir el viaje', 'Quien toque el enlace lo abre en Vigía', volver),
      el('div', { class: 'par dos' }, boton('Enviar', enviar, 'gordo', 'compartir'), boton('Copiar', copiarlo, 'gordo claro')),
      el('div', { class: 'bloque' }, v.desde && casilla('fechas', 'Incluir las fechas'), planes && casilla('planes', 'Incluir lo apuntado cada día (alarga el enlace)'), casilla('lista', 'Añadirlo también escrito')),
      planes && comparte.planes && enlaceDe(v).cortado && nota('Tienes mucho apuntado y no cabe en el enlace: ahí van solo los puntos. Si quieres enviarlo, marca «Añadirlo también escrito».'),
      el('div', { class: 'bloque' }, el('h3', {}, 'Esto es lo que recibe'), el('p', { class: 'mensaje-viaje' }, t.replace(/https?:\S+#v=\S+/, '(enlace que abre Vigía)').replace(/https:\/\/www\.google\S+/, '(enlace a la ruta)'))),
      nota('El enlace lleva dentro el viaje: quien lo tenga puede verlo. Dónde duermes y tus sitios guardados no van.')];
  }
  // ---------- un viaje que llega por enlace: se guarda solo. Si la persona ya tiene uno puesto, el suyo no se pisa ----------
  let recibido = null, llegado = null, pega = false; // «llegado»: el que se acaba de guardar solo, porque aún no había ninguno
  const MAL_ENLACE = 'Ese enlace no vale o está cortado. Pide que te lo envíen otra vez.';
  function recibirViaje(texto) {
    const v = Plan.deEnlace(texto, conocidos());
    document.querySelector('dialog[open]')?.close();
    if (!v || !tierraDe(v.puntos[0].lat, v.puntos[0].lon)) { if (panel !== 'viajes') { panel = null; elegido = null; } mensaje = MAL_ENLACE; abrirHoja(); cont.scrollTop = 0; return pintar(); }
    pega = false; cerrarCapas();
    const mio = Plan.viaje?.puntos.length > 0, puesto = mio && Plan.esIgual(Plan.viaje, v);
    if (!mio || puesto) {
      if (!puesto) { Plan.ponerViaje(v); llegado = Plan.viaje; }
      Object.assign(hacer, { vista: 'viaje', punto: null, abre: null, antes: null, nombra: null, dia: 0, tramos: new Set() }); recibido = null;
      abrirPanel('hacer'); cont.scrollTop = 0; mensaje = puesto ? 'Este viaje ya lo tienes.' : 'Viaje guardado en este móvil. Ya es tuyo: puedes cambiarlo.';
      if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
      pintar(); return verDia();
    }
    recibido = { ...v, guardado: Plan.sumarViaje(v) };
    abrirPanel('recibido'); cont.scrollTop = 0;
    if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    encuadrar(v.puntos.map((y) => [y.lat, y.lon]), 11);
  }
  function vistaRecibido() {
    const v = recibido, l = Plan.porPuntos(v), volver = () => { recibido = null; panel = null; mensaje = ''; pintar(); };
    const quedar = () => cambiarDeViaje(() => { Plan.abrirViaje(v.guardado); recibido = null; mensaje = 'Es el que ves ahora. El que tenías está en «Mis viajes».'; });
    return [cabecera('viaje', 'Te han pasado un viaje', `${l.length === 1 ? '1 punto' : l.length + ' puntos'} · ${conDias(Plan.cuantos(v))}`, volver),
      el('div', { class: 'par' }, v.guardado ? boton('Verlo ahora', quedar, 'gordo', 'viaje') : boton('Ir a «Mis viajes»', () => abrirPanel('viajes'), 'gordo', 'viaje')),
      el('ol', { class: 'ruta sola' }, l.map((x, i) => el('li', { class: 'tarjeta' }, el('span', { class: 'num', 'aria-hidden': 'true' }, i + 1), el('div', { class: 'cual' }, el('b', {}, x.n), el('span', { class: 'menor' }, mayus(fechasDe(v, x))),
        x.dias.map((d, j) => d.p.length > 0 && el('span', { class: 'menor' }, `${v.desde ? mayus(fechaCorta(fechaDia(v, x.desde + j))) : `Día ${x.desde + j + 1}`}: ${d.p.map((s) => s.n).join(', ')}`)))))),
      nota(v.guardado ? 'Ya está guardado en «Mis viajes». El que tenías sigue como estaba.' : `Tienes ${Plan.MAX_VIAJES} viajes y no caben más: este no está guardado. Borra alguno y vuelve a tocar el enlace.`), alIcono(v)];
  }
  // Safari y el icono del iPhone guardan cada uno lo suyo.
  function alIcono(v) {
    return !instalada && ESIPHONE && el('div', { class: 'bloque' }, el('h3', {}, '¿Tienes Vigía en la pantalla de inicio?'), el('p', { class: 'menor' }, 'En el iPhone, los enlaces se abren en Safari, y lo que guardas aquí no pasa al icono. Copia el enlace, abre Vigía desde el icono y pégalo en «Mi viaje», los tres puntos, «Tengo un enlace».'),
        el('div', { class: 'par' }, boton('Copiar el enlace', () => copiar(enlaceDe(v, { fechas: true, planes: true }).url, () => { mensaje = 'Copiado. Ahora ábrelo desde el icono.'; cont.scrollTop = 0; pintar(); }), 'gordo claro')));
  }
  const tengoEnlace = () => { pega = true; abrirPanel('viajes'); $('enlace-viaje')?.focus(); };
  function vistaRuta() {
    const v = Plan.viaje || viajeNuevo(), l = Plan.porPuntos(v), n = l.length;
    const anotado = (x) => { const c = x.dias.reduce((a, d) => a + d.p.length, 0); return c > 0 && el('span', { class: 'menor' }, c === 1 ? '1 sitio apuntado' : `${c} sitios apuntados`); };
    return [
      !n && el('p', { class: 'bloque' }, 'Añade los sitios a los que vas a ir. Los uno con una línea en el mapa y tú dices si duermes allí o solo pasas el día.'),
      n > 0 && el('div', { class: 'empieza' }, el('label', {}, el('span', {}, 'Empiezas'), el('input', { type: 'date', id: 'viaje-desde', value: v.desde, 'aria-label': 'Qué día empiezas el viaje', onchange: (e) => { guardarViaje({ ...Plan.viaje, desde: e.target.value }); pintar(); } })), el('p', {}, el('span', {}, 'Acabas'), el('b', {}, v.desde ? mayus(fechaCorta(fechaDia(v, Math.max(0, Plan.cuantos(v) - 1)), true)) : `Día ${Math.max(1, Plan.cuantos(v))}`))),
      n > 0 && el('ol', { class: 'ruta' }, l.map((x, i) => [
        el('li', { class: 'tarjeta', 'data-tarjeta': i }, el('span', { class: 'num', 'aria-hidden': 'true' }, i + 1),
          el('button', { type: 'button', class: 'cual', onclick: () => abrirPunto(i) }, el('b', {}, x.n), el('span', { class: 'menor' }, mayus(fechasDe(v, x)).replace(/ · .*/, '')), anotado(x)),
          pastilla(x, i),
          n > 1 && el('button', { type: 'button', class: 'mango', 'aria-label': `Mover ${x.n}`, onclick: () => abrirMas(x.n, opcionesPunto(i)), onkeydown: (e) => { const a = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!a) return; e.preventDefault(); const g = otroPuesto(i, a); if (g !== null) { soltarTarjeta(i, g); cont.querySelector(`[aria-label="Mover ${CSS.escape(x.n)}"]`)?.focus(); } } }, icono('mango')),
          filaDormir(x, i),
          conQuien(v, x, i) && hacer.abre === i && el('p', { class: 'menor junto' }, conQuien(v, x, i) + '.'),
          editaNombre(x, i), hacer.abre === i && estar(v, x, i)),
        i < n - 1 && entrePuntos(v, i),
      ])),
      hacer.antes && el('div', { class: 'par' }, boton('Dejarlo como estaba', () => { Plan.ponerViaje(hacer.antes); hacer.antes = null; hacer.abre = null; mensaje = ''; pintar(); verDia(); }, 'gordo claro', 'cambio')),
      el('div', { class: 'par', id: 'ruta-fin' }, boton(n ? 'Añadir otro punto' : 'Añadir el primer punto', () => { mensaje = ''; abrirBusca('punto'); }, 'gordo', 'lugar')),
      nota(n ? `Se guarda solo, en «Mis viajes». ${n > 1 ? 'Mantén pulsada una tarjeta y arrástrala para cambiarla de día. Tócala para apuntar qué ver.' : 'Toca la tarjeta para apuntar qué ver allí.'}` : 'También puedes tocar el mapa y darle a «Añadir a mi viaje».'),
      n > 0 && llegado && alIcono(v),
      !n && Plan.viajes.length > 0 && el('div', { class: 'par' }, boton('Mis viajes', () => abrirPanel('viajes'), 'gordo claro', 'viaje')),
    ];
  }
  // Los tres puntos de «Mi viaje».
  function opcionesViaje() {
    const v = Plan.viaje || viajeNuevo(), l = v.puntos, n = l.length;
    return [
      n > 0 && { ic: 'compartir', t: 'Compartir', s: 'Con un enlace que lo abre en Vigía', f: () => abrirPanel('compartir') },
      { ic: 'viaje', t: 'Mis viajes', s: Plan.viajes.length ? `${Plan.viajes.length} guardado${Plan.viajes.length === 1 ? '' : 's'} en este móvil` : 'Aún no tienes ninguno', f: () => abrirPanel('viajes') },
      { ic: 'enviar', t: 'Tengo un enlace', s: 'De un viaje que te han pasado', f: tengoEnlace },
      n > 0 && { ic: 'cerrar', t: 'Borrar el viaje', rojo: true, f: borrarViaje },
    ];
  }
  const recorridos = new Map(); // cómo se va de un sitio a otro: se calcula una vez
  const claveIr = (a, b, m) => [a.lat, a.lon, b.lat, b.lon, m, !!Rutas.redDe(a.lat, a.lon)].join();
  // Las paradas de un día con lo que calcula el móvil: si es de noche, el nivel de la zona y cómo se llega desde la anterior.
  function delDia(v, i) {
    const k = tierraViaje(v), iso = fechaDia(v, enCal(v, i)), l0 = Plan.porPuntos(v), q = puntoDelDia(v, i), base = l0[q].noches ? q : l0.slice(0, q).findLastIndex((x) => x.noches);
    // De donde se duerme en ese punto; si no se ha puesto, de una estancia que esté por allí.
    const casa = alojamientos().find((x) => x.q === base) || Estancia.lista.find((x) => Rutas.metrosEntre([x.lat, x.lon], [l0[q].lat, l0[q].lon]) < 40000);
    let antes = casa;
    const l = v.dias[i].p.map((x, j) => {
      const hay = x.lat !== undefined, m = aEsaHora(instante(iso, x.h, k), ...(hay ? [x.lat, x.lon] : TIERRAS[k].centro)), r = { x, j, m, z: hay ? zonaEn(x.lat, x.lon) : zonaPorNombre(x.z, k) || zonaPorNombre(x.n, k), de: antes, desdeCasa: antes === casa };
      if (hay) antes = x;
      return r;
    });
    return { l, casa, k, iso, ultimo: antes, cae: Sol.cambio(instante(iso, '12:00', k), ...TIERRAS[k].centro) };
  }
  async function calcularDia(v, i) {
    const { l, casa, ultimo } = delDia(v, i), pares = l.filter((r) => r.de && r.x.lat !== undefined).map((r) => [r.de, r.x, r.m]);
    if (casa && ultimo && ultimo !== casa) pares.push([ultimo, casa, 'noche']);
    let nuevo = false;
    for (const [a, b, m] of pares) {
      const c = claveIr(a, b, m);
      if (recorridos.has(c) || !Rutas.redDe(a.lat, a.lon)) continue;
      const t = trazar(a, b);
      recorridos.set(c, t.fallo === 'isla' ? { isla: true } : t.fallo ? { lejos: Rutas.metrosEntre([a.lat, a.lon], [b.lat, b.lon]) } : { metros: t[t.cual].metros });
      nuevo = true; await pausa();
    }
    if (nuevo && Plan.viaje === v && diaVisto()) pintar();
  }
  function comoLlega(a, b, m) {
    const r = a && b.lat !== undefined && recorridos.get(claveIr(a, b, m));
    return !r ? '' : r.isla ? 'hay que ir en barco' : r.lejos !== undefined ? `a ${metros(r.lejos)} en línea recta, en bus o coche` : minutos(r.metros) > ANDAR_MAX ? `a ${metros(r.metros)}, mejor en bus` : `a ${tiempo(r.metros)} a pie`;
  }
  function vistaPunto(v, x) {
    const h = hacer, q = h.punto, z = zonaEn(x.lat, x.lon), l = Plan.porPuntos(v);
    const todo = () => { h.punto = null; h.antes = null; h.abre = null; h.nombra = null; mensaje = ''; cont.scrollTop = 0; pintar(); verDia(); };
    const cabeza = [el('div', { class: 'vuelta-ruta' }, boton('Toda la ruta', todo, 'enlace hacia-atras', 'atras'), pastilla(x, q)), editaNombre(x, q), h.abre === q && estar(v, x, q), filaDormir(x, q), conQuien(v, x, q) && nota(conQuien(v, x, q) + '.'),
      CIUDADES.includes(puebloEn(x) || x.n) ? nota('Cada barrio tiene su aviso: míralo en el mapa, al acercarlo.') : el('p', { class: 'cerca' }, el('i', { n: clase(z) }), el('span', {}, el('b', {}, z ? `${z.properties.nombre}: ` : ''), `${NOMBRE[clase(z)]}.`))].filter(Boolean);
    const i = h.dia = Math.max(x.i0, Math.min(h.dia, x.i0 + x.d - 1)), d = v.dias[i], D = delDia(v, i), vacios = porLlenar(v, x, q).length;
    calcularDia(v, i);
    const ev = v.desde && z?.properties.region === 'montevideo' ? eventos.filter((e) => e.desde <= D.iso && e.hasta >= D.iso) : [], vuelta = D.casa && D.ultimo !== D.casa && comoLlega(D.ultimo, D.casa, 'noche');
    return [
      ...cabeza,
      x.d > 1 && el('div', { class: 'saltos dias', role: 'group', 'aria-label': 'Días' }, x.dias.map((_, j) => el('button', { type: 'button', 'aria-pressed': String(x.i0 + j === i), onclick: () => { h.dia = x.i0 + j; h.antes = null; mensaje = ''; pintar(); verDia(); } }, v.desde ? mayus(diaCorto(fechaDia(v, x.desde + j), { weekday: 'short', day: 'numeric' }).replace(',', '')) : `Día ${x.desde + j + 1}`))),
      ev.map(filaEvento),
      d.titulo && d.p.length > 0 && el('p', { class: 'menor' }, d.titulo),
      d.p.length ? el('ol', { class: 'plan-dia' }, D.l.map(({ x, j, m, z, de, desdeCasa }) => {
        const llega = comoLlega(de, x, m), ido = Plan.esta('idos', x), n = clase(z, m);
        return el('li', {}, el('button', { type: 'button', class: ido ? 'ido' : '', onclick: () => abrirParadaViaje(j) }, el('span', { class: 'h' }, x.h), el('span', {}, el('b', {}, x.n), x.por && el('span', { class: 'menor' }, x.por),
          el('span', { class: 'menor' }, [ido && 'Ya has ido', llega && mayus(llega) + (desdeCasa ? ' de tu estancia' : ''), x.idea && 'Idea de Claude', x.lat === undefined && 'no sale en mi mapa'].filter(Boolean).join(' · ')),
          nivel(z, m) >= 1 && el('span', { class: 'aviso-corto' }, `${z.properties.nombre}${m === 'noche' ? ', de noche' : ''}: ${NOMBRE[nivel(z, m)].toLowerCase()}`)), el('i', { n, role: 'img', 'aria-label': NOMBRE[n] })));
      }), D.casa && el('li', { class: 'vuelta' }, el('div', {}, el('span', { class: 'h' }, icono('casa')), el('span', {}, el('b', {}, 'Vuelta a tu estancia'), el('span', { class: 'menor' }, `${vuelta ? mayus(vuelta) + '. ' : ''}Anochece a las ${horaEn(D.cae, D.k)}: después, mejor en taxi.`))))) : h.haciendo ? el('div', { class: 'huecos', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')) : el('p', { class: 'bloque' }, (x.noches && i === x.i0 + x.noches ? 'Es el día que te vas. ' : '') + 'Está vacío: si quieres, apunta qué vas a ver.'),
      !D.casa && d.p.length > 0 && nota(`Anochece a las ${horaEn(D.cae, D.k)}.`),
      el('div', { class: 'par' }, boton('Añadir un sitio', () => { h.anadir = i; h.vista = 'guardados'; cont.scrollTop = 0; pintar(); }, d.p.length ? 'gordo claro' : 'gordo', 'sitios')),
      !h.haciendo && d.p.length > 0 && el('details', { class: 'ideas' }, el('summary', {}, 'Pedir a Claude que lo cambie'), el('div', { class: 'pide' }, el('input', { class: 'caja-texto', id: 'viaje-cambio', type: 'text', maxLength: 90, autocomplete: 'off', enterKeyHint: 'send', placeholder: 'Más playa, menos museos…', 'aria-label': 'Qué cambio de este día', onkeydown: (e) => { if (e.key === 'Enter') cambiarDia(i); } }), boton('Cambiar', () => cambiarDia(i), 'gordo', 'chispa'))),
      h.antes && !h.haciendo && el('div', { class: 'par' }, boton('Dejarlo como estaba', () => { Plan.ponerViaje(h.antes); h.antes = null; pintar(); verDia(); }, 'gordo claro', 'cambio')),
      !h.haciendo && vacios > 0 && el('details', { class: 'ideas', open: !!h.ideas, ontoggle: (e) => { h.ideas = e.target.open; } }, el('summary', {}, 'Que Claude me proponga planes'),
        el('h3', {}, 'Qué te gusta'), elige('Qué te gusta', GUSTOS, (k) => v.gustos.includes(k), (k) => Plan.ponerViaje({ ...v, gustos: v.gustos.includes(k) ? v.gustos.filter((y) => y !== k) : [...v.gustos, k] })),
        el('h3', {}, 'Ritmo'), elige('Ritmo', RITMOS, (k) => v.ritmo === k, (k) => Plan.ponerViaje({ ...v, ritmo: k })),
        el('div', { class: 'par' }, boton(vacios === 1 ? 'Llenar el día vacío' : `Llenar ${vacios} días vacíos`, () => { if (v.desde) return generar(); mensaje = 'Antes pon qué día empiezas, en «Toda la ruta»: así sabe la época y el día de la semana.'; cont.scrollTop = 0; pintar(); }, 'gordo', 'chispa')),
        nota('A Claude (por Netlify y Anthropic) le llegan el pueblo o la ciudad, cuántos días, en qué día de la semana caen, la época, tus gustos y una lista de sitios públicos de por allí. Ni las fechas, ni direcciones, ni dónde duermes, ni lo que has guardado.')),
      d.p.some((y) => !y.mio) && nota('Los horarios y los precios no los sé: míralo antes de ir. Las ideas de Claude son de memoria y puede equivocarse o proponerte algo que ya cerró.'),
    ];
  }
  // ---------- mis viajes: todos, guardados solos en este móvil ----------
  const nombreViaje = (v) => { const l = v.puntos.map((x) => x.n); return l.length < 3 ? l.join(' y ') : `${l[0]}, ${l[1]} y ${l.length - 2} más`; };
  // Pasar a otro viaje. El que estaba a la vista ya está en la lista.
  function cambiarDeViaje(f) {
    f(); panel = 'hacer'; hacer.vista = 'viaje'; hacer.abre = null; hacer.punto = null; hacer.dia = 0; hacer.antes = null; hacer.tramos = new Set(); cont.scrollTop = 0; pintar(); if (Plan.viaje?.puntos.length) verDia();
  }
  function vistaMisViajes() {
    const v = Plan.viaje || viajeNuevo(), l = Plan.viajes;
    return [cabecera('viaje', 'Mis viajes', 'Se guardan solos, en este móvil', () => { panel = 'hacer'; pega = false; mensaje = ''; pintar(); }),
      pega && el('div', { class: 'bloque' }, el('h3', {}, 'Pega el enlace'), el('div', { class: 'par', style: 'margin-top:6px' }, el('input', { class: 'caja-texto', id: 'enlace-viaje', type: 'text', autocomplete: 'off', placeholder: 'Pega aquí el mensaje o el enlace', 'aria-label': 'Enlace del viaje' }), boton('Ver el viaje', () => recibirViaje($('enlace-viaje').value), 'gordo', 'ok'))),
      l.length ? el('ul', { class: 'mis-viajes' }, l.map((x) => { const este = x.id === v.id; return el('li', {}, el('button', { type: 'button', class: 'cual', onclick: () => cambiarDeViaje(() => { Plan.abrirViaje(x.id); mensaje = ''; }) }, el('b', {}, nombreViaje(x)), el('span', { class: 'menor' }, [este && 'El que ves', `${x.puntos.length === 1 ? '1 punto' : x.puntos.length + ' puntos'} · ${conDias(Plan.cuantos(x))}`, x.desde && `desde el ${fechaCorta(x.desde, true)}`].filter(Boolean).join(' · '))),
        el('button', { type: 'button', class: 'papelera', 'aria-label': `Borrar ${nombreViaje(x)}${hacer.borro === x.id ? ', confirmar' : ''}`, onclick: () => { if (hacer.borro !== x.id) hacer.borro = x.id; else { Plan.quitarViaje(x.id); hacer.borro = null; } pintar(); } }, hacer.borro === x.id ? '¿Borrar?' : icono('cerrar'))); })) : el('p', { class: 'bloque' }, 'Aún no tienes ninguno.'),
      Plan.lleno ? nota(`Caben ${Plan.MAX_VIAJES} viajes. Para empezar otro, borra antes alguno.`) : el('div', { class: 'par' }, boton(l.length ? 'Empezar otro viaje' : 'Empezar un viaje', () => cambiarDeViaje(() => { Plan.ponerViaje(viajeNuevo()); mensaje = ''; }), 'gordo claro', 'viaje'))];
  }

  // ---------- de un punto al siguiente: coche, bus y taxi ----------
  const tramosVistos = new Map(); // lo calculado, por si se vuelve a abrir
  const redondo = (m) => (m < 20 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5), aojo = (m) => duracion(redondo(m)), enKm = (m) => (m < 10000 ? `${(m / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} km` : `${Math.round(m / 1000)} km`);
  // «$ 1.390 (unos 34 US$ o 30 €)». Redondea, porque es una estimación.
  function dinero(n, moneda) {
    if (moneda === 'eur') return `${Math.round(n)}\u00a0€`;
    const r = n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50, v = (c) => Math.round(n * c).toLocaleString('es');
    return `${r.toLocaleString('es', { useGrouping: 'always' })} pesos` + (cambio ? ` (${v(cambio.usd)}\u00a0US$ o ${v(cambio.eur)}\u00a0€)` : '');
  }
  const diaDelTramo = (v, b) => { const hoy = hoyEn(tierraViaje(v)), f = v.desde ? fechaDia(v, b.desde) : hoy; return f < hoy ? hoy : f; };
  // El bus de a a b ese día, saliendo hacia las 10. {t, d}: lo que se enseña, y un detalle.
  async function busEntre(k, a, b, f) {
    const en = (x) => zonaEn(x.lat, x.lon)?.properties.region === 'montevideo', urbano = k === 'uruguay' && en(a) && en(b), hoy = (k === 'mallorca' ? Viajes : Transporte).ahora(), min = f === hoy.fecha ? Math.max(600, hoy.min) : 600, sale = `Saliendo a las ${Transporte.hora(min)}`;
    const de = [a.lat, a.lon], hasta = [b.lat, b.lon];
    if (k === 'mallorca') {
      await Viajes.cargar();
      const o = Viajes.buscar({ de, a: hasta, fecha: f, min, castigo: castigo(aEsaHora(instante(f, Transporte.hora(min), k), ...de)) })[0];
      return o ? { t: aojo(o.dura), d: `${o.tramos.map((t) => `${TIPO_VIAJE[t.linea.tipo]} ${t.linea.n}`).join(' y ')}, a las ${Transporte.hora(o.tramos[0].sale)}. Cuenta lo que andas.` } : { t: '', d: `No encuentro bus ni tren. ${sale}.` };
    }
    if (urbano) {
      await Transporte.cargar('montevideo');
      const o = Transporte.directos({ de, a: hasta, fecha: f, min, castigo: castigo(aEsaHora(instante(f, Transporte.hora(min), k), ...de)) })[0];
      return o ? { t: aojo(o.llega - o.sale + o.wa), d: `Línea ${o.linea}, a las ${Transporte.hora(o.sale)}. Cuenta lo que andas.` } : { t: '', d: `No encuentro bus directo. ${sale}.` };
    }
    await Transporte.cargar('largos');
    const p = paradasLargas(a, b);
    if (p.fallo) return { t: '', d: p.fallo };
    if (!Transporte.cubre(f)) return { t: '', d: 'Los horarios que tengo no cubren ese día.' };
    const l = Transporte.largos(p.o.i, p.d.i, f), n = l.length, u = l.map((x) => x.dura), lo = Math.min(...u), hi = Math.max(...u), lejos = [[a, p.o], [b, p.d]].filter(([, y]) => y.d > 3000).map(([x, y]) => `La parada de ${x.n} es ${y.nombre}, a ${metros(y.d)}.`).join(' ');
    if (!n) return { t: '', d: `No hay bus directo ese día. Puede haberlo con transbordo. ${lejos}` };
    return { t: hi - lo < 10 ? aojo(lo) : `${aojo(lo)} a ${aojo(hi)}`, d: `${n === 1 ? 'Un bus directo' : `${n} buses directos`} ese día, ${n === 1 ? `a las ${Transporte.hora(l[0].sale)}` : `de ${Transporte.hora(l[0].sale)} a ${Transporte.hora(l[n - 1].sale)}`}. ${lejos}` };
  }
  const claveTramo = (v, i) => { const [a, b] = Plan.porPuntos(v).slice(i, i + 2); return [a.lat, a.lon, b.lat, b.lon, diaDelTramo(v, b)].join(); };
  function calcularTramo(v, i) {
    const c = claveTramo(v, i), k = tierraViaje(v), [a, b] = Plan.porPuntos(v).slice(i, i + 2);
    if (tramosVistos.has(c)) return;
    const r = {}; tramosVistos.set(c, r);
    const listo = () => { if (panel === 'hacer' && hacer.vista === 'viaje') pintar(); }, falla = (que) => (e) => { console.warn(e); r[que] = { fallo: true }; tramosVistos.delete(c); hacer.fallidos = { ...hacer.fallidos, [c]: r }; cae('tramo ' + c, '', () => { if (hacer.fallidos) delete hacer.fallidos[c]; if (hacer.tramos?.has(c) && Plan.viaje === v) calcularTramo(v, i); }); };
    if (k === 'uruguay') pedirCambio();
    Coche.cargar(k).then(() => { r.coche = Coche.ruta(k, a, b) || { nada: true }; if (!r.coche.nada) r.taxi = Coche.taxi(k, a, b, r.coche.metros); }).catch(falla('coche')).then(listo);
    busEntre(k, a, b, diaDelTramo(v, b)).then((x) => { r.bus = x; }).catch(falla('bus')).then(listo);
  }
  function entrePuntos(v, i) {
    const c = claveTramo(v, i), abierto = (hacer.tramos ||= new Set()).has(c), r = tramosVistos.get(c) || hacer.fallidos?.[c] || {}, [a, b] = Plan.porPuntos(v).slice(i, i + 2);
    if (isla(a) || isla(b)) return el('li', { class: 'entre' }, el('p', { class: 'menor' }, 'Hay que ir en barco.'));
    const tocar = () => { mensaje = ''; if (abierto) hacer.tramos.delete(c); else { hacer.tramos.add(c); if (hacer.fallidos) delete hacer.fallidos[c]; calcularTramo(v, i); } pintar(); };
    const falla = 'No se ha podido cargar.', espera = () => puntitos(), fila = (ic, t, cuanto, ...d) => el('li', {}, icono(ic), el('div', {}, el('p', {}, el('b', {}, t), ' ', cuanto), ...d.filter(Boolean).map((x) => (typeof x === 'string' ? el('p', { class: 'menor' }, x) : x))));
    const co = r.coche, corta = co?.falta && [[a, co.falta[0]], [b, co.falta[1]]].filter(([, m]) => m).map(([x, m]) => `La carretera se queda a ${metros(m)} de ${x.n}.`).join(' '), t = r.taxi;
    return el('li', { class: 'entre' }, el('button', { type: 'button', class: 'tarda', 'aria-expanded': String(abierto), onclick: tocar }, icono('hora'), el('b', {}, 'Cuánto se tarda'), r.coche?.metros && el('span', { class: 'menor' }, enKm(r.coche.metros))),
      abierto && el('ul', { class: 'tramo', 'aria-live': 'polite' },
        fila('coche', 'Coche', !co ? espera() : co.fallo ? falla : co.nada ? 'sin datos' : `unos ${aojo(co.min)}`, co?.metros && `${enKm(co.metros)}, sin contar atascos. ${corta}`),
        fila('bus', v && tierraViaje(v) === 'mallorca' ? 'Bus o tren' : 'Bus', !r.bus ? espera() : r.bus.fallo ? falla : r.bus.t || 'sin datos', r.bus?.d, r.bus && boton('Ver horarios', () => irDePunto(v, i), 'enlace')),
        (co?.fallo || r.bus?.fallo) && el('li', {}, icono('cambio'), el('div', {}, boton('Reintentar', () => { pedirOtraVez('tramo ' + c); pintar(); }, 'enlace'))),
        fila('coche', 'Taxi', !co ? espera() : co.fallo ? falla : t ? `unos ${dinero(taxiCaro(v.desde && diaDelTramo(v, b), t) ? t.cara : t.dia, t.moneda)}` : 'sin datos', ...(t ? notasTaxi(t, co.metros, v.desde && diaDelTramo(v, b)) : []))));
  }
  // La tarifa cara: domingos y feriados todo el día (en Mallorca también los sábados), y siempre de noche.
  const FESTIVOS = { uruguay: Transporte.feriado, mallorca: (f) => ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25', '12-26'].includes(f.slice(5)) };
  const taxiCaro = (f, t) => { if (!f) return false; const d = new Date(f + 'T12:00:00Z').getUTCDay(), ma = t.moneda === 'eur'; return !d || (ma && d === 6) || FESTIVOS[ma ? 'mallorca' : 'uruguay'](f); };
  function notasTaxi(t, m, f, noche) {
    const ma = t.moneda === 'eur', cual = ma ? 'de noche, en fin de semana o festivo' : 'de noche, domingo o feriado', horas = `(de ${t.noche[0]} a ${t.noche[1]} h)`;
    return [taxiCaro(f, t) ? `Ese día es ${ma ? 'fin de semana o festivo' : 'domingo o feriado'}: vale la tarifa cara. Otro día, de día, unos ${dinero(t.dia, t.moneda)}.` : noche ? `Es la tarifa de noche ${horas}. De día, unos ${dinero(t.dia, t.moneda)}.` : `${mayus(cual)} ${horas}, unos ${dinero(t.cara, t.moneda)}.`,
      `${m > 60000 ? 'Es un viaje largo: pacta el precio antes de subir. ' : ''}Solo cuento los kilómetros${t.extra ? ` y el suplemento de ${t.extra.toLocaleString('es', { minimumFractionDigits: 2 })} €` : ''}: con atascos sube.`,
      el('p', { class: 'menor' }, ma ? 'Tarifa oficial entre pueblos, ' : `Tarifa oficial máxima (${t.zona === 'resto' ? 'interior del país' : t.zona}), `, enlace(t.enlace, `publicada el ${fecha(t.fecha)}`), '.')];
  }
  // Lo mismo, para el destino que se ha buscado.
  let enCoche = { c: '' };
  function cocheAlDestino() {
    if (!destino || !viaje?.de || viaje.fallo === 'isla') return null;
    const a = viaje.de, b = destino, k = tierraDe(a.lat, a.lon), c = [a.lat, a.lon, b.lat, b.lon].join();
    if (!k || tierraDe(b.lat, b.lon) !== k) return null;
    if (enCoche.c === c) return enCoche.r;
    if (!Coche.listo(k)) { if (enCoche.pide !== c) { enCoche = { c: '', pide: c }; Coche.cargar(k).then(() => { if (destino === b) pintar(); }).catch((e) => { console.warn(e); cae('coche', 'No se ha podido calcular el viaje en coche ni el precio del taxi.', () => { enCoche = { c: '' }; if (destino) pintar(); }); if (destino) pintar(); }); } return null; }
    const x = Coche.ruta(k, a, b);
    enCoche = { c, r: x && { ...x, taxi: Coche.taxi(k, a, b, x.metros) } };
    if (k === 'uruguay') pedirCambio();
    return enCoche.r;
  }
  function vistaCoche() {
    const x = cocheAlDestino(), { fecha: f, min } = salidaBus(), t = x?.taxi, noche = !!t && (min / 60 >= t.noche[0] || min / 60 < t.noche[1]);
    return x && el('ul', { class: 'tramo bloque' }, el('li', {}, icono('coche'), el('div', {}, el('p', {}, el('b', {}, 'En coche'), ` unos ${aojo(x.min)}`), el('p', { class: 'menor' }, `${enKm(x.metros)}, sin contar atascos. No esquiva las zonas con aviso.${x.falta[1] ? ` La carretera se queda a ${metros(x.falta[1])}.` : ''}`))),
      t && el('li', {}, icono('coche'), el('div', {}, el('p', {}, el('b', {}, 'En taxi'), ` unos ${dinero(noche || taxiCaro(f, t) ? t.cara : t.dia, t.moneda)}`), notasTaxi(t, x.metros, f, noche).map((n) => (typeof n === 'string' ? el('p', { class: 'menor' }, n) : n)))));
  }
  function borrarViaje() { hacer.antes = Plan.viaje; Plan.quitarViaje(Plan.viaje.id); hacer.dia = 0; hacer.punto = null; mensaje = 'Viaje borrado.'; pintar(); }
  function tocarDia(i, f) {
    const v = Plan.viaje;
    if (!v?.dias[i]) return;
    Plan.ponerViaje({ ...v, dias: v.dias.map((d, j) => (j === i ? { ...d, p: f(d.p).sort((a, b) => a.h.localeCompare(b.h)) } : d)) });
  }
  const ponerEnDia = (i, x) => tocarDia(i, (p) => (p.some((y) => Plan.mismo(x, y)) ? p : [...p, x]));
  function abrirParadaViaje(j) { hacer.par = { i: hacer.dia, j, mover: false }; panel = 'parada-viaje'; mensaje = ''; cont.scrollTop = 0; pintar(); const x = Plan.viaje.dias[hacer.dia].p[j]; if (x.lat !== undefined) encuadrar([[x.lat, x.lon]], 16); }
  function vistaParadaViaje() {
    const { i, j, mover } = hacer.par, v = Plan.viaje, volver = () => { panel = 'hacer'; cont.scrollTop = 0; mensaje = ''; pintar(); verDia(); }, r = v?.dias[i] && delDia(v, i).l[j];
    if (!r) { panel = 'hacer'; return vistaHacer(); }
    const { x, m, z } = r, hay = x.lat !== undefined, s = hay && sitios.find((y) => Plan.mismo(x, y)), n = clase(z, m), quitar = () => tocarDia(i, (p) => p.filter((_, q) => q !== j));
    return [
      cartel(n, `Día ${enCal(v, i) + 1}, ${x.h}${m === 'noche' ? ', de noche' : ''} · ${z ? `${hay ? nombreEn(z, x.lat, x.lon) : z.properties.nombre}: ${NOMBRE[n].toLowerCase()}` : 'Sin datos de la zona'}`, x.n, recomienda(z, m), volver),
      s && tiraFotos(s),
      hay && el('div', { class: 'par' }, boton('Cómo ir', () => irA({ nombre: x.n, lat: x.lat, lon: x.lon, parada: true }), 'gordo', 'aqui')),
      (x.por || s?.d) && el('div', { class: 'bloque' }, el('h3', {}, x.mio ? 'Qué es' : 'Por qué te lo pongo'), x.por && el('p', {}, x.por), s?.d && el('p', {}, s.d + ' ', enlace(s.u, s.f))),
      x.idea && nota(hay ? 'Es una idea de Claude, de memoria. He encontrado ese nombre en el mapa, pero mira que siga abierto.' : 'Es una idea de Claude, de memoria, y no la encuentro en mi mapa. Comprueba que existe antes de ir.'),
      s && entradas(s),
      !s && el('div', { class: 'par' }, el('a', { class: 'gordo claro', href: enGoogle([x.n, x.z, TIERRAS[tierraViaje(v)].nombre].filter(Boolean).join(', ')), target: '_blank', rel: 'noopener' }, 'Horario y opiniones en Google Maps')),
      botonesPlan(x.n, x.lat, x.lon, accion('hora', 'Mover', () => { hacer.par.mover = !mover; pintar(); }, { 'aria-expanded': String(!!mover) }), accion('cerrar', 'Quitar', () => { quitar(); volver(); })),
      mover && el('div', { class: 'bloque' }, el('h3', {}, 'A qué hora'), el('input', { class: 'caja-texto', type: 'time', value: x.h, 'aria-label': 'Hora', onchange: (e) => { const h = e.target.value; if (!h) return; tocarDia(i, (p) => p.map((y, q) => (q === j ? { ...y, h } : y))); hacer.par.j = Plan.viaje.dias[i].p.findIndex((y) => Plan.mismo(y, x)); pintar(); } }),
        v.dias.length > 1 && el('h3', { style: 'margin-top:14px' }, 'A qué día'), v.dias.length > 1 && el('div', { class: 'saltos elige sueltos' }, Plan.porPuntos(v).flatMap((y, w) => y.dias.map((_, k) => { const q = y.i0 + k; return q !== i && boton(`Día ${y.desde + k + 1}, ${y.n}`, () => { quitar(); ponerEnDia(q, x); hacer.dia = q; hacer.punto = w; volver(); }, ''); })))),
      z && nivel(z, m) >= 1 && bloque('Si vas', precauciones(z, nivel(z, m))), z && noticiasDe(z), z && porque(z),
    ];
  }

  // ---------- pedir el itinerario a Claude ----------
  const EPOCAS = ['verano', 'otoño', 'invierno', 'primavera'], SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const epoca = (iso, sur) => EPOCAS[(Math.floor((Number(iso.slice(5, 7)) % 12) / 3) + (sur ? 0 : 2)) % 4];
  // De un nombre a un punto. Solo vale si el nombre casa bien y cae donde se dice; si no, se queda sin punto.
  function situar(nombre, zona, punto) { // «punto»: solo lo que esté por allí
    const limpio = (t) => Rutas.claves(t).filter((w) => w.length > 2 && !['del', 'las', 'los', 'the', 'plaza', 'restaurante', 'bar', 'cafe', 'parada', 'uruguay', 'montevideo', 'palma', 'mallorca'].includes(w)), dentroDe = (r) => (punto ? deAlli(punto, r) : tierraDe(r.lat, r.lon) === tierra);
    const cerca = zona && buscarSitios(zona).filter(dentroDe)[0], dela = /^(?:comer|cenar|tapas|copas|paseo|vuelta) (?:por|en) (.+)/i.exec(nombre);
    if (dela) { const r = buscarSitios(dela[1]).filter(dentroDe)[0]; return r && { lat: r.lat, lon: r.lon }; }
    const s = sitios.find((x) => Rutas.normal(x.n) === Rutas.normal(nombre) && dentroDe(x));
    if (s) return { n: s.n, lat: s.lat, lon: s.lon, lista: true };
    const a = limpio(nombre), max = punto && enClaude(punto) !== 'montevideo' ? 12000 : 3500;
    if (!a.length) return null;
    const l = buscarSitios(nombre).filter((r) => {
      const b = limpio(r.nombre), c = a.filter((w) => b.includes(w)).length;
      return c === Math.min(a.length, b.length) && c / Math.max(a.length, b.length) >= 0.5 && dentroDe(r) && (!cerca || Rutas.metrosEntre([cerca.lat, cerca.lon], [r.lat, r.lon]) < max);
    });
    if (!cerca && a.length < 2 && l.length > 1) return null; // un nombre corriente y sin saber el barrio: podría ser cualquiera
    return l[0] ? { lat: l[0].lat, lon: l[0].lon } : null;
  }
  // Si un sitio no sale en el mapa, su barrio puede salir en el nombre («Cerro de Montevideo») o en lo que dice Claude. Si casan varios, el de peor nivel.
  function zonaPorNombre(t, k = tierra) {
    const limpia = (x) => ' ' + Rutas.normal(x).replace(/[^a-z0-9ñ]+/g, ' ').trim() + ' ', en = limpia(t || ''), barrio = en.replace(/ barrio /, ' ');
    const l = zonas.filter((z) => z.tierra === k && !/otras zonas/.test(z.properties.nombre) && z.properties.nombre.replace(/\(.*?\)/g, '').split(/,| y | i |\//).some((x) => { const n = limpia(x); return n.trim().length > 2 && (en.includes(n) || barrio.trim() === n.replace(/ barrio /, ' ').trim()); }));
    return l.sort((a, b) => nivel(b, 'dia') + nivel(b, 'noche') - nivel(a, 'dia') - nivel(a, 'noche'))[0] || null;
  }
  // Hasta dónde llega un día de excursión desde un punto, y con qué destino se lo cuenta la app a Claude.
  const DE_ALLI = 35000, deAlli = (a, b) => Rutas.metrosEntre([a.lat, a.lon], [b.lat, b.lon]) < (enClaude(a) === 'montevideo' ? 20000 : DE_ALLI);
  const enClaude = (x) => (tierraDe(x.lat, x.lon) === 'mallorca' ? 'mallorca' : x.lon > -55.5 && x.lat < -33.6 ? 'costa' : Rutas.metrosEntre([x.lat, x.lon], TIERRAS.uruguay.centro) < 25000 ? 'montevideo' : 'uruguay');
  // El pueblo que está justo en ese punto, aunque la persona le haya cambiado el nombre.
  const puebloEn = (x) => { const y = (pueblos[tierraDe(x.lat, x.lon)] || []).find((p) => Rutas.metrosEntre([x.lat, x.lon], [p[1], p[2]]) < 60); return y ? y[0].replace(/ \(.*?\)$/, '') : null; };
  const nombreReal = (x) => puebloEn(x) || cercaDe(x.lat, x.lon, zonaEn(x.lat, x.lon));
  // Un punto puede ser una dirección, o llamarse como quiera la persona: a Claude solo le llega el pueblo.
  const puebloDe = (x) => (sitiosDeViaje(tierraDe(x.lat, x.lon)).some((y) => y.nombre === x.n) ? x.n : nombreReal(x));
  // Huecos sin nada de un punto. El día que se sale no se llena si ese día ya se está en otro sitio.
  const porLlenar = (v, x, q) => x.dias.map((d, j) => x.i0 + j).filter((i, j) => !x.dias[j].p.length && !(x.noches && j === x.noches && mismoDia(v, x.desde + j, q).length));
  async function pedirDias(v, desde, n, cambio) {
    const q = puntoDelDia(v, desde), punto = Plan.porPuntos(v)[q], cal = punto.desde + desde - punto.i0, otro = !punto.noches && mismoDia(v, cal, q).some((y) => !y.noches || y.desde === cal || y.desde + y.noches === cal);
    if (otro && !cambio) cambio = 'Ese día voy también a otro pueblo: pon solo planes para medio día.';
    const tipos = v.gustos.filter((g) => TIPOS[g]), mios = new Set(), k = tierraViaje(v);
    // A Claude no se le dice qué se ha guardado ni a qué se ha ido: eso se quita aquí.
    v.dias.forEach((d, i) => { if (i < desde || i >= desde + n) for (const x of d.p) if (!x.mio) mios.add(x.n); });
    const todos = sitios.filter((s) => deAlli(punto, s) && !Plan.esta('idos', s) && !mios.has(s.n)), si = (s) => !tipos.length || tipos.includes(s.t), l = [...todos.filter(si), ...todos.filter((s) => !si(s))].slice(0, 70);
    const cuerpo = { semana: Array.from({ length: n }, (_, i) => SEMANA[new Date(fechaDia(v, cal + i) + 'T12:00:00Z').getUTCDay()]), donde: [enClaude(punto)], gustos: v.gustos, ritmo: v.ritmo, epoca: epoca(fechaDia(v, cal), k === 'uruguay'), primero: desde - punto.i0 + 1, total: punto.d,
      sitios: l.map((s) => [s.n, TIPOS[s.t], nombreNivel(s.zona, 'dia'), nombreNivel(s.zona, 'noche'), Number(s.lat.toFixed(3)), Number(s.lon.toFixed(3))]), puestos: [...mios].slice(0, 130), punto: puebloDe(punto).slice(0, 60), ...(cambio ? { cambio: cambio.slice(0, 200) } : {}) };
    const j = await Chat.servicio('itinerario', cuerpo);
    if (!Array.isArray(j.dias) || !j.dias.length) throw new Error('ia');
    const vistos = new Set([...mios].map(Rutas.normal));
    return j.dias.slice(0, n).map((d) => ({ titulo: d.titulo, p: d.paradas.map((x) => { const s = situar(x.nombre, x.zona, punto); return { n: s?.n || x.nombre, h: /^\d:/.test(x.hora) ? '0' + x.hora : x.hora, por: /segur[oa]|sin (mapa|miedo|peligro|riesgo)|despreocup|aguas? (muy )?(tranquil|calma)/i.test(x.porque) ? '' : x.porque, z: x.zona, idea: !(s?.lista || (s && x.de === 'lista')), lat: s?.lat, lon: s?.lon }; })
      .filter((x) => { const c = Rutas.normal(x.n); return !vistos.has(c) && vistos.add(c) && !Plan.esta('idos', x); }).sort((a, b) => a.h.localeCompare(b.h)) }));
  }
  async function prepararViaje(v) {
    if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    await Promise.allSettled([...pais().redes.map((r) => Rutas.cargar(r)), cargarLocales()]);
  }
  const meterDias = (desde, l) => { const v = Plan.viaje; Plan.ponerViaje({ ...v, dias: v.dias.map((d, i) => (l[i - desde] && i >= desde ? { ...l[i - desde], p: [...l[i - desde].p, ...d.p.filter((x) => x.mio && !l[i - desde].p.some((y) => Plan.mismo(x, y)))].sort((a, b) => a.h.localeCompare(b.h)) } : d)) }); };
  // Solo los días vacíos del punto abierto, de tres en tres, para ver los primeros enseguida.
  const firmaViaje = (v) => v && JSON.stringify([v.desde, v.puntos.map(({ casa, ...x }) => x)]);
  async function generar() {
    if (hacer.haciendo) return;
    const de = firmaViaje(Plan.viaje), punto = hacer.punto, x0 = Plan.porPuntos(Plan.viaje)[punto], { n: nombre, i0: desde, d: cuantos } = x0, hasta = desde + cuantos, llenar = new Set(porLlenar(Plan.viaje, x0, punto));
    let primero = true;
    hacer.haciendo = 'Preparando los sitios'; mensaje = ''; cont.scrollTop = 0; pintar();
    try {
      await prepararViaje(Plan.viaje);
      for (;;) {
        const v = Plan.viaje, sin = (i) => i < hasta && llenar.has(i) && !v.dias[i].p.some((x) => !x.mio);
        if (firmaViaje(v) !== de) break;
        let i = desde, n = 1;
        while (i < hasta && !sin(i)) i++;
        if (i >= hasta) break;
        while (n < 3 && sin(i + n)) n++;
        hacer.haciendo = `Claude está pensando ${n > 1 ? `los días ${enCal(v, i) + 1} a ${enCal(v, i) + n}` : `el día ${enCal(v, i) + 1}`} de ${nombre}`; pintar();
        const l = await pedirDias(v, i, n);
        if (firmaViaje(Plan.viaje) !== de) break;
        if (!l.some((d) => d.p.length)) throw new Error('ia');
        meterDias(i, l);
        if (primero) { primero = false; if (hacer.punto === puntoDelDia(v, i)) hacer.dia = i; }
        pintar(); if (diaVisto()) verDia();
        if (l.length < n && !l[0].p.length) throw new Error('ia');
      }
    } catch (e) { console.warn(e); mensaje = Chat.fallo(e, 'Claude no ha contestado. Tu ruta sigue igual: dale otra vez, sin salir de la app.') + (primero ? '' : ' Los días que ya estaban hechos se quedan.'); }
    hacer.haciendo = ''; pintar();
  }
  async function cambiarDia(i) {
    if (hacer.haciendo) return;
    const antes = Plan.viaje, cambio = $('viaje-cambio').value.trim() || 'Otros sitios distintos de los que había: ' + antes.dias[i].p.filter((x) => !x.mio).map((x) => x.n).join(', ');
    $('viaje-cambio').blur(); hacer.haciendo = `Claude está cambiando el día ${enCal(antes, i) + 1}`; mensaje = ''; cont.scrollTop = 0; pintar();
    try {
      await prepararViaje(antes);
      const l = await pedirDias(antes, i, 1, cambio.slice(0, 200));
      if (Plan.viaje !== antes) throw new Error('ia');
      if (!l[0].p.length) throw new Error('ia');
      meterDias(i, l); hacer.antes = antes;
    } catch (e) { console.warn(e); mensaje = Chat.fallo(e, 'No he podido cambiarlo ahora. Prueba otra vez, sin salir de la app.'); }
    hacer.haciendo = ''; pintar(); if (diaVisto()) verDia();
  }

  // ---------- paneles del menú ----------
  function abrirPanel(p) {
    $('menu').close();
    panel = p; elegido = null; verTodos = false; mensaje = ''; siguiendo = false;
    if (p === 'largos') pedirBuses('largos');
    if (p === 'sinred') mirarGuardado();
    if (p === 'avisos') mirarAvisos();
    abrirHoja(); pintar();
  }
  const cabecera = (ic, t, s, cerrar, mas) => el('div', { class: 'cabecera' }, el('span', { class: 'ficho', n: 'yo' }, icono(ic)), el('div', {}, el('h2', {}, t), s && el('p', { class: 'menor' }, s)), mas && el('button', { type: 'button', class: 'mas', 'aria-label': 'Más opciones', 'aria-haspopup': 'dialog', onclick: () => abrirMas(t, mas()) }, icono('mas')), el('button', { type: 'button', 'aria-label': 'Cerrar', onclick: cerrar || (() => { panel = null; pintar(); }) }, icono('cerrar')));
  // Los tres puntos: lo que no hace falta tener siempre delante. Cada opción: {ic, t, s, f} o {ic, t, s, url}.
  function abrirMas(titulo, l) {
    const m = $('mas');
    $('mas-titulo').textContent = titulo;
    $('mas-cuerpo').replaceChildren(...l.filter(Boolean).map((x) => { const dentro = [icono(x.ic), el('span', {}, el('b', {}, x.t), x.s && el('span', { class: 'menor' }, x.s))]; return el('button', { type: 'button', class: x.rojo ? 'rojo' : '', onclick: () => { m.close(); x.f(); } }, dentro); }));
    m.showModal();
  }
  $('cerrar-mas').onclick = () => $('mas').close();
  $('mas').onclick = (e) => { if (e.target === $('mas')) $('mas').close(); };
  function vistaPanel() {
    if (panel === 'sinred') return vistaSinRed();
    if (panel === 'avisos') return vistaAvisos();
    if (panel === 'atajos') return vistaAtajos();
    if (panel === 'comisaria') return vistaComisaria();
    if (panel === 'robo') return vistaRobo();
    if (panel === 'sos') return vistaSos();
    if (panel === 'noticias') return vistaNoticias();
    if (panel === 'paradas') return vistaCercanas();
    if (panel === 'locales') return vistaLocales();
    if (panel === 'mios') return vistaMios();
    if (panel === 'nueva') return vistaNueva();
    if (panel === 'divisas') return vistaDivisas();
    if (panel === 'marcar') return vistaMarcar();
    if (panel === 'compartir') return vistaCompartir();
    if (panel === 'viajes') return vistaMisViajes();
    if (panel === 'recibido') return vistaRecibido();
    if (panel === 'borrar') return vistaBorrar();
    if (panel === 'hacer') return vistaHacer();
    if (panel === 'parada-viaje') return vistaParadaViaje();
    if (panel === 'apunte') return vistaPonerNombre();
    if (panel === 'bici') return [cabecera('bici', 'Bici'), notaBici(), el('p', { class: 'bloque' }, 'Si ya tienes una, busca un destino y abre la pestaña de la bici.'), el('div', { class: 'par' }, boton('Buscar destino', () => { abrirBusca('destino'); quiere = 'bici'; }, 'gordo', 'lupa'))];
    const T = Transporte.datos.largos, cab = cabecera('bus', 'Buses entre ciudades', 'Directos, con el horario oficial', largo?.vuelve && (() => { largo = null; abrirHacer('viaje'); }));
    if (!T) return [cab, reintento('horarios') || el('p', { class: 'bloque' }, 'Cargando los horarios…')];
    largo ||= { o: Transporte.lugar('Montevideo'), d: Transporte.lugar('Punta del Este'), fecha: Transporte.ahora().fecha };
    const elegirLugar = (k, t) => el('div', { class: 'punta' }, el('span', {}, t), el('button', { type: 'button', id: 'largo-' + k, 'aria-label': `${t}: ${T.lugares[largo[k]][0]}. Cambiar`, onclick: () => abrirBusca('largo-' + k) }, el('span', {}, T.lugares[largo[k]][0]), icono('lupa')));
    return [cab, el('div', { class: 'trayecto' }, elegirLugar('o', 'De'), elegirLugar('d', 'A'),
      el('button', { type: 'button', 'aria-label': 'Cambiar ida por vuelta', onclick: () => { largo = { ...largo, o: largo.d, d: largo.o, notao: largo.notad, notad: largo.notao }; verTodos = false; pintar(); } }, icono('cambio'))),
      el('div', { class: 'cuando' }, el('label', { htmlFor: 'dia-largo' }, 'Día'), el('input', { id: 'dia-largo', type: 'date', value: largo.fecha, onchange: (e) => { if (e.target.value) largo.fecha = e.target.value; verTodos = false; pintar(); } })),
      largo.notao && nota(largo.notao), largo.notad && nota(largo.notad),
      ...filasLargas(largo.o, largo.d, largo.fecha), notaLargos()];
  }
  $('abrir-menu').onclick = () => {
    const m = $('menu'), otra = Object.keys(TIERRAS).find((k) => k !== tierra);
    const grupo = (t, ic, ...l) => el('details', { class: 'grupo' }, el('summary', {}, el('span', { class: 'ficho', n: 'yo' }, icono(ic)), el('span', {}, t)), ...l);
    $('menu-cuerpo').replaceChildren(
      filaServicio('chat', 'Preguntar', 'Cómo llegar, dónde comer, qué ver…', null, () => { m.close(); Chat.abrir(); }),
      filaServicio('casa', 'Mi estancia', todasEstancias().length ? 'Volver, cambiarla u ocultarla' : 'Pon tu casa o tu hotel, para volver con un toque', null, () => abrirPanel('mios')),
      filaServicio('viaje', 'Qué hacer y mi viaje', Plan.viaje?.puntos.length ? 'Tu ruta por puntos, tus sitios e ideas cerca' : 'Ideas cerca, tus sitios y tu ruta por puntos', null, () => abrirHacer()),
      filaServicio('divisas', 'Calculadora de divisas', enMallorca() ? 'Euros, dólares y otras monedas' : 'Pesos, euros, dólares y otras monedas', null, abrirDivisas),
      filaServicio('zona', `Ir a ${TIERRAS[otra].nombre}`, `Ahora ves ${pais().nombre}`, null, () => { m.close(); viajarA(otra); abrirHoja(); }),
      filaServicio('noticia', 'Últimas noticias', 'Robos y violencia, con fecha y enlace', null, () => abrirPanel('noticias')),
      el('h3', {}, 'Si pasa algo'),
      filaServicio('policia', 'Comisaría más cercana', 'Cómo ir y teléfono', null, abrirComisaria),
      filaServicio('a-robo', 'Me han robado', 'Qué hacer, paso a paso', null, () => abrirPanel('robo')),
      grupo('Pide tus servicios fiables', 'coche', ...servicios()),
      grupo('Otros transportes', 'bus', ...(enMallorca() ? [
        filaServicio('hora', 'Próximas salidas cerca', 'Paradas a tu alrededor, en directo', null, () => { ubicar(); siguiendo = false; abrirPanel('paradas'); }),
      ] : [
        filaServicio('bus', 'Buses entre ciudades', 'Montevideo, costa y resto del país', null, () => abrirPanel('largos')),
      ]),
      filaServicio('bici', 'Bici', 'Cuánto tardas y qué hay', null, () => abrirPanel('bici'))),
      grupo('Ajustes de la app', 'filtro',
      filaServicio('campana', 'Avisos en el móvil', 'Cuando salga una noticia en tus zonas', null, () => abrirPanel('avisos')),
      !ANDROID && filaServicio('atajo', 'Aviso al llegar a una zona', 'Con la app cerrada, usando Atajos', null, () => abrirPanel('atajos')),
      filaServicio('bajar', 'Usar sin conexión', 'Icono en el móvil y mapa guardado', null, () => abrirPanel('sinred')),
      filaServicio('cerrar', 'Borrar todos mis datos', 'Lo que la app guarda en este móvil', null, () => abrirPanel('borrar'))));
    m.showModal(); m.scrollTop = 0;
  };
  $('cerrar-menu').onclick = () => $('menu').close();
  $('menu').onclick = (e) => { if (e.target === $('menu')) $('menu').close(); };

  // ---------- sin conexión e icono en la pantalla de inicio ----------
  const ZONAS_MAPA = { montevideo: 'Montevideo', maldonado: 'Maldonado', rocha: 'Rocha', mallorca: 'Mallorca' };
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let guardadas = {}, bajando = null, appLista = false;
  async function mirarGuardado() {
    guardadas = await Mapa.estado();
    appLista = 'serviceWorker' in navigator && !!(await navigator.serviceWorker.getRegistration())?.active;
    if (panel === 'sinred') pintar();
  }
  async function guardarMapa(z) {
    if (!navigator.onLine) { mensaje = 'Para guardar el mapa necesitas conexión.'; pintar(); return; }
    const corte = new AbortController();
    let luz = null, visto = -1;
    bajando = { z, parte: 0, corte };
    mensaje = ''; pintar();
    navigator.wakeLock?.request('screen').then((b) => { bajando ? (luz = b) : b.release(); }).catch(() => {});
    try {
      // Las calles, los horarios y los sitios de esa tierra se guardan al pedirlos.
      const k = z === 'mallorca' ? 'mallorca' : 'uruguay';
      await Promise.all([cargarLocales(k), Lugares.cargar(k), ...(k === 'mallorca' ? [Rutas.cargar('mallorca'), Viajes.cargar()] : [])]);
      await Mapa.guardar(z, (p) => {
        bajando.parte = p;
        const n = Math.floor(p * 100), b = document.querySelector('.barra');
        if (n !== visto && b) { visto = n; b.value = p; b.nextSibling.textContent = `${n} %`; }
      }, corte.signal);
    } catch (e) {
      console.warn(e);
      if (!corte.signal.aborted) mensaje = e.name === 'QuotaExceededError' ? 'No queda sitio en el móvil para guardar el mapa.' : 'Se ha cortado la descarga. Púlsalo otra vez y sigue por donde iba.';
    }
    bajando = null; luz?.release().catch(() => {});
    mirarGuardado();
  }
  function vistaSinRed() {
    const zonasMapa = Object.entries(ZONAS_MAPA).map(([k, t]) => el('li', {}, el('b', {}, t),
      bajando?.z === k ? el('span', { class: 'bajada' }, el('progress', { class: 'barra', max: 1, value: bajando.parte, 'aria-label': `Guardando ${t}` }), el('span', { class: 'menor' }, `${Math.floor(bajando.parte * 100)} %`), boton('Parar', () => bajando?.corte.abort(), 'billete'))
        : guardadas[k] ? el('span', { class: 'menor' }, `Guardado el ${fecha(guardadas[k].fecha)} · ${guardadas[k].mb} MB`)
          : el('button', { type: 'button', class: 'billete', disabled: !!bajando, 'aria-label': `Guardar el mapa de ${t}`, onclick: () => guardarMapa(k) }, 'Guardar')));
    return [cabecera('bajar', 'Usar sin conexión'),
      !instalada && el('div', { class: 'bloque' }, el('h3', {}, ANDROID ? '1. Pon el icono en el móvil' : '1. Pon el icono en el iPhone'), el('ol', { class: 'pasos-icono' }, ANDROID ? [
        el('li', {}, 'Abre esta página en Chrome.'), el('li', {}, 'Toca los tres puntos de arriba.'), el('li', {}, 'Elige «Añadir a pantalla de inicio» y luego «Instalar».'), el('li', {}, 'Abre Vigía desde el icono nuevo.')] : [
        el('li', {}, 'Abre esta página en Safari.'), el('li', {}, 'Toca Compartir (el cuadrado con una flecha hacia arriba).'), el('li', {}, 'Elige «Añadir a pantalla de inicio» y luego «Añadir».'), el('li', {}, 'Abre Vigía desde el icono nuevo y vuelve a esta pantalla.')]),
      el('p', { class: 'menor' }, ANDROID ? 'Los nombres pueden cambiar un poco según el navegador.' : 'Guarda el mapa desde el icono, no desde aquí: el iPhone no comparte lo guardado entre Safari y el icono.')),
      el('div', { class: 'bloque' }, el('h3', {}, instalada ? 'Guarda el mapa' : '2. Guarda el mapa'), Mapa.hayCaja ? [el('p', {}, 'Mejor con wifi. Deja la app abierta hasta que termine.'), el('ul', { class: 'guardar' }, zonasMapa)] : nota('Este navegador no deja guardar el mapa.'),
        Object.keys(guardadas).length > 0 && !bajando && boton('Borrar el mapa guardado', () => Mapa.borrar().then(mirarGuardado), 'enlace')),
      el('div', { class: 'bloque' }, el('h3', {}, 'Qué funciona sin conexión'),
        el('p', {}, appLista ? 'La app ya está guardada en este móvil. Sin conexión tienes zonas y avisos, buscador, caminos a pie, tu ubicación y los horarios de bus.' : 'La app se está guardando en este móvil. Espera un momento y vuelve a entrar aquí.'),
        el('p', { class: 'menor' }, 'Necesitan conexión: avisos nuevos, fotos que no hayas visto, Uber, Google Maps y comprar billetes.'))];
  }
  function pintarRed() { $('sinred').hidden = navigator.onLine; }
  $('sinred').onclick = () => { mensaje = ''; abrirPanel('sinred'); };
  addEventListener('offline', pintarRed);
  addEventListener('online', () => { pintarRed(); if (!fondo) ponerFondo(tema); pedirCambio(); });

  // ---------- si pasa algo: comisaría más cercana y guía de robo ----------
  let comisarias = null;
  const tel = (t, pre = '+598') => `tel:${pre}` + t.replace(/\D/g, '').replace(/^0(?=9)/, ''), verTel = (t) => t.replace(/^(\d{4})(\d{4})$/, '$1 $2').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');
  const llamar = (t, texto, clase = 'gordo claro', pre) => el('a', { class: clase, href: t.length < 4 ? 'tel:' + t : tel(t, pre) }, texto);
  async function pedirComisarias(callado) {
    try { comisarias ||= await fetch('data/comisarias.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('comisarías ' + r.status); return r.json(); }); } catch (e) { console.warn(e); cae('comisarias', 'No se ha podido cargar la lista de comisarías.', () => pedirComisarias(callado)); }
    if (panel === 'comisaria') pintar();
    acomodar();
  }
  function abrirComisaria() {
    if (guia) { guia = null; soltarPantalla(); }
    ubicar(); siguiendo = false; // pide la ubicación con el mismo toque
    abrirPanel('comisaria'); pedirComisarias();
  }
  function datosComisaria(c, d, i) {
    const n = nivel(zonaEn(c.lat, c.lon));
    return [el('p', {}, [c.sin ? 'Dirección: sin datos' : c.d || 'En el mapa', c.sin || d == null ? null : `a ${metros(d)}`, c.h === 1 ? 'abierta 24 horas' : c.h ? 'denuncias: ' + c.h : 'horario: sin datos'].filter(Boolean).join(' · ')),
      c.sin && el('p', { class: 'menor' }, 'Está en el pueblo, pero no sé en qué calle. Llama antes de ir.'), c.x && el('p', { class: 'menor' }, c.x),
      !c.sin && n >= 2 && el('p', { class: 'cerca' }, el('i', { n }), `Zona con aviso: ${NOMBRE[n].toLowerCase()}. ${n === 3 ? 'Ve en taxi hasta la puerta.' : momento === 'noche' ? 'De noche, mejor en taxi.' : 'Ve atento.'}`),
      el('div', { class: 'par' }, !c.sin && boton('Cómo ir', () => irA({ nombre: c.n, lat: c.lat, lon: c.lon, parada: true }), i ? 'gordo claro' : 'gordo'), llamar(c.t, `Llamar al ${verTel(c.t)}`, 'gordo claro', c.r === 'mallorca' ? '+34' : '+598'))];
  }
  // Al tocar una comisaría en el mapa.
  function vistaPuesto() {
    const c = elegido.puesto;
    return [cabecera('policia', c.n, 'Comisaría de policía', quitarElegido), el('div', { class: 'bloque comisaria' }, datosComisaria(c)),
      el('p', { class: 'menor bloque' }, 'Teléfono y dirección: ', enlace(comisarias.fuentes[c.f], c.r === 'mallorca' ? 'Policía Nacional' : 'Ministerio del Interior'), `, consultado el ${fecha(comisarias.consultado)}. ${c.r === 'mallorca' ? '' : 'Situación: OpenStreetMap y Wikidata. '}Pueden cambiar.`)];
  }
  function vistaComisaria() {
    const cab = cabecera('policia', 'Comisaría más cercana'), emergencia = el('div', { class: 'par' }, botonesSos());
    if (!comisarias) return [cab, emergencia, reintento('comisarias') || el('p', { class: 'bloque' }, 'Cargando la lista…')];
    const lista = (la, lo) => comisarias.lista.filter((c) => (c.r === 'mallorca') === enMallorca()).map((c) => ({ c, d: Rutas.metrosEntre([la, lo], [c.lat, c.lon]) })).sort((a, b) => a.d - b.d);
    let l = posicion && lista(posicion.lat, posicion.lon);
    const lejos = l && l[0].d > 1e5, aqui = l && !lejos;
    if (!aqui) { const m = mapa.getCenter(); l = lista(m.lat, m.lng); }
    const ficha = ({ c, d }, i) => el('div', { class: 'bloque comisaria' }, el('h3', {}, c.n), datosComisaria(c, d, i));
    return [cab, emergencia, enMallorca() && el('p', { class: 'bloque' }, 'En los pueblos suele atender la Guardia Civil: ', el('a', { href: 'tel:062' }, '062'), '. Policía Nacional: ', el('a', { href: 'tel:091' }, '091'), '.'),
      el('p', { class: 'bloque' }, aqui ? 'Las más cercanas a donde estás, en línea recta:' : lejos ? `Ahora no estás cerca de ninguna comisaría de ${pais().nombre}. Estas son las del centro del mapa:` : 'Aún no sé dónde estás. Estas son las más cercanas al centro del mapa:'),
      ...l.slice(0, verTodos ? 8 : 3).map(ficha), !verTodos && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace'),
      enMallorca() ? el('p', { class: 'menor bloque' }, 'Datos de la ', enlace(comisarias.fuentes.es, 'Policía Nacional'), `, consultados el ${fecha(comisarias.consultado)}. No están los cuarteles de la Guardia Civil ni la Policía Local.`) : el('p', { class: 'menor bloque' }, `Datos del Ministerio del Interior, consultados el ${fecha(comisarias.consultado)}: `, enlace(comisarias.fuentes.m, 'Montevideo'), ', ', enlace(comisarias.fuentes.d, 'Maldonado'), ', ', enlace(comisarias.fuentes.t, 'Rocha'), '. La situación en el mapa es de OpenStreetMap y Wikidata. Pueden cambiar.')];
  }
  function compartirGuia() {
    const url = location.origin + location.pathname + '#robo';
    if (navigator.share) navigator.share({ title: 'Me han robado: qué hacer en ' + pais().nombre, url }).catch(() => {});
    else copiar(url, () => { mensaje = 'Enlace copiado.'; pintar(); });
  }
  function vistaRobo() {
    const paso = (t, ...h) => el('li', {}, el('b', {}, t), ...h);
    return [cabecera('a-robo', 'Me han robado', `Qué hacer en ${pais().nombre}, por orden`),
      el('div', { class: 'par' }, botonesSos(), boton('Comisaría más cercana', abrirComisaria, 'gordo claro', 'policia')),
      el('ol', { class: 'bloque pasos-robo' },
        paso('Ponte a salvo.', el('p', {}, `No persigas a nadie. Entra en un sitio con gente. Si hay peligro o alguien herido, llama al ${sosTexto()}.`)),
        paso('Bloquea el móvil desde otro.', el('p', {}, el('b', {}, 'iPhone: '), 'entra en ', enlace('https://www.icloud.com/find', 'iCloud.com/find'), ', elige el iPhone y toca «Marcar como perdido». No te pide código de verificación.'),
          el('p', {}, 'No lo quites de Buscar ni dejes tu teléfono en el mensaje. ', enlace('https://support.apple.com/es-es/120837', 'Guía de Apple')),
          el('p', {}, el('b', {}, 'Android: '), enlace('https://android.com/lock', 'android.com/lock'), ', con tu número de teléfono, si lo tenías activado.')),
        paso('Llama a tu operador.', el('p', {}, 'Pide que bloqueen la línea y también el móvil, con su número IMEI.')),
        paso('Bloquea las tarjetas.', el('p', {}, 'Desde la app del banco en otro móvil, o por teléfono.')),
        enMallorca() ? paso('Pon la denuncia.', el('p', {}, 'Ve a una comisaría con tu DNI o pasaporte, si lo tienes, y pide una copia: el seguro te la puede pedir. En los pueblos, a la Guardia Civil.'),
          el('p', {}, 'Si no hubo violencia, algunas se pueden empezar por internet: ', enlace('https://www.policia.es/_es/denuncias.php', 'Policía Nacional'), '.')) : paso('Pon la denuncia.', el('p', {}, 'Ve a una comisaría con tu pasaporte, si lo tienes, y pide una copia: el seguro te la puede pedir.'),
          el('p', {}, 'También hay ', enlace('https://denuncia.minterior.gub.uy/', 'denuncia por internet'), ', pero no sé si acepta pasaportes extranjeros.'),
          el('p', {}, 'Atención al turista de la policía: ', el('a', { href: 'tel:08008226' }, '0800 8226'), ', según la ', enlace('https://www.exteriores.gob.es/Embajadas/montevideo/es/ViajarA/Paginas/Seguridad-y-otros-aspectos.aspx', 'Embajada de España'), '.')),
        enMallorca() ? paso('¿También el DNI?', el('p', {}, 'Dilo en la denuncia. Para renovarlo, pide cita en ', enlace('https://www.citapreviadnie.es', 'citapreviadnie.es'), '.')) : paso('¿También el pasaporte?', el('p', {}, 'Avisa a tu consulado. El de España tiene un teléfono de urgencias, las 24 horas: ', el('a', { href: tel('094526613') }, '094 526 613'), '. ', enlace('https://www.exteriores.gob.es/Consulados/montevideo/es/Consulado/Paginas/Horario%2C-Localizacion-y-Contacto.aspx', 'Consulado'))),
        paso('No te fíes de los mensajes.', el('p', {}, 'Apple nunca te escribe para decir que ha encontrado tu móvil. No des códigos ni contraseñas, y no vayas a buscarlo tú.'))),
      el('div', { class: 'bloque' }, el('h3', {}, 'Déjalo hecho antes de salir'), el('ul', { class: 'pasos-icono' },
        el('li', {}, 'Comprueba que tienes activados «Buscar mi iPhone» y «Protección en caso de robo».'),
        el('li', {}, 'Marca *#06# y apunta el IMEI en papel, con los teléfonos de tu operador y de tu banco.'),
        el('li', {}, 'Comprueba que recuerdas la contraseña de tu cuenta de Apple.'),
        el('li', {}, 'Envía esta guía a quien viaje contigo. Si te roban el móvil, no la tendrás a mano.'))),
      el('div', { class: 'par' }, boton('Enviar esta guía', compartirGuia, 'gordo claro')),
      el('p', { class: 'menor bloque' }, 'Fuentes consultadas el 28 dic 2026.')];
  }

  // ---------- avisos con la app cerrada ----------
  // El móvil da su dirección de avisos y las zonas elegidas al servicio de la carpeta avisos/, que mira las noticias y avisa.
  const SERVICIO = 'https://vigia-avisos.netlify.app/movil';
  const REGIONES = { montevideo: 'Montevideo', maldonado: 'Maldonado', rocha: 'Rocha', mallorca: 'Mallorca' };
  let avisa = { z: ['@montevideo', '@maldonado', '@rocha', '@mallorca'], si: false, falta: false }, suscrito = null, ocupado = '', zonasAbiertas = false, esperaZonas = null;
  try { const a = JSON.parse(localStorage.getItem('avisos')); if (a && !a.k && Array.isArray(a.z)) avisa = { ...avisa, ...a }; } catch { /* navegación privada */ }
  const guardarAvisa = () => { try { localStorage.setItem('avisos', JSON.stringify(avisa)); } catch { /* navegación privada */ } };
  const puedeAvisar = 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
  const a64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const de64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function servicio(datos) {
    const r = await fetch(SERVICIO, { signal: AbortSignal.timeout(15000), credentials: 'omit', ...(datos && { method: 'POST', body: JSON.stringify(datos) }) });
    if (!r.ok) throw Object.assign(new Error('servicio de avisos: ' + r.status), { status: r.status });
    return r.json();
  }
  const guardarMovil = () => { const s = suscrito.toJSON(); return servicio({ que: 'guardar', e: s.endpoint, p: s.keys.p256dh, a: s.keys.auth, z: avisa.z }); };
  async function suscribir() {
    const reg = await navigator.serviceWorker.ready, { clave } = await servicio(), ya = await reg.pushManager.getSubscription();
    const misma = ya?.options?.applicationServerKey && a64(ya.options.applicationServerKey) === clave;
    if (ya && !misma) await ya.unsubscribe();
    suscrito = misma ? ya : await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: de64(clave) });
    await guardarMovil();
    if (avisa.e && avisa.e !== suscrito.endpoint) servicio({ que: 'borrar', e: avisa.e }).catch((x) => console.warn(x)); // la dirección vieja, para no avisar dos veces
    avisa.e = suscrito.endpoint; avisa.si = true; avisa.falta = false; guardarAvisa();
  }
  // Al abrir la app: si el móvil ha perdido los avisos o quedó algo sin guardar, se arregla solo.
  async function mirarAvisos() {
    if (puedeAvisar && !ocupado) try {
      suscrito = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null;
      if (avisa.si && Notification.permission === 'granted' && navigator.onLine) { if (!suscrito) await suscribir(); else if (avisa.falta) await guardarZonas(); }
    } catch (e) { console.warn(e); }
    if (panel === 'avisos') pintar();
  }
  async function tarea(nombre, fn, fallo) {
    if (ocupado) return;
    ocupado = nombre; mensaje = ''; pintar();
    try { await fn(); } catch (e) { console.warn(e); mensaje = navigator.onLine ? fallo : 'No hay conexión. Prueba cuando tengas internet.'; }
    ocupado = ''; pintar();
  }
  const activarAvisos = () => {
    const permiso = Notification.requestPermission(); // el iPhone solo lo permite justo al tocar
    return tarea('activar', async () => {
      if ((await permiso) !== 'granted') { mensaje = `No has dado permiso. ${ANDROID ? 'En Android: toca el icono a la izquierda de la dirección, Permisos, y activa las notificaciones. Si abres Vigía desde su icono, están en Ajustes del móvil, Notificaciones.' : 'En el iPhone: Ajustes, Notificaciones, Vigía, y activa «Permitir notificaciones».'}`; return; }
      await suscribir();
    }, 'No se han podido activar los avisos. Prueba otra vez en un rato.');
  };
  const probarAviso = () => tarea('probar', async () => {
    let r;
    try { r = await servicio({ que: 'probar', e: suscrito.endpoint }); } catch (e) { if (e.status !== 404) throw e; await guardarMovil(); r = await servicio({ que: 'probar', e: suscrito.endpoint }); }
    mensaje = r.ok ? 'Aviso de prueba enviado. Te llega en unos segundos.' : 'El móvil no ha aceptado el aviso. Apágalos y actívalos otra vez.';
  }, 'No se ha podido enviar la prueba. Prueba otra vez en un rato.');
  const apagarAvisos = () => tarea('apagar', async () => {
    const e = suscrito?.endpoint;
    avisa.si = false; delete avisa.e; guardarAvisa();
    await suscrito?.unsubscribe(); suscrito = null; mensaje = 'Avisos apagados en este móvil.';
    if (e) await servicio({ que: 'borrar', e }).catch((x) => console.warn(x)); // si falla, se borra solo al primer aviso que no llegue
  }, 'No se han podido apagar. Prueba otra vez.');
  async function guardarZonas() {
    avisa.falta = true; guardarAvisa();
    if (!avisa.z.length) return;
    const z = avisa.z.join('|');
    try { await guardarMovil(); if (z === avisa.z.join('|')) avisa.falta = false; } catch (e) { console.warn(e); }
    guardarAvisa();
    if (panel === 'avisos') pintar();
  }
  function elegirZona(k, si) {
    avisa.z = avisa.z.filter((x) => x !== k); if (si) avisa.z.push(k);
    if (avisa.si && suscrito) { avisa.falta = true; clearTimeout(esperaZonas); esperaZonas = setTimeout(guardarZonas, 900); }
    guardarAvisa(); mensaje = ''; pintar();
  }
  const casilla = (k, t, dentroDe) => el('label', { class: 'casilla' }, el('input', { type: 'checkbox', checked: avisa.z.includes(k) || avisa.z.includes(dentroDe), disabled: avisa.z.includes(dentroDe), onchange: (e) => elegirZona(k, e.target.checked) }), el('span', {}, t));
  function vistaAvisos() {
    const cab = cabecera('campana', 'Avisos en el móvil', 'Aunque la app esté cerrada');
    if (!puedeAvisar) return [cab, el('p', { class: 'bloque' }, ANDROID ? 'Este navegador no permite avisos de webs. Prueba con Chrome.' : instalada ? 'Este móvil no permite avisos de webs. En el iPhone hace falta iOS 16.4 o posterior.' : 'Primero pon el icono en la pantalla de inicio y abre Vigía desde ahí. En Safari el iPhone no deja recibir avisos.'), !instalada && !ANDROID && el('div', { class: 'par' }, boton('Cómo poner el icono', () => abrirPanel('sinred'), 'gordo', 'bajar'))];
    const hecho = !!(avisa.si && suscrito), b = (t, fn, nombre, clase = 'gordo') => el('button', { type: 'button', class: clase, disabled: !!ocupado || !avisa.z.length, onclick: fn }, ocupado === nombre ? 'Un momento…' : t);
    return [cab,
      el('p', { class: 'bloque' }, hecho ? 'Activados. Te avisa cuando la prensa publica un robo o un suceso en tus zonas.' : 'Te llega un aviso cuando la prensa publica un robo o un suceso en las zonas que elijas.'),
      el('div', { class: 'par' }, hecho ? b('Probar aviso', probarAviso, 'probar', 'gordo claro') : b('Activar avisos', activarAvisos, 'activar')),
      el('div', { class: 'bloque' }, el('h3', {}, 'Tus zonas'), Object.entries(REGIONES).map(([r, t]) => casilla('@' + r, r === 'montevideo' ? 'Todo Montevideo' : r === 'mallorca' ? 'Toda Mallorca' : `Toda la costa de ${t}`)),
        el('details', { open: zonasAbiertas, ontoggle: (e) => { zonasAbiertas = e.target.open; } }, el('summary', {}, 'Elegir barrios y pueblos'),
          Object.entries(REGIONES).map(([r, t]) => [el('h3', {}, t), zonas.filter((z) => z.properties.region === r && z.properties.nombre !== 'Palma (otras zonas)').map((z) => z.properties.nombre).sort((x, y) => x.localeCompare(y, 'es')).map((n) => casilla(n, n, '@' + r))])),
        !avisa.z.length ? el('p', { class: 'menor' }, 'Elige al menos una zona.') : hecho && el('p', { class: 'menor' }, avisa.falta ? 'Guardando… Sin conexión se guarda la próxima vez que abras la app.' : 'Zonas guardadas.')),
      el('p', { class: 'menor bloque' }, 'No son avisos en directo: una noticia puede tardar horas en salir, y muchas no salen nunca. El aviso no sabe dónde estás.'),
      hecho && el('button', { type: 'button', class: 'enlace', disabled: !!ocupado, onclick: apagarAvisos }, 'Apagar los avisos')];
  }

  // ---------- Atajos del iPhone: aviso al llegar a una zona ----------
  const copiar = (texto, bien) => (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject(new Error('sin portapapeles'))).then(bien).catch(() => { mensaje = 'No se ha podido copiar. Prueba otra vez.'; pintar(); });
  const radio = (z) => { // círculo de la misma superficie que la zona
    const m2 = anillos(z.geometry).reduce((s, p) => s + Math.abs(p[0].reduce((a, [x, y], i, r) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2) * 110950 * 111320 * Math.cos(z.centro[0] * Math.PI / 180), 0);
    return Math.max(100, Math.round(Math.sqrt(m2 / Math.PI) / 100) * 100);
  };
  const DEPARTAMENTO = Object.assign({}, ...Object.values(TIERRAS).map((t) => t.donde));
  function vistaAtajos() {
    const peor = (z) => Math.max(z.properties.dia, z.properties.noche), de = posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? [posicion.lat, posicion.lon] : pais().centro;
    const l = zonas.filter((z) => z.tierra === tierra && peor(z) >= 2).map((z) => ({ z, d: Rutas.metrosEntre(de, z.centro) })).sort((a, b) => a.d - b.d), v = verTodos ? l : l.slice(0, 8);
    const ficha = ({ z }) => {
      const n = z.properties.nombre, soloNoche = z.properties.dia < 2, corto = n.split(', ')[0].replace(/ \(.*/, ''), texto = `${corto}: ${NOMBRE[peor(z)].toLowerCase()}${soloNoche ? ' de noche' : ''}. ${recomienda(z, soloNoche ? 'noche' : z.properties.noche >= z.properties.dia ? 'noche' : 'dia')}`;
      return el('details', { class: 'zona-atajo' }, el('summary', {}, el('span', {}, el('i', { n: peor(z) }), n, soloNoche && el('span', { class: 'menor' }, ' · de noche'))),
        el('p', {}, 'Ubicación: ', el('b', {}, `${corto}, ${DEPARTAMENTO[z.properties.region]}`)), el('p', {}, 'Tamaño del círculo: ', el('b', {}, `unos ${metros(radio(z))}`), ' desde el centro'),
        soloNoche && el('p', {}, 'Horario: ', el('b', {}, 'de 20:00 a 6:00')), el('p', {}, 'Texto: ', el('b', {}, `«${texto}»`)),
        el('div', { class: 'dos' }, el('button', { type: 'button', class: 'billete', onclick: (e) => copiar(`${corto}, ${DEPARTAMENTO[z.properties.region]}`, () => { e.target.textContent = 'Copiada'; }) }, 'Copiar ubicación'), el('button', { type: 'button', class: 'billete', onclick: (e) => copiar(texto, () => { e.target.textContent = 'Copiado'; }) }, 'Copiar texto')));
    };
    return [cabecera('atajo', 'Aviso al llegar a una zona', 'Funciona con la app cerrada'),
      el('p', { class: 'bloque' }, 'Una web no puede seguirte con el móvil guardado, pero la app Atajos del iPhone sí. Se prepara una vez por zona, a mano. Con 3 o 4 zonas basta.'),
      el('div', { class: 'bloque' }, el('h3', {}, 'Cómo se hace'), el('ol', { class: 'pasos-icono' },
        el('li', {}, 'Abre ', el('b', {}, 'Atajos'), ' y toca ', el('b', {}, 'Automatización'), '. Si ya tienes alguna, toca +.'), el('li', {}, 'Elige ', el('b', {}, 'Llegar'), '.'),
        el('li', {}, 'En la ubicación, busca la de la lista de abajo. Mira que caiga en su sitio y arrastra el círculo azul hasta el tamaño que pone.'), el('li', {}, 'Si pone horario, elige ese intervalo de tiempo.'),
        el('li', {}, 'Elige ', el('b', {}, 'Ejecutar inmediatamente'), ' (o apaga «Solicitar confirmación») y toca Siguiente.'), el('li', {}, 'Añade la acción ', el('b', {}, 'Mostrar notificación'), ', y pega el texto.'), el('li', {}, 'Si quieres que vibre, busca también la acción ', el('b', {}, 'Vibrar dispositivo'), ' y añádela. Pruébala con el móvil bloqueado antes de fiarte.')),
        el('p', { class: 'menor' }, 'Los nombres pueden cambiar un poco según tu versión de iOS. ', enlace('https://support.apple.com/es-es/guide/shortcuts/apdfbdbd7123/ios', 'Guía de Apple'))),
      el('div', { class: 'bloque' }, el('h3', {}, posicion ? 'Zonas con aviso, por cercanía' : 'Zonas con aviso, desde ' + pais().deCentro), v.map(ficha), l.length > v.length && boton(`Ver las ${l.length}`, () => { verTodos = true; pintar(); }, 'enlace')),
      el('p', { class: 'menor bloque' }, 'El círculo no sigue la forma exacta del barrio, y a veces el iPhone avisa tarde o no avisa. Es una ayuda: mira el mapa antes de salir.')];
  }

  // Abrir la app desde un aviso o un enlace: «#noticias», «#noticia=enlace», «#robo» o «#comisaria».
  function irAviso(hash) {
    const directo = { '#robo': 'robo', '#comisaria': 'comisaria', '#sos': 'sos' }[hash];
    if (directo && !guia) { history.replaceState(null, '', location.pathname + location.search); abrirPanel(directo); if (directo === 'comisaria') pedirComisarias(); return; }
    if (/^#v(iaje)?=/.test(hash || '')) { history.replaceState(null, '', location.pathname + location.search); if (!guia) recibirViaje(hash); return; } // la dirección no se queda con el itinerario
    const m = /#noticia(?:s|=(.+))$/.exec(hash || '');
    if (!m) return;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (guia) return; // si te está guiando, no se cambia la pantalla
    let url = '';
    try { url = decodeURIComponent(m[1] || ''); } catch { /* enlace cortado */ }
    pedirNoticias().then(() => {
      pintarAvisos();
      const n = noticias.find((x) => x.url === url), a = n && avisos.find((x) => x.url === url);
      document.querySelector('dialog[open]')?.close();
      if (a) { panel = null; mensaje = ''; siguiendo = false; elegido = { aviso: a }; abrirHoja(); pintar(); encuadrar([[a.lat, a.lon]], 16); } else abrirPanel('noticias');
    });
  }
  navigator.serviceWorker?.addEventListener('message', (e) => { if (typeof e.data?.ir === 'string') irAviso(e.data.ir); });
  addEventListener('hashchange', () => irAviso(location.hash));

  // La app se guarda sola. Una versión nueva se pone al abrir; si estás usándola, se ofrece y decides tú.
  if ('serviceWorker' in navigator) {
    const sw = navigator.serviceWorker, habia = !!sw.controller;
    let nueva = null, recargando = false;
    const activar = () => nueva?.postMessage('activar');
    const llega = (w) => {
      nueva = w;
      if (performance.now() < 6000 && !destino && !elegido && !guia && !panel && !document.querySelector('dialog[open]') && $('buscador').hidden) activar();
      else $('nueva').hidden = false;
    };
    $('nueva').onclick = activar;
    sw.addEventListener('controllerchange', () => { if (habia && !recargando) { recargando = true; location.reload(); } });
    // La primera vez, lo de Mallorca o los restaurantes se ha pedido antes de que hubiera quien lo guardara: se pide otra vez para tenerlo sin conexión.
    if (!habia) sw.addEventListener('controllerchange', () => { for (const x of performance.getEntriesByType('resource')) if (/\/data\/(red|transporte|trazos|locales|fichas|contacto)-\w+\.json/.test(x.name)) fetch(x.name).catch(() => {}); }, { once: true });
    sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      if (reg.waiting && habia) llega(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && habia) llega(w); if (w.state === 'activated') mirarGuardado(); });
      });
      let ultima = Date.now();
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > 3600000) { ultima = Date.now(); reg.update().catch(() => {}); } });
    }).catch((e) => console.warn(e));
  }

  // ---------- caminar ----------
  let bloqueo = null;
  const pedirPantalla = () => { navigator.wakeLock?.request('screen').then((b) => { guia ? (bloqueo = b) : b.release(); }).catch(() => {}); };
  const soltarPantalla = () => { bloqueo?.release().catch(() => {}); bloqueo = null; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && guia) pedirPantalla(); });
  function empezar() {
    if (origen && posicion && Rutas.metrosEntre([origen.lat, origen.lon], [posicion.lat, posicion.lon]) > 300) { mensaje = 'Estás lejos de la salida elegida. Cambia la salida a «Donde estoy» para que te guíe.'; pintar(); $('contenido').scrollTop = 0; return; }
    if (cuando) { // se sale ya: vuelven a contar los avisos de ahora
      const era = viaje?.cual;
      cuando = null; elegidoModo = true; porLargo = false; porNoche = null; calcular();
      if (era && viaje && !viaje.fallo) viaje.cual = era;
    }
    origen = null;
    guia = { fuera: 0 };
    pedirPantalla();
    if (posicion) avanzar(); else ubicar();
    siguiendo = true;
    ponerHoja(false); // encogida: lo que importa ahora es el mapa
    $('contenido').scrollTop = 0;
    pintar();
    if (posicion) encuadrar([[posicion.lat, posicion.lon]], 17);
  }
  function avanzar() {
    if (!guia || !posicion || !viaje || viaje.fallo) return;
    let q = Rutas.proyectar(actual().linea, posicion.lat, posicion.lon);
    if (q.d > 60 + Math.min(posicion.precision, 60)) {
      if (++guia.fuera >= 2) { // se ha salido: otro camino desde aquí, con el mismo criterio
        const era = viaje.cual;
        calcularCamino(); guia.fuera = 0;
        if (!viaje || viaje.fallo) { guia = null; soltarPantalla(); return; }
        viaje.cual = era;
        q = Rutas.proyectar(actual().linea, posicion.lat, posicion.lon);
      }
    } else guia.fuera = 0;
    let s = 0;
    const cs = actual().calles, i = cs.findIndex((c) => (s += c.metros) > q.s);
    Object.assign(guia, { quedan: q.total - q.s, calle: cs[i < 0 ? cs.length - 1 : i], luego: i < 0 ? null : cs[i + 1], giro: s - q.s, llegado: q.total - q.s < 30 && q.d < 60 });
  }
  function vistaGuia() {
    const parar = () => { guia = null; soltarPantalla(); pintar(); };
    if (guia.quedan === undefined) return [cartel('0', '', 'Buscando tu ubicación…', 'Sal a un sitio abierto.', parar)];
    const z = zonaEn(posicion.lat, posicion.lon);
    if (guia.llegado) return [cartel(clase(z), z && z.properties.nombre, 'Has llegado', destino.nombre), el('div', { class: 'par' }, boton('Terminar', quitarDestino))];
    return [...tirasCerca(),
      cartel(clase(z), z ? `${z.properties.nombre}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos de esta zona', guia.calle.nombre || 'Calle sin nombre', guia.luego ? `En ${metros(guia.giro)}, ${guia.luego.nombre || 'calle sin nombre'}` : 'Sigue hasta el final', null),
      el('p', { class: 'salida' }, el('b', {}, `Quedan ${tiempo(guia.quedan)}, ${metros(guia.quedan)}`), boton('Parar', parar, '')),
      pasos(), bloque('Precauciones', precauciones(z))];
  }

  // ---------- pintar ----------
  // ---------- mientras alguien escribe, la pantalla no se repinta sola ----------
  // El GPS, las noticias o los buses en directo piden repintar cuando quieren. Si se está escribiendo, se deja para cuando se salga del campo.
  const CAMPO = 'input:not([type=checkbox]):not([type=radio]),textarea,select', SUELTOS = ['enlace-viaje', 'codigo-estancia', 'viaje-cambio']; // sueltos: lo escrito solo está en el campo
  const DE_FECHA = /^(date|time|datetime-local)$/;
  let gesto = false, aplazado = false, relojFecha = null;
  const escribiendo = () => { const a = document.activeElement; return a && $('contenido').contains(a) && a.matches(CAMPO) ? a : null; };
  const pantallaDe = () => `${!!guia}|${destino?.lat}|${destino?.lon}`;
  const deLaPersona = () => { gesto = true; setTimeout(() => { gesto = false; }); };
  function esperarEscritura() {
    const a = escribiendo();
    if (!a || elegido !== elegidoAntes || panel !== panelAntes || pantallaDe() !== pintado) return (aplazado = false);
    // La rueda de fecha del iPhone avisa a cada vuelta: si se repinta, se cierra a medias.
    const rueda = gesto && ESIPHONE && DE_FECHA.test(a.type);
    if (gesto && !rueda) return (aplazado = false);
    if (rueda) { clearTimeout(relojFecha); relojFecha = setTimeout(() => { if (aplazado) { escribiendo()?.blur(); pintarYa(); } }, 2500); }
    return (aplazado = true);
  }
  const pintarYa = () => { if (aplazado && !escribiendo()) { aplazado = false; pintar(); } };
  document.addEventListener('click', (e) => {
    deLaPersona();
    // En el iPhone, tocar un botón no quita el teclado: se sale del campo para que se vea lo que contesta.
    if (e.target.closest?.('button,a,summary')) escribiendo()?.blur();
  }, true);
  for (const t of ['change', 'submit']) document.addEventListener(t, deLaPersona, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') deLaPersona(); }, true);
  $('contenido').addEventListener('focusout', () => setTimeout(pintarYa, 400)); // un poco después, para no quitar el botón que se está tocando

  // ---------- el GPS preciso gasta batería: se apaga en las pantallas que no lo usan ----------
  const SIN_GPS = new Set(['divisas', 'avisos', 'atajos', 'sinred', 'borrar', 'noticias', 'viajes', 'compartir', 'recibido', 'largos']);
  let gpsEnPausa = false;
  function mirarGps() {
    const sobra = !guia && SIN_GPS.has(panel);
    if (sobra && vigilando !== null) { navigator.geolocation.clearWatch(vigilando); vigilando = null; gpsEnPausa = true; $('ubicar').classList.remove('busca-gps'); }
    else if (!sobra && gpsEnPausa) vigilar();
  }

  function pintar() {
    mirarGps();
    if (Tarjetas.activa) return; // se repinta al soltar la tarjeta
    if (esperarEscritura()) return;
    aplicarHora();
    const c = $('contenido'), abiertos = new Set([...c.querySelectorAll('details[open] summary')].map((s) => s.textContent)), alto = c.scrollTop;
    let v;
    document.body.classList.toggle('marcando', !guia && (panel === 'nueva' || panel === 'marcar')); // los iconos no se tocan: el dedo va al mapa
    if (guia) v = vistaGuia();
    else if (panel) v = vistaPanel();
    else if (elegido?.aviso) v = vistaAviso();
    else if (elegido?.sitio) v = vistaSitio();
    else if (elegido?.puesto) v = vistaPuesto();
    else if (elegido?.parada) v = vistaParada();
    else if (elegido?.local || elegido?.lugar) v = vistaLocal();
    else if (elegido?.estancia) v = vistaEstancia();
    else if (elegido?.apunte) v = vistaApunte();
    else if (elegido) v = vistaZona();
    else if (destino) v = vistaDestino();
    else if (posicion) v = vistaAqui();
    else v = vistaInicio();
    const partes = [mensaje && el('p', { class: 'cerca' }, el('i', { n: 1 }), el('span', {}, mensaje)), ...v].flat(2).filter(Boolean);
    const corrida = c.querySelector('.fotos')?.scrollLeft;
    const escrito = SUELTOS.map((id) => [id, $(id)?.value]).filter(([, t]) => t);
    c.replaceChildren(...partes);
    for (const [id, t] of escrito) if ($(id) && !$(id).value) $(id).value = t;
    if (corrida) { const f = c.querySelector('.fotos'); if (f) f.scrollLeft = corrida; }
    for (const d of c.querySelectorAll('details')) d.open = abiertos.has(d.querySelector('summary').textContent);
    for (const f of c.querySelectorAll('.fila-dias')) { const b = f.querySelector('[aria-pressed=true]'); if (b) f.scrollLeft = b.offsetLeft - (f.clientWidth - b.offsetWidth) / 2; }
    c.scrollTop = alto; medirBaja();
    $('busca-texto').textContent = destino ? destino.nombre : '¿A dónde vas?';
    dibujar(); pintarChips(); colocarEstancias(); colocarPlan();
    const ahora = pantallaDe();
    if (ahora !== pintado) { pintado = ahora; acomodar(); }
    if (elegido !== elegidoAntes || panel !== panelAntes) { elegidoAntes = elegido; panelAntes = panel; acomodar(); }
  }

  // ---------- hoja ----------
  const hoja = $('hoja'), asa = $('asa');
  const cont = $('contenido'), quieto = matchMedia('(prefers-reduced-motion:reduce)'), ancha = matchMedia('(min-width:800px)');
  const encogida = () => hoja.classList.contains('mini');
  // Encogida se ve solo lo primero (el cartel). Guiando se queda entera: es corta y dice por dónde seguir.
  function medirBaja() {
    if (!encogida()) return;
    let h = 0;
    if (!guia) for (const x of cont.children) { if (!x.offsetHeight) continue; h = x.offsetTop - cont.offsetTop + x.offsetHeight; if (h >= 90) break; }
    cont.style.setProperty('--baja', guia ? '43dvh' : Math.min(h, 170) + 12 + (cont.querySelector('.par.fija')?.offsetHeight || 0) + 'px');
  }
  function ponerHoja(abierta) { hoja.classList.toggle('mini', !abierta); asa.setAttribute('aria-expanded', String(abierta)); if (!abierta) cont.scrollTop = 0; medirBaja(); }
  const abrirHoja = () => { ponerHoja(true); cont.scrollTop = 0; };
  // Con el dedo: la hoja lo sigue y, al soltar, termina sola el recorrido.
  function moverHoja(abierta, desde = cont.offsetHeight) {
    const cambia = abierta === encogida();
    cont.style.height = cont.style.maxHeight = '';
    ponerHoja(abierta);
    const h = cont.offsetHeight;
    if (!quieto.matches && Math.abs(h - desde) > 1) cont.animate([{ height: desde + 'px', maxHeight: 'none' }, { height: h + 'px', maxHeight: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (!cambia) return;
    altoHoja = hoja.offsetHeight - cont.offsetHeight + h; irAMiPunto(abierta); altoHoja = 0;
  }
  // Al bajarla, el mapa vuelve a tu punto exacto; al subirla, al camino entero. Si estás mirando otro sitio, el mapa no se mueve.
  function irAMiPunto(abierta) {
    if (abierta) { if (destino && !guia && siguiendo) { siguiendo = false; verCamino(); } return; }
    if (panel || origen || (elegido && !elegido.estancia)) return;
    if (!posicion) { if (destino || elegido) { siguiendo = true; vigilar(); } return; }
    if (tierraDe(posicion.lat, posicion.lon) !== tierra) return;
    siguiendo = true;
    encuadrar([[posicion.lat, posicion.lon]], Math.max(17, mapa.getZoom()));
  }
  let tira = null; // el gesto: {x, y, y0, va, mini, h, min, max, yy, t, v}
  const agarrar = (x, y) => { tira = { x, y, y0: y, va: false, mini: encogida() }; };
  function empezarArrastre(y) {
    const { mini } = tira, h = cont.offsetHeight, baja = cont.scrollTop;
    // La otra altura se mide sin que se llegue a ver el cambio.
    ponerHoja(mini); const otra = cont.offsetHeight; ponerHoja(!mini); cont.scrollTop = baja;
    Object.assign(tira, { va: true, y, h, min: Math.min(h, otra), max: Math.max(h, otra), yy: y, t: performance.now(), v: 0 }); // desde aquí, sin salto
  }
  function arrastrar(y) {
    const t = performance.now(), d = tira.h + tira.y - y, fuera = d > tira.max ? d - tira.max : d < tira.min ? d - tira.min : 0;
    tira.v = 0.6 * tira.v + 0.4 * (tira.yy - y) / Math.max(1, t - tira.t); tira.yy = y; tira.t = t;
    if (tira.mini) hoja.classList.remove('mini');
    cont.style.maxHeight = 'none';
    cont.style.height = Math.max(40, d - fuera * 0.75) + 'px'; // en los topes cede un poco
  }
  function soltar() {
    const { va, v, y0, yy, mini } = tira, h = cont.offsetHeight, d = y0 - yy;
    tira = null;
    if (!va) return;
    if (mini) hoja.classList.add('mini');
    moverHoja(Math.abs(v) > 0.35 ? v > 0 : Math.abs(d) > 24 ? d > 0 : !mini, h); // basta un gesto corto
  }
  hoja.addEventListener('touchstart', (e) => {
    tira = null;
    if (e.touches.length === 1 && !ancha.matches && !e.target.closest('.flota,input,.leaflet-container,.mango')) agarrar(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  hoja.addEventListener('touchmove', (e) => {
    if (!tira) return;
    const { clientX: x, clientY: y } = e.touches[0], dy = y - tira.y, dx = x - tira.x;
    if (!tira.va) {
      if (Math.hypot(dx, dy) < 6) return;
      // Desde el contenido solo si no le toca a él: de lado, o con algo que desplazar, manda el contenido.
      const libre = e.target.closest('.asa') || (Math.abs(dy) > Math.abs(dx) && (tira.mini ? dy < 0 : dy > 0 && cont.scrollTop <= 0));
      if (!libre) { tira = null; return; }
      empezarArrastre(y);
    }
    if (e.cancelable) e.preventDefault();
    arrastrar(y);
  }, { passive: false });
  hoja.addEventListener('touchend', () => { if (tira) soltar(); });
  hoja.addEventListener('touchcancel', () => { if (tira) soltar(); });
  // Con ratón, solo desde el asa.
  asa.onpointerdown = (e) => { if (e.pointerType !== 'mouse') return; agarrar(e.clientX, e.clientY); asa.setPointerCapture(e.pointerId); };
  asa.onpointermove = (e) => { if (e.pointerType !== 'mouse' || !tira) return; if (!tira.va) { if (Math.abs(e.clientY - tira.y) < 6) return; empezarArrastre(e.clientY); } arrastrar(e.clientY); };
  asa.onpointerup = (e) => { if (e.pointerType !== 'mouse' || !tira) return; if (tira.va) asa.dataset.arrastre = '1'; soltar(); };
  asa.onclick = () => { if (asa.dataset.arrastre) delete asa.dataset.arrastre; else moverHoja(encogida()); };
  new ResizeObserver(() => document.documentElement.style.setProperty('--hoja', hoja.offsetHeight + 'px')).observe(hoja);

  // ---------- buscador ----------
  const q = $('q'), sugeridos = { includes: (n) => pais().sugeridos.includes(n) };
  let espera, resultados = [];
  const CIUDADES = ['Montevideo', 'Palma']; // el nivel de su barrio del centro no vale para la ciudad entera
  function fila(r, accion) {
    const ciudad = eligiendo === 'punto' && CIUDADES.includes(r.nombre) && r.tipo === 'lugar', z = r.yo || ciudad ? null : zonaEn(r.lat, r.lon), n = r.yo || ciudad ? 'yo' : clase(z);
    // El aviso sale ya en la lista, antes de elegir.
    const corto = { 3: 'Evitar a pie', 2: 'Mucha precaución', 1: 'Atención, puedes ir', bien: 'Buena fama, puedes ir', gen: 'Sin alertas oficiales', 0: 'Sin avisos destacados', sd: 'Sin datos' };
    const donde = r.yo ? '' : [...new Set([z && z.properties.nombre !== r.nombre && z.properties.nombre, r.detalle])].filter(Boolean).join(', ');
    return el('button', { type: 'button', class: 'fila', onclick: accion || (() => elegir(r)) },
      el('span', { class: 'ficho', n }, icono(r.yo ? 'aqui' : { zona: 'zona', lugar: 'lugar', reciente: 'hora' }[r.icono || r.tipo] || 'calle')),
      el('span', {}, el('b', {}, r.nombre), donde && el('span', { class: 'menor' }, donde), el('span', { class: 'aviso-corto' }, r.yo ? 'Usa la ubicación del móvil' : ciudad ? 'Cada barrio tiene su aviso' : corto[n])));
  }
  // ---------- parada de bus entre ciudades: se elige o se escribe ----------
  const filaParada = (r) => el('button', { type: 'button', class: 'fila', onclick: () => elegir(r) }, el('span', { class: 'ficho', n: 'yo' }, icono('bus')), el('span', {}, el('b', {}, r.titulo), el('span', { class: 'menor' }, r.sub)));
  function listarParadas(t) {
    const l = $('lista'), T = Transporte.datos.largos, k = eligiendo.slice(-1), otro = k === 'o' ? largo.d : largo.o;
    if (t.length < 2) {
      const orden = ['Montevideo', 'Maldonado', 'Rocha', 'Colonia', 'Canelones'], pos = (d) => (orden.indexOf(d) + 99) % 99, dep = [...new Set(T.lugares.map((x) => x[1]))].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
      resultados = [];
      l.replaceChildren(el('p', { class: 'menor', style: 'margin:8px 6px' }, 'Escribe un pueblo, una playa o una calle, o elige una parada.'), ...dep.flatMap((d) => [el('h3', {}, d), ...T.lugares.map((x, i) => ({ i, titulo: x[0], sub: d, d: x[1] })).filter((x) => x.d === d).sort((a, b) => a.titulo.localeCompare(b.titulo)).map(filaParada)]));
      return;
    }
    const nombres = Transporte.paradasQue(t).slice(0, 8), exacta = nombres.some((x) => Rutas.normal(x.nombre) === Rutas.normal(t));
    resultados = nombres.map((x) => ({ i: x.i, titulo: x.nombre, sub: x.depto }));
    // Lo que no es una parada se lleva a la más cercana que sirva.
    const vistos = new Set(nombres.map((x) => Rutas.normal(x.nombre)));
    const otros = exacta ? [] : buscarSitios(t).filter((r) => !vistos.has(Rutas.normal(r.nombre)) && vistos.add(Rutas.normal(r.nombre))).slice(0, 6).map((r) => {
      const p = Rutas.redDe(r.lat, r.lon)?.region === 'montevideo' ? { i: Transporte.lugar('Montevideo'), nombre: 'Montevideo' } : Transporte.paradaPara(r.lat, r.lon, otro, k === 'o');
      return p && p.i !== otro && { i: p.i, justo: r.tipo === 'zona' || r.tipo === 'lugar', titulo: r.nombre, sub: p.d === undefined ? 'Bus a Montevideo (Tres Cruces)' : `Parada con horario más cercana: ${p.nombre}, a ${metros(p.d)}`, nota: p.d === undefined ? `${r.nombre} está en Montevideo. Los buses suelen usar la terminal Tres Cruces.` : `${r.nombre} no tiene parada propia en estos horarios. Te enseño ${p.nombre}, a ${metros(p.d)} en línea recta.` };
    }).filter(Boolean);
    // Si el nombre escrito es un sitio exacto, va antes que las paradas que solo se parecen.
    const limpio = (x) => Rutas.normal(x).replace(/^(la|el|las|los) /, '');
    const justo = otros.filter((r) => r.justo && limpio(r.titulo) === limpio(t));
    otros.sort((a, b) => b.justo - a.justo);
    resultados = [...justo, ...resultados, ...otros.filter((r) => !justo.includes(r))];
    l.replaceChildren(...(resultados.length ? resultados.map(filaParada) : [el('p', { class: 'menor', style: 'margin:18px 6px' }, 'No encuentro nada parecido. Prueba con el pueblo más cercano.')]));
  }
  // ---------- un punto del viaje: pueblos de todo el país, y también calles y sitios ----------
  const PUNTOS = { uruguay: ['Montevideo', 'Colonia del Sacramento', 'Piriápolis', 'Punta del Este', 'José Ignacio', 'La Paloma', 'La Pedrera', 'Cabo Polonio', 'Punta del Diablo'], mallorca: ['Palma', 'Valldemossa', 'Deià', 'Sóller', 'Pollença', 'Alcúdia', 'Artà', 'Portocristo', 'Santanyí'] };
  function sitiosDeViaje(k) {
    const l = pueblos[k].map(([nombre, lat, lon, p, detalle]) => ({ tipo: 'lugar', pueblo: true, nombre, lat, lon, detalle, p: p * 0.6 }));
    for (const z of zonas) if (z.tierra === k && !['montevideo'].includes(z.properties.region) && !/otras zonas/.test(z.properties.nombre)) { const n = z.properties.nombre.replace(/ \(.*?\)$/, ''); if (!l.some((x) => Rutas.normal(x.nombre) === Rutas.normal(n) && Rutas.metrosEntre([x.lat, x.lon], z.centro) < 12000)) l.push({ tipo: 'zona', pueblo: true, nombre: n, lat: z.centro[0], lon: z.centro[1], detalle: '', p: 0.9 }); }
    return l;
  }
  function listarPuntos(t) {
    const v = Plan.viaje, l = $('lista'), ks = v?.puntos.length ? [tierraViaje(v)] : [tierra, ...Object.keys(TIERRAS).filter((k) => k !== tierra)];
    const conDedo = el('button', { type: 'button', class: 'fila', id: 'con-dedo', onclick: () => { cerrarBusca(); marcar({ n: t.slice(0, 60) }); } }, el('span', { class: 'ficho', n: 'yo' }, icono('aqui')), el('span', {}, el('b', {}, 'Elegirlo en el mapa'), el('span', { class: 'menor' }, t.length > 1 ? `Pones «${t.slice(0, 40)}» donde tú toques` : 'Tocas el sitio con el dedo')));
    if (t.length < 2) {
      resultados = [];
      return l.replaceChildren(conDedo, ...ks.flatMap((k) => { const todos = sitiosDeViaje(k); return [el('h3', {}, TIERRAS[k].nombre), ...PUNTOS[k].map((n) => todos.filter((x) => x.nombre === n).sort((a, b) => a.lat - b.lat)[0]).filter(Boolean).map((r) => fila(r))]; }),
        el('p', { class: 'menor', style: 'margin:18px 6px' }, 'O escribe cualquier pueblo, playa, calle o sitio.'));
    }
    const claves = Rutas.claves(t), puntos = (n) => { const p = Rutas.puntua(claves, Rutas.claves(n)); return p !== null ? p : (Rutas.parecido(t, n) ?? NaN) + 5; };
    const l1 = ks.flatMap((k, j) => sitiosDeViaje(k).map((x) => ({ ...x, p: puntos(x.nombre) + x.p + j }))).filter((x) => x.p >= -9).sort((a, b) => a.p - b.p).slice(0, 7);
    const otros = ks.includes(tierra) ? buscarSitios(t).filter((r) => !l1.some((x) => Rutas.normal(x.nombre) === Rutas.normal(r.nombre) && Rutas.metrosEntre([x.lat, x.lon], [r.lat, r.lon]) < 12000)).slice(0, 6) : [];
    const limpio = (x) => Rutas.normal(x).replace(/^(la|el|las|los) /, ''), justo = otros.filter((r) => limpio(r.nombre) === limpio(t));
    resultados = [...(l1[0]?.p < 2 ? [...l1, ...otros] : [...justo, ...l1, ...otros.filter((r) => !justo.includes(r))])];
    l.replaceChildren(conDedo, ...(resultados.length ? resultados.map((r) => fila(r)) : [el('p', { class: 'menor', style: 'margin:18px 6px' }, 'No encuentro nada con ese nombre. Tócalo tú en el mapa, o prueba con el pueblo más cercano.')]));
  }
  // Estaciones y paradas por su nombre, una vez cada una.
  let paradasNombre = null;
  function nombresParadas() {
    if (paradasNombre) return paradasNombre;
    const v = new Map();
    for (const p of Viajes.datos.paradas) {
      if (!p.rutas.length) continue;
      const tipo = Math.max(...p.rutas.map(([r]) => (r.linea.tipo === 3 ? 0 : r.linea.tipo))), n = paradaDe(p.nombre).replace(/ \d$/, ''), k = tipo ? `Estació ${n.replace(/^Estació /, '')} (${tipo === 2 && !p.rutas.some(([r]) => r.linea.tipo === 1) ? 'metro' : p.rutas.some(([r]) => r.linea.tipo === 2) ? 'tren y metro' : 'tren'})` : `Parada ${n}`;
      if (!v.has(k)) v.set(k, [k, p.lat, p.lon, tipo ? 0 : 0.6]); // entre iguales, antes la estación o el sitio que la parada de bus
    }
    return (paradasNombre = [...v.values()]);
  }
  // «Catedral de Palma» o «Teatro Solís, Montevideo»: si no sale nada, se prueba sin la ciudad.
  function buscarSitios(t) {
    const alias = { 'la seu': 'Catedral de Mallorca', 'la seu de mallorca': 'Catedral de Mallorca' }[Rutas.normal(t)], l = buscarTal(alias && enMallorca() ? alias : t);
    if (l.length) return l;
    const sin = Rutas.normal(t.split(',')[0]).replace(/ (de |en )?(palma( de mallorca)?|mallorca|montevideo|uruguay)$/, '');
    return sin.length > 2 && sin !== Rutas.normal(t) ? buscarTal(sin) : l;
  }
  function buscarTal(t) {
    const c = mapa.getCenter(), ref = posicion && Rutas.redDe(posicion.lat, posicion.lon) ? [posicion.lat, posicion.lon] : [c.lat, c.lng];
    const suyos = lugares.filter((x) => tierraDe(x[1], x[2]) === tierra);
    if (enMallorca() && Viajes.datos) suyos.push(...nombresParadas());
    const w = Rutas.normal(t).split(' ')[0];
    if (locales[tierra] && w.length > 2) suyos.push(...locales[tierra].l.filter((x) => (' ' + x.k).includes(' ' + w)).slice(0, 400).map((x) => [x.n, x.lat, x.lon, 0.8])); // un local solo va delante si se llama justo así
    return Rutas.buscar(t, { lugares: suyos, redes: pais().redes, ref, zonas: zonas.filter((z) => z.tierra === tierra).map((z) => ({ nombre: z.properties.nombre, detalle: '', lat: z.centro[0], lon: z.centro[1] })) });
  }
  function elegir(r) {
    if (eligiendo === 'estancia') { cerrarBusca(); if (r.suelto) { nueva.nombre.trim() ? (nueva.dir = r.suelto, nueva.punto = null) : (nueva.nombre = r.suelto); return pintar(); } if (nueva.q !== undefined && !nueva.nombre.trim() && r.tipo === 'lugar') nueva.nombre = r.nombre; ponerPunto(r.lat, r.lon, [r.nombre, r.detalle].filter(Boolean).join(', ')); encuadrar([[r.lat, r.lon]], 17); return; }
    // Un pueblo se añade tal cual. Una calle o un sitio se enseña antes, por si no cae donde es.
    if (eligiendo === 'punto') { cerrarBusca(); if (r.pueblo) nuevoPunto(r); else marcar({ n: r.nombre, lat: r.lat, lon: r.lon }); return; }
    if (eligiendo === 'plan') {
      cerrarBusca(); const i = hacer.anadir, x = { n: r.nombre, lat: r.lat, lon: r.lon };
      if (i === null) return apuntar(r.lat, r.lon, r.nombre);
      ponerEnDia(i, { ...x, h: '12:00', mio: true }); hacer.anadir = null; hacer.vista = 'viaje'; hacer.dia = i; hacer.punto = puntoDelDia(Plan.viaje, i); panel = 'hacer'; pintar(); verDia(); return;
    }
    if (eligiendo.startsWith('largo')) { const k = eligiendo.slice(-1); cerrarBusca(); largo = { ...largo, [k]: r.i, ['nota' + k]: r.nota || '' }; verTodos = false; pintar(); return; }
    const para = eligiendo; cerrarBusca(); para === 'origen' ? salirDe(r) : irA(r); }
  function listar() {
    const l = $('lista'), t = q.value.trim();
    $('borrar').hidden = !q.value;
    if (eligiendo.startsWith('largo')) return listarParadas(t);
    if (eligiendo === 'punto') return listarPuntos(t);
    if (t.length < 2) {
      const rec = guardado.leer();
      l.replaceChildren(...[
        eligiendo === 'origen' && fila({ yo: true, nombre: 'Donde estoy' }, () => { cerrarBusca(); origen = null; if (posicion) salirDe(null); else { pintar(); ubicar(); } }),
        rec.length && el('h3', {}, 'Recientes', boton('Borrar', () => { guardado.poner([]); listar(); }, 'enlace')),
        ...rec.map((r) => fila({ ...r, icono: 'reciente' })),
        el('h3', {}, 'Sitios'), ...lugares.filter((x) => sugeridos.includes(x[0])).map(([nombre, lat, lon]) => fila({ tipo: 'lugar', nombre, lat, lon })),
        el('p', { class: 'menor', style: 'margin:18px 6px' }, 'Escribe una calle con número, una esquina («' + pais().ejemplo + '»), un barrio, un pueblo o un lugar.'),
      ].filter(Boolean));
      return;
    }
    // Para un día del viaje, solo lo que esté por allí. Lo que no sale en el mapa se puede apuntar por su nombre.
    const punto = eligiendo === 'plan' && hacer.anadir !== null && Plan.viaje?.puntos[puntoDelDia(Plan.viaje, hacer.anadir)];
    resultados = buscarSitios(t).filter((r) => !punto || Rutas.metrosEntre([punto.lat, punto.lon], [r.lat, r.lon]) < 60000);
    const suelto = eligiendo === 'estancia' && nueva?.q !== undefined;
    const tal = suelto ? el('button', { type: 'button', class: 'fila', onclick: () => elegir({ suelto: t.slice(0, 60) }) }, el('span', { class: 'ficho', n: 'yo' }, icono('casa')), el('span', {}, el('b', {}, `Usar «${t}»`), el('span', { class: 'menor' }, 'Tal como lo escribes. Luego puedes tocar el sitio en el mapa'))) : punto && el('button', { type: 'button', class: 'fila', onclick: () => elegir({ nombre: t.slice(0, 80) }) }, el('span', { class: 'ficho', n: 'yo' }, icono('sitios')), el('span', {}, el('b', {}, `Apuntar «${t}»`), el('span', { class: 'menor' }, 'Solo el nombre, sin ponerlo en el mapa')));
    // «farmacia», «restaurantes», «súper»…: la lista de los más cercanos, lo primero.
    const pal = Rutas.normal(t).replace(/^(un|una|el|la|los|las) /, '').replace(/ (cerca|cercan[oa]s?|aqui).*$/, ''), cat = eligiendo === 'destino' && pal.length > 2 ? CATS.findIndex(([, n]) => n.split(' y ').some((x) => { const y = Rutas.normal(x); return (y.startsWith(pal) && (n !== 'Casas de cambio' || pal.length > 8)) || pal === y.replace(/e?s$/, ''); }) || (pal.startsWith('supermercado') && n === 'Súper') || ((pal === 'comer' && n === 'Restaurantes') || (/^((casas? de )?cambi(o|ar)( (de )?(moneda|dinero|divisas?|dolares|euros|pesos))?|divisas?|moneda)$/.test(pal) && n === 'Casas de cambio'))) : -1;
    const atajo = cat >= 0 && el('button', { type: 'button', class: 'fila', onclick: () => { cerrarBusca(); if (destino) quitarDestino(); verLocales(cat); } }, el('span', { class: 'ficho', n: 'yo' }, icono(CATS[cat][2])), el('span', {}, el('b', {}, CATS[cat][1] + ' cerca'), el('span', { class: 'menor' }, 'Ver la lista y el mapa')));
    const faltan = pais().redes.some((r) => !Rutas.redes[r]);
    l.replaceChildren(...(atajo ? [atajo] : []), ...resultados.map((r) => fila(r)), ...(tal ? [tal] : []), ...((resultados.length || atajo || tal) && !faltan ? [] : [el('p', { class: 'menor', style: 'margin:18px 6px' }, faltan ? 'Cargando el callejero…' : 'No encuentro nada con ese nombre. Prueba solo con la calle, o toca el punto en el mapa.')]));
  }
  function abrirBusca(para) {
    eligiendo = para; if (!para.startsWith('largo') && !['estancia', 'plan', 'punto'].includes(para)) panel = null;
    q.value = ''; q.placeholder = { estancia: nueva?.q !== undefined ? 'Calle y número, o el hotel' : 'Calle y número', plan: 'Nombre o calle del sitio', punto: '¿Qué pueblo o sitio vas a visitar?', origen: '¿Desde dónde sales?', 'largo-o': '¿De dónde sale el bus?', 'largo-d': '¿A dónde va el bus?' }[para] || '¿A dónde vas?';
    $('buscador').hidden = false;
    listar(); q.focus();
    cargarRedes(); cargarLocales().then(() => { if (!$('buscador').hidden && q.value) listar(); }).catch((e) => console.warn(e));
  }
  function cerrarBusca() { $('buscador').hidden = true; q.blur(); }
  $('cerrar-busca').addEventListener('click', () => { quiere = null; });
  $('abrir-busca').onclick = () => abrirBusca('destino');
  $('cerrar-busca').onclick = cerrarBusca;
  $('borrar').onclick = () => { q.value = ''; listar(); q.focus(); };
  $('buscador').onkeydown = (e) => { if (e.key === 'Escape') cerrarBusca(); };
  q.oninput = () => { clearTimeout(espera); espera = setTimeout(listar, 120); };
  $('caja').onsubmit = (e) => { e.preventDefault(); clearTimeout(espera); listar(); if (q.value.trim().length > 1 && resultados.length) elegir(resultados[0]); };

  // ---------- lo que no ha cargado: se puede reintentar a mano, y se pide solo al volver la conexión ----------
  function cae(k, t, fn) { caidos.set(k, { t, fn }); }
  function pedirOtraVez(k) { const x = caidos.get(k); caidos.delete(k); if (x) x.fn(); }
  function reintento(k) {
    const x = caidos.get(k);
    return x && el('div', { class: 'bloque reintento', role: 'status' }, el('p', {}, `${x.t} ${navigator.onLine ? 'Puede ser cosa de la conexión.' : 'No hay conexión: se cargará cuando vuelva.'}`), boton('Reintentar', () => { pedirOtraVez(k); pintar(); }, 'gordo claro', 'cambio'));
  }
  addEventListener('online', () => { if (!caidos.size) return; for (const k of [...caidos.keys()]) pedirOtraVez(k); pintar(); });

  function cargarRedes() {
    for (const r of pais().redes) {
      if (Rutas.redes[r]) continue;
      Rutas.cargar(r).then(() => {
        if (!$('buscador').hidden) listar();
        if (destino && viaje?.fallo) { calcular(); pintar(); if (viaje && !viaje.fallo) verCamino(); }
      }).catch((e) => { console.error(e); cae('callejero', 'No se ha podido cargar el callejero.', cargarRedes); if (destino) pintar(); });
    }
  }

  // ---------- día y noche ----------
  // Los avisos cambian al ponerse o salir el sol. Los colores de la pantalla cambian poco a poco durante el crepúsculo:
  // la primera mitad oscurece los colores de día y la segunda, los de noche, para que el texto siempre se lea.
  let tema = 'dia', aMano = false;
  const CIELO = {
    dia: { papel: ['#ffffff', '#d9cfee'], hundido: ['#f1f0f6', '#c7bbe2'], linea: ['#e4e2ec', '#b5a8d4'], suave: ['#625d78', '#443d5e'], enlace: ['#1a5fc0', '#143f8a'] },
    noche: { papel: ['#453b70', '#231d3f'], hundido: ['#554a84', '#322b54'], linea: ['#655a95', '#3d3563'], suave: ['#d6d0ec', '#b3adc9'], enlace: ['#b4e6fd', '#8dd6fa'] },
  };
  const mezcla = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  function pintarCielo() {
    const o = aMano ? Number(base === 'noche') : Sol.oscuro(Date.now(), ...alSol()), raiz = document.documentElement, medio = o > 0 && o < 1;
    tema = o < 0.5 ? 'dia' : 'noche';
    const t = tema === 'dia' ? o * 2 : o * 2 - 1;
    raiz.dataset.momento = tema;
    for (const [k, [a, b]] of Object.entries(CIELO[tema])) medio ? raiz.style.setProperty('--' + k, mezcla(a, b, t)) : raiz.style.removeProperty('--' + k);
    mapa.getPane('tilePane').style.filter = !medio ? '' : tema === 'dia' ? `brightness(${(1 - 0.32 * t).toFixed(2)}) sepia(${(0.22 * t).toFixed(2)})` : `brightness(${(1.55 - 0.55 * t).toFixed(2)})`;
    document.querySelector('meta[name=theme-color]').content = mezcla('#5cc8f5', '#231d3f', o);
    ponerFondo(tema);
  }
  // Con una hora de salida elegida, los avisos son los de esa hora mientras se mira ese viaje. La luz de la pantalla sigue siendo la de ahora.
  const conHora = () => !!(cuando && destino && !guia);
  const momentoSalida = () => aEsaHora(instante(cuando.fecha, '00:00', tierra) + cuando.min * 6e4, ...alSol());
  function aplicarHora(enViaje = !panel) {
    const m = enViaje && conHora() ? momentoSalida() : base;
    if (m === momento) return;
    momento = m; pintarMomento();
    if (capa) { capa.setStyle(estilo); acomodar(); }
  }
  function textoSalida() {
    const h = Transporte.hora(cuando.min), hoy = hoyEn(tierra), dia = cuando.fecha === hoy ? '' : cuando.fecha === sumaDias(hoy, 1) ? 'mañana ' : `el ${diaCorto(cuando.fecha)} `;
    return `${dia}${/^0?1:/.test(h) ? 'a la' : 'a las'} ${h}`;
  }
  function cambiarHora(x) {
    const era = modo;
    cuando = x; verTodos = false;
    calcular(); pintar();
    if (modo !== era) verCamino();
  }
  function pintarMomento() {
    const noche = momento === 'noche', b = $('momento');
    b.querySelector('use').setAttribute('href', noche ? '#i-luna' : '#i-sol');
    b.querySelector('span').textContent = noche ? 'Noche' : 'Día';
    b.setAttribute('aria-label', noche ? 'Ahora ves los avisos de noche. Cambiar a día' : 'Ahora ves los avisos de día. Cambiar a noche');
  }
  function ponerMomento(m) {
    momento = base = m;
    pintarCielo(); pintarMomento();
    if (capa) { capa.setStyle(estilo); acomodar(); }
    if (destino) { const era = viaje?.cual; calcular(); if (era && viaje && !viaje.fallo) viaje.cual = era; }
    if (posicion) avanzar();
    pintar();
  }
  // Noche es desde que se pone el sol hasta que sale, calculado para donde estás (o para la ciudad que miras, si estás lejos).
  const alSol = () => (posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? [posicion.lat, posicion.lon] : pais().centro);
  const segunHora = (t = Date.now()) => (Sol.arriba(t, ...alSol()) ? 'dia' : 'noche');
  const cambioSol = () => new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', timeZone: pais().tz }).format(Sol.cambio(Date.now(), ...alSol()));
  let sol = '';
  $('momento').onclick = () => {
    if (conHora() && !panel) { mensaje = `Ves los avisos de tu hora de salida, ${textoSalida()}. Para volver a los de ahora, toca «Ahora» al lado de la hora.`; return pintar(); }
    const m = base === 'dia' ? 'noche' : 'dia';
    aMano = true;
    mensaje = `${m === 'noche' ? 'Modo noche: ves los avisos de noche.' : 'Modo día: ves los avisos de día.'} Cambia solo a las ${cambioSol()}, cuando ${segunHora() === 'dia' ? 'se pone' : 'sale'} el sol en ${pais().nombre}.`;
    ponerMomento(m);
  };
  // Al ponerse o salir el sol cambia solo, aunque antes lo hubieras cambiado a mano.
  function mirarSol() {
    const s = segunHora();
    if (!zonas.length) return;
    if (s === sol) { if (!aMano) pintarCielo(); return; }
    const primera = !sol;
    sol = s; aMano = false;
    if (s === base) { pintarCielo(); if (mensaje.startsWith('Modo ')) { mensaje = ''; pintar(); } return; }
    if (!primera && !conHora()) mensaje = s === 'noche' ? 'Se ha puesto el sol: ya ves los avisos de noche, y algunas zonas suben de nivel. La pantalla se oscurece poco a poco.' : 'Ha salido el sol: ya ves los avisos de día.';
    ponerMomento(s);
  }
  setInterval(mirarSol, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) mirarSol(); });

  // ---------- sitios, capas y filtro por color ----------
  const TIPOS = { playa: 'Playa', museo: 'Museo', naturaleza: 'Naturaleza', historia: 'Historia', faro: 'Faro', paseo: 'Paseo' };
  const COLORES = [[3, 'Rojas', 'rojas'], [2, 'Naranjas', 'naranjas'], [1, 'Amarillas', 'amarillas'], ['bien', 'Verdes', 'verdes'], ['gen', 'Azules', 'azules'], [0, 'Grises', 'grises']];
  const DE_CERCA = 13.5;
  mapa.createPane('sitios').style.zIndex = 590; // debajo de los avisos
  capas.sitios = L.layerGroup().addTo(mapa); capas.avisos = L.layerGroup().addTo(mapa);
  mapa.on('zoomend', acomodar);
  function cambiarCapa(k) {
    sinVer.delete(k) || sinVer.add(k);
    try { localStorage.setItem('iconos', JSON.stringify({ no: [...sinVer] })); } catch { /* navegación privada */ }
    iconosFondo(); acomodar(); colocarPlan(); pintarCapas();
  }
  function verCapas(si) { const c = $('capas'); c.hidden = !si; c.parentNode.classList.toggle('encima', si); $('abrir-capas').setAttribute('aria-expanded', String(si)); pintarCapas(); }
  const cerrarCapas = () => verCapas(false);
  function pintarCapas() {
    const n = soloColores.size, c = $('capas'), abiertas = c.querySelector('details')?.open, foco = document.activeElement?.dataset?.capa;
    c.replaceChildren(
      el('b', {}, 'Qué ves en el mapa'),
      ...Object.entries(CAPAS).map(([k, [t, s, ic]]) => el('button', { type: 'button', class: 'interruptor', role: 'switch', 'aria-checked': String(!sinVer.has(k)), 'data-capa': k, onclick: () => cambiarCapa(k) }, k === 'avisos' ? dibujoAviso(ic) : icono(ic), el('span', {}, el('b', {}, t), el('span', { class: 'menor' }, s)), el('i', { 'aria-hidden': 'true' }))),
      el('details', { open: !!abiertas }, el('summary', {}, 'Más opciones'),
        el('b', {}, 'Ver solo las zonas'),
        el('div', { class: 'colores' }, COLORES.map(([c, t]) => el('button', { type: 'button', 'aria-pressed': String(soloColores.has(c)), onclick: () => { soloColores.has(c) ? soloColores.delete(c) : soloColores.add(c); filtrar(); } }, el('i', { n: c }), t)),
          el('button', { type: 'button', 'aria-pressed': String(!n), onclick: () => { soloColores.clear(); filtrar(); } }, 'Todas')),
        el('p', { class: 'menor' }, 'También filtra los sitios. Los caminos cuentan siempre todas las zonas y todos los avisos, aunque no los veas.')));
    if (foco) c.querySelector(`[data-capa="${foco}"]`)?.focus({ preventScroll: true });
    $('abrir-capas').classList.toggle('puesto', n > 0 || sinVer.size > 0);
    $('solo').hidden = !n || !c.hidden;
    $('solo').replaceChildren(el('span', {}, 'Solo ' + lista(COLORES.filter(([c]) => soloColores.has(c)).map((x) => x[2]))), icono('cerrar'));
    $('solo').setAttribute('aria-label', 'Quitar el filtro y verlo todo');
  }
  function filtrar() { capa?.setStyle(estilo); acomodar(); pintarCapas(); }
  $('abrir-capas').onclick = () => verCapas($('capas').hidden);
  $('solo').onclick = () => { soloColores.clear(); filtrar(); };
  pintarCapas();
  mapa.on('click dragstart', () => { if (!$('capas').hidden) cerrarCapas(); });

  // ---------- lector de pantalla: solo se anuncian los cambios de zona ----------
  let zonaDicha = null, esperaVoz;
  function decirZona() {
    if (!posicion || posicion.precision > 300) return;
    const z = zonaEn(posicion.lat, posicion.lon), t = z ? `${mayus(nombreEn(z, posicion.lat, posicion.lon))}: ${NOMBRE[clase(z, base)].toLowerCase()}` : 'Zona sin datos';
    clearTimeout(esperaVoz);
    if (t !== zonaDicha) esperaVoz = setTimeout(() => { zonaDicha = t; $('voz').textContent = t; }, 3000); // en el borde, el GPS va y viene
  }

  // ---------- ubicación ----------
  function llega(p) {
    const primera = !posicion, { latitude: lat, longitude: lon, accuracy: precision } = p.coords;
    posicion = { lat, lon, precision };
    if (primera) { if (!destino && !['locales', 'nueva', 'marcar'].includes(panel)) ponerTierra(tierraDe(lat, lon)); pintarTierra(); }
    if (/ubicación/.test(mensaje)) mensaje = '';
    const ll = [lat, lon];
    if (!marca) {
      circulo = L.circle(ll, { radius: precision, color: '#1f6fd6', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(mapa);
      marca = L.marker(ll, { icon: L.divIcon({ className: 'yo', iconSize: [30, 30], html: '<svg viewBox="-75 -75 150 150" aria-hidden="true"><defs><radialGradient id="haz" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="72"><stop offset=".12" stop-color="#1f7bff" stop-opacity=".85"/><stop offset=".55" stop-color="#1f7bff" stop-opacity=".42"/><stop offset="1" stop-color="#1f7bff" stop-opacity="0"/></radialGradient></defs><path d="M0 0L-43 -59A73 73 0 0 1 43 -59z" fill="url(#haz)"/></svg><b></b>' }), interactive: false, keyboard: false, pane: 'yo' }).addTo(mapa); pintarRumbo();
    } else { marca.setLatLng(ll); circulo.setLatLng(ll).setRadius(precision); }
    $('ubicar').classList.remove('busca-gps');
    if (destino && !origen && !guia && (!viaje || viaje.fallo)) { calcular(); pintar(); verCamino(); }
    else if (siguiendo) encuadrar([ll], primera ? 16 : mapa.getZoom());
    if (guia && (!viaje || viaje.fallo)) calcular();
    avanzar(); decirZona();
    if (primera && panel === 'locales' && tierraDe(lat, lon) === tierra) verLocales(cercanos.cat);
    if (guia || panel === 'sos' || (!elegido && !destino && !['nueva', 'mios', 'marcar'].includes(panel))) pintar();
  }
  // ---------- hacia dónde apunta el móvil ----------
  let rumbo = null, brujula = '', girando = 0; // grados desde el norte, sin saltos al pasar de 359 a 0
  function pintarRumbo() {
    const e = marca?.getElement();
    if (!e) return;
    e.classList.toggle('rumbo', rumbo !== null);
    if (rumbo !== null) e.style.setProperty('--rumbo', rumbo.toFixed(1) + 'deg');
  }
  function gira(e) {
    // El iPhone da el norte ya calculado; los demás, solo si la lectura es absoluta.
    const g = typeof e.webkitCompassHeading === 'number' ? (e.webkitCompassAccuracy < 0 ? null : e.webkitCompassHeading) : e.absolute && typeof e.alpha === 'number' ? 360 - e.alpha : null;
    if (g === null) return;
    const n = g + (screen.orientation?.angle ?? window.orientation ?? 0);
    rumbo = rumbo === null ? n : rumbo + ((((n - rumbo) % 360) + 540) % 360) - 180;
    girando ||= requestAnimationFrame(() => { girando = 0; pintarRumbo(); });
  }
  // El iPhone pide permiso para la brújula, y solo deja pedirlo al tocar algo.
  function pedirBrujula() {
    if (brujula || typeof DeviceOrientationEvent === 'undefined') return;
    const oir = () => { brujula = 'si'; addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', gira); };
    if (!DeviceOrientationEvent.requestPermission) return oir();
    brujula = 'pidiendo';
    DeviceOrientationEvent.requestPermission().then((r) => (r === 'granted' ? oir() : (brujula = 'no'))).catch(() => { brujula = ''; });
  }
  // Con la app escondida, o si la brújula calla, no se enseña una dirección vieja.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rumbo = null; pintarRumbo(); } });
  function falla(e) {
    $('ubicar').classList.remove('busca-gps');
    if (e.code === 1) { navigator.geolocation.clearWatch(vigilando); vigilando = null; }
    if (e.code !== 1 && posicion) return; // un corte breve de GPS no borra la última posición
    if (guia && !posicion) { guia = null; soltarPantalla(); }
    if (panel === 'locales') return; // la lista sirve igual, medida desde el centro del mapa
    mensaje = e.code === 1
      ? `No tengo permiso para ver tu ubicación. ${ANDROID ? 'En Android: toca el icono a la izquierda de la dirección, Permisos, y activa la ubicación. Si abres Vigía desde su icono, está en Ajustes del móvil, Aplicaciones.' : 'En el iPhone: Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari.'}`
      : 'No consigo tu ubicación. Sal a un lugar abierto y prueba otra vez.';
    pintar();
  }
  function ubicar() {
    mensaje = '';
    if (!('geolocation' in navigator)) { mensaje = 'Este navegador no permite usar la ubicación.'; return pintar(); }
    elegido = null; panel = null; siguiendo = !destino || !!guia;
    if (posicion) { siguiendo = true; if (!destino) ponerTierra(tierraDe(posicion.lat, posicion.lon)); pintar(); encuadrar([[posicion.lat, posicion.lon]], Math.max(mapa.getZoom(), 16)); }
    vigilar();
  }
  function vigilar() {
    gpsEnPausa = false;
    if (vigilando !== null || !('geolocation' in navigator)) return;
    if (!posicion) $('ubicar').classList.add('busca-gps');
    vigilando = navigator.geolocation.watchPosition(llega, falla, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  $('ubicar').onclick = () => { pedirBrujula(); ubicar(); };
  hoja.addEventListener('click', () => { if (vigilando !== null || destino) pedirBrujula(); });
  $('abrir-ayuda').onclick = () => { $('ayuda').showModal(); $('ayuda').scrollTop = 0; };
  $('abrir-acerca').onclick = () => { $('ayuda').close(); $('acerca').showModal(); $('acerca').scrollTop = 0; };
  $('ver-recorrido').onclick = () => {
    $('ayuda').close(); cerrarCapas();
    panel = null; mensaje = ''; ponerHoja(true); pintar();
    Recorrido.empezar();
  };

  // ---------- chat: lo que Claude puede consultar ----------
  // Cada consulta devuelve datos de la app, sin coordenadas y con lo que se mide desde la persona redondeado a 500 m: el punto exacto no sale del móvil.
  const hasta = (listo, ms) => new Promise((ok) => { const fin = Date.now() + ms, mira = () => (listo() || Date.now() > fin ? ok(!!listo()) : setTimeout(mira, 120)); mira(); });
  const nombreNivel = (z, m) => (z ? NOMBRE[clase(z, m)] : 'Sin datos');
  const corta = (t, n) => (t && t.length > n ? t.slice(0, t.lastIndexOf(' ', n)) + '…' : t || undefined);
  const zonaCorta = (la, lo) => { const z = zonaEn(la, lo); return z ? `${nombreEn(z, la, lo)}: ${nombreNivel(z)}` : 'Sin datos'; };
  const noticiaCorta = (n) => ({ titular: n.titular, que: n.que, fecha: n.fecha, medio: n.medio, enlace: n.url, zonas: n.zonas });
  async function dondeEsta() {
    if (!posicion) { ubicar(); siguiendo = false; await hasta(() => posicion, 9000); }
    return posicion && { nombre: 'donde está la persona', lat: posicion.lat, lon: posicion.lon, yo: true };
  }
  const NO_SE = { error: 'La app no sabe dónde está la persona. Pídele un barrio o una calle, o que active la ubicación.' };
  async function preparar(k) {
    if (k && k !== tierra) { viajarA(k); }
    await Promise.allSettled([...pais().redes.map((r) => Rutas.cargar(r)), cargarLocales(), ...(enMallorca() ? [Viajes.cargar()] : [])]);
  }
  // De un nombre a un punto. Primero las zonas de las dos tierras, que es por lo que más se pregunta.
  async function resolver(t, k) {
    if (!t?.trim()) return dondeEsta();
    const n = Rutas.normal(t), suya = zonas.filter((z) => (!k || z.tierra === k) && Rutas.normal(z.properties.nombre) === n).sort((a, b) => (b.tierra === tierra) - (a.tierra === tierra))[0];
    if (suya) return { nombre: suya.properties.nombre, lat: suya.centro[0], lon: suya.centro[1], zona: suya };
    await preparar(k);
    const l = buscarSitios(t), r = l[0];
    return r && { nombre: [r.nombre, r.detalle].filter(Boolean).join(', '), corto: r.nombre, lat: r.lat, lon: r.lon, zona: r.tipo === 'zona' ? zonas.find((z) => z.tierra === tierra && z.properties.nombre === r.nombre) : null, otros: [...new Set(l.slice(1, 5).map((x) => [x.nombre, x.detalle].filter(Boolean).join(', ')))] };
  }
  // La estancia no se cuenta al chat: se queda en el móvil.
  const noEsta = (t) => /^(a )?(mi |tu |su )?(estancia|hotel|casa|alojamiento|apartamento)$/.test(Rutas.normal(t)) ? { error: 'La app no comparte con el chat dónde se aloja la persona. Dile que toque el botón de la casa, en el mapa, para volver a su estancia.' } : ({ error: `No encuentro «${t}» en ${pais().nombre}. No tengo datos.` });
  function resumenZona(z) {
    const p = z.properties;
    return {
      zona: p.nombre, de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), ahora_es: base === 'noche' ? 'de noche' : 'de día',
      recomienda_de_dia: recomienda(z, 'dia'), recomienda_de_noche: recomienda(z, 'noche'), nota: p.nota || undefined,
      fuentes: p.fuentes.slice(0, 5).map((f) => ({ quien: f.quien, dice: corta(f.dice, 260), fecha: f.fecha, enlace: f.url })),
      denuncias: p.region === 'montevideo' && !p.sd ? `${p.rapinas} robos con violencia y ${p.a_pie} tirones y atracos a gente a pie (${meta.periodo}); puesto ${p.puesto_a_pie} de 62 barrios por superficie` : 'sin cifra propia de esta zona',
      avisos_en_calles: vigentes().filter((a) => !a.auto && zonaEn(a.lat, a.lon) === z).slice(0, 4).map((a) => ({ lugar: a.lugar, motivo: corta(a.motivo, 200), fecha: a.fecha, enlace: a.url })),
      homicidios_o_tiroteos_ultimos_7_dias: gravesDe(z).slice(0, 3).map(noticiaCorta),
      noticias: noticias.filter((n) => n.zonas.includes(p.nombre)).slice(0, 3).map(noticiaCorta),
    };
  }
  // Lo que se mide desde donde está la persona va a Claude redondeado a 500 m, y los minutos a pie salen de esa distancia. En la pantalla sigue exacto.
  const a500 = (d) => Math.max(500, Math.round(d / 500) * 500);
  const lejosDe = (d, yo) => (!yo ? metros(d) : d < 750 ? '500 m o menos' : `unos ${metros(a500(d))}`);
  const andandoDe = (d, yo) => (yo ? `unos ${tiempo(a500(d))}` : tiempo(d));
  const zonasDe = (c, yo) => c.malas.map((x) => `${x.z.properties.nombre} (${nombreNivel(x.z)}${yo ? '' : ', ' + metros(x.d)})`);
  // La hora de salir de casa y lo que se tarda dirían a cuántos minutos exactos está la parada.
  function aLaParada(x, sale, llega, yo) {
    const m = yo ? minutos(a500(x.wa * PASO)) : Math.round(x.wa);
    return { andando_hasta_la_parada: `${yo ? 'unos ' : ''}${m} min`, m, dura: yo ? llega - sale + m : null };
  }
  // La última salida de cada línea hasta las 4 de la madrugada.
  function ultimas(q) {
    const { fecha: f, min } = Viajes.ahora(), m = new Map();
    for (const x of Viajes.proximas(q, f, min, 2000)) if (x.h < (min < 240 ? 240 : 1680)) m.set(`${TIPO_VIAJE[x.linea.tipo]} ${x.linea.n} → ${x.destino}`, horaDe(x.h, true));
    return [...m].slice(0, 12).map(([l, h]) => `${l}: ${h}`);
  }
  const llamadas = () => emergencias().map((x) => [`Llamar al ${x.n}${x.solo ? '' : ` (${x.pais})`}`, null, 'tel:' + x.n]);
  const herramientas = {
    async zona({ lugar, tierra: k }, acciones) {
      const p = await resolver(lugar, k);
      if (!p) return lugar ? noEsta(lugar) : NO_SE;
      const z = p.zona || zonaEn(p.lat, p.lon);
      acciones.push(['Ver en el mapa', () => { ponerTierra(tierraDe(p.lat, p.lon)); panel = null; mensaje = ''; siguiendo = false; if (destino) quitarDestino(); elegido = { zona: z, lat: p.lat, lon: p.lon }; abrirHoja(); pintar(); encuadrar([[p.lat, p.lon]], 15); }]);
      return { encontrado: p.nombre, otras_coincidencias: p.otros, ...(z ? resumenZona(z) : { zona: 'Sin datos', aviso: 'La app no tiene información de este punto. No significa que sea segura.' }), al_lado: p.yo && posicion ? (({ zona: q, aviso: w }) => [q && `A ${lejosDe(q.d, true)}: ${q.z.properties.nombre}. ${NOMBRE[nivel(q.z)]}.`, w && `A ${lejosDe(w.d, true)}: ${w.a.lugar}. ${w.a.tipo === 'queja' ? 'La nombran los vecinos.' : 'La nombran por un suceso reciente.'}`].filter(Boolean))(alrededor()) : undefined };
    },
    async como_ir({ destino: t, origen: o, salida, tierra: k }, acciones) {
      const b = await resolver(t, k);
      if (!b) return noEsta(t);
      await preparar(tierraDe(b.lat, b.lon));
      const a = o ? await resolver(o, tierra) : await dondeEsta();
      if (!a) return o ? noEsta(o) : NO_SE;
      const h = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)/.exec(salida || '');
      cuando = h ? { fecha: h[1], min: h[2] * 60 + Number(h[3]) } : null;
      origen = a.yo ? null : { nombre: a.corto || a.nombre, lat: a.lat, lon: a.lon };
      irA({ nombre: b.corto || b.nombre, lat: b.lat, lon: b.lon, parada: true });
      const I = isla(b) || isla(a);
      if (I) return { destino: b.nombre, desde: a.nombre, como: `${isla(b) ? 'Hay que ir en barco' : 'Se sale de la isla en barco'}: no hay camino a pie, en bici ni en coche. ${I.t}`, fuente: I.u };
      await hasta(() => viaje && viaje.fallo !== 'cargando' && (buses || viaje.fallo === 'fuera'), 12000);
      // El botón vuelve a poner esta ruta, aunque después se haya preguntado por otra.
      const deAqui = origen, aLas = cuando, verRuta = (m) => () => { origen = deAqui; cuando = aLas; quiere = m; irA({ nombre: b.corto || b.nombre, lat: b.lat, lon: b.lon, parada: true }); };
      const r = { destino: b.nombre, otras_coincidencias: b.otros, desde: a.nombre, zona_de_destino: { nombre: zonaCorta(b.lat, b.lon), recomienda: recomienda(zonaEn(b.lat, b.lon)) } };
      if (porNoche) r.aviso_noche = avisoNoche();
      if (!viaje || viaje.fallo === 'fuera') return { ...r, error: `La salida está fuera de lo que cubre la app en ${pais().nombre}. Pregunta desde dónde sale.` };
      if (viaje.fallo) r.a_pie = { lejos: 'Demasiado lejos para ir andando.', sin: 'No encuentro un camino a pie.' }[viaje.fallo] || 'Sin datos';
      else {
        const c = actual();
        r.a_pie = { tiempo: andandoDe(c.metros, a.yo), distancia: lejosDe(c.metros, a.yo), zonas_con_aviso_que_cruza: zonasDe(c, a.yo), rodea: viaje.distintos ? { evita: zonasDe(viaje.corto, a.yo), el_camino_mas_corto: andandoDe(viaje.corto.metros, a.yo) } : undefined };
        acciones.push(['Ver el camino a pie', verRuta('pie')]);
      }
      if (buses?.tipo === 'viajes') {
        const v = buses.lista.slice(0, 3);
        await Promise.race([Promise.allSettled(v.map(async (x) => { const p = x.tramos[0]; if (!cuando && p.linea.tipo !== 1 && p.linea.tipo !== 2) p.vivo = Viajes.casar(await Viajes.vivo(p.sube), p); })), new Promise((s) => setTimeout(s, 5000))]);
        r.transporte = v.map((x) => ({ x, p: aLaParada(x, x.tramos[0].sale, x.llega, a.yo) })).map(({ x, p }) => ({ sale: a.yo ? undefined : horaDe(x.sale, true), llega: horaDe(x.llega), dura: a.yo ? `unos ${duracion(p.dura)}` : duracion(x.dura), andando_hasta_la_parada: p.andando_hasta_la_parada, andando_al_final: `${Math.round(x.wb)} min`,
          tramos: x.tramos.map((y) => ({ linea: `${TIPO_VIAJE[y.linea.tipo]} ${y.linea.n}`, direccion: y.destino, sube_en: paradaDe(y.sube.nombre), a_las: horaDe(y.sale, true), baja_en: paradaDe(y.baja.nombre), llega: horaDe(y.llega, true), en_directo: estadoVivo(y)?.textContent, siguientes: y.luego.map((m) => horaDe(m)) })),
          paradas_en_zona_con_aviso: x.tramos.flatMap((y) => [y.sube, y.baja]).filter((q) => nivel(zonaEn(q.lat, q.lon)) >= 2).map((q) => `${paradaDe(q.nombre)} (${zonaCorta(q.lat, q.lon)})`) }));
        if (!v.length) r.transporte = 'No encuentro bus, tren ni metro para ese viaje a esa hora.';
      } else if (buses?.tipo === 'urbano') r.transporte = buses.lista.length ? buses.lista.slice(0, 3).map((x) => ({ linea: 'Bus ' + x.linea, direccion: x.destino, sube_en: x.sube.nombre, sale: Transporte.hora(x.sale), baja_en: x.baja.nombre, llega: Transporte.hora(x.llega), andando_hasta_la_parada: aLaParada(x, x.sale, x.llega, a.yo).andando_hasta_la_parada, andando_al_final: `${Math.round(x.wb)} min`, siguientes: x.luego, zona_de_la_parada: zonaCorta(x.sube.lat, x.sube.lon) })) : 'No hay bus directo. Con transbordo, sin datos: puede mirarlo en Google Maps.';
      else if (buses?.tipo === 'largo') {
        const s = salidaBus(), l = Transporte.largos(buses.o.i, buses.d.i, s.fecha).filter((x) => x.sale >= s.min);
        r.transporte = { trayecto: `${buses.o.nombre} → ${buses.d.nombre}${buses.o.nombre === 'Montevideo' ? ' (salen de la Terminal Tres Cruces)' : ''}`, dia: s.fecha, quedan_ese_dia: l.length, proximos: l.slice(0, 5).map((x) => ({ sale: Transporte.hora(x.sale), llega: Transporte.hora(x.llega), dura: duracion(x.dura), empresa: x.empresa, billetes: (enlaces.empresas[x.empresa] || enlaces.resto || [])[1] })) };
      } else r.transporte = 'Sin datos de buses para este viaje.';
      r.horarios = enMallorca() ? 'Oficiales de TIB y EMT; «en directo» solo donde se dice.' : 'Oficiales previstos, no en tiempo real.';
      if (buses?.lista?.length || buses?.tipo === 'largo') acciones.push([enMallorca() ? 'Ver bus y tren' : 'Ver los buses', verRuta('bus')]);
      return r;
    },
    async salidas({ parada: t }, acciones) {
      if (!enMallorca()) return { error: 'En Uruguay no tengo las próximas salidas por parada. Usa como_ir con un destino.' };
      await preparar();
      const p = await resolver(t, 'mallorca');
      if (!p) return t ? noEsta(t) : NO_SE;
      const todas = Viajes.datos.paradas.filter((q) => q.rutas.length).map((q) => ({ q, d: Rutas.metrosEntre([p.lat, p.lon], [q.lat, q.lon]) })).sort((a, b) => a.d - b.d), tren = todas.find(({ q, d }) => d < 1200 && q.rutas.some(([r]) => r.linea.tipo === 1 || r.linea.tipo === 2)), l = todas.slice(0, 3);
      if (tren && !l.includes(tren)) l.push(tren); // el tren o el metro, aunque haya paradas de bus más cerca
      if (l[0].d > 3000) return { error: 'No hay ninguna parada a menos de 3 km.' };
      return { cerca_de: p.nombre, paradas: await Promise.all(l.map(async ({ q, d }) => {
        let vivas = [], falla = false;
        try { vivas = await Viajes.vivo(q); } catch { falla = true; }
        acciones.push([paradaDe(q.nombre), () => { abrirParada(q); encuadrar([[q.lat, q.lon]], 17); }]);
        return { parada: paradaDe(q.nombre), a: lejosDe(d, p.yo), tiempo_real: falla ? 'ahora no llega; son horas del horario' : undefined, salidas: salidasDe(q, vivas).slice(0, 6).map((x) => ({ linea: `${TIPO_VIAJE[x.linea.tipo]} ${x.linea.n}`, direccion: x.destino, hora: horaDe(x.h, true), en_directo: !!x.vivo?.real })), ultimas_de_hoy: ultimas(q) };
      })) };
    },
    async buscar_cerca({ tipo, texto: t, cerca_de: c, tierra: k }, acciones) {
      const cat = tipo === 'dinero' && /cambi|divisa|moneda|exchange/i.test(t || '') ? 8 : CATS.findIndex(([x]) => x === tipo), p = await resolver(c, k);
      if (cat < 0) return { error: 'No conozco ese tipo de sitio.' };
      if (!p) return c ? noEsta(c) : NO_SE;
      await preparar(tierraDe(p.lat, p.lon));
      if (tierraDe(p.lat, p.lon) !== tierra) return { error: 'La persona está fuera de Uruguay y de Mallorca. Pregunta por qué zona busca.' };
      await Promise.race([Lugares.cargar(tierra), new Promise((s) => setTimeout(s, 4000))]).catch((e) => console.warn(e));
      const w = Rutas.normal(t || ''), l = losMasCerca(cat, [p.lat, p.lon], w ? 1e5 : 6).filter(({ x }) => !w || cat === 8 || Rutas.normal(`${x.n} ${x.tipo}`).includes(w)).slice(0, 6);
      for (const { x } of l.slice(0, 3)) acciones.push([x.n, () => { if (destino) quitarDestino(); abrirLocal(x); encuadrar([[x.lat, x.lon]], 17); }]);
      acciones.push(['Ver todos en el mapa', () => { if (destino) quitarDestino(); mapa.setView([p.lat, p.lon], 16, { animate: false }); verLocales(cat, !p.yo); }]);
      return { cerca_de: p.nombre, resultados: l.map(({ x, d }) => ({ nombre: x.n, tipo: x.tipo || undefined, a: lejosDe(d, p.yo), zona: zonaCorta(x.lat, x.lon), ...datosChat(x) })), aviso: `${l.length ? '' : 'No hay ninguno con ese texto en los datos. '}Si no sale horario, es que no se sabe. No hay precios ni opiniones. Alguno puede haber cerrado (datos de ${locales[tierra].version}).` };
    },
    async sitios({ tipo, cerca_de: c, tierra: k }, acciones) {
      const p = await resolver(c, k);
      if (!p) return c ? noEsta(c) : NO_SE;
      const suya = tierraDe(p.lat, p.lon) || tierra, l = sitios.filter((s) => tierraDe(s.lat, s.lon) === suya && (!tipo || s.t === tipo)).map((s) => ({ s, d: Rutas.metrosEntre([p.lat, p.lon], [s.lat, s.lon]) })).sort((a, b) => a.d - b.d).slice(0, 8);
      for (const { s } of l.slice(0, 4)) acciones.push([s.n, () => { panel = null; mensaje = ''; siguiendo = false; if (destino) quitarDestino(); elegido = { sitio: s, lat: s.lat, lon: s.lon }; abrirHoja(); pintar(); encuadrar([[s.lat, s.lon]], 16); }]);
      return { cerca_de: p.nombre, resultados: l.map(({ s, d }) => ({ nombre: s.n, tipo: TIPOS[s.t], a: lejosDe(d, p.yo), zona: zonaCorta(s.lat, s.lon), que_es: corta(s.d, 180), entradas: enlaces.sitios[s.n]?.nota ? conCambio(enlaces.sitios[s.n].nota) + ` (mirado el ${enlaces.revisado})` : undefined, enlace: s.u })), aviso: l.length ? 'Horarios y precios: solo los que salen aquí.' : 'No tengo sitios de ese tipo aquí.' };
    },
    async comprobar({ nombres, tierra: k }, acciones) {
      await preparar(k);
      const de = posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? posicion : null;
      return { mapa: pais().nombre, sitios: (Array.isArray(nombres) ? nombres : []).filter((n) => typeof n === 'string').slice(0, 8).map((n) => {
        const r = situar(n);
        if (!r) {
          const z = zonaPorNombre(n);
          return { nombre: n, en_el_mapa: 'no lo encuentro', ...(z ? { zona_por_el_nombre: z.properties.nombre, de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), consejo: nivel(z) >= 2 ? recomienda(z) : undefined } : { zona: 'Sin datos: dilo si lo recomiendas' }) };
        }
        const z = zonaEn(r.lat, r.lon);
        acciones.unshift([r.n || n, () => { if (destino) quitarDestino(); hacer.vista = ''; abrirGuardado({ n: r.n || n, lat: r.lat, lon: r.lon }); elegido.vuelve = null; }]);
        return { nombre: n, en_el_mapa: 'sí', a: de ? lejosDe(Rutas.metrosEntre([de.lat, de.lon], [r.lat, r.lon]), true) : undefined, zona: z ? z.properties.nombre : 'Sin datos', de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), consejo: nivel(z) >= 2 ? recomienda(z) : undefined };
      }), aviso: 'Que salga en el mapa no quiere decir que siga abierto.' };
    },
    async noticias({ zona: t, tierra: k }, acciones) {
      const suya = k || tierra, n = Rutas.normal(t || ''), l = noticias.filter((x) => (x.r === suya || x.zonas.some((y) => tierraZona.get(y) === suya)) && (!n || x.zonas.some((y) => Rutas.normal(y).includes(n))));
      acciones.push(['Ver las noticias', () => { if (k && k !== tierra) viajarA(k); abrirPanel('noticias'); }]);
      return { noticias: l.slice(0, 7).map(noticiaCorta), revisado: prensa?.revisado, medios: TIERRAS[suya].medios, aviso: l.length ? 'Recogidas de forma automática: puede faltar alguna.' : 'No hay noticias recientes recogidas. No significa que no pase nada.' };
    },
    async emergencia(_, acciones) {
      await pedirComisarias(true);
      const p = await dondeEsta(), k = dondeEstoy(), l = p && comisarias ? comisarias.lista.filter((c) => (c.r === 'mallorca') === (k === 'mallorca')).map((c) => ({ c, d: Rutas.metrosEntre([p.lat, p.lon], [c.lat, c.lon]) })).sort((a, b) => a.d - b.d).slice(0, 2) : [];
      acciones.push(...llamadas(), ['Comisaría más cercana', abrirComisaria], ['Me han robado', () => abrirPanel('robo')]);
      return { emergencias: sosTexto(), aviso: paisSeguro() ? undefined : 'La app no sabe en qué país está la persona: dile los dos números, cada uno con su país.', tambien: k === 'mallorca' ? 'Policía Nacional 091, Guardia Civil 062 (pueblos)' : undefined, comisarias: l.filter((x) => x.d < 1e5).map(({ c, d }) => ({ nombre: c.n, direccion: c.d || 'sin datos', a: c.sin ? undefined : lejosDe(d, true), telefono: verTel(c.t) })), guia: 'El botón «Me han robado» abre la guía paso a paso.' };
    },
  };
  Chat.iniciar({
    el, herramientas, llamadas,
    contexto: () => `mapa abierto: ${pais().nombre}; allí son las ${new Date().toLocaleString('es', { timeZone: pais().tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}, ${segunHora() === 'noche' ? 'de noche' : 'de día'} (el sol ${segunHora() === 'noche' ? 'sale' : 'se pone'} a las ${cambioSol()}); ubicación ${posicion ? 'activada' : 'sin activar todavía'}`,
    ideas: () => (enMallorca() ? ['¿Qué sitios te parecen guays?', '¿Dónde como cerca?', '¿Cómo voy a Sóller?', '¿Conviene pasar por Son Gotleu?', '¿Qué buses pasan cerca?'] : ['¿Qué sitios te parecen guays en Montevideo?', '¿Conviene ir a la Ciudad Vieja de noche?', '¿Cómo voy a Punta del Este?', '¿Dónde como cerca?']),
    buscar: () => abrirBusca('destino'), robo: () => abrirPanel('robo'),
  });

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
  Promise.all([leer('data/zonas.geojson'), leer('data/zonas-mallorca.geojson'), leer('data/avisos.json'), leer('data/lugares.json'), suelto('sitios', (d) => { sitios = d.sitios; nombrarSitios(); acomodar(); }, 'los sitios para visitar'), suelto('enlaces', (d) => { enlaces = d; }, 'las entradas y billetes'), suelto('eventos', (d) => { eventos = d.eventos; }, 'los eventos'), prensaLista, suelto('pueblos', (d) => { pueblos = d; }, 'los pueblos')]).then(([g, gm, a, l, s, web, ev, np, pu]) => {
    if (ev) eventos = ev.eventos;
    if (pu) pueblos = pu;
    if (web) enlaces = web;
    g.features.push(...gm.features); zonas = g.features; meta = g; avisos = a.avisos; lugares = l.lugares; sitios = s?.sitios || [];
    lugares.push(...(gm.lugares || []));
    if (np) ponerNoticias(np); else sinPrensa();
    for (const z of zonas) {
      z.tierra = z.properties.region === 'mallorca' ? 'mallorca' : 'uruguay'; tierraZona.set(z.properties.nombre, z.tierra);
      const p = anillos(z.geometry).map((x) => x[0]).reduce((m, r) => (r.length > m.length ? r : m)), todos = anillos(z.geometry).flat(2);
      const xs = todos.map((c) => c[0]), ys = todos.map((c) => c[1]);
      z.caja = [Math.min(...ys), Math.min(...xs), Math.max(...ys), Math.max(...xs)];
      z.centro = z.properties.centro || centro(p);
    }
    momento = base = sol = segunHora();
    nombrarSitios();
    capa = L.geoJSON(g, { style: estilo, interactive: false }).addTo(mapa);
    pintarAvisos(); pedirComisarias(true);
    ponerMomento(momento);
    if (posicion && !destino) { ponerTierra(tierraDe(posicion.lat, posicion.lon)); encuadrar([[posicion.lat, posicion.lon]], 16); } // el GPS ha contestado antes que los datos
    else if (!destino) encuadrar(pais().vista);
    cargarRedes();
    if (enMallorca()) pedirViajes();
    pedirCambio();
    pintarRed(); pintarTierra();
    // La primera vez, el recorrido; no si se abre desde un aviso o un enlace a algo concreto.
    if (!Recorrido.visto() && !location.hash) Recorrido.empezar();
    irAviso(location.hash);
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
})();
