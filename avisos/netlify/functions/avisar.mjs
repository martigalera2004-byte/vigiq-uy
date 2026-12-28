// Dos veces por hora mira si la web tiene noticias nuevas y avisa a los móviles que han elegido esas zonas.
import { APP, estado, misClaves, moviles } from '../../lib/almacen.mjs';
import { enviar, mensajes } from '../../lib/empuje.mjs';

const WEB = APP + '/vigiq-uy/data/';
const leer = async (f) => { const r = await fetch(WEB + f, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };

export default async () => {
  const { noticias } = await leer('noticias.json'), s = estado(), antes = await s.get('vistas', { type: 'json' });
  const urls = noticias.map((n) => n.url), limite = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const nuevas = antes ? noticias.filter((n) => !antes.includes(n.url) && n.fecha >= limite) : []; // la primera vez solo apunta las que ya hay
  if (antes && urls.every((u) => antes.includes(u))) return;
  // Se cargan las zonas antes de darlas por vistas: si algo falla aquí, se vuelve a intentar en la siguiente vuelta.
  const region = nuevas.length ? Object.fromEntries((await leer('zonas.geojson')).features.map((f) => [f.properties.nombre, f.properties.region])) : {};
  // Las que salen un momento de la lista se recuerdan, para no avisar dos veces.
  await s.setJSON('vistas', [...new Set([...urls, ...(antes || [])])].slice(0, 1000));
  if (!nuevas.length) return;
  const almacen = moviles(), firmas = await misClaves(), { blobs } = await almacen.list();
  let bien = 0, mal = 0;
  await Promise.all(blobs.map(async ({ key }) => {
    try {
      const m = await almacen.get(key, { type: 'json' });
      for (const t of m ? mensajes(nuevas, m.z, region) : []) {
        let r = await enviar({ ...m, ...firmas }, t);
        if (r === 429 || r >= 500) r = await enviar({ ...m, ...firmas }, t);
        if (r === 404 || r === 410) { await almacen.delete(key); break; } // ese móvil ha apagado los avisos
        r < 300 ? bien++ : mal++;
      }
    } catch { mal++; }
  }));
  console.log(`noticias nuevas: ${nuevas.length}, avisos enviados: ${bien}, fallidos: ${mal}`);
};

export const config = { schedule: '11,41 * * * *' };
