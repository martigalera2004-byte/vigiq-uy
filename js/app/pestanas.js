// Las 4 pestañas de abajo, sus pantallas de entrada y la ficha de SOS.
'use strict';
// ---------- cómo te mueves ----------
// Lo elegido sale primero en los caminos y en los tramos del viaje; lo demás, en «Ver más». Solo se guarda en este móvil.
const MEDIOS = { pie: ['A pie', 'pie'], bus: ['Bus', 'bus'], coche: ['Coche', 'coche'], bici: ['Bici', 'bici'] };
let mueves = ['pie', 'bus'];
try { const g = JSON.parse(localStorage.getItem('mueves')); if (Array.isArray(g)) { const l = Object.keys(MEDIOS).filter((k) => g.includes(k)); if (l.length) mueves = l; } } catch { /* navegación privada */ }
function ponerMedio(k) {
  const l = Object.keys(MEDIOS).filter((x) => (x === k ? !mueves.includes(k) : mueves.includes(x)));
  if (!l.length) { mensaje = 'Deja al menos una.'; return pintar(); }
  mueves = l; mensaje = '';
  try { localStorage.setItem('mueves', JSON.stringify(mueves)); } catch { /* navegación privada */ }
  pintar();
}
const textoMedios = () => mayus(lista(mueves.map((k) => MEDIOS[k][0].toLowerCase())));
const vistaMueves = () => [cabecera('pie', 'Cómo te mueves', 'Una o varias'),
  tarjeta(Object.entries(MEDIOS).map(([k, [t, ic]]) => el('button', { type: 'button', class: 'interruptor', role: 'switch', 'aria-checked': String(mueves.includes(k)), onclick: () => ponerMedio(k) }, icono(ic), el('span', {}, el('b', {}, t)), el('i', { 'aria-hidden': 'true' })))),
  nota(`Lo que elijas sale primero al buscar un camino. Lo demás queda en «Ver más». Con el coche, las gasolineras salen delante en «Explorar».`), candado()];

