"""Reglas para las noticias de Mallorca. Las usa herramientas/noticias.py.

La lista «Sucesos» de Última Hora trae titular, fecha, enlace y resumen: no se abre la página de la noticia.
De cada una se guarda el titular original, el medio, la fecha, el enlace y la zona. Ante la duda, no se publica.
"""
import json, re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MEDIOS = [("Última Hora", "https://www.ultimahora.es/sucesos.rss")]
PALMA = "Palma (sin más detalle)"
FUERA_DE_BARRIO = "Palma (otras zonas)"

DELITO = re.compile(r"\brob(?:o|os|a|an|ar|ó|aron|ado|ados|arle|arles|aba|aban|ando)\b|asalt|\bhurt|atrac(?:o|a|ó|ar|aron|ador)|\btir[oó]n(?:es)?\b|navaj|cuchill|cúter|machete|apuñal|puñalad|tirote|dispar(?:o|os|a|ó|ar|aron)\b|\btiros\b|homicid|asesin|\bmata\b|mataron|corta el cuello|degüell|paliza|reyerta|carterist|ladr[oó]n|butr[oó]n|puñetazo|botellazo|vaso de cristal", re.I)
QUEJA = re.compile(r"\b(?:vecin|comerciant|residentes|hotelero)\w*\b.*(?:denunci|insegur|hart|alert|robos|miedo)", re.I)
FUERA = re.compile(r"conden|juicio|juzg|\bjue[zc]|fiscal|audiencia|\bpide[n]? \w*\s*(?:\d+|casi|más)|cárcel|prisión|preso|recluso|absuel|sentencia|expareja|\bpareja\b|\besposa|\bmarido|exmujer|machista|violencia de género|violencia doméstica|sexual|violaci|\ba su (?:padre|madre|hij|herman|abuel|vecin|compañer)|"
                   r"estafa|ciber|droga|narco|cocaína|marihuana|crónica|misterios|la noche en que|años después|hace \d+ años|accidente|atropell|incendi|bomberos|supermercado|\bsúper\b|suicid|"
                   r"ibiza|eivissa|menorca|formentera|barcelona|madrid|valencia|península|alemania|marruecos|gobierno|govern|partido|\bPP\b|PSOE|Vox|consell|balance|estadístic|datos de|"
                   # titulares que señalan de dónde es alguien: no se muestran
                   r"\bde origen\b|nacionalidad|magreb|marroqu|argelin|colombian|ecuatorian|rumano|búlgar|senegal|gitan|inmigrant|migrante|patera|sin papeles", re.I)
CASA = re.compile(r"\b(?:en su (?:casa|vivienda|domicilio|piso)|dentro de (?:su|la) (?:casa|vivienda))\b", re.I)
ALIAS = {
    "El Arenal": "Platja de Palma y s'Arenal", "el Arenal": "Platja de Palma y s'Arenal", "s'Arenal": "Platja de Palma y s'Arenal", "S'Arenal": "Platja de Palma y s'Arenal", "Playa de Palma": "Platja de Palma y s'Arenal", "Platja de Palma": "Platja de Palma y s'Arenal", "Can Pastilla": "Platja de Palma y s'Arenal",
    "Magaluf": "Magaluf, zona de Punta Ballena", "Punta Ballena": "Magaluf, zona de Punta Ballena", "Llotja": "Llotja, Born y Plaça Major", "Lonja": "Llotja, Born y Plaça Major", "Plaza Mayor": "Llotja, Born y Plaça Major", "Pere Garau": "Pere Garau", "Soledad": "La Soledat", "Nou Llevant": None,
    "Santa Ponsa": "Calvià", "Palmanova": "Calvià", "Peguera": "Calvià", "Paguera": "Calvià", "Cala Rajada": "Capdepera", "Cala Ratjada": "Capdepera", "Puerto de Alcúdia": "Alcúdia", "Port d'Alcúdia": "Alcúdia", "Puerto de Pollença": "Pollença", "Puerto de Sóller": "Sóller", "Porto Cristo": "Manacor", "Portocristo": "Manacor",
    "Can Picafort": "Santa Margalida", "Cala Millor": "Son Servera", "Cala d'Or": "Santanyí", "Sa Pobla": "sa Pobla", "Santa Maria": "Santa Maria del Camí", "Pont d'Inca": "Marratxí", "Es Pont d'Inca": "Marratxí", "Ses Salines": "ses Salines",
}
# Hospitales, cárcel y sitios que se nombran sin ser el lugar del suceso.
NO = {"Son Espases", "Son Llàtzer", "Palma", "Mallorca", "Centre", "Son", "Palma (otras zonas)"}


