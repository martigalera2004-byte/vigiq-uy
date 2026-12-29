// Qué hacer cerca y sitios guardados.
'use strict';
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

function abrirHacer(vista, desdeRaiz = true) {
  const v = Plan.viaje;
  hacer = { ...hacer, vista: vista || (v?.puntos.length ? 'viaje' : 'cerca'), punto: null, anadir: null, par: null, cuantos: 4 };
  // Durante el viaje se abre por el día de hoy.
  if (hacer.vista === 'viaje' && v?.desde && !vista) { const i = Math.round((Date.parse(hoyEn(tierraViaje(v))) - Date.parse(v.desde)) / 864e5); const l = Plan.porPuntos(v), q = l.findLastIndex((x) => i >= x.desde && i < x.desde + x.d); if (q >= 0) { hacer.dia = l[q].i0 + i - l[q].desde; hacer.punto = q; } }
  if (hacer.vista === 'cerca') vigilar();
  if (destino) quitarDestino();
  abrirPanel('hacer', desdeRaiz ? (hacer.vista === 'viaje' ? 'miviaje' : 'explorar') : padres.get('hacer')); padres.set('hacer', hacer.vista === 'viaje' ? 'miviaje' : 'explorar');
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
  if (ruta.length > 1) for (const [clase, weight] of [['via-orilla', 9], ['via', 5]]) L.polyline(ruta.map((x) => [x.lat, x.lon]), { weight, interactive: false, className: 'linea-viaje ' + clase }).addTo(capaPlan);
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
  const cerrar = () => { apunte = null; cerrarPanel(); };
  return [cabecera('sitios', 'Guardar este sitio', nombreDeZona(apunte.lat, apunte.lon), cerrar),
    el('div', { class: 'bloque' }, el('h3', {}, 'Cómo lo llamas'), el('input', { class: 'caja-texto', id: 'nombre-apunte', type: 'text', maxLength: 60, autocomplete: 'off', value: apunte.n, placeholder: 'Por ejemplo: heladería rica', 'aria-label': 'Nombre del sitio', oninput: (e) => { apunte.n = e.target.value; } })),
    candado(),
    el('div', { class: 'par' }, boton('Guardar', () => {
      const x = { n: apunte.n.trim(), lat: apunte.lat, lon: apunte.lon };
      if (!x.n) { mensaje = 'Falta el nombre.'; return pintar(); }
      if (!Plan.esta('guardados', x)) Plan.alternar('guardados', x);
      apunte = null; hacer.anadir = null; abrirHacer('guardados'); mensaje = `Guardado: ${x.n}.`; pintar();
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
function proximos(desde, hasta) { return pais().eventos || panel !== 'hacer' ? eventos.filter((e) => e.hasta >= desde && e.desde <= hasta) : []; }
const cuandoEs = (e) => (e.desde === e.hasta ? diaCorto(e.desde) : `${diaCorto(e.desde)} y ${diaCorto(e.hasta)}`);
const filaEvento = (e) => el('div', { class: 'fila suelta' }, el('span', { class: 'ficho', n: 'yo' }, icono('hora')), el('span', {}, el('b', {}, e.n), el('span', { class: 'menor' }, `${mayus(cuandoEs(e))}. ${e.lugar}.`), el('span', { class: 'menor' }, 'Horas y cortes: ', enlace(e.url, 'web de la Intendencia'), '.')));
function vistaCerca() {
  const h = hacer, hoy = hoyEn(tierra), noche = momento === 'noche', deHoy = eventos.filter((e) => pais().eventos && e.desde <= hoy && e.hasta >= hoy), ev = proximos(hoy, sumaDias(hoy, 14)).filter((e) => !noche || h.tipo || !deHoy.includes(e));
  proponer();
  const l = h.l, salir = noche && !h.tipo && h.sale;
  const pregunta = `Dime planes guays para ${{ hora: 'una hora', tarde: 'dos o tres horas', dia: 'todo el día' }[h.rato]}${h.tipo ? `, de ${TIPOS[h.tipo].toLowerCase()}` : ''}, cerca de donde estoy. También ideas tuyas.`;
  return [
    elige('Cuánto tiempo', Object.fromEntries(Object.entries(RATOS).map(([k, x]) => [k, x[0]])), (k) => h.rato === k, (k) => { h.rato = k; }),
    l && salir && [bloqueNoche(0, 'Cenar'), bloqueNoche(2, 'Tomar algo'), el('div', { class: 'bloque' }, el('h3', {}, 'Eventos de hoy'), deHoy.length ? deHoy.map(filaEvento) : el('p', {}, pais().eventos ? 'Hoy no tengo ninguno apuntado.' : `Sin datos de eventos en ${pais().nombre}.`))],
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
    candado(), nota('Para llevarlo a otro móvil: «Mi viaje», «Mi estancia», los tres puntos.'),
  ];
}
