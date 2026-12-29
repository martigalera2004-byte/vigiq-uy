"""Tarifas oficiales de taxi y los límites de los departamentos de Uruguay que tienen tarifa propia.

Uso:  python3 -I herramientas/construir_taxi.py CARPETA
  CARPETA  dep9.json y dep10.json: líneas [[lon, lat], …] de los límites administrativos (nivel 4 o menos) de las teselas de zoom 9 y 10 de OpenFreeMap (OpenStreetMap).
Las tarifas se copian a mano de los boletines oficiales (enlaces abajo): al salir una nueva, se cambian aquí la fecha, el enlace y los números. Necesita shapely.
"""
import collections, json, sys
from pathlib import Path
from shapely import set_precision
from shapely.geometry import LineString, Point, box
from shapely.ops import polygonize, unary_union

RAIZ = Path(__file__).resolve().parent.parent
TARIFAS = {
    "uruguay": {
        "fecha": "2026-07-03", "norma": "Resolución 111/026 del Ministerio de Economía", "enlace": "https://www.impo.com.uy/bases/resoluciones/111-2026",
        "noche": [22, 6], "recargo": 0.2,
        # bajada de bandera, metros que incluye, precio de cada ficha, metros por ficha
        "zonas": {"Montevideo": [70.95, 100, 4.13, 100], "Maldonado": [90.45, 700, 13.00, 140], "Aeropuerto de Carrasco": [75.26, 700, 12.60, 110], "Canelones, Colonia y San José": [81.11, 700, 11.67, 140],
                  "Salto": [99.63, 250, 5.76, 100], "Tacuarembó": [85.47, 700, 9.56, 140], "resto": [71.57, 250, 4.19, 100]},
        "aeropuerto": [-34.8325, -56.0143],
    },
    "mallorca": {
        "fecha": "2026-12-05", "norma": "BOIB 156/2026, tarifa interurbana", "enlace": "https://www.caib.es/eboibfront/pdf/es/2026/156/1234714", "desde": "2027-01-01",
        "noche": [21, 6],
        "dia": [3.35, 1.25], "cara": [4.25, 1.45],  # bajada y kilómetro; «cara» es de noche, en fin de semana y en festivo
        "aeropuerto": [39.5517, 2.7388], "suplemento": 4.65,
        # Suplementos de montaña: [lat, lon, euros]. Deià solo cuenta «por Sóller», y no se pone.
        "montana": [[39.8497, 2.7996, 8.52], [39.8427, 2.7736, 8.52], [39.9613, 3.2126, 8.52], [39.6877, 2.5147, 4.26], [39.6536, 2.4817, 4.26], [39.8206, 2.8757, 4.26], [39.7346, 2.7664, 4.26]],
    },
}
PROPIOS = {"Montevideo": 10, "Maldonado": 10, "Canelones": 10, "San José": 10, "Salto": 10, "Tacuarembo": 10, "Colonia": 9}


def poligonos(carpeta, z, precision, lugares):
    u = unary_union([set_precision(LineString(l), precision) for l in json.loads((carpeta / f"dep{z}.json").read_text()) if len(l) > 1] + [box(-58.8, -35.9, -52.8, -29.8).exterior])
    cabos = collections.Counter(c for g in u.geoms for c in (g.coords[0], g.coords[-1]))
    puentes = []
    for e in [e for e, n in cabos.items() if n == 1]:  # une los cabos sueltos que casi se tocan
        cerca = [f for f in cabos if f != e and abs(f[0] - e[0]) < 0.03 and abs(f[1] - e[1]) < 0.03]
        if cerca:
            puentes.append(LineString([e, min(cerca, key=lambda f: (f[0] - e[0]) ** 2 + (f[1] - e[1]) ** 2)]))
    r = {}
    for p in polygonize(unary_union([u] + puentes)):
        dentro = {x[1] for x in lugares if p.contains(Point(x[3], x[2]))}
        if dentro:
            r.setdefault(tuple(sorted(dentro)), []).append(p)
    return r


def main(carpeta):
    lugares = [x for x in json.loads((RAIZ / "data/buses-largos.json").read_text())["lugares"] if x[2] is not None]
    por = {z: poligonos(carpeta, z, p, lugares) for z, p in ((9, 0.003), (10, 0.001))}
    fuera = {"Buenos Aires", "Córdoba", "Entre Rios", "Mendoza", "Río Grande Do Sul", "Santa Catarina"}
    zonas, vistos = collections.defaultdict(list), []
    for d, z in PROPIOS.items():
        g = unary_union(por[z][(d,)])
        vistos.append(g)
        k = "Canelones, Colonia y San José" if d in ("Canelones", "Colonia", "San José") else "Tacuarembó" if d == "Tacuarembo" else d
        zonas[k].append(g.simplify(0.0015))
    resto = unary_union([p.buffer(0.004) for k, ps in por[10].items() if not set(k) & fuera for p in ps]).buffer(-0.004)
    zonas["resto"].append(resto.simplify(0.006))
    limites = {}
    for k, gs in zonas.items():
        ps = [p for g in gs for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.area > 1e-4]
        limites[k] = [[c for x, y in p.exterior.coords for c in (round(y, 3), round(x, 3))] for p in ps]
        print(k, len(ps), "trozos", sum(len(p) // 2 for p in limites[k]), "puntos", [round(p.area, 2) for p in ps])
    TARIFAS["uruguay"]["limites"] = limites
    p = RAIZ / "data/taxi.json"
    p.write_text(json.dumps(TARIFAS, ensure_ascii=False, separators=(",", ":")))
    print(p.name, p.stat().st_size // 1024, "KB")
    from shapely.geometry import Polygon
    caja = {k: [Polygon(list(zip(l[1::2], l[::2]))) for l in ls] for k, ls in limites.items()}
    for x in lugares:  # comprobación: cada parada de bus cae en su departamento
        k = next((k for k, ps in caja.items() if any(q.contains(Point(x[3], x[2])) for q in ps)), None)
        d = {"Tacuarembo": "Tacuarembó"}.get(x[1], x[1])
        if x[1] in fuera:
            assert k is None, x
        elif k is None or not (d in k if x[1] in PROPIOS else k == "resto"):
            print("  revisar:", x, "→", k)


main(Path(sys.argv[1]))
