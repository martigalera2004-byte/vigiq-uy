// Tope de gasto del chat. El plan gratis de Netlify tiene unos créditos al mes para todo: si el chat se los comiera, se pararían también los avisos.
// Solo se apunta el gasto de cada día en dólares. Nunca las preguntas ni quién pregunta.
import { estado } from './almacen.mjs';

export const TOPE_DIA = 0.05, TOPE_MES = 0.4; // 1 $ = 180 créditos
const PRECIO = { input_tokens: 0.1e-6, output_tokens: 0.5e-6, cache_read_input_tokens: 0.01e-6, cache_creation_input_tokens: 0.125e-6 };
export const precio = (uso) => Object.entries(PRECIO).reduce((s, [k, p]) => s + (uso?.[k] || 0) * p, 0);

/** Suma `cantidad` al día de hoy. Con `tope`, no la suma y devuelve false si se pasaría. */
export async function apuntar(cantidad, tope, almacen = estado(), hoy = new Date()) {
  const dia = hoy.toISOString().slice(0, 10), desde = new Date(hoy - 31 * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < 6; i++) {
    const ya = await almacen.getWithMetadata('gasto-chat', { type: 'json' });
    const d = Object.fromEntries(Object.entries(ya?.data || {}).filter(([k]) => k > desde));
    const mes = Object.values(d).reduce((a, b) => a + b, 0);
    if (tope && ((d[dia] || 0) + cantidad > TOPE_DIA || mes + cantidad > TOPE_MES)) return false;
    d[dia] = Math.max(0, (d[dia] || 0) + cantidad);
    const { modified } = await almacen.setJSON('gasto-chat', d, ya ? { onlyIfMatch: ya.etag } : { onlyIfNew: true });
    if (modified) return true;
  }
  return false; // demasiadas a la vez: mejor no gastar
}
