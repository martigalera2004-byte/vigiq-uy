// Qué recomendar en cada zona, y las fichas de zona, sitio, aviso y «donde estoy».
'use strict';
// ---------- qué recomendar ----------
function recomienda(z, m = momento) {
  const n = nivel(z, m), noche = m === 'noche';
  if (!z || z.properties.sd) return 'No tengo información de aquí. No significa que sea segura.';
  if (n === 3) return 'Rodéala. Si tienes que ir, taxi o bus hasta la puerta.';
  if (n === 2) return noche ? 'De noche, mejor en taxi que a pie.' : 'Puedes ir, con mucha precaución.';
  if (n === 1) return noche ? 'Puedes ir, atento y por calles con gente.' : 'Puedes ir, pero atento.';
  if (z.properties.buena) return 'Puedes ir, con las precauciones de siempre.';
  if (z.properties.general) return 'Ninguna fuente oficial la señala. No significa que sea segura.';
  if (z.properties.region === 'montevideo') return `No está entre las que más robos tienen, pero hubo ${z.properties.rapinas} con violencia en un año. Ve atento.`;
  return 'Las fuentes no son claras. Ve atento.';
}
function precauciones(z, n = nivel(z)) {
  const p = z ? z.properties : {}, noche = momento === 'noche', l = [], costa = p.costa || p.region === 'maldonado' || p.region === 'rocha';
  if (n >= 2 || p.tirones) l.push('Lleva el móvil guardado. Para mirar el mapa, entra en un comercio.');
  else l.push('No camines mirando el móvil.');
  const consejo = TIERRAS[z?.tierra || tierra].consejo;
  if (consejo) l.push(rico(consejo));
  if (n >= 1 && !costa) l.push('Bolso cruzado y hacia la pared, no hacia la calle.');
  if (n >= 2) l.push('Si te piden las cosas, dalas. No te resistas.');
  if (noche) l.push('Ve por calles con luz y gente. La playa, mejor de día.');
  if (costa) l.push('En la playa, no dejes tus cosas solas. En la casa, cierra puertas y ventanas.');
  return el('ul', { class: 'consejos' }, l.map((t) => el('li', {}, el('span', {}, t))));
}
const bloque = (titulo, ...h) => el('div', { class: 'bloque solo-abierta' }, el('h3', {}, titulo), h);

function porque(z) {
  const p = z.properties, ul = el('ul', { class: 'razones' });
  for (const f of p.fuentes) ul.append(el('li', {}, el('b', {}, f.quien + ': '), f.dice + ' ', enlace(f.url, f.consulta ? `Ver (consultado el ${fecha(f.fecha)})` : `Ver (${fecha(f.fecha)})`)));
  if (p.sd) return el('p', { class: 'menor bloque solo-abierta' }, 'No he encontrado ninguna fuente fiable que hable de este sitio, ni para bien ni para mal.');
  if (p.general) ul.append(el('li', {}, el('b', {}, 'Ojo: '), 'lo que hay habla del país o de la costa en general, no de este sitio.'));
  if (!p.fuentes.length) ul.append(el('li', {}, el('b', {}, 'Opinión local: '), 'todavía no hay ninguna fuente revisada.'));
  if (TIERRAS[z.tierra].sinDenuncias) ul.append(el('li', {}, el('b', {}, 'Denuncias: '), TIERRAS[z.tierra].sinDenuncias));
  else if (p.region === 'montevideo') {
    ul.append(el('li', {}, el('b', {}, 'Denuncias: '), `${p.rapinas} robos con violencia (${meta.periodo}). Es el n.º ${p.puesto_total} de 62 barrios, y el n.º ${p.puesto_rapinas} por superficie.`));
    ul.append(el('li', {}, el('b', {}, 'A quien va a pie: '), `${p.a_pie} tirones y atracos, n.º ${p.puesto_a_pie} de 62 por superficie.` + (p.pct_noche === null ? '' : ` El ${p.pct_noche} % fue entre las 20:00 y las 6:00.` + (p.sube_noche ? ' Por eso sube un nivel de noche.' : ''))));
  } else if (p.comisaria) {
    const c = p.comisaria;
    ul.append(el('li', {}, el('b', {}, 'Denuncias: '), `la comisaría de ${c.sede} registró ${c.hurtos} hurtos y ${c.rapinas} robos con violencia (${meta.periodo}). Cubre una zona más grande que esta, así que no cambia el nivel.`));
  } else ul.append(el('li', {}, el('b', {}, 'Denuncias: '), 'sin cifra propia para este lugar.'));
  return el('details', { class: 'solo-abierta' }, el('summary', {}, '¿Por qué?'), ul, p.nota && el('p', { class: 'menor' }, p.nota), p.aprox && el('p', { class: 'menor' }, 'El borde es aproximado: lo he dibujado yo a partir de las calles que nombran las fuentes.'));
}

