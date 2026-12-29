// Destino y camino a pie que evita zonas.
'use strict';
// ---------- destino y camino ----------
const nivelDe = (red) => { const m = new Map(zonas.map((z) => [z.properties.nombre, z])); return red.zonas.map((n) => m.get(n)); };
function calcular() {
  aplicarHora(true);
  calcularCamino();
  if (porLargo || porNoche) { modo = 'pie'; porLargo = false; porNoche = null; }
  // Una caminata de más de 40 minutos se abre en el bus, salvo que se haya elegido otra cosa.
  if (viaje?.fallo === 'lejos' && modo === 'pie') modo = 'bus';
  else if (viaje && !viaje.fallo && modo === 'pie' && !elegidoModo && !guia && (minutos(actual().metros) > ANDAR_MAX || (destino.casa && momento === 'noche'))) { modo = 'bus'; porLargo = true; }
  calcularBuses();
}
function calcularCamino() {
  const de = origen || (posicion && { nombre: 'Mi ubicación', lat: posicion.lat, lon: posicion.lon });
  viaje = destino && de ? trazar(de, destino) : null;
}
// El camino entre dos puntos, sin tocar la pantalla. Lo usan el destino y las propuestas de «Qué hacer».
function trazar(de, destino) {
  if (isla(de) || isla(destino)) { return { de, fallo: 'isla' }; }
  const ta = tierraDe(de.lat, de.lon), tb = tierraDe(destino.lat, destino.lon);
  if (tb && ta !== tb) { return { de, fallo: 'fuera' }; }
  const red = Rutas.redDe(de.lat, de.lon), otra = Rutas.redDe(destino.lat, destino.lon);
  if (!red) { return { de, fallo: pais().redes.some((r) => !Rutas.redes[r]) ? 'cargando' : 'fuera' }; }
  if (red !== otra) { return { de, fallo: 'lejos' }; }
  if (Rutas.metrosEntre([de.lat, de.lon], [destino.lat, destino.lon]) > 15000) { return { de, fallo: 'lejos' }; }
  const zs = nivelDe(red), puntosAviso = vigentes().filter((a) => a.tipo === 'queja');
  const porAviso = new Map(); // tramos junto a una calle con quejas
  for (const a of puntosAviso) for (let i = 0; i < red.off.length; i++) {
    const o = red.off[i], n = red.t[o], m = red.t[o + 1];
    if (Math.min(Rutas.metrosEntre([red.lat[n], red.lon[n]], [a.lat, a.lon]), Rutas.metrosEntre([red.lat[m], red.lon[m]], [a.lat, a.lon])) < 100) porAviso.set(i, a);
  }
  const via = [1, 1.3, 1.5];
  const base = (i) => via[red.t[red.off[i] + 4] & 3];
  // f baja la exigencia: por el borde de una zona cuenta la cuarta parte.
  const evita = (f) => (i) => { const o = red.off[i], z = red.t[o + 3], g = red.t[o + 4] & 4 ? f / 4 : f; return base(i) * (z < 0 ? 1 : 1 + (PESO[nivel(zs[z])] - 1) * g) * (porAviso.has(i) ? 1 + 3 * f : 1); };
  const resumir = (c) => {
    if (!c || c.saltoInicio > 800 || c.saltoFin > 800) return null;
    const malas = (m, de = c.zonas) => [...de].map(([n, d]) => ({ z: zonas.find((x) => x.properties.nombre === n), d })).filter((x) => nivel(x.z, m) >= 2 && x.d > 40).sort((a, b) => nivel(b.z, m) - nivel(a.z, m) || b.d - a.d);
    c.metros += c.saltoInicio + c.saltoFin;
    return { ...c, malas: malas(momento), malasNoche: malas('noche'), bordea: malas(momento, c.bordes), avisos: [...new Set(c.tramos.filter((i) => porAviso.has(i)).map((i) => porAviso.get(i)))] };
  };
  const A = [de.lat, de.lon], B = [destino.lat, destino.lon];
  const corto = resumir(Rutas.camino(red, A, B, base)), rodeos = [1, 0.4, 0.15].map((f) => resumir(Rutas.camino(red, A, B, evita(f))));
  // El que más evita, salvo que obligue a una vuelta enorme y haya otro razonable.
  const libre = corto && (rodeos.find((c) => c && c.metros <= corto.metros * 1.5 + 300) || rodeos[0]);
  if (!corto || !libre) { return { de, fallo: 'sin' }; }
  const riesgo = (c) => c.malas.reduce((s, x) => s + x.d * (nivel(x.z) === 3 ? 3 : 1), 0) + c.bordea.reduce((s, x) => s + x.d * (nivel(x.z) === 3 ? 0.7 : 0.2), 0) + c.avisos.length * 150;
  const distintos = riesgo(corto) - riesgo(libre) > 60;
  return { de, red, pesoEvita: evita(1), corto, libre: distintos ? libre : corto, distintos, cual: 'libre' };
}
const actual = () => viaje[viaje.cual];

