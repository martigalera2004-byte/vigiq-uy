"""Junta los horarios oficiales del TIB (bus, tren y metro) y de la EMT de Palma para el planificador de la app.

Uso:  python3 -I herramientas/construir_transporte_mallorca.py TIB.zip EMT.zip [AAAA-MM-DD]
  TIB.zip  GTFS del Consorci de Transports de Mallorca (CC BY 4.0)   https://www.tib.org/es/sobre-ctm/portal-de-transparencia/datos-abiertos
  EMT.zip  lineas-paradas-horarios-gtfs.zip                          https://github.com/emtpalma/Open-Data
Necesita: pip install shapely

data/transporte-mallorca.json
  dia0      primer día; fin: [último día del TIB, último de la EMT]
  paradas   [nombre, lat, lon (1e-5), código, 0 TIB o 1 EMT]
  lineas    [número, nombre, color, color del texto, 0 bus / 1 tren / 2 metro / 3 a demanda, 0 TIB o 1 EMT]
  dias      días en que hay servicio, en hexadecimal: el bit k es dia0 + k. Los de la EMT, por día de la semana: «LMXJVSD» → 1111100, y aparte los cambios.
  rutas     [línea, destino, [paradas], [[minutos desde la salida], …], [[días, perfil, salida, salida…], …]]
data/trazos-mallorca.json   por cada ruta, el dibujo por la calle: [i de cada parada…], [lat, lon, Δ, Δ…]
"""
import csv, io, json, re, sys, zipfile
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
from shapely.geometry import LineString

RAIZ = Path(__file__).resolve().parent.parent
KY, KX = 111000, 85600  # metros por grado en Mallorca
DIAS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
minuto = lambda h: int(h.split(":")[0]) * 60 + int(h.split(":")[1]) + int(h.split(":")[2]) / 60
f8 = lambda s: date(int(s[:4]), int(s[4:6]), int(s[6:]))


def limpio(n):
    n = re.sub(r"^\d+-", "", n.strip())
    return re.sub(r"\s+", " ", re.sub(r"\s*\((?:\d+|_)+\)\s*$", "", n)).strip()


