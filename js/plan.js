// Qué hacer: sitios guardados, a los que ya se ha ido, y el viaje. Solo en este móvil: ni en la dirección de la página, ni en ningún servicio.
const Plan = (() => {
  const MAX = 200, texto = (t, n) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null), lista = (l, n, f) => (Array.isArray(l) ? l.slice(0, n).map(f).filter(Boolean) : []);
  const es = (r, t) => (typeof t === 'string' && r.test(t) ? t : ''), DIA = /^\d{4}-\d\d-\d\d$/;
  // Lo que se lee, o llega de otro móvil, se revisa entero.
  const sitio = (x) => { const n = texto(x?.n, 90), lat = num(x?.lat), lon = num(x?.lon); return n ? { n, ...(lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {}) } : null; };
  const parada = (x) => { const s = sitio(x); return s && { ...s, h: es(/^([01]\d|2[0-3]):[0-5]\d$/, x.h) || '12:00', por: texto(x.por, 220), z: texto(x.z, 60), ...(x.idea ? { idea: true } : {}), ...(x.mio ? { mio: true } : {}) }; };
  function viaje(v) {
    const desde = es(DIA, v?.desde), hasta = es(DIA, v?.hasta), donde = lista(v?.donde, 3, (x) => ['montevideo', 'costa', 'mallorca'].includes(x) && x);
    if (!desde || !hasta || hasta < desde || !donde.length) return null;
    return { on: v.on !== false, desde, hasta, donde, gustos: lista(v.gustos, 9, (x) => es(/^[a-z]{3,12}$/, x)), ritmo: ['tranquilo', 'normal', 'tope'].includes(v.ritmo) ? v.ritmo : 'normal', dias: lista(v.dias, 31, (d) => ({ titulo: texto(d?.titulo, 60), p: lista(d?.p, 12, parada) })) };
  }
  const limpio = (x) => ({ guardados: lista(x?.guardados, MAX, sitio), idos: lista(x?.idos, MAX, sitio), viaje: viaje(x?.viaje) });
  let d = limpio(null);
  try { d = limpio(JSON.parse(localStorage.getItem('plan'))); } catch { /* navegación privada */ }
  const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // El mismo sitio: igual nombre y, si se sabe dónde están los dos, a menos de unos 300 m.
  const mismo = (a, b) => normal(a.n) === normal(b.n) && (a.lat === undefined || b.lat === undefined || (Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004));
  const guardar = () => { try { localStorage.setItem('plan', JSON.stringify(d)); return true; } catch { return false; } };
  const esta = (k, x) => d[k].some((y) => mismo(x, y));
  return {
    mismo, guardar,
    get guardados() { return d.guardados; }, get idos() { return d.idos; }, get viaje() { return d.viaje; },
    get vacio() { return !d.guardados.length && !d.idos.length && !d.viaje; },
    esta,
    // Pone o quita. Devuelve si ha quedado puesto.
    alternar(k, x) {
      const s = sitio(x);
      if (!s) return false;
      const habia = esta(k, s);
      d[k] = habia ? d[k].filter((y) => !mismo(s, y)) : [s, ...d[k]].slice(0, MAX);
      guardar();
      return !habia;
    },
    ponerViaje(v) { d.viaje = v && viaje(v); return guardar(); },
    copia: () => d,
    // Junta lo que llega de otro móvil con lo que hay. El viaje de aquí no se pisa.
    juntar(x) {
      const n = limpio(x);
      let c = 0;
      for (const k of ['guardados', 'idos']) for (const s of n[k]) if (!esta(k, s) && d[k].length < MAX) { d[k].push(s); c++; }
      if (n.viaje && !d.viaje) { d.viaje = n.viaje; c++; }
      if (c) guardar();
      return c;
    },
    borrar() { d = limpio(null); },
  };
})();
