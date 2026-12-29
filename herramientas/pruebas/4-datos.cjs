// Lo que guarda cada persona: se borra entero, y al compartir un viaje solo va el viaje.
const fs = require('fs'), path = require('path');
const viajeDe = (k) => ({ id: 'prueba1', desde: '2030-03-04', puntos: (k === 'uruguay' ? [['Montevideo', -34.9075, -56.19], ['Punta del Este', -34.9632, -54.944]] : [['Palma', 39.5696, 2.6502], ['Sóller', 39.7666, 2.7153]]).map(([n, lat, lon], i) => ({ n, lat, lon, noches: 2, o: 0, ...(i ? {} : { casa: { n: 'Dormir Secreto', dir: 'Calle Secreta 9', lat, lon } }) })), dias: [{ p: [{ n: 'Plan Secreto', h: '10:00' }] }] });
const guarda = (k) => ({ plan: { viaje: viajeDe(k), viajes: [], guardados: [{ n: 'Sitio Secreto', lat: 39.6, lon: 2.7 }] }, estancias: { l: [{ nombre: 'Casa Secreta', dir: 'Calle Secreta 9', lat: k === 'uruguay' ? -34.9 : 39.57, lon: k === 'uruguay' ? -56.1 : 2.65 }], oculta: false }, recientes: [{ tipo: 'lugar', nombre: 'Busqueda Secreta', lat: 39.57, lon: 2.65 }] });
module.exports = [
  { nombre: 'Borrar mis datos', prueba: async ({ k, RAIZ, ok, movil }) => {
    if (k === 'uruguay') { // el mapa guardado se queda, y se dice. Toda clave que escribe la app tiene que estar en la lista de lo que se borra
      const js = fs.readdirSync(path.join(RAIZ, 'js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(RAIZ, 'js', f), 'utf8')).join('\n'), claves = [...new Set([...js.matchAll(/localStorage\.setItem\('([\w-]+)'/g)].map((m) => m[1]))], suyo = /const SUYO = \[([^\]]+)\]/.exec(js)[1];
      ok('se borra todo lo que se guarda', claves.length > 4 && claves.every((c) => suyo.includes(`'${c}'`) || c === 'mapa'), claves.filter((c) => !suyo.includes(`'${c}'`) && c !== 'mapa'));
    }
    const p = await movil({ guarda: guarda(k) }), todo = () => p.evaluate(() => JSON.stringify(localStorage));
    ok('antes están', /Secret/.test(await todo()));
    await p.menu('Borrar todos mis datos'); await p.hasta(/No se puede deshacer/);
    await p.getByRole('button', { name: 'No, dejarlo como está' }).tap(); ok('«No» no borra nada', /Dormir Secreto/.test(await todo()) && /Casa Secreta/.test(await todo()));
    await p.menu('Borrar todos mis datos'); await p.evaluate(() => { window.vieja = true; }); await p.getByRole('button', { name: 'Sí, borrar todo' }).tap();
    await p.waitForFunction(() => !window.vieja && document.querySelector('#contenido .gordo'));
    ok('no queda nada', !/Secret|2030-03/.test(await todo()), await todo()); ok('ni en la pantalla', !/Secret/.test(await p.evaluate(() => document.body.innerText)));
    ok('no ha salido nada del móvil', !p.fuera.some((u) => /Secret|2030-03/.test(decodeURIComponent(u))));
  } },
  { nombre: 'Compartir un viaje', prueba: async ({ k, ok, movil }) => {
    const p = await movil({ guarda: guarda(k), ruta: (q) => q.addInitScript(() => { window.env = []; navigator.share = async (d) => { env.push(d); }; }) });
    const enviar = async () => { await p.getByRole('button', { name: 'Enviar', exact: true }).tap(); await p.waitForFunction((n) => env.length > n, p.van || 0); p.van = await p.evaluate(() => env.length); return p.evaluate(() => env.at(-1).text); };
    await p.tap('#chip-hacer'); await p.waitForTimeout(300); if (await p.getByText('Toda la ruta').count()) await p.getByText('Toda la ruta').tap();
    await p.getByRole('button', { name: 'Más opciones' }).tap(); await p.locator('#mas-cuerpo>*', { hasText: 'Compartir' }).first().tap(); await p.waitForTimeout(300);
    const t = await enviar(), link = /https?:\S+#v=\S+/.exec(t)?.[0];
    ok('sale un enlace, sin fechas ni nada privado', link && !/Secret|2030|marzo|mar\b/.test(t), t);
    const abre = async (u) => { const q = await movil({ hash: '#' + u.split('#')[1], sinEsperar: true }); await q.waitForFunction(() => window.Plan ? Plan.viaje?.puntos.length : true); await q.hasta(/viaje/i); await q.waitForTimeout(500); return q; };
    let q = await abre(link), v = await q.evaluate(() => JSON.stringify([Plan.viaje, ...Plan.viajes]));
    ok('se abre en otro móvil con sus puntos', viajeDe(k).puntos.every((x) => v.includes(x.n)), v);
    ok('no lleva dónde duermes, ni fechas, ni lo apuntado', !/Secret|2030/.test(v), v); ok('la dirección queda limpia', !q.url().includes('#'), q.url());
    ok('no pasa por ningún servidor', ![...p.fuera, ...q.fuera].some((u) => u.includes(link.split('#v=')[1])));
    await p.getByLabel('Incluir las fechas').tap(); q = await abre(/https?:\S+#v=\S+/.exec(await enviar())[0]); v = await q.evaluate(() => JSON.stringify(Plan.viaje));
    ok('las fechas, solo si se marcan', /2030-03-04/.test(v) && !/Secret/.test(v), v);
    q = await movil({ hash: '#v=estonoesunviaje', sinEsperar: true }); await q.waitForTimeout(1500); ok('un enlace roto no rompe nada', (await q.texto()).length > 10);
  } },
];
