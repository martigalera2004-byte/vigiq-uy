// La guía del principio, «Déjalo listo», «Qué ha cambiado» y los consejos de la primera vez.
const nueva = { recorrido: '' }, abierta = (p) => p.locator('#recorrido[open]').count(), titulo = (p) => p.locator('#recorrido-titulo').innerText(), sigue = async (p) => { await p.tap('#recorrido-sigue'); await p.waitForTimeout(450); };
// Cuenta los permisos que se piden.
const vigila = async (p) => { await p.addInitScript(() => { window.pedidos = []; const g = navigator.geolocation, w = g.watchPosition.bind(g); g.watchPosition = (...a) => { pedidos.push('ubicacion'); return w(...a); }; if (window.Notification) Notification.requestPermission = async () => { pedidos.push('avisos'); return 'denied'; }; if (window.DeviceOrientationEvent) DeviceOrientationEvent.requestPermission = async () => { pedidos.push('brujula'); return 'granted'; }; }); };
module.exports = [
  { nombre: 'Guía del principio', prueba: async ({ k, L, ok, movil }) => {
    const p = await movil({ gps: L.centro, guarda: nueva, ruta: vigila }), pedidos = () => p.evaluate(() => pedidos.join());
    await p.waitForSelector('#recorrido[open]'); const vistos = [];
    for (const [w, h] of [[393, 760], [320, 568]]) {
      await p.setViewportSize({ width: w, height: h }); if (w === 320) { await p.pestana('Más'); await p.linea('Repetir la guía'); }
      for (let i = 1; i <= 6; i++) {
        await p.waitForTimeout(450);
        const r = await p.evaluate(() => { const c = (e) => e.getBoundingClientRect(), f = document.getElementById('recorrido-foco'), a = c(f), b = c(document.getElementById('recorrido-ficha')); return { cuenta: document.getElementById('recorrido-cuenta').innerText, foco: !f.hidden, cabe: b.top >= 0 && b.bottom <= innerHeight && document.getElementById('recorrido-ficha').scrollHeight <= document.getElementById('recorrido-ficha').clientHeight + 1, tapa: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 }; });
        ok(`${w}: paso ${i}, señala la pantalla sin taparla y cabe`, r.cuenta === `${i} de 6` && r.foco && r.cabe && !r.tapa, r);
        if (w === 393) vistos.push(await titulo(p)); if (i === 2) ok(`${w}: ningún color es «segura»`, /Ningún color quiere decir «segura»/.test(await p.innerText('#recorrido-texto')) && await p.locator('#recorrido-texto [data-n]').count() === 6);
        if (i === 5) ok(`${w}: enseña «Mi viaje» de verdad`, await p.locator('.titular').innerText() === 'Mi viaje' && await p.locator('.consejo').count() === 0);
        await sigue(p);
      }
      ok(`${w}: al acabar, lo opcional`, !await abierta(p) && /Déjalo listo/.test(await p.texto()), await p.texto());
    }
    ok('6 pasos distintos', new Set(vistos).size === 6, vistos); ok('hasta aquí no se ha pedido ningún permiso', await pedidos() === '', await pedidos());
    for (const [l, re] of [['Cómo te mueves', /Una o varias/], ['Poner mi estancia', /Dónde está/], ['Guardar el mapa', /Qué funciona sin conexión/]]) { await p.linea(l); ok(`«${l}» lleva a su pantalla`, re.test(await p.texto()), await p.texto()); await p.volver(); ok('y vuelve', /Déjalo listo/.test(await p.texto())); }
    ok('sigue sin pedirse nada', await pedidos() === '', await pedidos());
    await p.linea('Activar mi ubicación'); await p.hasta(/Activada/); ok('la ubicación, solo al tocar su línea', /ubicacion/.test(await pedidos()) && !/avisos/.test(await pedidos()), await pedidos());
    await p.getByRole('button', { name: 'Ir al mapa' }).tap(); await p.hasta(/Estás/); ok('no vuelve a salir', await p.evaluate(() => localStorage.getItem('recorrido')) === '2'); await p.reload(); await p.waitForSelector('#contenido .gordo'); await p.waitForTimeout(500); ok('ni al abrir otra vez', !await abierta(p));
  } },
  { nombre: 'Saltar la guía y «Qué ha cambiado»', prueba: async ({ ok, movil }) => {
    const p = await movil({ guarda: nueva }); await p.waitForSelector('#recorrido[open]'); for (let i = 0; i < 4; i++) await sigue(p); await p.tap('#recorrido-fuera'); await p.waitForTimeout(300);
    ok('saltarla deja en el mapa', !await abierta(p) && await p.locator('#pestanas [aria-current=page]').innerText() === 'Mapa' && /Ver dónde estoy/.test(await p.texto()), await p.texto());
    const v = await movil({ guarda: { recorrido: 'visto', plan: { viaje: null, viajes: [], guardados: [{ n: 'Sitio inventado', lat: -34.9, lon: -56.18 }], idos: [] } } }); await v.waitForSelector('#recorrido[open]');
    ok('quien vio la antigua ve lo nuevo', await titulo(v) === 'Qué ha cambiado' && !await v.locator('#recorrido-fuera').isVisible(), await titulo(v)); await v.setViewportSize({ width: 320, height: 568 }); await v.waitForTimeout(300);
    ok('cabe en una sola pantalla', await v.evaluate(() => { const f = document.getElementById('recorrido-ficha'), r = f.getBoundingClientRect(); return f.scrollHeight <= f.clientHeight + 1 && r.top >= 0 && r.bottom <= innerHeight; }));
    await sigue(v); ok('se cierra y no pierde lo guardado', !await abierta(v) && await v.evaluate(() => Plan.guardados.length) === 1); await v.reload(); await v.waitForSelector('#contenido .gordo'); await v.waitForTimeout(500); ok('solo sale una vez', !await abierta(v));
    const a = await movil({ guarda: { recorrido: 'visto' }, hash: '#robo' }); await a.waitForTimeout(600); ok('no tapa un enlace', !await abierta(a));
  } },
  { nombre: 'Consejos de la primera vez', prueba: async ({ ok, movil }) => {
    const p = await movil({}); await p.setViewportSize({ width: 320, height: 568 });
    for (const t of ['Explorar', 'Mi viaje']) {
      await p.pestana(t); const c = p.locator('.consejo'); ok(`${t}: un consejo`, await c.count() === 1); ok(`${t}: de una línea`, await c.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length; }) === 1, await c.innerText());
      await p.pestana('Mapa'); await p.pestana(t); ok(`${t}: solo la primera vez`, await c.count() === 0);
    }
    await p.evaluate(() => Estancia.borrarTodo()); ok('«Borrar todos mis datos» también lo borra', await p.evaluate(() => localStorage.getItem('consejos')) === null);
  } },
];
