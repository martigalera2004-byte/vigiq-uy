// Búsqueda de direcciones y cálculo de caminos, todo dentro del móvil: no se consulta a ningún servidor.
const Rutas = (() => {
  'use strict';
  const REGIONES = ['montevideo', 'maldonado', 'rocha'];
  const KY = 110950;
  const kx = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
  const redes = {}, enCurso = {};

  // ---------- carga (el formato está explicado en herramientas/construir_red.py) ----------
  function preparar(region, d) {
    const N = d.n.length / 2, lat = new Float64Array(N), lon = new Float64Array(N);
    let a = d.o[0], b = d.o[1];
    for (let i = 0; i < N; i++) { a += d.n[2 * i]; b += d.n[2 * i + 1]; lat[i] = a / 1e5; lon[i] = b / 1e5; }
    const t = d.t, off = [];
    for (let i = 0; i < t.length; i += 9 + 2 * t[i + 8]) off.push(i);
    const primero = new Int32Array(N).fill(-1), sig = new Int32Array(off.length * 2).fill(-1);
    const calles = d.c.map(([nombre, loc]) => ({ nombre, loc, claves: claves(nombre), tramos: [] }));
    off.forEach((o, i) => {
      sig[2 * i] = primero[t[o]]; primero[t[o]] = 2 * i;
      sig[2 * i + 1] = primero[t[o + 1]]; primero[t[o + 1]] = 2 * i + 1;
      if (t[o + 2] >= 0) calles[t[o + 2]].tramos.push(i);
    });
    let caja = [90, 180, -90, -180];
    for (let i = 0; i < N; i++) caja = [Math.min(caja[0], lat[i]), Math.min(caja[1], lon[i]), Math.max(caja[2], lat[i]), Math.max(caja[3], lon[i])];
    return { region, N, lat, lon, t, off, primero, sig, calles, zonas: d.z, caja };
  }
  function cargar(region) {
    enCurso[region] ||= fetch(`data/red-${region}.json`, { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('red ' + r.status); return r.json(); })
      .then((d) => (redes[region] = preparar(region, d)))
      .catch((e) => { delete enCurso[region]; throw e; });
    return enCurso[region];
  }

  const puntos = (red, i) => {
    const { t, off, lat, lon } = red, o = off[i], k = t[o + 8], p = [[lat[t[o]], lon[t[o]]]];
    let a = Math.round(lat[t[o]] * 1e5), b = Math.round(lon[t[o]] * 1e5);
    for (let j = 0; j < k; j++) { a += t[o + 9 + 2 * j]; b += t[o + 10 + 2 * j]; p.push([a / 1e5, b / 1e5]); }
    p.push([lat[t[o + 1]], lon[t[o + 1]]]);
    return p;
  };
  const metrosEntre = (p, q) => Math.hypot((p[0] - q[0]) * KY, (p[1] - q[1]) * kx(p[0]));
  const largo = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += metrosEntre(p[i - 1], p[i]); return s; };
  // Punto más próximo de una línea: posición, distancia y metros recorridos hasta él.
  function proyectar(p, la, lo) {
    const x = kx(la);
    let mejor = { d: Infinity }, s = 0;
    for (let i = 1; i < p.length; i++) {
      const ax = (p[i - 1][1] - lo) * x, ay = (p[i - 1][0] - la) * KY, dx = (p[i][1] - lo) * x - ax, dy = (p[i][0] - la) * KY - ay;
      const l = Math.hypot(dx, dy), u = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (l * l))) : 0;
      const d = Math.hypot(ax + u * dx, ay + u * dy);
      if (d < mejor.d) mejor = { d, s: s + u * l, seg: i, punto: [p[i - 1][0] + u * (p[i][0] - p[i - 1][0]), p[i - 1][1] + u * (p[i][1] - p[i - 1][1])] };
      s += l;
    }
    mejor.total = s;
    return mejor;
  }
  // Trozo de una línea entre los metros a y b.
  function cortar(p, a, b) {
    if (a > b) return cortar(p, b, a).reverse();
    const r = []; let s = 0;
    const en = (i, m, l) => [p[i - 1][0] + ((m - s) / (l || 1)) * (p[i][0] - p[i - 1][0]), p[i - 1][1] + ((m - s) / (l || 1)) * (p[i][1] - p[i - 1][1])];
    for (let i = 1; i < p.length; i++) {
      const l = metrosEntre(p[i - 1], p[i]);
      if (!r.length && a <= s + l) r.push(en(i, a, l));
      if (r.length && b <= s + l) { r.push(en(i, b, l)); return r; }
      if (r.length) r.push(p[i]);
      s += l;
    }
    r.push(p[p.length - 1]);
    return r;
  }

  function enganchar(red, la, lo) {
    const x = kx(la), { t, off, lat, lon } = red;
    let mejor = null;
    for (let i = 0; i < off.length; i++) {
      const o = off[i], A = t[o], B = t[o + 1], m = t[o + 5];
      // Descarta deprisa los tramos que no pueden ser los más cercanos.
      const cota = Math.min(Math.hypot((lat[A] - la) * KY, (lon[A] - lo) * x), Math.hypot((lat[B] - la) * KY, (lon[B] - lo) * x)) - m;
      if (mejor && cota > mejor.d) continue;
      const q = proyectar(puntos(red, i), la, lo);
      if (!mejor || q.d < mejor.d) mejor = { ...q, i };
    }
    return mejor;
  }
  const redDe = (la, lo) => Object.values(redes).find((r) => la >= r.caja[0] - 0.01 && la <= r.caja[2] + 0.01 && lo >= r.caja[1] - 0.01 && lo <= r.caja[3] + 0.01);

  // ---------- camino mínimo ----------
  // peso(i) multiplica los metros de cada tramo.
  function camino(red, desde, hasta, peso) {
    const { t, off, primero, sig, N } = red, A = enganchar(red, ...desde), B = enganchar(red, ...hasta);
    const coste = new Float64Array(N).fill(Infinity), previo = new Int32Array(N).fill(-1), cerrado = new Uint8Array(N);
    const monton = [];
    const mete = (c, n) => { let i = monton.push([c, n]) - 1; while (i) { const p = (i - 1) >> 1; if (monton[p][0] <= monton[i][0]) break; [monton[p], monton[i]] = [monton[i], monton[p]]; i = p; } };
    const saca = () => {
      const r = monton[0], u = monton.pop();
      if (monton.length) { monton[0] = u; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; if (l < monton.length && monton[l][0] < monton[m][0]) m = l; if (l + 1 < monton.length && monton[l + 1][0] < monton[m][0]) m = l + 1; if (m === i) break; [monton[m], monton[i]] = [monton[i], monton[m]]; i = m; } }
      return r;
    };
    const oA = off[A.i], oB = off[B.i], pA = peso(A.i), pB = peso(B.i);
    let directo = Infinity;
    if (A.i === B.i) directo = Math.abs(A.s - B.s) * pA;
    const semilla = (n, m) => { const c = m * pA; if (c < coste[n]) { coste[n] = c; previo[n] = -2; mete(c, n); } };
    semilla(t[oA], A.s); semilla(t[oA + 1], A.total - A.s);
    let fin = directo, nodoFin = -1;
    while (monton.length) {
      const [c, n] = saca();
      if (c >= fin) break;
      if (cerrado[n]) continue;
      cerrado[n] = 1;
      if (n === t[oB] && c + B.s * pB < fin) { fin = c + B.s * pB; nodoFin = n; }
      if (n === t[oB + 1] && c + (B.total - B.s) * pB < fin) { fin = c + (B.total - B.s) * pB; nodoFin = n; }
      for (let h = primero[n]; h >= 0; h = sig[h]) {
        const i = h >> 1, o = off[i], v = h & 1 ? t[o] : t[o + 1];
        if (cerrado[v]) continue;
        const nc = c + t[o + 5] * peso(i);
        if (nc < coste[v]) { coste[v] = nc; previo[v] = h; mete(nc, v); }
      }
    }
    if (fin === Infinity) return null;
    const trozos = [];
    if (nodoFin < 0) trozos.push({ i: A.i, p: cortar(puntos(red, A.i), A.s, B.s) });
    else {
      trozos.push({ i: B.i, p: cortar(puntos(red, B.i), nodoFin === t[oB] ? 0 : B.total, B.s) });
      let n = nodoFin;
      while (previo[n] !== -2) {
        const h = previo[n], i = h >> 1, p = puntos(red, i);
        trozos.push({ i, p: h & 1 ? p.reverse() : p });
        n = h & 1 ? t[off[i] + 1] : t[off[i]];
      }
      trozos.push({ i: A.i, p: cortar(puntos(red, A.i), A.s, n === t[oA] ? 0 : A.total) });
      trozos.reverse();
    }
    // Resumen: línea, metros por zona y lista de calles.
    const linea = [], zonas = new Map(), bordes = new Map(), calles = [];
    let metros = 0;
    for (const { i, p } of trozos) {
      const m = largo(p), o = off[i], z = t[o + 3] < 0 ? null : red.zonas[t[o + 3]], c = t[o + 2] < 0 ? null : red.calles[t[o + 2]].nombre;
      linea.push(...(linea.length ? p.slice(1) : p));
      metros += m;
      const donde = t[o + 4] & 4 ? bordes : zonas; // cruzar una zona no es lo mismo que bordearla
      if (z) donde.set(z, (donde.get(z) || 0) + m);
      const u = calles[calles.length - 1];
      if (u && (u.nombre === c || m < 15)) u.metros += m; else calles.push({ nombre: c, metros: m });
    }
    return { linea, metros, zonas, bordes, calles, tramos: trozos.map((x) => x.i), saltoInicio: A.d, saltoFin: B.d };
  }

  // Letras que hay que cambiar para pasar de a a b.
  function letras(a, b) {
    let f = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(g[j - 1] + 1, f[j] + 1, f[j - 1] + (a[i - 1] !== b[j - 1])); f = g; }
    return f[b.length];
  }
  // Perdona erratas («piriapoliz», «punta del diavlo»). null si no se parece.
  function parecido(texto, nombre) {
    const a = claves(texto).join(' '), b = claves(nombre).join(' ');
    if (a.length < 4) return null;
    const d = Math.min(letras(a, b), a.length > 4 && b.length > a.length ? letras(a, b.slice(0, a.length)) + 0.5 : 99);
    return d <= Math.min(3, a.length / 4) ? d : null;
  }

  // ---------- búsqueda ----------
  const ABREV = { av: 'avenida', avda: 'avenida', ave: 'avenida', bvar: 'bulevar', blvr: 'bulevar', bv: 'bulevar', br: 'bulevar', boulevard: 'bulevar', dr: 'doctor', dra: 'doctora', gral: 'general', cno: 'camino', rbla: 'rambla', pte: 'presidente', cnel: 'coronel', ing: 'ingeniero', arq: 'arquitecto', prof: 'profesor', sta: 'santa', pza: 'plaza', pta: 'punta', pque: 'parque', psje: 'pasaje',
    // catalán y castellano, para que valga cualquiera de los dos
    carrer: 'calle', avinguda: 'avenida', placa: 'plaza', passeig: 'paseo', cami: 'camino', passatge: 'pasaje', parc: 'parque', platja: 'playa', port: 'puerto', estacio: 'estacion', aeroport: 'aeropuerto', mercat: 'mercado', museu: 'museo', castell: 'castillo', major: 'mayor', espanya: 'espana', arago: 'aragon', jaume: 'jaime', joan: 'juan', pere: 'pedro', rei: 'rey', sant: 'san', i: 'y' };
  const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const claves = (s) => normal(s).split(' ').map((w) => ABREV[w] || w).filter(Boolean);
  const RELLENO = new Set(['avenida', 'calle', 'bulevar', 'camino', 'doctor', 'general', 'de', 'del', 'la', 'los', 'las', 'y', 'd', 'l', 'en', 'n', 'el', 'els', 'les', 'es', 'sa', 'ses', 's', 'plaza', 'paseo']);
  // Menos puntos es mejor; null si alguna palabra no aparece.
  function puntua(buscadas, nombre) {
    let p = 0;
    for (const b of buscadas) {
      const j = nombre.findIndex((n) => n === b);
      if (j >= 0) { p += j ? 0.5 : 0; continue; }
      if (!nombre.some((n) => n.startsWith(b))) return null;
      p += 1.5;
    }
    return p + Math.max(0, nombre.filter((n) => !RELLENO.has(n)).length - buscadas.filter((n) => !RELLENO.has(n)).length) * 0.4;
  }
  // Estaciones y sitios. «metro parc bit» y «parcbit» valen para «Estació ParcBit (metro)».
  const PARADA = new Set(['parada', 'estacion', 'metro', 'tren', 'bus', 'autobus', 'local']);
  const sinParada = (l) => { const r = l.filter((w) => !PARADA.has(w)); return r.some((w) => !RELLENO.has(w)) ? r : l; };
  const ARTICULO = new Set(['de', 'del', 'la', 'los', 'las', 'y', 'd', 'l', 'el', 'els', 'les', 'es', 'sa', 'ses', 's']);
  const pegado = (l) => l.filter((w) => !ARTICULO.has(w)).join('').replace(/^parque/, 'parc');
  function puntuaLugar(ks, nombre) {
    const n = claves(nombre), b = sinParada(ks), m = sinParada(n), a = pegado(b);
    if (a.length > 3 && a === pegado(m)) return n.includes('estacion') ? -0.6 : -0.3;
    const p = puntua(ks, n), q = b.length < ks.length || m.length < n.length ? puntua(b, m) : null;
    return p === null ? q : q === null ? p : Math.min(p, q);
  }
  const callesQue = (red, ks, max) => (ks.length ? red.calles.map((c) => ({ c, red, p: puntua(ks, c.claves), t: c.tramos.length })).filter((x) => x.p !== null).map((x) => ({ ...x, p: x.p - Math.min(1, Math.log10(x.t) / 2) })).sort((a, b) => a.p - b.p).slice(0, max) : []);
  const mitad = (red, i) => { const p = puntos(red, i); return cortar(p, 0, largo(p) / 2).pop(); };

  function enNumero(red, calle, num) {
    let mejor = null;
    for (const i of calle.tramos) {
      const o = red.off[i], a = red.t[o + 6], b = red.t[o + 7];
      if (!a && !b) continue;
      const lo = Math.min(a, b), hi = Math.max(a, b), falta = num < lo ? lo - num : num > hi ? num - hi : 0;
      if (!mejor || falta < mejor.falta) mejor = { i, falta, u: a === b ? 0.5 : Math.max(0.03, Math.min(0.97, (num - a) / (b - a))) };
    }
    if (!mejor || mejor.falta > 100) return null;
    const p = puntos(red, mejor.i);
    return cortar(p, 0, largo(p) * mejor.u).pop();
  }
  function centroCalle(red, calle) {
    const ms = calle.tramos.map((i) => mitad(red, i)), c = [0, 1].map((k) => ms.reduce((s, m) => s + m[k], 0) / ms.length);
    return ms.reduce((a, b) => (metrosEntre(a, c) < metrosEntre(b, c) ? a : b));
  }

  // ref = punto de referencia [lat, lon] para preferir lo cercano. Devuelve {tipo, nombre, detalle, lat, lon, p}.
  function buscar(texto, { zonas, lugares, ref, redes: cuales }) {
    const ks = claves(texto).filter((w, i, a) => a.length === 1 || w !== 'calle'), res = [];
    if (!ks.length) return res;
    // Un sitio que se llama justo así va antes que cualquier calle («Isla Gorriti» y la calle Isla de Gorriti), salvo que se escriba «calle».
    const escrito = pegado(claves(texto)), justo = (n) => (escrito.length > 2 && escrito === pegado(claves(n)) ? 20 : 0);
    const lejos = (la, lo) => (ref ? Math.min(3, metrosEntre(ref, [la, lo]) / 40000) : 0);
    const mete = (r) => res.push({ ...r, p: r.p + lejos(r.lat, r.lon) * (r.tipo === 'zona' ? 0.3 : 1) });
    for (const z of zonas) { const p = puntua(ks, claves(z.nombre)); if (p !== null) mete({ tipo: 'zona', nombre: z.nombre, detalle: z.detalle, lat: z.lat, lon: z.lon, p: p - 3 - justo(z.nombre) }); }
    for (const [nombre, lat, lon, resta = 0] of lugares) { const p = puntuaLugar(ks, nombre); if (p !== null) mete({ tipo: 'lugar', nombre, detalle: '', lat, lon, p: p - 1.5 + resta - (resta ? 0 : justo(nombre)) }); }
    const todas = Object.values(redes).filter((r) => !cuales || cuales.includes(r.region));
    // «Calle y calle»: se prueba cada corte posible, porque hay calles con «y» en el nombre.
    const palabras = claves(texto.replace(/[&/]|\besq(uina)?\b\.?/gi, ' y '));
    palabras.forEach((w, j) => {
      if ((w !== 'y' && w !== 'e' && w !== 'con') || !j || j === palabras.length - 1) return;
      const sin = (l) => l.filter((x) => x !== 'calle' && x !== 'y'), izq = sin(palabras.slice(0, j)), der = sin(palabras.slice(j + 1));
      for (const red of todas) for (const a of callesQue(red, izq, 12)) for (const b of callesQue(red, der, 12)) {
        if (a.c === b.c) continue;
        const nodos = new Set(a.c.tramos.flatMap((i) => [red.t[red.off[i]], red.t[red.off[i] + 1]]));
        const n = b.c.tramos.flatMap((i) => [red.t[red.off[i]], red.t[red.off[i] + 1]]).find((x) => nodos.has(x));
        if (n !== undefined) mete({ tipo: 'esquina', nombre: `${a.c.nombre} y ${b.c.nombre}`, detalle: a.c.loc, lat: red.lat[n], lon: red.lon[n], p: a.p + b.p - 2 });
      }
    });
    const num = /^\d{1,5}$/.test(ks[ks.length - 1]) && ks.length > 1 ? Number(ks[ks.length - 1]) : 0;
    for (const red of todas) {
      if (num) for (const { c, p } of callesQue(red, ks.slice(0, -1), 8)) {
        const q = enNumero(red, c, num);
        if (q) mete({ tipo: 'direccion', nombre: `${c.nombre} ${num}`, detalle: c.loc, lat: q[0], lon: q[1], p: p - 0.5 });
        else { const m = centroCalle(red, c); mete({ tipo: 'calle', nombre: c.nombre, detalle: `${c.loc}. No encuentro el ${num}`, lat: m[0], lon: m[1], p: p + 2.5 }); }
      }
      for (const { c, p } of callesQue(red, ks, 8)) { const m = centroCalle(red, c); mete({ tipo: 'calle', nombre: c.nombre, detalle: c.loc, lat: m[0], lon: m[1], p }); }
    }
    if (!res.length) {
      for (const z of zonas) { const p = parecido(texto, z.nombre); if (p !== null) mete({ tipo: 'zona', nombre: z.nombre, detalle: z.detalle, lat: z.lat, lon: z.lon, p }); }
      for (const [nombre, lat, lon] of lugares) { const p = parecido(texto, nombre); if (p !== null) mete({ tipo: 'lugar', nombre, detalle: '', lat, lon, p }); }
    }
    const vistos = new Set();
    return res.sort((a, b) => a.p - b.p).filter((r) => { const k = r.nombre + '|' + r.lat.toFixed(3) + r.lon.toFixed(3); return !vistos.has(k) && vistos.add(k); }).slice(0, 14);
  }

  return { REGIONES, redes, cargar, camino, buscar, redDe, enganchar, proyectar, metrosEntre, normal, claves, puntua, parecido };
})();
