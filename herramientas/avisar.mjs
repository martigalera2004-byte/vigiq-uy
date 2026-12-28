// Manda un aviso a los móviles que lo han pedido cuando sale una noticia nueva. Lo ejecuta .github/workflows/noticias.yml.
//
// Uso:  node herramientas/avisar.mjs ANTES.json DESPUES.json     (o --prueba, para un aviso de prueba)
//
// Cada móvil es un secreto del repositorio (AVISOS_1, AVISOS_2…) con el código que crea la app en «Avisos en el móvil»:
// la dirección de avisos del móvil, su clave y las zonas elegidas. Nada de eso está en el código ni debe salir por pantalla:
// los registros de GitHub de un repositorio público los puede leer cualquiera.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const b64 = (b) => Buffer.from(b).toString('base64url'), de64 = (s) => Buffer.from(s, 'base64url');
const SERVIDORES = /(^|\.)push\.apple\.com$|^fcm\.googleapis\.com$|(^|\.)push\.services\.mozilla\.com$|(^|\.)notify\.windows\.com$/;
const hkdf = (secreto, sal, info, n) => Buffer.from(crypto.hkdfSync('sha256', secreto, sal, info, n));

/** Cifra el texto para un móvil (RFC 8291, aes128gcm). */
export function cifrar(texto, p256dh, auth, sal = crypto.randomBytes(16), claveFija) {
  const mia = crypto.createECDH('prime256v1');
  claveFija ? mia.setPrivateKey(claveFija) : mia.generateKeys();
  const suya = de64(p256dh), publica = mia.getPublicKey();
  const ikm = hkdf(mia.computeSecret(suya), de64(auth), Buffer.concat([Buffer.from('WebPush: info\0'), suya, publica]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(ikm, sal, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, sal, 'Content-Encoding: nonce\0', 12));
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(4096);
  return Buffer.concat([sal, largo, Buffer.from([publica.length]), publica, c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}

/** Firma que demuestra que el aviso viene de quien activó el móvil (VAPID, RFC 8292). */
export function firma(endpoint, pub, privada) {
  const p = de64(pub), clave = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33, 65)), d: privada } });
  const t = b64('{"typ":"JWT","alg":"ES256"}') + '.' + b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://martigalera2004-byte.github.io/vigiq-uy/' }));
  return `vapid t=${t}.${b64(crypto.sign('sha256', Buffer.from(t), { key: clave, dsaEncoding: 'ieee-p1363' }))}, k=${pub}`;
}

/** Lee el código que crea la app: «vigia1.» + JSON en base64url. */
export function leerCodigo(s) {
  const c = JSON.parse(de64((s || '').replace(/\s+/g, '').replace(/^vigia1\./, '')).toString());
  if (!SERVIDORES.test(new URL(c.e).hostname) || !c.e.startsWith('https://') || !Array.isArray(c.z)) throw new Error('código no válido');
  return c;
}

export async function enviar(c, mensaje, pedir = fetch) {
  const r = await pedir(c.e, { method: 'POST', signal: AbortSignal.timeout(20000), body: cifrar(JSON.stringify(mensaje), c.p, c.a),
    headers: { TTL: '43200', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: firma(c.e, c.v, c.k) } });
  return r.status;
}

/** Los avisos que tocan a un móvil: uno por noticia, o uno que las junta si son más de tres. */
export function mensajes(nuevas, zonasElegidas, region) {
  const mias = nuevas.filter((n) => n.zonas.some((z) => zonasElegidas.includes(z) || zonasElegidas.includes('@' + region[z])));
  if (mias.length > 3) return [{ t: `${mias.length} noticias nuevas en tus zonas`, b: [...new Set(mias.flatMap((n) => n.zonas))].slice(0, 6).join(', '), u: './#noticias' }];
  return mias.map((n) => ({ t: n.lugar ? `${n.zonas[0]}: ${n.lugar}` : n.zonas[0], b: `«${n.titular.slice(0, 200)}» ${n.medio}`, u: './#noticia=' + encodeURIComponent(n.url) }));
}

async function main() {
  const [antes, despues] = process.argv.slice(2), prueba = antes === '--prueba';
  const moviles = Object.keys(process.env).filter((k) => /^AVISOS_\d$/.test(k) && process.env[k].trim()).sort();
  if (!moviles.length) { console.log('Ningún móvil ha activado los avisos.'); return; }
  let nuevas = [], region = {};
  if (!prueba) {
    const leer = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), ya = new Set(leer(antes).noticias.map((n) => n.url));
    const limite = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    nuevas = leer(despues).noticias.filter((n) => !ya.has(n.url) && n.fecha >= limite);
    region = Object.fromEntries(leer(new URL('../data/zonas.geojson', import.meta.url)).features.map((f) => [f.properties.nombre, f.properties.region]));
  }
  for (const k of moviles) {
    try {
      const c = leerCodigo(process.env[k]);
      for (const m of prueba ? [{ t: 'Los avisos funcionan', b: 'Te llegará uno así cuando salga una noticia en tus zonas.', u: './#noticias' }] : mensajes(nuevas, c.z, region)) {
        const r = await enviar(c, m);
        if (r === 404 || r === 410) { console.log(`::warning::${k}: este móvil ya no recibe avisos. Hay que crear otro código en la app.`); break; }
        if (r >= 300) console.log(`::warning::${k}: el servicio de avisos ha respondido ${r}.`);
        else if (prueba) console.log(`${k}: aviso de prueba enviado.`);
      }
    } catch { console.log(`::warning::${k}: no se ha podido usar el código. Cópialo otra vez desde la app.`); }
  }
  console.log('Hecho.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
