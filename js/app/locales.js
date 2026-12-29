// Restaurantes, súper, farmacias… y calculadora de divisas.
'use strict';
// ---------- restaurantes, súper, farmacias… ----------
const CATS = [['comer', 'Restaurantes', 'plato'], ['cafe', 'Cafés', 'cafe'], ['bar', 'Bares', 'copa'], ['super', 'Súper', 'carro'], ['farmacia', 'Farmacias', 'cruz'], ['dinero', 'Bancos y cajeros', 'billete'], ['gasolina', 'Gasolineras', 'gasolina'], ['hospital', 'Hospitales y clínicas', 'hospital'], ['cambio', 'Casas de cambio', 'divisas']];
const EN_FILA = [0, 1, 2, 3, 4, 5, 8, 6, 7]; // cómo se ordenan los botones: el cambio, al lado de los bancos
const locales = {}, pidiendoLocales = {};
let cercanos = null; // {cat, ref, l, mas}
capas.locales = L.layerGroup().addTo(mapa);
function cargarLocales(k = tierra) {
  return (pidiendoLocales[k] ||= leer(`data/locales-${k}.json`).then((d) => (locales[k] = { version: d.version, l: d.l.map(([c, n, la, lo, t, tel], i) => ({ i, c, n, lat: la / 1e5, lon: lo / 1e5, tipo: d.tipos[t] || (c === 8 ? 'Casa de cambio' : ''), tel, k: Rutas.normal(n) })) }))
    .catch((e) => { delete pidiendoLocales[k]; throw e; }));
}
// Desde dónde se mide: donde estás, si estás en esta tierra y el mapa te enseña; si no, el centro de lo que se ve.
function referencia(delMapa) {
  const alto = $('hoja').offsetHeight, c = innerWidth >= 800 ? mapa.getCenter() : mapa.containerPointToLatLng([innerWidth / 2, (150 + innerHeight - alto) / 2]);
  if (!delMapa && posicion && tierraDe(posicion.lat, posicion.lon) === tierra) return { p: [posicion.lat, posicion.lon], yo: true };
  return { p: [c.lat, c.lng] };
}
const losMasCerca = (cat, p, max) => locales[tierra].l.filter((x) => x.c === cat).map((x) => ({ x, d: Rutas.metrosEntre(p, [x.lat, x.lon]) })).sort((a, b) => a.d - b.d).slice(0, max);
function verLocales(cat, delMapa) {
  const primero = !cercanos || cercanos.cat !== cat || delMapa;
  if (panel !== 'locales') { $('menu').close(); elegido = null; }
  panel = 'locales'; mensaje = ''; siguiendo = false; verTodos = false;
  vigilar(); // para ver tu punto y medir desde ti
  if (cat === 8 && pais().conCambio) pedirCambio();
  const ref = referencia(delMapa);
  cercanos = { cat, ref, l: null };
  abrirHoja(); pintar();
  cargarLocales().then(() => {
    if (panel !== 'locales' || cercanos?.cat !== cat) return;
    cercanos.l = losMasCerca(cat, ref.p, 40); pedirFichas(tierra);
    pintar(); acomodar();
    if (primero && !delMapa && cercanos.l.length) encuadrar([ref.p, ...cercanos.l.slice(0, 8).map(({ x }) => [x.lat, x.lon])], 16);
  }).catch((e) => { console.warn(e); cae('locales', 'No se ha podido cargar la lista.', () => { if (panel === 'locales' && cercanos && !cercanos.l) verLocales(cercanos.cat, delMapa); }); if (panel === 'locales') pintar(); });
}
// Tocar otra vez el botón, o la X: se quita la lista y el mapa vuelve a ti.
function cerrarLocales() {
  const volver = posicion && (cercanos?.ref.yo || elegido?.local) && tierraDe(posicion.lat, posicion.lon) === tierra;
  panel = null; cercanos = null; elegido = null; mensaje = '';
  if (volver) { siguiendo = true; encuadrar([[posicion.lat, posicion.lon]], 16); }
  pintar(); acomodar();
}
// Acerca el mapa a un sitio sin perder de vista tu punto, si está a mano.
const verConmigo = (lat, lon) => encuadrar([[lat, lon], ...(posicion && Rutas.metrosEntre([posicion.lat, posicion.lon], [lat, lon]) < 3000 ? [[posicion.lat, posicion.lon]] : [])], 17);
mapa.on('moveend', () => { const b = $('en-esta-zona'); if (b && cercanos) b.hidden = Rutas.metrosEntre(cercanos.ref.p, referencia(true).p) < 350; });
function abrirLocal(x) { panel = null; mensaje = ''; elegido = { local: x, lat: x.lat, lon: x.lon }; siguiendo = false; abrirHoja(); pintar(); acomodar(); }
// ---------- calculadora de divisas ----------
// A la vista, la del destino, euros y dólares. Las demás, en «Otra moneda», de las que da Exchange Rate API. La lista de cada persona se queda en su móvil.
const cuenta = { de: 'EUR', t: '100', busca: '', otra: false }, HABITUALES = ['UYU', 'EUR', 'USD', 'ARS', 'BRL', 'GBP', 'CHF', 'CLP', 'PYG', 'MXN'];
const PAISES = { EUR: 'españa europa mallorca', USD: 'estados unidos eeuu', UYU: 'uruguay', ARS: 'argentina', BRL: 'brasil', CLP: 'chile', PYG: 'paraguay', BOB: 'bolivia', PEN: 'peru', COP: 'colombia', VES: 'venezuela', MXN: 'mexico', CUP: 'cuba', DOP: 'republica dominicana', CRC: 'costa rica', GBP: 'reino unido inglaterra gran bretaña', CHF: 'suiza', SEK: 'suecia', NOK: 'noruega', DKK: 'dinamarca', ISK: 'islandia', PLN: 'polonia', CZK: 'chequia', HUF: 'hungria', RON: 'rumania', TRY: 'turquia', MAD: 'marruecos', EGP: 'egipto', ZAR: 'sudafrica', JPY: 'japon', CNY: 'china', KRW: 'corea', INR: 'india', THB: 'tailandia', IDR: 'indonesia bali', VND: 'vietnam', PHP: 'filipinas', SGD: 'singapur', HKD: 'hong kong', AUD: 'australia', NZD: 'nueva zelanda', CAD: 'canada', AED: 'emiratos dubai', ILS: 'israel', RUB: 'rusia', UAH: 'ucrania' };
let monedas = ['UYU', 'EUR', 'USD'], nombresMoneda = null;
try { const l = JSON.parse(localStorage.getItem('monedas')); if (Array.isArray(l) && l.length > 1 && l.length <= 12 && l.every((x) => /^[A-Z]{3}$/.test(x))) monedas = [...new Set(l)]; } catch { /* navegación privada */ }
const guardarMonedas = () => { try { localStorage.setItem('monedas', JSON.stringify(monedas)); } catch { /* navegación privada */ } };
const tasas = () => cambio.r ? { UYU: 1, ...cambio.r } : { UYU: 1, EUR: cambio.eur, USD: cambio.usd };
const moneda = (k) => { try { nombresMoneda ||= new Intl.DisplayNames('es', { type: 'currency' }); const n = nombresMoneda.of(k); return n === k ? '' : mayus(n); } catch { return { UYU: 'Peso uruguayo', EUR: 'Euro', USD: 'Dólar estadounidense' }[k] || ''; } };
// «1.500», «1500,50» y «12.5»: el punto separa miles si detrás van justo tres cifras.
const numero = (t) => { const s = t.replace(/[^\d.,]/g, ''), n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s); return s && Number.isFinite(n) ? Math.min(n, 1e12) : null; };
const decimales = (k) => { try { return k === 'UYU' ? 0 : new Intl.NumberFormat('es', { style: 'currency', currency: k }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
function enOtra(k) {
  const n = numero(cuenta.t), r = tasas();
  if (n === null || !r[k] || !r[cuenta.de]) return '';
  const v = n / r[cuenta.de] * r[k], d = decimales(k);
  return v.toLocaleString('es', { useGrouping: 'always', ...(v && v < 0.1 ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: d, maximumFractionDigits: d }) });
}
const aLaVista = () => [...new Set([pais().moneda, 'EUR', 'USD'])];
function abrirDivisas() { pedirCambio(); otraMoneda(false); abrirPanel('divisas'); }
// Al cerrar «Otra moneda», la cantidad pasa a una de las que se ven.
function otraMoneda(si) {
  const [k] = aLaVista();
  if (!si && cambio && !aLaVista().includes(cuenta.de)) { const t = enOtra(k); cuenta.de = k; cuenta.t = t; }
  cuenta.otra = si; cuenta.busca = '';
}
function quitarMoneda(k) {
  if (cuenta.de === k) { const [otra] = aLaVista(), t = enOtra(otra); cuenta.de = otra; cuenta.t = t; }
  monedas = monedas.filter((x) => x !== k); guardarMonedas(); pintar();
}
function buscaMoneda() {
  const caja = el('div', { class: 'locales-moneda' }), poner = () => {
    const r = tasas(), w = Rutas.normal(cuenta.busca).trim(), libres = Object.keys(r).filter((k) => !monedas.includes(k) && !aLaVista().includes(k) && moneda(k));
    const l = w ? libres.filter((k) => Rutas.normal(`${k} ${moneda(k)} ${PAISES[k] || ''}`).split(' ').some((t, i, a) => a.slice(i).join(' ').startsWith(w))).sort((a, b) => moneda(a).localeCompare(moneda(b), 'es')).slice(0, 12) : HABITUALES.filter((k) => libres.includes(k));
    caja.replaceChildren(...(l.length ? l.map((k) => el('button', { type: 'button', class: 'fila', onclick: () => { monedas.push(k); guardarMonedas(); cuenta.busca = ''; mensaje = ''; pintar(); $('divisa-' + k.toLowerCase())?.scrollIntoView({ block: 'nearest' }); } }, el('span', { class: 'ficho', n: 'yo' }, el('b', {}, k)), el('span', {}, el('b', {}, moneda(k))))) : [el('p', { class: 'bloque' }, 'No la encuentro. Prueba con el nombre de la moneda o del país.')]));
  };
  poner();
  return el('div', { class: 'bloque' }, el('h3', {}, 'Añadir una moneda'), el('input', { class: 'caja-texto', id: 'busca-moneda', type: 'search', autocomplete: 'off', placeholder: 'Moneda o país', 'aria-label': 'Buscar una moneda', value: cuenta.busca, oninput: (e) => { cuenta.busca = e.target.value; poner(); } }), caja);
}
function vistaDivisas() {
  const cab = cabecera('divisas', 'Calculadora', 'Pon la cantidad en la que quieras', () => { panel = cercanos?.cat === 8 && !destino ? 'locales' : null; mensaje = ''; pintar(); });
  if (!cambio) return [cab, reintento('cambio') || el('p', { class: 'bloque' }, 'Mirando a cuánto está cada moneda…')];
  const casillas = {}, poner = () => { for (const k in casillas) if (k !== cuenta.de) casillas[k].value = enOtra(k); }, r = tasas(), l = aLaVista().filter((k) => r[k]), otras = monedas.filter((k) => r[k] && !l.includes(k));
  if (!l.includes(cuenta.de) && !(cuenta.otra && otras.includes(cuenta.de))) { cuenta.de = l[0]; cuenta.t = '100'; }
  const viejo = Date.now() - new Date(cambio.fecha + 'T12:00:00Z') > 3 * 864e5;
  const casilla = (k, sobra) => el('div', { class: 'divisa' }, el('label', {}, el('span', {}, moneda(k) || k, el('span', { class: 'menor' }, k)), casillas[k] = el('input', { class: 'caja-texto', id: 'divisa-' + k.toLowerCase(), type: 'text', inputMode: 'decimal', autocomplete: 'off', maxLength: 18, value: k === cuenta.de ? cuenta.t : enOtra(k), onfocus: (e) => { const x = e.target; setTimeout(() => x.select()); }, oninput: (e) => { cuenta.de = k; cuenta.t = e.target.value; poner(); } })),
    sobra && el('button', { type: 'button', class: 'papelera', 'aria-label': `Quitar ${moneda(k) || k}`, onclick: () => quitarMoneda(k) }, icono('cerrar')));
  return [cab, el('div', { class: 'divisas' }, l.map((k) => casilla(k))),
    el('div', { class: 'par' }, el('button', { type: 'button', class: 'gordo claro', id: 'otra-moneda', 'aria-expanded': String(cuenta.otra), onclick: () => { otraMoneda(!cuenta.otra); if (cuenta.otra && !cambio.r) pedirCambio(); pintar(); } }, icono(cuenta.otra ? 'cerrar' : 'anadir'), cuenta.otra ? 'Ocultar las otras' : 'Otra moneda')),
    cuenta.otra && otras.length > 0 && el('div', { class: 'divisas' }, otras.map((k) => casilla(k, true))),
    cuenta.otra && monedas.length < 12 && buscaMoneda(),
    viejo && nota(`Ojo: este cambio es del ${fecha(cambio.fecha)}. Con conexión se pone al día.`),
    nota(`Cambio medio del ${fecha(cambio.fecha)}, de `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. Es aproximado: la casa de cambio, el cajero o tu banco te darán algo menos. En Argentina y otros países con varios cambios, puede ser muy distinto. Funciona sin conexión con el último cambio guardado.'),
    el('div', { class: 'par' }, boton('Casas de cambio cerca', () => verLocales(8), 'gordo claro', 'lugar'))];
}
// Para comparar con lo que ofrece la casa de cambio, que siempre da algo menos.
function cuantoVale() {
  if (!pais().conCambio) return null;
  if (!cambio) return nota('Sin conexión no sé a cuánto está hoy el peso.');
  const v = (x) => (1 / x).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return el('div', { class: 'cerca vale' }, icono('divisas'), el('span', {}, el('b', {}, `1 € = ${v(cambio.eur)} pesos · 1 US$ = ${v(cambio.usd)} pesos`), el('span', { class: 'menor' }, `Precio medio del ${fecha(cambio.fecha)}, de `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. En la casa te darán algo menos: pregunta antes cuántos pesos recibes en total.')));
}
// En la lista: si está abierto, cuando se sabe.
const estadoYa = (x) => { const f = Lugares.listo(tierra) && fichaDe(x); return (f && f.h && Horario.estado(f.h, ahoraEn(tierra))) || null; };
function abiertoYa(x) { const f = Lugares.listo(tierra) && fichaDe(x), h = f && f.h && ahoraEn(tierra), e = h && Horario.estado(f.h, h); if (!e) return null; const t = textoEstado(e, h.fecha); return el('span', { class: 'menor' }, el('b', { class: e.abierto ? 'abierto' : '' }, t[0]), t[1] && ` · ${t[1]}`); }
function vistaLocales() {
  const [, titulo, ic] = CATS[cercanos.cat], { ref, l } = cercanos, v = l && (verTodos ? l : l.slice(0, 10));
  const cab = cabecera(ic, titulo, ref.yo ? 'De más cerca a más lejos de ti' : 'De más cerca a más lejos del centro del mapa', cerrarLocales);
  const otraZona = el('button', { type: 'button', class: 'gordo claro', id: 'en-esta-zona', hidden: true, onclick: () => verLocales(cercanos.cat, true) }, 'Buscar en esta zona del mapa');
  if (!l) return [cab, reintento('locales') || el('p', { class: 'bloque' }, 'Buscando…')];
  return [cab, cercanos.cat === 8 && cuantoVale(), cercanos.cat === 8 && el('div', { class: 'par' }, boton('Calculadora de divisas', abrirDivisas, 'gordo claro', 'divisas')), el('div', { class: 'par' }, otraZona),
    l.length ? v.map(({ x, d }) => { const z = zonaEn(x.lat, x.lon), n = clase(z); return el('button', { type: 'button', class: 'fila', onclick: () => { abrirLocal(x); verConmigo(x.lat, x.lon); } },
      el('span', { class: 'ficho', n: n === 'sd' ? 'yo' : n }, icono(ic)), el('span', {}, el('b', {}, x.n), el('span', { class: 'menor' }, [x.tipo, `a ${metros(d)}`].filter(Boolean).join(' · ')), abiertoYa(x), nivel(z) >= 1 && el('span', { class: 'aviso-corto' }, `${z.properties.nombre}: ${NOMBRE[nivel(z)].toLowerCase()}`))); }) : el('p', { class: 'bloque' }, 'No tengo ninguno aquí.'),
    l.length > v.length && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace'),
    cercanos.cat === 8 && nota(pais().casasDeCambio),
    nota('El horario sale si lo sé: muchos no lo tienen. Datos de ', enlace('https://www.openstreetmap.org/copyright', 'OpenStreetMap'), ' y ', enlace('https://overturemaps.org', 'Overture Maps'), `, versión del ${fecha(locales[tierra].version)}. Alguno puede haber cerrado.`)];
}
// ---------- la ficha de un sitio: horario, web, teléfono, dirección… Todo sale de archivos de la app: al abrirla no se avisa a nadie ----------
const fichasMal = new Set(), SIN_HORARIO = /^(Parque|Jardín|Zona de juegos|Merendero|Obra de arte|Monumento|Mirador|Playa|Zona de baño|Parada de bus|Estación|Metro|Pista deportiva|Aparcamiento|Para visitar|Información|Sitio)$/;
const ahoraEn = (k) => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: TIERRAS[k].tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return { fecha: hoyEn(k), min: h * 60 + m }; };
function pedirFichas(k) {
  if (Lugares.listo(k) && locales[k]) return;
  fichasMal.delete(k);
  const listo = () => { if (elegido && !panel || panel === 'locales') pintar(); };
  Promise.all([Lugares.cargar(k), cargarLocales(k).catch((e) => console.warn(e))]).then(listo, (e) => { console.warn(e); fichasMal.add(k); cae('fichas', 'No se han podido cargar los datos del sitio.', () => pedirFichas(k)); listo(); });
}
// Los datos de un sitio. undefined: aún se están cargando. null: no se han podido cargar.
function fichaDe(x) {
  const k = tierraDe(x.lat, x.lon);
  if (!k) return null;
  if (!Lugares.listo(k)) { if (fichasMal.has(k)) return null; pedirFichas(k); return undefined; }
  if (x.i === undefined && locales[k]) { const m = Lugares.pareja(x, locales[k].l, !/^(Rest|Com|Caf|Bar|Pub|Cerv|Helad|Panad|Pizz|Super|Farm|Hot|Host|Tienda|Banco)/.test(x.tipo || '')); return Lugares.ficha(k, m ? { ...x, ficha: null, i: m.i, tel: m.tel } : x); }
  return Lugares.ficha(k, x);
}
const aLas = (h) => `${/^1:/.test(h) ? 'a la' : 'a las'} ${h}`;
function textoEstado(e, hoy) {
  if (e.abierto) return ['Abierto ahora', e.siempre ? 'todo el día' : e.sinCierre ? 'sin hora de cierre' : `${e.queda <= 45 ? 'cierra pronto, ' : 'cierra '}${aLas(e.hasta)}`];
  return ['Cerrado ahora', !e.abre ? '' : `abre ${e.enDias === 0 ? '' : e.enDias === 1 ? 'mañana ' : `el ${diaCorto(sumaDias(hoy, e.enDias), { weekday: 'long' })} `}${aLas(e.abre)}`];
}
const aTel = (tel) => 'tel:' + (tel[0] === '+' ? tel : pais().prefijo + tel.replace(/^0/, ''));
// «siempre»: enseña también que no hay horario. En los sitios para visitar solo sale lo que se sabe.
function datosDe(x, siempre = true) {
  const f = fichaDe(x), k = tierraDe(x.lat, x.lon), linea = (ic, ...h) => el('li', {}, icono(ic), el('div', {}, h));
  if (f === undefined) return siempre && el('p', { class: 'bloque' }, 'Buscando sus datos ', puntitos());
  if (!f) return siempre && k && (reintento('fichas') || nota('No hay más datos de este sitio.'));
  if (!f.hay && !siempre) return null;
  const hoy = ahoraEn(k), e = f.h && Horario.estado(f.h, hoy), s = f.h && Horario.semana(f.h, hoy.fecha), t = e && textoEstado(e, hoy.fecha), mes = f.visto && new Date(f.visto + '-15T12:00:00Z').toLocaleDateString('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const contacto = [f.tel && accion('telefono', 'Llamar', null, { href: aTel(f.tel) }), f.wa && accion('chat', 'WhatsApp', null, { href: f.wa }), f.web && accion('web', 'Web', null, { href: f.web }), f.carta && accion('plato', 'Carta', null, { href: f.carta }), f.ig && accion('camara', 'Instagram', null, { href: `https://www.instagram.com/${f.ig}/` }), f.fb && accion('gente', 'Facebook', null, { href: `https://www.facebook.com/${f.fb}` })].filter(Boolean).slice(0, 5);
  return [contacto.length > 0 && el('div', { class: 'acciones' }, contacto),
    el('ul', { class: 'datos' },
      s ? linea('hora', el('details', {}, el('summary', {}, el('span', {}, el('b', { class: e.abierto ? 'abierto' : '' }, t[0]), t[1] && ` · ${t[1]}`)), el('dl', {}, s.map((d, i) => [el('dt', {}, i ? mayus(diaCorto(d.fecha, { weekday: 'long' })) : 'Hoy'), el('dd', {}, d.t)]))))
        : f.h ? linea('hora', el('b', {}, 'Horario: '), Horario.crudo(f.h)) : siempre && !SIN_HORARIO.test(x.tipo || '') && linea('hora', el('b', {}, 'Horario: '), 'sin datos'),
      f.dir && linea('lugar', f.dir), f.tel && linea('telefono', el('a', { href: aTel(f.tel) }, f.tel)), f.cocina.length > 0 && linea('plato', mayus(f.cocina.join(', '))), f.estrellas > 0 && linea('sitios', `${f.estrellas} estrella${f.estrellas === 1 ? '' : 's'}`),
      f.extras.length > 0 && linea('ok', f.extras.join(' · ')), f.silla && linea('silla', f.silla), f.wiki && siempre && linea('web', enlace(f.wiki, 'Leer sobre este sitio en Wikipedia'))),
    f.h && nota(`Horario de OpenStreetMap${mes ? `, ficha cambiada en ${mes}` : ''}. ${f.visto && Number(hoy.fecha.slice(0, 4)) - Number(f.visto.slice(0, 4)) > 2 ? 'Es antiguo y puede haber cambiado. ' : ''}En festivos puede ser otro: si vas lejos, llama antes.`)];
}
// Los dibujitos del mapa de fondo también se tocan. Devuelve el más cercano al dedo, si tiene nombre.
function dibujitoEn(ll) {
  const g = fondo?.capa?.getMaplibreMap?.();
  if (!g || sinVer.has('comercios') || !tierraDe(ll.lat, ll.lng)) return null;
  try {
    const c = g.project([ll.lng, ll.lat]), capasPoi = g.getStyle().layers.filter((l) => l['source-layer'] === 'poi').map((l) => l.id), lejos = (q) => { const p = g.project(q.geometry.coordinates); return Math.hypot(p.x - c.x, p.y - c.y); };
    return g.queryRenderedFeatures([[c.x - 12, c.y - 12], [c.x + 12, c.y + 12]], { layers: capasPoi }).filter((q) => q.properties.name && q.geometry.type === 'Point').sort((a, b) => lejos(a) - lejos(b))[0] || null;
  } catch (e) { console.warn(e); return null; }
}
function abrirDibujito(q) {
  const p = q.properties, [lon, lat] = q.geometry.coordinates, x = { n: p.name, lat, lon, osm: q.id, tipo: Lugares.tipo(p.class, p.subclass) }, s = Lugares.pareja(x, sitios, true);
  const parada = /^(bus|railway)$/.test(p.class) && pais().transbordos && Viajes.datos?.paradas.filter((y) => y.rutas.length).map((y) => [y, Rutas.metrosEntre([lat, lon], [y.lat, y.lon])]).sort((a, b) => a[1] - b[1])[0];
  if (parada && parada[1] < 60) return abrirParada(parada[0]);
  panel = null; mensaje = ''; siguiendo = false; verTodos = false;
  elegido = { ...(s ? { sitio: s } : { lugar: x }), lat: s?.lat ?? lat, lon: s?.lon ?? lon };
  abrirHoja(); pintar();
}
// Lo mismo, en corto, para el chat.
function datosChat(x) { const f = Lugares.listo(tierra) && fichaDe(x), h = f && f.h && ahoraEn(tierra), e = h && Horario.estado(f.h, h); return { telefono: (f && f.tel) || x.tel || undefined, ahora: e ? textoEstado(e, h.fecha).filter(Boolean).join(', ') : undefined, horario: (f && f.h && Horario.crudo(f.h).slice(0, 120)) || undefined, direccion: (f && f.dir) || undefined }; }
function vistaLocal() {
  const x = elegido.local || elegido.lugar, z = zonaEn(x.lat, x.lon), n = clase(z), donde = z ? z.properties.nombre.replace(/ \(.*/, '') : pais().nombre, lejos = posicion && Rutas.metrosEntre([posicion.lat, posicion.lon], [x.lat, x.lon]);
  const volver = () => { if (elegido.vuelve) return quitarElegido(); const lista = elegido.local && cercanos; elegido = null; if (lista) panel = 'locales'; pintar(); acomodar(); };
  return [cartel(n, `${x.tipo || CATS[x.c][1].replace(/s$/, '')}${lejos && lejos < 1e5 ? ` a ${metros(lejos)}` : ''} · ${z ? `${nombreEn(z, x.lat, x.lon)}: ${NOMBRE[n].toLowerCase()}` : 'Sin datos de la zona'}`, x.n, recomienda(z), volver), graves(z),
    el('div', { class: 'par' }, boton('Ir aquí', () => irA({ nombre: x.n, lat: x.lat, lon: x.lon }), 'gordo', 'lugar')),
    datosDe(x),
    botonesPlan(x.n, x.lat, x.lon, alViaje(x.n, x.lat, x.lon)),
    nivel(z) >= 1 && bloque('Si vas', precauciones(z)), nivel(z) >= 1 && porque(z),
    nota('Datos: OpenStreetMap y Overture Maps. Puede haber cerrado o cambiado. Las fotos y las opiniones de la gente son de Google y no se pueden copiar aquí: ', enlace(enGoogle(`${x.n}, ${donde}`), 'verlas allí'), '.')];
}
// Chips debajo del buscador, solo en la pantalla principal.
$('chips').replaceChildren(el('button', { type: 'button', class: 'pregunta', onclick: () => Chat.abrir() }, icono('chat'), 'Preguntar'), el('button', { type: 'button', id: 'chip-hacer', onclick: () => { if (panel === 'hacer') { panel = null; mensaje = ''; pintar(); } else abrirHacer(); } }), ...EN_FILA.map((i) => [i, ...CATS[i]]).map(([i, , t, ic]) => el('button', { type: 'button', onclick: () => (esteLocal(i) ? cerrarLocales() : verLocales(i)) }, icono(ic), t)));
const esteLocal = (i) => cercanos?.cat === i && (panel === 'locales' || !!elegido?.local);
function pintarChips() { $('chips').hidden = !!(guia || destino || (panel && !['locales', 'hacer'].includes(panel))); const on = Plan.viaje?.puntos.length > 0, b = $('chip-hacer'); if (b.dataset.on !== String(on)) { b.dataset.on = on; b.replaceChildren(icono(on ? 'viaje' : 'sitios'), on ? 'Mi viaje' : 'Qué hacer'); } b.setAttribute('aria-pressed', String(panel === 'hacer')); [...$('chips').children].slice(2).forEach((b, i) => b.setAttribute('aria-pressed', String(esteLocal(EN_FILA[i])))); }
