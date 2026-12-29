// Qué hacer: sitios guardados, a los que ya se ha ido, y el viaje. Solo en este móvil: ni en la dirección de la página, ni en ningún servicio.
const Plan = (() => {
  const MAX = 200, texto = (t, n) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null), lista = (l, n, f) => (Array.isArray(l) ? l.slice(0, n).map(f).filter(Boolean) : []);
  const es = (r, t) => (typeof t === 'string' && r.test(t) ? t : ''), DIA = /^\d{4}-\d\d-\d\d$/;
  // Lo que se lee, o llega de otro móvil, se revisa entero.
  const sitio = (x) => { const n = texto(x?.n, 90), lat = num(x?.lat), lon = num(x?.lon); return n ? { n, ...(lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {}) } : null; };
  const parada = (x) => { const s = sitio(x); return s && { ...s, h: es(/^([01]\d|2[0-3]):[0-5]\d$/, x.h) || '12:00', por: texto(x.por, 220), z: texto(x.z, 60), ...(x.idea ? { idea: true } : {}), ...(x.mio ? { mio: true } : {}) }; };
  // Un punto del viaje: un sitio y los días que se está. Los días van todos seguidos en «dias», por orden de punto.
  const MAX_DIAS = 31, MAX_PUNTOS = 20, unDia = (d) => ({ titulo: texto(d?.titulo, 60), p: lista(d?.p, 12, parada) }), vacio = () => ({ titulo: '', p: [] });
  const punto = (x) => { const s = sitio(x); return s && s.lat !== undefined ? { ...s, d: Math.max(0, Math.min(MAX_DIAS, Math.round(num(x.d) ?? 1))) } : null; };
  const ANTES = { montevideo: ['Montevideo', -34.9059, -56.1913], costa: ['Punta del Este', -34.9632, -54.944], mallorca: ['Palma', 39.5696, 2.6501] };
  function viaje(v) {
    if (!v || typeof v !== 'object') return null;
    let puntos = lista(v.puntos, MAX_PUNTOS, punto), dias = lista(v.dias, MAX_DIAS, unDia);
    // Los viajes de antes no tenían puntos, solo destino y fechas: si ya había planes, se quedan todos en un punto.
    if (!v.puntos) { const a = dias.some((d) => d.p.length) && ANTES[v.donde?.[0]]; if (a) puntos = [{ n: a[0], lat: a[1], lon: a[2], d: dias.length }]; }
    let quedan = MAX_DIAS;
    puntos = puntos.map((x) => { const n = Math.min(x.d, quedan); quedan -= n; return { ...x, d: n }; });
    const n = MAX_DIAS - quedan;
    dias = Array.from({ length: n }, (_, i) => dias[i] || vacio());
    return { on: v.on !== false, desde: es(DIA, v.desde), puntos, gustos: lista(v.gustos, 9, (x) => es(/^[a-z]{3,12}$/, x)), ritmo: ['tranquilo', 'normal', 'tope'].includes(v.ritmo) ? v.ritmo : 'normal', dias };
  }
  // Cada punto con sus días, para poder moverlo, alargarlo o quitarlo sin perder lo apuntado en los demás.
  const porPuntos = (v) => { let i = 0; return v.puntos.map((x) => ({ ...x, desde: i, dias: v.dias.slice(i, (i += x.d)) })); };
  const dePuntos = (v, l) => ({ ...v, puntos: l.map(({ n, lat, lon, dias }) => ({ n, lat, lon, d: dias.length })), dias: l.flatMap((x) => x.dias) });
  const limpio = (x) => ({ guardados: lista(x?.guardados, MAX, sitio), idos: lista(x?.idos, MAX, sitio), viaje: viaje(x?.viaje) });
  let d = limpio(null);
  try { d = limpio(JSON.parse(localStorage.getItem('plan'))); } catch { /* navegación privada */ }
  const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // El mismo sitio: igual nombre y, si se sabe dónde están los dos, a menos de unos 300 m.
  const mismo = (a, b) => normal(a.n) === normal(b.n) && (a.lat === undefined || b.lat === undefined || (Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004));
  const guardar = () => { try { localStorage.setItem('plan', JSON.stringify(d)); return true; } catch { return false; } };
  const esta = (k, x) => d[k].some((y) => mismo(x, y));
  return {
    mismo, guardar, porPuntos, dePuntos, diaVacio: vacio, MAX_DIAS, MAX_PUNTOS,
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
