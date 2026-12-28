// La app apunta aquí un móvil y sus zonas, los cambia, los borra o pide un aviso de prueba.
import crypto from 'node:crypto';
import { APP, misClaves, moviles } from '../../lib/almacen.mjs';
import { enviar, valida } from '../../lib/empuje.mjs';

const MAXIMO = 100; // móviles apuntados
const base64 = (s, n) => typeof s === 'string' && /^[\w-]+$/.test(s) && Buffer.from(s, 'base64url').length === n;

export default async (req) => {
  const cabeceras = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
  const r = (d, status = 200) => Response.json(d, { status, headers: cabeceras });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
  if (req.headers.get('origin') && req.headers.get('origin') !== APP) return r({ error: 'origen' }, 403);
  if (req.method === 'GET') return r({ clave: (await misClaves()).v });

  const texto = await req.text();
  let d;
  try { d = texto.length < 8000 ? JSON.parse(texto) : null; } catch { d = null; }
  if (!d || !valida(d.e)) return r({ error: 'datos' }, 400);
  const almacen = moviles(), id = crypto.createHash('sha256').update(d.e).digest('hex');

  if (d.que === 'borrar') { await almacen.delete(id); return r({ ok: true }); }
  if (d.que === 'probar') {
    const m = await almacen.get(id, { type: 'json' });
    if (!m) return r({ error: 'no apuntado' }, 404);
    const s = await enviar({ ...m, ...(await misClaves()) }, { t: 'Los avisos funcionan', b: 'Te llegará uno así cuando salga una noticia en tus zonas.', u: './#noticias' });
    if (s === 404 || s === 410) await almacen.delete(id);
    console.log('prueba', s);
    return r({ ok: s < 300, respuesta: s });
  }
  if (d.que !== 'guardar' || !base64(d.p, 65) || !base64(d.a, 16) || !Array.isArray(d.z) || !d.z.length || d.z.length > 120 || !d.z.every((z) => typeof z === 'string' && z.length < 60)) return r({ error: 'datos' }, 400);
  if (!(await almacen.getMetadata(id)) && (await almacen.list()).blobs.length >= MAXIMO) return r({ error: 'lleno' }, 503);
  await almacen.setJSON(id, { e: d.e, p: d.p, a: d.a, z: d.z });
  return r({ ok: true });
};

export const config = { path: '/movil', method: ['GET', 'POST', 'OPTIONS'], rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
