// Uso sin conexión y reintentos.
module.exports = [
  { nombre: 'Uso sin conexión', prueba: async ({ k, L, ok, movil }) => {
    const p = await movil({ sw: true, sinReloj: true, gps: L.salida });
    await p.evaluate(() => navigator.serviceWorker.ready); // Abierta una sola vez, sin tocar nada: tiene que bastar.
    const falta = k === 'mallorca' ? ['red', 'transporte', 'trazos'].map((x) => `data/${x}-mallorca.json`) : ['data/red-montevideo.json'];
    for (let i = 0; i < 60; i++) {
      const l = await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat());
      if (falta.every((x) => l.some((u) => u.includes(x)))) break;
      await p.waitForTimeout(300);
    }
    await p.contexto.setOffline(true); await p.reload(); await p.waitForSelector('#contenido .gordo');
    ok('avisa de que no hay conexión', await p.locator('#sinred').isVisible());
    await p.tap('#ubicar'); await p.hasta(/Estás/); await p.irA(L.destino); await p.modo(0); await p.hasta(/min/);
    ok('hay nivel de zona', /[0-3]|bien|gen/.test(await p.locator('.cartel').first().getAttribute('data-n'))); ok('hay camino a pie', await p.locator('.caminos').count() === 1, await p.texto());
    await p.modo(1); await p.hasta(/→|Buses directos|No encuentro|Andas/); ok('hay horarios', !/Reintentar/.test(await p.texto()));
    ok('emergencias funciona', await p.locator('#abrir-sos').tap().then(() => p.locator('#sos .llama').getAttribute('href')) === 'tel:' + L.sos);
  } },
  { nombre: 'Reintentar lo que no carga', prueba: async ({ k, L, ok, movil }) => {
    const corta = { si: true };
    const p = await movil({ gps: L.salida, ruta: (q, c) => c.route(/data\/(locales|buses|transporte|noticias|carreteras|comisarias)[\w-]*\.json/, (r) => (corta.si ? r.abort() : r.continue())) });
    await p.tap('#ubicar'); await p.hasta(/Estás/);
    await p.pestana('Explorar'); await p.locator('.rejilla button', { hasText: 'Restaurantes' }).tap(); await p.hasta(/Reintentar/); ok('lista de sitios: lo dice y deja reintentar', /No se ha podido cargar la lista/.test(await p.texto()));
    await p.getByRole('button', { name: 'Reintentar' }).tap(); await p.hasta(/Reintentar/); ok('si vuelve a fallar, sigue ahí', true);
    corta.si = false; await p.getByRole('button', { name: 'Reintentar' }).tap(); await p.waitForSelector('#contenido .fila'); ok('y al ir bien, la lista', await p.locator('#contenido .fila').count() > 2);
    corta.si = true; await p.pestana('Mapa');
    if (k === 'uruguay') { await p.irA(L.destino); await p.modo(1); await p.hasta(/Reintentar/); ok('horarios', /No se han podido cargar los horarios/.test(await p.texto())); await p.modo(3); await p.hasta(/No se ha podido calcular el viaje en coche/); await p.modo(1); }
    else { await p.pestana('Más'); await p.linea('Noticias'); await p.hasta(/No se han podido cargar las noticias/); ok('noticias', await p.getByRole('button', { name: 'Reintentar' }).count() === 1); }
    corta.si = false; await p.contexto.setOffline(true); await p.waitForTimeout(200); await p.contexto.setOffline(false);
    await p.waitForFunction(() => !/Reintentar|Cargando/.test(document.getElementById('contenido').innerText)); ok('al volver la conexión se carga solo', k === 'uruguay' ? /directo|dirección/i.test(await p.texto()) : /Revisado el/.test(await p.texto()), await p.texto());
  } },
];
