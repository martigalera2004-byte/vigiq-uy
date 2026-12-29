// Mi estancia: los sitios a los que se vuelve (casa, hotel…). Solo se guardan en este móvil: ni en la dirección de la página, ni en ningún servicio.
const Estancia = (() => {
  const MAX = 12, MARCA = 'VIGIA2.';
  // Todo lo que la app guarda de una persona. El mapa sin conexión va aparte: no dice nada de nadie y tarda en bajarse.
  const SUYO = ['estancias', 'recientes', 'avisos', 'tierra', 'sitios', 'policia', 'cambio', 'recorrido', 'emt', 'plan', 'iconos', 'monedas', 'mueves', 'consejos'];
  const texto = (t, n) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  // Lo que viene de fuera (otro móvil) se revisa entero antes de guardarlo.
  const limpia = (x) => {
    const lat = Number(x?.lat), lon = Number(x?.lon), nombre = texto(x?.nombre, 40);
    return nombre && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { nombre, lat, lon, dir: texto(x.dir, 120) } : null;
  };
  const limpias = (l) => (Array.isArray(l) ? l.slice(0, MAX).map(limpia).filter(Boolean) : []);
  let d = { l: [], oculta: false };
  try { const g = JSON.parse(localStorage.getItem('estancias')); if (g) d = { l: limpias(g.l), oculta: g.oculta === true }; } catch { /* navegación privada */ }
  // Devuelve si se ha podido guardar.
  function guardar() {
    try { localStorage.setItem('estancias', JSON.stringify(d)); navigator.storage?.persist?.().catch(() => {}); return true; } catch { return false; }
  }
  const igual = (a, b) => a.nombre === b.nombre && Math.abs(a.lat - b.lat) < 3e-4 && Math.abs(a.lon - b.lon) < 3e-4;
  return {
    MAX,
    get lista() { return d.l; },
    get oculta() { return d.oculta; },
    ocultar(si) { d.oculta = !!si; return guardar(); },
    // vieja: la que se cambia, si no es nueva
    poner(x, vieja) {
      const n = limpia(x), i = vieja ? d.l.indexOf(vieja) : -1;
      if (!n || (i < 0 && d.l.length >= MAX)) return null;
      if (i < 0) d.l.push(n); else d.l[i] = n;
      return { e: n, guardada: guardar() };
    },
    quitar(x) { d.l = d.l.filter((y) => y !== x); return guardar(); },
    // Para pasarlo todo a otro móvil (estancias, guardados y viaje): un texto que envía la persona.
    codigo: () => MARCA + btoa(Array.from(new TextEncoder().encode(JSON.stringify({ e: d.l, p: Plan.copia() })), (c) => String.fromCharCode(c)).join('')),
    // Cuántas cosas se han añadido, o null si el código no vale. Los VIGIA1 solo llevaban estancias.
    traer(t) {
      const m = /VIGIA[12]\.([A-Za-z0-9+/]+=*)/.exec(t || '');
      let x;
      try { x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))); } catch { return null; }
      if (!x || typeof x !== 'object') return null;
      const l = limpias(Array.isArray(x) ? x : x.e);
      const nuevas = l.filter((x) => !d.l.some((y) => igual(x, y))).slice(0, MAX - d.l.length);
      d.l.push(...nuevas);
      if (nuevas.length) guardar();
      return nuevas.length + (Array.isArray(x) ? 0 : Plan.juntar(x.p));
    },
    borrarTodo() { d = { l: [], oculta: false }; Plan.borrar(); try { for (const k of SUYO) localStorage.removeItem(k); } catch { /* navegación privada */ } },
  };
})();