// ---------- carteles ----------
// En las listas, el nivel sale solo si es peor que el de donde está la persona. El naranja y el rojo, siempre. Si no se sabe dónde está, sale también el amarillo.
function nivelLista(z, m) {
  const n = clase(z, m), mia = posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? zonaEn(posicion.lat, posicion.lon) : undefined;
  if (n === 3 || n === 2) return n;
  if (n === 1) return mia !== undefined && nivel(mia, m) >= 1 ? 'yo' : 1;
  // «Sin datos» no se calla, salvo que tampoco los haya donde está.
  return n === 'sd' && (mia === undefined || clase(mia) !== 'sd') ? 'sd' : 'yo';
}
function avisoLista(z, m, nombre = true) {
  const n = nivelLista(z, m);
  return n === 'yo' ? null : el('span', { class: n === 'sd' ? 'menor' : 'aviso-corto' }, n === 'sd' ? 'Sin datos de la zona' : `${nombre ? `${z.properties.nombre}${m === 'noche' && momento !== 'noche' ? ', de noche' : ''}: ` : ''}${nombre ? NOMBRE[n].toLowerCase() : NOMBRE[n]}`);
}
// Una pantalla sin nada: una frase y un botón que dicen qué hacer.
const vacio = (frase, texto, f, ic) => el('div', { class: 'vacio' }, el('p', {}, frase), boton(texto, f, 'gordo', ic));
function cartel(n, donde, titulo, que, quitar) {
  return el('div', { class: 'cartel', n }, donde && el('p', { class: 'donde' }, donde), el('h2', {}, titulo), que && el('p', { class: 'que' }, que),
    quitar && el('button', { type: 'button', class: 'quitar', 'aria-label': 'Cerrar', onclick: quitar }, icono('cerrar')));
}
const cartelZona = (z, donde, quitar) => cartel(clase(z), donde, z ? `${z.properties.nombre}: ${NOMBRE[clase(z)].toLowerCase()}` : 'Sin datos', recomienda(z), quitar);
const quitarElegido = () => { panel = elegido?.vuelve || null; elegido = null; mensaje = ''; pintar(); };

