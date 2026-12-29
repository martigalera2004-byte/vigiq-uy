// El buscador y lo que no ha cargado.
'use strict';
// ---------- buscador ----------
const q = $('q'), sugeridos = { includes: (n) => pais().sugeridos.includes(n) };
let espera, resultados = [];
const CIUDADES = ['Montevideo', 'Palma']; // el nivel de su barrio del centro no vale para la ciudad entera
function fila(r, accion) {
  const ciudad = eligiendo === 'punto' && CIUDADES.includes(r.nombre) && r.tipo === 'lugar', z = r.yo || ciudad ? null : zonaEn(r.lat, r.lon), n = r.yo || ciudad ? 'yo' : nivelLista(z);
  // El aviso sale ya en la lista, antes de elegir.
  const corto = { 3: 'Evitar a pie', 2: 'Mucha precaución', 1: 'Atención, puedes ir' };
  const donde = r.yo ? '' : [...new Set([z && z.properties.nombre !== r.nombre && z.properties.nombre, r.detalle])].filter(Boolean).join(', ') + (n !== 'sd' ? '' : ' · sin datos');
  return el('button', { type: 'button', class: 'fila', onclick: accion || (() => elegir(r)) },
    el('span', { class: 'ficho', n }, icono(r.yo ? 'aqui' : { zona: 'zona', lugar: 'lugar', reciente: 'hora' }[r.icono || r.tipo] || 'calle')),
    el('span', {}, el('b', {}, r.nombre), donde && el('span', { class: 'menor' }, mayus(donde.replace(/^ · /, ''))), r.yo ? el('span', { class: 'menor' }, 'Usa la ubicación del móvil') : ciudad ? el('span', { class: 'menor' }, 'Cada barrio tiene su aviso') : corto[n] && el('span', { class: 'aviso-corto' }, corto[n])));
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
  l.replaceChildren(...(resultados.length ? resultados.map(filaParada) : [vacio('No encuentro nada parecido.', 'Ver todas las paradas', vaciarBusca, 'bus')]));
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
    return l.replaceChildren(...ks.flatMap((k) => { const todos = sitiosDeViaje(k); return [el('h3', {}, TIERRAS[k].nombre), ...PUNTOS[k].map((n) => todos.filter((x) => x.nombre === n).sort((a, b) => a.lat - b.lat)[0]).filter(Boolean).map((r) => fila(r))]; }),
      el('p', { class: 'menor', style: 'margin:18px 6px' }, 'O escribe cualquier pueblo, playa, calle o sitio.'), conDedo);
  }
  const claves = Rutas.claves(t), puntos = (n) => { const p = Rutas.puntua(claves, Rutas.claves(n)); return p !== null ? p : (Rutas.parecido(t, n) ?? NaN) + 5; };
  const l1 = ks.flatMap((k, j) => sitiosDeViaje(k).map((x) => ({ ...x, p: puntos(x.nombre) + x.p + j }))).filter((x) => x.p >= -9).sort((a, b) => a.p - b.p).slice(0, 7);
  const otros = ks.includes(tierra) ? buscarSitios(t).filter((r) => !l1.some((x) => Rutas.normal(x.nombre) === Rutas.normal(r.nombre) && Rutas.metrosEntre([x.lat, x.lon], [r.lat, r.lon]) < 12000)).slice(0, 6) : [];
  const limpio = (x) => Rutas.normal(x).replace(/^(la|el|las|los) /, ''), justo = otros.filter((r) => limpio(r.nombre) === limpio(t));
  resultados = [...(l1[0]?.p < 2 ? [...l1, ...otros] : [...justo, ...l1, ...otros.filter((r) => !justo.includes(r))])];
  resultados.length ? l.replaceChildren(...resultados.map((r) => fila(r)), conDedo) : l.replaceChildren(vacio('No encuentro nada con ese nombre.', 'Elegirlo en el mapa', conDedo.onclick, 'aqui'));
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
  const l = buscarTal(pais().alias?.[Rutas.normal(t)] || t);
  if (l.length) return l;
  const sin = Rutas.normal(t.split(',')[0]).replace(/ (de |en )?(palma( de mallorca)?|mallorca|montevideo|uruguay)$/, '');
  return sin.length > 2 && sin !== Rutas.normal(t) ? buscarTal(sin) : l;
}
function buscarTal(t) {
  const c = mapa.getCenter(), ref = posicion && Rutas.redDe(posicion.lat, posicion.lon) ? [posicion.lat, posicion.lon] : [c.lat, c.lng];
  const suyos = lugares.filter((x) => tierraDe(x[1], x[2]) === tierra);
  if (pais().transbordos && Viajes.datos) suyos.push(...nombresParadas());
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
const vaciarBusca = () => { q.value = ''; listar(); q.focus(); };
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
  l.replaceChildren(...(atajo ? [atajo] : []), ...resultados.map((r) => fila(r)), ...(tal ? [tal] : []), ...((resultados.length || atajo || tal) && !faltan ? [] : [faltan ? el('p', { class: 'menor', style: 'margin:18px 6px' }, 'Cargando el callejero…') : vacio('No encuentro nada con ese nombre.', ...(['destino', 'estancia'].includes(eligiendo) ? ['Tocarlo en el mapa', () => { cerrarBusca(); mensaje = 'Toca el sitio en el mapa.'; abrirHoja(); pintar(); }, 'aqui'] : ['Escribir otra cosa', vaciarBusca, 'lupa']))]));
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