def igual(s):
    return re.sub(r"[´’`‘]", "'", s or "")


class Sitios:
    def __init__(self, dentro):
        d = json.loads((RAIZ / "data/zonas-mallorca.geojson").read_text())
        zona = lambda la, lo: next((f["properties"]["nombre"] for f in d["features"] if dentro(f["geometry"], la, lo)), None)
        self.n = {f["properties"]["nombre"]: f["properties"]["nombre"] for f in d["features"]}
        cuenta = {}
        for n, la, lo in d["lugares"]:
            cuenta.setdefault(n, set()).add(zona(la, lo))
        for n, z in cuenta.items():
            if len(n) > 4 and len(z) == 1 and None not in z:
                self.n.setdefault(n, next(iter(z)))
        self.n.update(ALIAS)
        self.n = {k: v for k, v in self.n.items() if v and k not in NO}
        # Solo detrás de «en», «de», «barrio»…, y nunca si es el nombre de una calle, un hospital o una comisaría.
        self.re = re.compile(r"(?<!\w)(?P<antes>(?:calle|carretera|autopista|avenida|carrer|plaza|vía|hospital|comisaría|cuartel|aeropuerto|juzgados?|tren|línea)s?\s+(?:de |del |d')?)?(?:en|de|del|por|desde|barrio|barriada|zona|polígono)(?: el| la| los| las| de| del| barrio| barriada| zona| polígono| centro| casco antiguo)*\s+(" + "|".join(re.escape(k) for k in sorted(self.n, key=len, reverse=True)) + r")(?![\w'])")

    def en(self, texto):
        v = []
        for m in self.re.finditer(texto):
            ini = texto[max(0, m.start() - 24):m.start()]
            if re.search(r"(?:hospital|calle|carretera|autopista|comisaría|cuartel|juzgados?|policía local|agentes?|vecin[oa])\s*$", ini, re.I) or m["antes"]:
                continue
            z = self.n[m[2]]
            if z not in v:
                v.append(z)
        return v


def decidir(sitios, titulo, publicado, resumen, cruces=None):
    """Datos para la app, o (None, motivo por el que no se publica)."""
    titulo, resumen = igual(titulo), igual(resumen)
    queja = QUEJA.search(titulo)
    if not (DELITO.search(titulo) or queja):
        return None, "no es de robos ni violencia"
    if FUERA.search(titulo):
        return None, "seguimiento, familia u otro tema"
    anio = int(publicado[:4])
    if any(int(a) < anio for a in re.findall(r"\b(?:en|de|del) ((?:19|20)\d\d)\b", titulo + " " + resumen)) or re.search(r"\b(?:este verano|el verano pasado|hace (?:un|dos|tres|varios|\d+) (?:mes|año))", resumen, re.I):
        return None, "habla de otra fecha"
    if CASA.search(titulo + " " + resumen):
        return None, "dentro de una casa"
    base = {"tipo": "queja" if queja else "suceso", "fecha": publicado, "r": "mallorca"}
    zonas = sitios.en(titulo) or sitios.en(" ".join(re.split(r"(?<=[.])\s+", resumen)[:3]))
    concretas = [z for z in zonas if z != FUERA_DE_BARRIO]
    if len(concretas) > 2:
        return None, "nombra varios sitios"
    if concretas:
        return {**base, "zonas": concretas}, "zona"
    if zonas or re.search(r"\b(?:en|de) Palma\b|palmesan", titulo + " " + resumen):
        return {**base, "zonas": [PALMA]}, "Palma"
    return None, "no dice dónde"
