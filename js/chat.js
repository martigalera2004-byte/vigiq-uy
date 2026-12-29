// Preguntas a Claude (Haiku). El servicio de Netlify pasa la conversación; las consultas las hace la app aquí, con sus datos.
// La conversación vive solo en memoria: al cerrar la app se pierde.
const Chat = (() => {
  const SERVICIO = 'https://vigia-avisos.netlify.app/', MAX_PREGUNTAS = 8, MAX_VUELTAS = 8;
  const HACE = { zona: 'Mirando qué se sabe de la zona', como_ir: 'Calculando cómo ir', salidas: 'Mirando las próximas salidas', buscar_cerca: 'Buscando cerca', sitios: 'Buscando sitios', comprobar: 'Mirando mis ideas en el mapa', noticias: 'Leyendo las noticias', emergencia: 'Buscando la comisaría más cercana' };
  const FALLOS = {
    red: 'No me llega internet, y sin conexión no puedo contestar. El mapa, las rutas y los horarios guardados sí funcionan.',
    tope: 'Hoy ya se han gastado las preguntas gratis. Mañana vuelvo. Mientras tanto, todo lo demás de la app funciona igual.',
    prisa: 'Me han llegado muchas preguntas seguidas. Espera un minuto y prueba otra vez.',
    ia: 'Ahora mismo no puedo contestar. Prueba otra vez en un rato.',
    refusal: 'A eso no puedo contestar. Pregúntamelo de otra forma.',
  };
  let app, d, log, campo, mensajes = [], ocupado = false, corte = null;
  const enlaces = new Set(['https://www.exteriores.gob.es/es/ServiciosAlCiudadano/Paginas/Detalle-recomendaciones-de-viaje.aspx?trc=Uruguay']);

  // Texto del modelo → nodos. Nunca como HTML, y solo se puede tocar un enlace que haya salido de los datos de la app.
  function linea(t) {
    return t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s]+?\)(?!\))|https?:\/\/[^\s)]+)/).filter(Boolean).map((x) => {
      const n = /^\*\*(.+)\*\*$/.exec(x), l = /^\[(.+?)\]\((.+)\)$/.exec(x), u = l ? l[2] : /^https?:/.test(x) ? x.replace(/[.,;]$/, '') : null;
      if (n) return app.el('b', {}, linea(n[1]));
      if (u) return enlaces.has(u) ? app.el('a', { href: u, target: '_blank', rel: 'noopener' }, l ? l[1] : 'enlace') : l ? l[1] : '';
      return x;
    });
  }
  function parrafos(t) {
    const r = [];
    let ul = null;
    for (const f of t.trim().split('\n')) {
      const p = /^\s*(?:[-•*]|\d+[.)])\s+(.*)/.exec(f), s = f.replace(/^#+\s*/, '').trim();
      if (p) { if (!ul) r.push(ul = app.el('ul')); ul.append(app.el('li', {}, linea(p[1]))); } else { ul = null; if (s) r.push(app.el('p', {}, linea(s))); }
    }
    return r;
  }
  function poner(quien, ...h) {
    const b = app.el('div', { class: 'dicho ' + quien }, h);
    log.append(b); log.scrollTop = log.scrollHeight;
    return b;
  }
  const botones = (l) => l.length > 0 && app.el('div', { class: 'dicho-botones' }, l.map(([t, fn, href]) => href ? app.el('a', { href }, t) : app.el('button', { type: 'button', onclick: () => { d.close(); fn(); } }, t)));

  // Los botones de lo que nombra la respuesta, en su orden; los demás, después.
  const deQueHabla = (t, l) => { const en = (a) => { const i = t.indexOf(a[0]); return i < 0 ? 1e6 : i; }; return l.map((a, i) => [en(a), i, a]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]); };
  async function servicio(ruta, cuerpo) {
    let r;
    corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 58000);
    try { r = await fetch(SERVICIO + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: corte.signal }); } catch { throw new Error(navigator.onLine ? 'ia' : 'red'); } finally { clearTimeout(reloj); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(FALLOS[j.error] ? j.error : r.status === 429 ? 'prisa' : 'ia');
    return j;
  }
  const pedir = () => servicio('chat', { mensajes });
  const fallo = (e, si) => (['red', 'tope', 'prisa'].includes(e.message) ? { red: 'Sin internet no puedo pedírselo a Claude. Lo que ya está guardado sí funciona.', tope: 'Hoy ya se han gastado las peticiones gratis a Claude. Mañana puedes seguir.' }[e.message] || FALLOS[e.message] : si);
  // Para no mandar una conversación cada vez más larga: se quedan las últimas preguntas, solo con lo que se dijo.
  function recortar() {
    const es = (m) => m.role === 'user' && m.content[0].type === 'text', i = mensajes.map((m, k) => (es(m) ? k : -1)).filter((k) => k >= 0);
    if (i.length < MAX_PREGUNTAS && JSON.stringify(mensajes).length < 30000) return;
    mensajes = mensajes.slice(i[Math.max(0, i.length - 3)]).filter((m) => es(m) || m.role === 'assistant').map((m) => ({ role: m.role, content: m.content.filter((b) => b.type === 'text').map((b) => ({ type: 'text', text: b.text })) })).filter((m) => m.content.length);
  }

  async function preguntar(t) {
    t = t.trim().slice(0, 500);
    if (!t || ocupado) return;
    ocupado = true; d.classList.add('ocupado'); $('chat-ideas').hidden = true;
    recortar();
    const antes = mensajes.slice(), acciones = [];
    poner('yo-digo', app.el('p', {}, t));
    const di = app.el('span', {}, 'Pensando'), espera = poner('espera', app.el('span', { class: 'puntitos', 'aria-hidden': 'true' }, app.el('i'), app.el('i'), app.el('i')), di);
    try {
      mensajes.push({ role: 'user', content: [{ type: 'text', text: `${t}\n\n[Lo añade la app: ${app.contexto()}]` }] });
      let r;
      for (let i = 0; ; i++) {
        r = await pedir();
        if (r.fin !== 'tool_use' || i >= MAX_VUELTAS) break;
        const usos = r.contenido.filter((b) => b.type === 'tool_use'), res = [];
        mensajes.push({ role: 'assistant', content: r.contenido });
        for (const u of usos) {
          di.textContent = HACE[u.name] || 'Buscando';
          let v;
          try { v = await app.herramientas[u.name](u.input || {}, acciones); } catch (e) { console.warn(e); v = { error: 'No se ha podido consultar. No tengo ese dato.' }; }
          const s = JSON.stringify(v);
          for (const [x] of s.matchAll(/https?:\/\/[^"\\\s]+/g)) enlaces.add(x);
          res.push({ type: 'tool_result', tool_use_id: u.id, content: s.slice(0, 6000), ...(v?.error ? { is_error: true } : {}) });
        }
        mensajes.push({ role: 'user', content: res });
        di.textContent = 'Pensando';
      }
      if (r.fin === 'refusal') throw new Error('refusal');
      const dice = (r.contenido || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      if (!dice || r.fin === 'tool_use') throw new Error('ia');
      mensajes.push({ role: 'assistant', content: r.contenido });
      espera.remove();
      poner('dice', parrafos(dice), r.fin === 'max_tokens' && app.el('p', { class: 'menor' }, 'Se ha cortado: pídeme que siga.'), botones(deQueHabla(dice, [...new Map(acciones.map((a) => [a[0], a])).values()]).slice(0, 4)));
    } catch (e) {
      mensajes = antes; // una pregunta a medias no se manda otra vez
      espera.remove();
      if (!d.open) return;
      poner('dice', app.el('p', {}, FALLOS[e.message] || FALLOS.ia), botones([...(e.message === 'refusal' ? [] : [['Buscar en el mapa', app.buscar]]), ['Me han robado', app.robo], ...app.llamadas()]));
      if (!FALLOS[e.message]) console.warn(e);
    } finally { ocupado = false; d.classList.remove('ocupado'); log.scrollTop = log.scrollHeight; }
  }

  function abrir(t) {
    if (!log.childElementCount) {
      poner('dice', app.el('p', {}, 'Pregúntame lo que quieras: cómo llegar, dónde comer, qué ver o si conviene pasar por un barrio.'),
        app.el('p', { class: 'menor' }, 'Soy una IA (Claude) y puedo equivocarme. Para contestar se envía a Netlify y a Anthropic lo que escribes y lo que consulto: si activas la ubicación, la zona donde estás y lo que tienes cerca, con las distancias redondeadas a 500 metros. Tu punto exacto no. No escribas dónde te alojas.'));
      $('chat-ideas').replaceChildren(...app.ideas().map((t) => app.el('button', { type: 'button', onclick: () => preguntar(t) }, t)));
      $('chat-ideas').hidden = false;
    }
    if (!d.open) d.showModal();
    ajustar();
    if (t) preguntar(t);
  }
  // En el iPhone el teclado tapa la mitad de abajo sin avisar a la página.
  const ajustar = () => { const v = visualViewport; if (d.open && v) { d.style.height = v.height + 'px'; d.style.top = v.offsetTop + 'px'; log.scrollTop = log.scrollHeight; } };
  const $ = (id) => document.getElementById(id);
  function iniciar(a) {
    app = a; d = $('chat'); log = $('chat-log'); campo = $('chat-campo');
    $('chat-forma').onsubmit = (e) => { e.preventDefault(); if (ocupado || !campo.value.trim()) return; const t = campo.value; campo.value = ''; preguntar(t); };
    $('cerrar-chat').onclick = () => d.close();
    window.visualViewport?.addEventListener('resize', ajustar);
    window.visualViewport?.addEventListener('scroll', ajustar);
  }
  return { iniciar, abrir, servicio, fallo };
})();
