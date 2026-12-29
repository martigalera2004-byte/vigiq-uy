// Niveles de día y de noche, y que la hora de salida elegida cuente en todo.
const fs = require('fs'), path = require('path');
const NOMBRE = { 3: /evitar/i, 2: /mucha precaución/i, 1: /atención/i };
const zonasDe = (RAIZ, k) => JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', k === 'uruguay' ? 'zonas.geojson' : 'zonas-mallorca.geojson'))).features.map((f) => f.properties);
// Lo que se ve de un destino, pestaña por pestaña.
async function foto(p) {
  const r = { boton: (await p.locator('#momento').innerText()).trim() };
  await p.waitForFunction(() => !/Preparando|Cargando/.test(document.getElementById('contenido').innerText));
  r.nivel = await p.locator('.cartel').first().getAttribute('data-n'); r.consejo = await p.locator('.cartel .que').first().innerText();
  await p.modo(0); r.pie = await p.evaluate(() => (document.querySelector('.caminos')?.closest('.bloque').innerText || '').replace(/\s+/g, ' '));
  r.precauciones = await p.evaluate(() => [...document.querySelectorAll('#contenido .bloque')].filter((b) => /^Precauciones/.test(b.innerText)).map((b) => b.textContent).join());
  await p.modo(1); await p.waitForFunction(() => !/Cargando/.test(document.getElementById('contenido').innerText));
  r.buses = await p.evaluate(() => [...document.querySelectorAll('.buses>*, .viajes>*')].map((b) => b.innerText.replace(/Según el horario[^.]*\./g, '').replace(/\s+/g, ' ')));
  await p.modo(3); await p.hasta(/En taxi|sin datos/); r.taxi = (await p.locator('.tramo').first().innerText()).replace(/\s+/g, ' ');
  return r;
}
module.exports = [
  { nombre: 'Niveles de las zonas', prueba: async ({ k, RAIZ, ok, movil }) => {
    const l = zonasDe(RAIZ, k), sube = l.filter((z) => z.noche > z.dia && !z.sd);
    ok('todas tienen nivel de 0 a 3, o «sin datos»', l.every((z) => z.sd || ([0, 1, 2, 3].includes(z.dia) && [0, 1, 2, 3].includes(z.noche))));
    ok('de noche ninguna baja', l.every((z) => z.sd || z.noche >= z.dia), l.filter((z) => z.noche < z.dia).map((z) => z.nombre));
    ok('las que tienen aviso llevan fuentes o denuncias oficiales', l.every((z) => z.sd || Math.max(z.dia, z.noche) < 1 || z.fuentes.length > 0 || z.a_pie > 0), l.filter((z) => z.noche > 0 && !z.fuentes.length && !(z.a_pie > 0)).map((z) => z.nombre));
    ok('ningún texto dice «segura»', !l.some((z) => /(zona|barrio|ruta) segur[ao]/i.test(z.nota || '')));
    for (const [hora, m] of [['12:00', 'dia'], ['23:00', 'noche']]) {
      const p = await movil({ hora });
      ok(`a las ${hora} el botón dice ${m}`, (await p.locator('#momento').innerText()).trim() === (m === 'dia' ? 'Día' : 'Noche'));
      for (const z of [...sube.slice(0, 2), l.find((y) => y[m] === 3) || sube[2]].filter(Boolean)) {
        await p.irA(z.nombre);
        const n = await p.locator('.cartel').first().getAttribute('data-n'), t = await p.locator('.cartel').first().innerText();
        ok(`${z.nombre}, a las ${hora}`, z[m] ? n === String(z[m]) && NOMBRE[z[m]].test(t) : !'123'.includes(n), `${n}: ${t.slice(0, 90)}`);
        await p.locator('.cartel .quitar').tap();
      }
    }
  } },
  { nombre: 'La hora de salida cuenta en todo', prueba: async ({ L, ok, movil }) => {
    // De tarde, saliendo a las 23:00, tiene que decir lo mismo que a las 23:00.
    const a = await movil({ hora: '15:30', gps: L.salida }), b = await movil({ hora: '23:00', gps: L.salida });
    for (const p of [a, b]) { await p.tap('#ubicar'); await p.hasta(/Estás/); await p.irA(L.destino); }
    const antes = await a.locator('.cartel').first().getAttribute('data-n');
    ok('de tarde se ven los avisos de día', (await a.locator('#momento').innerText()).trim() === 'Día');
    await a.modo(1); await a.locator('#cuando').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, `${a.hoy}T23:00`);
    await a.hasta(/Avisos de noche, saliendo a las 23:00/);
    const fa = await foto(a), fb = await foto(b);
    for (const x of ['boton', 'nivel', 'consejo', 'pie', 'precauciones', 'buses', 'taxi']) ok(`igual que a las 23:00: ${x}`, JSON.stringify(fa[x]) === JSON.stringify(fb[x]), `${JSON.stringify(fa[x])} ≠ ${JSON.stringify(fb[x])}`);
    ok('hay datos que comparar', fa.nivel !== antes && fa.pie.length > 10 && fa.buses.length > 0 && /noche|cara/.test(fa.taxi), fa);
    ok('la hora sale en todas las pestañas', await a.locator('#cuando').count() === 1);
    // Otra pantalla sigue con lo de ahora, y al volver, otra vez la hora elegida.
    await a.menu('Últimas noticias'); await a.waitForTimeout(300); ok('en las demás pantallas, lo de ahora', (await a.locator('#momento').innerText()).trim() === 'Día');
    await a.locator('.cabecera button[aria-label=Cerrar]').tap(); await a.waitForTimeout(300); ok('al volver, la hora elegida', (await a.locator('#momento').innerText()).trim() === 'Noche');
    await a.locator('.cuando .enlace').tap(); await a.waitForTimeout(400);
    ok('«Ahora» vuelve a los avisos de día', (await a.locator('#momento').innerText()).trim() === 'Día' && await a.locator('#para-hora').count() === 0 && await a.locator('.cartel').first().getAttribute('data-n') === antes);
  } },
];
