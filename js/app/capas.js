// Día y noche, capas del mapa y filtro por color.
'use strict';
// ---------- día y noche ----------
// Los avisos cambian al ponerse o salir el sol. Los colores de la pantalla cambian poco a poco durante el crepúsculo:
// la primera mitad oscurece los colores de día y la segunda, los de noche, para que el texto siempre se lea.
let tema = 'dia', aMano = false;
const CIELO = {
  dia: { papel: ['#ffffff', '#d9cfee'], hundido: ['#f1f0f6', '#c7bbe2'], linea: ['#e4e2ec', '#b5a8d4'], suave: ['#625d78', '#443d5e'], enlace: ['#1a5fc0', '#143f8a'] },
  noche: { papel: ['#453b70', '#231d3f'], hundido: ['#554a84', '#322b54'], linea: ['#655a95', '#3d3563'], suave: ['#d6d0ec', '#b3adc9'], enlace: ['#b4e6fd', '#8dd6fa'] },
};
const mezcla = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
function pintarCielo() {
  const o = aMano ? Number(base === 'noche') : Sol.oscuro(Date.now(), ...alSol()), raiz = document.documentElement, medio = o > 0 && o < 1;
  tema = o < 0.5 ? 'dia' : 'noche';
  const t = tema === 'dia' ? o * 2 : o * 2 - 1;
  raiz.dataset.momento = tema;
  for (const [k, [a, b]] of Object.entries(CIELO[tema])) medio ? raiz.style.setProperty('--' + k, mezcla(a, b, t)) : raiz.style.removeProperty('--' + k);
  mapa.getPane('tilePane').style.filter = !medio ? '' : tema === 'dia' ? `brightness(${(1 - 0.32 * t).toFixed(2)}) sepia(${(0.22 * t).toFixed(2)})` : `brightness(${(1.55 - 0.55 * t).toFixed(2)})`;
  document.querySelector('meta[name=theme-color]').content = mezcla('#5cc8f5', '#231d3f', o);
  ponerFondo(tema);
}
// Con una hora de salida elegida, los avisos son los de esa hora mientras se mira ese viaje. La luz de la pantalla sigue siendo la de ahora.
const conHora = () => !!(cuando && destino && !guia);
const momentoSalida = () => aEsaHora(instante(cuando.fecha, '00:00', tierra) + cuando.min * 6e4, ...alSol());
function aplicarHora(enViaje = !panel) {
  const m = enViaje && conHora() ? momentoSalida() : base;
  if (m === momento) return;
  momento = m; pintarMomento();
  if (capa) { capa.setStyle(estilo); acomodar(); }
}
function textoSalida() {
  const h = Transporte.hora(cuando.min), hoy = hoyEn(tierra), dia = cuando.fecha === hoy ? '' : cuando.fecha === sumaDias(hoy, 1) ? 'mañana ' : `el ${diaCorto(cuando.fecha)} `;
  return `${dia}${/^0?1:/.test(h) ? 'a la' : 'a las'} ${h}`;
}
function cambiarHora(x) {
  const era = modo;
  cuando = x; verTodos = false;
  calcular(); pintar();
  if (modo !== era) verCamino();
}
function pintarMomento() {
  const noche = momento === 'noche', b = $('momento');
  b.querySelector('use').setAttribute('href', noche ? '#i-luna' : '#i-sol');
  b.querySelector('span').textContent = noche ? 'Noche' : 'Día';
  b.setAttribute('aria-label', noche ? 'Ahora ves los avisos de noche. Cambiar a día' : 'Ahora ves los avisos de día. Cambiar a noche');
}
function ponerMomento(m) {
  momento = base = m;
  pintarCielo(); pintarMomento();
  if (capa) { capa.setStyle(estilo); acomodar(); }
  if (destino) { const era = viaje?.cual; calcular(); if (era && viaje && !viaje.fallo) viaje.cual = era; }
  if (posicion) avanzar();
  pintar();
}
// Noche es desde que se pone el sol hasta que sale, calculado para donde estás (o para la ciudad que miras, si estás lejos).
const alSol = () => (posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? [posicion.lat, posicion.lon] : pais().centro);
const segunHora = (t = Date.now()) => (Sol.arriba(t, ...alSol()) ? 'dia' : 'noche');
const cambioSol = () => new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', timeZone: pais().tz }).format(Sol.cambio(Date.now(), ...alSol()));
let sol = '';
$('momento').onclick = () => {
  if (conHora() && !panel) { mensaje = `Ves los avisos de tu hora de salida, ${textoSalida()}. Para volver a los de ahora, toca «Ahora» al lado de la hora.`; return pintar(); }
  const m = base === 'dia' ? 'noche' : 'dia';
  aMano = true;
  mensaje = `${m === 'noche' ? 'Modo noche: ves los avisos de noche.' : 'Modo día: ves los avisos de día.'} Cambia solo a las ${cambioSol()}, cuando ${segunHora() === 'dia' ? 'se pone' : 'sale'} el sol en ${pais().nombre}.`;
  ponerMomento(m);
};
// Al ponerse o salir el sol cambia solo, aunque antes lo hubieras cambiado a mano.
function mirarSol() {
  const s = segunHora();
  if (!zonas.length) return;
  if (s === sol) { if (!aMano) pintarCielo(); return; }
  const primera = !sol;
  sol = s; aMano = false;
  if (s === base) { pintarCielo(); if (mensaje.startsWith('Modo ')) { mensaje = ''; pintar(); } return; }
  if (!primera && !conHora()) mensaje = s === 'noche' ? 'Se ha puesto el sol: ya ves los avisos de noche, y algunas zonas suben de nivel. La pantalla se oscurece poco a poco.' : 'Ha salido el sol: ya ves los avisos de día.';
  ponerMomento(s);
}
setInterval(mirarSol, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) mirarSol(); });

