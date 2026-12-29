// El nivel en las listas, el punto recién añadido y las pantallas vacías.
module.exports = [
  { nombre: 'El nivel en las listas', prueba: async ({ L, ok, movil }) => {
    const p = await movil({ gps: L.centro });
    // Con la persona en una zona de cada nivel, qué dice la lista de un sitio de cada nivel.
    const r = await p.evaluate(() => {
      const hay = (n) => zonas.find((z) => z.tierra === tierra && String(clase(z)) === String(n)), en = (z) => { for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const [s, o, n, e] = z.caja, la = s + (n - s) * i / 20, lo = o + (e - o) * j / 20; if (dentro(z, la, lo)) return { lat: la, lon: lo, precision: 10 }; } };
      const t = {}; for (const mia of ['nada', 0, 1, 2, 3, 'sd']) { const z = mia === 'nada' ? null : hay(mia); if (mia !== 'nada' && !z) continue; posicion = z && en(z); if (z && !posicion) continue; t[mia] = Object.fromEntries([0, 1, 2, 3, 'bien', 'gen', 'sd'].filter((n) => n === 'sd' || hay(n)).map((n) => [n, avisoLista(n === 'sd' ? null : hay(n))?.textContent || ''])); }
      posicion = null; return t;
    });
    const todas = Object.values(r); ok('se han probado varias zonas', todas.length >= 4, Object.keys(r));
    ok('naranja y rojo, siempre', todas.every((x) => (x[2] === undefined || /mucha precaución/.test(x[2])) && (x[3] === undefined || /evitar/.test(x[3]))), r);
    ok('amarillo, solo si donde estoy es mejor', Object.entries(r).every(([mia, x]) => x[1] === undefined || !!x[1] === !['1', '2', '3'].includes(mia)), r);
    ok('lo que no es peor no se marca', todas.every((x) => !x[0] && !x.bien && !x.gen), r);
    ok('«sin datos» no se calla si donde estoy sí los hay', Object.entries(r).every(([mia, x]) => (x.sd === 'Sin datos de la zona') === (mia !== 'sd')), r);
    await p.pestana('Explorar'); await p.locator('.rejilla button', { hasText: 'Restaurantes' }).tap(); await p.hasta(/De más cerca/); await p.waitForSelector('#contenido .fila');
    const mal = await p.evaluate(() => cercanos.l.slice(0, 10).filter(({ x }, i) => document.querySelectorAll('#contenido .fila .ficho')[i].dataset.n !== String(nivelLista(zonaEn(x.lat, x.lon)))).length); ok('la lista de restaurantes lo cumple', mal === 0, mal);
  } },
  { nombre: 'Punto nuevo resaltado y «Elegirlo en el mapa»', prueba: async ({ k, L, ok, movil }) => {
    const [a, b] = k === 'uruguay' ? ['Piriápolis', 'La Paloma'] : ['Sóller', 'Artà'], p = await movil({});
    await p.pestana('Mi viaje'); await p.linea('Mi ruta'); ok('vacía: una frase y un botón', await p.locator('#contenido .vacio p').count() === 1 && await p.locator('#contenido .gordo').count() === 1, await p.texto());
    await p.locator('.vacio .gordo').tap(); ok('va el último sin escribir', await p.locator('#lista .fila').last().getAttribute('id') === 'con-dedo');
    await p.fill('#q', a); await p.waitForTimeout(400); ok('va el último al escribir', await p.locator('#lista .fila').last().getAttribute('id') === 'con-dedo' && await p.locator('#lista .fila').count() > 1);
    await p.locator('#lista .fila', { hasText: a }).first().tap(); const nuevas = () => p.locator('.tarjeta.nuevo').allInnerTexts();
    ok('vuelve a la lista con el nuevo resaltado', (await nuevas()).length === 1 && (await nuevas())[0].includes(a), await nuevas());
    await p.getByRole('button', { name: 'Añadir otro punto' }).tap(); await p.fill('#q', b); await p.waitForTimeout(400); await p.locator('#lista .fila', { hasText: b }).first().tap(); await p.waitForTimeout(300);
    ok('solo el último añadido', (await nuevas()).length === 1 && (await nuevas())[0].includes(b), await nuevas());
    ok('sus opciones salen cerradas: se ve la lista', await p.locator('.tarjeta .cuantos').count() === 0); ok('se ve entero', await p.evaluate(() => { const t = document.querySelector('.tarjeta.nuevo').getBoundingClientRect(), c = document.getElementById('contenido').getBoundingClientRect(); return t.top >= c.top - 1 && t.bottom <= c.bottom + 1; }));
    await p.locator('.tarjeta.nuevo .pastilla').tap(); ok('se apaga al tocar otra cosa', (await nuevas()).length === 0);
    await p.getByRole('button', { name: 'Añadir otro punto' }).tap(); await p.fill('#q', 'zzxxqq'); ok('sin resultados: una frase y el mapa', await p.locator('#lista .vacio .gordo').innerText() === 'Elegirlo en el mapa'); await p.locator('#lista .vacio .gordo').tap(); await p.hasta(/Nuevo punto/);
  } },
  { nombre: 'Pantallas vacías', prueba: async ({ k, L, ok, movil }) => {
    const p = await movil({}), una = async (n) => { const v = p.locator('.vacio:visible'); const c = await v.count(), f = c && (await v.locator('p').innerText()).trim(); ok(`${n}: una frase y un botón`, c === 1 && await v.locator('.gordo').count() === 1 && (f.match(/[.!?](\s|$)/g) || []).length === 1, f); };
    await p.pestana('Explorar'); await p.linea('Guardados'); await una('Guardados');
    await p.pestana('Mi viaje'); await p.linea('Mi estancia'); await una('Mi estancia'); await p.locator('.vacio .gordo').tap(); await p.waitForTimeout(200); ok('su botón lleva a ponerla', await p.locator('#buscar-estancia').count() === 1);
    await p.pestana('Mi viaje'); await p.linea('Mis viajes'); await una('Mis viajes'); await p.locator('.vacio .gordo').tap(); await p.waitForTimeout(200); await una('Mi ruta');
    await p.evaluate(() => { eventos = []; abrirPanel('eventos'); }); await una('Eventos'); await p.evaluate(() => { noticias = []; prensa ||= { revisado: new Date().toISOString(), fallos: [] }; abrirPanel('noticias'); }); await una('Noticias');
    if (k === 'uruguay') { await p.pestana('Mi viaje'); await p.linea('Buses entre ciudades'); await p.waitForSelector('#dia-largo'); await p.fill('#dia-largo', '2035-01-01'); await p.waitForSelector('.vacio'); /* la rueda del iPhone espera un poco antes de repintar */ await una('Buses sin horario'); await p.locator('.vacio .gordo').tap(); await p.waitForSelector('.largos'); ok('vuelve a hoy', await p.inputValue('#dia-largo') === p.hoy, await p.inputValue('#dia-largo')); }
    await p.pestana('Mapa'); await p.tap('#abrir-busca'); await p.fill('#q', 'zzxxqq'); await p.waitForSelector('#lista .vacio'); await una('Buscador'); await p.locator('#lista .vacio .gordo').tap(); await p.hasta(/Toca el sitio en el mapa/); ok('deja tocar el mapa', !await p.locator('#buscador').isVisible());
  } },
];
