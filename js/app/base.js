// Lo común: estado de la app, utilidades y geometría.
'use strict';
const COLOR = { 3: '#c9404f', 2: '#ec9257', 1: '#f3ce73', bien: '#a8d3b0', gen: '#c5ceec', 0: '#ddd6ce' };
// El borde de cada zona, de día: el mismo color, más oscuro. De noche, el mismo.
const BORDE = { 3: '#a52f3e', 2: '#cf7437', 1: '#d3a63a', bien: '#79b186', gen: '#8f9dd0', 0: '#b8ada1' };
const NOMBRE = { 3: 'Evitar', 2: 'Mucha precaución', 1: 'Atención', bien: 'Buena fama', gen: 'Sin alertas oficiales', 0: 'Sin avisos destacados', sd: 'Sin datos' };
const CADUCA = { queja: 90, suceso: 30 }; // días que un aviso sigue en el mapa
const CERCA_ZONA = 200, CERCA_AVISO = 200; // metros
const ANDAR_MAX = 40; // minutos a pie a partir de los que se abre el bus
const PASO = 78; // metros por minuto andando (4,7 km/h)
// Cuánto «alarga» cada metro una zona al buscar el camino que las evita.
const PESO = { 3: 8, 2: 2.5, 1: 1.15, 0: 1 };
// Tierra que se está mirando. La primera vez, por el reloj del móvil; luego, la última vista.
const aqui = Object.keys(TIERRAS).find((k) => TIERRAS[k].tz === Intl.DateTimeFormat().resolvedOptions().timeZone); // el destino que tiene la hora del móvil, si hay alguno
let tierra = aqui || Object.keys(TIERRAS)[0];
try { if (TIERRAS[localStorage.getItem('tierra')]) tierra = localStorage.getItem('tierra'); } catch { /* navegación privada */ }
const pais = () => TIERRAS[tierra];
const tierraDe = (lat, lon) => Object.keys(TIERRAS).find((k) => { const [s, o, n, e] = TIERRAS[k].caja; return lat >= s && lat <= n && lon >= o && lon <= e; });
const $ = (id) => document.getElementById(id);

let zonas = [], meta = {}, avisos = [], lugares = [], sitios = [], capa, momento = 'dia', base = 'dia'; // base: lo de ahora; momento: lo de la hora de salida, si se ha elegido una
let posicion = null, marca = null, circulo = null, vigilando = null, siguiendo = false;
let elegido = null; // {zona, lat, lon} | {aviso}
let destino = null, origen = null, viaje = null, eligiendo = 'destino', guia = null;
let mensaje = '';
const ANDROID = /Android/i.test(navigator.userAgent), ESIPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const caidos = new Map(); // lo que no ha cargado: {t, fn}
// Transporte: pestaña abierta, buses calculados, hora de salida elegida (null = ahora) y pantalla abierta.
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
// Un texto de la configuración, con sus enlaces (js/tierras.js).
const direccion = (a) => (a.startsWith('app:') ? app(a.slice(4)) : a.startsWith('fuente:') ? comisarias?.fuentes[a.slice(7)] : a);
const rico = (l) => l.map((x) => { if (typeof x === 'string') return x.replace('{fecha}', () => fecha(comisarias.consultado)); const u = direccion(x[1]); return !u ? x[0] : u.startsWith('tel:') ? el('a', { href: u }, x[0]) : enlace(u, x[0]); });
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
