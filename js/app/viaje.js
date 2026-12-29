// Mi viaje: la ruta por puntos, compartirla y la lista de viajes.
'use strict';
// ---------- mi viaje ----------
const mesDe = (iso) => iso.slice(0, 7), fechaCorta = (iso, mes) => diaCorto(iso, { weekday: 'short', day: 'numeric', ...(mes ? { month: 'short' } : {}) }).replace(',', '');
const fechasDe = (v, x) => {
  const a = x.desde, b = x.desde + x.noches;
  if (!v.desde) return x.noches ? `Días ${a + 1} ${x.noches === 1 ? 'y' : 'a'} ${b + 1} · ${conNoches(x.noches)}` : `Día ${a + 1} · solo el día`;
  const A = fechaDia(v, a), B = fechaDia(v, b);
  return x.noches ? `${fechaCorta(A, mesDe(A) !== mesDe(B))} – ${fechaCorta(B, true)} · ${conNoches(x.noches)}` : `${fechaCorta(A, true)} · solo el día`;
};
const volverDePunto = () => { Object.assign(hacer, { punto: null, antes: null, abre: null, nombra: null }); mensaje = ''; cont.scrollTop = 0; pintar(); verDia(); };
function vistaHacer() {
  const h = hacer, v = Plan.viaje, viajando = h.vista === 'viaje';
  if (h.punto !== null && !v?.puntos[h.punto]) h.punto = null;
  const x = viajando && v && h.punto !== null && Plan.porPuntos(v)[h.punto], n = v?.puntos.length || 0;
  const titulo = x ? x.n : viajando ? 'Mi ruta' : h.vista === 'guardados' ? 'Guardados' : 'Qué hacer';
  const sub = x ? `Punto ${h.punto + 1} · ${mayus(fechasDe(v, x)).replace(/ · .*/, '')}` : viajando ? (n ? `${n === 1 ? '1 punto' : n + ' puntos'} · ${conDias(Plan.cuantos(v))}` : 'Tu ruta, punto a punto') : h.vista === 'guardados' ? 'Tus sitios' : desdeDonde().t;
  return [cabecera(viajando ? 'viaje' : 'sitios', titulo, sub, x ? volverDePunto : h.anadir !== null ? () => { const i = h.anadir; h.anadir = null; h.vista = 'viaje'; h.dia = i; h.punto = puntoDelDia(v, i); mensaje = ''; cont.scrollTop = 0; pintar(); verDia(); } : null, x ? () => opcionesPunto(h.punto) : viajando ? opcionesViaje : null),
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
  else { const l = Plan.porPuntos(v); const cabe = Plan.cuantos(v) < Plan.MAX_DIAS; guardarViaje({ ...Plan.dePuntos(v, [...l, { n, lat: r.lat, lon: r.lon, noches: cabe ? 1 : 0, o: cabe ? 0 : Plan.MAX_DIAS, dias: [] }]) }); hacer.abre = null; hacer.nuevo = l.length; }
  panel = 'hacer'; elegido = null; abrirHoja(); pintar(); verDia();
  // La tarjeta nueva, a la vista y resaltada hasta que se toque otra cosa.
  const t = !mensaje && cont.querySelector('.tarjeta.nuevo');
  if (t) { t.scrollIntoView({ block: 'nearest' }); t.querySelector('.cual').focus({ preventScroll: true }); }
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
const alViaje = (n, lat, lon) => Plan.viaje?.puntos.length > 0 && accion('viaje', 'A mi viaje', () => nuevoPunto({ nombre: n, lat, lon }), { 'aria-label': 'Añadir a mi viaje' });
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
    { ic: 'lugar', t: 'Corregirlo en el mapa', s: 'Si no cae donde es', f: () => marcar({ i: q, n: x.n, lat: x.lat, lon: x.lon }) }, { ic: 'cerrar', t: 'Quitar de mi ruta', f: () => quitarPunto(q) }];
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
function abrirPunto(i) { const v = Plan.viaje; padres.set('hacer', 'miviaje'); hacer.vista = 'viaje'; hacer.punto = i; hacer.dia = Plan.porPuntos(v)[i].i0; hacer.antes = null; hacer.abre = null; hacer.nombra = null; panel = 'hacer'; mensaje = ''; abrirHoja(); pintar(); verDia(); }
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
  const urbana = (x) => TIERRAS[k].urbana && zonaEn(x.lat, x.lon)?.properties.region === TIERRAS[k].urbana;
  if (tierra !== k) ponerTierra(k);
  if (TIERRAS[k].transbordos || (urbana(a) && urbana(b))) {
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
const conocidos = () => Object.keys(TIERRAS).flatMap((k) => pueblos[k] || []).map(([n, lat, lon]) => ({ n, lat, lon })).concat(sitios).map((x) => ({ n: x.n.replace(/ \(.*?\)$/, ''), lat: x.lat, lon: x.lon }));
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
  const v = Plan.viaje, t = textoViaje(v), planes = v.dias.some((d) => d.p.length), casilla = (k, n) => el('label', { class: 'casilla' }, el('input', { type: 'checkbox', checked: comparte[k], onchange: (e) => { comparte[k] = e.target.checked; mensaje = ''; pintar(); } }), n);
  const copiarlo = () => copiar(t, () => { mensaje = 'Copiado. Pégalo en un mensaje.'; cont.scrollTop = 0; pintar(); });
  const enviar = () => (navigator.share ? navigator.share({ text: t }).catch((e) => { if (e.name !== 'AbortError') copiarlo(); }) : copiarlo());
  return [cabecera('compartir', 'Compartir el viaje', 'Quien toque el enlace lo abre en Vigía'),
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
  if (!v || !tierraDe(v.puntos[0].lat, v.puntos[0].lon)) { if (panel !== 'viajes') { panel = 'miviaje'; elegido = null; } mensaje = MAL_ENLACE; abrirHoja(); cont.scrollTop = 0; return pintar(); }
  pega = false; cerrarCapas();
  const mio = Plan.viaje?.puntos.length > 0, puesto = mio && Plan.esIgual(Plan.viaje, v);
  if (!mio || puesto) {
    if (!puesto) { Plan.ponerViaje(v); llegado = Plan.viaje; }
    Object.assign(hacer, { vista: 'viaje', punto: null, abre: null, antes: null, nombra: null, dia: 0, tramos: new Set() }); recibido = null;
    abrirPanel('hacer', 'miviaje'); cont.scrollTop = 0; mensaje = puesto ? 'Este viaje ya lo tienes.' : 'Viaje guardado en este móvil. Ya es tuyo: puedes cambiarlo.';
    if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
    pintar(); return verDia();
  }
  recibido = { ...v, guardado: Plan.sumarViaje(v) };
  abrirPanel('recibido'); cont.scrollTop = 0;
  if (tierra !== tierraViaje(v)) ponerTierra(tierraViaje(v));
  encuadrar(v.puntos.map((y) => [y.lat, y.lon]), 11);
}
function vistaRecibido() {
  const v = recibido, l = Plan.porPuntos(v), volver = () => { recibido = null; panel = 'miviaje'; mensaje = ''; cont.scrollTop = 0; pintar(); };
  const quedar = () => cambiarDeViaje(() => { Plan.abrirViaje(v.guardado); recibido = null; mensaje = 'Es el que ves ahora. El que tenías está en «Mis viajes».'; });
  return [cabecera('viaje', 'Te han pasado un viaje', `${l.length === 1 ? '1 punto' : l.length + ' puntos'} · ${conDias(Plan.cuantos(v))}`, volver),
    el('div', { class: 'par' }, v.guardado ? boton('Verlo ahora', quedar, 'gordo', 'viaje') : boton('Ir a «Mis viajes»', () => abrirPanel('viajes'), 'gordo', 'viaje')),
    el('ol', { class: 'ruta sola' }, l.map((x, i) => el('li', { class: 'tarjeta' }, el('span', { class: 'num', 'aria-hidden': 'true' }, i + 1), el('div', { class: 'cual' }, el('b', {}, x.n), el('span', { class: 'menor' }, mayus(fechasDe(v, x))),
      x.dias.map((d, j) => d.p.length > 0 && el('span', { class: 'menor' }, `${v.desde ? mayus(fechaCorta(fechaDia(v, x.desde + j))) : `Día ${x.desde + j + 1}`}: ${d.p.map((s) => s.n).join(', ')}`)))))),
    nota(v.guardado ? 'Ya está guardado en «Mis viajes». El que tenías sigue como estaba.' : `Tienes ${Plan.MAX_VIAJES} viajes y no caben más: este no está guardado. Borra alguno y vuelve a tocar el enlace.`), alIcono(v)];
}
// Safari y el icono del iPhone guardan cada uno lo suyo.
function alIcono(v) {
  return !instalada && ESIPHONE && el('div', { class: 'bloque' }, el('h3', {}, '¿Tienes Vigía en la pantalla de inicio?'), el('p', { class: 'menor' }, 'En el iPhone, los enlaces se abren en Safari, y lo que guardas aquí no pasa al icono. Copia el enlace, abre Vigía desde el icono y pégalo en «Mi viaje», «Mi ruta», los tres puntos, «Tengo un enlace».'),
      el('div', { class: 'par' }, boton('Copiar el enlace', () => copiar(enlaceDe(v, { fechas: true, planes: true }).url, () => { mensaje = 'Copiado. Ahora ábrelo desde el icono.'; cont.scrollTop = 0; pintar(); }), 'gordo claro')));
}
const tengoEnlace = () => { pega = true; abrirPanel('viajes'); $('enlace-viaje')?.focus(); };
function vistaRuta() {
  const v = Plan.viaje || viajeNuevo(), l = Plan.porPuntos(v), n = l.length;
  const anotado = (x) => { const c = x.dias.reduce((a, d) => a + d.p.length, 0); return c > 0 && el('span', { class: 'menor' }, c === 1 ? '1 sitio apuntado' : `${c} sitios apuntados`); };
  return [
    !n && vacio('Añade los sitios a los que vas y los uno con una línea en el mapa.', 'Añadir el primer punto', () => { mensaje = ''; abrirBusca('punto'); }, 'lugar'),
    n > 0 && el('div', { class: 'empieza' }, el('label', {}, el('span', {}, 'Empiezas'), el('input', { type: 'date', id: 'viaje-desde', value: v.desde, 'aria-label': 'Qué día empiezas el viaje', onchange: (e) => { guardarViaje({ ...Plan.viaje, desde: e.target.value }); pintar(); } })), el('p', {}, el('span', {}, 'Acabas'), el('b', {}, v.desde ? mayus(fechaCorta(fechaDia(v, Math.max(0, Plan.cuantos(v) - 1)), true)) : `Día ${Math.max(1, Plan.cuantos(v))}`))),
    n > 0 && el('ol', { class: 'ruta' }, l.map((x, i) => [
      el('li', { class: 'tarjeta' + (hacer.nuevo === i ? ' nuevo' : ''), 'data-tarjeta': i }, el('span', { class: 'num', 'aria-hidden': 'true' }, i + 1),
        el('button', { type: 'button', class: 'cual', onclick: () => abrirPunto(i) }, el('b', {}, x.n), el('span', { class: 'menor' }, mayus(fechasDe(v, x)).replace(/ · .*/, '')), anotado(x), !CIUDADES.includes(puebloEn(x) || x.n) && avisoLista(zonaEn(x.lat, x.lon))),
        pastilla(x, i),
        n > 1 && el('button', { type: 'button', class: 'mango', 'aria-label': `Mover ${x.n}`, onclick: () => abrirMas(x.n, opcionesPunto(i)), onkeydown: (e) => { const a = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!a) return; e.preventDefault(); const g = otroPuesto(i, a); if (g !== null) { soltarTarjeta(i, g); cont.querySelector(`[aria-label="Mover ${CSS.escape(x.n)}"]`)?.focus(); } } }, icono('mango')),
        filaDormir(x, i),
        conQuien(v, x, i) && hacer.abre === i && el('p', { class: 'menor junto' }, conQuien(v, x, i) + '.'),
        editaNombre(x, i), hacer.abre === i && estar(v, x, i)),
      i < n - 1 && entrePuntos(v, i),
    ])),
    hacer.antes && el('div', { class: 'par' }, boton('Dejarlo como estaba', () => { Plan.ponerViaje(hacer.antes); hacer.antes = null; hacer.abre = null; mensaje = ''; pintar(); verDia(); }, 'gordo claro', 'cambio')),
    n > 0 && el('div', { class: 'par' }, boton('Añadir otro punto', () => { mensaje = ''; abrirBusca('punto'); }, 'gordo', 'lugar')),
    n > 0 && nota(`Se guarda solo, en «Mis viajes». ${n > 1 ? 'Mantén pulsada una tarjeta y arrástrala para cambiarla de día. Tócala para apuntar qué ver.' : 'Toca la tarjeta para apuntar qué ver allí.'}`),
    n > 0 && llegado && alIcono(v),
  ];
}
// Los tres puntos de «Mi viaje».
function opcionesViaje() {
  const v = Plan.viaje || viajeNuevo(), l = v.puntos, n = l.length;
  return [
    n > 0 && { ic: 'compartir', t: 'Compartir', s: 'Con un enlace que lo abre en Vigía', f: () => abrirPanel('compartir') },
    { ic: 'viaje', t: 'Mis viajes', s: Plan.viajes.length ? `${Plan.viajes.length} guardado${Plan.viajes.length === 1 ? '' : 's'} en este móvil` : 'Aún no tienes ninguno', f: () => abrirPanel('viajes') },
    { ic: 'enviar', t: 'Tengo un enlace', s: 'De un viaje que te han pasado', f: tengoEnlace },
    n > 0 && { ic: 'cerrar', t: 'Borrar el viaje', f: borrarViaje },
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
  const cabeza = [el('div', { class: 'vuelta-ruta' }, pastilla(x, q)), editaNombre(x, q), h.abre === q && estar(v, x, q), filaDormir(x, q), conQuien(v, x, q) && nota(conQuien(v, x, q) + '.'),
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
      const llega = comoLlega(de, x, m), ido = Plan.esta('idos', x), n = z || x.lat !== undefined ? nivelLista(z, m) : 'yo';
      return el('li', {}, el('button', { type: 'button', class: ido ? 'ido' : '', onclick: () => abrirParadaViaje(j) }, el('span', { class: 'h' }, x.h), el('span', {}, el('b', {}, x.n), x.por && el('span', { class: 'menor' }, x.por),
        el('span', { class: 'menor' }, [ido && 'Ya has ido', llega && mayus(llega) + (desdeCasa ? ' de tu estancia' : ''), x.idea && 'Idea de Claude', x.lat === undefined && 'no sale en mi mapa'].filter(Boolean).join(' · ')),
        (z || x.lat !== undefined) && avisoLista(z, m)), n !== 'yo' && el('i', { n, 'aria-hidden': 'true' })));
    }), D.casa && el('li', { class: 'vuelta' }, el('div', {}, el('span', { class: 'h' }, icono('casa')), el('span', {}, el('b', {}, 'Vuelta a tu estancia'), el('span', { class: 'menor' }, `${vuelta ? mayus(vuelta) + '. ' : ''}Anochece a las ${horaEn(D.cae, D.k)}: después, mejor en taxi.`))))) : h.haciendo ? el('div', { class: 'huecos', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')) : el('p', { class: 'bloque' }, (x.noches && i === x.i0 + x.noches ? 'Es el día que te vas. ' : '') + 'Está vacío: si quieres, apunta qué vas a ver.'),
    !D.casa && d.p.length > 0 && nota(`Anochece a las ${horaEn(D.cae, D.k)}.`),
    el('div', { class: 'par' }, boton('Añadir un sitio', () => { h.anadir = i; h.vista = 'guardados'; cont.scrollTop = 0; pintar(); }, d.p.length ? 'gordo claro' : 'gordo', 'sitios')),
    !h.haciendo && d.p.length > 0 && el('details', { class: 'ideas' }, el('summary', {}, 'Pedir a Claude que lo cambie'), el('div', { class: 'pide' }, el('input', { class: 'caja-texto', id: 'viaje-cambio', type: 'text', maxLength: 90, autocomplete: 'off', enterKeyHint: 'send', placeholder: 'Más playa, menos museos…', 'aria-label': 'Qué cambio de este día', onkeydown: (e) => { if (e.key === 'Enter') cambiarDia(i); } }), boton('Cambiar', () => cambiarDia(i), 'gordo', 'chispa'))),
    h.antes && !h.haciendo && el('div', { class: 'par' }, boton('Dejarlo como estaba', () => { Plan.ponerViaje(h.antes); h.antes = null; pintar(); verDia(); }, 'gordo claro', 'cambio')),
    !h.haciendo && vacios > 0 && el('details', { class: 'ideas', open: !!h.ideas, ontoggle: (e) => { h.ideas = e.target.open; } }, el('summary', {}, 'Que Claude me proponga planes'),
      el('h3', {}, 'Qué te gusta'), elige('Qué te gusta', GUSTOS, (k) => v.gustos.includes(k), (k) => Plan.ponerViaje({ ...v, gustos: v.gustos.includes(k) ? v.gustos.filter((y) => y !== k) : [...v.gustos, k] })),
      el('h3', {}, 'Ritmo'), elige('Ritmo', RITMOS, (k) => v.ritmo === k, (k) => Plan.ponerViaje({ ...v, ritmo: k })),
      el('div', { class: 'par' }, boton(vacios === 1 ? 'Llenar el día vacío' : `Llenar ${vacios} días vacíos`, () => { if (v.desde) return generar(); mensaje = 'Antes pon qué día empiezas, en «Mi ruta»: así sabe la época y el día de la semana.'; cont.scrollTop = 0; pintar(); }, 'gordo', 'chispa')),
      nota('A Claude (por Netlify y Anthropic) le llegan el pueblo o la ciudad, cuántos días, en qué día de la semana caen, la época, tus gustos y una lista de sitios públicos de por allí. Ni las fechas, ni direcciones, ni dónde duermes, ni lo que has guardado.')),
    d.p.some((y) => !y.mio) && nota('Los horarios y los precios no los sé: míralo antes de ir. Las ideas de Claude son de memoria y puede equivocarse o proponerte algo que ya cerró.'),
  ];
}
// ---------- mis viajes: todos, guardados solos en este móvil ----------
const nombreViaje = (v) => { const l = v.puntos.map((x) => x.n); return l.length < 3 ? l.join(' y ') : `${l[0]}, ${l[1]} y ${l.length - 2} más`; };
// Pasar a otro viaje. El que estaba a la vista ya está en la lista.
function cambiarDeViaje(f) {
  f(); panel = 'hacer'; padres.set('hacer', 'miviaje'); hacer.vista = 'viaje'; hacer.abre = null; hacer.punto = null; hacer.dia = 0; hacer.antes = null; hacer.tramos = new Set(); cont.scrollTop = 0; pintar(); if (Plan.viaje?.puntos.length) verDia();
}
function vistaMisViajes() {
  const v = Plan.viaje || viajeNuevo(), l = Plan.viajes, empezar = () => cambiarDeViaje(() => { Plan.ponerViaje(viajeNuevo()); mensaje = ''; });
  return [cabecera('viaje', 'Mis viajes', 'Se guardan solos, en este móvil'),
    pega && el('div', { class: 'bloque' }, el('h3', {}, 'Pega el enlace'), el('div', { class: 'par', style: 'margin-top:6px' }, el('input', { class: 'caja-texto', id: 'enlace-viaje', type: 'text', autocomplete: 'off', placeholder: 'Pega aquí el mensaje o el enlace', 'aria-label': 'Enlace del viaje' }), boton('Ver el viaje', () => recibirViaje($('enlace-viaje').value), 'gordo', 'ok'))),
    l.length ? el('ul', { class: 'mis-viajes' }, l.map((x) => { const este = x.id === v.id; return el('li', {}, el('button', { type: 'button', class: 'cual', onclick: () => cambiarDeViaje(() => { Plan.abrirViaje(x.id); mensaje = ''; }) }, el('b', {}, nombreViaje(x)), el('span', { class: 'menor' }, [este && 'El que ves', `${x.puntos.length === 1 ? '1 punto' : x.puntos.length + ' puntos'} · ${conDias(Plan.cuantos(x))}`, x.desde && `desde el ${fechaCorta(x.desde, true)}`].filter(Boolean).join(' · '))),
      el('button', { type: 'button', class: 'papelera', 'aria-label': `Borrar ${nombreViaje(x)}${hacer.borro === x.id ? ', confirmar' : ''}`, onclick: () => { if (hacer.borro !== x.id) hacer.borro = x.id; else { Plan.quitarViaje(x.id); hacer.borro = null; } pintar(); } }, hacer.borro === x.id ? '¿Borrar?' : icono('cerrar'))); })) : !pega && vacio('Aún no tienes ningún viaje guardado.', 'Empezar un viaje', empezar, 'viaje'),
    Plan.lleno ? nota(`Caben ${Plan.MAX_VIAJES} viajes. Para empezar otro, borra antes alguno.`) : l.length > 0 && el('div', { class: 'par' }, boton('Empezar otro viaje', empezar, 'gordo claro', 'viaje'))];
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
  const { urbana, transbordos } = TIERRAS[k], en = (x) => zonaEn(x.lat, x.lon)?.properties.region === urbana, urbano = !!urbana && en(a) && en(b), hoy = (transbordos ? Viajes : Transporte).ahora(), min = f === hoy.fecha ? Math.max(600, hoy.min) : 600, sale = `Saliendo a las ${Transporte.hora(min)}`;
  const de = [a.lat, a.lon], hasta = [b.lat, b.lon];
  if (transbordos) {
    await Viajes.cargar();
    const o = Viajes.buscar({ de, a: hasta, fecha: f, min, castigo: castigo(aEsaHora(instante(f, Transporte.hora(min), k), ...de)) })[0];
    return o ? { t: aojo(o.dura), d: `${o.tramos.map((t) => `${TIPO_VIAJE[t.linea.tipo]} ${t.linea.n}`).join(' y ')}, a las ${Transporte.hora(o.tramos[0].sale)}. Cuenta lo que andas.` } : { t: '', d: `No encuentro bus ni tren. ${sale}.` };
  }
  if (urbano) {
    await Transporte.cargar(urbana);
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
  if (TIERRAS[k].conCambio) pedirCambio();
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
      ...enOrden({ coche: fila('coche', 'Coche', !co ? espera() : co.fallo ? falla : co.nada ? 'sin datos' : `unos ${aojo(co.min)}`, co?.metros && `${enKm(co.metros)}, sin contar atascos. ${corta}`),
      bus: fila('bus', v && TIERRAS[tierraViaje(v)].transbordos ? 'Bus o tren' : 'Bus', !r.bus ? espera() : r.bus.fallo ? falla : r.bus.t || 'sin datos', r.bus?.d, r.bus && boton('Ver horarios', () => irDePunto(v, i), 'enlace')),
      taxi: fila('coche', 'Taxi', !co ? espera() : co.fallo ? falla : t ? `unos ${dinero(taxiCaro(v.desde && diaDelTramo(v, b), t) ? t.cara : t.dia, t.moneda)}` : 'sin datos', ...(t ? notasTaxi(t, co.metros, v.desde && diaDelTramo(v, b)) : [])) }, c),
      (co?.fallo || r.bus?.fallo) && el('li', {}, icono('cambio'), el('div', {}, boton('Reintentar', () => { pedirOtraVez('tramo ' + c); pintar(); }, 'enlace')))));
}
// Primero lo que la persona usa; lo demás, en «Ver más». El taxi va siempre detrás.
const tramosEnteros = new Set();
function enOrden(f, c) {
  const suyo = ['bus', 'coche'].filter((k) => mueves.includes(k)), otros = Object.keys(f).filter((k) => !suyo.includes(k));
  if (!suyo.length || tramosEnteros.has(c)) return [...suyo, ...otros].map((k) => f[k]);
  return [...suyo.map((k) => f[k]), el('li', {}, icono('mas'), el('div', {}, boton(`Ver más: ${lista(otros)}`, () => { tramosEnteros.add(c); pintar(); }, 'enlace')))];
}
// La tarifa cara: domingos y feriados todo el día (en Mallorca también los sábados), y siempre de noche.
const taxiCaro = (f, t) => { if (!f) return false; const d = new Date(f + 'T12:00:00Z').getUTCDay(), T = TIERRAS[t.k]; return !d || (T.finDeSemana && d === 6) || T.festivos(f); };
function notasTaxi(t, m, f, noche) {
  const ma = TIERRAS[t.k].finDeSemana, cual = ma ? 'de noche, en fin de semana o festivo' : 'de noche, domingo o feriado', horas = `(de ${t.noche[0]} a ${t.noche[1]} h)`;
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
  if (TIERRAS[k].conCambio) pedirCambio();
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
const enClaude = (x) => TIERRAS[tierraDe(x.lat, x.lon) || tierra].paraClaude(x);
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
  const cuerpo = { semana: Array.from({ length: n }, (_, i) => SEMANA[new Date(fechaDia(v, cal + i) + 'T12:00:00Z').getUTCDay()]), donde: [enClaude(punto)], gustos: v.gustos, ritmo: v.ritmo, epoca: epoca(fechaDia(v, cal), TIERRAS[k].sur), primero: desde - punto.i0 + 1, total: punto.d,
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
