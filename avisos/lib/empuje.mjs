// Cifra y manda avisos Web Push, sin paquetes externos.
import crypto from 'node:crypto';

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

/** Solo se aceptan direcciones de los servicios de avisos de los navegadores. */
export function valida(e) {
  try { const u = new URL(e); return u.protocol === 'https:' && !u.port && !u.username && SERVIDORES.test(u.hostname) && e.length < 1000; } catch { return false; }
}

/** Claves nuevas para firmar los avisos. */
export function claves() {
  const k = crypto.createECDH('prime256v1');
  k.generateKeys();
  return { v: b64(k.getPublicKey()), k: b64(Buffer.concat([Buffer.alloc(32), k.getPrivateKey()]).subarray(-32)) };
}

/** c = {e: dirección, p y a: claves del móvil, v y k: claves del servicio}. Devuelve el código de respuesta. */
export async function enviar(c, mensaje, pedir = fetch) {
  const r = await pedir(c.e, { method: 'POST', signal: AbortSignal.timeout(10000), body: cifrar(JSON.stringify(mensaje), c.p, c.a),
    headers: { TTL: '43200', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: firma(c.e, c.v, c.k) } });
  return r.status;
}

/** Los avisos que tocan a un móvil: uno por noticia, o uno que las junta si son más de tres. */
export function mensajes(nuevas, zonasElegidas, region) {
  const mias = nuevas.filter((n) => n.zonas.some((z) => zonasElegidas.includes(z) || zonasElegidas.includes('@' + (n.r || region[z]))));
  if (mias.length > 3) return [{ t: `${mias.length} noticias nuevas en tus zonas`, b: [...new Set(mias.flatMap((n) => n.zonas))].slice(0, 6).join(', '), u: './#noticias' }];
  return mias.map((n) => ({ t: n.lugar ? `${n.zonas[0]}: ${n.lugar}` : n.zonas[0], b: `«${n.titular.slice(0, 200)}» ${n.medio}`, u: './#noticia=' + encodeURIComponent(n.url) }));
}
