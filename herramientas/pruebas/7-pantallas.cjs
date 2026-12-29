// Las 4 pestañas, el mapa libre, «Cómo te mueves» y el destino.
module.exports = [
  { nombre: 'Pestañas y pantallas', prueba: async ({ k, L, ok, movil }) => {
    const p = await movil({ gps: L.centro }), otra = k === 'uruguay' ? 'Mallorca' : 'Uruguay';
    const esta = () => p.locator('#pestanas [aria-current=page]').innerText();
    ok('son 4, con icono y texto', (await p.locator('#pestanas button').evaluateAll((l) => l.map((b) => b.innerText.trim() + (b.querySelector('svg') ? '' : '?')).join())) === 'Mapa,Explorar,Mi viaje,Más');
    const libre = async (cuando) => { const r = await p.evaluate(() => (document.getElementById('hoja').getBoundingClientRect().top - document.querySelector('.busca').getBoundingClientRect().bottom) / innerHeight); ok(`media pantalla de mapa ${cuando}`, r >= 0.5, r); };
    await p.tap('#ubicar'); await p.hasta(/Estás/); await p.waitForTimeout(500); await libre('en un móvil normal');
    ok('baja: zona, nivel y una frase', await p.locator('.cartel .que, .cerca').first().isVisible() && !await p.locator('#contenido .solo-abierta').first().isVisible());
    await p.setViewportSize({ width: 320, height: 568 }); await p.pestana('Más'); await p.pestana('Mapa'); await p.waitForTimeout(400); await libre('en uno pequeño'); await p.evaluate(() => ponerCielo('noche')); await p.waitForTimeout(400); await libre('en uno pequeño, de noche'); await p.evaluate(() => ponerCielo('dia'));
    // Cada línea lleva a su pantalla, sin salirse por los lados, y se vuelve a la pestaña.
    for (const [t, l] of [['Explorar', ['Guardados']], ['Mi viaje', ['Mi ruta', 'Mi estancia', 'Cómo te mueves', 'Mis viajes']], ['Más', ['Destino', 'Noticias', 'Avisos en el móvil', 'Divisas', 'Taxis y bici', 'Usar sin conexión', 'Ajustes']]]) for (const x of l) {
      await p.pestana(t); await p.linea(x);
      const ancho = await p.evaluate(() => document.getElementById('contenido').scrollWidth - document.getElementById('contenido').clientWidth);
      ok(`${x}: sigue en «${t}» y cabe`, await esta() === t && ancho <= 0, [await esta(), ancho]);
      await p.volver(); ok(`${x}: vuelve a «${t}»`, (await p.locator('.titular').innerText()) === t, (await p.texto()).slice(0, 80));
    }
    const chicos = await p.evaluate(() => [...document.querySelectorAll('button,a.gordo,a.llama')].filter((b) => b.offsetParent && !b.closest('.leaflet-container') && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.innerText || b.id)); ok('nada mide menos de 44 px', !chicos.length, chicos);
    const q = await movil({ gps: L.centro }); await q.pestana('Explorar'); await q.locator('.rejilla button', { hasText: 'Restaurantes' }).tap(); await q.hasta(/De más cerca a más lejos de ti/); await q.waitForTimeout(1200);
    ok('sin haber tocado antes la ubicación, el mapa va a los restaurantes de cerca', await q.evaluate(([a, b]) => mapa.getZoom() >= 14 && mapa.getBounds().contains([a, b]), L.centro), await q.evaluate(() => mapa.getZoom()));
    // Con una zona peor al lado sale además esa: tampoco puede tapar el mapa.
    const peor = await q.evaluate(() => { const v = pais().vista; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const la = v[0][0] + (v[1][0] - v[0][0]) * i / 59, lo = v[0][1] + (v[1][1] - v[0][1]) * j / 59; posicion = { lat: la, lon: lo, precision: 10 }; if (zonaEn(la, lo) && tirasCerca().filter(Boolean).length) return [la, lo]; } return null; });
    await p.contexto.setGeolocation({ latitude: peor[0], longitude: peor[1] }); await p.pestana('Mapa'); await p.waitForTimeout(1200); await p.pestana('Más'); await p.pestana('Mapa'); await p.waitForTimeout(500); ok('avisa de lo que hay al lado', /A [\d.,]+ k?m: /.test(await p.locator('.cartel .que').innerText()), await p.texto()); await libre('en uno pequeño, con una zona peor al lado');
    // Cambiar de destino.
    await p.pestana('Más'); await p.linea('Destino'); await p.linea(otra); await p.waitForTimeout(600); await p.pestana('Más'); ok('cambia el destino', (await p.locator('.linea-lista', { hasText: 'Destino' }).innerText()).includes(otra));
  } },
  { nombre: 'Cómo te mueves', prueba: async ({ k, L, ok, movil }) => {
    const p = await movil({ gps: L.salida }), modos = () => p.locator('.modos button').evaluateAll((l) => l.map((b) => (b.querySelector('use').getAttribute('href').slice(3))).join());
    await p.tap('#ubicar'); await p.hasta(/Estás/); await p.irA(L.destino); const m = await modos(); ok('de primeras, a pie y bus', /^pie,bus(,\w+)?,mas$/.test(m), m);
    await p.locator('.modos button').last().tap(); ok('«Ver más» enseña el resto', await modos() === 'pie,bus,bici,coche', await modos());
    await p.pestana('Más'); await p.linea('Ajustes'); await p.linea('Cómo te mueves'); for (const x of ['Coche', 'A pie', 'Bus']) await p.locator('#contenido .interruptor', { hasText: x }).tap();
    const s = () => p.evaluate(() => localStorage.getItem('mueves'));
    ok('se guarda en el móvil', await s() === '["coche"]', await s()); await p.locator('#contenido .interruptor', { hasText: 'Coche' }).tap(); ok('no deja quedarse sin ninguna', await s() === '["coche"]' && /Deja al menos una/.test(await p.texto()));
    await p.pestana('Explorar'); ok('con coche, las gasolineras salen delante', /Gasolineras Restaurantes/.test(await p.texto()), await p.texto());
    ok('no sale del móvil', !p.fuera.some((u) => /mueves/.test(u)));
  } },
];
