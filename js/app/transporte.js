// Otras formas de ir: bus, tren, bici, coche y taxi.
'use strict';
// ---------- otras formas de ir ----------
const regionDe = (p) => Rutas.redDe(p.lat, p.lon)?.region;
const salidaBus = () => cuando || (pais().transbordos ? Viajes : Transporte).ahora();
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
  if (pais().transbordos) {
    if (!pedirViajes()) return;
    const { fecha: f, min: m } = salidaBus();
    buses = { tipo: 'viajes', min: m, fecha: f, lista: Viajes.buscar({ de: [viaje.de.lat, viaje.de.lon], a: [destino.lat, destino.lon], fecha: f, min: m, castigo: castigo(momentoEn(f, m)), orden: ordenNoche(f) }) };
    verVivo();
    return;
  }
  const { de } = viaje, ra = regionDe(de), rb = regionDe(destino), { fecha, min } = salidaBus();
  if (ra === pais().urbana && rb === pais().urbana) {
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
  for (const p of piernas(x)) { L.polyline(p.linea, { className: 'via-orilla', weight: 9, interactive: false }).addTo(dibujo); L.polyline(p.linea, { className: 'via', weight: 5, dashArray: '1 9', interactive: false }).addTo(dibujo); }
  L.polyline(l, { className: 'via-orilla', weight: 11, interactive: false }).addTo(dibujo);
  L.polyline(l, { className: 'via', weight: 6.5, interactive: false }).addTo(dibujo);
  l.forEach((p, i) => L.circleMarker(p, { radius: i && i < l.length - 1 ? 2.5 : 7, className: 'via parada-via', weight: i && i < l.length - 1 ? 0 : 4, fillOpacity: 1, interactive: false }).addTo(dibujo));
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
function filasLargas(o, d, fecha, ir) { // «ir»: cambiar de día
  const hoy = Transporte.ahora(), todos = Transporte.largos(o, d, fecha), desde = fecha === salidaBus().fecha ? salidaBus().min : fecha === hoy.fecha ? hoy.min : 0;
  const l = todos.filter((x) => x.sale >= desde), v = verTodos ? l : l.slice(0, 6);
  if (!Transporte.cubre(fecha)) return [vacio('Los horarios que tengo no cubren ese día.', 'Ver los de hoy', () => ir(hoy.fecha), 'hora')];
  if (!todos.length) return [vacio('No hay ningún bus directo ese día; puede haberlo con transbordo.', 'Ver el día siguiente', () => ir(sumaDias(fecha, 1)), 'hora')];
  if (!l.length) return [vacio('Ese día ya no queda ninguno a partir de esa hora.', 'Ver el día siguiente', () => ir(sumaDias(fecha, 1)), 'hora')];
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
    return [el('div', { class: 'bloque' }, el('h3', {}, `De ${o.nombre} a ${d.nombre}`), elegirHora(), filasLargas(o.i, d.i, salidaBus().fecha, (f) => cambiarHora({ fecha: f, min: f === Transporte.ahora().fecha ? Transporte.ahora().min : 0 }))),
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
const notaBici = () => nota(rico(pais().bici));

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
  return [
    ...pais().taxis.map((x) => { const u = x.uber ? uber : direccion(x.a); return u && filaServicio('coche', x.uber ? 'Uber' : x.t, x.uber ? conDestino : x.tienda ? `Se abre en ${ANDROID ? 'Google Play' : 'el App Store'}. El destino lo pones tú` : x.s, u); }),
    el('p', { class: 'menor servicio-nota' }, rico(pais().taxisNota)),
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
  const ven = destino.modos ? [...op.filter(([k]) => mueves.includes(k)), ...op.filter(([k]) => !mueves.includes(k))] : op.filter(([k]) => mueves.includes(k) || k === modo); // lo que usa la persona; lo demás, en «Ver más»
  return [
    el('div', { class: 'modos', role: 'group', 'aria-label': 'Cómo ir' }, ven.map(([k, n, t]) => el('button', { type: 'button', 'aria-pressed': String(modo === k), 'aria-label': `${n} ${t}`, onclick: () => { modo = k; elegidoModo = true; porLargo = false; porNoche = null; if (k === 'bus') buses ? verVivo() : calcularBuses(); pintar(); verCamino(); } }, icono(k), el('span', {}, t || n))), ven.length < op.length && el('button', { type: 'button', 'aria-label': `Ver más: ${lista(op.filter((x) => !ven.includes(x)).map((x) => x[1].toLowerCase()))}`, onclick: () => { destino.modos = true; pintar(); } }, icono('mas'), el('span', {}, 'Ver más'))),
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
  for (const p of pies) if (p) { L.polyline(p.linea, { className: 'via-orilla', weight: 9, interactive: false }).addTo(dibujo); L.polyline(p.linea, { className: 'via', weight: 5, dashArray: '1 9', interactive: false }).addTo(dibujo); }
  for (const t of o.tramos) {
    const l = Viajes.trazo(t.ruta, t.i, t.j);
    L.polyline(l, { className: 'via-orilla', weight: 11, interactive: false }).addTo(dibujo);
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
mapa.on('moveend', () => { if (pais().transbordos && mapa.getZoom() >= 15) acomodar(); });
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
    const linea = Viajes.datos.lineas.find((x) => x.op === p.op && Viajes.misma(x.n, v.linea)) || { n: v.linea, color: '#6a6270', letra: '#fff', tipo: 0 };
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
    el('div', { class: 'bloque' }, el('h3', {}, 'Próximas salidas'), l.length ? el('ul', { class: 'salidas' }, l.map(filaSalida)) : vacio('No hay salidas en las próximas horas.', 'Ver otras paradas', () => abrirPanel('paradas'), 'bus'),
      !verTodos && l.length === 8 && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace')),
    gps.length > 0 && el('div', { class: 'par' }, boton('Ver los buses en el mapa', () => { ponerHoja(false); encuadrar([[p.lat, p.lon], ...gps.map((x) => x.vivo.gps)], 16); }, 'gordo claro', 'bus')),
    el('div', { class: 'par' }, boton('Ir a esta parada', () => irA(paraIr(p)), 'gordo', 'lugar')),
    !v ? nota('Pidiendo el tiempo real…') : v.falla && nota('Ahora no me llega el tiempo real. Las horas son las del horario.'),
    notaHorario([p.op])];
}
function vistaCercanas() {
  const cab = cabecera('hora', 'Próximas salidas cerca');
  if (!Viajes.datos) return [cab, reintento('horarios') || el('p', { class: 'bloque' }, 'Cargando los horarios…')];
  const aqui = posicion && tierraDe(posicion.lat, posicion.lon) === tierra, c = mapa.getCenter(), de = aqui ? [posicion.lat, posicion.lon] : [c.lat, c.lng], { fecha: f, min } = Viajes.ahora();
  const l = Viajes.datos.paradas.filter((p) => p.rutas.length).map((p) => ({ p, d: Rutas.metrosEntre(de, [p.lat, p.lon]) })).sort((a, b) => a.d - b.d).slice(0, verTodos ? 12 : 6);
  return [cab, el('p', { class: 'bloque' }, aqui ? 'Las paradas más cercanas a ti. Toca una para ver el tiempo real:' : 'Aún no sé dónde estás. Estas son las del centro del mapa:'),
    ...l.map(({ p, d }) => el('button', { type: 'button', class: 'fila', onclick: () => { abrirParada(p); encuadrar([[p.lat, p.lon]], 17); } }, el('span', { class: 'ficho', n: nivelLista(zonaEn(p.lat, p.lon)) }, icono(ICONO_VIAJE[p.rutas[0][0].linea.tipo])),
      el('span', {}, el('b', {}, paradaDe(p.nombre)), el('span', { class: 'menor' }, `A ${metros(d)} · ${Viajes.proximas(p, f, min, 3).map((x) => `${x.linea.n} ${horaDe(x.h)}`).join(', ') || 'sin salidas pronto'}`), avisoLista(zonaEn(p.lat, p.lon))))),
    !verTodos && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace')];
}
