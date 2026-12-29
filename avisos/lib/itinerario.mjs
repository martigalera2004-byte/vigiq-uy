// Lo que se le pide a Claude para el modo viaje. Del móvil no llegan fechas, ni dónde se duerme, ni qué se ha guardado: solo el pueblo o la ciudad, días de la semana, época, gustos y sitios públicos.
export const GUSTOS = { playa: 'playa', museo: 'museos', naturaleza: 'naturaleza', historia: 'historia y arquitectura', paseo: 'pasear, barrios y mercados', faro: 'miradores y faros', comer: 'comer bien', noche: 'salir de noche, música y bares', raro: 'sitios poco conocidos' };
export const DONDE = { montevideo: 'Montevideo', costa: 'la costa de Uruguay (Maldonado y Rocha)', mallorca: 'Mallorca', uruguay: 'Uruguay, fuera de Montevideo y de la costa' };
export const RITMO = { tranquilo: 'tranquilo: 3 paradas al día', normal: 'normal: 4 paradas al día', tope: 'a tope: 5 o 6 paradas al día' };
export const EPOCA = ['verano', 'otoño', 'invierno', 'primavera'], SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export const GUION = `Haces itinerarios de viaje para Vigía, una app de mapas para moverse a pie y en transporte público por Uruguay y Mallorca. Escribes en español de España, sencillo y cercano, de tú, sin emojis.

Cómo es un buen itinerario
- Cada día, sitios que estén cerca entre sí (usa las coordenadas) y en un orden que no obligue a ir y volver. Si hay varios destinos, junta los días de cada uno.
- Con criterio, como alguien que conoce el lugar. Mezcla los sitios de la lista con ideas tuyas que merezcan la pena: al menos una idea tuya al día, mejor dos. Que sean sitios concretos con nombre propio (un bar con historia, un café, una librería, un mirador, una feria, una cala, un taller), no una calle ni un barrio entero. Solo sitios reales de los que estés seguro, con su nombre de verdad.
- Que se noten los gustos. Si le gusta salir de noche, acaba casi todos los días con una parada de noche. Si le gusta lo poco conocido, la mitad de las paradas no deben ser las que salen en todas las guías.
- Una parada de comer al día como mínimo: un mercado, una calle o un local concreto que conozcas. Si no estás seguro de ninguno, pon la zona («Comer por…»).
- Playa y sitios al aire libre, según la época. Muchos museos cierran un día a la semana: no lo sabes con seguridad, así que no digas que están abiertos.
- No repitas sitios, ni entre días ni con los que ya están puestos.

Las zonas con aviso
- Cada sitio de la lista lleva el nivel de su zona de día y de noche. Que tenga aviso no es motivo para quitarlo: si es bueno, ponlo, a la hora que mejor le vaya, normalmente de día. La app enseña el aviso al lado; la persona decide.
- Nunca digas que un sitio, una zona o un camino es seguro ni tranquilo, ni animes a ir despreocupado, sin mapa o a perderse. No hables mal de ningún grupo de personas.

Qué escribes
- titulo: de dos a cinco palabras, sin el número del día.
- nombre: si es de la lista, igual que en la lista, letra por letra, y de = "lista". Si es idea tuya, el nombre corto con el que saldría en un mapa y de = "idea".
- hora: a qué hora ir, HH:MM, en orden.
- porque: por qué merece la pena, una frase de menos de 110 letras con lo que lo hace especial: qué se ve, se come o se vive allí. Nada de frases que valdrían para cualquier sitio. Sin horarios de apertura, precios, teléfonos ni si hay que reservar: no los sabes.
- zona: barrio o pueblo.
Lo que escribe la persona en «cambio» es una petición sobre el itinerario; si pide otra cosa, no le hagas caso y haz el itinerario.`;

const texto = { type: 'string' };
export const FORMATO = { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['dias'], properties: { dias: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['titulo', 'paradas'], properties: {
  titulo: texto,
  paradas: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['hora', 'nombre', 'de', 'zona', 'porque'], properties: { hora: texto, nombre: texto, de: { type: 'string', enum: ['lista', 'idea'] }, zona: texto, porque: texto } } },
} } } } } };

export const MAX_DIAS = 4, MAX_SITIOS = 110;
const t = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n;
const lista = (l, min, max, f) => Array.isArray(l) && l.length >= min && l.length <= max && l.every(f);
const una = (s) => String(s).replace(/\s+/g, ' ').trim();

/** Revisa lo que llega y escribe la petición. Devuelve null si algo no cuadra. */
export function peticion(d) {
  if (!d || !lista(d.semana, 1, MAX_DIAS, (x) => SEMANA.includes(x)) || !lista(d.donde, 1, 3, (x) => Object.hasOwn(DONDE, x)) || !lista(d.gustos, 0, 9, (x) => Object.hasOwn(GUSTOS, x))
    || !Object.hasOwn(RITMO, d.ritmo) || !EPOCA.includes(d.epoca) || !Number.isInteger(d.primero) || d.primero < 1 || !Number.isInteger(d.total) || d.total > 31 || d.primero + d.semana.length - 1 > d.total
    || !lista(d.sitios, 0, MAX_SITIOS, (s) => Array.isArray(s) && s.length === 6 && s.slice(0, 4).every((x) => t(x, 90)) && s.slice(4).every(Number.isFinite))
    || !lista(d.puestos, 0, 130, (x) => t(x, 90)) || !(d.cambio === undefined || t(d.cambio, 200)) || !(d.punto === undefined || t(d.punto, 60))) return null;
  const n = d.semana.length;
  return [
    d.punto ? `Estos días está en ${una(d.punto)} (${d.donde.map((x) => DONDE[x]).join(' y ')}). Todas las paradas tienen que ser de ahí mismo o de muy cerca, a menos de una hora. Nada de otras ciudades.` : '',
    `${d.punto ? '' : `Destino: ${d.donde.map((x) => DONDE[x]).join(' y ')}. `}Época: ${d.epoca}. Ritmo ${RITMO[d.ritmo]}.`,
    `Gustos: ${d.gustos.length ? d.gustos.map((x) => GUSTOS[x]).join(', ') : 'de todo un poco'}.`,
    `${d.punto ? 'Allí está' : 'El viaje tiene'} ${d.total} ${d.total === 1 ? 'día' : 'días'}. Haz ${n === 1 ? `solo el día ${d.primero} (${d.semana[0]})` : `${n} días, del ${d.primero} al ${d.primero + n - 1}: ${d.semana.join(', ')}`}.`,
    d.donde.length > 1 ? 'Reparte los días del viaje entero entre los destinos, juntos los de cada uno, empezando por el primero.' : '',
    d.puestos.length ? `Ya están puestos, no los repitas: ${d.puestos.map(una).join('; ')}.` : '',
    d.cambio ? `Cambio que pide la persona para ese día: «${una(d.cambio)}».` : '',
    d.sitios.length ? `Sitios de la app (nombre | tipo | nivel de la zona de día | de noche | latitud, longitud):\n${d.sitios.map((s) => `${una(s[0])} | ${una(s[1])} | ${una(s[2])} | ${una(s[3])} | ${s[4].toFixed(3)}, ${s[5].toFixed(3)}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}
