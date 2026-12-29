// Cuánto se tarda en coche y cuánto sale un taxi. Todo se calcula en el móvil, con las carreteras de OpenStreetMap y las tarifas oficiales: la ruta no se manda a nadie.
const Coche = (() => {
  'use strict';
  const redes = {}, enCurso = {}, LEJOS = 12000, ENTRADA = 3000; // metros
  let tarifas = null;
  const bajar = (n) => fetch(`data/${n}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); });
  const cargar = (k) => (enCurso[k] ||= Promise.all([bajar('carreteras-' + k), tarifas || bajar('taxi')]).then(([d, t]) => { tarifas = t; return (redes[k] = montar(d)); }).catch((e) => { delete enCurso[k]; throw e; }));
  function montar({ nodos, tramos }) {
    const n = nodos.length / 2, la = new Float64Array(n), lo = new Float64Array(n), ini = new Int32Array(n + 1), m = tramos.length / 4;
    for (let i = 0, a = 0, b = 0; i < n; i++) { la[i] = (a += nodos[2 * i]) / 1e4; lo[i] = (b += nodos[2 * i + 1]) / 1e4; }
    for (let i = 0; i < m; i++) { const a = tramos[4 * i]; ini[a + 1]++; ini[a + tramos[4 * i + 1] + 1]++; }
    for (let i = 0; i < n; i++) ini[i + 1] += ini[i];
    const pos = ini.slice(), a = new Int32Array(2 * m), met = new Float64Array(2 * m), seg = new Float64Array(2 * m);
    for (let i = 0; i < m; i++) {
      const u = tramos[4 * i], w = u + tramos[4 * i + 1];
      for (const [x, y] of [[u, w], [w, u]]) { const p = pos[x]++; a[p] = y; met[p] = tramos[4 * i + 2]; seg[p] = tramos[4 * i + 3]; }
    }
    return { n, la, lo, ini, a, met, seg };
  }
  // Las entradas a la red: los cruces cercanos, con lo que cuesta llegar a ellos por calles pequeñas.
  const calle = (d) => ({ m: d * 1.35, s: d * 1.35 / 25 * 3.6 });
  function entradas(r, p) {
    const d = new Float64Array(r.n);
    let min = Infinity;
    for (let i = 0; i < r.n; i++) { d[i] = Rutas.metrosEntre([p.lat, p.lon], [r.la[i], r.lo[i]]); if (d[i] < min) min = d[i]; }
    // Si la carretera se queda lejos (Cabo Polonio), se cuenta solo hasta donde llega.
    const lejos = min > ENTRADA, l = new Map();
    if (min < LEJOS) for (let i = 0; i < r.n; i++) if (d[i] <= (lejos ? min : min + 1200)) l.set(i, lejos ? { m: 0, s: 0 } : calle(d[i]));
    return { l, falta: lejos ? min : 0 };
  }
  // {metros, min, falta: [a, b]}: «falta» es lo que queda entre la carretera y cada punta, si es mucho. null si no hay carretera.
  function ruta(k, a, b) {
    const r = redes[k], A = entradas(r, a), B = entradas(r, b), recto = Rutas.metrosEntre([a.lat, a.lon], [b.lat, b.lon]);
    if (!A.l.size || !B.l.size) return null;
    const S = new Float64Array(r.n).fill(Infinity), M = new Float64Array(r.n), hecho = new Uint8Array(r.n), h = [];
    const mete = (s, u) => { let i = h.length; h.push([s, u]); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } };
    const saca = () => { const x = h[0], y = h.pop(); if (h.length) { h[0] = y; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[i][0] <= h[c][0]) break; [h[c], h[i]] = [h[i], h[c]]; i = c; } } return x; };
    for (const [u, c] of A.l) { S[u] = c.s; M[u] = c.m; mete(c.s, u); }
    let mejor = recto < 3000 ? { ...calle(recto) } : null;
    while (h.length) {
      const [s, u] = saca();
      if (mejor && s >= mejor.s) break;
      if (hecho[u]) continue;
      hecho[u] = 1;
      const f = B.l.get(u);
      if (f && (!mejor || s + f.s < mejor.s)) mejor = { s: s + f.s, m: M[u] + f.m };
      for (let p = r.ini[u]; p < r.ini[u + 1]; p++) { const w = r.a[p], t = s + r.seg[p]; if (t < S[w]) { S[w] = t; M[w] = M[u] + r.met[p]; mete(t, w); } }
    }
    return mejor && { metros: Math.max(mejor.m, recto), min: Math.max(1, mejor.s / 60), falta: [A.falta, B.falta] };
  }
  const dentro = (l, lat, lon) => { let si = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) if ((l[i] > lat) !== (l[j] > lat) && lon < (l[j + 1] - l[i + 1]) * (lat - l[i]) / (l[j] - l[i]) + l[i + 1]) si = !si; return si; };
  const junto = (p, [la, lo], m = 1500) => Rutas.metrosEntre([p.lat, p.lon], [la, lo]) < m;
  // Lo que marca el taxímetro solo por los kilómetros. Manda la tarifa de donde se sube. null: no hay tarifa para ese sitio.
  function taxi(k, a, b, metros) {
    const t = tarifas[k], de = { fecha: t.fecha, norma: t.norma, enlace: t.enlace, noche: t.noche };
    if (k === 'mallorca') {
      const extra = (junto(a, t.aeropuerto) || junto(b, t.aeropuerto) ? t.suplemento : 0) + Math.max(0, ...t.montana.filter((x) => junto(a, x) || junto(b, x)).map((x) => x[2])), v = ([baja, km]) => baja + km * metros / 1000 + extra;
      return { ...de, moneda: 'eur', dia: v(t.dia), cara: v(t.cara), extra };
    }
    const zona = junto(a, t.aeropuerto, 1200) ? 'Aeropuerto de Carrasco' : Object.keys(t.limites).find((z) => t.limites[z].some((l) => dentro(l, a.lat, a.lon)));
    if (!zona) return null;
    const [baja, incluye, ficha, cada] = t.zonas[zona], dia = baja + Math.ceil(Math.max(0, metros - incluye) / cada) * ficha;
    return { ...de, moneda: 'uyu', zona, dia, cara: dia * (1 + t.recargo) };
  }
  // Todas las carreteras, de cruce a cruce, para dibujarlas.
  function lineas(k) { const r = redes[k], l = []; if (r) for (let i = 0; i < r.n; i++) for (let p = r.ini[i]; p < r.ini[i + 1]; p++) if (r.a[p] > i) l.push([r.la[i], r.lo[i], r.la[r.a[p]], r.lo[r.a[p]]]); return l; }
  return { cargar, listo: (k) => !!redes[k], ruta, taxi, lineas };
})();
