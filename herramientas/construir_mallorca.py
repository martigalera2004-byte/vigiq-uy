"""Zonas y calles de Mallorca, a partir de Overture Maps (OpenStreetMap y otros).

Uso:  python3 -I herramientas/construir_mallorca.py CARPETA
  CARPETA  mallorca-{division_area,land_use,segment,address,division}.parquet, recortados de overturemaps.org a la caja 2.3,39.25,3.5,39.98
Necesita: pip install pyarrow shapely pyproj numpy
Lee herramientas/mallorca.json (qué se dice de cada zona y quién lo dice; escrito a mano) y escribe
data/zonas-mallorca.geojson y data/red-mallorca.json (mismo formato que construir_red.py).
"""
import json, re, sys, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
import shapely
from pyproj import Transformer

RAIZ = Path(__file__).resolve().parent.parent
AM = Transformer.from_crs(4326, 25831, always_xy=True).transform
AG = Transformer.from_crs(25831, 4326, always_xy=True).transform
m = lambda g: shapely.transform(g, lambda c: np.column_stack(AM(c[:, 0], c[:, 1])))
g = lambda z: shapely.transform(z, lambda c: np.column_stack(AG(c[:, 0], c[:, 1])))
PASA = {"residential", "living_street", "pedestrian", "unclassified", "tertiary", "secondary", "primary", "footway", "steps", "path", "service", "unknown", "track"}


def poligonos(x):
    return shapely.union_all([p for p in getattr(x, "geoms", [x]) if p.geom_type in ("Polygon", "MultiPolygon")])


