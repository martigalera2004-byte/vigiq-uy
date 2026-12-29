"""Red de carreteras sencilla (autopista a terciaria) para calcular kilómetros y tiempo en coche en el móvil, sin mandar la ruta a nadie.

Uso:  python3 -I herramientas/construir_carreteras.py CARPETA [uruguay] [mallorca]
  CARPETA  carre-{uruguay,mallorca}.json: [[clase 0-4, enlace 0/1, [[x, y], …]], …], de las teselas de OpenFreeMap (OpenStreetMap), en unidades de tesela × 4096: zoom 11 en Uruguay y 12 en Mallorca, por las curvas de la sierra.
Escribe data/carreteras-{…}.json: {fuente, nodos: [lat·1e4, lon·1e4, … en diferencias], tramos: [a, b, metros, segundos, …]}
La velocidad es una estimación por tipo de carretera, más baja dentro de las ciudades. No sabe de tráfico ni de obras.
"""
import json, math, sys
from pathlib import Path
import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
ZOOM = {"uruguay": 11, "mallorca": 12}
KMH = [110, 95, 78, 62, 48]
# Dentro de una ciudad: (radio en km, velocidad máxima). La autopista no baja tanto.
CIUDAD = {"Montevideo": (11, 27), "Palma": (4.5, 27)}


def main(carpeta, cuales):
    pueblos = json.loads((RAIZ / "data/pueblos.json").read_text())
    for k in cuales:
        MUNDO = 2 ** ZOOM[k] * 4096
        lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / MUNDO))))
        esc = 40075016.7 / MUNDO * math.cos(math.radians(-34 if k == "uruguay" else 39.6))
        paso, junta = 60 / esc, (75 if k == "uruguay" else 15) / esc
        centros = [(p[2], p[1], *CIUDAD.get(p[0], (2.2 if p[3] < 8 else 1, 38))) for p in pueblos[k]]
        a_xy = lambda lon, la: ((lon + 180) / 360 * MUNDO, (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * MUNDO)
        arbol_c = [(*a_xy(lo, la), r * 1000 / esc, v) for lo, la, r, v in centros]
        pts, segs = [], []
        for c, enlace, l in json.loads((carpeta / f"carre-{k}.json").read_text()):
            for i, ((x1, y1), (x2, y2)) in enumerate(zip(l, l[1:])):
                d = math.hypot(x2 - x1, y2 - y1)
                curva = 0  # grados de giro por km alrededor de este trozo: las carreteras de montaña van más despacio
                if c > 1:
                    a, b = max(0, i - 6), min(len(l) - 1, i + 7)
                    q, largo = l[a:b + 1], 0
                    for u, v, w in zip(q, q[1:], q[2:]):
                        g = abs(math.atan2(w[1] - v[1], w[0] - v[0]) - math.atan2(v[1] - u[1], v[0] - u[0]))
                        curva += math.degrees(min(g, 2 * math.pi - g))
                    largo = sum(math.dist(u, v) for u, v in zip(q, q[1:])) * esc / 1000
                    curva = curva / largo if largo > 0.15 else 0
                n = max(1, math.ceil(d / paso))
                for i in range(n):
                    segs.append((len(pts), len(pts) + 1, d / n * esc, c, enlace, curva))
                    pts += [(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n), (x1 + (x2 - x1) * (i + 1) / n, y1 + (y2 - y1) * (i + 1) / n)]
        P = np.array(pts)
        # Cada punto se pega al primero que haya a menos de unos metros: une cruces, calzadas gemelas y los bordes de las teselas.
        celda, rep, reps = {}, np.empty(len(P), int), []
        for i, (x, y) in enumerate(P):
            cx, cy, m = int(x // junta), int(y // junta), None
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for r in celda.get((cx + dx, cy + dy), ()):
                        q = math.hypot(reps[r][0] - x, reps[r][1] - y)
                        if q < junta and (m is None or q < m[0]):
                            m = (q, r)
            if m is None:
                celda.setdefault((cx, cy), []).append(len(reps))
                m = (0, len(reps))
                reps.append((x, y))
            rep[i] = m[1]
        Q = np.array(reps)
        tope = np.full(len(Q), 999.0)
        for x, y, r, v in arbol_c:
            cerca = np.hypot(Q[:, 0] - x, Q[:, 1] - y) < r
            tope[cerca] = np.minimum(tope[cerca], v)
        g = [dict() for _ in Q]
        for a, b, m, c, enlace, curva in segs:
            a, b = int(rep[a]), int(rep[b])
            if a == b:
                continue
            m = max(m, math.hypot(*(Q[a] - Q[b])) * esc)
            kmh = min(50 if enlace else KMH[c], 32 if curva > 700 else 42 if curva > 400 else 55 if curva > 220 else 999)
            grande = tope[a] < 30  # dentro de Montevideo o Palma
            v = min(kmh, max(tope[a], (75 if grande else 105) if c == 0 else (45 if grande else 80) if c == 1 else 0)) if tope[a] < 999 else kmh
            s = m / v * 3.6
            if b not in g[a] or g[a][b][1] > s:
                g[a][b] = g[b][a] = (m, s)
        # Solo el trozo grande: lo suelto no lleva a ningún sitio.
        visto, mayor = set(), []
        for i in range(len(Q)):
            if i in visto:
                continue
            pila, trozo = [i], []
            visto.add(i)
            while pila:
                u = pila.pop()
                trozo.append(u)
                for w in g[u]:
                    if w not in visto:
                        visto.add(w)
                        pila.append(w)
            if len(trozo) > len(mayor):
                mayor = trozo
        print(k, "puntos", len(Q), "en el trozo grande", len(mayor))
        vivos = set(mayor)
        cambia = True
        while cambia:  # quita los nudos de paso y los callejones de menos de 300 m
            cambia = False
            for u in list(vivos):
                v = g[u]
                if len(v) == 2:
                    (a, (m1, s1)), (b, (m2, s2)) = v.items()
                    if m1 + m2 < 1800:
                        if b not in g[a] or g[a][b][1] > s1 + s2:
                            g[a][b] = g[b][a] = (m1 + m2, s1 + s2)
                        del g[a][u], g[b][u]
                        g[u] = {}
                        vivos.discard(u)
                        cambia = True
                elif len(v) == 1:
                    (a, (m1, _)), = v.items()
                    if m1 < 300:
                        del g[a][u]
                        g[u] = {}
                        vivos.discard(u)
                        cambia = True
        orden = sorted(vivos, key=lambda u: (int(Q[u][1] // 3000), Q[u][0]))
        num = {u: i for i, u in enumerate(orden)}
        nodos, pla, plo = [], 0, 0
        for u in orden:
            la, lo = round(lat(Q[u][1]) * 1e4), round((Q[u][0] / MUNDO * 360 - 180) * 1e4)
            nodos += [la - pla, lo - plo]
            pla, plo = la, lo
        tramos = []
        for u in orden:
            for w, (m, s) in sorted(g[u].items(), key=lambda x: num[x[0]]):
                if num[w] > num[u]:
                    tramos += [num[u], num[w] - num[u], round(m), round(s)]
        p = RAIZ / f"data/carreteras-{k}.json"
        p.write_text(json.dumps({"fuente": "© OpenStreetMap, por OpenFreeMap", "nodos": nodos, "tramos": tramos}, separators=(",", ":"), ensure_ascii=False))
        print(p.name, p.stat().st_size // 1024, "KB", len(orden), "nudos", len(tramos) // 4, "tramos")


main(Path(sys.argv[1]), sys.argv[2:] or ("uruguay", "mallorca"))
