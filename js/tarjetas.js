// Coger una tarjeta con el dedo y soltarla en otro sitio, como en un tablero.
// Se coge manteniéndola pulsada, o al momento desde el asa. Mientras tanto, el tablero ocupa toda la pantalla.
const Tarjetas = (() => {
  'use strict';
  const PULSAR = 330, MARGEN = 8, BORDE = 84;
  let o = null, espera = null, g = null;
  const nodo = (clase, texto, tag = 'div') => { const n = document.createElement(tag); n.className = clase; if (texto) n.textContent = texto; return n; };
  const olvidar = () => { if (espera) clearTimeout(espera.reloj); espera = null; };
  const cuerpo = (n, t, s) => { n.replaceChildren(nodo('', t, 'b'), nodo('menor', s, 'span')); };

  function apuntar(e, x, y, raton) {
    olvidar();
    const li = e.target.closest?.('[data-tarjeta]');
    if (g || !li || e.target.closest('[data-quieto]')) return;
    espera = { q: +li.dataset.tarjeta, x, y, asa: !!e.target.closest('.mango'), raton };
    if (!raton) espera.reloj = setTimeout(levantar, PULSAR);
  }
  // o.datos(q): {titulo, nombre, detalle, sitio, filas: [{t, s, dia}], en(g)}. «sitio» es cuántas filas quedan por encima.
  function levantar() {
    const { q, x, y } = espera, d = o.datos(q);
    olvidar();
    if (!d) return;
    o.alCoger?.();
    const caja = nodo('tablero'), lista = nodo('tablero-lista', '', 'ol'), hueco = nodo('hueco', '', 'li'), vuela = nodo('vuela');
    caja.setAttribute('aria-hidden', 'true');
    const filas = d.filas.map((f) => { const li = nodo(f.dia ? 'dia' : 'carta', '', 'li'); cuerpo(li, f.t, f.s); return li; });
    lista.append(...filas); lista.insertBefore(hueco, filas[d.sitio] || null);
    cuerpo(hueco, '', d.en(d.sitio)); cuerpo(vuela, d.nombre, d.detalle);
    caja.append(nodo('tablero-techo', d.titulo, 'p'), lista, vuela);
    document.body.append(caja);
    g = { q, d, caja, lista, hueco, vuela, filas, i: d.sitio, x, y, y0: y, lejos: 0, desvio: 0 };
    // El hueco nace debajo del dedo si cabe; lo que falte se corrige poco a poco al moverlo.
    const centro = () => { const r = hueco.getBoundingClientRect(); return r.top + r.height / 2; };
    const falta = y - centro(), sobra = lista.clientHeight - lista.scrollHeight;
    if (falta > 0) lista.style.paddingTop = parseFloat(getComputedStyle(lista).paddingTop) + Math.max(0, Math.min(falta, lista.getBoundingClientRect().bottom - 24 - lista.lastElementChild.getBoundingClientRect().bottom)) + 'px';
    else if (sobra < 0) lista.scrollTop = -falta;
    g.desvio = y - centro();
    pintarla(); g.cuadro = requestAnimationFrame(rodar);
  }
  function pintarla() {
    g.vuela.style.transform = `translate(0,${g.y}px) translateY(-50%) rotate(-1.5deg)`;
    g.filas.forEach((f) => f.classList.remove('sobre'));
    g.filas.slice(0, g.i).findLast((f) => f.classList.contains('dia'))?.classList.add('sobre');
  }
  function colocar() {
    const y = g.y - g.desvio * Math.max(0, 1 - g.lejos / 140);
    const i = Math.max(1, g.filas.filter((f) => { const r = f.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length);
    if (i !== g.i) { g.i = i; g.lista.insertBefore(g.hueco, g.filas[i] || null); const t = g.d.en(i); g.hueco.lastChild.textContent = t; g.vuela.lastChild.textContent = t + (g.d.con || ''); }
    pintarla();
  }
  // Cerca de los bordes, la lista corre sola.
  function rodar() {
    if (!g) return;
    const r = g.lista.getBoundingClientRect(), v = g.lejos < 12 ? 0 : g.y < r.top + BORDE ? -(r.top + BORDE - g.y) : g.y > r.bottom - BORDE ? g.y - (r.bottom - BORDE) : 0;
    if (v) { const antes = g.lista.scrollTop; g.lista.scrollTop += Math.max(-14, Math.min(14, v / 6)); if (g.lista.scrollTop !== antes) colocar(); }
    g.cuadro = requestAnimationFrame(rodar);
  }
  function mover(e, x, y) {
    if (g) { if (e.cancelable) e.preventDefault(); g.lejos = Math.max(g.lejos, Math.abs(y - g.y0)); g.y = y; if (g.lejos > 6) colocar(); return; }
    if (!espera || Math.hypot(x - espera.x, y - espera.y) < (espera.asa ? 4 : MARGEN)) return;
    if (!espera.asa && !espera.raton) return olvidar(); // es un desplazamiento normal
    levantar(); if (g) mover(e, x, y);
  }
  function acabar(vale) {
    olvidar();
    if (!g) return false;
    const { q, d, i, caja, cuadro } = g;
    cancelAnimationFrame(cuadro); g = null; caja.remove();
    if (vale && i !== d.sitio) o.soltar(q, i); else o.alDejar?.();
    return true;
  }
  function montar(cont, opciones) {
    o = opciones;
    cont.addEventListener('touchstart', (e) => { if (e.touches.length > 1) { olvidar(); return; } apuntar(e, e.touches[0].clientX, e.touches[0].clientY, false); }, { passive: true });
    document.addEventListener('touchmove', (e) => mover(e, e.touches[0].clientX, e.touches[0].clientY), { passive: false });
    document.addEventListener('touchend', (e) => { if (acabar(true) && e.cancelable) e.preventDefault(); }, { passive: false });
    document.addEventListener('touchcancel', () => acabar(false));
    cont.addEventListener('contextmenu', (e) => { if (g || espera) e.preventDefault(); });
    cont.addEventListener('mousedown', (e) => { if (!e.button) apuntar(e, e.clientX, e.clientY, true); });
    document.addEventListener('mousemove', (e) => { if (g || espera?.raton) mover(e, e.clientX, e.clientY); });
    document.addEventListener('mouseup', () => {
      if (!acabar(true)) return;
      const no = (c) => { c.stopPropagation(); c.preventDefault(); }; // el clic que viene detrás no cuenta
      document.addEventListener('click', no, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', no, true));
    });
    document.addEventListener('keydown', (e) => { if (g && e.key === 'Escape') acabar(false); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) acabar(false); });
  }
  return { montar, get activa() { return !!g; } };
})();