// ---------- sitios, capas y filtro por color ----------
const TIPOS = { playa: 'Playa', museo: 'Museo', naturaleza: 'Naturaleza', historia: 'Historia', faro: 'Faro', paseo: 'Paseo' };
const COLORES = [[3, 'Rojas', 'rojas'], [2, 'Naranjas', 'naranjas'], [1, 'Amarillas', 'amarillas'], ['bien', 'Verdes', 'verdes'], ['gen', 'Azules', 'azules'], [0, 'Grises', 'grises']];
const DE_CERCA = 13.5;
mapa.createPane('sitios').style.zIndex = 590; // debajo de los avisos
capas.sitios = L.layerGroup().addTo(mapa); capas.avisos = L.layerGroup().addTo(mapa);
mapa.on('zoomend', acomodar);
function cambiarCapa(k) {
  sinVer.delete(k) || sinVer.add(k);
  try { localStorage.setItem('iconos', JSON.stringify({ no: [...sinVer] })); } catch { /* navegación privada */ }
  iconosFondo(); acomodar(); colocarPlan(); pintarCapas();
}
function verCapas(si) { const c = $('capas'); c.hidden = !si; c.parentNode.classList.toggle('encima', si); $('abrir-capas').setAttribute('aria-expanded', String(si)); pintarCapas(); }
const cerrarCapas = () => verCapas(false);
function pintarCapas() {
  const n = soloColores.size, c = $('capas'), abiertas = c.querySelector('details')?.open, foco = document.activeElement?.dataset?.capa;
  c.replaceChildren(
    el('b', {}, 'Qué ves en el mapa'),
    ...Object.entries(CAPAS).map(([k, [t, s, ic]]) => el('button', { type: 'button', class: 'interruptor', role: 'switch', 'aria-checked': String(!sinVer.has(k)), 'data-capa': k, onclick: () => cambiarCapa(k) }, k === 'avisos' ? dibujoAviso(ic) : icono(ic), el('span', {}, el('b', {}, t), el('span', { class: 'menor' }, s)), el('i', { 'aria-hidden': 'true' }))),
    el('details', { open: !!abiertas }, el('summary', {}, 'Más opciones'),
      el('b', {}, 'Ver solo las zonas'),
      el('div', { class: 'colores' }, COLORES.map(([c, t]) => el('button', { type: 'button', 'aria-pressed': String(soloColores.has(c)), onclick: () => { soloColores.has(c) ? soloColores.delete(c) : soloColores.add(c); filtrar(); } }, el('i', { n: c }), t)),
        el('button', { type: 'button', 'aria-pressed': String(!n), onclick: () => { soloColores.clear(); filtrar(); } }, 'Todas')),
      el('p', { class: 'menor' }, 'También filtra los sitios. Los caminos cuentan siempre todas las zonas y todos los avisos, aunque no los veas.')));
  if (foco) c.querySelector(`[data-capa="${foco}"]`)?.focus({ preventScroll: true });
  $('abrir-capas').classList.toggle('puesto', n > 0 || sinVer.size > 0);
  $('solo').hidden = !n || !c.hidden;
  $('solo').replaceChildren(el('span', {}, 'Solo ' + lista(COLORES.filter(([c]) => soloColores.has(c)).map((x) => x[2]))), icono('cerrar'));
  $('solo').setAttribute('aria-label', 'Quitar el filtro y verlo todo');
}
function filtrar() { capa?.setStyle(estilo); acomodar(); pintarCapas(); }
$('abrir-capas').onclick = () => verCapas($('capas').hidden);
$('solo').onclick = () => { soloColores.clear(); filtrar(); };
pintarCapas();
mapa.on('click dragstart', () => { if (!$('capas').hidden) cerrarCapas(); });
