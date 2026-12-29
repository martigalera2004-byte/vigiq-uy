// Mi estancia: dónde se duerme y cómo volver.
'use strict';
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
// Vuelve a donde duermes hoy según tu viaje o, con una sola estancia donde estás, a esa.
function volverAMiEstancia() {
  const k = dondeEstoy(), todas = todasEstancias(), aqui = todas.filter((e) => tierraDe(e.lat, e.lon) === k), hoy = dondeDuermoHoy();
  dejarGuia();
  if (!todas.length) nuevaEstancia(); else if (hoy && tierraDe(hoy.lat, hoy.lon) === k) volverA(hoy); else if (aqui.length === 1) volverA(aqui[0]); else abrirPanel('mios');
}
function nuevaEstancia(vieja) {
  const enCasa = tierra === aqui; // se mira el sitio donde vive el móvil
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
    x.casa && el('div', { class: 'par' }, boton('Quitarlo', () => { ponerAlojamiento(n.q, null); salir('Quitado.'); }, 'gordo claro')),
    candado('Solo en este móvil. No va en el enlace de «Compartir» ni le llega a Claude.')];
}
// La fila de cada sitio donde se pasa la noche.
function filaDormir(x, q) {
  return x.noches > 0 && el('button', { type: 'button', class: 'dormir', onclick: () => abrirAlojamiento(q) }, icono('casa'), x.casa ? el('span', {}, el('b', {}, Estancia.oculta ? 'Alojamiento guardado' : x.casa.n), x.casa.lat === undefined && el('span', { class: 'menor' }, 'Falta la dirección')) : el('span', {}, 'Poner dónde duermes'));
}
function vistaNueva() {
  if (nueva.q !== undefined) return vistaAlojamiento();
  const n = nueva, otra = Object.keys(TIERRAS).find((k) => k !== tierra), cerrar = () => { nueva = null; cerrarPanel(); };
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
      nueva = null; panel = padres.get('nueva') || null; abrirPanel('mios', panel === 'mios' ? padres.get('mios') : panel || 'miviaje');
      mensaje = r.guardada ? 'Guardada. Para volver, toca «Volver a mi estancia» en «Mi viaje» o en SOS.' : 'Este navegador no deja guardar datos (¿navegación privada?). Se perderá al cerrar la app.';
      pintar();
    }, 'gordo', 'casa'))];
}
function vistaEstancia() {
  const e = elegido.estancia, z = zonaEn(e.lat, e.lon);
  return [cartel(clase(z), z ? `${mayus(nombreEn(z, e.lat, e.lon))}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos de la zona', e.nombre, recomienda(z), quitarElegido),
    el('div', { class: 'par' }, boton('Volver aquí', () => volverA(e), 'gordo', 'casa')), el('div', { class: 'par dos' }, boton('Cambiarla', () => (e.q !== undefined ? abrirAlojamiento(e.q) : nuevaEstancia(e)), 'gordo claro'),
      boton('Quitarla', () => { e.q !== undefined ? ponerAlojamiento(e.q, null) : Estancia.quitar(e); elegido = null; abrirPanel('mios', 'miviaje'); mensaje = `«${e.nombre}» ya no está guardada.`; pintar(); }, 'gordo claro')),
    !Estancia.oculta && e.dir && nota(e.dir), candado()];
}
function vistaMios() {
  const l = todasEstancias(), algo = l.length > 0 || !Plan.vacio;
  return [cabecera('casa', 'Mi estancia', 'Todo está solo en este móvil', null, () => [
      algo && { ic: 'enviar', t: 'Enviar el código', s: 'Para pasarlo a otro móvil. Lleva la dirección, tus sitios y tus viajes con sus fechas: mándalo solo a quien quieras', f: enviarCodigo },
      { ic: 'cambio', t: 'Tengo un código', s: 'El que has enviado desde el otro móvil', f: () => { traer = true; pintar(); $('codigo-estancia').focus(); } },
      { ic: 'cerrar', t: 'Borrar todos mis datos', f: () => abrirPanel('borrar') }]),
    l.length ? l.map((e) => el('button', { type: 'button', class: 'fila', onclick: () => { abrirEstancia(e); encuadrar([[e.lat, e.lon]], 16); } }, el('span', { class: 'ficho', n: nivelLista(zonaEn(e.lat, e.lon)) }, icono('casa')), el('span', {}, el('b', {}, e.nombre), el('span', { class: 'menor' }, e.q !== undefined ? `De tu viaje: ${e.en}` : dondeCae(e)), avisoLista(zonaEn(e.lat, e.lon))))) : !traer && vacio('Pon tu casa o tu hotel para volver con un toque.', 'Poner mi estancia', () => nuevaEstancia(), 'casa'),
    l.length > 0 && el('div', { class: 'par' }, boton('Añadir otra', () => nuevaEstancia(), 'gordo claro', 'casa')),
    l.length > 0 && el('label', { class: 'casilla', style: 'margin-top:10px' }, el('input', { type: 'checkbox', checked: Estancia.oculta, onchange: (e) => { Estancia.ocultar(e.target.checked); pintar(); } }), 'Ocultarla en el mapa, para hacer capturas'),
    Estancia.oculta && l.length > 0 && el('p', { class: 'menor' }, 'Si pides el camino de vuelta, el mapa sí enseña dónde acaba.'),
    !instalada && ESIPHONE && nota('Esto es la web. Si usas la app desde el icono del móvil, ponla allí: el iPhone guarda los datos de cada una por separado.'),
    traer ? el('div', { class: 'bloque' }, el('h3', {}, 'Pega el código'), el('div', { class: 'par', style: 'margin-top:6px' }, el('input', { class: 'caja-texto', id: 'codigo-estancia', type: 'text', autocomplete: 'off', placeholder: 'Pega aquí el código', 'aria-label': 'Código del otro móvil' }), boton('Añadir a este móvil', traerCodigo))) : l.length > 0 && nota('¿Otro móvil? En los tres puntos puedes pasar tus datos con un código.')];
}
async function enviarCodigo() {
  const text = `Abre Vigía, «Mi viaje», «Mi estancia», los tres puntos, «Tengo un código» y pega este mensaje entero:\n${Estancia.codigo()}`;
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
  el('div', { class: 'par' }, boton('Sí, borrar todo', borrarTodo, 'gordo claro'), boton('No, dejarlo como está', cerrarPanel))];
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
    ...(cerca ? pais().volver : pais().volverLejos).map(([t, a]) => [t, direccion(a)]).filter(([, u]) => u).slice(0, 1).map(([t, u]) => el('a', { ...fuera, ...(u.startsWith('tel:') ? { target: null } : {}), href: u }, icono('coche'), t)));
}
