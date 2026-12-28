import { getStore } from '@netlify/blobs';
import { claves } from './empuje.mjs';

export const APP = 'https://martigalera2004-byte.github.io';
export const moviles = () => getStore({ name: 'moviles', consistency: 'strong' });
export const estado = () => getStore({ name: 'estado', consistency: 'strong' });

/** Las claves se crean solas la primera vez y se quedan en el almacén privado: no las ve nadie ni están en el código. */
export async function misClaves() {
  const s = estado(), ya = await s.get('claves', { type: 'json' });
  if (ya) return ya;
  await s.setJSON('claves', claves(), { onlyIfNew: true });
  return s.get('claves', { type: 'json' });
}
