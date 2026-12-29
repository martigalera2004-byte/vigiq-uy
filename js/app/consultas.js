// Lo que Claude puede consultar en el chat.
'use strict';
// ---------- chat: lo que Claude puede consultar ----------
// Cada consulta devuelve datos de la app, sin coordenadas y con lo que se mide desde la persona redondeado a 500 m: el punto exacto no sale del móvil.
const hasta = (listo, ms) => new Promise((ok) => { const fin = Date.now() + ms, mira = () => (listo() || Date.now() > fin ? ok(!!listo()) : setTimeout(mira, 120)); mira(); });
const nombreNivel = (z, m) => (z ? NOMBRE[clase(z, m)] : 'Sin datos');
const corta = (t, n) => (t && t.length > n ? t.slice(0, t.lastIndexOf(' ', n)) + '…' : t || undefined);
const zonaCorta = (la, lo) => { const z = zonaEn(la, lo); return z ? `${nombreEn(z, la, lo)}: ${nombreNivel(z)}` : 'Sin datos'; };
const noticiaCorta = (n) => ({ titular: n.titular, que: n.que, fecha: n.fecha, medio: n.medio, enlace: n.url, zonas: n.zonas });
async function dondeEsta() {
  if (!posicion) { ubicar(); siguiendo = false; await hasta(() => posicion, 9000); }
  return posicion && { nombre: 'donde está la persona', lat: posicion.lat, lon: posicion.lon, yo: true };
}
const NO_SE = { error: 'La app no sabe dónde está la persona. Pídele un barrio o una calle, o que active la ubicación.' };
async function preparar(k) {
  if (k && k !== tierra) { viajarA(k); }
  await Promise.allSettled([...pais().redes.map((r) => Rutas.cargar(r)), cargarLocales(), ...(pais().transbordos ? [Viajes.cargar()] : [])]);
}
// De un nombre a un punto. Primero las zonas de las dos tierras, que es por lo que más se pregunta.
async function resolver(t, k) {
  if (!t?.trim()) return dondeEsta();
  const n = Rutas.normal(t), suya = zonas.filter((z) => (!k || z.tierra === k) && Rutas.normal(z.properties.nombre) === n).sort((a, b) => (b.tierra === tierra) - (a.tierra === tierra))[0];
  if (suya) return { nombre: suya.properties.nombre, lat: suya.centro[0], lon: suya.centro[1], zona: suya };
  await preparar(k);
  const l = buscarSitios(t), r = l[0];
  return r && { nombre: [r.nombre, r.detalle].filter(Boolean).join(', '), corto: r.nombre, lat: r.lat, lon: r.lon, zona: r.tipo === 'zona' ? zonas.find((z) => z.tierra === tierra && z.properties.nombre === r.nombre) : null, otros: [...new Set(l.slice(1, 5).map((x) => [x.nombre, x.detalle].filter(Boolean).join(', ')))] };
}
// La estancia no se cuenta al chat: se queda en el móvil.
const noEsta = (t) => /^(a )?(mi |tu |su )?(estancia|hotel|casa|alojamiento|apartamento)$/.test(Rutas.normal(t)) ? { error: 'La app no comparte con el chat dónde se aloja la persona. Dile que toque el botón de la casa, en el mapa, para volver a su estancia.' } : ({ error: `No encuentro «${t}» en ${pais().nombre}. No tengo datos.` });
function resumenZona(z) {
  const p = z.properties;
  return {
    zona: p.nombre, de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), ahora_es: base === 'noche' ? 'de noche' : 'de día',
    recomienda_de_dia: recomienda(z, 'dia'), recomienda_de_noche: recomienda(z, 'noche'), nota: p.nota || undefined,
    fuentes: p.fuentes.slice(0, 5).map((f) => ({ quien: f.quien, dice: corta(f.dice, 260), fecha: f.fecha, enlace: f.url })),
    denuncias: p.region === 'montevideo' && !p.sd ? `${p.rapinas} robos con violencia y ${p.a_pie} tirones y atracos a gente a pie (${meta.periodo}); puesto ${p.puesto_a_pie} de 62 barrios por superficie` : 'sin cifra propia de esta zona',
    avisos_en_calles: vigentes().filter((a) => !a.auto && zonaEn(a.lat, a.lon) === z).slice(0, 4).map((a) => ({ lugar: a.lugar, motivo: corta(a.motivo, 200), fecha: a.fecha, enlace: a.url })),
    homicidios_o_tiroteos_ultimos_7_dias: gravesDe(z).slice(0, 3).map(noticiaCorta),
    noticias: noticias.filter((n) => n.zonas.includes(p.nombre)).slice(0, 3).map(noticiaCorta),
  };
}
// Lo que se mide desde donde está la persona va a Claude redondeado a 500 m, y los minutos a pie salen de esa distancia. En la pantalla sigue exacto.
const a500 = (d) => Math.max(500, Math.round(d / 500) * 500);
const lejosDe = (d, yo) => (!yo ? metros(d) : d < 750 ? '500 m o menos' : `unos ${metros(a500(d))}`);
const andandoDe = (d, yo) => (yo ? `unos ${tiempo(a500(d))}` : tiempo(d));
const zonasDe = (c, yo) => c.malas.map((x) => `${x.z.properties.nombre} (${nombreNivel(x.z)}${yo ? '' : ', ' + metros(x.d)})`);
// La hora de salir de casa y lo que se tarda dirían a cuántos minutos exactos está la parada.
function aLaParada(x, sale, llega, yo) {
  const m = yo ? minutos(a500(x.wa * PASO)) : Math.round(x.wa);
  return { andando_hasta_la_parada: `${yo ? 'unos ' : ''}${m} min`, m, dura: yo ? llega - sale + m : null };
}
// La última salida de cada línea hasta las 4 de la madrugada.
function ultimas(q) {
  const { fecha: f, min } = Viajes.ahora(), m = new Map();
  for (const x of Viajes.proximas(q, f, min, 2000)) if (x.h < (min < 240 ? 240 : 1680)) m.set(`${TIPO_VIAJE[x.linea.tipo]} ${x.linea.n} → ${x.destino}`, horaDe(x.h, true));
  return [...m].slice(0, 12).map(([l, h]) => `${l}: ${h}`);
}
const llamadas = () => emergencias().map((x) => [`Llamar al ${x.n}${x.solo ? '' : ` (${x.pais})`}`, null, 'tel:' + x.n]);
const herramientas = {
  async zona({ lugar, tierra: k }, acciones) {
    const p = await resolver(lugar, k);
    if (!p) return lugar ? noEsta(lugar) : NO_SE;
    const z = p.zona || zonaEn(p.lat, p.lon);
    acciones.push(['Ver en el mapa', () => { ponerTierra(tierraDe(p.lat, p.lon)); panel = null; mensaje = ''; siguiendo = false; if (destino) quitarDestino(); elegido = { zona: z, lat: p.lat, lon: p.lon }; abrirHoja(); pintar(); encuadrar([[p.lat, p.lon]], 15); }]);
    return { encontrado: p.nombre, otras_coincidencias: p.otros, ...(z ? resumenZona(z) : { zona: 'Sin datos', aviso: 'La app no tiene información de este punto. No significa que sea segura.' }), al_lado: p.yo && posicion ? (({ zona: q, aviso: w }) => [q && `A ${lejosDe(q.d, true)}: ${q.z.properties.nombre}. ${NOMBRE[nivel(q.z)]}.`, w && `A ${lejosDe(w.d, true)}: ${w.a.lugar}. ${w.a.tipo === 'queja' ? 'La nombran los vecinos.' : 'La nombran por un suceso reciente.'}`].filter(Boolean))(alrededor()) : undefined };
  },
  async como_ir({ destino: t, origen: o, salida, tierra: k }, acciones) {
    const b = await resolver(t, k);
    if (!b) return noEsta(t);
    await preparar(tierraDe(b.lat, b.lon));
    const a = o ? await resolver(o, tierra) : await dondeEsta();
    if (!a) return o ? noEsta(o) : NO_SE;
    const h = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)/.exec(salida || '');
    cuando = h ? { fecha: h[1], min: h[2] * 60 + Number(h[3]) } : null;
    origen = a.yo ? null : { nombre: a.corto || a.nombre, lat: a.lat, lon: a.lon };
    irA({ nombre: b.corto || b.nombre, lat: b.lat, lon: b.lon, parada: true });
    const I = isla(b) || isla(a);
    if (I) return { destino: b.nombre, desde: a.nombre, como: `${isla(b) ? 'Hay que ir en barco' : 'Se sale de la isla en barco'}: no hay camino a pie, en bici ni en coche. ${I.t}`, fuente: I.u };
    await hasta(() => viaje && viaje.fallo !== 'cargando' && (buses || viaje.fallo === 'fuera'), 12000);
    // El botón vuelve a poner esta ruta, aunque después se haya preguntado por otra.
    const deAqui = origen, aLas = cuando, verRuta = (m) => () => { origen = deAqui; cuando = aLas; quiere = m; irA({ nombre: b.corto || b.nombre, lat: b.lat, lon: b.lon, parada: true }); };
    const r = { destino: b.nombre, otras_coincidencias: b.otros, desde: a.nombre, zona_de_destino: { nombre: zonaCorta(b.lat, b.lon), recomienda: recomienda(zonaEn(b.lat, b.lon)) } };
    if (porNoche) r.aviso_noche = avisoNoche();
    if (!viaje || viaje.fallo === 'fuera') return { ...r, error: `La salida está fuera de lo que cubre la app en ${pais().nombre}. Pregunta desde dónde sale.` };
    if (viaje.fallo) r.a_pie = { lejos: 'Demasiado lejos para ir andando.', sin: 'No encuentro un camino a pie.' }[viaje.fallo] || 'Sin datos';
    else {
      const c = actual();
      r.a_pie = { tiempo: andandoDe(c.metros, a.yo), distancia: lejosDe(c.metros, a.yo), zonas_con_aviso_que_cruza: zonasDe(c, a.yo), rodea: viaje.distintos ? { evita: zonasDe(viaje.corto, a.yo), el_camino_mas_corto: andandoDe(viaje.corto.metros, a.yo) } : undefined };
      acciones.push(['Ver el camino a pie', verRuta('pie')]);
    }
    if (buses?.tipo === 'viajes') {
      const v = buses.lista.slice(0, 3);
      await Promise.race([Promise.allSettled(v.map(async (x) => { const p = x.tramos[0]; if (!cuando && p.linea.tipo !== 1 && p.linea.tipo !== 2) p.vivo = Viajes.casar(await Viajes.vivo(p.sube), p); })), new Promise((s) => setTimeout(s, 5000))]);
      r.transporte = v.map((x) => ({ x, p: aLaParada(x, x.tramos[0].sale, x.llega, a.yo) })).map(({ x, p }) => ({ sale: a.yo ? undefined : horaDe(x.sale, true), llega: horaDe(x.llega), dura: a.yo ? `unos ${duracion(p.dura)}` : duracion(x.dura), andando_hasta_la_parada: p.andando_hasta_la_parada, andando_al_final: `${Math.round(x.wb)} min`,
        tramos: x.tramos.map((y) => ({ linea: `${TIPO_VIAJE[y.linea.tipo]} ${y.linea.n}`, direccion: y.destino, sube_en: paradaDe(y.sube.nombre), a_las: horaDe(y.sale, true), baja_en: paradaDe(y.baja.nombre), llega: horaDe(y.llega, true), en_directo: estadoVivo(y)?.textContent, siguientes: y.luego.map((m) => horaDe(m)) })),
        paradas_en_zona_con_aviso: x.tramos.flatMap((y) => [y.sube, y.baja]).filter((q) => nivel(zonaEn(q.lat, q.lon)) >= 2).map((q) => `${paradaDe(q.nombre)} (${zonaCorta(q.lat, q.lon)})`) }));
      if (!v.length) r.transporte = 'No encuentro bus, tren ni metro para ese viaje a esa hora.';
    } else if (buses?.tipo === 'urbano') r.transporte = buses.lista.length ? buses.lista.slice(0, 3).map((x) => ({ linea: 'Bus ' + x.linea, direccion: x.destino, sube_en: x.sube.nombre, sale: Transporte.hora(x.sale), baja_en: x.baja.nombre, llega: Transporte.hora(x.llega), andando_hasta_la_parada: aLaParada(x, x.sale, x.llega, a.yo).andando_hasta_la_parada, andando_al_final: `${Math.round(x.wb)} min`, siguientes: x.luego, zona_de_la_parada: zonaCorta(x.sube.lat, x.sube.lon) })) : 'No hay bus directo. Con transbordo, sin datos: puede mirarlo en Google Maps.';
    else if (buses?.tipo === 'largo') {
      const s = salidaBus(), l = Transporte.largos(buses.o.i, buses.d.i, s.fecha).filter((x) => x.sale >= s.min);
      r.transporte = { trayecto: `${buses.o.nombre} → ${buses.d.nombre}${buses.o.nombre === 'Montevideo' ? ' (salen de la Terminal Tres Cruces)' : ''}`, dia: s.fecha, quedan_ese_dia: l.length, proximos: l.slice(0, 5).map((x) => ({ sale: Transporte.hora(x.sale), llega: Transporte.hora(x.llega), dura: duracion(x.dura), empresa: x.empresa, billetes: (enlaces.empresas[x.empresa] || enlaces.resto || [])[1] })) };
    } else r.transporte = 'Sin datos de buses para este viaje.';
    r.horarios = pais().horarios;
    if (buses?.lista?.length || buses?.tipo === 'largo') acciones.push([pais().transbordos ? 'Ver bus y tren' : 'Ver los buses', verRuta('bus')]);
    return r;
  },
  async salidas({ parada: t }, acciones) {
    if (!pais().transbordos) return { error: `En ${pais().nombre} no tengo las próximas salidas por parada. Usa como_ir con un destino.` };
    await preparar();
    const p = await resolver(t, tierra);
    if (!p) return t ? noEsta(t) : NO_SE;
    const todas = Viajes.datos.paradas.filter((q) => q.rutas.length).map((q) => ({ q, d: Rutas.metrosEntre([p.lat, p.lon], [q.lat, q.lon]) })).sort((a, b) => a.d - b.d), tren = todas.find(({ q, d }) => d < 1200 && q.rutas.some(([r]) => r.linea.tipo === 1 || r.linea.tipo === 2)), l = todas.slice(0, 3);
    if (tren && !l.includes(tren)) l.push(tren); // el tren o el metro, aunque haya paradas de bus más cerca
    if (l[0].d > 3000) return { error: 'No hay ninguna parada a menos de 3 km.' };
    return { cerca_de: p.nombre, paradas: await Promise.all(l.map(async ({ q, d }) => {
      let vivas = [], falla = false;
      try { vivas = await Viajes.vivo(q); } catch { falla = true; }
      acciones.push([paradaDe(q.nombre), () => { abrirParada(q); encuadrar([[q.lat, q.lon]], 17); }]);
      return { parada: paradaDe(q.nombre), a: lejosDe(d, p.yo), tiempo_real: falla ? 'ahora no llega; son horas del horario' : undefined, salidas: salidasDe(q, vivas).slice(0, 6).map((x) => ({ linea: `${TIPO_VIAJE[x.linea.tipo]} ${x.linea.n}`, direccion: x.destino, hora: horaDe(x.h, true), en_directo: !!x.vivo?.real })), ultimas_de_hoy: ultimas(q) };
    })) };
  },
  async buscar_cerca({ tipo, texto: t, cerca_de: c, tierra: k }, acciones) {
    const cat = tipo === 'dinero' && /cambi|divisa|moneda|exchange/i.test(t || '') ? 8 : CATS.findIndex(([x]) => x === tipo), p = await resolver(c, k);
    if (cat < 0) return { error: 'No conozco ese tipo de sitio.' };
    if (!p) return c ? noEsta(c) : NO_SE;
    await preparar(tierraDe(p.lat, p.lon));
    if (tierraDe(p.lat, p.lon) !== tierra) return { error: 'La persona está fuera de Uruguay y de Mallorca. Pregunta por qué zona busca.' };
    await Promise.race([Lugares.cargar(tierra), new Promise((s) => setTimeout(s, 4000))]).catch((e) => console.warn(e));
    const w = Rutas.normal(t || ''), l = losMasCerca(cat, [p.lat, p.lon], w ? 1e5 : 6).filter(({ x }) => !w || cat === 8 || Rutas.normal(`${x.n} ${x.tipo}`).includes(w)).slice(0, 6);
    for (const { x } of l.slice(0, 3)) acciones.push([x.n, () => { if (destino) quitarDestino(); abrirLocal(x); encuadrar([[x.lat, x.lon]], 17); }]);
    acciones.push(['Ver todos en el mapa', () => { if (destino) quitarDestino(); mapa.setView([p.lat, p.lon], 16, { animate: false }); verLocales(cat, !p.yo); }]);
    return { cerca_de: p.nombre, resultados: l.map(({ x, d }) => ({ nombre: x.n, tipo: x.tipo || undefined, a: lejosDe(d, p.yo), zona: zonaCorta(x.lat, x.lon), ...datosChat(x) })), aviso: `${l.length ? '' : 'No hay ninguno con ese texto en los datos. '}Si no sale horario, es que no se sabe. No hay precios ni opiniones. Alguno puede haber cerrado (datos de ${locales[tierra].version}).` };
  },
  async sitios({ tipo, cerca_de: c, tierra: k }, acciones) {
    const p = await resolver(c, k);
    if (!p) return c ? noEsta(c) : NO_SE;
    const suya = tierraDe(p.lat, p.lon) || tierra, l = sitios.filter((s) => tierraDe(s.lat, s.lon) === suya && (!tipo || s.t === tipo)).map((s) => ({ s, d: Rutas.metrosEntre([p.lat, p.lon], [s.lat, s.lon]) })).sort((a, b) => a.d - b.d).slice(0, 8);
    for (const { s } of l.slice(0, 4)) acciones.push([s.n, () => { panel = null; mensaje = ''; siguiendo = false; if (destino) quitarDestino(); elegido = { sitio: s, lat: s.lat, lon: s.lon }; abrirHoja(); pintar(); encuadrar([[s.lat, s.lon]], 16); }]);
    return { cerca_de: p.nombre, resultados: l.map(({ s, d }) => ({ nombre: s.n, tipo: TIPOS[s.t], a: lejosDe(d, p.yo), zona: zonaCorta(s.lat, s.lon), que_es: corta(s.d, 180), entradas: enlaces.sitios[s.n]?.nota ? conCambio(enlaces.sitios[s.n].nota) + ` (mirado el ${enlaces.revisado})` : undefined, enlace: s.u })), aviso: l.length ? 'Horarios y precios: solo los que salen aquí.' : 'No tengo sitios de ese tipo aquí.' };
  },
  async comprobar({ nombres, tierra: k }, acciones) {
    await preparar(k);
    const de = posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? posicion : null;
    return { mapa: pais().nombre, sitios: (Array.isArray(nombres) ? nombres : []).filter((n) => typeof n === 'string').slice(0, 8).map((n) => {
      const r = situar(n);
      if (!r) {
        const z = zonaPorNombre(n);
        return { nombre: n, en_el_mapa: 'no lo encuentro', ...(z ? { zona_por_el_nombre: z.properties.nombre, de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), consejo: nivel(z) >= 2 ? recomienda(z) : undefined } : { zona: 'Sin datos: dilo si lo recomiendas' }) };
      }
      const z = zonaEn(r.lat, r.lon);
      acciones.unshift([r.n || n, () => { if (destino) quitarDestino(); hacer.vista = ''; abrirGuardado({ n: r.n || n, lat: r.lat, lon: r.lon }); elegido.vuelve = null; }]);
      return { nombre: n, en_el_mapa: 'sí', a: de ? lejosDe(Rutas.metrosEntre([de.lat, de.lon], [r.lat, r.lon]), true) : undefined, zona: z ? z.properties.nombre : 'Sin datos', de_dia: nombreNivel(z, 'dia'), de_noche: nombreNivel(z, 'noche'), consejo: nivel(z) >= 2 ? recomienda(z) : undefined };
    }), aviso: 'Que salga en el mapa no quiere decir que siga abierto.' };
  },
  async noticias({ zona: t, tierra: k }, acciones) {
    const suya = k || tierra, n = Rutas.normal(t || ''), l = noticias.filter((x) => (x.r === suya || x.zonas.some((y) => tierraZona.get(y) === suya)) && (!n || x.zonas.some((y) => Rutas.normal(y).includes(n))));
    acciones.push(['Ver las noticias', () => { if (k && k !== tierra) viajarA(k); abrirPanel('noticias'); }]);
    return { noticias: l.slice(0, 7).map(noticiaCorta), revisado: prensa?.revisado, medios: TIERRAS[suya].medios, aviso: l.length ? 'Recogidas de forma automática: puede faltar alguna.' : 'No hay noticias recientes recogidas. No significa que no pase nada.' };
  },
  async emergencia(_, acciones) {
    await pedirComisarias(true);
    const p = await dondeEsta(), k = dondeEstoy(), l = p && comisarias ? deTierra(k).map((c) => ({ c, d: Rutas.metrosEntre([p.lat, p.lon], [c.lat, c.lon]) })).sort((a, b) => a.d - b.d).slice(0, 2) : [];
    acciones.push(...llamadas(), ['Comisaría más cercana', abrirComisaria], ['Me han robado', () => abrirPanel('robo')]);
    return { emergencias: sosTexto(), aviso: paisSeguro() ? undefined : 'La app no sabe en qué país está la persona: dile los dos números, cada uno con su país.', tambien: TIERRAS[k].policia.otrosChat, comisarias: l.filter((x) => x.d < 1e5).map(({ c, d }) => ({ nombre: c.n, direccion: c.d || 'sin datos', a: c.sin ? undefined : lejosDe(d, true), telefono: verTel(c.t) })), guia: 'El botón «Me han robado» abre la guía paso a paso.' };
  },
};
Chat.iniciar({
  el, herramientas, llamadas,
  contexto: () => `mapa abierto: ${pais().nombre}; allí son las ${new Date().toLocaleString('es', { timeZone: pais().tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}, ${segunHora() === 'noche' ? 'de noche' : 'de día'} (el sol ${segunHora() === 'noche' ? 'sale' : 'se pone'} a las ${cambioSol()}); ubicación ${posicion ? 'activada' : 'sin activar todavía'}`,
  ideas: () => pais().ideas,
  buscar: () => abrirBusca('destino'), robo: () => abrirPanel('robo'),
});
