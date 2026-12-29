// El itinerario en un PDF de hojas A4. Se hace entero en el móvil: no se manda nada a ningún sitio.
const Pdf = (() => {
  'use strict';
  const ANCHO = 595, ALTO = 842, MARGEN = 44, K = 0.5523;
  const TINTA = [0.122, 0.094, 0.22], GRIS = [0.4, 0.38, 0.47], AZUL = [0.122, 0.435, 0.839], CLARO = [0.945, 0.94, 0.965], BLANCO = [1, 1, 1], RAYA = [0.8, 0.79, 0.85], CIELO = [0.36, 0.79, 0.97];
  // Lo que ocupa cada letra de Helvetica, normal y negrita, del espacio a la «~».
  const LETRAS = [
    '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584',
    '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584',
  ].map((t) => t.split(' ').map(Number));
  const OTRAS = { '€': [128, 556], '…': [133, 1000], '‘': [145, 278], '’': [146, 278], '“': [147, 500], '”': [148, 500], '•': [149, 350], '–': [150, 556], '—': [151, 1000] };
  const RARAS = { '«': 556, '»': 556, '¿': 611, '¡': 333, '·': 278, 'º': 365, 'ª': 370, '°': 400, 'ß': 611, 'æ': 889, 'Æ': 1000, 'ø': 611, 'Ø': 778 };
  // Las letras que Helvetica no tiene salen sin acento o, si no se puede, como «?». Los emojis se quitan.
  const limpio = (t) => [...String(t).normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f\s]+/g, ' ').replace(/(?![©®])[\p{Extended_Pictographic}\u200b-\u200f\ufe0e\ufe0f]/gu, '')].map((c) => {
    const n = c.codePointAt(0);
    if (OTRAS[c] || (n >= 32 && n < 127) || (n >= 161 && n < 256)) return c;
    const s = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s.length === 1 && s.charCodeAt(0) >= 32 && s.charCodeAt(0) < 127 ? s : '?';
  }).join('').trim();
  const letra = (c, b) => { if (OTRAS[c]) return OTRAS[c][1]; const n = c.charCodeAt(0); if (n < 127) return LETRAS[b][n - 32]; if (RARAS[c]) return RARAS[c]; const s = c.normalize('NFD')[0]; return s === 'i' ? 278 : s.charCodeAt(0) < 127 ? LETRAS[b][s.charCodeAt(0) - 32] : 600; };
  const mide = (t, cuerpo, b = 0) => [...t].reduce((s, c) => s + letra(c, b), 0) * cuerpo / 1000;
  const hexa = (t) => '<' + [...t].map((c) => (OTRAS[c] ? OTRAS[c][0] : c.charCodeAt(0)).toString(16).padStart(2, '0')).join('') + '>';
  const r1 = (x) => String(Math.round(x * 100) / 100);
  // En líneas que caben. Una palabra más ancha que la hoja se parte.
  function lineas(t, cuerpo, b, max) {
    const l = []; let x = '';
    for (let w of limpio(t).split(' ')) {
      if (x && mide(x + ' ' + w, cuerpo, b) <= max) { x += ' ' + w; continue; }
      if (x) l.push(x);
      while (mide(w, cuerpo, b) > max) { let n = 1; while (mide(w.slice(0, n + 1), cuerpo, b) <= max) n++; l.push(w.slice(0, n)); w = w.slice(n); }
      x = w;
    }
    return x ? [...l, x] : l;
  }

  function hojas() {
    const paginas = []; let h = null;
    const nueva = () => { h = { c: [], enlaces: [] }; paginas.push(h); };
    // Aquí las medidas van de arriba abajo; el PDF las cuenta al revés.
    const Y = (y) => r1(ALTO - y), rgb = (c, op) => `${c.map(r1).join(' ')} ${op}`;
    const o = {
      nueva,
      texto(t, x, y, cuerpo, { b = 0, color = TINTA, centro = false } = {}) { const s = limpio(t); h.c.push(`BT /F${b + 1} ${cuerpo} Tf ${rgb(color, 'rg')} ${r1(centro ? x - mide(s, cuerpo, b) / 2 : x)} ${Y(y)} Td ${hexa(s)} Tj ET`); return mide(s, cuerpo, b); },
      caja(x, y, w, a, r, color) { const k = r * (1 - K); h.c.push(`${rgb(color, 'rg')} ${r1(x + r)} ${Y(y)} m ${r1(x + w - r)} ${Y(y)} l ${r1(x + w - k)} ${Y(y)} ${r1(x + w)} ${Y(y + k)} ${r1(x + w)} ${Y(y + r)} c ${r1(x + w)} ${Y(y + a - r)} l ${r1(x + w)} ${Y(y + a - k)} ${r1(x + w - k)} ${Y(y + a)} ${r1(x + w - r)} ${Y(y + a)} c ${r1(x + r)} ${Y(y + a)} l ${r1(x + k)} ${Y(y + a)} ${r1(x)} ${Y(y + a - k)} ${r1(x)} ${Y(y + a - r)} c ${r1(x)} ${Y(y + r)} l ${r1(x)} ${Y(y + k)} ${r1(x + k)} ${Y(y)} ${r1(x + r)} ${Y(y)} c f`); },
      bola(x, y, r, color) { o.caja(x - r, y - r, 2 * r, 2 * r, r, color); },
      trazo(l, g, color) { if (l.length > 1) h.c.push(`${rgb(color, 'RG')} ${g} w 1 J 1 j ${l.map(([x, y], i) => `${r1(x)} ${Y(y)} ${i ? 'l' : 'm'}`).join(' ')} S`); },
      trazos(l, g, color) { if (l.length) h.c.push(`${rgb(color, 'RG')} ${g} w 1 J ${l.map(([a, b, c, d]) => `${r1(a)} ${Y(b)} m ${r1(c)} ${Y(d)} l`).join(' ')} S`); },
      dentro(x, y, w, a, f) { h.c.push(`q ${r1(x)} ${Y(y + a)} ${r1(w)} ${r1(a)} re W n`); f(); h.c.push('Q'); },
      enlace(x, y, w, a, url) { h.enlaces.push([r1(x), Y(y + a), r1(x + w), Y(y), url]); },
      cada(f) { paginas.forEach((p, i) => { h = p; f(i + 1, paginas.length); }); },
      // Todo lo que se escribe es ASCII: una letra, un byte.
      archivo(titulo) {
        const obj = [], pon = (t) => obj.push(t); // el número de cada objeto es su puesto
        pon('<< /Type /Catalog /Pages 2 0 R /Lang (es) >>'); pon('');
        pon('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); pon('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        pon(`<< /Title ${hexa(limpio(titulo))} /Creator (Vigia) >>`);
        const hijos = [];
        for (const p of paginas) {
          const c = p.c.join('\n'), notas = p.enlaces.map(([a, b, d, e, u]) => pon(`<< /Type /Annot /Subtype /Link /Rect [${a} ${b} ${d} ${e}] /Border [0 0 0] /A << /S /URI /URI (${encodeURI(u).replace(/[()\\]/g, '\\$&')}) >> >>`)), n = pon(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
          hijos.push(pon(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${n} 0 R /Annots [${notas.map((x) => `${x} 0 R`).join(' ')}] >>`));
        }
        obj[1] = `<< /Type /Pages /Count ${hijos.length} /Kids [${hijos.map((x) => `${x} 0 R`).join(' ')}] >>`;
        let t = '%PDF-1.4\n'; const pos = obj.map((x, i) => { const p = t.length; t += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), fin = t.length;
        t += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${fin}\n%%EOF\n`;
        return Uint8Array.from(t, (c) => c.charCodeAt(0));
      },
    };
    return o;
  }

  // El dibujo de la ruta: los puntos en su sitio, con las carreteras de fondo si se tienen.
  function dibujo(o, x, y, w, a, puntos, carreteras) {
    const mer = (la) => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI, xs = puntos.map((p) => p.lon), ys = puntos.map((p) => mer(p.lat));
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, e = Math.min((w - 70) / Math.max(Math.max(...xs) - Math.min(...xs), 0.12), (a - 60) / Math.max(Math.max(...ys) - Math.min(...ys), 0.08));
    const px = (la, lo) => [x + w / 2 + (lo - cx) * e, y + a / 2 - (mer(la) - cy) * e];
    o.caja(x, y, w, a, 14, CLARO);
    o.dentro(x, y, w, a, () => {
      const ya = new Set(), l = [], q = (v) => Math.round(v * 2) / 2;
      for (const [la1, lo1, la2, lo2] of carreteras || []) {
        const [A, B] = px(la1, lo1).map(q), [C, D] = px(la2, lo2).map(q), k = [A, B, C, D].join();
        if ((A === C && B === D) || Math.max(A, C) < x || Math.min(A, C) > x + w || Math.max(B, D) < y || Math.min(B, D) > y + a || ya.has(k)) continue;
        ya.add(k); l.push([A, B, C, D]);
      }
      o.trazos(l, 0.6, RAYA);
      const p = puntos.map((z) => px(z.lat, z.lon));
      o.trazo(p, 6, BLANCO); o.trazo(p, 3, AZUL);
      p.map((z, i) => [z, i]).reverse().forEach(([[a1, b1], i]) => { o.bola(a1, b1, 11, BLANCO); o.bola(a1, b1, 9.5, AZUL); o.texto(String(i + 1), a1, b1 + 3.8, 10.5, { b: 1, color: BLANCO, centro: true }); });
    });
  }

  // {titulo, sub, puntos: [{n, cuando, lat, lon, mapa, tramo, dias: [{t, l: [{h, n}]}]}], carreteras, pie, credito}
  function itinerario(d) {
    const o = hojas(), W = ANCHO - 2 * MARGEN, X = MARGEN + 38, FIN = ALTO - 62;
    let y = 0;
    const salta = () => { o.nueva(); y = MARGEN; }, cabe = (a) => { if (y + a > FIN) salta(); };
    o.nueva();
    const tit = lineas(d.titulo, 25, 1, W), sub = lineas(d.sub, 12, 0, W), alto = 42 + tit.length * 29 + sub.length * 16;
    o.caja(-20, -20, ANCHO + 40, alto + 20, 20, TINTA);
    y = 46; for (const t of tit) { o.texto(t, MARGEN, y, 25, { b: 1, color: BLANCO }); y += 29; }
    y -= 4; for (const t of sub) { o.texto(t, MARGEN, y, 12, { color: CIELO }); y += 16; }
    y = alto + 18; dibujo(o, MARGEN, y, W, 210, d.puntos, d.carreteras); y += 210 + 26;
    d.puntos.forEach((p, i) => {
      const nom = lineas(p.n, 14, 1, W - 38 - 84), dias = p.dias.map((x) => ({ t: x.t, l: x.l.map((s) => ({ h: s.h, l: lineas(s.n, 10.5, 0, W - 38 - 40) })) }));
      cabe(nom.length * 17 + 20 + (dias[0] ? 34 : 0));
      const arriba = y; o.bola(MARGEN + 12, y + 8, 12, AZUL); o.texto(String(i + 1), MARGEN + 12, y + 12.2, 12, { b: 1, color: BLANCO, centro: true });
      const m = 'Ver en el mapa', mw = mide(m, 9.5); o.texto(m, MARGEN + W - mw, y + 12, 9.5, { color: AZUL }); o.enlace(MARGEN + W - mw - 6, y - 2, mw + 12, 22, p.mapa);
      for (const t of nom) { o.texto(t, X, y + 13, 14, { b: 1 }); y += 17; }
      o.texto(p.cuando, X, y + 11, 11, { color: GRIS }); y += 18;
      for (const x of dias) {
        cabe(32); o.texto(x.t, X, y + 13, 10.5, { b: 1 }); y += 17;
        for (const s of x.l) { cabe(s.l.length * 14); o.texto(s.h, X, y + 11, 10.5, { color: GRIS }); for (const t of s.l) { o.texto(t, X + 40, y + 11, 10.5); y += 14; } }
        y += 3;
      }
      if (i === d.puntos.length - 1) return;
      const tr = p.tramo ? lineas(p.tramo, 9.5, 0, W - 38) : [], sigue = arriba < y; y += 4;
      cabe(tr.length * 12 + 14);
      const a0 = sigue && y > arriba ? arriba + 26 : y - 2, fin = y + Math.max(tr.length * 12, 6) + 6;
      if (fin > a0) o.trazo([[MARGEN + 12, a0], [MARGEN + 12, fin]], 2, AZUL);
      for (const t of tr) { o.texto(t, X, y + 9, 9.5, { color: AZUL }); y += 12; }
      y = Math.max(y, fin) + 8;
    });
    y += 14; const pie = lineas(d.pie, 9.5, 0, W - 28); cabe(pie.length * 13 + 22); o.caja(MARGEN, y, W, pie.length * 13 + 18, 12, CLARO); y += 9; for (const t of pie) { o.texto(t, MARGEN + 14, y + 10, 9.5); y += 13; }
    o.cada((n, de) => { const t = `Página ${n} de ${de}`; o.texto(d.credito, MARGEN, ALTO - 30, 8, { color: GRIS }); o.texto(t, ANCHO - MARGEN - mide(t, 8), ALTO - 30, 8, { color: GRIS }); });
    return o.archivo(d.titulo);
  }
  return { itinerario };
})();
