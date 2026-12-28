"""Pone los sitios de Mallorca en data/sitios.json, detrás de los de Uruguay.

Uso:  python3 -I herramientas/construir_sitios_mallorca.py ARTICULOS.json
  ARTICULOS.json: {título: página de la API de es.wikipedia con extract y coordinates}
La lista se elige a mano en herramientas/sitios_mallorca.csv. Sin artículo no se describe.
"""
import ast, json, re, sys, urllib.parse
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
arbol = ast.parse((RAIZ / "herramientas/construir_sitios.py").read_text())
exec(compile(ast.Module([n for n in arbol.body if isinstance(n, ast.FunctionDef) and n.name == "resumen"], []), "resumen", "exec"))
art = json.load(open(sys.argv[1]))
datos = json.loads((RAIZ / "data/sitios.json").read_text())
sitios = [s for s in datos["sitios"] if s["lat"] < 0]
for l in (RAIZ / "herramientas/sitios_mallorca.csv").read_text().splitlines():
    if not l or l[0] == "#":
        continue
    tipo, nombre, titulo, _, donde = l.split(";")
    a = art.get(titulo) if titulo else None
    if titulo and (not a or "missing" in a):
        print("SIN ARTÍCULO", nombre); a = None
    if donde:
        lat, lon = map(float, donde.split(","))
    elif a and a.get("coordinates"):
        lat, lon = a["coordinates"][0]["lat"], a["coordinates"][0]["lon"]
    else:
        print("SIN COORDENADAS", nombre); continue
    d = resumen(a["extract"]) if a else ""
    sitios.append({"n": nombre, "t": tipo, "lat": round(lat, 5), "lon": round(lon, 5), "d": d, "u": "https://es.wikipedia.org/wiki/" + urllib.parse.quote(a["title"].replace(" ", "_")) if a else "https://overturemaps.org/", "f": "Wikipedia" if a else "Overture Maps"})
(RAIZ / "data/sitios.json").write_text(json.dumps({"fuente": "Wikidata (CC0), Wikipedia en español (CC BY-SA 4.0) y Overture Maps", "sitios": sitios}, ensure_ascii=False, indent=0))
print(len(sitios), "sitios")