function vistaZona() {
  const { zona, lat, lon } = elegido;
  return [
    cartelZona(zona, !zona ? 'Este punto' : dentro(zona, lat, lon) ? 'Has tocado' : 'Has tocado junto a', quitarElegido),
    graves(zona),
    el('div', { class: 'par' }, boton('Ir a este punto', () => irA({ nombre: 'Punto en el mapa', lat, lon }), 'gordo', 'lugar')), el('div', { class: 'acciones' }, alViaje(cercaDe(lat, lon, zona), lat, lon), accion('sitios', 'Guardar', () => apuntar(lat, lon), { 'aria-label': 'Guardar este punto' })),
    zona && bloque('Si vas', precauciones(zona)),
    zona && noticiasDe(zona), zona && porque(zona),
  ];
}
// ---------- fotos de los sitios (Wikimedia Commons) ----------
let fotos = null, pidiendo = false;
function pedirFotos() {
  if (fotos || pidiendo) return;
  pidiendo = true;
  leer('data/fotos.json').then((d) => { fotos = d.fotos; pintar(); }).catch((e) => console.warn(e)).finally(() => { pidiendo = false; });
}
// Cada foto: [archivo, carpeta en Commons, ancho, autor, licencia, enlace a la licencia].
const urlFoto = ([archivo, carpeta, ancho], w) => {
  const a = encodeURIComponent(archivo.replace(/ /g, '_')), b = 'wikimedia.org/wikipedia/commons/';
  return ancho > w ? `https://thumb.${b}thumb/${carpeta}/${a}/${w}px-${a}` : `https://upload.${b}${carpeta}/${a}`;
};
const credito = ([archivo, , , autor, lic, url]) => [enlace('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(archivo.replace(/ /g, '_')), autor), ' · ', url ? enlace(url, lic) : lic];
// El sitio que corresponde a un destino buscado: mismo nombre, o a menos de 40 m.
const isla = (p) => (p && p.lat !== undefined && Object.values(TIERRAS).flatMap((t) => t.islas).find((x) => x.p.some((q) => Rutas.metrosEntre(q, [p.lat, p.lon]) < x.r))) || null;
const sitioDe = (d) => sitios.find((s) => Math.hypot(s.lat - d.lat, (s.lon - d.lon) * 0.82) * 111320 < (Rutas.normal(s.n) === Rutas.normal(d.nombre) ? 2000 : 40));
// Si una miniatura falla, se prueba una vez más en la dirección antigua de Wikimedia antes de darla por perdida.
const otraVez = (alFallar) => (e) => {
  const img = e.target;
  if (img.dataset.otra) return alFallar(img);
  img.dataset.otra = '1';
  setTimeout(() => { const u = img.src.replace('//thumb.', '//upload.'); img.removeAttribute('src'); img.src = u; }, 1500);
};
function tiraFotos(s, corta) {
  const l = fotos?.[s.n];
  if (!l || s.sinFotos) { pedirFotos(); return null; }
  const tira = (s.tira ||= el('div', { class: 'fotos', tabIndex: 0, role: 'region', 'aria-label': 'Fotos de ' + s.n }, l.map((f, i) => el('figure', {},
    el('button', { type: 'button', 'aria-label': `Ampliar foto ${i + 1} de ${l.length}`, onclick: () => verFoto(s, i) },
      el('img', { loading: i > 1 ? 'lazy' : 'eager', decoding: 'async', alt: `${s.n}, foto ${i + 1}`, src: urlFoto(f, 500), onerror: otraVez((img) => { img.closest('figure').remove(); if (!s.tira.children.length) { s.tira.remove(); s.tira = null; s.sinFotos = true; } }) })),
    el('figcaption', {}, credito(f))))));
  tira.classList.toggle('corta', !!corta);
  return tira;
}
function verFoto(s, i) {
  const l = fotos[s.n], d = $('visor'), t = $('visor-tira');
  $('visor-titulo').textContent = s.n;
  t.replaceChildren(...l.map((f, k) => el('figure', {}, el('img', { loading: 'lazy', decoding: 'async', alt: `${s.n}, foto ${k + 1}`, src: urlFoto(f, 1280), onerror: otraVez((img) => img.replaceWith(el('p', { class: 'no-carga' }, 'Esta foto no ha cargado. Prueba otra vez en un rato.'))) }), el('figcaption', {}, `${k + 1} de ${l.length} · `, credito(f)))));
  d.showModal();
  t.scrollLeft = i * t.clientWidth;
}
$('cerrar-visor').onclick = () => $('visor').close();
$('visor').addEventListener('close', () => $('visor-tira').replaceChildren());

// Webs oficiales y precios comprobados a mano (data/enlaces.json), siempre con la fecha en que se miraron.
let enlaces = { empresas: {}, sitios: {} };
function entradas(s) {
  const e = enlaces.sitios[s.n];
  if (!e) return s.t === 'museo' && nota('No sé los horarios ni el precio. Mira si está abierto antes de ir.');
  return el('div', { class: 'bloque entradas' }, el('h3', {}, 'Entradas y horario'), e.nota && el('p', {}, conCambio(e.nota)),
    el('div', { class: 'botones' }, e.enlaces.map(([t, u]) => el('a', { class: 'gordo claro', href: u, target: '_blank', rel: 'noopener' }, t))),
    cambio && /\{\d/.test(e.nota) && el('p', { class: 'menor' }, `Cambio del ${fecha(cambio.fecha)}: `, enlace('https://www.exchangerate-api.com', 'Exchange Rate API'), '. Es aproximado.'),
    el('p', { class: 'menor' }, e.nota ? `Mirado en su web el ${fecha(enlaces.revisado)}. Puede cambiar.` : 'No sé el horario ni el precio: míralos en su web.'));
}
// En data/enlaces.json los precios van en pesos uruguayos entre llaves: {400}. El cambio se pide una vez al día y se guarda en el móvil.
let cambio = null;
try { cambio = JSON.parse(localStorage.getItem('cambio')); } catch { /* navegación privada */ }
function pedirCambio() {
  if (cambio?.r && Date.now() < cambio.hasta) return;
  fetch('https://open.er-api.com/v6/latest/UYU').then((r) => { if (!r.ok) throw new Error('cambio ' + r.status); return r.json(); }).then((d) => {
    if (!(d.rates?.USD > 0 && d.rates?.EUR > 0)) throw new Error('cambio sin datos');
    cambio = { usd: d.rates.USD, eur: d.rates.EUR, r: Object.fromEntries(Object.entries(d.rates).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && v > 0)), fecha: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10), hasta: d.time_next_update_unix * 1000 };
    try { localStorage.setItem('cambio', JSON.stringify(cambio)); } catch { /* navegación privada */ }
    if (document.querySelector('.entradas') || cercanos?.cat === 8 || panel === 'divisas') pintar();
  }).catch((e) => { console.warn(e); if (!cambio) cae('cambio', 'No se ha podido mirar a cuánto está cada moneda.', pedirCambio); if (panel === 'divisas') pintar(); });
}
const conCambio = (t) => t.replace(/\{(\d+)\}/g, (_, n) => {
  const v = (c) => (n * c).toLocaleString('es', { maximumFractionDigits: n * c < 100 ? 1 : 0 });
  return `${n} pesos` + (cambio ? ` (unos ${v(cambio.usd)} US$ o ${v(cambio.eur)} €)` : '');
});
const billete = (empresa) => { const [t, u] = enlaces.empresas[empresa] || enlaces.resto || []; return u && el('a', { class: 'billete', href: u, target: '_blank', rel: 'noopener', 'aria-label': `${t} en ${empresa}` }, t); };

function vistaSitio() {
  const s = elegido.sitio, z = zonaEn(s.lat, s.lon), n = clase(z);
  return [
    cartel(n, `${TIPOS[s.t]} · ${z ? `${nombreEn(z, s.lat, s.lon)}: ${NOMBRE[n].toLowerCase()}` : 'Sin datos de la zona'}`, s.n, recomienda(z), quitarElegido),
    graves(z),
    tiraFotos(s),
    el('div', { class: 'par' }, boton('Ir aquí', () => irA({ nombre: s.n, lat: s.lat, lon: s.lon }), 'gordo', 'lugar')), botonesPlan(s.n, s.lat, s.lon, alViaje(s.n, s.lat, s.lon)),
    el('p', { class: 'bloque' }, s.d ? s.d + ' ' : 'Solo tengo la ubicación, sin descripción. ', enlace(s.u, s.f)),
    datosDe(s, false),
    entradas(s),
    z && bloque('Si vas', precauciones(z)), z && noticiasDe(z), z && porque(z),
  ];
}
function vistaAviso() {
  const a = elegido.aviso, z = zonaEn(a.lat, a.lon);
  const tipo = el('p', { class: 'bloque que-es grande' }, dibujoAviso(claseAviso(a).k), a.que);
  const zonaDice = z ? `Zona: ${NOMBRE[clase(z)].toLowerCase()}.` : 'Zona sin datos.';
  if (a.auto) return [
    cartel(clase(z), 'En las noticias · ' + a.zona, a.lugar, zonaDice, quitarElegido), tipo,
    el('p', { class: 'bloque' }, el('b', {}, `«${a.titular}»`)),
    el('p', { class: 'bloque' }, `${fecha(a.fecha)}. `, medios(a)),
    el('p', { class: 'menor bloque solo-abierta' }, `La app ha leído la noticia y ha puesto el punto sola, así que puede equivocarse. Se quita ${CADUCA[a.tipo]} días después.`),
  ];
  return [
    cartel(clase(z), 'Calle mencionada · ' + a.zona, a.lugar, a.tipo === 'queja' ? 'Los vecinos la nombran. Mejor pasa por otra calle.' : zonaDice, quitarElegido), tipo,
    el('p', { class: 'bloque' }, a.motivo),
    el('p', { class: 'bloque' }, `Último hecho: ${fecha(a.fecha)}. `, enlace(a.url, `${a.medio}, ${fecha(a.publicado)}`)),
    el('p', { class: 'menor bloque solo-abierta' }, `Se quita solo ${CADUCA[a.tipo]} días después del último hecho.`),
  ];
}
function vistaInicio() {
  return [el('div', { class: 'par' }, boton(negada ? 'Probar otra vez' : 'Ver dónde estoy', pedirUbi, 'gordo', 'aqui'))];
}

// Cambia de tierra: teléfono de emergencias, callejero, reloj y textos.
function ponerTierra(k) {
  if (!k || k === tierra) return;
  tierra = k;
  try { localStorage.setItem('tierra', k); } catch { /* navegación privada */ }
  sol = ''; // sin el aviso de «ha atardecido»
  pintarTierra(); cargarRedes(); mirarSol();
  if (pais().transbordos) pedirViajes();
  if (!destino && !guia) pintar();
}
function viajarA(k) { panel = null; elegido = null; siguiendo = false; if (destino) quitarDestino(); ponerTierra(k); pintar(); encuadrar(pais().vista); }
// El botón de emergencias mira dónde estás de verdad, no qué mapa ves.
const dondeEstoy = () => (posicion && tierraDe(posicion.lat, posicion.lon)) || tierra;
// Si no se sabe dónde está la persona, no se da por hecho el país: salen los dos números.
const paisSeguro = () => (posicion ? tierraDe(posicion.lat, posicion.lon) : null) || null;
const emergencias = () => (paisSeguro() ? [paisSeguro()] : Object.keys(TIERRAS)).map((k) => ({ n: TIERRAS[k].sos, pais: TIERRAS[k].nombre, solo: !!paisSeguro() }));
const sosTexto = () => { const l = emergencias(); return l.length === 1 ? l[0].n : lista(l.map((x) => `${x.n} en ${x.pais}`)).replace(' y ', ' o al '); };
const botonesSos = (clase = 'gordo') => emergencias().map((x) => llamar(x.n, x.solo ? `Llamar al ${x.n}` : `Llamar al ${x.n} (${x.pais})`, clase));
function pintarTierra() {
  if ($('sos').open) pintarSos();
  document.title = 'Vigía · ' + pais().nombre;
  document.body.dataset.tierra = tierra;
}
mapa.on('moveend', () => { if (guia || mapa.getZoom() < 7.5) return; const c = mapa.getCenter(); ponerTierra(tierraDe(c.lat, c.lng)); });

function alrededor() {
  const { lat, lon } = posicion, actual = zonaEn(lat, lon), base = nivel(actual);
  const zona = zonas.filter((z) => z !== actual && nivel(z) >= 2 && nivel(z) > base)
    .map((z) => ({ z, d: distancia(z, lat, lon) })).filter((x) => x.d <= CERCA_ZONA).sort((a, b) => nivel(b.z) - nivel(a.z) || a.d - b.d)[0];
  const aviso = vigentes().map((a) => ({ a, d: Rutas.metrosEntre([lat, lon], [a.lat, a.lon]) }))
    .filter((x) => x.d <= CERCA_AVISO).sort((a, b) => a.d - b.d)[0];
  return { actual, zona, aviso };
}
function tirasCerca() { // lo que hay cerca y es peor que donde se está
  const { zona, aviso } = alrededor(), t = [];
  if (zona) t.push(el('p', { class: 'cerca' }, el('i', { n: nivel(zona.z) }), el('span', {}, el('b', {}, `A ${metros(zona.d)}: ${zona.z.properties.nombre}. `), NOMBRE[nivel(zona.z)] + '.')));
  if (aviso) t.push(el('p', { class: 'cerca' }, el('i', { class: 'punto' }), el('span', {}, el('b', {}, `A ${metros(aviso.d)}: ${aviso.a.lugar}. `), aviso.a.tipo === 'queja' ? 'La nombran los vecinos.' : 'La nombran por un suceso reciente.')));
  return t;
}
// Baja se ve la zona, su nivel y una frase: la recomendación o, si hay algo peor al lado, eso. Subida, los consejos.
function vistaAqui() {
  const z = zonaEn(posicion.lat, posicion.lon), [ojo, ...resto] = tirasCerca(), bajo = (e) => { e.classList.add('solo-abierta'); return e; };
  return [cartel(clase(z), [posicion.precision > 300 ? 'Quizá estás en' : z && !dentro(z, posicion.lat, posicion.lon) ? 'Estás junto a' : 'Estás en', z ? z.properties.nombre : 'un sitio sin mirar'].join(' '), NOMBRE[clase(z)], ojo ? [...ojo.lastChild.childNodes] : recomienda(z)),
    ...resto.map(bajo), ojo && el('p', { class: 'bloque solo-abierta' }, recomienda(z)),
    graves(z),
    posicion.precision > 100 && el('p', { class: 'menor bloque' }, `Ubicación poco precisa: puede fallar unos ${metros(posicion.precision)}.`, posicion.precision > 500 && ANDROID ? ' Mira que la ubicación del móvil esté activada y que el navegador tenga permiso para la ubicación precisa.' : ' En el iPhone, mira que «Ubicación exacta» esté activada: Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari.'),
    z && bloque('Mientras caminas', precauciones(z)), z && noticiasDe(z), z && porque(z)];
}
