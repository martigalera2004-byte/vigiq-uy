// Recorrido por la app: sale la primera vez y se repite desde el botón «?».
// Ilumina cada parte de la pantalla real, así que si un botón cambia de sitio el recorrido lo sigue.
window.Recorrido = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const color = (n, t) => `<li><i data-n="${n}"></i><span>${t}</span></li>`;
  const gota = (k, t) => `<li><span class="gota" data-k="${k}">${ic('a-' + k)}</span><span>${t}</span></li>`;
  const mando = (n, t) => `<li>${ic(n)}<span>${t}</span></li>`;
  // Textos fijos, sin datos de fuera. «en» es lo que se ilumina; «mapa» es el hueco libre del mapa.
  const PASOS = [
    { t: 'Así funciona Vigía', h: '<p>Te dice qué zonas conviene evitar y por dónde rodearlas. Te lo enseño en un minuto.</p>' },
    { en: 'mapa', t: 'El color es la fama de la zona', h: `<ul class="leyenda dos">${color(3, 'Evitar')}${color(2, 'Mucha precaución')}${color(1, 'Atención')}${color('bien', 'Buena fama')}${color('gen', 'Sin alertas oficiales')}${color(0, 'Sin avisos destacados')}</ul><p>Sin color es que no tengo datos. Ningún color quiere decir «segura».</p>` },
    { en: 'mapa', t: 'Los dibujos se pueden tocar', h: `<ul class="leyenda dos">${gota('disparos', 'Disparos o muertes')}${gota('robo', 'Robos')}${gota('queja', 'Quejas de vecinos')}<li><span class="sitio policia">${ic('policia')}</span><span>Comisaría</span></li></ul><p>De lejos son puntitos; al acercar el mapa salen los dibujos y los nombres. En las alertas verás la fecha y el enlace a la noticia.</p>` },
    { en: '.busca', t: 'Busca a dónde vas', h: '<p>Te digo cómo es la zona y te dibujo un camino que rodea las zonas malas cuando se puede.</p>' },
    { en: 'ubicar', t: 'Mira dónde estás', h: '<p>Toca la flecha y da permiso. Con la app abierta, te sale en pantalla si tienes cerca una zona naranja o roja.</p>' },
    { en: '.mandos', t: 'Cambia lo que ves', h: `<ul class="leyenda">${mando('capas', 'Capas: qué dibujos ves')}${mando('sol', 'Día o noche: de noche hay más avisos')}${mando('info', 'Ayuda, y volver a ver esto')}</ul>` },
    { en: 'abrir-menu', t: 'Lo demás está en el menú', h: '<p>La comisaría más cercana, qué hacer si te roban, transporte, taxis, avisos en el móvil y cómo usarla sin conexión.</p>' },
    { en: '.sos', t: () => { const n = document.querySelector('.sos').textContent; return n === 'SOS' ? 'En peligro, toca SOS' : `En peligro, llama al ${n}`; }, h: '<p>Este botón es para llamar a emergencias. Vigía ayuda a decidir, pero no lo sabe todo: fíate también de lo que ves.</p>' },
  ];
  const d = $('recorrido'), foco = $('recorrido-foco'), ficha = $('recorrido-ficha');
  let n = 0;

  function hueco(en, alto) {
    if (en === 'mapa') {
      const arriba = document.querySelector('.mandos').getBoundingClientRect().bottom + 10;
      if (innerHeight - alto - 34 - arriba < 90) return null; // en pantallas muy bajas no queda mapa que enseñar
      return { left: 10, top: arriba, right: innerWidth - 10, bottom: innerHeight - alto - 34 };
    }
    const r = (en[0] === '.' ? document.querySelector(en) : $(en))?.getBoundingClientRect();
    return r && r.width && r.bottom > 0 && r.top < innerHeight ? { left: r.left - 5, top: r.top - 5, right: r.right + 5, bottom: r.bottom + 5 } : null;
  }
  function colocar() {
    if (!d.open) return;
    const alto = ficha.offsetHeight, r = PASOS[n].en && hueco(PASOS[n].en, alto), alto2 = innerHeight;
    foco.hidden = !r;
    d.classList.toggle('sin-foco', !r);
    let y = (alto2 - alto) / 2;
    if (r) {
      Object.assign(foco.style, { left: r.left + 'px', top: r.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px' });
      y = PASOS[n].en === 'mapa' ? alto2 - alto - 18 : (r.top + r.bottom) / 2 < alto2 / 2 ? r.bottom + 14 : r.top - alto - 14;
    }
    ficha.style.top = Math.max(12, Math.min(y, alto2 - alto - 12)) + 'px';
  }
  function poner(i) {
    n = i;
    const p = PASOS[n], ultimo = n === PASOS.length - 1;
    $('recorrido-titulo').textContent = typeof p.t === 'function' ? p.t() : p.t;
    $('recorrido-texto').innerHTML = p.h;
    $('recorrido-cuenta').textContent = n ? `${n} de ${PASOS.length - 1}` : '';
    $('recorrido-atras').textContent = n ? 'Atrás' : 'Ahora no';
    $('recorrido-sigue').textContent = !n ? 'Empezar' : ultimo ? 'Entendido' : 'Siguiente';
    $('recorrido-fuera').hidden = ultimo;
    $('recorrido-cuenta').parentNode.hidden = !n;
    ficha.scrollTop = 0;
    colocar();
    $('recorrido-titulo').focus({ preventScroll: true });
  }
  const apuntar = () => { try { localStorage.setItem('recorrido', 'visto'); } catch { /* navegación privada */ } };
  const cerrar = () => { apuntar(); d.close(); };
  $('recorrido-atras').onclick = () => (n ? poner(n - 1) : cerrar());
  $('recorrido-sigue').onclick = () => (n < PASOS.length - 1 ? poner(n + 1) : cerrar());
  $('recorrido-fuera').onclick = cerrar;
  d.addEventListener('close', apuntar);
  addEventListener('resize', colocar);
  document.fonts?.ready.then(colocar);

  return {
    visto() { try { return localStorage.getItem('recorrido') === 'visto'; } catch { return true; } },
    empezar(i = 0) { if (!d.open) d.showModal(); poner(i); },
  };
})();
