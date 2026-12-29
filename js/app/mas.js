// Paneles y uso sin conexión.
'use strict';
// ---------- pantallas ----------
function abrirPanel(p, de = panel) { // «de»: a qué pantalla se vuelve
  apuntarPadre(p, de);
  panel = p; elegido = null; verTodos = false; mensaje = ''; siguiendo = false;
  if (p === 'largos') pedirBuses('largos');
  if (p === 'sinred') mirarGuardado();
  if (p === 'avisos') mirarAvisos();
  abrirHoja(); pintar();
}
// Con flecha si vuelve a otra pantalla; con aspa si se cierra y queda el mapa.
function cabecera(ic, t, s, cerrar, mas) {
  const atras = !!panel && !!(cerrar || padres.get(panel)), sale = el('button', { type: 'button', 'aria-label': atras ? 'Volver' : 'Cerrar', onclick: cerrar || cerrarPanel }, icono(atras ? 'atras' : 'cerrar'));
  return el('div', { class: 'cabecera' }, atras ? sale : el('span', { class: 'ficho', n: 'yo' }, icono(ic)), el('div', {}, el('h2', {}, t), s && el('p', { class: 'menor' }, s)), mas && el('button', { type: 'button', class: 'mas', 'aria-label': 'Más opciones', 'aria-haspopup': 'dialog', onclick: () => abrirMas(t, mas()) }, icono('mas')), !atras && sale);
}
// Los tres puntos: lo que no hace falta tener siempre delante. Cada opción: {ic, t, s, f} o {ic, t, s, url}.
function abrirMas(titulo, l) {
  const m = $('mas');
  $('mas-titulo').textContent = titulo;
  $('mas-cuerpo').replaceChildren(...l.filter(Boolean).map((x) => { const dentro = [icono(x.ic), el('span', {}, el('b', {}, x.t), x.s && el('span', { class: 'menor' }, x.s))]; return el('button', { type: 'button', onclick: () => { m.close(); x.f(); } }, dentro); }));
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
  if (panel === 'explorar') return vistaExplorar();
  if (panel === 'eventos') return vistaEventos();
  if (panel === 'miviaje') return vistaMiViaje();
  if (panel === 'mueves') return vistaMueves();
  if (panel === 'mas') return vistaMas();
  if (panel === 'destino') return vistaDestinos();
  if (panel === 'listo') return vistaListo();
  if (panel === 'taxis') return vistaTaxis();
  if (panel === 'ajustes') return vistaAjustes();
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
  const T = Transporte.datos.largos, cab = cabecera('bus', 'Buses entre ciudades', 'Directos, con el horario oficial', largo?.vuelve && (() => { largo = null; abrirHacer('viaje', false); }));
  if (!T) return [cab, reintento('horarios') || el('p', { class: 'bloque' }, 'Cargando los horarios…')];
  largo ||= { o: Transporte.lugar('Montevideo'), d: Transporte.lugar('Punta del Este'), fecha: Transporte.ahora().fecha };
  const elegirLugar = (k, t) => el('div', { class: 'punta' }, el('span', {}, t), el('button', { type: 'button', id: 'largo-' + k, 'aria-label': `${t}: ${T.lugares[largo[k]][0]}. Cambiar`, onclick: () => abrirBusca('largo-' + k) }, el('span', {}, T.lugares[largo[k]][0]), icono('lupa')));
  return [cab, el('div', { class: 'trayecto' }, elegirLugar('o', 'De'), elegirLugar('d', 'A'),
    el('button', { type: 'button', 'aria-label': 'Cambiar ida por vuelta', onclick: () => { largo = { ...largo, o: largo.d, d: largo.o, notao: largo.notad, notad: largo.notao }; verTodos = false; pintar(); } }, icono('cambio'))),
    el('div', { class: 'cuando' }, el('label', { htmlFor: 'dia-largo' }, 'Día'), el('input', { id: 'dia-largo', type: 'date', value: largo.fecha, onchange: (e) => { if (e.target.value) largo.fecha = e.target.value; verTodos = false; pintar(); } })),
    largo.notao && nota(largo.notao), largo.notad && nota(largo.notad),
    ...filasLargas(largo.o, largo.d, largo.fecha, (f) => { largo.fecha = f; verTodos = false; pintar(); }), notaLargos()];
}

// ---------- sin conexión e icono en la pantalla de inicio ----------
const ZONAS_MAPA = Object.assign({}, ...Object.values(TIERRAS).map((t) => t.regiones));
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let guardadas = {}, bajando = null, appLista = false;
async function mirarGuardado() {
  guardadas = await Mapa.estado();
  appLista = 'serviceWorker' in navigator && !!(await navigator.serviceWorker.getRegistration())?.active;
  if (panel === 'sinred' || panel === 'listo') pintar();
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
    const k = Object.keys(TIERRAS).find((x) => TIERRAS[x].regiones[z]);
    await Promise.all([cargarLocales(k), Lugares.cargar(k), ...TIERRAS[k].redes.map((r) => Rutas.cargar(r)), ...(TIERRAS[k].transbordos ? [Viajes.cargar()] : [])]);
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
