// Próximas salidas de una parada del TIB (bus, tren y metro de Mallorca), con la hora estimada y la posición del vehículo.
// La web del TIB no deja que otra web lea estos datos desde el móvil: esta función los pide y los pasa. No guarda nada.
import { APP } from '../../lib/almacen.mjs';

const ORIGEN = new URL(APP).origin;
const hora = (x) => (typeof x === 'string' && /T\d\d:\d\d/.test(x) ? x.slice(11, 16) : null);

export default async (req) => {
  const cab = { 'access-control-allow-origin': ORIGEN, vary: 'origin', 'content-type': 'application/json', 'cache-control': 'public, max-age=10', 'netlify-cdn-cache-control': 'public, max-age=15' };
  const parada = new URL(req.url).searchParams.get('parada') || '';
  if (req.method !== 'GET' || !/^\d{1,6}$/.test(parada)) return new Response('{"error":"parada"}', { status: 400, headers: { ...cab, 'cache-control': 'no-store', 'netlify-cdn-cache-control': 'no-store' } });
  try {
    const r = await fetch(`https://www.tib.org/o/manager/stop-code/${parada}/departures/ctmr4?res=14`, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Vigia/1.0' } });
    if (!r.ok) throw new Error('TIB ' + r.status);
    const l = await r.json();
    if (!Array.isArray(l)) throw new Error('TIB: respuesta rara');
    const salidas = l.map((x) => {
      const c = x.realTrip?.lastCoords, vivo = x.realTrip?.aet;
      // hora = estimación con el vehículo localizado; prevista = la del horario ajustado
      return { linea: String(x.lcod || ''), destino: String(x.etn || ''), viaje: x.trip_id, prevista: hora(x.aet), dia: String(x.aet || '').slice(0, 10), hora: hora(vivo), ...(c && Math.abs(c.lat) > 1 ? { lat: c.lat, lon: c.lng } : {}), demanda: x.dem === true };
    }).filter((x) => x.linea && x.prevista);
    return new Response(JSON.stringify({ parada, salidas }), { headers: cab });
  } catch (e) {
    console.warn(String(e));
    return new Response('{"error":"sin respuesta del TIB"}', { status: 502, headers: { ...cab, 'cache-control': 'no-store', 'netlify-cdn-cache-control': 'no-store' } });
  }
};
export const config = { path: '/tib', method: 'GET', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