def leer(ruta):
    z = zipfile.ZipFile(ruta)
    return {n[:-4]: [{k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig"))]
            for n in z.namelist() if n.endswith(".txt")}


# El archivo del TIB del 28 dic 2026 deja sin metro M1 los días 28, 29 y 30, pero su web en directo lo da esos días
# con las horas de siempre (comprobado: 16:35, 16:55… 21:35 desde Estació Intermodal, igual que el 23). Se ponen esas.
PARCHES = {("M1-", "2026-12-23"): ["2026-12-28", "2026-12-29", "2026-12-30"]}


def main(tib, emt, hoy=None):
    hoy = date.fromisoformat(hoy) if hoy else date.today()
    dia0 = hoy - timedelta(21)  # tres semanas atrás: si un archivo caduca, la app copia el mismo día de la semana más reciente
    paradas, lineas, dias, rutas, trazos, fines = [], [], {}, {}, {}, []
    for op, g in enumerate((leer(tib), leer(emt))):
        # ---------- días de servicio ----------
        quita, pone = defaultdict(set), defaultdict(set)
        for c in g["calendar_dates"]:
            (pone if c["exception_type"] == "1" else quita)[c["service_id"]].add(f8(c["date"]))
        ultimo = max([f8(c["end_date"]) for c in g["calendar"]] + [d for s in pone.values() for d in s])
        fines.append(ultimo.isoformat())
        n = (ultimo - dia0).days + 1
        masca = {}
        cal = {c["service_id"]: c for c in g["calendar"]}
        for s in set(cal) | set(pone):
            v = 0
            for k in range(n):
                d = dia0 + timedelta(k)
                c = cal.get(s)
                si = bool(c and c[DIAS[d.weekday()]] == "1" and f8(c["start_date"]) <= d <= f8(c["end_date"]) and d not in quita[s]) or d in pone[s]
                v |= si << k
            for (pre, como), otros in PARCHES.items():
                k = (date.fromisoformat(como) - dia0).days
                if op == 0 and s.startswith(pre) and k >= 0 and v >> k & 1:
                    for o in otros:
                        v |= 1 << (date.fromisoformat(o) - dia0).days
            masca[s] = v
        # ---------- paradas y líneas ----------
        idp, usadas = {}, {x["stop_id"] for x in g["stop_times"]}
        for p in g["stops"]:
            if p["stop_id"] in usadas:
                idp[p["stop_id"]] = len(paradas)
                paradas.append([limpio(p["stop_name"]), round(float(p["stop_lat"]) * 1e5), round(float(p["stop_lon"]) * 1e5), p["stop_code"], op])
        idl = {}
        for r in g["routes"]:
            idl[r["route_id"]] = len(lineas)
            t = 2 if r["route_short_name"].startswith("M") and r["route_type"] in ("1", "2", "0") else {"1": 2, "2": 1, "715": 3}.get(r["route_type"], 0)
            lineas.append([r["route_short_name"], limpio(r["route_long_name"]), "#" + (r["route_color"] or "0a8f7f").lower(), "#" + (r["route_text_color"] or "ffffff").lower(), t, op])
        # ---------- viajes ----------
        shp = defaultdict(list)
        for s in g["shapes"]:
            shp[s["shape_id"]].append((int(float(s["shape_pt_sequence"])), float(s["shape_pt_lon"]) * KX, float(s["shape_pt_lat"]) * KY))
        shp = {k: LineString([p[1:] for p in sorted(v)]) for k, v in shp.items() if len(v) > 1}
        horas, frec = defaultdict(list), defaultdict(list)
        for s in g["stop_times"]:
            horas[s["trip_id"]].append(s)
        for f in g.get("frequencies", []):
            frec[f["trip_id"]].append(f)
        for t in g["trips"]:
            m = masca.get(t["service_id"], 0)
            l = sorted(horas[t["trip_id"]], key=lambda s: int(s["stop_sequence"]))
            if not m or len(l) < 2:
                continue
            # Horas que faltan entre dos controles: se reparten por distancia (o por número de parada).
            h = [minuto(s["departure_time"] or s["arrival_time"]) if (s["departure_time"] or s["arrival_time"]) else None for s in l]
            q = [float(s["shape_dist_traveled"] or 0) for s in l]
            if any(b <= a for a, b in zip(q, q[1:])):
                q = list(range(len(l)))
            con = [i for i, x in enumerate(h) if x is not None]
            for a, b in zip(con, con[1:]):
                for i in range(a + 1, b):
                    h[i] = h[a] + (h[b] - h[a]) * (q[i] - q[a]) / (q[b] - q[a])
            h = h[:con[-1] + 1]
            sec = tuple(idp[s["stop_id"]] for s in l[:len(h)])
            perfil = tuple(round(x - h[0]) for x in h)
            salidas = []
            if frec[t["trip_id"]]:
                for f in frec[t["trip_id"]]:
                    a, b, c = minuto(f["start_time"]), minuto(f["end_time"]), int(f["headway_secs"]) / 60
                    while a < b - 0.01:
                        salidas.append(round(a)); a += c
            else:
                salidas = [round(h[0])]
            cab = limpio(t["trip_headsign"]) or paradas[sec[-1]][0]
            r = rutas.setdefault((idl[t["route_id"]], cab, sec), [{}, defaultdict(set), Counter()])
            p = r[0].setdefault(perfil, len(r[0]))
            r[1][m, p].update(salidas)
            r[2][t["shape_id"]] += 1
        # ---------- dibujo ----------
        for k, r in rutas.items():
            if lineas[k[0]][5] != op or k in trazos:
                continue
            g0 = next((shp[s] for s, _ in r[2].most_common() if s in shp), None)
            pts = [(paradas[p][2] / 1e5 * KX, paradas[p][1] / 1e5 * KY) for p in k[2]]
            corte, salida, desde = [], [], 0.0
            if g0:
                c = list(g0.coords)
                acum = [0.0]
                for a, b in zip(c, c[1:]):
                    acum.append(acum[-1] + ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5)
                j = 0
                for x, y in pts:  # el punto del trazo más cercano a cada parada, siempre hacia delante
                    mejor, dm = None, 1e9
                    for i in range(j, len(c) - 1):
                        ax, ay = c[i]; bx, by = c[i + 1]
                        L2 = (bx - ax) ** 2 + (by - ay) ** 2 or 1e-9
                        u = min(1, max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2))
                        d = ((ax + u * (bx - ax) - x) ** 2 + (ay + u * (by - ay) - y) ** 2) ** .5
                        if d < dm - 1:
                            dm, mejor = d, (i, acum[i] + u * (acum[i + 1] - acum[i]))
                        elif mejor and dm < 40 and acum[i] - mejor[1] > 400:
                            break  # ya la hemos pasado: las líneas de ida y vuelta repiten calle
                    if not mejor or dm > 250:
                        corte = []; break
                    corte.append(max(mejor[1], desde)); desde = corte[-1]; j = mejor[0]
            if corte:
                idx = []
                for a, b in zip(corte, corte[1:]):
                    tramo = [g0.interpolate(a)] + [c[i] for i in range(len(c)) if a < acum[i] < b] + [g0.interpolate(b)]
                    xy = [(p.x, p.y) if hasattr(p, "x") else p for p in tramo]
                    xy = list(LineString(xy).simplify(9).coords) if len(xy) > 2 and b > a else [xy[0], xy[-1]]
                    idx.append(len(salida)); salida += xy[:-1]
                idx.append(len(salida)); salida.append(xy[-1])
            else:
                idx, salida = list(range(len(pts))), pts
            ent = [(round(y / KY * 1e5), round(x / KX * 1e5)) for x, y in salida]
            plano, ant = [], (0, 0)
            for p in ent:
                plano += [p[0] - ant[0], p[1] - ant[1]]; ant = p
            trazos[k] = [idx, plano]
    fuera, tz = [], []
    for k, (perf, sal, _) in rutas.items():
        v = []
        for (m, p), s in sal.items():
            v.append([dias.setdefault(m, len(dias)), p, *sorted(s)])
        fuera.append([k[0], k[1], list(k[2]), [list(p) for p in perf], v]); tz.append(trazos[k])
    doc = {"revisado": hoy.isoformat(), "dia0": dia0.isoformat(), "fin": fines, "paradas": paradas, "lineas": lineas, "dias": [format(m, "x") for m in dias], "rutas": fuera}
    for n, d in (("transporte", doc), ("trazos", {"rutas": tz})):
        p = RAIZ / f"data/{n}-mallorca.json"
        p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
        print(p.name, p.stat().st_size // 1024, "KB")
    print(len(paradas), "paradas", len(lineas), "líneas", len(fuera), "rutas", "hasta", fines, "salidas", sum(len(v) - 2 for r in fuera for v in r[4]))


if __name__ == "__main__":
    main(*sys.argv[1:])
