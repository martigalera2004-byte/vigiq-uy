// La guía del principio: 6 pasos sobre la pantalla real. Se repite desde «Más». Al acabar abre «Déjalo listo», con 4 cosas opcionales.
// Quien vio una guía anterior ve una sola vez «Qué ha cambiado». Al rehacer la guía, se sube VERSION y se reescribe NUEVO.
window.Recorrido = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const VERSION = '2';
  const color = (n, t) => `<li><i data-n="${n}"></i><span>${t}</span></li>`;
  const cosa = (n, t) => `<li>${ic(n)}<span>${t}</span></li>`;
  // Textos fijos, sin datos de fuera. «en» es lo que se ilumina («mapa» es el hueco libre del mapa) y «ir», la pestaña donde está.
  const PASOS = [
    { en: 'mapa', t: 'Qué es Vigía', h: '<p>Un mapa que te dice qué zonas conviene evitar y por dónde rodearlas. No lo sabe todo: fíate también de lo que ves.</p>' },
    { en: 'mapa', t: 'Qué dicen los colores', h: `<ul class="leyenda dos">${color(3, 'Evitar')}${color(2, 'Mucha precaución')}${color(1, 'Atención')}${color('bien', 'Buena fama')}${color('gen', 'Sin alertas oficiales')}${color(0, 'Sin avisos destacados')}</ul><p>Sin color es «sin datos». Ningún color quiere decir «segura».</p>` },
    { en: '.busca', t: 'Busca a dónde vas', h: '<p>Te digo cómo es la zona y te dibujo un camino que rodea las malas cuando se puede.</p>' },
    { en: '[data-pestana=explorar],[data-pestana=viaje]', t: 'Explorar y Mi viaje', h: '<p>En Explorar, qué hacer y dónde comer cerca. En Mi viaje, los sitios a los que vas y tus días.</p>' },
    { ir: 'viaje', en: '#contenido .gordo', t: 'Mi estancia', h: '<p>Guarda aquí dónde duermes. De noche, con un toque, te digo cómo volver. Se queda solo en tu móvil.</p>' },
    { en: '.sos', t: 'En peligro, toca SOS', h: '<p>Llamas a emergencias y tienes a mano la comisaría más cercana y qué hacer si te roban.</p>' },
  ];
  const NUEVO = { t: 'Qué ha cambiado', h: `<ul class="leyenda">${cosa('menu', 'Todo está en 4 pestañas, abajo.')}${cosa('zona', 'Cada color lleva su dibujo. Ninguno quiere decir «segura».')}${cosa('capas', 'Día, noche y qué ves en el mapa, en «Capas».')}${cosa('telefono', 'SOS tiene la llamada grande, arriba.')}${cosa('pie', 'En «Cómo te mueves» eliges a pie, bus, coche o bici.')}</ul><p>Lo que tenías guardado sigue igual.</p>` };
  const d = $('recorrido'), foco = $('recorrido-foco'), ficha = $('recorrido-ficha');
  let n = 0; // -1: «Qué ha cambiado»

  function hueco(en, alto) {
    if (en === 'mapa') {
      const debajo = (e) => document.querySelector(e).getBoundingClientRect().bottom + 10, cabe = (y) => innerHeight - alto - 34 - y >= 90, arriba = [debajo('.mandos'), debajo('.busca')].find(cabe);
      if (arriba === undefined) return null; // en pantallas muy bajas no queda mapa que enseñar
      return { left: 10, top: arriba, right: innerWidth - 10, bottom: innerHeight - alto - 34 };
    }
    const l = [...document.querySelectorAll(en)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.bottom > 0 && r.top < innerHeight), de = (f, k) => f(...l.map((r) => r[k]));
    return l.length ? { left: de(Math.min, 'left') - 5, top: de(Math.min, 'top') - 5, right: de(Math.max, 'right') + 5, bottom: de(Math.max, 'bottom') + 5 } : null;
  }
  function colocar() {
    if (!d.open) return;
    const alto = ficha.offsetHeight, en = PASOS[n]?.en, r = en && hueco(en, alto), alto2 = innerHeight;
    foco.hidden = !r;
    d.classList.toggle('sin-foco', !r);
    let y = (alto2 - alto) / 2;
    if (r) {
      Object.assign(foco.style, { left: r.left + 'px', top: r.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px' });
      y = en === 'mapa' ? alto2 - alto - 18 : (r.top + r.bottom) / 2 < alto2 / 2 ? r.bottom + 14 : r.top - alto - 14;
    }
    ficha.style.top = Math.max(12, Math.min(y, alto2 - alto - 12)) + 'px';
  }
  function poner(i) {
    n = i;
    const p = PASOS[n] || NUEVO, ultimo = n === PASOS.length - 1, ir = p.ir || 'mapa';
    if (n >= 0 && (pestana() !== ir || (ir === 'mapa' && panel))) irAPestana(ir);
    $('recorrido-titulo').textContent = p.t;
    $('recorrido-texto').innerHTML = p.h;
    $('recorrido-cuenta').textContent = `${n + 1} de ${PASOS.length}`;
    $('recorrido-atras').textContent = n < 0 ? 'Ver la guía' : 'Atrás';
    $('recorrido-atras').hidden = n === 0;
    $('recorrido-sigue').textContent = n < 0 || ultimo ? 'Entendido' : 'Siguiente';
    $('recorrido-cuenta').parentNode.hidden = n < 0;
    ficha.scrollTop = 0;
    colocar(); setTimeout(colocar, 350); // otra vez cuando la pantalla de debajo se ha colocado
    $('recorrido-titulo').focus({ preventScroll: true });
  }
  // Saltarla o cerrarla deja en el mapa; terminarla abre lo opcional.
  let fin = false;
  $('recorrido-atras').onclick = () => poner(n < 0 ? 0 : n - 1);
  $('recorrido-sigue').onclick = () => { if (n >= 0 && n < PASOS.length - 1) return poner(n + 1); fin = n >= 0; d.close(); };
  $('recorrido-fuera').onclick = () => d.close();
  d.addEventListener('close', () => {
    try { localStorage.setItem('recorrido', VERSION); } catch { /* navegación privada */ }
    if (fin) abrirListo(); else if (panel && n >= 0) irAPestana('mapa');
    fin = false;
  });
  addEventListener('resize', colocar);
  document.fonts?.ready.then(colocar);

  const empezar = (i = 0) => { if (!d.open) d.showModal(); poner(i); };
  return {
    empezar,
    // Al abrir la app: la guía si es la primera vez, o lo nuevo si se vio una anterior.
    alAbrir() { let v = VERSION; try { v = localStorage.getItem('recorrido'); } catch { /* navegación privada */ } if (v !== VERSION) empezar(v ? -1 : 0); },
  };
})();
