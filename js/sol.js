/* ¿Está el sol por encima del horizonte? Cálculo astronómico sencillo, sin conexión. Error de un par de minutos. */
const Sol = (() => {
  const R = Math.PI / 180;
  function altura(t, lat, lon) {
    const d = t / 86400000 - 10957.5; // días desde el 1 ene 2000 a las 12:00 UTC
    const g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
    const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = 23.439 * R;
    const ar = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
    const h = (280.46062 + 360.98564737 * d + lon) * R - ar;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(h)) / R;
  }
  const arriba = (t, lat, lon) => altura(t, lat, lon) > -0.833; // borde superior del sol, con refracción
  // Próximo amanecer o atardecer después de t, al minuto.
  function cambio(t, lat, lon) {
    const ahora = arriba(t, lat, lon);
    let x = t;
    while (arriba(x, lat, lon) === ahora && x < t + 86400000) x += 60000;
    return x;
  }
  // De 0 (sol fuera) a 1 (noche cerrada: sol 6° por debajo del horizonte). El crepúsculo dura alrededor de media hora.
  const oscuro = (t, lat, lon) => Math.min(1, Math.max(0, (-0.833 - altura(t, lat, lon)) / 5.167));
  return { arriba, cambio, oscuro };
})();
if (typeof module !== 'undefined') module.exports = Sol;
