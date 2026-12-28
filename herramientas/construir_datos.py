"""Convierte los datos oficiales en data/zonas.geojson.

Uso:  python3 herramientas/construir_datos.py DENUNCIAS.csv BARRIOS.shp LOCALIDADES.shp
  DENUNCIAS.csv  "Denuncias de otros delitos" (catalogodatos.gub.uy); vale el final del archivo
  BARRIOS.shp    ine_barrios_mvd_nbi85.shp (INE, mapas vectoriales 2011)
  LOCALIDADES.shp  ine_loc11_pg.shp (INE), para los pueblos de la costa
Necesita: pip install pyshp shapely pyproj
"""
import json, sys, unicodedata
from collections import Counter
from pathlib import Path
import numpy as np
import shapefile, shapely
from pyproj import Transformer
from shapely.geometry import mapping, shape

RAIZ = Path(__file__).resolve().parent.parent
TRIMESTRES = ["ENE-MAR", "ABR-JUN", "JUL-SET", "OCT-DIC"]
INICIO, FIN = ["ene", "abr", "jul", "oct"], ["mar", "jun", "sep", "dic"]
NOCHE = {20, 21, 22, 23, 0, 1, 2, 3, 4, 5}
ALTOS = 15  # los 15 barrios más altos de 62 (la cuarta parte)
MITAD = 31  # la mitad de los barrios con más robos con violencia: como mínimo, «Atención»
DE_NOCHE = 40  # si este % o más de los tirones y atracos a gente a pie es de noche, el barrio sube un nivel al oscurecer
ALIAS = {"VILLAGARCIA,MANGARURAL": "VILLAGARCIA,MANGARUR."}
BONITO = {
    "Cordon": "Cordón", "Parque Rodo": "Parque Rodó", "Pque. Batlle, V. Dolores": "Parque Batlle, Villa Dolores",
    "Malvin": "Malvín", "Malvin Norte": "Malvín Norte", "Maroñas, Parque Guarani": "Maroñas, Parque Guaraní",
    "Pta. Rieles, Bella Italia": "Punta de Rieles, Bella Italia", "Jardines del Hipodromo": "Jardines del Hipódromo",
    "Ituzaingo": "Ituzaingó", "Union": "Unión", "Mercado Modelo, Bolivar": "Mercado Modelo, Bolívar",
    "Castro, P. Castellanos": "Castro, Pérez Castellanos", "Casabo, Pajas Blancas": "Casabó, Pajas Blancas",
    "Conciliacion": "Conciliación", "Nuevo Paris": "Nuevo París", "Tres Ombues, Victoria": "Tres Ombúes, Victoria",
    "Colon Sureste, Abayuba": "Colón Sureste, Abayubá", "Colon Centro y Noroeste": "Colón Centro y Noroeste",
    "Villa Garcia, Manga Rur.": "Villa García, Manga Rural",
}


def clave(s):
    s = unicodedata.normalize("NFD", s.upper()).encode("ascii", "ignore").decode().replace(" ", "")
    return ALIAS.get(s, s)


def matizar(barrios):
    """Sube a «Atención» la mitad con más robos y, de noche, los barrios donde se concentran a esas horas. Nunca baja nada."""
    for i, p in enumerate(sorted(barrios, key=lambda p: -p["rapinas"]), 1):
        p["puesto_total"] = i
        if i <= MITAD:
            p["nivel_datos"] = max(p["nivel_datos"], 1)
        p["dia"] = max(p["dia"], p["nivel_datos"])
        p["sube_noche"] = p["pct_noche"] is not None and p["pct_noche"] >= DE_NOCHE and p["dia"] < 3
        p["noche"] = max(p["noche"], p["dia"] + p["sube_noche"])


def costa(fuentes, shp, filas, a_grados):
    """Pueblos de la costa. Las cifras son por comisaría y no cambian el nivel: cubren zonas muy grandes."""
    regs = {(r.record["DEPTO"], r.record["NOMBLOC"]): shape(r.shape.__geo_interface__)
            for r in shapefile.Reader(str(shp), encoding="latin1").shapeRecords()}
    a_metros = Transformer.from_crs(4326, 32721, always_xy=True).transform
    cifras = Counter()
    for c in filas:
        tipo = "rapinas" if c[1].startswith("RAPI") else "hurtos" if c[1] == "HURTO" else None
        if tipo:
            cifras[c[12], c[13], tipo] += 1
    circulos, zonas = [], []
    for z in fuentes["costa"]:
        if "circulo" in z:
            lat, lon, radio = z["circulo"]
            geo = shapely.Point(*a_metros(lon, lat)).buffer(radio, quad_segs=12)
            circulos.append(geo)
        else:
            geo = regs[z["depto"], z["localidad"]]
        zonas.append((z, geo))
    salida = []
    for z, geo in zonas:
        if "circulo" not in z:
            geo = shapely.simplify(shapely.difference(geo, shapely.union_all(circulos)), 10)
        depto = {"maldonado": "MALDONADO", "rocha": "ROCHA"}[z["region"]]
        n = z.get("comisaria")
        nivel = z.get("nivel", 0)
        salida.append({"type": "Feature", "geometry": mapping(shapely.set_precision(shapely.transform(geo, a_grados), 0.00001)), "properties": {
            "nombre": z["nombre"], "region": z["region"], "dia": nivel, "noche": max(nivel, z.get("nivel_noche", 0)),
            "buena": z.get("buena", False), "general": z.get("general", False), "tirones": False, "violencia": False, "nota": z.get("nota"),
            "comisaria": {"sede": z["sede"], "rapinas": cifras[depto, f"SECCIONAL {n}", "rapinas"],
                          "hurtos": cifras[depto, f"SECCIONAL {n}", "hurtos"]} if n else None,
            "fuentes": [fuentes["fuentes"][f] for f in z["fuentes"]]}})
    return salida


