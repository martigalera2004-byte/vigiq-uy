"""Convierte el callejero oficial en las redes de calles que usa la app para buscar y calcular caminos.

Uso:  python3 herramientas/construir_red.py CARPETA_EJES CARPETA_DIRECCIONES
  CARPETA_EJES         mvd.csv, mal.csv y roc.csv   (IDEUy, ejes de calles, EPSG:32721)
  CARPETA_DIRECCIONES  montevideo.csv, maldonado.csv y rocha.csv   (IDEUy, direcciones)
Ejecuta antes construir_datos.py: cada tramo guarda la zona de data/zonas.geojson en la que cae.

Formato de data/red-*.json (todo son enteros, para que ocupe poco):
  o  origen [lat, lon] en 1e-5 grados        n  nodos: Δlat, Δlon con el anterior
  c  calles: [nombre, localidad]             z  nombres de zona
  t  tramos seguidos: nodo a, nodo b, calle (-1 sin nombre), zona (-1 sin datos), tipo, metros,
     (tipo: 0 calle, 1 ruta, 2 pasaje; +4 si la calle solo bordea esa zona)
     número al principio, número al final (0 si no hay), k, y k pares Δlat, Δlon intermedios
"""
import csv, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import shape
from shapely.ops import substring

RAIZ = Path(__file__).resolve().parent.parent
REGIONES = {"montevideo": ("mvd", "montevideo"), "maldonado": ("mal", "maldonado"), "rocha": ("roc", "rocha")}
TIPO = {"RUTA": 1, "PASAJE INTERNO": 2, "CALLE INTERNA": 2, "SENDERO": 2}
MENORES = {"De", "Del", "La", "Las", "Los", "Y", "El", "En", "E"}
TILDES = {"Jose": "José", "Garcia": "García", "Maria": "María", "Ramon": "Ramón", "Martin": "Martín", "Americo": "Américo",
          "Peru": "Perú", "Bolivar": "Bolívar", "Rodriguez": "Rodríguez", "Gonzalez": "González", "Fernandez": "Fernández",
          "Lopez": "López", "Perez": "Pérez", "Martinez": "Martínez", "Gomez": "Gómez", "Hernandez": "Hernández",
          "Sanchez": "Sánchez", "Gutierrez": "Gutiérrez", "Jimenez": "Jiménez", "Joaquin": "Joaquín", "Andres": "Andrés",
          "Agustin": "Agustín", "Constitucion": "Constitución", "Republica": "República", "Republicas": "Repúblicas",
          "Rio": "Río", "Ordoñez": "Ordóñez", "Julian": "Julián", "Sebastian": "Sebastián", "Angel": "Ángel",
          "Leon": "León", "Simon": "Simón", "Mexico": "México", "Panama": "Panamá", "Paris": "París", "Japon": "Japón", "Hipolito": "Hipólito", "Felix": "Félix", "Tomas": "Tomás", "Nicolas": "Nicolás", "Cesar": "César", "Hector": "Héctor", "Maximo": "Máximo", "Piriapolis": "Piriápolis", "Yaguaron": "Yaguarón", "Colon": "Colón", "Cordoba": "Córdoba"}
csv.field_size_limit(10**8)
a_metros = Transformer.from_crs(4326, 32721, always_xy=True).transform
a_4326 = Transformer.from_crs(32721, 4326, always_xy=True).transform


def leer(ruta):
    """Los archivos mezclan UTF-8 y latin1: se decide línea a línea."""
    def texto(b):
        try:
            return b.decode("utf-8")
        except UnicodeDecodeError:
            return b.decode("latin1")
    return csv.DictReader([texto(l) for l in Path(ruta).read_bytes().split(b"\n") if l.strip()])


def bonito(s):
    if re.match(r"UY[A-Z]+_SN_|^(SIN NOMBRE|S/N|N/A)$", s) or not s.strip():
        return None
    p = [TILDES.get(w, w) for w in s.strip().title().split()]
    return " ".join(w.lower() if i and w in MENORES else w for i, w in enumerate(p)).replace("'S", "'s")


def grados(xy):
    lon, lat = a_4326(xy[:, 0], xy[:, 1])
    return np.column_stack((np.rint(np.asarray(lat) * 1e5), np.rint(np.asarray(lon) * 1e5))).astype(int)


