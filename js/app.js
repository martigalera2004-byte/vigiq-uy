(() => {
  'use strict';
  const COLOR = ['#8a9691', '#f2c230', '#e2711d', '#b3201f'];
  const NOMBRE = ['Sin avisos destacados', 'Atención', 'Mucha precaución', 'Evitar'];
  const CADUCA = { queja: 90, suceso: 30 }; // días que un aviso sigue en el mapa
  const CERCA_ZONA = 200, CERCA_AVISO = 200; // metros
  const $ = (id) => document.getElementById(id);

  let zonas = [], meta = {}, capa, avisos = [], momento = 'dia';
  let posicion = null, marca = null, circulo = null, vigilando = null, siguiendo = false;
  let elegido = null, audio = null, sonido = true, ultimaAlerta = '';

  // ---------- utilidades ----------
  // Todo el texto entra como texto, nunca como HTML.
  function el(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k === 'class' ? (e.className = v) : (e[k] = v);
    e.append(...hijos.filter((h) => h !== null && h !== undefined));
    return e;
  }
  const enlace = (url, texto) => el('a', { href: url, target: '_blank', rel: 'noopener' }, texto);
  const fecha = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const horaUy = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Montevideo' }).format(new Date()));
  const nivel = (z) => z.properties[momento];

  // ---------- geometría (metros en un plano local; de sobra a escala de ciudad) ----------
  const anillos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
  function dentro(z, lat, lon) {
    return anillos(z.geometry).some((pol) => {
      let si = false;
      for (const r of pol) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) si = !si;
      }
      return si;
    });
  }
  function distancia(z, lat, lon) {
    const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110950;
    let min = Infinity;
    for (const pol of anillos(z.geometry)) for (const r of pol) for (let i = 1; i < r.length; i++) {
      const ax = (r[i - 1][0] - lon) * kx, ay = (r[i - 1][1] - lat) * ky;
      const dx = (r[i][0] - lon) * kx - ax, dy = (r[i][1] - lat) * ky - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return min;
  }

  // ---------- mapa ----------
  const mapa = L.map('mapa', { zoomControl: false, minZoom: 9 }).setView([-34.86, -56.17], 12);
  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  mapa.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
  mapa.on('dragstart', () => { siguiendo = false; });

  const estilo = (z) => ({ color: nivel(z) ? COLOR[nivel(z)] : '#5f6c67', weight: 1.5, fillColor: COLOR[nivel(z)], fillOpacity: [0.08, 0.3, 0.36, 0.42][nivel(z)] });

  function pintarAvisos() {
    const hoy = Date.now();
    for (const a of avisos) {
      a.dias = Math.floor((hoy - Date.parse(a.fecha + 'T12:00:00-03:00')) / 864e5);
      if (a.dias > CADUCA[a.tipo]) continue;
      a.vigente = true;
      const m = L.marker([a.lat, a.lon], {
        icon: L.divIcon({ className: 'aviso ' + a.tipo, iconSize: [24, 24] }), title: 'Aviso: ' + a.lugar, alt: 'Aviso: ' + a.lugar,
      }).addTo(mapa);
      m.on('click', () => { elegido = { aviso: a }; siguiendo = false; pintar(); });
    }
  }

  // ---------- ficha ----------
  function consejo(p, n) {
    if (n === 3) return 'Mejor no entrar a pie. Rodéalo, o pasa en bus o taxi.';
    if (n === 2 && momento === 'noche') return 'De noche, mejor taxi que ir a pie.';
    if (n === 2) return p.tirones ? 'Ve por calles con gente, con el móvil y el bolso guardados.' : 'Hay muchos robos con violencia. Si puedes, crúzalo en bus o taxi.';
    if (n === 1) return p.tirones ? 'Sobre todo tirones: guarda el móvil y lleva el bolso hacia dentro.' : 'Ve atento, con el móvil guardado.';
    return 'No hay avisos ni cifras que destaquen. No significa que sea segura.';
  }

  function porque(p) {
    const lista = el('ul');
    for (const f of p.fuentes) lista.append(el('li', {}, el('b', {}, f.quien + ': '), f.dice + ' ', enlace(f.url, f.consulta ? `Ver (consultado el ${fecha(f.fecha)})` : `Ver (${fecha(f.fecha)})`)));
    if (!p.fuentes.length) lista.append(el('li', {}, el('b', {}, 'Opinión local: '), 'todavía no hay ninguna fuente revisada.'));
    lista.append(el('li', {}, el('b', {}, 'Denuncias: '),
      `${p.rapinas} robos con violencia (${meta.periodo}). Por superficie, es el n.º ${p.puesto_rapinas} de 62 barrios.`));
    lista.append(el('li', {}, el('b', {}, 'A quien va a pie: '),
      `${p.a_pie} tirones y atracos, n.º ${p.puesto_a_pie} de 62 por superficie.` + (p.pct_noche === null ? '' : ` El ${p.pct_noche} % fue entre las 20:00 y las 6:00.`)));
    const d = el('details', {}, el('summary', {}, '¿Por qué?'), lista);
    if (p.nota) d.append(el('p', { class: 'menor' }, p.nota));
    return d;
  }

  function fichaZona(z, aqui) {
    const p = z.properties, n = nivel(z);
    return [
      el('p', { class: 'menor' }, aqui ? 'Estás en' : 'Barrio'),
      el('div', { class: 'titulo' }, el('h2', {}, p.nombre), el('span', { class: 'nivel n' + n }, NOMBRE[n])),
      el('p', {}, consejo(p, n)),
      porque(p),
    ];
  }

  function fichaAviso(a) {
    return [
      el('p', { class: 'menor' }, 'Calle mencionada'),
      el('div', { class: 'titulo' }, el('h2', {}, a.lugar), el('span', { class: 'menor' }, a.zona)),
      el('p', {}, el('b', {}, a.tipo === 'queja' ? 'Marcada porque los vecinos la nombran. ' : 'Marcada por un suceso concreto. '), a.motivo),
      el('p', {}, `Último hecho: ${fecha(a.fecha)}. `, enlace(a.url, `${a.medio}, ${fecha(a.publicado)}`)),
      el('p', { class: 'menor' }, `Este aviso se quita solo ${CADUCA[a.tipo]} días después del último hecho.`),
    ];
  }

  function alrededor() {
    const { lat, lon } = posicion, actual = zonas.find((z) => dentro(z, lat, lon));
    const base = actual ? nivel(actual) : 0;
    const zona = zonas.filter((z) => z !== actual && nivel(z) >= 2 && nivel(z) > base)
      .map((z) => ({ z, d: distancia(z, lat, lon) })).filter((x) => x.d <= CERCA_ZONA).sort((a, b) => nivel(b.z) - nivel(a.z) || a.d - b.d)[0];
    const aviso = avisos.filter((a) => a.vigente).map((a) => ({ a, d: mapa.distance([lat, lon], [a.lat, a.lon]) }))
      .filter((x) => x.d <= CERCA_AVISO).sort((a, b) => a.d - b.d)[0];
    return { actual, zona, aviso };
  }

  const metros = (d) => `${Math.max(10, Math.round(d / 10) * 10)} m`;

  function fichaAqui() {
    const { actual, zona, aviso } = alrededor(), partes = [];
    if (zona) partes.push(el('p', { class: 'cerca' }, el('b', {}, `A ${metros(zona.d)}: ${zona.z.properties.nombre}. `), NOMBRE[nivel(zona.z)] + '.'));
    if (aviso) partes.push(el('p', { class: 'cerca' }, el('b', {}, `A ${metros(aviso.d)}: ${aviso.a.lugar}. `), 'Calle mencionada por ' + (aviso.a.tipo === 'queja' ? 'los vecinos.' : 'un suceso reciente.')));
    if (actual) partes.push(...fichaZona(actual, true));
    else partes.push(el('div', { class: 'titulo' }, el('h2', {}, 'Sin datos aquí')), el('p', {}, 'De momento la app solo cubre los barrios de Montevideo. Sin datos no significa que sea segura.'));
    if (posicion.precision > 100) partes.push(el('p', { class: 'menor' }, `Ubicación poco precisa: puede fallar unos ${Math.round(posicion.precision)} m.`));
    return partes;
  }

  function pintar() {
    const c = $('contenido'), abierto = c.querySelector('details')?.open;
    let partes;
    if (elegido?.aviso) partes = fichaAviso(elegido.aviso);
    else if (elegido?.zona) partes = fichaZona(elegido.zona, false);
    else if (posicion) partes = fichaAqui();
    else partes = [el('p', {}, 'Toca un barrio para ver su nivel, o pulsa «Dónde estoy».')];
    const ayuda = el('button', { type: 'button', class: 'enlace' }, 'Cómo leer el mapa');
    ayuda.onclick = () => $('ayuda').showModal();
    c.replaceChildren(...partes, ayuda);
    const d = c.querySelector('details');
    if (d && abierto) d.open = true;
  }

  // ---------- día y noche ----------
  function ponerMomento(m) {
    momento = m;
    for (const b of document.querySelectorAll('[data-momento]')) b.setAttribute('aria-pressed', String(b.dataset.momento === m));
    if (capa) capa.setStyle(estilo);
    if (posicion) alertar();
    pintar();
  }
  for (const b of document.querySelectorAll('[data-momento]')) b.onclick = () => ponerMomento(b.dataset.momento);

  // ---------- sonido ----------
  // El iPhone solo deja sonar si el audio se activa con un toque.
  function activarAudio() {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    audio = audio || new A();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }
  function pitar(n) {
    if (!sonido || !audio) return;
    for (let i = 0; i < n; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.28;
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.35, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.22);
    }
  }
  $('sonido').onclick = () => {
    sonido = !sonido;
    $('sonido').textContent = sonido ? 'Sonido: sí' : 'Sonido: no';
    $('sonido').setAttribute('aria-pressed', String(sonido));
    if (sonido) { activarAudio(); pitar(1); }
  };
  // Suena una vez al entrar en una zona naranja o roja, o al acercarse a una calle mencionada.
  function alertar() {
    const { actual, zona, aviso } = alrededor();
    const n = actual ? nivel(actual) : 0;
    const estado = [n >= 2 ? actual.properties.nombre + n : '', zona && nivel(zona.z) === 3 ? zona.z.properties.nombre : '', aviso ? aviso.a.lugar : ''];
    const previo = ultimaAlerta.split('|');
    if (estado.some((e) => e && !previo.includes(e))) pitar(n === 3 ? 3 : 2);
    ultimaAlerta = estado.join('|');
  }

  // ---------- ubicación ----------
  function mostrarError(texto) {
    elegido = null;
    pintar();
    $('contenido').prepend(el('p', { class: 'cerca' }, texto));
  }
  function llega(p) {
    const primera = !posicion;
    posicion = { lat: p.coords.latitude, lon: p.coords.longitude, precision: p.coords.accuracy };
    const ll = [posicion.lat, posicion.lon];
    if (!marca) {
      circulo = L.circle(ll, { radius: posicion.precision, color: '#2b7de9', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(mapa);
      marca = L.circleMarker(ll, { radius: 9, color: '#fff', weight: 3, fillColor: '#2b7de9', fillOpacity: 1, interactive: false }).addTo(mapa);
    } else { marca.setLatLng(ll); circulo.setLatLng(ll).setRadius(posicion.precision); }
    if (siguiendo) primera ? mapa.setView(ll, 16) : mapa.panTo(ll);
    $('ubicar').textContent = 'Dónde estoy';
    alertar();
    if (!elegido) pintar();
  }
  function falla(e) {
    $('ubicar').textContent = 'Dónde estoy';
    if (e.code === 1) { navigator.geolocation.clearWatch(vigilando); vigilando = null; }
    if (e.code !== 1 && posicion) return; // un corte breve de GPS no borra la última posición
    mostrarError(e.code === 1
      ? 'No tengo permiso para ver tu ubicación. En el iPhone: Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari.'
      : 'No consigo tu ubicación. Sal a un lugar abierto y prueba otra vez.');
  }
  $('ubicar').onclick = () => {
    activarAudio();
    elegido = null; siguiendo = true;
    if (!('geolocation' in navigator)) return mostrarError('Este navegador no permite usar la ubicación.');
    if (posicion) { mapa.setView([posicion.lat, posicion.lon], Math.max(mapa.getZoom(), 16)); pintar(); }
    if (vigilando === null) {
      if (!posicion) $('ubicar').textContent = 'Buscando…';
      vigilando = navigator.geolocation.watchPosition(llega, falla, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    }
  };

  // ---------- arranque ----------
  const leer = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  Promise.all([leer('data/zonas.geojson'), leer('data/avisos.json')]).then(([g, a]) => {
    zonas = g.features; meta = g; avisos = a.avisos;
    const h = horaUy();
    momento = h >= 20 || h < 6 ? 'noche' : 'dia';
    capa = L.geoJSON(g, { style: estilo, onEachFeature: (z, l) => l.on('click', () => { elegido = { zona: z }; siguiendo = false; pintar(); }) }).addTo(mapa);
    pintarAvisos();
    ponerMomento(momento);
  }).catch((e) => {
    console.error(e);
    $('contenido').replaceChildren(el('p', { class: 'cerca' }, 'No se han podido cargar los datos. Comprueba la conexión y vuelve a abrir la página.'));
  });
})();
