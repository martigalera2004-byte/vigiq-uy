// Dibujo del mapa (OpenFreeMap) y su copia para usarlo sin conexión.
// MapLibre pide todo con el protocolo «vigia://»: primero se mira lo guardado en el móvil y, si no está, se descarga.
const Mapa = (() => {
  'use strict';
  const BASE = 'https://tiles.openfreemap.org/', CAJA = 'vigia-mapa';
  const ESTILO = { dia: 'styles/liberty', noche: 'styles/fiord' };
  const LETRAS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic'], RANGOS = ['0-255', '256-511', '8192-8447'];
  const hayCaja = typeof caches !== 'undefined';
  let caja = null, plantilla = null, lista = null;
  const abrir = () => (caja ||= hayCaja ? caches.open(CAJA) : Promise.reject(new Error('sin almacén')));
  const llave = (ruta) => BASE + encodeURI(decodeURI(ruta));
  const guardado = (ruta) => (hayCaja ? abrir().then((c) => c.match(llave(ruta))).catch(() => undefined) : Promise.resolve());

  // Los cuadros llevan en la dirección la fecha de los datos, que cambia cada semana: se pregunta una vez.
  const direccion = async (ruta) => {
    if (!ruta.startsWith('planet/')) return llave(ruta);
    plantilla ||= fetch(BASE + 'planet').then((r) => { if (!r.ok) throw new Error('mapa ' + r.status); return r.json(); }).then((d) => d.tiles[0]).catch((e) => { plantilla = null; throw e; });
    const [, z, x, y] = ruta.split('/');
    return (await plantilla).replace('{z}', z).replace('{x}', x).replace('{y}', y);
  };
  async function traer(ruta, signal) {
    const r = await fetch(await direccion(ruta), { signal });
    if (!r.ok) throw new Error(`mapa ${r.status}`);
    return r;
  }
  if (typeof maplibregl !== 'undefined') {
    maplibregl.addProtocol('vigia', async (p, corte) => {
      const ruta = p.url.slice('vigia://'.length);
      const r = (await guardado(ruta)) || (await traer(ruta, corte.signal));
      return { data: p.type === 'json' ? await r.json() : await r.arrayBuffer() };
    });
  }
  async function estilo(momento) {
    const ruta = ESTILO[momento], r = (await guardado(ruta)) || (await traer(ruta, AbortSignal.timeout?.(12000)));
    const s = JSON.parse((await r.text()).replaceAll(BASE, 'vigia://'));
    s.sources.openmaptiles = { type: 'vector', tiles: ['vigia://planet/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14 };
    if (!s.layers.some((l) => l['source-layer'] === 'poi')) s.layers.push(...iconosDeNoche());
    return calmar(s, TONOS[momento]);
  }
  // Mapa cálido y apagado, para que destaquen las zonas y los caminos. Un color por tipo de cosa, sin amarillos ni naranjas.
  const TONOS = {
    dia: { suelo: '#f3ede3', pueblo: '#ede5d9', verde: '#e0e3d2', arena: '#efe6d3', agua: '#c7d8da', casa: '#e5dbcf', calle: '#fffdf9', orilla: '#dcd2c5', senda: '#e9e0d3', tren: '#cbc1b5', raya: '#a99f97', letra: '#57505e', halo: '#f7f1e8', mar: '#5f7f87', dibujo: 0.7, relieve: 0.35 },
    noche: { suelo: '#23212b', pueblo: '#282531', verde: '#262b2d', arena: '#2b2831', agua: '#17232b', casa: '#2f2c39', calle: '#423d4d', orilla: '#2b2834', senda: '#34303e', tren: '#3a3644', raya: '#6f667a', letra: '#c9bfc8', halo: '#1e1c26', mar: '#7f9ba4', dibujo: 0.7, relieve: 0 },
  };
  function calmar(s, t) {
    for (const l of s.layers) {
      const p = l.paint ||= {}, id = l.id;
      if (l.type === 'background') p['background-color'] = t.suelo;
      else if (l.type === 'raster') { p['raster-saturation'] = -0.7; p['raster-opacity'] = t.relieve; }
      else if (l.type === 'fill') {
        if (p['fill-pattern']) { p['fill-opacity'] = 0.25; continue; }
        const verde = /wood|grass|park|wetland|pitch|track|cemetery/.test(id);
        p['fill-color'] = /^water/.test(id) ? t.agua : verde ? t.verde : /sand/.test(id) ? t.arena : /building/.test(id) ? t.casa : /residential|school|hospital/.test(id) ? t.pueblo : /aeroway|pier/.test(id) ? t.senda : t.suelo;
        if (p['fill-outline-color']) p['fill-outline-color'] = /building/.test(id) ? t.orilla : 'rgba(0,0,0,0)';
      } else if (l.type === 'fill-extrusion') p['fill-extrusion-color'] = t.casa;
      else if (l.type === 'line') p['line-color'] = /^waterway/.test(id) ? t.agua : /boundary/.test(id) ? t.raya : /rail/.test(id) ? t.tren : /park/.test(id) ? t.verde : /casing/.test(id) ? t.orilla : /path|pier|taxiway|runway/.test(id) ? t.senda : t.calle;
      else if (l.type === 'symbol') {
        p['text-color'] = /water/.test(id) ? t.mar : t.letra; p['text-halo-color'] = t.halo;
        if (/^(poi|highway-shield|road_shield|airport)/.test(id)) p['icon-opacity'] = id === 'poi_transit' ? 0.4 : t.dibujo;
      }
    }
    return s;
  }
  // El estilo oscuro de OpenFreeMap no trae los dibujitos de tiendas y restaurantes. Son los mismos que los de día, con las letras claras.
  function iconosDeNoche() {
    const punto = ['match', ['geometry-type'], ['MultiPoint', 'Point'], true, false], rango = ['get', 'rank'];
    const capa = (id, minzoom, filtro, icono, forma) => ({ id, type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom, filter: filtro,
      layout: { 'icon-image': icono, 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-max-width': 9, 'text-size': 12, ...forma },
      paint: { 'text-halo-width': 1.2 } });
    const dibujo = ['match', ['get', 'subclass'], ['florist', 'furniture'], ['get', 'subclass'], ['get', 'class']], debajo = { 'text-anchor': 'top', 'text-offset': [0, 0.6] };
    return [capa('poi_r20', 17, ['all', punto, ['>=', rango, 20]], dibujo, debajo), capa('poi_r7', 16, ['all', punto, ['>=', rango, 7], ['<', rango, 20]], dibujo, debajo), capa('poi_r1', 15, ['all', punto, ['>=', rango, 1], ['<', rango, 7]], dibujo, debajo),
      capa('poi_transit', 13, ['match', ['get', 'class'], ['airport', 'bus', 'rail'], true, false], ['to-string', ['get', 'class']], { 'icon-size': 0.7, 'text-anchor': 'left', 'text-offset': [0.9, 0] })];
  }

  // ---------- guardar para usar sin conexión ----------
  const ficha = {
    leer: () => { try { return JSON.parse(localStorage.getItem('mapa')) || {}; } catch { return {}; } },
    poner: (f) => { try { localStorage.setItem('mapa', JSON.stringify(f)); } catch { /* navegación privada */ } },
  };
  async function rutas(zona) {
    lista ||= fetch('data/mapa.json', { cache: 'no-cache' }).then((r) => r.json()).catch((e) => { lista = null; throw e; });
    const { z: Z, zonas } = await lista, s = new Set();
    const mete = (z, x, y) => { s.add(`planet/${z}/${x}/${y}`); if (z <= 6) s.add(`natural_earth/ne2sr/${z}/${x}/${y}.png`); };
    for (const [x, a, b] of zonas[zona]) for (let y = a; y <= b; y++) {
      mete(Z, x, y);
      for (let z = Z - 1; z >= 0; z--) {
        const n = 2 ** z, cx = x >> (Z - z), cy = y >> (Z - z);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cx + i >= 0 && cy + j >= 0 && cx + i < n && cy + j < n) mete(z, cx + i, cy + j);
      }
    }
    const fijo = [...Object.values(ESTILO)];
    for (const f of ['sprites/ofm_f384/ofm', 'sprites/ofm_f384/ofm@2x']) fijo.push(f + '.json', f + '.png');
    for (const l of LETRAS) for (const r of RANGOS) fijo.push(`fonts/${l}/${r}.pbf`);
    return [...fijo, ...s];
  }
  // Como mucho 4 peticiones a la vez, como pide OpenFreeMap. Si se corta, al repetir sigue por donde iba.
  async function guardar(zona, avance, signal) {
    const c = await abrir(), todas = await rutas(zona);
    navigator.storage?.persist?.().catch(() => {});
    let hechas = 0, peso = 0, i = 0;
    const obrero = async () => {
      while (i < todas.length) {
        const ruta = todas[i++];
        if (signal.aborted) throw signal.reason;
        let r = await c.match(llave(ruta));
        if (r) peso += Number(r.headers.get('x-peso')) || 0;
        else {
          for (let intento = 0; !r; intento++) {
            try { r = await traer(ruta, signal); } catch (e) {
              if (signal.aborted || intento === 2 || !navigator.onLine) throw e;
              await new Promise((ok) => setTimeout(ok, 1500 * (intento + 1)));
            }
          }
          const b = await r.arrayBuffer();
          peso += b.byteLength;
          await c.put(llave(ruta), new Response(b, { headers: { 'content-type': r.headers.get('content-type') || '', 'x-peso': String(b.byteLength) } }));
        }
        avance(++hechas / todas.length);
      }
    };
    const res = await Promise.allSettled([1, 2, 3, 4].map(obrero)), mal = res.find((x) => x.status === 'rejected');
    if (mal) throw mal.reason;
    ficha.poner({ ...ficha.leer(), [zona]: { fecha: new Date().toISOString().slice(0, 10), mb: Math.max(1, Math.round(peso / 1e6)) } });
  }
  // El navegador puede borrar lo guardado si falta sitio: se comprueba que siga ahí.
  async function estado() {
    const f = ficha.leer();
    if (Object.keys(f).length && !(await guardado(ESTILO.dia))) { ficha.poner({}); return {}; }
    return f;
  }
  const borrar = async () => { ficha.poner({}); caja = null; if (hayCaja) await caches.delete(CAJA); };
  return { estilo, guardar, estado, borrar, hayCaja };
})();