def numeros(tramos, por_calle, ruta):
    """Número de puerta al principio y al final de cada tramo, a partir de las direcciones más próximas."""
    dirs = defaultdict(list)
    for r in leer(ruta):
        if (r["num_puerta"] or "").isdigit() and 0 < int(r["num_puerta"]) < 30000 and r["codigo_via"] in por_calle:
            dirs[r["codigo_via"]].append((float(r["longitud"]), float(r["latitud"]), int(r["num_puerta"])))
    vistos = defaultdict(list)
    for via, ds in dirs.items():
        ids = por_calle[via]
        arbol = shapely.STRtree([tramos[i]["g"] for i in ids])
        a = np.array(ds)
        x, y = a_metros(a[:, 0], a[:, 1])
        pts = shapely.points(x, y)
        (ip, it), d = arbol.query_nearest(pts, return_distance=True, all_matches=False)
        for p, t, dist in zip(ip, it, d):
            if dist < 80:
                g = tramos[ids[t]]["g"]
                vistos[ids[t]].append((g.project(pts[p]) / (g.length or 1), int(a[p, 2])))
    for i, v in vistos.items():
        t, n = np.array(v, dtype=float).T
        # Fuera los números que no encajan con la cuadra (la península usa dos numeraciones distintas).
        ok = np.abs(n - np.median(n)) <= max(300, 1.5 * tramos[i]["g"].length)
        if not ok.any():
            continue
        t, n = t[ok], n[ok]
        if len(n) >= 3 and np.ptp(t) > 0.15:
            m, b = np.polyfit(t, n, 1)
            ini, fin = np.clip([b, b + m], n.min(), n.max())
        else:
            ini = fin = np.median(n)
        tramos[i]["num"] = (int(round(ini)), int(round(fin)))
    return len(vistos)


def cortar_en_cruces(tramos):
    """El callejero no parte las avenidas en cada cruce. Aquí se parten y se unen las calles que se tocan.

    Une también los pocos cruces a distinto nivel (viaductos): el callejero no los distingue.
    """
    q = lambda c: (round(c[0]), round(c[1]))
    padre = {}

    def raiz(k):
        while padre.get(k, k) != k:
            k = padre[k]
        return k

    def une(a, b):
        a, b = raiz(q(a)), raiz(q(b))
        if a != b:
            padre[a] = b

    geos = [t["g"] for t in tramos]
    cortes = defaultdict(list)

    def marca(i, p):
        g = geos[i]
        d = g.project(shapely.Point(p))
        if d < 1.5:
            une(p, g.coords[0])
        elif d > g.length - 1.5:
            une(p, g.coords[-1])
        else:
            cortes[i].append((d, p))

    arbol = shapely.STRtree(geos)
    a, b = arbol.query(geos, predicate="intersects")
    a, b = a[a < b], b[a < b]
    for i, j, x in zip(a, b, shapely.intersection(np.array(geos)[a], np.array(geos)[b])):
        for parte in getattr(x, "geoms", [x]):
            for p in (parte.coords[0], parte.coords[-1]) if len(parte.coords) > 1 else (parte.coords[0],):
                marca(i, p); marca(j, p)
    # Finales sueltos que se quedan a menos de 12 m de otra calle.
    grado = Counter(raiz(q(g.coords[k])) for g in geos for k in (0, -1))
    en_corte = {raiz(q(p)) for v in cortes.values() for _, p in v}
    for i, g in enumerate(geos):
        for k in (0, -1):
            c = g.coords[k]
            if grado[raiz(q(c))] > 1 or raiz(q(c)) in en_corte:
                continue
            pt = shapely.Point(c)
            otras = [j for j in arbol.query(pt, predicate="dwithin", distance=12) if j != i]
            if otras:
                j = min(otras, key=lambda n: geos[n].distance(pt))
                p = geos[j].interpolate(geos[j].project(pt)).coords[0]
                marca(j, p); une(c, p)

    salida = []
    for i, t in enumerate(tramos):
        g = geos[i]
        marcas = [(0.0, g.coords[0]), *sorted(cortes.get(i, [])), (g.length, g.coords[-1])]
        for (d0, p0), (d1, p1) in zip(marcas, marcas[1:]):
            na, nb = raiz(q(p0)), raiz(q(p1))
            if d1 - d0 < 0.5 or (na == nb and d1 - d0 < 15):
                une(p0, p1)
                continue
            trozo = substring(g, d0, d1) if len(marcas) > 2 else g
            salida.append({**t, "g": trozo, "ab": (p0, p1)})
    for t in salida:
        t["ab"] = tuple(raiz(q(p)) for p in t["ab"])
    return salida


