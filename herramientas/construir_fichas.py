"""Horario, web, teléfono, dirección… de los sitios con nombre, a partir de OpenStreetMap. Lo ejecuta cada mes .github/workflows/fichas.yml.

Uso:  python3 -B herramientas/construir_fichas.py TIERRA ARCHIVO.osm.pbf    (necesita: pip install osmium)
  TIERRA  uruguay o mallorca
  ARCHIVO de download.geofabrik.de: south-america/uruguay-latest o europe/spain/islas-baleares-latest
Escribe data/fichas-TIERRA.json: {fuente, fecha, l: [[id, nombre, lat·1e5, lon·1e5, {datos}], …]}
  id     el del mapa de fondo: el de OpenStreetMap × 10 + 1 (punto), 2 (contorno) o 3 (relación, que va sin posición)
  datos  h horario · w web · m carta · p teléfono · i Instagram · f Facebook · d dirección · c cocina · e estrellas · q Wikipedia
         s silla de ruedas (yes, limited, no) · o letras: t terraza, l para llevar, r a domicilio, v vegetariano, V vegano, w wifi, k tarjeta, b con reserva · u último cambio (año-mes)
Se copia lo que dice OpenStreetMap: lo que falta, falta.
"""
import datetime, json, re, sys
from pathlib import Path
import osmium

RAIZ = Path(__file__).resolve().parent.parent
CAJA = {"mallorca": (2.25, 39.2, 3.55, 40), "uruguay": (-58.6, -35.2, -53, -30)}
CLASES = ("amenity", "shop", "tourism", "leisure", "office", "craft", "healthcare", "historic")
SIN = {"parking", "bench", "waste_basket", "recycling", "vending_machine", "fountain", "drinking_water", "parking_space", "bicycle_parking"}
SI = {"yes", "only", "limited"}


def limpio(t, n):
    t = " ".join((t or "").split())
    return t if len(t) <= n else ""


def web(t):
    t = (t or "").split(";")[0].strip()
    if t and "://" not in t:
        t = "https://" + t
    return t if re.fullmatch(r"https?://[^\s<>\"'\\]{4,200}", t) and "." in t.split("/")[2] else ""


def cuenta(t, sitio):
    t = (t or "").split(";")[0].strip()
    m = re.search(sitio + r"\.com/([\w.\-]{2,60})", t)
    t = m[1] if m else t.lstrip("@")
    return t if re.fullmatch(r"[\w.\-]{2,60}", t) and t not in ("p", "reel", "profile.php", "pages", "groups", "www") else ""


def telefono(t):
    t = re.sub(r"[^\d+]", "", (t or "").split(";")[0].split(",")[0].split("/")[0])
    return t if re.fullmatch(r"\+?\d{3,15}", t) else ""


def datos(g, cuando):
    v = lambda *ks: next((g[k] for k in ks if k in g), "")
    casa = " ".join(x for x in (v("addr:street", "addr:place"), v("addr:housenumber")) if x) if v("addr:street", "addr:place") else ""
    d = {"h": limpio(v("opening_hours"), 250), "w": web(v("website", "contact:website", "url")), "m": web(v("website:menu", "menu:url", "contact:menu")), "p": telefono(v("phone", "contact:phone", "mobile", "contact:mobile")),
         "i": cuenta(v("contact:instagram", "instagram"), "instagram"), "f": cuenta(v("contact:facebook", "facebook"), "facebook"), "d": limpio(casa, 90), "c": limpio(v("cuisine"), 80),
         "e": v("stars") if re.fullmatch(r"[1-5]S?", v("stars")) else "", "q": limpio(v("wikipedia"), 120) if re.fullmatch(r"[a-z]{2,3}:.+", v("wikipedia")) else ""}
    if not any(d.values()):
        return None
    d["s"] = v("wheelchair") if v("wheelchair") in ("yes", "limited", "no") else ""
    d["o"] = "".join(c for c, si in (("t", v("outdoor_seating") not in ("", "no")), ("l", v("takeaway") in SI), ("r", v("delivery") in SI), ("v", v("diet:vegetarian") in SI), ("V", v("diet:vegan") in SI), ("w", v("internet_access") in ("wlan", "yes")),
                                             ("k", v("payment:credit_cards", "payment:cards", "payment:visa") == "yes"), ("b", v("reservation") in ("yes", "required", "recommended"))) if si)
    d["u"] = v("check_date:opening_hours", "check_date")[:7] if re.match(r"20\d\d-\d\d", v("check_date:opening_hours", "check_date")) else cuando.strftime("%Y-%m")
    return {k: x for k, x in d.items() if x}


def main(tierra, archivo):
    a, b, c, e = CAJA[tierra]
    l, fecha = {}, osmium.io.Reader(archivo).header().get("osmosis_replication_timestamp", "")[:10]
    for x in osmium.FileProcessor(archivo).with_locations().with_filter(osmium.filter.KeyFilter("name")):
        g = {t.k: t.v for t in x.tags}
        if not any(k in g for k in CLASES) or g.get("amenity") in SIN or not limpio(g["name"], 90):
            continue
        la = lo = None
        if x.is_node():
            la, lo, tipo = x.location.lat, x.location.lon, 1
        elif x.is_way():
            p = [n.location for n in x.nodes if n.location.valid()]
            if not p:
                continue
            la, lo, tipo = (min(n.lat for n in p) + max(n.lat for n in p)) / 2, (min(n.lon for n in p) + max(n.lon for n in p)) / 2, 2
        else:
            tipo = 3
        if la is not None and not (a <= lo <= c and b <= la <= e):
            continue
        d = datos(g, x.timestamp)
        if d:
            l[x.id * 10 + tipo] = [x.id * 10 + tipo, limpio(g["name"], 90), round((la or 0) * 1e5), round((lo or 0) * 1e5), d]
    assert len(l) >= int(sys.argv[3] if len(sys.argv) > 3 else 1000), f"solo {len(l)} sitios: algo ha ido mal, no se escribe nada"
    p = RAIZ / f"data/fichas-{tierra}.json"
    p.write_text(json.dumps({"fuente": "OpenStreetMap", "fecha": fecha or datetime.date.today().isoformat(), "l": [l[k] for k in sorted(l)]}, ensure_ascii=False, separators=(",", ":")))
    print(p.name, p.stat().st_size // 1024, "KB", len(l), "sitios;", {k: sum(k in x[4] for x in l.values()) for k in "hwmpifdceqsou"})


main(sys.argv[1], sys.argv[2])
