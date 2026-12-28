"""Convierte los horarios oficiales de buses en los archivos que usa la app.

Uso:  python3 herramientas/construir_buses.py uptu_pasada_variante.csv v_uptu_paradas.shp v_uptu_lsv_destinos.shp \\
          horarios_largadistancia_dnt.csv ine_loc11_pg.shp FECHA
  Los tres primeros son de la Intendencia de Montevideo; el cuarto, de la Dirección Nacional de Transporte.
  FECHA es el día de la descarga (AAAA-MM-DD).

data/buses-montevideo.json
  paradas  [lat*1e5, lon*1e5, nombre]
  lineas   {l línea, d destino, p paradas, m minuto de cada parada en un viaje medio,
            h [hábil, sábado, domingo], cada uno [salidas, duraciones]; las salidas van como diferencia con la anterior}
  El día de servicio va de 4:00 a 4:00: a la 1:30 de la madrugada son 1530 minutos del día anterior.
data/buses-largos.json
  lugares   [nombre, departamento, lat, lon]   (lat y lon null si no se conocen)
  viajes    [empresa, días en bits (lu=1 … do=64, feriado=128), desde, hasta, lugar, minuto, lugar, minuto, …]
"""
import csv, json, sys
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
import shapefile
from pyproj import Transformer
from shapely.geometry import shape
from construir_red import bonito

RAIZ = Path(__file__).resolve().parent.parent
a_4326 = Transformer.from_crs(32721, 4326, always_xy=True).transform
minuto = lambda h: h // 100 * 60 + h % 100
DIAS = {"Lu": 1, "Ma": 2, "Mi": 4, "Ju": 8, "Vi": 16, "Sa": 32, "Do": 64, "Fe": 128}