def main(ejes, dirs):
    zonas = [(f["properties"], shape(f["geometry"])) for f in json.loads((RAIZ / "data/zonas.geojson").read_text())["features"]]
    for region, (f_ejes, f_dirs) in REGIONES.items():
        zs = [(p, shapely.transform(g, lambda c: np.column_stack(a_metros(c[:, 0], c[:, 1])))) for p, g in zonas if p["region"] == region]
        nombres_z = [p["nombre"] for p, _ in zs]
        arbol_z = shapely.STRtree([g for _, g in zs])
        limite = None if region == "montevideo" else shapely.union_all([g for _, g in zs]).buffer(2500)
        tramos = []
        for r in leer(Path(ejes) / f"{f_ejes}.csv"):
            g = shapely.from_wkb(r["geom"])
            for l in getattr(g, "geoms", [g]):
                if l.length < 0.5 or (limite is not None and not limite.intersects(l)):
                    continue
                tramos.append({"g": l, "via": r["idcalle"], "nombre": bonito(r["nombre"]), "loc": bonito(r["localidad"]) or "",
                               "tipo": TIPO.get(r["tipo_vialidad"].upper(), 0), "num": (0, 0)})
        tramos, por_calle = cortar_en_cruces(tramos), defaultdict(list)
        for i, t in enumerate(tramos):
            por_calle[t["via"]].append(i)
        con_num = numeros(tramos, por_calle, Path(dirs) / f"{f_dirs}.csv")

        # Solo la parte conectada: fuera de ella no se podría llegar andando.
        vec = defaultdict(set)
        for t in tramos:
            a, b = t["ab"]
            vec[a].add(b); vec[b].add(a)
        grupo, tam = {}, Counter()
        for s in vec:
            if s in grupo:
                continue
            pila, grupo[s] = [s], s
            while pila:
                for v in vec[pila.pop()]:
                    if v not in grupo:
                        grupo[v] = s; pila.append(v)
        tam.update(grupo.values())
        # En la costa hay pueblos sin conexión entre sí dentro del recorte: valen todos los grupos grandes.
        tramos = [t for t in tramos if tam[grupo[t["ab"][0]]] >= 60]
        nodos = sorted({n for t in tramos for n in t["ab"]}, key=lambda n: (n[0] // 400, n[1]))
        idx = {n: i for i, n in enumerate(nodos)}
        gn = grados(np.array(nodos, dtype=float))
        origen = gn[0].tolist()
        delta = np.diff(np.vstack((gn[:1], gn)), axis=0)

        calles, orden = {}, []
        salida, sin_zona = [], 0
        centros = shapely.line_interpolate_point([t["g"] for t in tramos], 0.5, normalized=True)
        zona_de = {}
        for ip, iz in arbol_z.query(centros, predicate="within").T:
            zona_de[int(ip)] = int(iz)
        # Una avenida que hace de límite no es el interior del barrio: se apunta la zona con más nivel de las dos, como borde.
        bordes = shapely.STRtree([shapely.boundary(g) for _, g in zs])
        geos = [t["g"] for t in tramos]
        cerca = defaultdict(set)
        for ip, iz in bordes.query(geos, predicate="dwithin", distance=30).T:
            if bordes.geometries[iz].buffer(30).covers(geos[ip]):
                cerca[int(ip)].add(int(iz))
        nivel = lambda z: zs[z][0]["dia"]
        for i, zz in cerca.items():
            peor, propia = max(zz, key=nivel), zona_de.get(i, -1)
            if nivel(peor) >= 2 and (propia < 0 or propia == peor or nivel(peor) > nivel(propia)):
                zona_de[i] = peor
                tramos[i]["tipo"] += 4
        for i, t in enumerate(tramos):
            c = -1
            if t["nombre"]:
                k = (t["nombre"], t["loc"])
                if k not in calles:
                    calles[k] = len(orden); orden.append(list(k))
                c = calles[k]
            a, b = (idx[n] for n in t["ab"])
            medio = grados(shapely.get_coordinates(t["g"].simplify(3)))[1:-1]
            pasos = np.diff(np.vstack((gn[a][None], medio)), axis=0).ravel().tolist() if len(medio) else []
            z = zona_de.get(i, -1)
            sin_zona += z < 0
            salida += [a, b, c, z, t["tipo"], max(1, round(t["g"].length)), *t["num"], len(medio), *pasos]
        doc = {"o": origen, "n": delta.ravel().tolist(), "c": orden, "z": nombres_z, "t": salida}
        f = RAIZ / f"data/red-{region}.json"
        f.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
        print(region, "grupos", tam.most_common(4)[0][1], sum(tam.values()), "|", len(nodos), "nodos", len(tramos), "tramos", len(orden), "calles; con número", con_num, "; sin zona", sin_zona, "; KB", f.stat().st_size // 1024)


if __name__ == "__main__":
    main(*sys.argv[1:3])
