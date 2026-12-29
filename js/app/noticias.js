// Noticias automáticas y su lista.
'use strict';
// ---------- noticias automáticas (las escribe herramientas/noticias.py cada hora) ----------
const tierraZona = new Map(); // nombre de zona → tierra
let noticias = [], prensa = null, pedidas = 0;
function ponerNoticias(d) {
  prensa = d;
  noticias = d.noticias.filter((n) => /^https:\/\//.test(n.url) && dias(n.fecha) <= CADUCA[n.tipo]);
  avisos = avisos.filter((a) => !a.auto);
  const aMano = avisos.filter((a) => dias(a.fecha) <= CADUCA[a.tipo]);
  // Si ya hay un aviso revisado a mano en ese cruce, no se pone otro encima.
  for (const n of noticias) if (n.lat && !aMano.some((a) => Rutas.metrosEntre([a.lat, a.lon], [n.lat, n.lon]) < 150)) avisos.push({ ...n, auto: true, zona: n.zonas.join(' / '), publicado: n.fecha });
}
function sinPrensa() { cae('noticias', 'No se han podido cargar las noticias.', () => pedirNoticias().then(() => { pintarAvisos(); if (panel === 'noticias' || (!guia && !panel && !elegido && !destino)) pintar(); })); }
function pedirNoticias() {
  pedidas = Date.now();
  return leer('data/noticias.json').then(ponerNoticias).catch((e) => { console.warn(e); if (!prensa) sinPrensa(); });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && prensa && Date.now() - pedidas > 1200000) pedirNoticias().then(() => { pintarAvisos(); if (!guia && !panel && !elegido && !destino) pintar(); });
});
const medios = (n) => [n, ...(n.otros || [])].flatMap((o, i) => [i ? ' · ' : '', enlace(o.url, o.medio)]);
const filaNoticia = (n, conZona) => el('li', {}, el('span', { class: 'que-es' }, dibujoAviso(claseAviso(n).k), n.que), el('b', {}, `«${n.titular}»`), el('span', { class: 'menor' }, `${fecha(n.fecha)}${conZona ? ' · ' + n.zonas.join(' / ') : ''} · `, medios(n), n.barrio_dudoso && `. Los medios no coinciden en el barrio: ${lista(n.zonas)}.`),
  n.lat && boton('Ver en el mapa', () => { panel = null; mensaje = ''; siguiendo = false; elegido = { aviso: avisos.find((a) => a.url === n.url) || avisos.find((a) => Rutas.metrosEntre([a.lat, a.lon], [n.lat, n.lon]) < 150) || { ...n, auto: true, zona: n.zonas.join(' / '), publicado: n.fecha } }; abrirHoja(); pintar(); encuadrar([[n.lat, n.lon]], 16); }, 'enlace'));
function noticiasDe(z) {
  const l = noticias.filter((n) => n.zonas.includes(z.properties.nombre));
  if (!l.length) return null;
  return el('details', { class: 'solo-abierta' }, el('summary', {}, `En las noticias (${l.length})`), el('ul', { class: 'noticias' }, l.slice(0, 5).map((n) => filaNoticia(n))), l.length > 5 && boton('Ver todas las noticias', () => abrirPanel('noticias'), 'enlace'),
    el('p', { class: 'menor' }, 'Recogidas de forma automática. No cambian el color de la zona.'));
}
// Homicidios y tiroteos de los últimos 7 días, a la vista en la ficha. No cambian el color ni ponen un punto.
const gravesDe = (z) => (z ? noticias.filter((n) => n.tipo !== 'queja' && dias(n.fecha) <= 7 && n.zonas.includes(z.properties.nombre) && /Disparos|Muerte violenta/.test(claseAviso(n).que)) : []);
function graves(z) {
  const l = gravesDe(z);
  if (!l.length) return null;
  return el('div', { class: 'graves', role: 'note' }, el('h3', {}, dibujoAviso('disparos'), 'En los últimos 7 días'),
    l.slice(0, 2).map((n) => el('p', {}, `«${n.titular}» `, el('span', { class: 'menor' }, `${fecha(n.fecha)} · `, medios(n), n.barrio_dudoso && `. Los medios no coinciden en el barrio: ${lista(n.zonas)}.`))),
    l.length > 2 && el('p', { class: 'menor' }, `Y ${l.length - 2} más, en «En las noticias».`));
}
function vistaNoticias() {
  if (!pais().medios) return [cabecera('noticia', 'Últimas noticias', pais().nombre), vacio('Todavía no leo noticias de aquí; las zonas y los avisos revisados a mano están en el mapa.', 'Ver el mapa', () => irAPestana('mapa'), 'lugar')];
  const fallos = (prensa?.fallos || []).filter((f) => pais().medios.includes(f)), deAqui = noticias.filter((n) => n.r === tierra || n.zonas.some((x) => tierraZona.get(x) === tierra));
  const v = verTodos ? deAqui : deAqui.slice(0, 10), h = prensa && new Date(prensa.revisado), horas = h && (Date.now() - h) / 36e5;
  const cuando = h && `${h.toLocaleDateString('es', { day: 'numeric', month: 'short' })} a las ${h.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
  return [cabecera('noticia', 'Últimas noticias', 'Robos y violencia en las zonas del mapa'),
    !prensa ? reintento('noticias') || nota('Cargando las noticias…') : el('p', { class: 'menor bloque' }, `Revisado el ${cuando}.`, horas > 24 && el('b', {}, ' Hace más de un día: puede faltar algo reciente.'), fallos.length > 0 && ` No se pudo leer: ${fallos.join(', ')}.`),
    prensa && !deAqui.length && vacio('No hay noticias recientes, pero no significa que no pase nada.', ...(avisa.si ? ['Ver el mapa', () => irAPestana('mapa'), 'lugar'] : ['Avisarme cuando haya', () => abrirPanel('avisos'), 'campana'])),
    v.length > 0 && el('ul', { class: 'noticias bloque' }, v.map((n) => filaNoticia(n, true))),
    deAqui.length > v.length && boton(`Ver las ${deAqui.length}`, () => { verTodos = true; pintar(); }, 'enlace'),
    el('p', { class: 'menor bloque' }, `Se leen solas varias veces al día en ${pais().medios}. ${pais().pocosMedios || ''}Puede haber errores o faltar noticias. No cambian el color de las zonas.`)];
}
