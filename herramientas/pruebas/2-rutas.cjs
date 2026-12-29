// Caminos que evitan zonas y buses de noche.
module.exports = [
  { nombre: 'Rutas que evitan zonas', prueba: async ({ k, ok, movil }) => {
    // Pares elegidos porque el camino más corto cruza una zona con aviso.
    const PARES = { uruguay: [[[-34.8765, -56.1905], [-34.8895, -56.1655]], [[-34.9075, -56.2005], [-34.8790, -56.1720]], [[-34.8560, -56.2220], [-34.8720, -56.1900]]], mallorca: [[[39.5795, 2.6640], [39.5800, 2.6850]], [[39.5700, 2.6600], [39.5850, 2.6830]], [[39.5650, 2.6640], [39.5830, 2.6790]]] }[k];
    const p = await movil({ hora: '22:30' });
    const r = await p.evaluate(async ([l, k2]) => {
      const zs = await fetch(`data/zonas${k2 === 'mallorca' ? '-mallorca' : ''}.geojson`).then((x) => x.json()), nivel = new Map(zs.features.map((f) => [f.properties.nombre, f.properties.sd ? 0 : f.properties.noche]));
      const red = await Rutas.cargar(k2 === 'mallorca' ? 'mallorca' : 'montevideo'), PESO = [1, 1.6, 5, 14];
      const malos = (c) => [...c.zonas].filter(([n]) => nivel.get(n) >= 2).reduce((s, [, d]) => s + d, 0), via = [1, 1.3, 1.5];
      return l.map(([a, b]) => {
        const corto = Rutas.camino(red, a, b, (i) => via[red.t[red.off[i] + 4] & 3]), libre = Rutas.camino(red, a, b, (i) => { const z = red.t[red.off[i] + 3]; return via[red.t[red.off[i] + 4] & 3] * (z < 0 ? 1 : PESO[nivel.get(red.zonas[z]) || 0]); });
        return corto && libre ? { corto: Math.round(corto.metros), malCorto: Math.round(malos(corto)), libre: Math.round(libre.metros), malLibre: Math.round(malos(libre)) } : null;
      });
    }, [PARES, k]);
    ok('encuentra todos los caminos', r.every(Boolean), r);
    ok('el que evita nunca pisa más zona con aviso', r.every((x) => x.malLibre <= x.malCorto), r);
    ok('alguno rodea de verdad', r.some((x) => x.malCorto > 150 && x.malLibre < x.malCorto * 0.6), r);
    ok('rodear nunca es más corto', r.every((x) => x.libre >= x.corto - 1), r);
    // Y en la pantalla, de punta a punta.
    const [a, b] = PARES[r.findIndex((x) => x.malCorto > 150 && x.malLibre < x.malCorto * 0.6)] || PARES[0];
    const q = await movil({ hora: '22:30', gps: a, guarda: { recientes: [{ tipo: 'lugar', nombre: 'Punto de prueba', lat: b[0], lon: b[1] }] } });
    await q.tap('#ubicar'); await q.hasta(/Estás/); await q.tap('#abrir-busca'); await q.locator('#lista .fila', { hasText: 'Punto de prueba' }).first().tap(); await q.waitForSelector('.modos'); await q.modo(0); await q.hasta(/Evita zonas/);
    const t = await q.texto();
    ok('ofrece los dos caminos y dice qué rodea', /Rodea |Mejor da un rodeo/.test(t) && /Más corto/.test(t), t.slice(0, 300));
    ok('el que evita sale elegido', await q.locator('.caminos [aria-checked=true]').innerText().then((x) => /Evita zonas/.test(x)));
    ok('no promete seguridad', !/ruta segura|camino seguro|zona segura/i.test(t));
  } },
  { nombre: 'Buses de noche', prueba: async ({ k, L, ok, movil }) => {
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    for (const hora of ['23:15', '00:40']) {
      const p = await movil({ hora, gps: L.salida });
      await p.tap('#ubicar'); await p.hasta(/Estás/); await p.irA(L.destino); await p.modo(1); await p.waitForFunction(() => !/Cargando/.test(document.getElementById('contenido').innerText));
      const r = await p.evaluate(([de, k2]) => {
        const T = k2 === 'mallorca' ? Viajes : Transporte, { fecha, min: m } = T.ahora(), a = k2 === 'mallorca' ? [39.6150, 2.6890] : [-34.9075, -56.2010];
        const l = k2 === 'mallorca' ? Viajes.buscar({ de, a, fecha, min: m, castigo: () => 0 }) : Transporte.directos({ de, a, fecha, min: m, castigo: () => 0 });
        return { m, l: l.map((x) => ({ sale: x.sale, llega: x.llega })), txt: document.getElementById('contenido').innerText.replace(/\s+/g, ' ') };
      }, [L.salida, k]);
      ok(`a las ${hora} la hora de los horarios es la de allí`, Math.abs(((r.m % 1440) - min(hora) + 1440) % 1440) <= 2, r.m);
      ok(`a las ${hora} ninguno ha salido ya`, r.l.every((x) => x.sale >= r.m - 1 && x.llega > x.sale), r);
      ok(`a las ${hora} ninguno es para dentro de medio día`, r.l.every((x) => x.sale - r.m < 720), r.l);
      ok(`a las ${hora} lo dice claro: hay, o no encuentra`, /dirección|→|Buses directos|No encuentro|Mejor/.test(r.txt), r.txt.slice(0, 200));
    }
  } },
];
