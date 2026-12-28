"""Crea data/mapa.json: qué cuadros del mapa guarda el móvil para usarlo sin conexión, por zona.

Uso:  python3 herramientas/construir_mapa.py
Son los cuadros de nivel 14 que tocan las calles de la app (y un poco alrededor). Los niveles más lejanos los calcula js/mapa.js.
Aquí no se descarga nada: los pide el móvil a OpenFreeMap cuando el usuario pulsa el botón, dentro de sus límites
(3.000 cuadros, 50 MB y 4 peticiones a la vez por descarga: https://openfreemap.org/tos/).
"""
import json, math
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
Z = 14
sale = {}
for region in ("montevideo", "maldonado", "rocha", "mallorca"):
    d = json.loads((RAIZ / f"data/red-{region}.json").read_text())
    a, b = d["o"]
    v = set()
    for i in range(0, len(d["n"]), 2):
        a += d["n"][i]; b += d["n"][i + 1]
        la, lo = math.radians(a / 1e5), b / 1e5
        x, y = (lo + 180) / 360 * 2**Z, (1 - math.asinh(math.tan(la)) / math.pi) / 2 * 2**Z
        # El vecino solo si la calle queda a menos de un cuarto de cuadro del borde.
        for dx in (-.25, .25):
            for dy in (-.25, .25):
                v.add((int(x + dx), int(y + dy)))
    filas = {}
    for x, y in sorted(v):
        filas.setdefault(x, []).append(y)
    # [columna, fila inicial, fila final, …] por tramos seguidos
    tramos = []
    for x, ys in filas.items():
        ini = prev = ys[0]
        for y in ys[1:] + [None]:
            if y != prev + 1 if y is not None else True:
                tramos.append([x, ini, prev]); ini = y
            prev = y
    sale[region] = tramos
    total = {(x >> s, y >> s, Z - s) for x, y in v for s in range(0, Z + 1)}
    print(region, len(v), "cuadros de nivel 14;", len(total), "en total;", len(tramos), "tramos")
(RAIZ / "data/mapa.json").write_text(json.dumps({"z": Z, "zonas": sale}, separators=(",", ":")))
