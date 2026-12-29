// Caminar, pintar la pantalla y la ficha de abajo.
'use strict';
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
  if (guia.quedan === undefined) return [cartel('yo', '', 'Buscando tu ubicación…', 'Sal a un sitio abierto.', parar)];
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
const SIN_GPS = new Set(['divisas', 'avisos', 'atajos', 'sinred', 'borrar', 'noticias', 'viajes', 'compartir', 'recibido', 'largos', 'explorar', 'miviaje', 'mas', 'destino', 'taxis', 'ajustes', 'mueves', 'eventos', 'mios', 'robo']);
let gpsEnPausa = false, estabaAqui = false;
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
  // «Dónde estoy» se abre baja, para que se vea el mapa.
  const enAqui = !guia && !panel && !elegido && !destino && !!posicion;
  if (enAqui && !estabaAqui) ponerHoja(false);
  estabaAqui = enAqui;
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
  pintarPestanas(); dibujar(); colocarEstancias(); colocarPlan();
  const ahora = pantallaDe();
  if (ahora !== pintado) { pintado = ahora; acomodar(); }
  if (elegido !== elegidoAntes || panel !== panelAntes) { elegidoAntes = elegido; panelAntes = panel; acomodar(); }
}

// ---------- hoja ----------
const hoja = $('hoja'), asa = $('asa');
const cont = $('contenido'), quieto = matchMedia('(prefers-reduced-motion:reduce)'), ancha = matchMedia('(min-width:800px)');
cont.addEventListener('click', () => { hacer.nuevo = null; }, true); // el punto recién añadido deja de estar resaltado al tocar otra cosa
const encogida = () => hoja.classList.contains('mini');
// Encogida se ve solo lo primero (el cartel). Guiando se queda entera: es corta y dice por dónde seguir.
function medirBaja() {
  if (!encogida()) return;
  let h = 0;
  if (!guia) for (const x of cont.children) { if (!x.offsetHeight) continue; h = x.offsetTop - cont.offsetTop + x.offsetHeight; if (h >= 90 && !x.nextSibling?.matches?.(innerHeight >= 700 && h < 160 ? '.cerca:not(.solo-abierta),.par' : '.cerca:not(.solo-abierta)')) break; }
  cont.style.setProperty('--baja', guia ? '43dvh' : Math.min(h, 230) + (innerHeight < 640 ? 6 : 12) + (cont.querySelector('.par.fija')?.offsetHeight || 0) + 'px');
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
  if (e.touches.length === 1 && !ancha.matches && !esPagina() && !e.target.closest('.flota,input,.leaflet-container,.mango')) agarrar(e.touches[0].clientX, e.touches[0].clientY);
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