// ---------- pestañas ----------
// La pestaña encendida sale de la pantalla que se ve: no hay que acordarse de cambiarla.
const PESTANAS = { mapa: null, explorar: 'explorar', viaje: 'miviaje', mas: 'mas' };
const DE_PESTANA = { explorar: ['explorar', 'locales', 'eventos', 'apunte'], viaje: ['miviaje', 'marcar', 'parada-viaje', 'compartir', 'viajes', 'recibido', 'largos', 'paradas', 'mios', 'nueva'], mas: ['mas', 'destino', 'noticias', 'avisos', 'atajos', 'divisas', 'sinred', 'taxis', 'ajustes', 'borrar', 'listo'] };
const deHacer = () => (hacer.vista === 'viaje' || hacer.anadir !== null ? 'viaje' : 'explorar');
function pestana() {
  const p = panel || (elegido?.vuelve ?? (elegido?.local && cercanos ? 'locales' : null));
  if (guia || !p) return 'mapa';
  if (p === 'hacer') return deHacer();
  if (p === 'mueves') return padres.get('mueves') === 'miviaje' ? 'viaje' : 'mas';
  return Object.keys(DE_PESTANA).find((k) => DE_PESTANA[k].includes(p)) || 'mapa';
}
// Las que no necesitan el mapa ocupan la pantalla entera.
const PAGINAS = new Set(['explorar', 'miviaje', 'mas', 'destino', 'noticias', 'avisos', 'atajos', 'divisas', 'sinred', 'taxis', 'ajustes', 'mueves', 'borrar', 'eventos', 'compartir', 'viajes', 'largos', 'mios', 'robo', 'listo']);
const esPagina = () => !guia && (PAGINAS.has(panel) || (panel === 'hacer' && hacer.vista === 'guardados'));
function pintarPestanas() {
  const cual = pestana();
  for (const b of $('pestanas').children) { const si = b.dataset.pestana === cual; b.classList.toggle('esta', si); si ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
  document.body.classList.toggle('pagina', esPagina()); document.body.classList.toggle('guiando', !!guia);
}
function irAPestana(k) {
  cerrarCapas(); padres.clear(); largo = null; elegido = null; cercanos = null; apunte = null; nueva = null; dedo = null; recibido = null; traer = false; pega = false; hacer.anadir = hacer.nuevo = null; mensaje = ''; verTodos = false;
  panel = PESTANAS[k];
  if (k === 'mapa' && posicion && !destino) siguiendo = true;
  abrirHoja(); pintar(); cont.scrollTop = 0;
  if (k === 'mapa' && posicion && !destino && tierraDe(posicion.lat, posicion.lon) === tierra) encuadrar([[posicion.lat, posicion.lon]], Math.max(mapa.getZoom(), 15));
}
for (const b of $('pestanas').children) b.onclick = () => { aconsejar(b.dataset.pestana); irAPestana(b.dataset.pestana); };
// Un consejo de una línea la primera vez que se entra en «Explorar» y en «Mi viaje». Al volver otra vez, ya no sale.
const CONSEJOS = { explorar: 'Toca uno y sale lo más cercano.', viaje: 'Empieza por «Mi ruta».' };
let consejo = null;
function aconsejar(k) {
  consejo = null;
  if (!CONSEJOS[k]) return;
  try { const l = JSON.parse(localStorage.getItem('consejos')) || []; if (l.includes(k)) return; localStorage.setItem('consejos', JSON.stringify([...l, k])); } catch { return; /* navegación privada */ }
  consejo = k;
}
const elConsejo = (k) => consejo === k && el('p', { class: 'consejo' }, CONSEJOS[k]);
// De dónde se abrió cada pantalla, para volver ahí. Sin nada apuntado, se vuelve al mapa.
const padres = new Map();
function apuntarPadre(p, de) {
  for (let x = de, n = 0; x && n < 12; x = padres.get(x), n++) if (x === p) return; // se está volviendo atrás: no se hace un círculo
  if (p !== de) padres.set(p, de);
}
function cerrarPanel() {
  const de = padres.get(panel) || null;
  padres.delete(panel); panel = de; mensaje = ''; verTodos = false; traer = false; pega = false;
  abrirHoja(); pintar(); cont.scrollTop = 0;
}

// ---------- piezas ----------
const tarjeta = (...h) => el('div', { class: 'tarjetas' }, h);
// Una línea de una lista: dibujo, qué es, un detalle y, a la derecha, el valor.
const linea = (ic, t, f, s, valor) => el('button', { type: 'button', class: 'linea-lista', onclick: f }, icono(ic), el('span', {}, el('b', {}, t), s && el('span', { class: 'menor' }, s)), valor && el('span', { class: 'menor valor' }, valor));
const titular = (t) => el('h2', { class: 'titular' }, t);

// ---------- Explorar ----------
let masSitios = false;
const CORTO = { 5: 'Cajeros', 7: 'Hospitales', 8: 'Cambio' };
function vistaExplorar() {
  const cuadro = (ic, t, f, x = {}) => el('button', { type: 'button', onclick: f, ...x }, icono(ic), el('span', {}, t)), cat = (i) => cuadro(CATS[i][2], CORTO[i] || CATS[i][1], () => verLocales(i), { 'aria-label': `${CATS[i][1]} cerca` });
  const coche = mueves.includes('coche'), delante = [...(coche ? [6] : []), 0, 1, 2, 3, 4, 5, 8], detras = coche ? [7] : [6, 7], g = Plan.guardados.length, hoy = hoyEn(tierra), ev = pais().eventos && eventos.filter((e) => e.hasta >= hoy);
  return [titular('Explorar'), elConsejo('explorar'),
    el('div', { class: 'rejilla' }, cuadro('sitios', 'Qué hacer', () => abrirHacer('cerca')), delante.map(cat), masSitios ? detras.map(cat) : cuadro('mas', 'Ver más', () => { masSitios = true; pintar(); })),
    tarjeta(linea('ok', 'Guardados', () => abrirHacer('guardados'), null, g ? String(g) : null),
      ev && linea('hora', 'Eventos', () => abrirPanel('eventos'), ev.length ? `El próximo, ${cuandoEs(ev[0])}` : 'Ninguno apuntado')),
    el('div', { class: 'par' }, boton('Preguntar', () => Chat.abrir(), 'gordo', 'chat'))];
}
function vistaEventos() {
  const hoy = hoyEn(tierra), l = eventos.filter((e) => e.hasta >= hoy);
  return [cabecera('hora', 'Eventos', `En ${pais().nombre}, con fecha confirmada`), l.length ? tarjeta(l.map(filaEvento)) : vacio('No tengo ninguno apuntado con fecha confirmada.', 'Ver qué hacer cerca', () => abrirHacer('cerca'), 'sitios'), l.length > 0 && nota('Solo están los que he encontrado en una fuente oficial. Habrá más.')];
}

// ---------- Mi viaje ----------
function vistaMiViaje() {
  const v = Plan.viaje, n = v?.puntos.length || 0, hay = todasEstancias().length, bus = pais().transbordos;
  return [titular('Mi viaje'), elConsejo('viaje'),
    tarjeta(linea('viaje', 'Mi ruta', () => abrirHacer('viaje'), n ? `${n === 1 ? '1 punto' : n + ' puntos'} · ${conDias(Plan.cuantos(v))}` : 'Añade los sitios a los que vas'),
      linea('casa', 'Mi estancia', () => abrirPanel('mios'), hay ? 'Verla o cambiarla' : 'Tu casa o tu hotel'),
      bus ? linea('hora', 'Próximas salidas cerca', () => { ubicar(); siguiendo = false; abrirPanel('paradas', 'miviaje'); }, 'Bus, tren y metro') : linea('bus', 'Buses entre ciudades', () => abrirPanel('largos'), 'Con el horario oficial')),
    tarjeta(linea(mueves[0], 'Cómo te mueves', () => abrirPanel('mueves'), textoMedios()),
      linea('ok', 'Mis viajes', () => abrirPanel('viajes'), null, Plan.viajes.length ? String(Plan.viajes.length) : null),
      n > 0 && linea('compartir', 'Compartir', () => abrirPanel('compartir'))),
    el('div', { class: 'par' }, boton(hay ? 'Volver a mi estancia' : 'Poner mi estancia', volverAMiEstancia, 'gordo', 'casa'))];
}

// ---------- Más ----------
const vistaMas = () => [titular('Más'),
  tarjeta(linea('zona', 'Destino', () => abrirPanel('destino'), null, pais().nombre)),
  tarjeta(linea('noticia', 'Noticias', () => abrirPanel('noticias')), linea('campana', 'Avisos en el móvil', () => abrirPanel('avisos'), null, avisa.si ? 'Activados' : null), linea('divisas', 'Divisas', abrirDivisas), linea('coche', 'Taxis y bici', () => abrirPanel('taxis')), linea('bajar', 'Usar sin conexión', () => abrirPanel('sinred'))),
  tarjeta(linea('filtro', 'Ajustes', () => abrirPanel('ajustes')), linea('candado', 'Privacidad', () => abrirAcerca('privacidad')), linea('info', 'Ayuda', abrirAyuda), linea('cambio', 'Repetir la guía', () => Recorrido.empezar()))];
// Al acabar la guía: 4 cosas opcionales. Cada permiso se pide solo al tocar su línea.
function abrirListo() { padres.clear(); abrirPanel('listo', null); mirarGuardado(); }
const vistaListo = () => [cabecera('ok', 'Déjalo listo', 'Opcional, cuando quieras'),
  tarjeta(linea('pie', 'Cómo te mueves', () => abrirPanel('mueves'), textoMedios()),
    linea('aqui', 'Activar mi ubicación', () => { if (negada) return pedirUbi(); mensaje = ''; vigilar(); pintar(); }, 'Para saber cómo es la zona donde estás', posicion ? 'Activada' : vigilando !== null ? 'Buscando…' : null),
    linea('casa', 'Poner mi estancia', () => (todasEstancias().length ? abrirPanel('mios') : nuevaEstancia()), 'Para volver con un toque', todasEstancias().length ? 'Puesta' : null),
    linea('bajar', 'Guardar el mapa', () => abrirPanel('sinred'), 'Para usarlo sin conexión', Object.keys(guardadas).length ? 'Guardado' : null)),
  el('div', { class: 'par' }, boton('Ir al mapa', () => irAPestana('mapa'), 'gordo', 'lugar'))];
const vistaDestinos = () => [cabecera('zona', 'Destino', 'Moneda, emergencias, transporte y mapa'),
  tarjeta(Object.entries(TIERRAS).map(([k, t]) => el('button', { type: 'button', class: 'linea-lista', 'aria-pressed': String(k === tierra), onclick: () => { padres.clear(); viajarA(k); abrirHoja(); } }, icono('zona'), el('span', {}, el('b', {}, t.nombre), el('span', { class: 'menor' }, `Emergencias ${t.sos} · ${moneda(t.moneda) || t.moneda}`)), k === tierra && icono('ok')))),
  nota('Cambia solo si mueves el mapa al otro sitio o si activas la ubicación allí.')];
const vistaTaxis = () => [cabecera('coche', 'Taxis y bici', pais().nombre), tarjeta(servicios()), el('div', { class: 'bloque' }, el('h3', {}, 'Bici'), notaBici())];
const vistaAjustes = () => [cabecera('filtro', 'Ajustes'),
  tarjeta(linea(mueves[0], 'Cómo te mueves', () => abrirPanel('mueves'), textoMedios()),
    !ANDROID && linea('atajo', 'Aviso al llegar a una zona', () => abrirPanel('atajos'), 'Con la app cerrada, usando Atajos')),
  tarjeta(linea('cerrar', 'Borrar todos mis datos', () => abrirPanel('borrar'), 'Lo que la app guarda en este móvil'))];

// ---------- SOS ----------
function pintarSos() {
  const l = emergencias(), uno = l.length === 1, fila = (ic, t, f) => linea(ic, t, () => { $('sos').close(); f(); });
  $('sos-cuerpo').replaceChildren(
    el('div', { class: 'llamadas' }, l.map((x) => el('a', { class: 'llama', href: 'tel:' + x.n }, icono('telefono'), el('span', {}, el('b', {}, `Llamar al ${x.n}`), el('span', {}, uno ? `Emergencias en ${x.pais}` : x.pais))))),
    uno ? '' : el('p', { class: 'menor' }, 'No sé en qué país estás. ', boton('Activar la ubicación', () => (negada ? pedirUbi() : vigilar()), 'enlace')),
    el('div', { class: 'tarjetas' }, fila('a-robo', 'Me han robado', () => { dejarGuia(); abrirPanel('robo', null); }), fila('policia', 'Comisaría más cercana', abrirComisaria), fila('casa', todasEstancias().length ? 'Volver a mi estancia' : 'Poner mi estancia', volverAMiEstancia)));
}
function abrirSos() { cerrarCapas(); pintarSos(); if (!$('sos').open) $('sos').showModal(); }
const dejarGuia = () => { if (guia) { guia = null; soltarPantalla(); } };
$('abrir-sos').onclick = abrirSos;
$('cerrar-sos').onclick = () => $('sos').close();
$('sos').onclick = (e) => { if (e.target === $('sos')) $('sos').close(); };
