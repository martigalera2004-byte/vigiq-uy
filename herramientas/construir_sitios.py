"""Crea data/sitios.json, los sitios para visitar.

Uso:  python3 herramientas/construir_sitios.py WIKIDATA.json
  WIKIDATA.json es la respuesta de query.wikidata.org con: i, l, co (coordenadas), wiki y desc.
La lista se elige a mano en herramientas/sitios.csv. Las coordenadas vienen de Wikidata (CC0) y las
descripciones son el principio del artículo de Wikipedia en español (CC BY-SA). Sin artículo no se describe.
"""
import json, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
filas = {}
for x in json.load(open(sys.argv[1]))["results"]["bindings"]:
    filas.setdefault(x["l"]["value"], []).append(x)
sitios = []
for l in (RAIZ / "herramientas/sitios.csv").read_text().splitlines():
    if not l or l[0] == "#":
        continue
    tipo, clave, nombre, *propia = l.split(";")
    clave, _, lat0 = clave.partition("@")
    c = []
    for x in filas.get(clave, []):
        lon, lat = (float(v) for v in re.findall(r"-?[\d.]+", x["co"]["value"]))
        if not lat0 or abs(lat - float(lat0)) < 0.0002:
            c.append((x, lat, lon))
    if len(c) != 1:
        print("REVISAR", clave, len(c), [(round(a, 4), round(o, 4), x["i"]["value"]) for x, a, o in c]); continue
    x, lat, lon = c[0]
    sitios.append({"n": nombre or clave, "t": tipo, "lat": round(lat, 5), "lon": round(lon, 5), "d": "", "u": x["i"]["value"].replace("http:", "https:").replace("/entity/", "/wiki/"),
                   "f": "Wikidata", "corta": x["desc"]["value"] if "desc" in x else "", "propia": propia, "w": urllib.parse.unquote(x["wiki"]["value"].rsplit("/", 1)[1]).replace("_", " ") if "wiki" in x else ""})
# Lo ya descargado se reutiliza; borra data/sitios.json para pedirlo todo otra vez.
previo = RAIZ / "data/sitios.json"
textos = {urllib.parse.unquote(s["u"].rsplit("/", 1)[1]).replace("_", " "): s["d"] for s in json.loads(previo.read_text())["sitios"] if s["f"] == "Wikipedia"} if previo.exists() else {}
titulos = sorted({s["w"] for s in sitios if s["w"] and not s["propia"] and s["w"] not in textos})
for i in range(0, len(titulos), 20):
    time.sleep(6)  # Wikipedia corta si se va deprisa
    q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "extracts", "exintro": 1, "explaintext": 1, "exlimit": 20, "redirects": 1, "titles": "|".join(titulos[i:i + 20])})
    try:
        r = json.load(urllib.request.urlopen(urllib.request.Request("https://es.wikipedia.org/w/api.php?" + q, headers={"User-Agent": "mapa-personal/1.0"}), timeout=30))
    except urllib.error.HTTPError as e:
        print("Wikipedia responde", e.code, "- se usa la descripción corta de Wikidata en", titulos[i:i + 20]); break
    de = {b["to"]: b["from"] for k in ("normalized", "redirects") for b in r["query"].get(k, [])}
    for p in r["query"]["pages"].values():
        textos[p["title"]] = textos[de.get(p["title"], p["title"])] = p.get("extract", "")


def resumen(t):
    t = re.sub(r"\s*[\[(][^()\[\]]*[\])]", "", t.split("\n\n\n")[0])
    t = re.sub(r"\s+", " ", t).replace("\u200b", "").replace(" ,", ",").replace(" .", ".").strip()
    t = re.sub(r"(?<=[a-z]\.)(?=En )", " ", t).replace("m s. n. m..", "m sobre el nivel del mar.").replace("m s. n. m.", "m sobre el nivel del mar")
    fr, o = re.split(r"(?<=[a-záéíóúñ0-9»\"]\.)\s+(?=[A-ZÁÉÍÓÚÑ«\"])", t), ""
    for f in fr:
        if re.search(r"\b(Av|Dr|Gral)\.$", f):
            break
        if o and len(o) + len(f) > 260:
            break
        o = (o + " " + f).strip()
    return o if o.endswith(".") or not o else o + "."


for s in sitios:
    w, propia, corta = s.pop("w"), s.pop("propia"), s.pop("corta")
    if propia:
        s.update(d=propia[0], u=propia[1], f="Wikiviajes")
    elif w and textos.get(w):
        s.update(d=resumen(textos[w]), f="Wikipedia", u="https://es.wikipedia.org/wiki/" + urllib.parse.quote(w.replace(" ", "_")))
    elif len(corta) > 24 and not re.match(r"playa |plaza en|parque público", corta, re.I):  # «Playa en Maldonado» no aporta nada
        s.update(d=corta[0].upper() + corta[1:].rstrip(".") + ".")
if previo.exists():  # los de Mallorca los pone construir_sitios_mallorca.py
    sitios += [s for s in json.loads(previo.read_text())["sitios"] if s["lat"] > 0]
(RAIZ / "data/sitios.json").write_text(json.dumps({"fuente": "Wikidata (CC0) y Wikipedia en español (CC BY-SA 4.0)", "sitios": sitios}, ensure_ascii=False, indent=0))
print(len(sitios), "sitios,", sum(bool(s["d"]) for s in sitios), "con descripción")
