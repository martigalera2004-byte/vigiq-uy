// El chat de la app: pasa la conversación a Claude Haiku (con la IA que incluye Netlify, sin clave propia) y devuelve lo que contesta.
// No guarda ni escribe en el registro lo que se pregunta. Las herramientas las ejecuta la app en el móvil.
import Anthropic from '@anthropic-ai/sdk';
import { APP } from '../../lib/almacen.mjs';
import { apuntar, precio } from '../../lib/gasto.mjs';
import { GUION, HERRAMIENTAS } from '../../lib/guion.mjs';

const MODELO = 'claude-haiku-5-5', RESERVA = 0.005; // lo que podría costar como mucho una llamada
const MAX_BYTES = 70000, MAX_MENSAJES = 80, MAX_VUELTAS = 6;
const texto = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n;
const NOMBRES = new Set(HERRAMIENTAS.map((h) => h.name));

const bloqueUsuario = (b) => (b?.type === 'text' && texto(b.text, 2000)) || (b?.type === 'tool_result' && texto(b.tool_use_id, 100) && texto(b.content, 9000));
const bloqueSuyo = (b) => (b?.type === 'text' && texto(b.text, 12000)) || (b?.type === 'tool_use' && texto(b.id, 100) && NOMBRES.has(b.name) && b.input && typeof b.input === 'object') || (b?.type === 'thinking' && texto(b.signature, 40000)) || b?.type === 'redacted_thinking';
export const vale = (l) => Array.isArray(l) && l.length > 0 && l.length <= MAX_MENSAJES && l[0].role === 'user' && l[l.length - 1].role === 'user'
  && l.every((m) => (m?.role === 'user' || m?.role === 'assistant') && Array.isArray(m.content) && m.content.length > 0 && m.content.length < 20 && m.content.every(m.role === 'user' ? bloqueUsuario : bloqueSuyo));
// Cuántas veces seguidas ha consultado ya para esta pregunta.
export const vueltas = (l) => { let n = 0; for (let i = l.length - 1; i >= 0 && (l[i].role !== 'user' || l[i].content.some((b) => b.type === 'tool_result')); i--) if (l[i].role === 'user') n++; return n; };

export default async (req) => {
  const cabeceras = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
  const r = (d, status = 200) => Response.json(d, { status, headers: cabeceras });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
  if (req.headers.get('origin') !== APP) return r({ error: 'origen' }, 403);
  const cuerpo = await req.text();
  let d;
  try { d = cuerpo.length <= MAX_BYTES ? JSON.parse(cuerpo) : null; } catch { d = null; }
  if (!vale(d?.mensajes)) return r({ error: 'datos' }, 400);
  if (!(await apuntar(RESERVA, true))) return r({ error: 'tope' }, 429);
  let gastado = 0;
  try {
    const m = await new Anthropic({ timeout: 40000, maxRetries: 1 }).messages.create({
      model: MODELO, max_tokens: 3000, output_config: { effort: 'low' }, cache_control: { type: 'ephemeral' },
      system: GUION, tools: HERRAMIENTAS, tool_choice: { type: vueltas(d.mensajes) >= MAX_VUELTAS ? 'none' : 'auto' }, messages: d.mensajes,
    });
    gastado = precio(m.usage);
    console.log('chat', m.stop_reason, JSON.stringify(m.usage));
    return r({ fin: m.stop_reason, contenido: m.content });
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.warn('chat', e.status, e.name, String(e.message).slice(0, 300)); else console.warn('chat', String(e).slice(0, 300));
    return r({ error: e instanceof Anthropic.RateLimitError ? 'prisa' : 'ia' }, 502);
  } finally {
    await apuntar(gastado - RESERVA, false).catch((e) => console.warn('gasto', String(e)));
  }
};

export const config = { path: '/chat', method: ['POST', 'OPTIONS'], rateLimit: { windowLimit: 24, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