function dibujar() {
  dibujo.clearLayers();
  if (elegido?.parada && enParada?.p === elegido.parada) for (const x of salidasDe(enParada.p, enParada.l).slice(0, 12)) if (x.vivo?.gps) marcaVehiculo(x.vivo.gps, x.linea).addTo(dibujo);
  if (elegido && (guia || !(elegido.aviso || elegido.sitio || elegido.puesto || elegido.parada || elegido.local))) pin(elegido.lat, elegido.lon, 'meta').addTo(dibujo);
  if (!destino || panel) return;
  pin(destino.lat, destino.lon, 'meta').addTo(dibujo);
  if (viaje && origen) pin(origen.lat, origen.lon, 'meta salida').addTo(dibujo);
  if (modo === 'bus' && !guia) return dibujarBus();
  if (!viaje || viaje.fallo) return;
  const noche = tema === 'noche', c = actual();
  if (viaje.distintos && !guia) {
    const otro = viaje.cual === 'libre' ? 'corto' : 'libre';
    L.polyline(viaje[otro].linea, { color: noche ? '#fff' : '#201a3a', weight: 4, opacity: 0.55, dashArray: '2 9', interactive: false }).addTo(dibujo);
  }
  L.polyline(c.linea, { color: '#fff', weight: 11, interactive: false }).addTo(dibujo);
  L.polyline(c.linea, { color: '#1f6fd6', weight: 6.5, interactive: false }).addTo(dibujo);
}

