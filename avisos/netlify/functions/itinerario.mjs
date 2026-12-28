// El itinerario del modo viaje: hasta cuatro días por llamada, con Claude Haiku. No guarda ni escribe en el registro lo que se pide.
import Anthropic from '@anthropic-ai/sdk';
import { APP } from '../../lib/almacen.mjs';
import { apuntar, precio } from '../../lib/gasto.mjs';
import { GUION, FORMATO, peticion } from '../../lib/itinerario.mjs';

const MODELO = 'claude-haiku-5-5', RESERVA = 0.006; // lo que podría costar como mucho una llamada
const MAX_BYTES = 30000;

export default async (req) => {
  const cabeceras = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
  const r = (d, status = 200) => Response.json(d, { status, headers: cabeceras });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
  if (req.headers.get('origin') !== APP) return r({ error: 'origen' }, 403);
  const cuerpo = await req.text();
  let pide;
  try { pide = cuerpo.length <= MAX_BYTES ? peticion(JSON.parse(cuerpo)) : null; } catch { pide = null; }
  if (!pide) return r({ error: 'datos' }, 400);
  if (!(await apuntar(RESERVA, true))) return r({ error: 'tope' }, 429);
  let gastado = 0;
  try {
    const m = await new Anthropic({ timeout: 50000, maxRetries: 0 }).messages.create({
      model: MODELO, max_tokens: 6000, output_config: { effort: 'low', format: FORMATO }, system: GUION, messages: [{ role: 'user', content: pide }],
    });
    gastado = precio(m.usage);
    console.log('itinerario', m.stop_reason, JSON.stringify(m.usage));
    if (m.stop_reason !== 'end_turn') return r({ error: 'ia' }, 502);
    return r({ ...JSON.parse(m.content.filter((b) => b.type === 'text').pop().text), creditos: Number((gastado * 180).toFixed(2)) });
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.warn('itinerario', e.status, e.name, String(e.message).slice(0, 300)); else console.warn('itinerario', String(e.name));
    return r({ error: e instanceof Anthropic.RateLimitError ? 'prisa' : 'ia' }, 502);
  } finally {
    await apuntar(gastado - RESERVA, false).catch((e) => console.warn('gasto', String(e)));
  }
};

export const config = { path: '/itinerario', method: ['POST', 'OPTIONS'], rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
