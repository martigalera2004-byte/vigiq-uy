// Qué hacer: sitios guardados, a los que ya se ha ido, y el viaje. Solo en este móvil. La única excepción es el enlace de «Compartir», que hace y envía la persona.
const Plan = (() => {
  const MAX = 200, texto = (t, n) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null), lista = (l, n, f) => (Array.isArray(l) ? l.slice(0, n).map(f).filter(Boolean) : []);
  const es = (r, t) => (typeof t === 'string' && r.test(t) ? t : ''), DIA = /^\d{4}-\d\d-\d\d$/;
  // Lo que se lee, o llega de otro móvil, se revisa entero.
  const sitio = (x) => { const n = texto(x?.n, 90), lat = num(x?.lat), lon = num(x?.lon); return n ? { n, ...(lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {}) } : null; };
  const parada = (x) => { const s = sitio(x); return s && { ...s, h: es(/^([01]\d|2[0-3]):[0-5]\d$/, x.h) || '12:00', por: texto(x.por, 220), z: texto(x.z, 60), ...(x.idea ? { idea: true } : {}), ...(x.mio ? { mio: true } : {}) }; };
  // Un punto del viaje: un sitio donde se duerme («noches») o solo se pasa el día (0 noches), y entonces «o» dice qué día.
  // Cada punto tiene sus días, el de llegada y el de salida incluidos; van todos seguidos en «dias», por orden de punto. Dos puntos pueden caer el mismo día del calendario.
  const MAX_DIAS = 31, MAX_PUNTOS = 20, MAX_VIAJES = 30, unDia = (d) => ({ titulo: texto(d?.titulo, 60), p: lista(d?.p, 12, parada) }), vacio = () => ({ titulo: '', p: [] });
  const entero = (x, max, si) => Math.max(0, Math.min(max, Math.round(num(x) ?? si)));
  // Dónde se duerme en un punto: un nombre y, si se sabe, la dirección y el sitio. No va nunca en el enlace de «Compartir».
  const casa = (x) => { const s = sitio(x), dir = texto(x?.dir, 120); return s && { ...s, ...(dir ? { dir } : {}) }; };
  const punto = (x) => { const s = sitio(x), c = x?.casa ? casa(x.casa) : null; return s && s.lat !== undefined ? { ...s, noches: entero(x.noches, MAX_DIAS - 1, 0), o: entero(x.o, MAX_DIAS - 1, 0), ...(c ? { casa: c } : {}), ...(x.noches === undefined ? { d: entero(x.d, MAX_DIAS, 1) } : {}) } : null; };
  const ANTES = { montevideo: ['Montevideo', -34.9059, -56.1913], costa: ['Punta del Este', -34.9632, -54.944], mallorca: ['Palma', 39.5696, 2.6501] };
  // En qué día del calendario cae cada punto. Donde se duerme se empieza el día que se sale del anterior. El que solo pasa el día cuelga del último sitio donde se duerme («base»): «o» son los días desde que se llegó allí.
  function colocar(l) {
    let base = null, hoy = 0;
    return l.map((x, i) => {
      if (!i && x.o) x = { ...x, o: 0 }; // el viaje empieza en el primer punto
      if (x.noches) { const desde = base ? hoy : Math.max(hoy, x.o); base = { desde, noches: x.noches }; hoy = desde + x.noches; return { ...x, o: x.o, desde, base: null }; }
      const o = base ? Math.min(x.o, base.noches) : x.o, desde = (base ? base.desde : 0) + o, r = { ...x, o, desde, base };
      if (!base) hoy = Math.max(hoy, desde);
      return r;
    });
  }
  // Hasta diciembre de 2026 cada punto tenía «d» días, uno detrás de otro. Se conservan las fechas de cada uno: el último día en un sitio pasa a ser el de llegada al siguiente.
  function deAntes(puntos, dias) {
    let i = 0, base = null;
    const nd = [], np = puntos.map(({ d = 1, ...x }, q) => {
      d = Math.min(d, MAX_DIAS - i);
      const suyos = dias.slice(i, i + d), ultimo = !puntos.slice(q + 1).length, noches = Math.max(0, ultimo ? d - 1 : d), y = { ...x, noches, o: noches ? 0 : i - (base ?? 0) };
      for (let j = 0; j <= noches; j++) nd.push(suyos[j] || vacio());
      if (noches) base = i;
      i += d;
      return y;
    });
    return [np, nd];
  }
  function viaje(v) {
    if (!v || typeof v !== 'object') return null;
    let puntos = lista(v.puntos, MAX_PUNTOS, punto), dias = lista(v.dias, MAX_DIAS + MAX_PUNTOS, unDia);
    // Los viajes de antes no tenían puntos, solo destino y fechas: si ya había planes, se quedan todos en un punto.
    if (!v.puntos) { const a = dias.some((d) => d.p.length) && ANTES[v.donde?.[0]]; if (a) puntos = [{ n: a[0], lat: a[1], lon: a[2], d: dias.length }]; }
    if (puntos.some((x) => x.d !== undefined)) [puntos, dias] = deAntes(puntos, dias);
    // Ningún punto se sale del calendario: se recortan las noches que no quepan.
    const suyos = []; let i = 0;
    for (const x of puntos) { const l = dias.slice(i, (i += x.noches + 1)); suyos.push(l); }
    for (let q = 0; q < puntos.length; q++) { const p = colocar(puntos)[q]; if (p.desde + p.noches >= MAX_DIAS) puntos[q] = { ...puntos[q], noches: Math.max(0, MAX_DIAS - 1 - p.desde) }; }
    puntos = colocar(puntos).map(({ desde, base, ...x }) => x);
    dias = puntos.flatMap((x, q) => Array.from({ length: x.noches + 1 }, (_, j) => suyos[q][j] || vacio()));
    return { ...(es(/^[a-z0-9]{4,12}$/, v.id) ? { id: v.id } : {}), desde: es(DIA, v.desde), puntos, gustos: lista(v.gustos, 9, (x) => es(/^[a-z]{3,12}$/, x)), ritmo: ['tranquilo', 'normal', 'tope'].includes(v.ritmo) ? v.ritmo : 'normal', dias };
  }
  // Cada punto con lo suyo, para poder moverlo, alargarlo o quitarlo sin perder lo apuntado en los demás. «desde»: día del calendario; «i0»: su primer hueco en «dias»; «d»: cuántos días toca.
  const porPuntos = (v) => { let i = 0; return colocar(v.puntos).map((x) => ({ ...x, d: x.noches + 1, i0: i, dias: v.dias.slice(i, (i += x.noches + 1)) })); };
  const dePuntos = (v, l) => ({ ...v, puntos: l.map(({ n, lat, lon, noches, o, casa: c }) => ({ n, lat, lon, noches, o, ...(c ? { casa: c } : {}) })), dias: l.flatMap((x) => Array.from({ length: x.noches + 1 }, (_, j) => x.dias[j] || vacio())) });
  // Días del calendario que ocupa el viaje, y en cuál cae un hueco de «dias».
  const cuantos = (v) => colocar(v.puntos).reduce((m, x) => Math.max(m, x.desde + x.noches + 1), 0);
  const enCalendario = (v, i) => { const x = porPuntos(v).find((y) => i >= y.i0 && i < y.i0 + y.d); return x ? x.desde + i - x.i0 : 0; };
  // El viaje como un tablero: cada día y, debajo, las tarjetas de ese día (donde se duerme, el día que se llega). En orden: {c: día} o {q: punto, c: día}.
  function tablero(v) {
    const l = colocar(v.puntos), t = [];
    // Si no se duerme en ningún sitio, un día más al final, para poder llevar algo allí.
    const n = Math.min(MAX_DIAS, cuantos(v) + (l.some((x) => x.noches) ? 0 : 1));
    for (let c = 0; c < n; c++) { t.push({ c }); l.forEach((x, q) => { if (x.desde === c) t.push({ q, c }); }); }
    return t;
  }
  // Suelta el punto q en el día c, con las tarjetas «arriba» por encima. Las excursiones de un sitio donde se duerme van con él.
  // Devuelve {v, q}: el viaje nuevo y dónde ha quedado el punto.
  function mover(v, q, c, arriba) {
    const l = porPuntos(v), orden = tablero(v).filter((t) => t.q !== undefined).map((t) => t.q), sube = new Set(arriba), jefe = (i) => (l[i].noches ? i : l.slice(0, i).findLastIndex((y) => y.noches)), x = l[q];
    const primera = l.find((y) => y.noches), dia = new Map(orden.map((i) => [i, l[i].desde])), o = new Map(orden.map((i) => [i, l[i].o])), otros = orden.filter((i) => i !== q);
    let sec;
    if (!x.noches) {
      sec = [...otros.filter((i) => sube.has(i)), q, ...otros.filter((i) => !sube.has(i))];
      const b = sec.slice(0, sec.indexOf(q)).findLast((i) => l[i].noches);
      dia.set(q, c); o.set(q, b === undefined ? c : c - l[b].desde);
    } else {
      const mias = orden.filter((i) => jefe(i) === q), sueltas = orden.filter((i) => jefe(i) < 0), jefes = orden.filter((i) => l[i].noches && i !== q), grupo = (j) => orden.filter((i) => jefe(i) === j), antes = jefes.filter((j) => sube.has(j));
      if (antes.length) sec = [...sueltas, ...antes.flatMap(grupo), ...mias, ...jefes.filter((j) => !sube.has(j)).flatMap(grupo)];
      else {
        // Delante de todo lo demás: lo que quede por debajo y no colgaba de nadie pasa a colgar de aquí.
        const quedan = sueltas.filter((i) => sube.has(i)), bajan = sueltas.filter((i) => !sube.has(i));
        for (const i of bajan) o.set(i, Math.max(0, l[i].desde - c));
        sec = [...quedan, q, ...[...mias.slice(1), ...bajan].sort((a, b) => o.get(a) - o.get(b)), ...jefes.flatMap(grupo)];
        dia.set(q, c);
      }
    }
    // El viaje empieza en la primera tarjeta: si queda algún día vacío delante, se quita.
    const p1 = sec.findIndex((i) => l[i].noches), sinBase = p1 < 0 ? sec : sec.slice(0, p1), quita = sinBase.length ? Math.min(...sinBase.map((i) => dia.get(i))) : 0;
    for (const i of sinBase) o.set(i, dia.get(i) - quita);
    if (p1 >= 0) o.set(sec[p1], sinBase.length ? Math.max(0, (sec[p1] === q ? c : primera.desde) - quita) : 0);
    return { v: viaje(dePuntos(v, sec.map((i) => ({ ...l[i], o: Math.max(0, o.get(i)) })))), q: sec.indexOf(q) };
  }
  // El punto q pasa a ir del día «a» al «b» (el mismo: solo a pasar el día) y los demás se recolocan. «a» puede ser negativo: el viaje empieza antes.
  // Las demás estancias conservan sus noches, menos la de justo antes, que se estira o se encoge si hace falta para que no quede ningún hueco.
  // Devuelve {v, q}, o {fallo} si algo no cabe.
  function fechas(v, q, a, b) {
    const l = porPuntos(v).map((x, i) => ({ ...x, i })), x = l[q], n = b - a, otras = l.filter((y) => y.noches && y !== x), primera = l.find((y) => y.noches);
    let lleno = null;
    const con = (y, k) => {
      if (k === y.noches) return y;
      const dias = y.dias.slice(0, k + 1), sobran = y.dias.slice(k + 1).flatMap((d) => d.p);
      if (sobran.length) { if (dias[k].p.length + sobran.length > 12) lleno = y; dias[k] = { ...dias[k], p: [...dias[k].p, ...sobran].sort((c, d) => c.h.localeCompare(d.h)) }; }
      return { ...y, noches: k, dias };
    };
    let T = primera ? primera.desde : 0, yo = con(x, n), orden = otras;
    if (n) {
      const S = [0]; for (const y of otras) S.push(S.at(-1) + y.noches);
      const d = a - T, era = otras.filter((y) => y.i < q).length;
      let k = 0;
      // La primera estancia puede retrasar el viaje entero; las demás se meten donde menos haya que tocar.
      if (d > 0 && otras.length && !(x === primera && (d <= S[1] / 2 || d > S.at(-1)))) for (let j = 1; j < S.length; j++) if (d > S[j - 1] && (!k || Math.abs(S[j] - d) < Math.abs(S[k] - d) || (Math.abs(S[j] - d) === Math.abs(S[k] - d) && j === era))) k = j;
      if (!k) T = a;
      orden = [...otras.slice(0, k).map((y, j) => (j === k - 1 ? con(y, d - S[j]) : y)), yo, ...otras.slice(k)];
    }
    if (lleno) return { fallo: `Antes quita algo de lo que tienes apuntado en ${lleno.n}: no cabe todo en menos días.` };
    let c = T; const bases = orden.map((y) => { const r = { y, desde: c, hasta: c + y.noches, van: [] }; c = r.hasta; return r; });
    // Las excursiones: las de cada estancia van con ella; la que cambia, donde caiga su día.
    const sueltas = [], cuelga = (y, dia) => {
      if (!bases.length || dia < bases[0].desde) return sueltas.push({ y, dia });
      const r = bases.find((z) => z.y.i === y.casa && dia >= z.desde && dia <= z.hasta) || bases.findLast((z) => z.desde <= dia && dia < z.hasta) || bases.at(-1);
      r.van.push({ y, o: Math.min(dia, r.hasta) - r.desde });
    };
    let casa = -1;
    for (const y of l) {
      if (y.noches) { casa = y.i; if (y !== x || n) continue; }
      if (y === x) { if (!n) cuelga({ ...yo, casa }, a); continue; }
      const r = y.base && bases.find((z) => z.y.i === casa);
      if (r) r.van.push({ y, o: Math.min(y.o, r.y.noches) }); else cuelga({ ...y, casa: -1 }, y.base && casa === q ? a : y.desde);
    }
    sueltas.sort((c1, c2) => c1.dia - c2.dia);
    const cero = Math.min(...sueltas.map((z) => z.dia), ...bases.slice(0, 1).map((z) => z.desde));
    const sale = [...sueltas.map((z) => ({ ...z.y, o: z.dia - cero })), ...bases.flatMap((z, j) => [{ ...z.y, o: j ? 0 : z.desde - cero }, ...z.van.sort((c1, c2) => c1.o - c2.o).map((e) => ({ ...e.y, o: e.o }))])];
    const w = dePuntos({ ...v, desde: v.desde && cero ? new Date(Date.parse(v.desde + 'T12:00:00Z') + cero * 864e5).toISOString().slice(0, 10) : v.desde }, sale);
    return cuantos(w) > MAX_DIAS ? { fallo: `Caben ${MAX_DIAS} días como mucho.` } : { v: viaje(w), q: sale.findIndex((y) => y.i === q) };
  }
  // De un enlace, o de un mensaje entero que lo lleve, al viaje. Se revisa todo: puede venir de cualquiera.
  function deEnlace(texto, conocidos) {
    const corto = /#v=([\w-]{6,20000})/.exec(texto || '');
    if (corto) { const v = viaje(Enlace.abrir(corto[1], conocidos)); return v?.puntos.length ? v : null; }
    // Los primeros enlaces, más largos, siguen valiendo.
    const m = /#viaje=([\w-]{8,20000})/.exec(texto || '');
    if (!m) return null;
    try {
      const [n, desde, puntos, dias] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
      if (n !== 1 || !Array.isArray(puntos) || !Array.isArray(dias)) return null;
      const v = viaje({ desde, puntos: puntos.map(([n, lat, lon, noches, o]) => ({ n, lat, lon, noches: num(noches) ?? 0, o })), dias: dias.map((d) => ({ p: d.map(([h, n, lat, lon, k]) => ({ h, n, ...(lat && lon ? { lat, lon } : {}), idea: !!(k & 1), mio: !!(k & 2) })) })) });
      return v.puntos.length ? v : null;
    } catch { return null; }
  }
  const limpio = (x) => ({ guardados: lista(x?.guardados, MAX, sitio), idos: lista(x?.idos, MAX, sitio), viaje: viaje(x?.viaje), viajes: lista(x?.viajes, 2 * MAX_VIAJES, (y) => { const v = viaje(y); return v?.id && v.puntos.length ? v : null; }) });
  const normal = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // El mismo sitio: igual nombre y, si se sabe dónde están los dos, a menos de unos 300 m.
  const mismo = (a, b) => normal(a.n) === normal(b.n) && (a.lat === undefined || b.lat === undefined || (Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004));
  const igual = (a, b) => JSON.stringify([a.desde, a.puntos, a.dias]) === JSON.stringify([b.desde, b.puntos, b.dias]);
  // Todos los viajes están en una sola lista, «viajes»; «viaje» es el que se ve, que es uno de ellos.
  const nuevoId = (l) => { let n = Date.now(); while (l.some((x) => x.id === n.toString(36))) n++; return n.toString(36); };
  // Antes había que guardarlos a mano. El que estaba a la vista entra en la lista; si se había cambiado después de guardarlo, los dos se quedan.
  function enLista(g) {
    const v = g.viaje, y = v?.puntos.length && g.viajes.find((x) => x.id === v.id);
    if (!v?.puntos.length || (y && igual(v, y))) return g;
    const id = y || !v.id ? nuevoId(g.viajes) : v.id;
    return { ...g, viaje: { ...v, id }, viajes: [{ ...v, id }, ...g.viajes] };
  }
  const leido = (x) => enLista(limpio(x));
  let d = limpio(null);
  try { d = leido(JSON.parse(localStorage.getItem('plan'))); } catch { /* navegación privada */ }
  const guardar = () => { try { localStorage.setItem('plan', JSON.stringify(d)); return true; } catch { return false; } };
  const esta = (k, x) => d[k].some((y) => mismo(x, y));
  return {
    mismo, guardar, porPuntos, dePuntos, cuantos, enCalendario, tablero, mover, fechas, deEnlace, diaVacio: vacio, MAX_DIAS, MAX_PUNTOS, MAX_VIAJES,
    get guardados() { return d.guardados; }, get idos() { return d.idos; }, get viaje() { return d.viaje; }, get viajes() { return d.viajes; },
    get vacio() { return !d.guardados.length && !d.idos.length && !d.viaje && !d.viajes.length; },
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
    // Pone el viaje que se ve y lo guarda en la lista. Si se le quitan todos los puntos, sale de ella.
    ponerViaje(v) {
      const w = v && viaje(v);
      if (w?.puntos.length) {
        w.id ||= nuevoId(d.viajes);
        const i = d.viajes.findIndex((x) => x.id === w.id);
        d.viajes = i < 0 ? [w, ...d.viajes] : d.viajes.map((x) => (x.id === w.id ? w : x));
      } else if (w?.id) d.viajes = d.viajes.filter((x) => x.id !== w.id);
      d.viaje = w;
      return guardar();
    },
    // El mismo viaje, aunque el identificador o los gustos sean otros.
    esIgual(a, b) { const f = (v) => JSON.stringify([v.desde, v.puntos.map((x) => [x.n, x.lat.toFixed(3), x.lon.toFixed(3), x.noches, x.o]), v.dias.map((y) => y.p.map((s) => [s.n, s.h]))]); return !!a && !!b && f(a) === f(b); },
    get lleno() { return d.viajes.length >= MAX_VIAJES; },
    // Guarda uno que no es el que se está viendo. Devuelve su identificador, o null si no caben más.
    sumarViaje(v) {
      const ya = d.viajes.find((x) => this.esIgual(x, v));
      if (ya) return ya.id;
      if (this.lleno) return null;
      const id = nuevoId(d.viajes); d.viajes = [...d.viajes, { ...v, id }]; guardar(); return id;
    },
    abrirViaje(id) { const v = d.viajes.find((x) => x.id === id); if (v) d.viaje = v; return guardar(); },
    quitarViaje(id) { d.viajes = d.viajes.filter((x) => x.id !== id); if (d.viaje?.id === id) d.viaje = null; return guardar(); },
    copia: () => d,
    // Junta lo que llega de otro móvil con lo que hay. El viaje de aquí no se pisa.
    juntar(x) {
      const n = leido(x);
      let c = 0;
      for (const k of ['guardados', 'idos']) for (const s of n[k]) if (!esta(k, s) && d[k].length < MAX) { d[k].push(s); c++; }
      for (const v of n.viajes) if (d.viajes.length < MAX_VIAJES && !d.viajes.some((y) => y.id === v.id)) { d.viajes.push(v); c++; }
      if (n.viaje && !d.viaje?.puntos.length) d.viaje = d.viajes.find((y) => y.id === n.viaje.id) || null;
      if (c) guardar();
      return c;
    },
    borrar() { d = limpio(null); },
  };
})();
