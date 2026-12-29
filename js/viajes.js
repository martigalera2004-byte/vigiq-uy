// Viajes en bus, tren y metro con transbordos (Mallorca). Los horarios van guardados en la app: el cálculo se hace en el móvil.
// Lo único que se pide fuera es la hora en tiempo real de una parada (Viajes.vivo).
const Viajes = (() => {
  'use strict';
  const ANDAR = 1.3 / 78; // minutos por metro en línea recta
  const ACCESO = 1200, CAMBIO = 300, MARGEN = 2, RONDAS = 4; // metros hasta la parada, metros y minutos de transbordo, vehículos como mucho
  let D = null, enCurso = null;
  const leer = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });

  function cargar() {
    return (enCurso ||= Promise.all([leer('data/transporte-mallorca.json'), leer('data/trazos-mallorca.json')]).then(([d, t]) => {
      const paradas = d.paradas.map(([nombre, la, lo, codigo, op], i) => ({ i, nombre, lat: la / 1e5, lon: lo / 1e5, codigo, op, rutas: [], vecinas: [] }));
      const lineas = d.lineas.map(([n, nombre, color, letra, tipo, op]) => ({ n, nombre, color, letra, tipo, op }));
      const dias = d.dias.map((h) => BigInt('0x' + h));
      const rutas = d.rutas.map(([l, destino, ps, perfiles, grupos], i) => {
        const r = { i, linea: lineas[l], destino, paradas: ps, perfiles, grupos, trazo: t.rutas[i] };
        ps.forEach((p, k) => paradas[p].rutas.push([r, k]));
        return r;
      });
      const caja = new Map(), lado = 0.004;
      const c = (p) => [Math.floor(p.lat / lado), Math.floor(p.lon / lado)];
      for (const p of paradas) { const k = c(p).join(); caja.get(k)?.push(p) || caja.set(k, [p]); }
      for (const p of paradas) {
        const [a, b] = c(p);
        for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (const q of caja.get(`${a + x},${b + y}`) || []) {
          if (q === p) continue;
          const m = Rutas.metrosEntre([p.lat, p.lon], [q.lat, q.lon]);
          if (m <= CAMBIO) p.vecinas.push([q, m * ANDAR]);
        }
      }
      return (D = { paradas, lineas, dias, rutas, dia0: d.dia0, fin: d.fin, revisado: d.revisado, hasta: Math.max(...d.dias.map((h) => BigInt('0x' + h).toString(2).length)) - 1, tablas: new Map() });
    }).catch((e) => { enCurso = null; throw e; }));
  }

  // ---------- fechas (hora de Mallorca) ----------
  const reloj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const ahora = () => { const p = Object.fromEntries(reloj.formatToParts(new Date()).map((x) => [x.type, x.value])); return { fecha: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }; };
  const masDias = (f, n) => new Date(Date.parse(f + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
  const num = (f) => Math.round((Date.parse(f + 'T12:00Z') - Date.parse(D.dia0 + 'T12:00Z')) / 864e5);
  // Festivos de Mallorca con fecha fija (nacionales y de Baleares). En ellos el horario es el de domingo.
  const FESTIVOS = ['01-01', '01-06', '03-01', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25', '12-26'];
  const festivo = (f, op) => FESTIVOS.includes(f.slice(5)) || (op === 1 && f.slice(5) === '01-20'); // San Sebastián, solo en Palma
  // Día del que se toma el horario de cada empresa. Si su archivo no llega a esa fecha, el mismo día de la semana más reciente que no sea festivo.
  function diaDe(f, op) {
    const ultimo = Math.min(num(D.fin[op]), D.hasta), n = num(f);
    if (n <= ultimo) return { k: n, copia: false };
    const quiero = festivo(f, op) ? 0 : new Date(f + 'T12:00Z').getUTCDay();
    for (let k = ultimo; k >= 1; k--) { const g = masDias(D.dia0, k); if (new Date(g + 'T12:00Z').getUTCDay() === quiero && !festivo(g, op)) return { k, copia: true }; }
    return { k: n, copia: true };
  }
  const copiado = (f, op) => diaDe(f, op).copia;

  // Viajes de cada ruta para una fecha: el día anterior (los que pasan de medianoche), ese día y el siguiente, por hora de salida.
  function tabla(f) {
    if (D.tablas.has(f)) return D.tablas.get(f);
    const ks = [0, 1].map((op) => [-1, 0, 1].map((x) => diaDe(masDias(f, x), op).k));
    const t = D.rutas.map((r) => {
      const v = [];
      ks[r.linea.op].forEach((k, j) => {
        if (k < 0) return;
        for (const [d, p, ...sal] of r.grupos) if ((D.dias[d] >> BigInt(k)) & 1n) for (const s of sal) { const m = s + (j - 1) * 1440; if (m > -300 && m < 2160) v.push([m, r.perfiles[p]]); }
      });
      return v.sort((a, b) => a[0] - b[0]);
    });
    if (D.tablas.size > 3) D.tablas.clear();
    D.tablas.set(f, t);
    return t;
  }
  // Primer viaje de la ruta que pasa por su parada k a partir de t.
  function siguiente(v, k, t) {
    let m = null;
    for (const x of v) { const h = x[0] + x[1][k]; if (h >= t && (!m || h < m[0] + m[1][k])) m = x; if (x[0] >= t) break; }
    return m;
  }
  function anterior(v, i, j, hasta) { // el último que llega a j antes de «hasta»
    let m = null;
    for (const x of v) if (x[0] + x[1][j] <= hasta && (!m || x[0] + x[1][i] > m[0] + m[1][i])) m = x;
    return m;
  }

  // ---------- cálculo por rondas: cada ronda es un vehículo más ----------
  function rondas(tab, A, B, t0, vetadas, evitar) {
    const N = D.paradas.length, mejor = new Float64Array(N).fill(Infinity), capas = [];
    let marcadas = new Set(), capa = { h: new Float64Array(N).fill(Infinity), de: new Array(N) };
    for (const [i, w] of A) { capa.h[i] = mejor[i] = t0 + w; capa.de[i] = null; marcadas.add(i); }
    capas.push(capa);
    let tope = Infinity;
    const salidas = [];
    for (let r = 1; r <= RONDAS && marcadas.size; r++) {
      const previa = capa, cola = new Map();
      capa = { h: new Float64Array(N).fill(Infinity), de: new Array(N), en: new Array(N) }; // «en»: cómo se llega en vehículo; «de»: lo mejor, también andando
      for (const p of marcadas) for (const [ru, k] of D.paradas[p].rutas) if (!vetadas.has(ru.linea.n) && !(cola.get(ru.i) <= k)) cola.set(ru.i, k);
      const nuevas = new Set();
      for (const [ri, k0] of cola) {
        const ru = D.rutas[ri], v = tab[ri];
        let x = null, sube = -1;
        for (let k = k0; k < ru.paradas.length; k++) {
          const p = ru.paradas[k];
          if (x) {
            const h = x[0] + x[1][k];
            if (h < mejor[p] && h < tope) { mejor[p] = capa.h[p] = h; capa.de[p] = capa.en[p] = { ru, x, i: sube, j: k, h }; nuevas.add(p); }
          }
          if (previa.h[p] < Infinity && !(r > 1 && evitar.has(p))) {
            const listo = previa.h[p] + (r > 1 ? MARGEN : 0);
            if (!x || listo < x[0] + x[1][k]) { const y = siguiente(v, k, listo); if (y && (!x || y[0] + y[1][k] < x[0] + x[1][k])) { x = y; sube = k; } }
          }
        }
      }
      // Andar entre paradas cercanas.
      const llegadas = [...nuevas].map((p) => [p, capa.h[p]]);
      for (const [p, h] of llegadas) for (const [q, w] of D.paradas[p].vecinas) if (h + w < mejor[q.i]) { mejor[q.i] = capa.h[q.i] = h + w; capa.de[q.i] = { pie: p, w }; nuevas.add(q.i); }
      capas.push(capa);
      let fin = null;
      for (const [i, w] of B) if (capa.en[i] && capa.en[i].h + w < (fin?.h ?? tope)) fin = { i, w, h: capa.en[i].h + w };
      if (fin) { tope = fin.h; salidas.push([r, fin]); }
      marcadas = nuevas;
    }
    return salidas.map(([r, fin]) => {
      const tramos = [];
      let p = fin.i, k = r;
      while (k > 0) {
        let d = k === r ? capas[k].en[p] : capas[k].de[p], w = 0;
        if (d.pie !== undefined) { w = d.w; p = d.pie; d = capas[k].en[p]; }
        tramos.unshift({ ru: d.ru, x: d.x, i: d.i, j: d.j, despues: w });
        p = d.ru.paradas[d.i]; k--;
      }
      return { tramos, wa: A.get(p), wb: fin.w };
    });
  }

  const hora = (v, k) => v[0] + v[1][k];
  // castigo(lat, lon): minutos que «cuesta» esperar en esa parada; 8 o más, no se hace transbordo ahí.
  function buscar({ de, a, fecha, min, castigo, orden = (l) => l }) {
    const tab = tabla(fecha);
    const cerca = (p) => {
      for (const radio of [ACCESO, 2500]) {
        let l = D.paradas.map((q) => ({ q, m: Rutas.metrosEntre(p, [q.lat, q.lon]) })).filter((x) => x.m <= radio && x.q.rutas.length);
        const buenas = l.filter((x) => castigo(x.q.lat, x.q.lon) < 8);
        if (buenas.length) l = buenas;
        if (l.length) return new Map(l.map((x) => [x.q.i, x.m * ANDAR]));
      }
      return new Map();
    };
    const A = cerca(de), B = cerca(a);
    if (!A.size || !B.size) return [];
    const evitar = new Set(D.paradas.filter((p) => castigo(p.lat, p.lon) >= 8).map((p) => p.i));
    const aPie = Rutas.metrosEntre(de, a) * ANDAR, res = new Map();
    const guarda = (s) => {
      // Se ajusta de atrás adelante: el último vehículo que llega a tiempo, para no esperar de más en el transbordo.
      const t = s.tramos.map((x) => ({ ...x }));
      for (let i = t.length - 2; i >= 0; i--) { const s2 = t[i + 1], y = anterior(tab[t[i].ru.i], t[i].i, t[i].j, hora(s2.x, s2.i) - t[i].despues - MARGEN); if (y) t[i].x = y; }
      const sale = hora(t[0].x, t[0].i) - s.wa, u = t[t.length - 1], llega = hora(u.x, u.j) + s.wb;
      if (sale < min - 0.01 || llega - sale > Math.max(1.6 * aPie, 45) && s.wa + s.wb >= aPie * 0.8 || s.wa + s.wb >= aPie * 0.95) return null;
      const andando = s.wa + s.wb + t.reduce((m, x) => m + x.despues, 0);
      const feo = t.reduce((m, x) => m + castigo(...sitio(x, x.i)) + castigo(...sitio(x, x.j)) * 0.5, 0);
      const nota = llega - sale + (sale - min) * 0.7 + andando * 0.5 + (t.length - 1) * 6 + feo;
      const o = { sale, llega, wa: s.wa, wb: s.wb, nota, dura: llega - sale, tramos: t.map((x) => vestir(x, tab)) };
      const k = o.tramos.map((x) => x.linea.n).join('>'), ya = res.get(k);
      if (!ya || o.nota < ya.nota) res.set(k, o);
      return o;
    };
    const lanza = (t0, vetadas) => rondas(tab, A, B, t0, vetadas, evitar).map(guarda).filter(Boolean);
    const veto = new Set();
    let t = min;
    // Varias pasadas: más tarde y sin las líneas ya encontradas, para que haya donde elegir.
    for (let v = 0; v < 5; v++) { const l = lanza(t, veto); if (!l.length) break; t = Math.max(t + 5, Math.min(...l.map((x) => x.sale)) + 1); if (t > min + 90) break; }
    for (let v = 0; v < 4; v++) { const p = [...res.values()].sort((x, y) => x.nota - y.nota).find((o) => !o.tramos.some((x) => veto.has(x.linea.n))); if (!p) break; veto.add(p.tramos.reduce((m, x) => (x.llega - x.sale > m.llega - m.sale ? x : m)).linea.n); lanza(min, veto); }
    const l = [...res.values()].sort((x, y) => x.nota - y.nota);
    if (!l.length) return [];
    // Fuera las que no compensan de ninguna manera frente a la primera.
    return orden(l.filter((o) => o.dura <= l[0].dura * 3 + 40 && o.nota <= l[0].nota * 1.9 + 25 && !l.some((p) => p !== o && p.sale >= o.sale && p.llega <= o.llega && p.tramos.length <= o.tramos.length && p.wa + p.wb <= o.wa + o.wb && p.nota < o.nota)), (o) => o.nota).slice(0, 6);
  }
  const sitio = (x, k) => { const p = D.paradas[x.ru.paradas[k]]; return [p.lat, p.lon]; };
  function vestir({ ru, x, i, j, despues }, tab) {
    const luego = tab[ru.i].map((v) => hora(v, i)).filter((h) => h > hora(x, i) + 0.5).sort((a, b) => a - b).slice(0, 3);
    return { linea: ru.linea, destino: ru.destino, ruta: ru, i, j, sale: hora(x, i), llega: hora(x, j), sube: D.paradas[ru.paradas[i]], baja: D.paradas[ru.paradas[j]], paradas: ru.paradas.slice(i, j + 1).map((p, n) => ({ ...D.paradas[p], h: hora(x, i + n) })), luego, despues };
  }
  // «Cada N min», solo si los siguientes salen a un ritmo parecido.
  function cada(t) {
    const h = [t.sale, ...t.luego], s = h.slice(1).map((x, i) => x - h[i]);
    return s.length >= 2 && Math.max(...s) - Math.min(...s) <= 6 && Math.max(...s) <= 65 ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0;
  }
  // Dibujo del recorrido entre dos paradas de una ruta.
  function trazo(ru, i = 0, j = ru.paradas.length - 1) {
    if (!ru.linea_) { const [marcas, l] = ru.trazo, p = []; let a = 0, b = 0; for (let k = 0; k < l.length; k += 2) { a += l[k]; b += l[k + 1]; p.push([a / 1e5, b / 1e5]); } ru.linea_ = p; ru.marcas_ = marcas; }
    const l = ru.linea_.slice(ru.marcas_[i], ru.marcas_[j] + 1);
    return l.length > 1 ? l : [i, j].map((k) => { const p = D.paradas[ru.paradas[k]]; return [p.lat, p.lon]; });
  }

  // Punto del recorrido que está a esos metros antes de la parada i: por ahí va un vehículo del que solo se sabe la distancia.
  function atras(ru, i, metros) {
    if (!i) return null;
    const l = trazo(ru, 0, i);
    let s = metros;
    for (let k = l.length - 1; k > 0; k--) { const d = Rutas.metrosEntre(l[k], l[k - 1]); if (d >= s) { const u = s / (d || 1); return [l[k][0] + u * (l[k - 1][0] - l[k][0]), l[k][1] + u * (l[k - 1][1] - l[k][1])]; } s -= d; }
    return null;
  }

  // ---------- una parada: próximas salidas ----------
  function proximas(p, fecha, min, max = 8) {
    const tab = tabla(fecha), l = [], vistos = new Set();
    for (const [ru, k] of p.rutas) {
      if (k === ru.paradas.length - 1) continue; // última parada: aquí solo se baja
      for (const v of tab[ru.i]) { const h = hora(v, k), id = `${ru.linea.n}|${ru.destino}|${Math.round(h)}`; if (h >= min - 1 && h < min + 1440 && !vistos.has(id)) { vistos.add(id); l.push({ linea: ru.linea, destino: ru.destino, h }); } }
    }
    return l.sort((a, b) => a.h - b.h).slice(0, max);
  }

  // ---------- tiempo real ----------
  const EMT = 'https://www.emtpalma.cat/maas/api/v1/', TIB = 'https://vigia-avisos.netlify.app/tib?parada=';
  const memoria = new Map();
  let llave = null;
  try { llave = localStorage.getItem('emt'); } catch { /* navegación privada */ }
  async function pedir(u, o) { const r = await fetch(u, { signal: AbortSignal.timeout(9000), credentials: 'omit', ...o }); if (!r.ok) throw Object.assign(new Error(u + ' ' + r.status), { status: r.status }); return r.json(); }
  async function llaveEMT() {
    // La EMT da una llave anónima a cada móvil: un número al azar, sin ningún dato personal.
    const azar = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const d = await pedir(EMT + 'user/create-user-anonimous', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userTypeId: 1, languageId: 1, deviceTypeId: 3, tokenDevice: azar }) });
    llave = d.bearerToken;
    if (!llave) throw new Error('EMT sin llave');
    try { localStorage.setItem('emt', llave); } catch { /* navegación privada */ }
  }
  async function vivoEMT(codigo, otra) {
    if (!llave) await llaveEMT();
    try {
      const d = await pedir(`${EMT}agency/stops/${codigo}/timestr`, { headers: { authorization: 'Bearer ' + llave } }), { min } = ahora(), s = new Date().getSeconds() / 60;
      return d.flatMap((l) => (l.vehicles || []).map((v) => ({ linea: String(l.lineCode), destino: v.destination || l.head || '', h: min + s + v.seconds / 60, metros: v.meters, real: true, gps: null })));
    } catch (e) { if ((e.status === 401 || e.status === 403) && !otra) { llave = null; return vivoEMT(codigo, true); } throw e; }
  }
  async function vivoTIB(codigo) {
    const d = await pedir(TIB + codigo), { fecha, min } = ahora(), aMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    return d.salidas.map((x) => {
      const prevista = aMin(x.prevista) + (x.dia > fecha ? 1440 : 0);
      let h = x.hora ? aMin(x.hora) : prevista;
      if (h < prevista - 720) h += 1440;
      return { linea: x.linea, destino: x.destino, h, prevista, viaje: x.viaje, real: !!x.hora, gps: x.lat ? [x.lat, x.lon] : null, demanda: x.demanda };
    }).filter((x) => x.h >= min - 1);
  }
  // Salidas de una parada ahora mismo. Se recuerdan 20 segundos para no repetir peticiones.
  function vivo(p) {
    const ya = memoria.get(p.i);
    if (ya && Date.now() - ya.t < 20000) return ya.p;
    const q = (p.op ? vivoEMT(p.codigo) : vivoTIB(p.codigo)).then((l) => l.sort((a, b) => a.h - b.h));
    memoria.set(p.i, { t: Date.now(), p: q });
    return q;
  }
  const nombreLinea = (n) => String(n).replace(/^L/i, '').replace(/^0+(?=\d)/, '').toUpperCase();
  const misma = (a, b) => nombreLinea(a) === nombreLinea(b);
  // De las salidas en directo, la que corresponde a un viaje del horario: misma línea y la hora más parecida.
  function casar(l, t) {
    const c = l.filter((x) => misma(x.linea, t.linea.n)).map((x) => ({ x, d: Math.abs((x.prevista ?? x.h) - t.sale) })).sort((a, b) => a.d - b.d)[0];
    return c && c.d <= (c.x.prevista !== undefined ? 6 : 20) ? c.x : null;
  }

  return { cargar, ahora, masDias, buscar, cada, trazo, atras, proximas, vivo, casar, misma, copiado, festivo, get datos() { return D; } };
})();
