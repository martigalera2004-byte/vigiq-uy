// Buses con los horarios oficiales guardados en la app. No se consulta a ningún servidor.
const Transporte = (() => {
  'use strict';
  const FERIADOS = ['01-01', '05-01', '07-18', '08-25', '12-25']; // los no laborables fijos
  const MAX_ANDAR = 1300; // metros en línea recta hasta la parada
  const ANDAR = 1.3 / 78; // minutos por metro en línea recta
  const datos = {}, enCurso = {};
  const cargar = (n) => (enCurso[n] ||= fetch(`data/buses-${n}.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('buses ' + r.status); return r.json(); })
    .then((d) => {
      if (n === 'montevideo') for (const l of d.lineas) for (const h of l.h) { let s = 0; h[0] = h[0].map((x) => (s += x)); }
      return (datos[n] = d);
    }).catch((e) => { delete enCurso[n]; throw e; }));

  // ---------- fechas (Uruguay está siempre a UTC-3) ----------
  const ahora = () => { const d = new Date(Date.now() - 3 * 36e5); return { fecha: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
  const masDias = (f, n) => new Date(Date.parse(f + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
  const semana = (f) => (new Date(f + 'T12:00Z').getUTCDay() + 6) % 7; // lunes = 0
  const feriado = (f) => FERIADOS.includes(f.slice(5));
  const tipoDia = (f) => (feriado(f) || semana(f) === 6 ? 2 : semana(f) === 5 ? 1 : 0);
  const hora = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

  // ---------- Montevideo: buses directos ----------
  // castigo(lat, lon) añade minutos a las paradas en zonas con aviso, para preferir otras.
  // orden(lista, clave): por si hay que cambiar cuál va primero antes de quedarse con las mejores.
  function directos({ de, a, fecha, min, castigo, orden = (l) => l }) {
    const { paradas, lineas } = datos.montevideo;
    const cerca = (p) => {
      const m = new Map();
      paradas.forEach(([la, lo], i) => { const q = [la / 1e5, lo / 1e5], d = Rutas.metrosEntre(p, q); if (d <= MAX_ANDAR) m.set(i, { anda: d * ANDAR, coste: d * ANDAR * 1.5 + castigo(...q) }); });
      return m;
    };
    const A = cerca(de), B = cerca(a), aPie = Rutas.metrosEntre(de, a) * ANDAR, porLinea = new Map();
    for (const l of lineas) {
      // La mejor pareja de paradas de este recorrido: subir antes, bajar después.
      let sube = null, mejor = null;
      l.p.forEach((p, k) => {
        const b = B.get(p), s = A.get(p);
        if (b && sube) { const c = sube.c + l.m[k] + b.coste; if (!mejor || c < mejor.c) mejor = { c, i: sube.k, j: k }; }
        if (s && (!sube || s.coste - l.m[k] < sube.c)) sube = { c: s.coste - l.m[k], k };
      });
      if (!mejor) continue;
      const { i, j } = mejor, wa = A.get(l.p[i]).anda, wb = B.get(l.p[j]).anda, total = l.m[l.m.length - 1] || 1;
      if (wa + wb > aPie * 0.8) continue;
      for (const [f, extra] of [[masDias(fecha, -1), -1440], [fecha, 0]]) {
        const [sal, dur] = l.h[tipoDia(f)];
        for (let k = 0; k < sal.length; k++) {
          const e = dur[k] / total, sale = sal[k] + l.m[i] * e + extra;
          if (sale < min + wa) continue;
          const g = porLinea.get(l.l) || porLinea.set(l.l, []).get(l.l);
          g.push({ linea: l.l, destino: l.d, sale, llega: sal[k] + l.m[j] * e + extra + wb, wa, wb, sube: l.p[i], baja: l.p[j], paradas: l.p.slice(i, j + 1), nota: mejor.c });
        }
      }
    }
    const res = [];
    for (const g of porLinea.values()) {
      // Lo que cuenta es llegar antes; andar de más y las zonas con aviso penalizan.
      const valor = (x) => x.llega + (x.nota - (x.llega - x.wb - x.sale)) * 0.5;
      const p = g.reduce((a, b) => (valor(b) < valor(a) ? b : a));
      const luego = g.filter((x) => x.sube === p.sube && x.sale > p.sale && x.nota <= p.nota + 6).map((x) => x.sale).sort((x, y) => x - y).map(hora);
      res.push({ ...p, valor: valor(p), luego: [...new Set(luego)].filter((h) => h !== hora(p.sale)).slice(0, 2) });
    }
    res.sort((x, y) => x.valor - y.valor);
    const pronto = res.filter((x) => x.sale <= min + 120);
    const l = (pronto.length ? pronto : res).map((r) => ({ ...r, sube: parada(r.sube), baja: parada(r.baja), paradas: r.paradas.map((p) => parada(p)) }));
    return orden(l, (x) => x.valor).slice(0, pronto.length ? 5 : 2);
  }
  const parada = (i) => { const [la, lo, nombre] = datos.montevideo.paradas[i]; return { nombre, lat: la / 1e5, lon: lo / 1e5 }; };

  // ---------- entre ciudades ----------
  function largos(o, d, fecha) {
    const { viajes, empresas } = datos.largos, res = [], vistos = new Set();
    for (const v of viajes) {
      let a = -1, b = -1;
      for (let i = 4; i < v.length; i += 2) { if (v[i] === o && a < 0) a = v[i + 1]; else if (v[i] === d && a >= 0) { b = v[i + 1]; break; } }
      if (a < 0 || b < 0) continue;
      const salto = Math.floor(a / 1440), f = masDias(fecha, -salto); // salió la víspera
      if (f < v[2] || f > v[3] || !(v[1] & (feriado(f) ? 128 : 1 << semana(f)))) continue;
      const k = `${v[0]}|${a % 1440}|${b - a}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      res.push({ empresa: empresas[v[0]], sale: a % 1440, llega: (a % 1440) + b - a, dura: b - a });
    }
    return res.sort((x, y) => x.sale - y.sale || x.dura - y.dura);
  }
  function lugarCerca(lat, lon) {
    let m = null;
    datos.largos.lugares.forEach(([nombre, , la, lo], i) => { if (la === null) return; const d = Rutas.metrosEntre([lat, lon], [la, lo]); if (!m || d < m.d) m = { i, d, nombre }; });
    return m;
  }
  const directo = (o, d) => datos.largos.viajes.some((v) => { let a = false; for (let i = 4; i < v.length; i += 2) { if (v[i] === o) a = true; else if (a && v[i] === d) return true; } return false; });
  // La parada más cercana que tenga bus directo con la otra punta; si ninguna cercana lo tiene, la más cercana.
  function paradaPara(lat, lon, otro, esOrigen) {
    const l = datos.largos.lugares.map(([nombre, , la, lo], i) => ({ i, nombre, d: la === null ? Infinity : Rutas.metrosEntre([lat, lon], [la, lo]) })).filter((x) => x.d < 60000).sort((a, b) => a.d - b.d);
    if (!l.length || otro === undefined) return l[0] || null;
    return l.find((x) => x.i !== otro && x.d <= l[0].d * 1.6 + 3000 && (esOrigen ? directo(x.i, otro) : directo(otro, x.i))) || l[0];
  }
  // Paradas por nombre, perdonando erratas.
  function paradasQue(texto) {
    const ks = Rutas.claves(texto);
    const p = (n) => { const x = Rutas.puntua(ks, Rutas.claves(n)); return x !== null ? x : (Rutas.parecido(texto, n) ?? NaN) + 5; };
    return datos.largos.lugares.map(([nombre, depto], i) => ({ i, nombre, depto, p: p(nombre) })).filter((x) => x.p >= -9).sort((a, b) => a.p - b.p || a.nombre.localeCompare(b.nombre));
  }
  const lugar = (nombre, depto) => datos.largos.lugares.findIndex((l) => l[0] === nombre && (!depto || l[1] === depto));
  const cubre = (f) => datos.largos.viajes.some((v) => f >= v[2] && f <= v[3]);

  return { datos, cargar, ahora, masDias, hora, directos, largos, lugarCerca, paradaPara, paradasQue, lugar, cubre, feriado };
})();