const cruza = (c) => {
  const t = c.malas.map((x) => `${x.z.properties.nombre} (${metros(x.d)})`);
  const b = c.bordea.filter((x) => x.d > 100 && !c.malas.some((y) => y.z === x.z)).map((x) => x.z.properties.nombre);
  const a = c.avisos.map((x) => `pasa junto a ${x.lugar}`);
  const frases = [t.length ? 'cruza ' + lista(t) : '', b.length ? 'bordea ' + lista(b) : '', ...a].filter(Boolean).join('; ');
  return frases ? frases[0].toUpperCase() + frases.slice(1) : 'No cruza zonas naranjas ni rojas';
};
const sinDatos = (c) => 1 - zonas.reduce((s, z) => s + (clase(z) === 'sd' ? 0 : (c.zonas.get(z.properties.nombre) || 0) + (c.bordes.get(z.properties.nombre) || 0)), 0) / Math.max(1, c.metros);
function vistaCamino() {
  if (!viaje) return [el('div', { class: 'bloque' }, el('h3', {}, '¿Desde dónde sales?'), el('div', { class: 'par' },
    boton('Desde donde estoy', ubicar, 'gordo', 'aqui'), boton('Elegir otro punto', () => abrirBusca('origen'), 'gordo claro', 'lupa')))];
  if (viaje.fallo) {
    if (viaje.fallo === 'cargando' && caidos.has('callejero')) return [reintento('callejero')];
    const t = { cargando: 'Preparando el callejero…', fuera: `La salida está fuera de lo que cubre la app en ${pais().nombre}. Elige desde dónde saldrías.`, lejos: 'Está demasiado lejos para ir andando. Mira el bus o el taxi.', sin: 'No encuentro un camino a pie hasta ahí.' }[viaje.fallo];
    return [el('p', { class: 'cerca bloque' }, el('i'), el('span', {}, t)), viaje.fallo === 'fuera' && boton('Elegir salida', () => abrirBusca('origen'), 'gordo', 'lupa')];
  }
  const { corto, libre, distintos } = viaje, c = actual(), extra = libre.metros - corto.metros;
  const todas = (r) => [...r.malas, ...r.bordea];
  const evitadas = [...new Set(todas(corto).filter((x) => !todas(libre).some((y) => y.z === x.z && y.d > x.d * 0.6)).map((x) => x.z))];
  const nombres = [...evitadas.map((z) => z.properties.nombre), ...corto.avisos.filter((a) => !libre.avisos.includes(a)).map((a) => a.lugar)];
  const enRojo = [viaje.de, destino].some((p) => nivel(zonaEn(p.lat, p.lon)) === 3);
  let titulo, texto = '';
  if (distintos) {
    titulo = nombres.length ? `Rodea ${lista(nombres.slice(0, 2))}` : 'Mejor da un rodeo';
    texto = minutos(extra) < 2 ? 'Tardas casi lo mismo.' : `Son ${minutos(extra)} minutos más.`;
    if (extra > 1200 || extra > corto.metros * 0.6) texto += ' Es un rodeo largo: mejor bus o taxi.';
    else if (libre.malas.length) texto += ` Aun así pasas ${lista(libre.malas.slice(0, 3).map((x) => `${metros(x.d)} por ${x.z.properties.nombre}`))}.`;
  } else if (corto.malas.length || corto.avisos.length) {
    titulo = 'No hay un rodeo que ayude';
    texto = `${cruza(corto)}. ` + (enRojo || corto.malas.some((x) => nivel(x.z) === 3) || momento === 'noche' ? 'Mejor bus o taxi.' : 'Ve atento en ese tramo.');
  } else titulo = 'No hace falta rodear nada';
  if (enRojo && distintos) texto += ' La salida o la llegada están en zona a evitar: mejor bus o taxi.';
  const op = (k, nombre) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(viaje.cual === k), onclick: () => { viaje.cual = k; pintar(); } },
    el('b', {}, nombre), el('strong', {}, tiempo(viaje[k].metros)), el('span', { class: 'menor' }, cruza(viaje[k])), el('span', { class: 'menor' }, metros(viaje[k].metros)));
  const peorNoche = momento === 'dia' && c.malasNoche.filter((x) => nivel(x.z, 'noche') > nivel(x.z, 'dia')).map((x) => x.z.properties.nombre);
  return [
    el('div', { class: 'bloque' }, el('h3', {}, titulo), texto && el('p', { style: 'margin:-4px 0 10px' }, texto),
      el('div', { class: 'caminos', role: 'radiogroup', 'aria-label': 'Caminos' }, distintos ? [op('libre', 'Evita zonas'), op('corto', 'Más corto')] : op('corto', 'Camino más corto'))),
    sinDatos(c) > 0.5 && el('p', { class: 'menor bloque' }, 'Más de la mitad del camino pasa por zonas de las que no tengo datos.'),
    c.metros > 5000 && el('p', { class: 'menor bloque' }, 'Es una caminata larga. Mira también el bus.'),
    momento === 'dia' && el('p', { class: 'bloque solo-abierta' }, el('b', {}, 'Si vuelves de noche: '), peorNoche.length ? `${lista(peorNoche)} ${peorNoche.length > 1 ? 'suben' : 'sube'} de nivel. Mejor taxi.` : c.malas.length ? 'por este camino, mejor taxi.' : 'hay menos gente. Mejor taxi.'),
  ];
}
function pasos() {
  if (!viaje || viaje.fallo) return null;
  return el('details', { class: 'solo-abierta' }, el('summary', {}, 'Calles del camino'), el('ol', { class: 'pasos' }, actual().calles.map((s) => el('li', {}, el('span', {}, s.nombre || 'Calle sin nombre'), el('span', { class: 'menor' }, metros(s.metros))))));
}
function vistaDestino() {
  const z = zonaEn(destino.lat, destino.lon), c = clase(z);
  const nombreZona = z ? z.properties.nombre : '', esZona = nombreZona === destino.nombre;
  const peor = viaje && !viaje.fallo ? Math.max(nivel(z), ...actual().malas.map((x) => nivel(x.z))) : nivel(z);
  const sitio = sitioDe(destino);
  return [
    el('div', { class: 'cartel', n: c },
      destino.casa && el('p', { class: 'donde' }, momento === 'noche' ? 'Volver a tu estancia, de noche' : 'Volver a tu estancia'),
      el('p', { class: 'donde' }, esZona || !z ? NOMBRE[c] : `${mayus(nombreEn(z, destino.lat, destino.lon))}: ${NOMBRE[c].toLowerCase()}`),
      el('h2', {}, destino.nombre), conHora() && el('p', { class: 'donde', id: 'para-hora' }, `Avisos de ${momento === 'noche' ? 'noche' : 'día'}, saliendo ${textoSalida()}`), el('p', { class: 'que' }, recomienda(z)),
      el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar destino', onclick: () => { const v = destino.deViaje; quitarDestino(); if (v) abrirHacer('viaje'); else irAPestana('mapa'); } }, icono('cerrar'))),
    graves(z),
    isla(destino) && vistaModos(),
    sitio && tiraFotos(sitio, true),
    destino.casa && momento === 'noche' && modo !== 'coche' && !isla(destino) && volverEnCoche(),
    ...(isla(destino) ? [] : vistaModos()),
    destino.casa && nota('Si tocas Uber o Google Maps, reciben la dirección de tu estancia.'),
    sitio && entradas(sitio),
    bloque('Precauciones', precauciones(z, peor)),
    sitio?.d && bloque('Qué es', [el('p', {}, sitio.d + ' ', enlace(sitio.u, sitio.f))]),
    pasos(), z && noticiasDe(z), z && porque(z),
    modo === 'pie' && viaje && !viaje.fallo && (destino.casa && momento === 'noche' ? el('div', { class: 'par' }, boton('Empezar a caminar', empezar, 'gordo claro', 'aqui')) : el('div', { class: 'par fija' }, boton('Empezar a caminar', empezar, 'gordo', 'aqui'))),
  ];
}
function irA(l) {
  modo = quiere || (mueves.includes('pie') ? 'pie' : mueves[0]); elegidoModo = !!quiere; porLargo = false; porNoche = null; quiere = null; panel = null; cual = 0; verTodos = false;
  destino = { nombre: l.nombre, lat: l.lat, lon: l.lon, casa: !!l.casa };
  ponerTierra(tierraDe(l.lat, l.lon));
  elegido = null; mensaje = ''; guia = null; siguiendo = false;
  if (!l.parada) recordar(l);
  abrirHoja();
  calcular(); pintar(); verCamino();
}
function salirDe(l) {
  origen = l && { nombre: l.nombre, lat: l.lat, lon: l.lon };
  if (l) recordar(l);
  calcular(); pintar(); verCamino();
}
const verCamino = () => modo === 'bus' && buses?.tipo === 'viajes' && buses.lista.length ? encuadrar([[viaje.de.lat, viaje.de.lon], [destino.lat, destino.lon], ...buses.lista[cual].tramos.flatMap((t) => t.paradas.map((p) => [p.lat, p.lon]))]) : modo === 'bus' && buses?.tipo === 'urbano' && buses.lista.length ? encuadrar([[viaje.de.lat, viaje.de.lon], [destino.lat, destino.lon], ...buses.lista[cual].paradas.map((p) => [p.lat, p.lon])]) : encuadrar(viaje && !viaje.fallo ? [...actual().linea, ...(viaje.distintos ? viaje.corto.linea : [])] : [[destino.lat, destino.lon]], viaje && !viaje.fallo ? 17 : 15);
function quitarDestino() { destino = origen = viaje = guia = buses = cuando = null; modo = 'pie'; soltarPantalla(); pintar(); }
const recordar = (l) => { if (l.nombre !== 'Punto en el mapa') guardado.poner([{ tipo: l.tipo || 'lugar', nombre: l.nombre, lat: l.lat, lon: l.lon }, ...guardado.leer().filter((x) => x.nombre !== l.nombre)].slice(0, 6)); };
