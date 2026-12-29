"""Pone en index.html la versión de cada archivo propio (?v=…) y en sw.js la lista de archivos que se guardan
para usar la app sin conexión, para que el móvil no mezcle archivos nuevos con otros de antes. Hay que ejecutarlo siempre antes de publicar.

Uso:  python3 herramientas/poner_version.py [--comprobar]
"""
import hashlib, json, re, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
pagina = RAIZ / "index.html"
antes = pagina.read_text()


def huella(ruta, texto=None):
    return hashlib.sha256(texto.encode() if texto is not None else (RAIZ / ruta).read_bytes()).hexdigest()[:10]


ahora = re.sub(r'(src|href)="((?:js|css|vendor/leaflet|vendor/maplibre)/[^"?]+\.(?:js|css))(?:\?v=\w+)?"', lambda m: f'{m[1]}="{m[2]}?v={huella(m[2])}"', antes)

# Todo lo que la app necesita para arrancar y funcionar sin conexión
sw = RAIZ / "sw.js"
sw_antes = sw.read_text()
rutas = ["manifest.webmanifest"] + sorted(str(p.relative_to(RAIZ)) for d in ("css", "js", "vendor", "img", "data") for p in (RAIZ / d).rglob("*")
    if p.suffix in (".css", ".js", ".woff2", ".svg", ".png", ".json", ".geojson") and p.name not in ("fuentes.json", "noticias.json"))
# Lo que pesa y no hace falta para arrancar se guarda la primera vez que se usa, no al instalar
luego = {r: huella(r) for r in rutas if re.fullmatch(r"data/(red|transporte|trazos|locales|fichas|contacto)-\w+\.json", r) and ("mallorca" in r or re.search("locales|fichas|contacto", r))}
rutas = [r for r in rutas if r not in luego]
lista = {"index.html": huella("index.html", ahora), **{r: huella(r) for r in rutas}}
version = hashlib.sha256((json.dumps([lista, luego]) + re.sub(r"(?m)^const (VERSION|ARCHIVOS|LUEGO) = .*$", "", sw_antes)).encode()).hexdigest()[:10]
sw_ahora = re.sub(r"(?m)^const VERSION = .*$", f"const VERSION = '{version}';", sw_antes)
sw_ahora = re.sub(r"(?m)^const ARCHIVOS = .*$", lambda _: "const ARCHIVOS = " + json.dumps(lista) + ";", sw_ahora)

sw_ahora = re.sub(r"(?m)^const LUEGO = .*$", lambda _: "const LUEGO = " + json.dumps(luego) + ";", sw_ahora)

if "--comprobar" in sys.argv:
    sys.exit("Falta ejecutar herramientas/poner_version.py" if (ahora, sw_ahora) != (antes, sw_antes) else 0)
pagina.write_text(ahora)
sw.write_text(sw_ahora)
