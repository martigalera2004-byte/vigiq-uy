// Escribir sin que se borre, GPS solo cuando hace falta, chat sin el punto exacto y tiendas de cada móvil.
module.exports = [
  { nombre: 'Escribir con la ubicación activada', prueba: async ({ k, L, ok, movil }) => {
    const viaje = { id: 'prueba1', desde: '', puntos: [{ n: 'Punto A', lat: L.centro[0], lon: L.centro[1], noches: 1, o: 0 }], dias: [] };
    const p = await movil({ gps: L.centro, guarda: { plan: { viaje, viajes: [], guardados: [] } } }), mover = async () => { for (let i = 1; i < 4; i++) { await p.contexto.setGeolocation({ latitude: L.centro[0] + i * 2e-4, longitude: L.centro[1] }); await p.waitForTimeout(250); } await p.evaluate(() => { dispatchEvent(new Event('offline')); dispatchEvent(new Event('online')); }); await p.waitForTimeout(300); };
    await p.tap('#ubicar'); await p.hasta(/Estás/);
    const campo = async (n, id, llegar) => {
      await llegar(); const c = p.locator(id); await c.waitFor(); await c.tap(); await c.fill('texto a medias'); await c.evaluate((e) => { window.mismo = e; }); await mover();
      ok(`${n}: sigue lo escrito y el teclado`, await p.evaluate((i) => document.activeElement === window.mismo && window.mismo.isConnected && document.querySelector(i).value === 'texto a medias', id), await p.evaluate((i) => [document.activeElement.id, document.querySelector(i)?.value], id));
    };
    const mas = async (t) => { await p.getByRole('button', { name: 'Más opciones' }).tap(); await p.locator('#mas-cuerpo>*', { hasText: t }).first().tap(); await p.waitForTimeout(250); };
    await campo('«Tengo un enlace»', '#enlace-viaje', async () => { await p.pestana('Mi viaje'); await p.linea('Mi ruta'); if (await p.locator('.vuelta-ruta').count()) await p.volver(); await mas('Tengo un enlace'); });
    await p.getByRole('button', { name: 'Ver el viaje' }).tap(); await p.waitForTimeout(700); ok('al tocar el botón, contesta', /enlace|mensaje/i.test(await p.locator('#contenido .cerca').first().innerText()));
    await campo('Dónde duermes', '#nombre-alojamiento', async () => { await p.pestana('Mi viaje'); await p.linea('Mi ruta'); if (await p.locator('.vuelta-ruta').count()) await p.volver(); await p.locator('.dormir').first().tap(); });
    await campo('Calculadora', '#divisa-eur', async () => { await p.pestana('Más'); await p.linea('Divisas'); });
    await campo('Buscador', '#q', async () => { await p.pestana('Mapa'); await p.tap('#abrir-busca'); });
  } },
  { nombre: 'GPS solo cuando hace falta', una: true, prueba: async ({ L, ok, movil }) => {
    const p = await movil({ gps: L.centro, ruta: (q) => q.addInitScript(() => { const g = navigator.geolocation, w = g.watchPosition.bind(g), c = g.clearWatch.bind(g); window.vigila = new Set(); g.watchPosition = (...a) => { const i = w(...a); vigila.add(i); return i; }; g.clearWatch = (i) => { vigila.delete(i); c(i); }; }) }), n = () => p.evaluate(() => vigila.size);
    ok('apagado hasta que se pide', await n() === 0); await p.tap('#ubicar'); await p.hasta(/Estás/); ok('encendido en el mapa', await n() === 1);
    for (const t of ['Divisas', 'Noticias', 'Usar sin conexión', 'Avisos en el móvil']) { await p.pestana('Más'); await p.linea(t); ok(`apagado en «${t}»`, await n() === 0); await p.pestana('Mapa'); ok(`encendido al volver de «${t}»`, await n() === 1); }
    await p.irA(L.destino); await p.modo(0); await p.getByRole('button', { name: 'Empezar a caminar' }).tap(); await p.waitForTimeout(300); ok('encendido al caminar', await n() === 1);
    const q = await movil(); await q.pestana('Más'); await q.linea('Divisas'); await q.pestana('Mapa'); ok('si no se había activado, no se enciende solo', !/busca-gps/.test(await q.locator('#ubicar').getAttribute('class') || ''));
  } },
  { nombre: 'Chat sin el punto exacto', prueba: async ({ k, L, ok, movil }) => {
    const usos = [{ name: 'zona', input: {} }, { name: 'como_ir', input: { destino: L.destino } }, { name: 'buscar_cerca', input: { tipo: 'comer' } }, { name: 'sitios', input: {} }, { name: 'emergencia', input: {} }, { name: 'comprobar', input: { nombres: [L.destino] } }, ...(k === 'mallorca' ? [{ name: 'salidas', input: {} }] : [])], envios = [];
    const p = await movil({ gps: L.salida, ruta: (q, c) => c.route(/vigia-avisos\.netlify\.app\/chat/, async (r) => { const m = r.request().postDataJSON().mensajes; envios.push(m); await r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: envios.length === 1 ? { fin: 'tool_use', contenido: usos.map((u, i) => ({ type: 'tool_use', id: 'u' + i, ...u })) } : { fin: 'end_turn', contenido: [{ type: 'text', text: 'Hecho.' }] } }); }) });
    await p.tap('#ubicar'); await p.hasta(/Estás/); await p.evaluate(() => Chat.abrir('Prueba')); await p.getByText('Hecho.').waitFor({ timeout: 40000 });
    const res = envios.at(-1).flatMap((m) => m.content.filter((b) => b.type === 'tool_result').map((b) => b.content)), todo = JSON.stringify(envios);
    ok('ha contestado a todo', res.length === usos.length && !res.some((x) => /No se ha podido consultar/.test(x)), res.map((x) => x.slice(0, 80)));
    ok('ni coordenadas', !todo.includes(String(L.salida[0]).slice(0, 7)) && !todo.includes(String(L.salida[1]).slice(0, 6)));
    const [zona, ir, cerca, sitios, sos, comp, sal] = res, mide = [...(zona.match(/A [^:"]*(?=:)/g) || []), ...[cerca, sitios, sos, comp, sal].filter(Boolean).flatMap((x) => [...x.matchAll(/"a":"([^"]+)"/g)].map((m) => m[1])), JSON.parse(ir).a_pie?.distancia].filter((x) => typeof x === 'string').map((x) => x.replace(/^A /, ''));
    ok('las distancias van de 500 en 500 m', mide.length > 5 && mide.every((x) => x === '500 m o menos' || /^unos (500 m|\d+,[05] km)$/.test(x)), mide.filter((x) => !(x === '500 m o menos' || /^unos (500 m|\d+,[05] km)$/.test(x))));
    ok('tampoco va la hora exacta de salir a la parada', !/"sale":"[^"]+","llega":"[^"]+","dura":"\d/.test(ir) || k === 'uruguay', ir.slice(0, 600));
    ok('se avisa de lo que se envía', /Netlify y a Anthropic/.test(await p.locator('#chat-log').innerText()) && /redondeadas a 500 metros/.test(await p.locator('#chat-log').innerText()));
  } },
  { nombre: 'Tiendas y pasos de cada móvil', prueba: async ({ k, L, ok, movil }) => {
    for (const android of [true, false]) {
      const p = await movil({ android, gps: L.salida }), n = android ? 'Android' : 'iPhone';
      await p.tap('#ubicar'); await p.hasta(/Estás/); await p.irA(L.destino); await p.modo(3);
      const h = await p.locator('#contenido a').evaluateAll((l) => l.map((e) => e.href)), apple = h.filter((x) => /apps\.apple/.test(x)), google = h.filter((x) => /play\.google/.test(x));
      ok(`${n}: solo su tienda`, android ? !apple.length && google.length === (k === 'uruguay' ? 2 : 1) : !google.length && apple.length === (k === 'uruguay' ? 3 : 1), h);
      await p.pestana('Más'); await p.linea('Usar sin conexión'); const t = await p.texto();
      ok(`${n}: sus pasos para el icono`, android ? /Chrome/.test(t) && /Instalar/.test(t) && !/iPhone|Safari/.test(t) : /Safari/.test(t) && !/Chrome/.test(t), t.slice(0, 300));
    }
  } },
  { nombre: 'Permiso de ubicación negado', prueba: async ({ L, ok, movil }) => {
    // Como Safari: tras un «no», contesta que no hasta que se recarga la página. «permiso»: lo que dice Ajustes.
    const ruta = (p) => p.addInitScript(([la, lo]) => { let no = false; window.preguntas = []; const g = navigator.geolocation; g.clearWatch = () => {}; g.watchPosition = (si, mal) => { preguntas.push('ubicacion'); if (localStorage.permiso !== 'si') no = true; setTimeout(() => (no ? mal({ code: 1 }) : si({ coords: { latitude: la, longitude: lo, accuracy: 10 } })), 50); return 1; }; window.DeviceOrientationEvent = class {}; DeviceOrientationEvent.requestPermission = async () => { preguntas.push('brujula'); return 'granted'; }; }, L.centro);
    const p = await movil({ ruta }), otra = () => p.getByRole('button', { name: 'Probar otra vez' }), carga = () => p.waitForFunction(() => window.vieja === undefined && typeof capa !== 'undefined' && capa); 
    await p.getByRole('button', { name: 'Ver dónde estoy' }).tap(); await p.hasta(/no me deja ver tu ubicación.*Probar otra vez/); ok('pide un solo permiso cada vez', await p.evaluate(() => preguntas.join()) === 'ubicacion');
    await p.evaluate(() => { window.vieja = 1; }); await otra().tap(); await carga(); await p.hasta(/sigue sin dejarme ver tu ubicación.*Safari/); ok('la segunda vez dice dónde se arregla', true);
    await p.evaluate(() => { window.vieja = 1; localStorage.permiso = 'si'; }); await otra().tap(); await carga(); await p.hasta(/Estás/); ok('con el permiso dado, funciona sin cerrar la app', !/ubicación/.test(await p.texto()) && await p.evaluate(() => preguntas.join()) === 'ubicacion', await p.texto());
    await p.tap('#ubicar'); await p.waitForTimeout(200); ok('la brújula, después', await p.evaluate(() => preguntas.join()) === 'ubicacion,brujula', await p.evaluate(() => preguntas.join()));
    await p.reload(); await p.waitForSelector('#contenido .gordo'); await p.waitForTimeout(400); ok('al abrir otra vez no se pide sola', await p.evaluate(() => preguntas.length) === 0);
  } },
];
