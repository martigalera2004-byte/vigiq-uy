// El itinerario dentro de un enlace, lo más corto posible y sin pasar por ningún servidor.
// Se escribe en bits. Los pueblos y sitios que la app ya conoce van con una clave corta; lo demás, con su nombre y dónde está.
const Enlace = (() => {
  'use strict';
  const LETRAS = " abcdefghijklmnopqrstuvwxyzáéíóúñüçàè0123456789.,'-()/&:ºï·"; // 0: fin, 1: mayúscula, 2: otra letra
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', INICIO = Date.UTC(2026, 0, 1), DIA = 864e5, MAX = 6000;
  const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const huella = (l) => { let h = 0x811c9dc5; for (const c of l) { h ^= c; h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
  const clave = (n) => huella(new TextEncoder().encode(normal(n))) >>> 14; // 18 bits
  // Clave -> sitio. Si dos se llaman igual o coinciden, esa clave no se usa.
  function indice(conocidos) { const m = new Map(); for (const x of conocidos) { const k = clave(x.n), y = m.get(k); if (y === undefined) m.set(k, x); else if (y && (y.n !== x.n || Math.abs(y.lat - x.lat) > 1e-3 || Math.abs(y.lon - x.lon) > 1e-3)) m.set(k, null); } return m; }

  function escribir() {
    const b = [], num = (x, n) => { for (let i = n - 1; i >= 0; i--) b.push((x >>> i) & 1); };
    return { b, num, si: (x) => num(x ? 1 : 0, 1),
      texto(s) { for (const c of s) { const i = LETRAS.indexOf(c), j = LETRAS.indexOf(c.toLowerCase()); if (i >= 0) num(i + 3, 6); else if (j >= 0 && c.toLowerCase().toUpperCase() === c) { num(1, 6); num(j + 3, 6); } else { num(2, 6); num(c.codePointAt(0), 21); } } num(0, 6); } };
  }
  function leer(b) {
    let i = 0;
    const num = (n) => { if (i + n > b.length) throw new Error('cortado'); let x = 0; while (n--) x = x * 2 + b[i++]; return x; };
    const letra = (k) => { if (k - 3 >= LETRAS.length) throw new Error('letra'); return LETRAS[k - 3]; };
    return { num, si: () => num(1) === 1, resto: () => b.slice(i),
      texto() { let s = ''; for (;;) { const k = num(6); if (!k) return s; s += k === 1 ? letra(num(6)).toUpperCase() : k === 2 ? String.fromCodePoint(num(21)) : letra(k); } } };
  }
  const sitio = (w, m, x) => {
    const hay = x.lat !== undefined, k = clave(x.n), y = m.get(k), sabe = !!y && y.n === x.n && hay && Math.abs(y.lat - x.lat) < 2e-4 && Math.abs(y.lon - x.lon) < 2e-4;
    w.si(sabe);
    if (sabe) return w.num(k, 18);
    w.texto(x.n); w.si(hay);
    if (hay) { w.num(Math.round((x.lat + 90) * 1e4), 21); w.num(Math.round((x.lon + 180) * 1e4), 22); }
  };
  const elSitio = (r, m) => {
    if (r.si()) { const y = m.get(r.num(18)); if (!y) throw new Error('no lo conozco'); return { n: y.n, lat: y.lat, lon: y.lon }; }
    const n = r.texto();
    return r.si() ? { n, lat: (r.num(21) - 9e5) / 1e4, lon: (r.num(22) - 18e5) / 1e4 } : { n };
  };
  function empaquetar(v, m, planes) {
    const w = escribir(), dia = v.desde ? Math.round((Date.parse(v.desde) - INICIO) / DIA) : -1, fecha = dia >= 0 && dia < 16384;
    w.num(0, 2); w.si(fecha); if (fecha) w.num(dia, 14); // los dos primeros bits, por si un día cambia la forma
    w.num(v.puntos.length, 5);
    for (const x of v.puntos) { sitio(w, m, x); w.num(x.noches, 5); w.si(x.o > 0); if (x.o > 0) w.num(x.o, 5); }
    const hay = planes && v.dias.some((d) => d.p.length);
    w.si(hay);
    if (hay) for (const d of v.dias) { w.si(d.p.length); if (!d.p.length) continue; w.num(d.p.length, 4); for (const s of d.p) { const [h, mi] = s.h.split(':').map(Number); w.num(h * 60 + mi, 11); w.si(s.idea); w.si(s.mio); sitio(w, m, s); } }
    while (w.b.length % 6) w.b.push(0);
    if (parseInt(w.b.slice(-6).join(''), 2) > 61) w.num(0, 6); // que no acabe en guion: algunas apps lo dejarían fuera del enlace
    const c = huella(w.b) >>> 20, b = [...Array.from({ length: 12 }, (_, i) => (c >>> (11 - i)) & 1), ...w.b]; // para notar si llega cortado
    let t = '';
    for (let i = 0; i < b.length; i += 6) t += B64[parseInt(b.slice(i, i + 6).join(''), 2)];
    return t;
  }
  return {
    // {t, cortado}: lo que va detrás de «#v=». «cortado»: había tanto apuntado que solo van los puntos.
    hacer(v, conocidos, { fechas, planes }) {
      const x = fechas ? v : { ...v, desde: '' }, m = indice(conocidos), t = empaquetar(x, m, planes);
      return planes && t.length > MAX ? { t: empaquetar(x, m, false), cortado: true } : { t, cortado: false };
    },
    // De lo que hay detrás de «#v=» a un viaje sin revisar, o null si no vale.
    abrir(t, conocidos) {
      try {
        const b = [...t].flatMap((c) => { const i = B64.indexOf(c); return [32, 16, 8, 4, 2, 1].map((p) => (i & p ? 1 : 0)); }), a = leer(b), c = a.num(12), resto = a.resto();
        if (huella(resto) >>> 20 !== c) return null;
        const r = leer(resto), m = indice(conocidos);
        if (r.num(2)) return null;
        const desde = r.si() ? new Date(INICIO + r.num(14) * DIA).toISOString().slice(0, 10) : '';
        const puntos = Array.from({ length: r.num(5) }, () => ({ ...elSitio(r, m), noches: r.num(5), o: r.si() ? r.num(5) : 0 }));
        const huecos = puntos.reduce((s, x) => s + x.noches + 1, 0);
        const dias = r.si() ? Array.from({ length: huecos }, () => ({ p: r.si() ? Array.from({ length: r.num(4) }, () => { const h = r.num(11); return { h: `${String(Math.floor(h / 60)).padStart(2, '0')}:${String(h % 60).padStart(2, '0')}`, idea: r.si(), mio: r.si(), ...elSitio(r, m) }; }) : [] })) : [];
        return { desde, puntos, dias };
      } catch { return null; }
    },
  };
})();