def guardar(nombre, doc):
    f = RAIZ / "data" / nombre
    f.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    print(nombre, f.stat().st_size // 1024, "KB")


def urbanos(pasadas, shp_paradas, shp_destinos, fecha):
    sitio = {}
    for r in shapefile.Reader(shp_paradas, encoding="utf-8").records():
        lon, lat = a_4326(r["X"], r["Y"])
        c, e = bonito(r["CALLE"] or ""), bonito(r["ESQUINA"] or "")
        sitio[r["COD_UBIC_P"]] = (round(lat * 1e5), round(lon * 1e5), f"{c} y {e}" if c and e else c or e or "Parada")
    linea = {r["COD_VARIAN"]: (r["DESC_LINEA"], bonito(r["DESC_DESTI"] or "") or "")
             for r in shapefile.Reader(shp_destinos, encoding="utf-8").records()}
    viajes = defaultdict(list)
    with open(pasadas) as f:
        for l in f:
            c = l.split(";")
            if c[0].isdigit():
                viajes[int(c[1]), int(c[0]), int(c[2])].append((int(c[4]), int(c[5]), int(c[3])))
    grupos, sin_sitio = defaultdict(lambda: ([], [], [])), Counter()
    for (var, dia, _), v in viajes.items():
        v.sort()
        sin_sitio.update(p for *_, p in v if p not in sitio)
        v = [x for x in v if x[2] in sitio]
        if len(v) < 2 or var not in linea:
            continue
        t = [minuto(x[1]) for x in v]
        if t[0] < 240:
            t[0] += 1440
        for i in range(1, len(t)):
            while t[i] < t[i - 1] - 600:
                t[i] += 1440
        grupos[linea[var], tuple(x[2] for x in v)][dia - 1].append(t)
    usadas, paradas, lineas = {}, [], []
    for ((l, d), ps), dias in sorted(grupos.items()):
        for p in ps:
            if p not in usadas:
                usadas[p] = len(paradas); paradas.append(list(sitio[p]))
        A = np.array([t for x in dias for t in x])
        dur = A[:, -1] - A[:, 0]
        O = A - A[:, :1]
        perfil = np.maximum.accumulate(np.rint(np.median(O / np.maximum(dur[:, None], 1), 0) * np.median(dur)))
        h = []
        for x in dias:
            s = sorted({(t[0], t[-1] - t[0]) for t in x})
            ini = [a for a, _ in s]
            h.append([[b - a for a, b in zip([0] + ini, ini)], [b for _, b in s]])
        lineas.append({"l": l, "d": d, "p": [usadas[p] for p in ps], "m": perfil.astype(int).tolist(), "h": h})
    guardar("buses-montevideo.json", {"fecha": fecha, "paradas": paradas, "lineas": lineas})
    print(len(viajes), "viajes", len(lineas), "recorridos", len({x["l"] for x in lineas}), "líneas", len(paradas), "paradas; pasadas sin sitio", sum(sin_sitio.values()), "en", len(sin_sitio))


def largos(horarios, shp_loc, fecha):
    centro = {}
    for r in shapefile.Reader(shp_loc, encoding="latin1").shapeRecords():
        c = shape(r.shape.__geo_interface__).representative_point()
        lon, lat = a_4326(c.x, c.y)
        centro[r.record["NOMBLOC"], r.record["NOMBDEPTO"]] = (round(lat, 4), round(lon, 4))
    centro["MONTEVIDEO", "MONTEVIDEO"] = (-34.8939, -56.1669)  # Terminal Tres Cruces
    centro["COLONIA", "COLONIA"] = centro.get(("COLONIA DEL SACRAMENTO", "COLONIA"))
    centro["JOSE IGNACIO", "MALDONADO"] = centro.get(("FARO JOSE IGNACIO", "MALDONADO"))
    centro["AEROPUERTO INT. CARRASCO", "CANELONES"] = (-34.8367, -56.0165)
    texto = Path(horarios).read_bytes()
    try:
        texto = texto.decode("utf-8")
    except UnicodeDecodeError:
        texto = texto.decode("latin1")
    turnos = defaultdict(list)
    for r in csv.DictReader(texto.splitlines(), delimiter=";"):
        turnos[r["Empresa"], r["Id.Turno"], r["F.Inicio"], r["F.Fin"], r["Dias"], r["Origen"], r["Destino"], r["H.Salida"]].append(r)
    def nombre(s):
        for a, b in (("EMP.", "EMPALME "), ("PTA.", "PUNTA "), ("STA.", "SANTA "), ("AEROP.", "AEROPUERTO "), ("EST.", "ESTACION "), ("Bº.", "BARRIO ")):
            s = s.replace(a, b)
        t = bonito(" ".join(s.split())) or s
        for a, b in (("Garzon", "Garzón"), ("Azucar", "Azúcar"), ("Aigua", "Aiguá"), ("Velazquez", "Velázquez"), ("Cebollati", "Cebollatí"), ("Estacion", "Estación"), (" las ", " Las "), ("Ombues", "Ombúes")):
            t = t.replace(a, b)
        return t
    hm = lambda s: int(s[:2]) * 60 + int(s[3:5])
    lugares, viajes, empresas = {}, [], {}
    for (emp, _, ini, fin, dias, *_, sal), rs in turnos.items():
        s0 = hm(sal)
        pasos = sorted({((hm(r["Hora"]) - s0) % 1440 + s0, r["Lugar"], r["Depto.Lugar"]) for r in rs})
        if len(pasos) < 2:
            continue
        v = [empresas.setdefault(emp, len(empresas)), sum(DIAS[d.strip()] for d in dias.split(",")), ini, fin]
        for m, l, d in pasos:
            v += [lugares.setdefault((l, d), len(lugares)), m]
        viajes.append(v)
    faltan = [k for k in lugares if k not in centro]
    doc = {"fecha": fecha, "empresas": [bonito(e) if len(e) > 5 else e for e in empresas],
           "lugares": [[nombre(l), bonito(d) or d, *(centro.get((l, d)) or (None, None))] for l, d in lugares], "viajes": viajes}
    guardar("buses-largos.json", doc)
    print(len(viajes), "viajes", len(lugares), "lugares; sin coordenadas", len(faltan), [k for k in faltan if k[1] in ("MALDONADO", "ROCHA", "COLONIA")])


if __name__ == "__main__":
    a = sys.argv[1:]
    urbanos(*a[:3], a[5])
    largos(*a[3:])