def zonas(carpeta, fichas):
    A = pq.read_table(carpeta / "mallorca-division_area.parquet").to_pylist()
    U = pq.read_table(carpeta / "mallorca-land_use.parquet").to_pylist()
    S = None
    muni = {}
    comarcas = {"Llevant", "Migjorn", "Pla de Mallorca", "Raiguer", "Serra de Tramuntana"}
    for x in A:
        if x["country"] == "ES" and x["subtype"] == "locality" and x["is_land"] and x["names"]["primary"] not in comarcas:
            muni.setdefault(x["names"]["primary"], m(shapely.from_wkb(x["geometry"])))
    barrio = {}
    for x in [*U, *A]:
        if x["names"] and x["names"]["primary"] and (x.get("class") == "residential" or x["subtype"] in ("neighborhood", "macrohood", "microhood")):
            z = m(shapely.from_wkb(x["geometry"]))
            if z.geom_type in ("Polygon", "MultiPolygon") and not re.match(r"(?i)districte de", x["names"]["primary"]):
                n = x["names"]["primary"]
                if n not in barrio or z.area > barrio[n].area:
                    barrio[n] = z
    salida, hecho = [], []
    fuentes = fichas["fuentes"]
    tierra = shapely.union_all(list(muni.values()))
    lista = list(fichas["zonas"])
    ya = {b for z in lista for b in z.get("barrios", [])}
    lista += [{"nombre": n, "barrios": [n], "sd": True} for n in fichas["sin_datos"] if n not in ya]
    for z in lista:
        if "barrios" in z:
            geo = shapely.union_all([barrio[b] for b in z["barrios"]]).buffer(25).buffer(-25)
        elif "calles" in z:  # franja a los lados de unas calles, dentro de una caja
            S = S or [(x["names"]["primary"], m(shapely.from_wkb(x["geometry"]))) for x in pq.read_table(carpeta / "mallorca-segment.parquet", filters=[("subtype", "=", "road")], columns=["names", "geometry"]).to_pylist() if x["names"]]
            caja = m(shapely.box(*z["caja"]))
            l = [s for n, s in S if n in z["calles"] and caja.intersects(s)]
            geo = shapely.union_all(l).buffer(z["ancho"]).intersection(caja)
        else:
            pts = z["contorno"]
            geo = m(shapely.Polygon([(lo, la) for la, lo in pts])) if len(pts) > 1 else m(shapely.Point(pts[0][1], pts[0][0])).buffer(z["radio"], quad_segs=10)
        geo = poligonos(shapely.difference(geo.intersection(tierra), shapely.union_all(hecho))).buffer(-4).buffer(4)
        geo = poligonos(geo)
        hecho.append(geo)
        salida.append((z, geo))
    # El resto de cada municipio: sin datos, para poder decir al menos cómo se llama.
    for n, geo in sorted(muni.items()):
        r = shapely.difference(geo, shapely.union_all(hecho))
        salida.append(({"nombre": "Palma (otras zonas)" if n == "Palma" else n, "sd": True, "municipio": True}, r))
    # Pueblos y barrios con su punto central, para el buscador. El centro de un municipio es el pueblo, no el medio del campo.
    puntos = {}
    for x in sorted(pq.read_table(carpeta / "mallorca-division.parquet").to_pylist(), key=lambda x: {"city": 0, "town": 1, "village": 2, "hamlet": 3}.get(x["class"], 4)):
        n = (x["names"] or {}).get("primary")
        if n and x["subtype"] in ("locality", "macrohood", "neighborhood") and x["class"] != "county" and not re.match(r"(?i)districte", n):
            lo, la = shapely.from_wkb(x["geometry"]).coords[0]
            puntos.setdefault(n, [round(la, 5), round(lo, 5)])
    f = []
    for z, geo in salida:
        geo = shapely.simplify(geo, 60 if z.get("municipio") else 5)
        geo = shapely.set_precision(g(geo), 0.00001)
        geo = poligonos(geo) if geo.geom_type == "GeometryCollection" else geo
        if geo.geom_type == "MultiPolygon":
            geo = shapely.MultiPolygon([p for p in geo.geoms if p.area > 2e-7])
        n = z.get("nivel", 0)
        f.append({"type": "Feature", "geometry": shapely.geometry.mapping(geo), "properties": {
            "nombre": z["nombre"], "region": "mallorca", "dia": n, "noche": max(n, z.get("nivel_noche", 0)), "buena": z.get("buena", False), **({"sd": True} if z.get("sd") else {}),
            **({"costa": True} if z.get("costa") else {}), **({"aprox": True} if "contorno" in z or "calles" in z else {}), "tirones": z.get("tirones", False), "violencia": False, "nota": z.get("nota"), "comisaria": None, "fuentes": [fuentes[k] for k in z.get("fuentes", [])], **({"centro": puntos[n0]} if (n0 := "Palma" if z["nombre"].startswith("Palma (") else z["nombre"]) in puntos and z.get("municipio") else {})}})
    doc = {"type": "FeatureCollection", "revisado": fichas["revisado"], "lugares": [[k, *v] for k, v in puntos.items() if k not in {z["nombre"] for z, _ in salida}], "features": f}
    p = RAIZ / "data/zonas-mallorca.geojson"
    p.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    print(p.name, p.stat().st_size // 1024, "KB", len(f), "zonas;", len(muni), "municipios")
    return [(z, geo) for z, geo in salida], muni


def red(carpeta, zs, muni):
    S = pq.read_table(carpeta / "mallorca-segment.parquet", columns=["geometry", "names", "subtype", "class", "subclass", "connectors", "access_restrictions", "road_flags"]).to_pylist()
    tierra = shapely.union_all(list(muni.values())); shapely.prepare(tierra)
    # Los caminos sin nombre y los accesos a fincas no se guardan: ocupan mucho y pueden ser privados.
    tramos = []
    for s in S:
        cl, sub = s["class"], s["subclass"]
        if s["subtype"] != "road" or cl not in PASA or sub in ("parking_aisle", "driveway", "alley", "cycle_crossing"):
            continue
        n = (s["names"] or {}).get("primary")
        if any(f and "is_abandoned" in (f["values"] or []) or f and "is_under_construction" in (f["values"] or []) for f in s["road_flags"] or []):
            continue
        cerrado = False
        for r in s["access_restrictions"] or []:
            w = r.get("when") or {}
            if r["access_type"] == "denied" and not r.get("between") and not w.get("heading") and (not w.get("mode") or "foot" in w["mode"]) and not w.get("vehicle") and not w.get("using") and not w.get("recognized") and not w.get("during"):
                cerrado = True
        if cerrado or (cl in ("service", "track", "path", "unknown") and not n):
            continue
        geo = m(shapely.from_wkb(s["geometry"]))
        cs = sorted(s["connectors"] or [], key=lambda c: c["at"])
        for a, b in zip(cs, cs[1:]):
            if b["at"] - a["at"] < 1e-9 or a["connector_id"] == b["connector_id"]:
                continue
            l = shapely.ops.substring(geo, a["at"], b["at"], normalized=True)
            if l.geom_type == "LineString" and l.length > 0.3:
                tramos.append({"g": l, "ab": (a["connector_id"], b["connector_id"]), "nombre": n, "tipo": 1 if cl in ("primary", "secondary") and not n else 2 if cl in ("footway", "steps", "path", "service") else 0, "num": (0, 0), "cl": cl, "sub": sub})
    print("tramos leídos", len(tramos))
    # Las aceras y pasos de peatones dibujados aparte no aportan nada: ya está la calle.
    fuera = {i for i, t in enumerate(tramos) if t["cl"] == "footway" and not t["nombre"] and t["sub"] in ("sidewalk", "crosswalk")}
    tramos = [t for i, t in enumerate(tramos) if i not in fuera]
    # Une los tramos seguidos de la misma calle cuando entre medias no hay cruce.
    vec = defaultdict(list)
    for i, t in enumerate(tramos):
        for n in t["ab"]:
            vec[n].append(i)
    vivo = [True] * len(tramos)
    for n, l in list(vec.items()):
        l = [i for i in vec[n]]
        if len(l) != 2 or l[0] == l[1]:
            continue
        i, j = l
        a, b = tramos[i], tramos[j]
        if a["nombre"] != b["nombre"] or a["tipo"] != b["tipo"] or a["ab"][0] == a["ab"][1] or b["ab"][0] == b["ab"][1]:
            continue
        ca, cb = list(a["g"].coords), list(b["g"].coords)
        ea, eb = a["ab"], b["ab"]
        if ea[0] == n: ca.reverse(); ea = ea[::-1]
        if eb[1] == n: cb.reverse(); eb = eb[::-1]
        if ea[0] == eb[1]:
            continue
        tramos[i] = {**a, "g": shapely.LineString(ca + cb[1:]), "ab": (ea[0], eb[1])}
        vivo[j] = False
        vec[eb[1]] = [i if k == j else k for k in vec[eb[1]]]
        vec[n] = []
    tramos = [t for t, v in zip(tramos, vivo) if v]
    grafo = defaultdict(set)
    for t in tramos:
        a, b = t["ab"]; grafo[a].add(b); grafo[b].add(a)
    grupo, tam = {}, Counter()
    for s in grafo:
        if s in grupo:
            continue
        pila, grupo[s] = [s], s
        while pila:
            for v in grafo[pila.pop()]:
                if v not in grupo:
                    grupo[v] = s; pila.append(v)
    tam.update(grupo.values())
    tramos = [t for t in tramos if tam[grupo[t["ab"][0]]] >= 60]
    # Callejones sin salida ni nombre: fuera.
    grado = Counter(n for t in tramos for n in t["ab"])
    tramos = [t for t in tramos if t["nombre"] or t["cl"] in ("residential", "living_street", "pedestrian", "unclassified", "tertiary", "secondary", "primary") or min(grado[t["ab"][0]], grado[t["ab"][1]]) > 1]
    print("tramos", len(tramos), Counter(t["cl"] for t in tramos).most_common())

    # Números de las casas
    por = defaultdict(list)
    # El catastro llama «PUERTO» a los carrers (mal traducido): el tipo de vía y los artículos no cuentan.
    sin = {"de", "del", "dels", "des", "d", "l", "la", "las", "los", "el", "els", "les", "sa", "ses", "es", "s", "en", "n", "i", "y"}
    tipos = {"puerto", "calle", "carrer", "avenida", "avinguda", "plaza", "placa", "placeta", "paseo", "passeig", "camino", "cami", "carretera", "ronda", "pasaje", "passatge", "calleja", "carrero", "travesia", "travessia", "travessera", "cuesta", "costa", "via", "vial", "gran", "urbanizacion", "lugar"}

    def normal(s):
        s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
        w = [x for x in re.split(r"[^a-z0-9]+", s) if x and x not in sin]
        while len(w) > 1 and w[0] in tipos:
            w = w[1:]
        return " ".join(w)

    for i, t in enumerate(tramos):
        if t["nombre"]:
            por[normal(t["nombre"])].append(i)
    A = pq.read_table(carpeta / "mallorca-address.parquet", columns=["geometry", "street", "number"])
    dirs = defaultdict(list)
    for w, st, nu in zip(A["geometry"].to_pylist(), A["street"].to_pylist(), A["number"].to_pylist()):
        q = re.match(r"\d+", nu or "")
        if st and q and 0 < int(q[0]) < 5000 and normal(st) in por:
            dirs[normal(st)].append((w, int(q[0])))
    vistos = defaultdict(list)
    for k, v in dirs.items():
        ids = por[k]
        a = shapely.STRtree([tramos[i]["g"] for i in ids])
        pts = shapely.points(np.column_stack(AM(*np.array([shapely.from_wkb(w).coords[0] for w, _ in v]).T)))
        (ip, it), d = a.query_nearest(pts, return_distance=True, all_matches=False)
        for p, t, x in zip(ip, it, d):
            if x < 70:
                l = tramos[ids[t]]["g"]
                vistos[ids[t]].append((l.project(pts[p]) / l.length, v[p][1]))
    for i, v in vistos.items():
        t, n = np.array(v, float).T
        ok = np.abs(n - np.median(n)) <= max(100, 1.5 * tramos[i]["g"].length)
        if not ok.any():
            continue
        t, n = t[ok], n[ok]
        if len(n) >= 3 and np.ptp(t) > .15:
            p, b = np.polyfit(t, n, 1); ini, fin = np.clip([b, b + p], n.min(), n.max())
        else:
            ini = fin = np.median(n)
        tramos[i]["num"] = (int(round(ini)), int(round(fin)))
    print("tramos con número", len(vistos), "direcciones", sum(map(len, dirs.values())), "de", len(A))

    # Zona de cada tramo
    con_nivel = [(z, geo) for z, geo in zs]
    az = shapely.STRtree([geo for _, geo in con_nivel])
    centros = shapely.line_interpolate_point([t["g"] for t in tramos], .5, normalized=True)
    zona_de = {int(a): int(b) for a, b in az.query(centros, predicate="within").T}
    peor = lambda i: max(zs[i][0].get("nivel", 0), zs[i][0].get("nivel_noche", 0))
    malas = [i for i in range(len(zs)) if peor(i) >= 1]
    ab = shapely.STRtree([shapely.boundary(zs[i][1]) for i in malas])
    borde = {}
    for ip, iz in ab.query(centros, predicate="dwithin", distance=14).T:
        i, z = int(ip), malas[iz]
        if zs[z][1].distance(centros[i]) < 14 and (i not in borde or peor(z) > peor(borde[i])):
            borde[i] = z
    # Localidad de cada calle: el municipio
    nm = list(muni); am = shapely.STRtree([muni[n] for n in nm])
    loc = {int(a): nm[int(b)] for a, b in am.query(centros, predicate="within").T}

    nodos = {}
    for t in tramos:
        c = t["g"].coords
        nodos[t["ab"][0]], nodos[t["ab"][1]] = c[0], c[-1]
    orden = sorted(nodos, key=lambda n: (nodos[n][0] // 400, nodos[n][1]))
    idx = {n: i for i, n in enumerate(orden)}
    ent = lambda xy: [(round(la * 1e5), round(lo * 1e5)) for lo, la in np.column_stack(AG(*np.array(xy).T[:2]))]
    gn = ent([nodos[n] for n in orden])
    n, ant = [], gn[0]
    for p in gn:
        n += [p[0] - ant[0], p[1] - ant[1]]; ant = p
    calles, t_, nz, iz = {}, [], [], {}
    for i, t in enumerate(tramos):
        c = -1 if not t["nombre"] else calles.setdefault((t["nombre"], loc.get(i, "")), len(calles))
        z = borde.get(i, zona_de.get(i, -1))
        if z >= 0 and z not in iz:
            iz[z] = len(nz); nz.append(zs[z][0]["nombre"])
        l = ent(shapely.simplify(t["g"], 3).coords)
        a, b = idx[t["ab"][0]], idx[t["ab"][1]]
        l[0], l[-1] = gn[a], gn[b]
        medio = l[1:-1]
        fila = [a, b, c, iz[z] if z >= 0 else -1, t["tipo"] + (4 if i in borde else 0), max(1, round(t["g"].length)), *t["num"], len(medio)]
        p0 = l[0]
        for p in medio:
            fila += [p[0] - p0[0], p[1] - p0[1]]; p0 = p
        t_ += fila
    doc = {"o": list(gn[0]), "n": n, "c": [list(k) for k in calles], "z": nz, "t": t_}
    p = RAIZ / "data/red-mallorca.json"
    p.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    print(p.name, p.stat().st_size // 1024, "KB;", len(gn), "nodos;", len(calles), "calles; en borde", len(borde))


if __name__ == "__main__":
    import shapely.ops
    c = Path(sys.argv[1])
    zs, muni = zonas(c, json.loads((RAIZ / "herramientas/mallorca.json").read_text()))
    if "--zonas" not in sys.argv:
        red(c, zs, muni)