def main(csv, shp, shp_loc):
    filas, fuera = [], []
    for linea in open(csv, encoding="utf-8", errors="replace"):
        c = linea.strip().split(";")
        if len(c) == 15 and c[6].isdigit() and c[9] in TRIMESTRES:
            (filas if c[12] == "MONTEVIDEO" else fuera).append(c)
    orden = lambda c: int(c[6]) * 4 + TRIMESTRES.index(c[9])
    ultimo = max(map(orden, filas))
    filas = [c for c in filas if ultimo - 3 <= orden(c) <= ultimo]
    fuera = [c for c in fuera if ultimo - 3 <= orden(c) <= ultimo]
    por_trim = Counter(map(orden, filas))
    if len(por_trim) != 4 or min(por_trim.values()) < 0.7 * max(por_trim.values()):
        sys.exit(f"Falta parte del último año en el archivo: {dict(por_trim)}")

    rapinas, a_pie, noche, con_hora = Counter(), Counter(), Counter(), Counter()
    for c in filas:
        b = clave(c[14])
        es_rapina = c[1].startswith("RAPI")
        rapinas[b] += es_rapina
        if (es_rapina and c[2].startswith("TRANSE")) or (c[1] == "HURTO" and "ARREBATO" in c[3]):
            a_pie[b] += 1
            if c[11].isdigit():
                con_hora[b] += 1
                noche[b] += int(c[11]) in NOCHE

    regs = list(shapefile.Reader(str(shp), encoding="latin1").shapeRecords())
    geos = shapely.coverage_simplify([shape(r.shape.__geo_interface__) for r in regs], 10)
    claves = {clave(r.record["NOMBBARR"]): r.record["NOMBBARR"] for r in regs}
    huerfanos = set(rapinas) - set(claves) - {"SINCLASIFICAR"}
    if huerfanos or set(claves) - set(rapinas):
        sys.exit(f"Barrios que no casan: {huerfanos} {set(claves) - set(rapinas)}")

    km2 = {clave(r.record["NOMBBARR"]): float(r.record["AREA_KM"]) for r in regs}
    puesto = lambda f: {b: i for i, b in enumerate(sorted(claves, key=f, reverse=True), 1)}
    p_total = puesto(lambda b: rapinas[b])
    p_rap = puesto(lambda b: rapinas[b] / km2[b])
    p_pie = puesto(lambda b: a_pie[b] / km2[b])

    fuentes = json.loads((RAIZ / "data/fuentes.json").read_text())
    desconocidos = set(fuentes["barrios"]) - set(claves.values())
    if desconocidos:
        sys.exit(f"fuentes.json nombra barrios que no existen: {desconocidos}")

    a_4326 = Transformer.from_crs(32721, 4326, always_xy=True).transform
    a_grados = lambda xy: np.column_stack(a_4326(xy[:, 0], xy[:, 1]))
    salida = []
    for r, g in zip(regs, geos):
        nombre, b = r.record["NOMBBARR"], clave(r.record["NOMBBARR"])
        # Violencia alta: muchas rapiñas en total, o muchas para su tamaño (si no es un barrio con pocas).
        violencia = p_total[b] <= ALTOS or (p_rap[b] <= ALTOS and p_total[b] <= 31)
        tirones = p_pie[b] <= ALTOS
        datos = 2 if violencia else 1 if tirones else 0
        local = fuentes["barrios"].get(nombre, {})
        dia = max(datos, local.get("nivel", 0))
        geo = mapping(shapely.set_precision(shapely.transform(g, a_grados), 0.00001))
        salida.append({"type": "Feature", "geometry": geo, "properties": {
            "nombre": BONITO.get(nombre, nombre), "region": "montevideo", "buena": local.get("buena", False), "dia": dia, "noche": max(dia, local.get("nivel_noche", 0)),
            "nivel_datos": datos, "violencia": violencia, "tirones": tirones,
            "rapinas": rapinas[b], "a_pie": a_pie[b],
            "pct_noche": round(100 * noche[b] / con_hora[b]) if con_hora[b] >= 30 else None,
            "puesto_rapinas": p_rap[b], "puesto_a_pie": p_pie[b],
            "nota": local.get("nota"), "fuentes": [fuentes["fuentes"][f] for f in local.get("fuentes", [])],
        }})
    matizar([f["properties"] for f in salida])
    salida += costa(fuentes, shp_loc, fuera, a_grados)
    a0, t0 = divmod(ultimo - 3, 4)
    a1, t1 = divmod(ultimo, 4)
    doc = {"type": "FeatureCollection", "periodo": f"{INICIO[t0]} {a0} – {FIN[t1]} {a1}",
           "revisado": fuentes["revisado"], "sin_barrio": rapinas["SINCLASIFICAR"], "features": salida}
    (RAIZ / "data/zonas.geojson").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    print(doc["periodo"], len(salida), "zonas; rapiñas en Montevideo", sum(rapinas.values()), "sin barrio", doc["sin_barrio"])
    for n in (3, 2, 1, 0):
        print(n, [f["properties"]["nombre"] + ("+" if f["properties"]["buena"] else "") for f in salida if f["properties"]["dia"] == n])


if __name__ == "__main__":
    main(*sys.argv[1:4])
