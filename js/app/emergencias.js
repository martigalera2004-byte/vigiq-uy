// Si pasa algo: comisaría más cercana y guía de robo.
'use strict';
// ---------- si pasa algo: comisaría más cercana y guía de robo ----------
let comisarias = null;
// Las comisarías de un destino. «r» dice de cuál es cada una; sin ella, del primero.
const tierraPuesto = (c) => (TIERRAS[c.r] ? c.r : Object.keys(TIERRAS)[0]), deTierra = (k) => comisarias.lista.filter((c) => tierraPuesto(c) === k);
const tel = (t, pre = '+598') => `tel:${pre}` + t.replace(/\D/g, '').replace(/^0(?=9)/, ''), verTel = (t) => t.replace(/^(\d{4})(\d{4})$/, '$1 $2').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');
const llamar = (t, texto, clase = 'gordo claro', pre) => el('a', { class: clase, href: t.length < 4 ? 'tel:' + t : tel(t, pre) }, texto);
async function pedirComisarias(callado) {
  try { comisarias ||= await fetch('data/comisarias.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('comisarías ' + r.status); return r.json(); }); } catch (e) { console.warn(e); cae('comisarias', 'No se ha podido cargar la lista de comisarías.', () => pedirComisarias(callado)); }
  if (panel === 'comisaria') pintar();
  acomodar();
}
function abrirComisaria() {
  if (guia) { guia = null; soltarPantalla(); }
  ubicar(); siguiendo = false; // pide la ubicación con el mismo toque
  abrirPanel('comisaria'); pedirComisarias();
}
function datosComisaria(c, d, i) {
  const n = nivel(zonaEn(c.lat, c.lon));
  return [el('p', {}, [c.sin ? 'Dirección: sin datos' : c.d || 'En el mapa', c.sin || d == null ? null : `a ${metros(d)}`, c.h === 1 ? 'abierta 24 horas' : c.h ? 'denuncias: ' + c.h : 'horario: sin datos'].filter(Boolean).join(' · ')),
    c.sin && el('p', { class: 'menor' }, 'Está en el pueblo, pero no sé en qué calle. Llama antes de ir.'), c.x && el('p', { class: 'menor' }, c.x),
    !c.sin && n >= 2 && el('p', { class: 'cerca' }, el('i', { n }), `Zona con aviso: ${NOMBRE[n].toLowerCase()}. ${n === 3 ? 'Ve en taxi hasta la puerta.' : momento === 'noche' ? 'De noche, mejor en taxi.' : 'Ve atento.'}`),
    el('div', { class: 'par' }, !c.sin && boton('Cómo ir', () => irA({ nombre: c.n, lat: c.lat, lon: c.lon, parada: true }), i ? 'gordo claro' : 'gordo'), llamar(c.t, `Llamar al ${verTel(c.t)}`, 'gordo claro', TIERRAS[tierraPuesto(c)].prefijo))];
}
// Al tocar una comisaría en el mapa.
function vistaPuesto() {
  const c = elegido.puesto;
  return [cabecera('policia', c.n, 'Comisaría de policía', quitarElegido), el('div', { class: 'bloque comisaria' }, datosComisaria(c)),
    el('p', { class: 'menor bloque' }, 'Teléfono y dirección: ', enlace(comisarias.fuentes[c.f], TIERRAS[tierraPuesto(c)].policia.nombre), `, consultado el ${fecha(comisarias.consultado)}. ${TIERRAS[tierraPuesto(c)].policia.situacion}Pueden cambiar.`)];
}
function vistaComisaria() {
  const cab = cabecera('policia', 'Comisaría más cercana'), emergencia = el('div', { class: 'par' }, botonesSos());
  if (!comisarias) return [cab, emergencia, reintento('comisarias') || el('p', { class: 'bloque' }, 'Cargando la lista…')];
  const lista = (la, lo) => deTierra(tierra).map((c) => ({ c, d: Rutas.metrosEntre([la, lo], [c.lat, c.lon]) })).sort((a, b) => a.d - b.d);
  let l = posicion && lista(posicion.lat, posicion.lon);
  const lejos = l && l[0].d > 1e5, aqui = l && !lejos;
  if (!aqui) { const m = mapa.getCenter(); l = lista(m.lat, m.lng); }
  const ficha = ({ c, d }, i) => el('div', { class: 'bloque comisaria' }, el('h3', {}, c.n), datosComisaria(c, d, i));
  return [cab, emergencia, pais().policia.otros && el('p', { class: 'bloque' }, rico(pais().policia.otros)),
    el('p', { class: 'bloque' }, aqui ? 'Las más cercanas a donde estás, en línea recta:' : lejos ? `Ahora no estás cerca de ninguna comisaría de ${pais().nombre}. Estas son las del centro del mapa:` : 'Aún no sé dónde estás. Estas son las más cercanas al centro del mapa:'),
    ...l.slice(0, verTodos ? 8 : 3).map(ficha), !verTodos && boton('Ver más', () => { verTodos = true; pintar(); }, 'enlace'),
    el('p', { class: 'menor bloque' }, rico(pais().policia.datos))];
}
function compartirGuia() {
  const url = location.origin + location.pathname + '#robo';
  if (navigator.share) navigator.share({ title: 'Me han robado: qué hacer en ' + pais().nombre, url }).catch(() => {});
  else copiar(url, () => { mensaje = 'Enlace copiado.'; pintar(); });
}
function vistaRobo() {
  const paso = (t, ...h) => el('li', {}, el('b', {}, t), ...h);
  return [cabecera('a-robo', 'Me han robado', `Qué hacer en ${pais().nombre}, por orden`),
    el('div', { class: 'par' }, botonesSos(), boton('Comisaría más cercana', abrirComisaria, 'gordo claro', 'policia')),
    el('ol', { class: 'bloque pasos-robo' },
      paso('Ponte a salvo.', el('p', {}, `No persigas a nadie. Entra en un sitio con gente. Si hay peligro o alguien herido, llama al ${sosTexto()}.`)),
      paso('Bloquea el móvil desde otro.', el('p', {}, el('b', {}, 'iPhone: '), 'entra en ', enlace('https://www.icloud.com/find', 'iCloud.com/find'), ', elige el iPhone y toca «Marcar como perdido». No te pide código de verificación.'),
        el('p', {}, 'No lo quites de Buscar ni dejes tu teléfono en el mensaje. ', enlace('https://support.apple.com/es-es/120837', 'Guía de Apple')),
        el('p', {}, el('b', {}, 'Android: '), enlace('https://android.com/lock', 'android.com/lock'), ', con tu número de teléfono, si lo tenías activado.')),
      paso('Llama a tu operador.', el('p', {}, 'Pide que bloqueen la línea y también el móvil, con su número IMEI.')),
      paso('Bloquea las tarjetas.', el('p', {}, 'Desde la app del banco en otro móvil, o por teléfono.')),
      paso('Pon la denuncia.', ...pais().policia.denuncia.map((t) => el('p', {}, rico(t)))),
      paso(pais().policia.papeles[0], el('p', {}, rico(pais().policia.papeles[1]))),
      paso('No te fíes de los mensajes.', el('p', {}, 'Apple nunca te escribe para decir que ha encontrado tu móvil. No des códigos ni contraseñas, y no vayas a buscarlo tú.'))),
    el('div', { class: 'bloque' }, el('h3', {}, 'Déjalo hecho antes de salir'), el('ul', { class: 'pasos-icono' },
      el('li', {}, 'Comprueba que tienes activados «Buscar mi iPhone» y «Protección en caso de robo».'),
      el('li', {}, 'Marca *#06# y apunta el IMEI en papel, con los teléfonos de tu operador y de tu banco.'),
      el('li', {}, 'Comprueba que recuerdas la contraseña de tu cuenta de Apple.'),
      el('li', {}, 'Envía esta guía a quien viaje contigo. Si te roban el móvil, no la tendrás a mano.'))),
    el('div', { class: 'par' }, boton('Enviar esta guía', compartirGuia, 'gordo claro')),
    el('p', { class: 'menor bloque' }, 'Fuentes consultadas el 28 dic 2026.')];
}
