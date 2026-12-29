// El número de emergencias sale de dónde está la persona, no del mapa que mira.
const sos = async (p) => {
  await p.tap('#abrir-sos'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ t: document.getElementById('sos').innerText.replace(/\s+/g, ' '), h: [...document.querySelectorAll('#sos .llama')].map((e) => e.getAttribute('href')).join(), alto: Math.min(...[...document.querySelectorAll('#sos .llama')].map((e) => e.offsetHeight)) }));
  await p.tap('#cerrar-sos'); return r;
};
module.exports = [
  { nombre: 'Número de emergencias', prueba: async ({ k, L, ok, movil }) => {
    const otra = k === 'uruguay' ? 'mallorca' : 'uruguay';
    let p = await movil(), s = await sos(p);
    ok('sin ubicación salen los dos números, con su país', s.h === 'tel:911,tel:112' && /911 Uruguay/.test(s.t) && /112 Mallorca/.test(s.t) && /Activar la ubicación/.test(s.t), s);
    p = await movil({ hash: '#robo' }); await p.waitForSelector('.pasos-robo');
    ok('«Me han robado», igual', await p.locator('#contenido a[href="tel:911"]').count() === 1 && await p.locator('#contenido a[href="tel:112"]').count() === 1 && /911 en Uruguay o al 112 en Mallorca/.test(await p.texto()));
    p = await movil({ gps: L.centro }); await p.tap('#ubicar'); await p.hasta(/Estás/); s = await sos(p);
    ok('con ubicación, solo el del país, y grande', s.h === 'tel:' + L.sos && s.alto >= 72, s);
    ok('y debajo lo demás', /Me han robado Comisaría más cercana Poner mi estancia/.test(s.t), s.t);
    await p.tap('#abrir-sos'); await p.locator('#sos .linea-lista', { hasText: 'Comisaría' }).tap(); await p.hasta(/Comisaría más cercana/); ok('la comisaría se abre desde SOS', !await p.locator('#sos').evaluate((e) => e.open));
    // Está aquí, pero mira el mapa de la otra tierra.
    p = await movil({ tierra: otra, gps: L.centro }); await p.tap('#ubicar'); await p.hasta(/Estás/);
    await p.pestana('Más'); await p.linea('Destino'); await p.linea(otra === 'uruguay' ? 'Uruguay' : 'Mallorca'); await p.waitForTimeout(500); s = await sos(p); ok('mirando el otro mapa, sigue el de donde está', s.h === 'tel:' + L.sos, s);
    p = await movil({ hash: '#sos' }); await p.waitForTimeout(300); ok('el atajo de SOS abre la ficha', await p.locator('#sos').evaluate((e) => e.open));
  } },
];
