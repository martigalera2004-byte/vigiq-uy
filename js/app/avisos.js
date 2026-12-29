// Avisos en el móvil, Atajos y versiones nuevas.
'use strict';
// ---------- avisos con la app cerrada ----------
// El móvil da su dirección de avisos y las zonas elegidas al servicio de la carpeta avisos/, que mira las noticias y avisa.
const SERVICIO = 'https://vigia-avisos.netlify.app/movil';
const REGIONES = Object.assign({}, ...Object.values(TIERRAS).map((t) => t.regiones)), TODA = Object.assign({}, ...Object.values(TIERRAS).map((t) => t.regionesLargas));
let avisa = { z: ['@montevideo', '@maldonado', '@rocha', '@mallorca'], si: false, falta: false }, suscrito = null, ocupado = '', zonasAbiertas = false, esperaZonas = null;
try { const a = JSON.parse(localStorage.getItem('avisos')); if (a && !a.k && Array.isArray(a.z)) avisa = { ...avisa, ...a }; } catch { /* navegación privada */ }
const guardarAvisa = () => { try { localStorage.setItem('avisos', JSON.stringify(avisa)); } catch { /* navegación privada */ } };
const puedeAvisar = 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
const a64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const de64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function servicio(datos) {
  const r = await fetch(SERVICIO, { signal: AbortSignal.timeout(15000), credentials: 'omit', ...(datos && { method: 'POST', body: JSON.stringify(datos) }) });
  if (!r.ok) throw Object.assign(new Error('servicio de avisos: ' + r.status), { status: r.status });
  return r.json();
}
const guardarMovil = () => { const s = suscrito.toJSON(); return servicio({ que: 'guardar', e: s.endpoint, p: s.keys.p256dh, a: s.keys.auth, z: avisa.z }); };
async function suscribir() {
  const reg = await navigator.serviceWorker.ready, { clave } = await servicio(), ya = await reg.pushManager.getSubscription();
  const misma = ya?.options?.applicationServerKey && a64(ya.options.applicationServerKey) === clave;
  if (ya && !misma) await ya.unsubscribe();
  suscrito = misma ? ya : await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: de64(clave) });
  await guardarMovil();
  if (avisa.e && avisa.e !== suscrito.endpoint) servicio({ que: 'borrar', e: avisa.e }).catch((x) => console.warn(x)); // la dirección vieja, para no avisar dos veces
  avisa.e = suscrito.endpoint; avisa.si = true; avisa.falta = false; guardarAvisa();
}
// Al abrir la app: si el móvil ha perdido los avisos o quedó algo sin guardar, se arregla solo.
async function mirarAvisos() {
  if (puedeAvisar && !ocupado) try {
    suscrito = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null;
    if (avisa.si && Notification.permission === 'granted' && navigator.onLine) { if (!suscrito) await suscribir(); else if (avisa.falta) await guardarZonas(); }
  } catch (e) { console.warn(e); }
  if (panel === 'avisos') pintar();
}
async function tarea(nombre, fn, fallo) {
  if (ocupado) return;
  ocupado = nombre; mensaje = ''; pintar();
  try { await fn(); } catch (e) { console.warn(e); mensaje = navigator.onLine ? fallo : 'No hay conexión. Prueba cuando tengas internet.'; }
  ocupado = ''; pintar();
}
const activarAvisos = () => {
  const permiso = Notification.requestPermission(); // el iPhone solo lo permite justo al tocar
  return tarea('activar', async () => {
    if ((await permiso) !== 'granted') { mensaje = `No has dado permiso. ${ANDROID ? 'En Android: toca el icono a la izquierda de la dirección, Permisos, y activa las notificaciones. Si abres Vigía desde su icono, están en Ajustes del móvil, Notificaciones.' : 'En el iPhone: Ajustes, Notificaciones, Vigía, y activa «Permitir notificaciones».'}`; return; }
    await suscribir();
  }, 'No se han podido activar los avisos. Prueba otra vez en un rato.');
};
const probarAviso = () => tarea('probar', async () => {
  let r;
  try { r = await servicio({ que: 'probar', e: suscrito.endpoint }); } catch (e) { if (e.status !== 404) throw e; await guardarMovil(); r = await servicio({ que: 'probar', e: suscrito.endpoint }); }
  mensaje = r.ok ? 'Aviso de prueba enviado. Te llega en unos segundos.' : 'El móvil no ha aceptado el aviso. Apágalos y actívalos otra vez.';
}, 'No se ha podido enviar la prueba. Prueba otra vez en un rato.');
const apagarAvisos = () => tarea('apagar', async () => {
  const e = suscrito?.endpoint;
  avisa.si = false; delete avisa.e; guardarAvisa();
  await suscrito?.unsubscribe(); suscrito = null; mensaje = 'Avisos apagados en este móvil.';
  if (e) await servicio({ que: 'borrar', e }).catch((x) => console.warn(x)); // si falla, se borra solo al primer aviso que no llegue
}, 'No se han podido apagar. Prueba otra vez.');
async function guardarZonas() {
  avisa.falta = true; guardarAvisa();
  if (!avisa.z.length) return;
  const z = avisa.z.join('|');
  try { await guardarMovil(); if (z === avisa.z.join('|')) avisa.falta = false; } catch (e) { console.warn(e); }
  guardarAvisa();
  if (panel === 'avisos') pintar();
}
function elegirZona(k, si) {
  avisa.z = avisa.z.filter((x) => x !== k); if (si) avisa.z.push(k);
  if (avisa.si && suscrito) { avisa.falta = true; clearTimeout(esperaZonas); esperaZonas = setTimeout(guardarZonas, 900); }
  guardarAvisa(); mensaje = ''; pintar();
}
const casilla = (k, t, dentroDe) => el('label', { class: 'casilla' }, el('input', { type: 'checkbox', checked: avisa.z.includes(k) || avisa.z.includes(dentroDe), disabled: avisa.z.includes(dentroDe), onchange: (e) => elegirZona(k, e.target.checked) }), el('span', {}, t));
function vistaAvisos() {
  const cab = cabecera('campana', 'Avisos en el móvil', 'Aunque la app esté cerrada');
  if (!puedeAvisar) return [cab, el('p', { class: 'bloque' }, ANDROID ? 'Este navegador no permite avisos de webs. Prueba con Chrome.' : instalada ? 'Este móvil no permite avisos de webs. En el iPhone hace falta iOS 16.4 o posterior.' : 'Primero pon el icono en la pantalla de inicio y abre Vigía desde ahí. En Safari el iPhone no deja recibir avisos.'), !instalada && !ANDROID && el('div', { class: 'par' }, boton('Cómo poner el icono', () => abrirPanel('sinred'), 'gordo', 'bajar'))];
  const hecho = !!(avisa.si && suscrito), b = (t, fn, nombre, clase = 'gordo') => el('button', { type: 'button', class: clase, disabled: !!ocupado || !avisa.z.length, onclick: fn }, ocupado === nombre ? 'Un momento…' : t);
  return [cab,
    el('p', { class: 'bloque' }, hecho ? 'Activados. Te avisa cuando la prensa publica un robo o un suceso en tus zonas.' : 'Te llega un aviso cuando la prensa publica un robo o un suceso en las zonas que elijas.'),
    el('div', { class: 'par' }, hecho ? b('Probar aviso', probarAviso, 'probar', 'gordo claro') : b('Activar avisos', activarAvisos, 'activar')),
    el('div', { class: 'bloque' }, el('h3', {}, 'Tus zonas'), Object.entries(TODA).map(([r, t]) => casilla('@' + r, t)),
      el('details', { open: zonasAbiertas, ontoggle: (e) => { zonasAbiertas = e.target.open; } }, el('summary', {}, 'Elegir barrios y pueblos'),
        Object.entries(REGIONES).map(([r, t]) => [el('h3', {}, t), zonas.filter((z) => z.properties.region === r && z.properties.nombre !== 'Palma (otras zonas)').map((z) => z.properties.nombre).sort((x, y) => x.localeCompare(y, 'es')).map((n) => casilla(n, n, '@' + r))])),
      !avisa.z.length ? el('p', { class: 'menor' }, 'Elige al menos una zona.') : hecho && el('p', { class: 'menor' }, avisa.falta ? 'Guardando… Sin conexión se guarda la próxima vez que abras la app.' : 'Zonas guardadas.')),
    el('p', { class: 'menor bloque' }, 'No son avisos en directo: una noticia puede tardar horas en salir, y muchas no salen nunca. El aviso no sabe dónde estás.'),
    hecho && el('button', { type: 'button', class: 'enlace', disabled: !!ocupado, onclick: apagarAvisos }, 'Apagar los avisos')];
}

