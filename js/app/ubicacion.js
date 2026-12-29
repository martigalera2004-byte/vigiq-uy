// Ubicación, brújula y lector de pantalla.
'use strict';
// ---------- lector de pantalla: solo se anuncian los cambios de zona ----------
let zonaDicha = null, esperaVoz;
function decirZona() {
  if (!posicion || posicion.precision > 300) return;
  const z = zonaEn(posicion.lat, posicion.lon), t = z ? `${mayus(nombreEn(z, posicion.lat, posicion.lon))}: ${NOMBRE[clase(z, base)].toLowerCase()}` : 'Zona sin datos';
  clearTimeout(esperaVoz);
  if (t !== zonaDicha) esperaVoz = setTimeout(() => { zonaDicha = t; $('voz').textContent = t; }, 3000); // en el borde, el GPS va y viene
}

// ---------- ubicación ----------
function llega(p) {
  const primera = !posicion, { latitude: lat, longitude: lon, accuracy: precision } = p.coords;
  posicion = { lat, lon, precision };
  if (primera) { if (!destino && !['locales', 'nueva', 'marcar'].includes(panel)) ponerTierra(tierraDe(lat, lon)); pintarTierra(); }
  if (/ubicación/.test(mensaje)) mensaje = '';
  const ll = [lat, lon];
  if (!marca) {
    circulo = L.circle(ll, { radius: precision, color: '#1f6fd6', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(mapa);
    marca = L.marker(ll, { icon: L.divIcon({ className: 'yo', iconSize: [30, 30], html: '<svg viewBox="-75 -75 150 150" aria-hidden="true"><defs><radialGradient id="haz" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="72"><stop offset=".12" stop-color="#1f7bff" stop-opacity=".85"/><stop offset=".55" stop-color="#1f7bff" stop-opacity=".42"/><stop offset="1" stop-color="#1f7bff" stop-opacity="0"/></radialGradient></defs><path d="M0 0L-43 -59A73 73 0 0 1 43 -59z" fill="url(#haz)"/></svg><b></b>' }), interactive: false, keyboard: false, pane: 'yo' }).addTo(mapa); pintarRumbo();
  } else { marca.setLatLng(ll); circulo.setLatLng(ll).setRadius(precision); }
  $('ubicar').classList.remove('busca-gps');
  if (destino && !origen && !guia && (!viaje || viaje.fallo)) { calcular(); pintar(); verCamino(); }
  else if (siguiendo) encuadrar([ll], primera ? 16 : mapa.getZoom());
  if (guia && (!viaje || viaje.fallo)) calcular();
  avanzar(); decirZona();
  if (primera && panel === 'locales' && tierraDe(lat, lon) === tierra) verLocales(cercanos.cat);
  if (guia || (!elegido && !destino && !['nueva', 'mios', 'marcar'].includes(panel))) pintar();
}
// ---------- hacia dónde apunta el móvil ----------
let rumbo = null, brujula = '', girando = 0; // grados desde el norte, sin saltos al pasar de 359 a 0
function pintarRumbo() {
  const e = marca?.getElement();
  if (!e) return;
  e.classList.toggle('rumbo', rumbo !== null);
  if (rumbo !== null) e.style.setProperty('--rumbo', rumbo.toFixed(1) + 'deg');
}
function gira(e) {
  // El iPhone da el norte ya calculado; los demás, solo si la lectura es absoluta.
  const g = typeof e.webkitCompassHeading === 'number' ? (e.webkitCompassAccuracy < 0 ? null : e.webkitCompassHeading) : e.absolute && typeof e.alpha === 'number' ? 360 - e.alpha : null;
  if (g === null) return;
  const n = g + (screen.orientation?.angle ?? window.orientation ?? 0);
  rumbo = rumbo === null ? n : rumbo + ((((n - rumbo) % 360) + 540) % 360) - 180;
  girando ||= requestAnimationFrame(() => { girando = 0; pintarRumbo(); });
}
// El iPhone pide permiso para la brújula, y solo deja pedirlo al tocar algo.
function pedirBrujula() {
  if (brujula || typeof DeviceOrientationEvent === 'undefined') return;
  const oir = () => { brujula = 'si'; addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', gira); };
  if (!DeviceOrientationEvent.requestPermission) return oir();
  brujula = 'pidiendo';
  DeviceOrientationEvent.requestPermission().then((r) => (r === 'granted' ? oir() : (brujula = 'no'))).catch(() => { brujula = ''; });
}
// Con la app escondida, o si la brújula calla, no se enseña una dirección vieja.
document.addEventListener('visibilitychange', () => { if (document.hidden) { rumbo = null; pintarRumbo(); } });
function falla(e) {
  $('ubicar').classList.remove('busca-gps');
  if (e.code === 1) { navigator.geolocation.clearWatch(vigilando); vigilando = null; }
  if (e.code !== 1 && posicion) return; // un corte breve de GPS no borra la última posición
  if (guia && !posicion) { guia = null; soltarPantalla(); }
  if (panel === 'locales') return; // la lista sirve igual, medida desde el centro del mapa
  mensaje = e.code === 1
    ? `No tengo permiso para ver tu ubicación. ${ANDROID ? 'En Android: toca el icono a la izquierda de la dirección, Permisos, y activa la ubicación. Si abres Vigía desde su icono, está en Ajustes del móvil, Aplicaciones.' : 'En el iPhone: Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari.'}`
    : 'No consigo tu ubicación. Sal a un lugar abierto y prueba otra vez.';
  pintar();
}
function ubicar() {
  mensaje = '';
  if (!('geolocation' in navigator)) { mensaje = 'Este navegador no permite usar la ubicación.'; return pintar(); }
  elegido = null; panel = null; siguiendo = !destino || !!guia;
  if (posicion) { siguiendo = true; if (!destino) ponerTierra(tierraDe(posicion.lat, posicion.lon)); pintar(); encuadrar([[posicion.lat, posicion.lon]], Math.max(mapa.getZoom(), 16)); }
  vigilar();
}
function vigilar() {
  gpsEnPausa = false;
  if (vigilando !== null || !('geolocation' in navigator)) return;
  if (!posicion) $('ubicar').classList.add('busca-gps');
  vigilando = navigator.geolocation.watchPosition(llega, falla, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
$('ubicar').onclick = () => { pedirBrujula(); ubicar(); };
hoja.addEventListener('click', () => { if (vigilando !== null || destino) pedirBrujula(); });
const abrirAyuda = () => { $('ayuda').showModal(); $('ayuda').scrollTop = 0; };
function abrirAcerca(cual) { // «cual»: el apartado que sale abierto
  $('ayuda').close();
  if (cual) for (const d of $('acerca').querySelectorAll('details')) d.open = d.id === cual;
  $('acerca').showModal(); $('acerca').scrollTop = 0;
  if (cual) $(cual).scrollIntoView({ block: 'start' });
}
$('abrir-acerca').onclick = () => abrirAcerca();
$('ver-recorrido').onclick = () => {
  $('ayuda').close(); cerrarCapas();
  panel = null; mensaje = ''; ponerHoja(true); pintar();
  Recorrido.empezar();
};
