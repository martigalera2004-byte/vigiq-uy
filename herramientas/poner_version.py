"""Pone en index.html la versión de cada archivo propio (?v=…), para que el móvil no mezcle archivos
nuevos con otros guardados de antes. Hay que ejecutarlo siempre antes de publicar.

Uso:  python3 herramientas/poner_version.py [--comprobar]
"""
import hashlib, re, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
pagina = RAIZ / "index.html"
antes = pagina.read_text()


def con_version(m):
    huella = hashlib.sha256((RAIZ / m[2]).read_bytes()).hexdigest()[:10]
    return f'{m[1]}="{m[2]}?v={huella}"'


ahora = re.sub(r'(src|href)="((?:js|css|vendor/leaflet|vendor/maplibre)/[^"?]+\.(?:js|css))(?:\?v=\w+)?"', con_version, antes)
if "--comprobar" in sys.argv:
    sys.exit("Falta ejecutar herramientas/poner_version.py" if ahora != antes else 0)
pagina.write_text(ahora)