// ---------- Atajos del iPhone: aviso al llegar a una zona ----------
const copiar = (texto, bien) => (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject(new Error('sin portapapeles'))).then(bien).catch(() => { mensaje = 'No se ha podido copiar. Prueba otra vez.'; pintar(); });
const radio = (z) => { // círculo de la misma superficie que la zona
  const m2 = anillos(z.geometry).reduce((s, p) => s + Math.abs(p[0].reduce((a, [x, y], i, r) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2) * 110950 * 111320 * Math.cos(z.centro[0] * Math.PI / 180), 0);
  return Math.max(100, Math.round(Math.sqrt(m2 / Math.PI) / 100) * 100);
};
const DEPARTAMENTO = Object.assign({}, ...Object.values(TIERRAS).map((t) => t.donde));
function vistaAtajos() {
  const peor = (z) => Math.max(z.properties.dia, z.properties.noche), de = posicion && tierraDe(posicion.lat, posicion.lon) === tierra ? [posicion.lat, posicion.lon] : pais().centro;
  const l = zonas.filter((z) => z.tierra === tierra && peor(z) >= 2).map((z) => ({ z, d: Rutas.metrosEntre(de, z.centro) })).sort((a, b) => a.d - b.d), v = verTodos ? l : l.slice(0, 8);
  const ficha = ({ z }) => {
    const n = z.properties.nombre, soloNoche = z.properties.dia < 2, corto = n.split(', ')[0].replace(/ \(.*/, ''), texto = `${corto}: ${NOMBRE[peor(z)].toLowerCase()}${soloNoche ? ' de noche' : ''}. ${recomienda(z, soloNoche ? 'noche' : z.properties.noche >= z.properties.dia ? 'noche' : 'dia')}`;
    return el('details', { class: 'zona-atajo' }, el('summary', {}, el('span', {}, el('i', { n: peor(z) }), n, soloNoche && el('span', { class: 'menor' }, ' · de noche'))),
      el('p', {}, 'Ubicación: ', el('b', {}, `${corto}, ${DEPARTAMENTO[z.properties.region]}`)), el('p', {}, 'Tamaño del círculo: ', el('b', {}, `unos ${metros(radio(z))}`), ' desde el centro'),
      soloNoche && el('p', {}, 'Horario: ', el('b', {}, 'de 20:00 a 6:00')), el('p', {}, 'Texto: ', el('b', {}, `«${texto}»`)),
      el('div', { class: 'dos' }, el('button', { type: 'button', class: 'billete', onclick: (e) => copiar(`${corto}, ${DEPARTAMENTO[z.properties.region]}`, () => { e.target.textContent = 'Copiada'; }) }, 'Copiar ubicación'), el('button', { type: 'button', class: 'billete', onclick: (e) => copiar(texto, () => { e.target.textContent = 'Copiado'; }) }, 'Copiar texto')));
  };
  return [cabecera('atajo', 'Aviso al llegar a una zona', 'Funciona con la app cerrada'),
    el('p', { class: 'bloque' }, 'Una web no puede seguirte con el móvil guardado, pero la app Atajos del iPhone sí. Se prepara una vez por zona, a mano. Con 3 o 4 zonas basta.'),
    el('div', { class: 'bloque' }, el('h3', {}, 'Cómo se hace'), el('ol', { class: 'pasos-icono' },
      el('li', {}, 'Abre ', el('b', {}, 'Atajos'), ' y toca ', el('b', {}, 'Automatización'), '. Si ya tienes alguna, toca +.'), el('li', {}, 'Elige ', el('b', {}, 'Llegar'), '.'),
      el('li', {}, 'En la ubicación, busca la de la lista de abajo. Mira que caiga en su sitio y arrastra el círculo azul hasta el tamaño que pone.'), el('li', {}, 'Si pone horario, elige ese intervalo de tiempo.'),
      el('li', {}, 'Elige ', el('b', {}, 'Ejecutar inmediatamente'), ' (o apaga «Solicitar confirmación») y toca Siguiente.'), el('li', {}, 'Añade la acción ', el('b', {}, 'Mostrar notificación'), ', y pega el texto.'), el('li', {}, 'Si quieres que vibre, busca también la acción ', el('b', {}, 'Vibrar dispositivo'), ' y añádela. Pruébala con el móvil bloqueado antes de fiarte.')),
      el('p', { class: 'menor' }, 'Los nombres pueden cambiar un poco según tu versión de iOS. ', enlace('https://support.apple.com/es-es/guide/shortcuts/apdfbdbd7123/ios', 'Guía de Apple'))),
    el('div', { class: 'bloque' }, el('h3', {}, posicion ? 'Zonas con aviso, por cercanía' : 'Zonas con aviso, desde ' + pais().deCentro), v.map(ficha), l.length > v.length && boton(`Ver las ${l.length}`, () => { verTodos = true; pintar(); }, 'enlace')),
    el('p', { class: 'menor bloque' }, 'El círculo no sigue la forma exacta del barrio, y a veces el iPhone avisa tarde o no avisa. Es una ayuda: mira el mapa antes de salir.')];
}

// Abrir la app desde un aviso o un enlace: «#noticias», «#noticia=enlace», «#robo» o «#comisaria».
function irAviso(hash) {
  const directo = { '#robo': 'robo', '#comisaria': 'comisaria' }[hash];
  if (hash === '#sos') { history.replaceState(null, '', location.pathname + location.search); return abrirSos(); }
  if (directo && !guia) { history.replaceState(null, '', location.pathname + location.search); abrirPanel(directo); if (directo === 'comisaria') pedirComisarias(); return; }
  if (/^#v(iaje)?=/.test(hash || '')) { history.replaceState(null, '', location.pathname + location.search); if (!guia) recibirViaje(hash); return; } // la dirección no se queda con el itinerario
  const m = /#noticia(?:s|=(.+))$/.exec(hash || '');
  if (!m) return;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (guia) return; // si te está guiando, no se cambia la pantalla
  let url = '';
  try { url = decodeURIComponent(m[1] || ''); } catch { /* enlace cortado */ }
  pedirNoticias().then(() => {
    pintarAvisos();
    const n = noticias.find((x) => x.url === url), a = n && avisos.find((x) => x.url === url);
    document.querySelector('dialog[open]')?.close();
    if (a) { panel = null; mensaje = ''; siguiendo = false; elegido = { aviso: a }; abrirHoja(); pintar(); encuadrar([[a.lat, a.lon]], 16); } else abrirPanel('noticias');
  });
}
navigator.serviceWorker?.addEventListener('message', (e) => { if (typeof e.data?.ir === 'string') irAviso(e.data.ir); });
addEventListener('hashchange', () => irAviso(location.hash));

// La app se guarda sola. Una versión nueva se pone al abrir; si estás usándola, se ofrece y decides tú.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, habia = !!sw.controller;
  let nueva = null, recargando = false;
  const activar = () => nueva?.postMessage('activar');
  const llega = (w) => {
    nueva = w;
    if (performance.now() < 6000 && !destino && !elegido && !guia && !panel && !document.querySelector('dialog[open]') && $('buscador').hidden) activar();
    else $('nueva').hidden = false;
  };
  $('nueva').onclick = activar;
  sw.addEventListener('controllerchange', () => { if (habia && !recargando) { recargando = true; location.reload(); } });
  // La primera vez, lo de Mallorca o los restaurantes se ha pedido antes de que hubiera quien lo guardara: se pide otra vez para tenerlo sin conexión.
  if (!habia) sw.addEventListener('controllerchange', () => { for (const x of performance.getEntriesByType('resource')) if (/\/data\/(red|transporte|trazos|locales|fichas|contacto)-\w+\.json/.test(x.name)) fetch(x.name).catch(() => {}); }, { once: true });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    if (reg.waiting && habia) llega(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && habia) llega(w); if (w.state === 'activated') mirarGuardado(); });
    });
    let ultima = Date.now();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > 3600000) { ultima = Date.now(); reg.update().catch(() => {}); } });
  }).catch((e) => console.warn(e));
}
