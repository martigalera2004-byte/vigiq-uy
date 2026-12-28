"""Crea data/fotos.json: hasta 6 fotos libres de Wikimedia Commons por sitio, con autor y licencia.

Uso:  python3 herramientas/construir_fotos.py CATEGORIAS.json PRINCIPALES.json SITIOS_COMMONS.json
  CATEGORIAS.json: {sitio: páginas de la API de Commons con imageinfo}; PRINCIPALES.json: las fotos de Wikidata.
  Cada página lleva «via»: principal, categoria o cerca. Las de «cerca» solo valen si el título nombra el sitio.
Se eligen por sus datos (categoría o título), no mirándolas una a una: Wikimedia no deja bajarlas en serie.
Si alguna no enseña el sitio, apunta su archivo en herramientas/fotos_fuera.txt (uno por línea) y repite.
"""
import hashlib, html, json, re, sys, unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MAX = 6
fuera_f = RAIZ / "herramientas/fotos_fuera.txt"
fuera = {l.strip() for l in fuera_f.read_text().splitlines()} if fuera_f.exists() else set()
llano = lambda s: re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()).strip()
limpio = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()
NO = re.compile(r"\b(map|mapa|plano|logo|escudo|bandera|flag|placa|plaque|cartel|retrato|portrait|firma|diagram|grafico|sello|stamp|moneda|location|ubicacion|snap)\b")
ACTO = re.compile(r"dicim|\b(conferencia|entrega|premio|inauguracion|lanzamiento|encuentro|homenaje|presentacion|concierto|recital|firma|naked|nude|desnud\w*|autografo|protesta|marcha|entrevista|podium|eprix|karting|poster|embajadora|editatona|participantes|taller|obras|chart|boeing|flight|opera|poste|ejercicios|ritual|aecid|filba|info|tertulia|visit of|jornada|celebrations|nacional em|aglomeraciones|aglomeracion|yaguatirica3)\b")
VACIAS = {"playa", "de", "la", "del", "los", "las", "el", "punta", "este", "diablo", "montevideo", "parque", "museo", "isla", "gorriti", "jose", "ignacio", "polonio", "cabo", "ballena", "laguna", "san"}

crudo, ppal = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
ppal = {p["title"]: {**p, "via": "principal"} for p in ppal if "imageinfo" in p}
comm = json.load(open(sys.argv[3]))  # {sitio: {"p": [foto principal en Wikidata]}}
sitios = [s["n"] for s in json.loads((RAIZ / "data/sitios.json").read_text())["sitios"]]


def vale(p, sitio):
    if "imageinfo" not in p or p["title"][5:] in fuera or f"{sitio}: {p['title'][5:]}" in fuera:  # «archivo» o «sitio: archivo»
        return None
    i = p["imageinfo"][0]
    m = {k: v["value"] for k, v in i.get("extmetadata", {}).items()}
    lic, w, h, t = m.get("LicenseShortName", ""), i["width"], i["height"], llano(p["title"][5:].rsplit(".", 1)[0])
    if i["mime"] != "image/jpeg" or min(w, h) < 380 or not re.match(r"CC BY|CC0|Public domain|PD|Attribution", lic, re.I) or re.search(r"NC|ND", lic):
        return None
    if ACTO.search(t):
        return None
    if p["via"] != "principal" and (NO.search(t) or not 0.6 < w / h < 2.6):
        return None
    if p["via"] == "cerca":
        propias = [x for x in llano(sitio).split() if x not in VACIAS]
        if not propias or not all(x in t.split() or x in llano(limpio(m.get("ImageDescription", ""))).split() for x in propias):
            return None
    autor = re.sub(r"^No machine-readable author provided\.\s*|\s*assumed \(based on copyright claims\)\.?|^Photograph by\s*|\s*\(\s*www\.[^)]*\)\s*\.?|\s+from\s+.*$", "", limpio(m.get("Artist", ""))) or "Autor sin identificar"
    ano = re.search(r"(19|20)\d\d", m.get("DateTimeOriginal", ""))
    archivo = p["title"][5:].replace(" ", "_")
    c = hashlib.md5(archivo.encode()).hexdigest()
    nota = (3 if p["via"] == "principal" else 0) + (1.2 if 1.2 <= w / h <= 1.9 else 0) + min(1, w / 3000) + (min(1, max(0, (int(ano[0]) - 2004) / 15)) if ano else 0) - (3 if ano and int(ano[0]) < 1990 else 0)
    return {"nota": nota, "t": t, "fila": [p["title"][5:], f"{c[0]}/{c[:2]}", w, autor[:60].strip(), lic.replace("Public domain", "Dominio público"), m.get("LicenseUrl", "").replace("http:", "https:")]}


# Se conservan las de los sitios que no vengan en CATEGORIAS.json (así Uruguay y Mallorca se hacen por separado).
previas = RAIZ / "data/fotos.json"
fotos = {k: v for k, v in (json.loads(previas.read_text())["fotos"] if previas.exists() else {}).items() if k in sitios and k not in crudo}
for s in sitios:
    if s not in crudo:
        continue
    ps = [ppal["File:" + f] for f in comm.get(s, {}).get("p", []) if "File:" + f in ppal]
    ya = {p["title"] for p in ps}
    ps += [p for p in crudo.get(s, []) if p["title"] not in ya]
    c = sorted((v for v in (vale(p, s) for p in ps) if v), key=lambda v: -v["nota"])
    # Variedad: cada foto repetida de autor o de serie baja puestos.
    elegidas = []
    while c and len(elegidas) < MAX:
        serie = lambda v: re.sub(r"\d+", "", v["t"])[:22]
        x = max(c, key=lambda v: v["nota"] - 0.8 * sum(e["fila"][3] == v["fila"][3] for e in elegidas) - 1.2 * sum(serie(e) == serie(v) for e in elegidas))
        elegidas.append(x); c.remove(x)
    if elegidas:
        fotos[s] = [e["fila"] for e in elegidas]
(RAIZ / "data/fotos.json").write_text(json.dumps({"fuente": "Wikimedia Commons; autor y licencia en cada foto", "fotos": fotos}, ensure_ascii=False, separators=(",", ":")))
print(len(fotos), "sitios con fotos,", sum(map(len, fotos.values())), "fotos")
