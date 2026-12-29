// El número de emergencias sale de dónde está la persona, no del mapa que mira.
const boton = (p) => p.locator('.sos').evaluate((e) => ({ t: e.textContent, h: e.getAttribute('href') }));
module.exports = [
  { nombre: 'Número de emergencias', prueba: async ({ k, L, ok, movil }) => {
    const otra = k === 'uruguay' ? 'mallorca' : 'uruguay';
    let p = await movil();
    ok('sin ubicación, el botón no da un país por hecho', (await boton(p)).t === 'SOS', await boton(p));
    await p.tap('.sos'); await p.waitForTimeout(300); const t = await p.locator('#sos-dos').innerText(), h = await p.locator('#sos-dos a').evaluateAll((l) => l.map((e) => e.getAttribute('href')));
    ok('salen los dos números, con su país', /911 \(Uruguay\)/.test(t) && /112 \(Mallorca\)/.test(t) && h.join() === 'tel:911,tel:112', t);
    p = await movil({ hash: '#robo' }); await p.waitForSelector('.pasos-robo');
    ok('«Me han robado», igual', await p.locator('#contenido a[href="tel:911"]').count() === 1 && await p.locator('#contenido a[href="tel:112"]').count() === 1 && /911 en Uruguay o al 112 en Mallorca/.test(await p.texto()));
    p = await movil({ gps: L.centro }); await p.tap('#ubicar'); await p.hasta(/Estás/);
    ok('con ubicación, el del país', (await boton(p)).t === L.sos && (await boton(p)).h === 'tel:' + L.sos, await boton(p));
    // Está aquí, pero mira el mapa de la otra tierra.
    p = await movil({ tierra: otra, gps: L.centro }); await p.tap('#ubicar'); await p.hasta(/Estás/); await p.evaluate(() => localStorage.getItem('tierra'));
    await p.irA(otra === 'uruguay' ? 'Pocitos' : 'Son Gotleu').catch(() => {}); ok('mirando el otro mapa, sigue el de donde está', (await boton(p)).t === L.sos, await boton(p));
  } },
];
