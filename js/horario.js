// Lee los horarios como los escribe OpenStreetMap («Mo-Fr 09:00-13:00,16:00-20:00; Su off») y dice si está abierto.
// Si hay algo que no entiende, devuelve null: entonces la app enseña el horario tal cual, sin decir si está abierto.
const Horario = (() => {
  'use strict';
  const DIAS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const D = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)', M = `(?:${MESES.join('|')})`, H = '\\d{1,2}:\\d{2}', FECHA = `${M}(?: \\d{1,2}(?!\\d|:\\d))?(?: ?- ?(?:${M}(?: \\d{1,2}(?!\\d|:\\d))?|\\d{1,2}(?!\\d|:\\d)))?`;
  const REGLA = new RegExp(`^(${FECHA}(?: ?, ?${FECHA})*)?:? ?(${D}(?: ?[-,] ?${D})*)?:? ?(24/7|${H}(?: ?- ?${H}\\+?|\\+)(?: ?, ?${H}(?: ?- ?${H}\\+?|\\+))*)? ?(off|closed|open)?$`);
  const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a <= 48 && b < 60 ? a * 60 + b : NaN; };
  function fechas(t) {
    return t.split(',').map((x) => {
      const [, m1, d1, m2, d2, d3] = new RegExp(`^ ?(${M})(?: (\\d{1,2}))?(?: ?- ?(?:(${M})(?: (\\d{1,2}))?|(\\d{1,2})))?$`).exec(x.trim()), a = (MESES.indexOf(m1) + 1) * 100 + Number(d1 || 1);
      const b = m2 ? (MESES.indexOf(m2) + 1) * 100 + Number(d2 || 31) : (MESES.indexOf(m1) + 1) * 100 + Number(d3 || d1 || 31);
      return [a, b];
    });
  }
  function dias(t) {
    const s = new Set(); let fiesta = false;
    for (const x of t.split(',')) {
      const [a, b] = x.split('-').map((y) => y.trim());
      if (a === 'PH' || b === 'PH') { fiesta = true; continue; }
      if (a === 'SH' || b === 'SH') throw new Error('vacaciones');
      const i = DIAS.indexOf(a), j = b ? DIAS.indexOf(b) : i;
      for (let k = i; ; k = (k + 1) % 7) { s.add(k); if (k === j) break; }
    }
    return { s, fiesta };
  }
  const memoria = new Map();
  function leer(t) {
    if (memoria.has(t)) return memoria.get(t);
    let r = null;
    try {
      const l = [];
      for (const trozo of t.replace(/[–—]/g, '-').replace(/\s+/g, ' ').replace(/;\s*$/, '').split(';')) {
        // Una coma detrás de una hora y delante de un día empieza otra regla, que se suma a la anterior.
        trozo.trim().split(new RegExp(`(?<=:\\d\\d\\+?) ?, ?(?=${D}\\b|${M}\\b)`)).forEach((x, i) => {
          const m = REGLA.exec(x.trim());
          if (!m || !x.trim() || (!m[3] && !/off|closed/.test(m[4] || ''))) throw new Error('no se entiende');
          const d = m[2] ? dias(m[2]) : { s: new Set([0, 1, 2, 3, 4, 5, 6]), fiesta: false };
          const h = !m[3] || /off|closed/.test(m[4] || '') ? [] : m[3] === '24/7' ? [[0, 1440]] : m[3].split(',').map((y) => {
            const [a, b] = y.replace('+', '').split('-').map((z) => aMin(z.trim())), mas = y.includes('+');
            if (Number.isNaN(a) || Number.isNaN(b)) throw new Error('hora');
            return b === undefined ? [a, Math.max(1440, a), true] : [a, b <= a ? b + 1440 : b, mas];
          });
          l.push({ f: m[1] ? fechas(m[1]) : null, d: d.s, fiesta: d.fiesta, solo: d.fiesta && !d.s.size, h, suma: i > 0 });
        });
      }
      if (l.some((x) => !x.solo && x.h.length)) r = l;
    } catch { /* no se entiende */ }
    memoria.set(t, r);
    return r;
  }
  const otro = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // Los ratos en que abre ese día: [[desde, hasta, sin hora de cierre], …], en minutos.
  function ratos(l, iso) {
    const w = new Date(iso + 'T12:00:00Z').getUTCDay(), md = Number(iso.slice(5, 7)) * 100 + Number(iso.slice(8)); let h = [];
    for (const r of l) {
      if (r.solo || !r.d.has(w) || (r.f && !r.f.some(([a, b]) => (a <= b ? md >= a && md <= b : md >= a || md <= b)))) continue;
      h = r.suma ? [...h, ...r.h] : r.h;
    }
    return [...h].sort((a, b) => a[0] - b[0]);
  }
  const hora = (m) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`;
  // {abierto, hasta, siempre, sinCierre} o {abierto: false, abre, enDias}. null: no se sabe.
  function estado(t, { fecha, min }) {
    const l = leer(t);
    if (!l) return null;
    const hoy = [...ratos(l, otro(fecha, -1)).map(([a, b, m]) => [a - 1440, b - 1440, m]), ...ratos(l, fecha)], ya = hoy.find(([a, b]) => a <= min && min < b);
    if (ya) {
      let fin = ya[1];
      const luego = [...hoy, ...[1, 2, 3, 4, 5, 6, 7].flatMap((n) => ratos(l, otro(fecha, n)).map(([a, b, m]) => [a + 1440 * n, b + 1440 * n, m]))];
      for (const [a, b] of luego) if (a <= fin && b > fin) fin = b;
      return { abierto: true, siempre: fin - min > 6 * 1440, hasta: hora(fin), queda: fin - min, sinCierre: !!ya[2] };
    }
    for (let n = 0; n < 8; n++) { const x = ratos(l, otro(fecha, n)).find(([a]) => n || a > min); if (x) return { abierto: false, abre: hora(x[0]), enDias: n, fecha: otro(fecha, n) }; }
    return { abierto: false };
  }
  // Los siete días que vienen, desde hoy: [{fecha, t}]. null: no se entiende.
  function semana(t, fecha) {
    const l = leer(t);
    return l && Array.from({ length: 7 }, (_, n) => { const f = otro(fecha, n), h = ratos(l, f); return { fecha: f, t: h.length ? h.map(([a, b, m]) => (m && b === 1440 ? `desde las ${hora(a)}` : a === 0 && b === 1440 ? 'Todo el día' : `${hora(a)} – ${hora(b)}`)).join(', ') : 'Cerrado' }; });
  }
  const PALABRAS = { Mo: 'lu', Tu: 'ma', We: 'mi', Th: 'ju', Fr: 'vi', Sa: 'sá', Su: 'do', PH: 'festivos', SH: 'vacaciones escolares', off: 'cerrado', closed: 'cerrado', open: 'abierto', sunrise: 'amanecer', sunset: 'atardecer', Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', May: 'may', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sep', Oct: 'oct', Nov: 'nov', Dec: 'dic' };
  // Para cuando no se entiende: el mismo texto, con los días en español.
  const crudo = (t) => t.replace(/"[^"]*"|\b[A-Za-z]+\b/g, (w) => PALABRAS[w] || w).replace(/\s*;\s*/g, '; ');
  return { estado, semana, crudo, entiende: (t) => !!leer(t) };
})();
