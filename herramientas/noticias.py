"""Lee las noticias de medios de Uruguay y de Mallorca y escribe data/noticias.json. Lo ejecuta GitHub cada hora (.github/workflows/noticias.yml).

Uso:  python3 herramientas/noticias.py
Solo usa la biblioteca estándar de Python. No usa inteligencia artificial: son reglas fijas y, ante la duda, no publica.

Qué guarda de cada noticia: titular original, medio, fecha y enlace. Nunca escribe texto propio sobre lo ocurrido.
  - Con cruce de calles que existe en data/red-*.json y cuadra con el barrio  → punto en el mapa.
  - Si solo nombra un barrio o una localidad del mapa                         → lista de noticias de esa zona, sin punto.
  - Si no se sabe dónde fue, es de otro departamento, de política o del juzgado → no se guarda.
Las noticias no cambian el color de las zonas. Las reglas de Mallorca están en noticias_mallorca.py.
"""
import gzip, html, json, math, re, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import noticias_mallorca as mallorca

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "data/noticias.json"
UY = timezone(timedelta(hours=-3))
CADUCA = {"queja": 90, "suceso": 30}  # igual que en js/app/base.js
AGENTE = {"User-Agent": "Mozilla/5.0 (compatible; VigiaMapa/1.0; +https://github.com/martigalera2004-byte/vigiq-uy)"}
# Listas que cada medio publica para que las lean programas. Su robots.txt lo permite (mirado el 2026-12-28).
MEDIOS = [
    ("Telenoche", "https://www.telenoche.com.uy/sitemap-news.xml"),
    ("Subrayado", "https://www.subrayado.com.uy/sitemap-news.xml"),
    ("El Observador", "https://www.elobservador.com.uy/sitemap-news.xml"),
    ("Montevideo Portal", "https://www.montevideo.com.uy/anxml.aspx?58"),
    ("Montevideo Portal", "https://www.montevideo.com.uy/anxml.aspx?59"),
    ("Cadena del Mar", "https://cadenadelmar.uy/estaticas/xml/sitemap-news.xml"),
    ("FM Gente", "https://www.fmgente.com.uy/sitemap-news.xml"),
]
DIAS_ATRAS = 3      # noticias más viejas que esto ya no se miran
DIAS_MALLORCA = 7   # su lista guarda unos 5 días
MAX_PAGINAS = 60    # por ejecución

# ---------- qué noticias interesan ----------
DELITO = re.compile(r"rapiñ|\brob[oóa]|asalt|hurt[oóa]|arrebat|tirote|balacer|\bbale[aó]|a tiros|a balazos|\bdispar(?:os?|ó|aron|ado|an)\b|homicidi|asesina|mataron|apuñal|puñalad|copamient|copar|atrac[oóa]|insegurid|ladron|ladrón|delincuent|motochorr", re.I)
QUEJA = re.compile(r"\b(vecin|comerciant|residentes|propietari)\w*\b.*(denunci|preocup|reclam|insegur|reiterad|hart|alert|piden)|ola de (robos|rapiñas|hurtos)", re.I)
# Seguimientos, juzgados, política, familia, personas buscadas (con nombre) y otros países: fuera.
FUERA = re.compile(r"\b(?:imput|formaliz|conden|prisión|juicio|justicia|fiscal|suprema|sentencia|libertad|inisa|allanamient|requerid|busca[n]? a|piden? colaboraci|piden desde|presencia policial|identific|sospechos|respaldo|controles|operativo|localizar|ubicar a|ingres\w+ balead|"
                   r"orsi|ministr|senad|diputad|parlament|gobierno|negro\b|partido\b|frente amplio|intendente|jefe de policía|proyecto de ley|ley\b|estudio|estadístic|encuesta|cifras|homicidios en |"
                   r"femicid|matricid|parricid|filicid|(?:mat|asesin|dispar|apuñal|hiri|golpe)\w* a su \w+|por su (?:padre|madre|hijo|hija|hermano|expareja|pareja|esposa|esposo)|violencia (?:doméstica|de género)|estaf|cuento del|vilardebó|cárcel|recluso|privad[oa] de libertad|"
                   r"caza\b|cazador|cazaba|cazando|jabal|siniestro|mundial|fútbol|liga|argentin|brasil|buenos aires|estados unidos|ee\.? ?uu|españa|méxico|ciberdelin|robot|exporta|abuso|hace \d+ años|exmujer|falleció|murió el)", re.I)
CASA = re.compile(r"\b(vivienda|domicilio|su casa|una casa|la casa|finca|apartamento|discusi[óo]n)\b", re.I)
# Frases que nombran una calle que no es la del hecho: dónde chocaron, dónde los detuvieron, el hospital…
OTRO_LUGAR = re.compile(r"choc[aóo]|colision|detenid|detuv|detenc|intercept|allan|incaut|hospital|policlínica|sanatorio|vivía|domiciliad|abandon|seccional|fiscalía|escap|hu[iy]|persecuci|fue ubicad|fueron ubicad|localizad|hallad[oa] el (auto|vehículo|moto)|incendiad", re.I)
SITIO_DEL_HECHO = re.compile(r"rapiñ|\brob|asalt|hurt|arrebat|tirote|balacer|bale[aó]|tiros|disparos|dispar[óo]|homicid|asesin|mataron|apuñal|puñal|copa|hecho|episodio|incidente|suced|ocurri|registr|abordad|sorprendid|cuerpo|v[íi]ctima|delincuent|ladron|vecinos|zona de", re.I)
OTROS = ("Salto|Rivera|Paysandú|Mercedes|Dolores|Soriano|Colonia|Florida|Durazno|Tacuarembó|Artigas|Cerro Largo|Melo|Aceguá|Treinta y Tres|Lavalleja|Minas|Flores|Trinidad|San José|Ciudad del Plata|Río Negro|Young|Fray Bentos|"
         "Canelones|Las Piedras|La Paz|Pando|Barros Blancos|Joaquín Suárez|Suárez|Casarino|Santa Lucía|Ciudad de la Costa|Toledo|Progreso|Atlántida|Solymar|Shangrilá|Lagomar|El Pinar|Salinas|Parque del Plata|Paso Carrasco|Sauce|Tala|Empalme Olmos|Costa de Oro|Bella Unión|Chuy|Lascano|San Carlos|Pan de Azúcar|Aiguá|"
         "La Plata|Rosario|Chile|Perú|Colombia|Venezuela|Ecuador|Paraguay|Bolivia|Italia|Francia")
OTRO_DEPTO = re.compile(r"\b(?:en|de|desde|a|para|localidad|ciudad|centro de|departamento de|jefatura de policía de) (?:el |la |los )?(?:centro de |barrio |ciudad de |localidad de |departamento de )?(?:" + OTROS + r")\b(?!\s*(?:y|e|esquina|esq|casi|entre)\s+[A-ZÁÉÍÓÚÑ0-9])")
EN_PARENTESIS = re.compile(r"\((?:[^)]*\b)?(?:" + OTROS + r"|[^)]*Uruguay|Montevideo Centro)\b[^)]*\)")
MESES = {m: i + 1 for i, m in enumerate("enero febrero marzo abril mayo junio julio agosto setiembre octubre noviembre diciembre".split())}
MESES["septiembre"] = 9

# Nombres con los que la prensa llama a las zonas del mapa (además del nombre completo y de cada parte separada por comas).
ALIAS = {
    "Marconi": ["Casavalle"], "Maracaná": ["La Paloma, Tomkinson"], "Capra": ["Villa García, Manga Rural"], "Borro": ["Casavalle"], "Cerro Norte": ["Cerro"], "Casabó": ["Casabó, Pajas Blancas"], "Malvin Norte": ["Malvín Norte"],
    "Colón": ["Colón Centro y Noroeste", "Colón Sureste, Abayubá"], "Complejo América": ["Colón Centro y Noroeste"], "Parque Batlle": ["Parque Batlle, Villa Dolores"],
    "Cordón Norte": ["Cordón"], "Cordón Sur": ["Cordón"], "Pocitos Nuevo": ["Pocitos"], "Goes": ["Villa Muñoz, Retiro"], "Bella Italia": ["Punta de Rieles, Bella Italia"], "Nueva Savona": ["Prado, Nueva Savona"],
    "La Aguada": ["La Aguada y Costa Azul"], "Costa Azul": ["La Aguada y Costa Azul"], "Valizas": ["Barra de Valizas"], "Pinares": ["Pinares, Las Delicias"],
}
# Demasiado ambiguos sueltos: «Maldonado» suele ser el departamento, «Victoria» o «Bolívar» son también personas y calles.
SUELTOS_NO = {"Maldonado", "Victoria", "Bolívar", "Retiro", "Lavalleja", "Manga Rural", "Chihuahua", "Castro", "Pérez Castellanos", "La Paloma (Rocha)", "Bella Vista", "La Paloma"}
COSTA = {"Piriápolis", "Punta del Este", "Maldonado", "La Barra", "Manantiales", "José Ignacio", "Punta Ballena", "Punta del Diablo", "La Esmeralda", "Aguas Dulces", "Barra de Valizas", "Cabo Polonio", "La Pedrera", "Arachania", "Castillos", "Maldonado Nuevo"}


def normal(s):
    s = unicodedata.normalize("NFD", s.lower().replace("º", ""))
    return re.sub(r"[^a-z0-9ñ]+", " ", "".join(c for c in s if unicodedata.category(c) != "Mn")).strip()


# ---------- calles y zonas ----------
RELLENO = {"avenida", "av", "avda", "calle", "bulevar", "bvar", "br", "camino", "cno", "doctor", "dr", "general", "gral", "coronel", "cnel", "capitan", "teniente", "ingeniero", "ing", "presidente", "rambla", "pasaje", "don", "de", "del", "la", "las", "los", "el", "y", "e"}


def claves(s):
    return [w for w in normal(s).split() if w not in RELLENO and (len(w) > 1 or w.isdigit())]


class Calles:
    def __init__(self, region):
        d = json.loads((RAIZ / f"data/red-{region}.json").read_text())
        a, b = d["o"]
        self.p = []
        for i in range(0, len(d["n"]), 2):
            a += d["n"][i]; b += d["n"][i + 1]
            self.p.append((a / 1e5, b / 1e5))
        self.nombres = [n for n, _ in d["c"]]
        self.nodos = [set() for _ in d["c"]]
        t, i = d["t"], 0
        while i < len(t):
            if t[i + 2] >= 0:
                self.nodos[t[i + 2]].update((t[i], t[i + 1]))
            i += 9 + 2 * t[i + 8]
        self.por_palabra = {}
        for j, n in enumerate(self.nombres):
            for w in set(claves(n)):
                self.por_palabra.setdefault(w, set()).add(j)
        self.numero = {}
        if region == "maldonado":  # en la península de Punta del Este la prensa usa el número de la calle
            d = json.loads((RAIZ / "herramientas/calles_numeradas.json").read_text())
            y1, x1, y2, x2 = d["caja"]
            ahi = {j for j, ns in enumerate(self.nodos) if any(y1 < self.p[n][0] < y2 and x1 < self.p[n][1] < x2 for n in ns)}
            self.numero = {num: {j for j in ahi if claves(self.nombres[j]) == claves(nombre)} for num, nombre in d["calles"].items()}

    def buscar(self, palabras):
        """Calles que contienen todas las palabras. Los números («calle 17») tienen que coincidir enteros."""
        if not palabras:
            return set()
        if len(palabras) == 1 and palabras[0].isdigit():
            return self.numero.get(palabras[0], set()) | {j for j in self.por_palabra.get(palabras[0], set()) if claves(self.nombres[j]) == palabras}
        r = set.intersection(*(self.por_palabra.get(w, set()) for w in palabras))
        return {j for j in r if claves(self.nombres[j]) == palabras} if any(w.isdigit() for w in palabras) else r

    def cruce(self, uno, otro):
        """[(lat, lon, nombre de calle, nombre de calle)] de todos los cruces entre dos calles escritas como en la noticia."""
        sale = []
        for a in self.buscar(uno):
            for b in self.buscar(otro):
                if a == b:
                    continue
                for n in self.nodos[a] & self.nodos[b]:
                    sale.append((*self.p[n], self.nombres[a], self.nombres[b]))
                if not self.nodos[a] & self.nodos[b]:  # avenidas de dos manos: las esquinas no comparten el punto exacto
                    m = min(((metros(self.p[x], self.p[y]), x) for x in self.nodos[a] for y in self.nodos[b]), default=(1e9, 0)) if len(self.nodos[a]) * len(self.nodos[b]) < 60000 else (1e9, 0)
                    if m[0] <= 40:
                        sale.append((*self.p[m[1]], self.nombres[a], self.nombres[b]))
        return sale


def metros(p, q):
    return math.hypot((p[0] - q[0]) * 110950, (p[1] - q[1]) * 111320 * math.cos(math.radians(p[0])))


def anillos(g):
    return g["coordinates"] if g["type"] == "Polygon" else [r for p in g["coordinates"] for r in p]


def dentro(g, lat, lon):
    si = False
    for r in anillos(g):
        for (x1, y1), (x2, y2) in zip(r, r[1:]):
            if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
                si = not si
    return si


class Mapa:
    def __init__(self):
        self.zonas = {f["properties"]["nombre"]: f for f in json.loads((RAIZ / "data/zonas.geojson").read_text())["features"]}
        self.region = {n: f["properties"]["region"] for n, f in self.zonas.items()}
        self.calles = {r: Calles(r) for r in ("montevideo", "maldonado", "rocha")}
        self.nombres = {}
        for n in self.zonas:
            for parte in {n, *re.split(r", ", n)}:
                if parte not in SUELTOS_NO:
                    self.nombres.setdefault(parte, []).append(n)
        self.nombres.update(ALIAS)
        largos = "|".join(re.escape(x) for x in sorted(self.nombres, key=len, reverse=True))
        # Con mayúscula y detrás de «en», «barrio»…; y no como parte de otro nombre («Cerro Pelado», «Centro de Salto», «Rambla Pocitos»).
        self.en_zona = re.compile(r"(?:\b(?:[Ee]n|[Bb]arrios?(?: montevideanos?)?(?: de)?|[Zz]ona de|[Dd]e|[Dd]el|[Pp]or|[Aa]l?|balneario) (?:el |la |los |las )?(?:barrio )?|\(|^)(" + largos + r")\b(?!\s+(?:Pelado|[Nn]uevo|Largo|Chato|de (?:Salto|Rivera|Uruguay|Canelones|Maldonado|Las|San|los|Comerc|Convenc)|Comercial|Cívico|CAIF)\b)(?!\s*(?:y|e|esquina|esq\.?|casi)\s+(?:calle |avenida )?[A-ZÁÉÍÓÚÑ0-9])")

    def zona_de(self, lat, lon):
        return next((n for n, f in self.zonas.items() if dentro(f["geometry"], lat, lon)), None)

    def a_zona(self, n, lat, lon):
        return 0 if dentro(self.zonas[n]["geometry"], lat, lon) else min(metros((lat, lon), (y, x)) for r in anillos(self.zonas[n]["geometry"]) for x, y in r)

    def zonas_en(self, texto):
        v = []
        for m in self.en_zona.finditer(texto):
            v += [z for z in self.nombres[m[1]] if z not in v]
        return v


VIA = r"((?:la |el |las |los )?(?:calles?|avenidas?|av\.|avda\.|bulevar|bvar\.|camino|rambla|pasaje|ruta)\s+)?"  # capturado: un número solo es una calle si pone «calle» delante («jóvenes de 18 y 20» no lo es)
PAL = r"(?:[A-ZÁÉÍÓÚÑ][\wáéíóúñü]*\.?|\d{1,4}(?:ª|º)?)"
NOMBRE = PAL + r"(?:\s+(?:(?:de la|de los|de las|de|del|la|los|las|y)\s+)?" + PAL + r"){0,5}"
CRUCE = re.compile(r"(?=\b" + VIA + r"(" + NOMBRE + r")\s*,?\s+(?:y|e|esquina|esq\.?|casi|a metros de|,? ?entre)\s+" + VIA + r"(" + NOMBRE + r"))")


def cruces(mapa, frase):
    """Todos los cruces reales nombrados en una frase: {(calle escrita, calle escrita): [(lat, lon, calle, calle, región)]}."""
    sale = {}
    for m in CRUCE.finditer(frase):
        via1, nombre1, via2, nombre2 = m.groups()
        if nombre1.isdigit() and not via1 or nombre2.isdigit() and not (via2 or via1 and "calles" in via1):
            continue
        for pre in range(len(nombre1.split())):  # quita palabras de delante: «El Alto Perú» → «Alto Perú»
            uno = claves(" ".join(nombre1.split()[pre:]))
            if not uno:
                continue
            otros = nombre2.split()
            for fin in range(len(otros), 0, -1):  # y de detrás
                otro = claves(" ".join(otros[:fin]))
                if not otro:
                    continue
                r = [(*c, reg) for reg, k in mapa.calles.items() for c in k.cruce(uno, otro)]
                if r:
                    # Se guarda la interpretación más completa de este trozo de frase.
                    k = max(sale, key=lambda q: len(q[0]) + len(q[1]), default=None)
                    nueva = (tuple(uno), tuple(otro))
                    if k is None or len(nueva[0]) + len(nueva[1]) > len(k[0]) + len(k[1]):
                        sale = {nueva: r}
                    break
            else:
                continue
            break
    return next(iter(sale.values()), [])


# ---------- leer ----------
def bajar(url):
    for intento in (0, 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=20) as r:
                b = r.read(6_000_000)
                return (gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b).decode("utf-8", "replace"), r.geturl()
        except OSError:
            if intento:
                raise
            time.sleep(3)


def limpio(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", s or ""))))).strip()


def dia(s, tz=UY):
    """Fecha local (AAAA-MM-DD) o None."""
    s = (s or "").strip()
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        try:
            d = datetime.strptime(s, "%a, %d %b %Y %H:%M:%S %z")
        except ValueError:
            return None
    return (d.astimezone(tz) if d.tzinfo else d).date().isoformat()


def listado(xml):
    """[(enlace, titular, fecha)] de un sitemap de noticias o de un RSS."""
    sale = []
    for x in re.findall(r"<(?:url|item)>.*?</(?:url|item)>", xml, re.S):
        g = lambda *e: next((m[1] for t in e if (m := re.search(rf"<{t}[^>]*>(.*?)</{t}>", x, re.S))), "")
        sale.append((limpio(g("loc", "link")), limpio(g("news:title", "title")), dia(g("news:publication_date", "pubDate", "lastmod"))))
    return sale


def articulo(h):
    """(titular, fecha, texto) de la página de una noticia."""
    t = f = c = ""
    for x in re.findall(r"<script[^>]*ld\+json[^>]*>(.*?)</script>", h, re.S):
        try:
            d = json.loads(x, strict=False)
        except ValueError:
            continue
        for o in d if isinstance(d, list) else d.get("@graph", [d]):
            if isinstance(o, dict) and "Article" in str(o.get("@type")):
                t, f, c = o.get("headline") or t, o.get("datePublished") or f, o.get("articleBody") or c
    if len(c) < 200:
        m = re.search(r'<div class="cuerpo">(.*)', h, re.S) or re.search(r'<div class="contenido">(.*)', h, re.S) or re.search(r'<article class="notadetalle">(.*)', h, re.S) or re.search(r'<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>(.*)', h, re.S)
        if m:
            c = " ".join(re.findall(r"<p[^>]*>(.*?)</p>", m[1][:40000], re.S)) or m[1][:6000]
    return limpio(t), dia(f), limpio(c)


def listado_atom(xml):
    """[(enlace, titular, fecha, resumen)] de una lista Atom (Última Hora)."""
    sale = []
    for x in re.findall(r"<entry>.*?</entry>", xml, re.S):
        g = lambda t: limpio((re.search(rf"<{t}[^>]*>(.*?)</{t}>", x, re.S) or ["", ""])[1])
        sale.append((g("id"), g("title"), dia(g("published") or g("updated"), ZoneInfo("Europe/Madrid")), re.sub(r"\s*Seguir leyendo.*", "", g("content") or g("summary"))))
    return sale


# ---------- decidir ----------
def fecha_vieja(frase, publicado):
    """¿La frase habla de otro momento? («en marzo de 2024», «el 10 de julio»)"""
    p = datetime.fromisoformat(publicado)
    for d, m, a in re.findall(r"(?:(\d{1,2}) de )?\b(" + "|".join(MESES) + r")\b(?: (?:de|del) (\d{4}))?", frase):
        try:
            f = datetime(int(a or p.year), MESES[m], int(d or p.day if MESES[m] == p.month else d or 28))
        except ValueError:
            return True
        if f > p + timedelta(days=2):
            f = f.replace(year=f.year - 1)
        if p - f > timedelta(days=6):
            return True
    return bool(re.search(r"\b(hace (un|una|dos|tres|cuatro|varios|\d+) (mes|año)|el (mes|año) pasado)", frase, re.I))


def interesa(titulo):
    """Robos y violencia, o quejas de vecinos sobre seguridad (no sobre basura, tránsito o ruidos)."""
    return bool(DELITO.search(titulo) or QUEJA.search(titulo) and re.search(r"segurid", titulo, re.I))


def decidir(mapa, titulo, publicado, cuerpo):
    """Datos para el mapa, o (None, motivo por el que no se publica)."""
    if not interesa(titulo):
        return None, "no es de robos ni violencia"
    if FUERA.search(titulo):
        return None, "seguimiento, política u otro tema"
    frases = [titulo] + [f for f in re.split(r"(?<=[.;?!»”\"])\s+(?=[A-ZÁÉÍÓÚÑ¿«“\"])", re.sub(r"\b([A-Z]|Gral|Dr|Av|Avda|Cno|Cnel|Ing|esq)\.\s", r"\1 ", cuerpo)) if len(f) > 15][:14]
    inicio = " ".join(frases[:4])
    if OTRO_DEPTO.search(inicio) or EN_PARENTESIS.search(titulo):
        return None, "de otro departamento o país"
    if fecha_vieja(re.split(r"\b(?:donde|mismo|cuando|después)\b", titulo)[0], publicado) or fecha_vieja(re.split(r"\b(?:donde|mismo|después)\b", " ".join(frases[1:2]))[0], publicado):
        return None, "habla de otra fecha"
    zonas = mapa.zonas_en(" . ".join(frases[:5]))
    del_titulo = mapa.zonas_en(titulo)
    if del_titulo:
        zonas = del_titulo
    tipo = "queja" if QUEJA.search(titulo) else "suceso"
    capital = re.search(r"\bMontevideo\b", inicio)
    base = {"tipo": tipo, "fecha": publicado}
    # 1. ¿Un cruce de calles?
    for i, f in enumerate(frases[:10]):
        if OTRO_LUGAR.search(f) and i or fecha_vieja(re.split(r"\b(?:donde|mismo lugar)\b", f)[0], publicado) or OTRO_DEPTO.search(f):
            continue
        if not SITIO_DEL_HECHO.search(f):
            continue
        c = cruces(mapa, f)
        if not c:
            continue
        propias = mapa.zonas_en(f) or zonas
        if propias:
            c = [x for x in c if any(mapa.a_zona(z, x[0], x[1]) <= 700 for z in propias)]
        elif capital:
            c = [x for x in c if x[4] == "montevideo"]
        else:
            continue
        if not c or max(metros(c[0], x) for x in c) > 160:  # no cuadra con el barrio, o hay varios cruces posibles
            continue
        lat, lon = sum(x[0] for x in c) / len(c), sum(x[1] for x in c) / len(c)
        de = propias or [z for z in [mapa.zona_de(lat, lon)] if z]
        if not de:
            continue
        # Dentro de una casa o por una discusión: interesa como noticia de la zona, pero no señala la calle.
        if CASA.search(" ".join(frases[:4])) and tipo == "suceso":
            return {**base, "zonas": de}, "zona (dentro de una casa)"
        return {**base, "zonas": de, "lugar": f"{c[0][2]} y {c[0][3]}", "lat": round(lat, 5), "lon": round(lon, 5)}, "punto"
    # 2. Si no, ¿una zona del mapa?
    if not zonas:
        return None, "no dice dónde, o no es una zona del mapa"
    if len(zonas) > 2:
        return None, "nombra varios barrios"
    return {**base, "zonas": zonas}, "zona"


def parecidos(a, b):
    p, q = ({w for w in normal(x).split() if len(w) > 3} for x in (a, b))
    return len(p & q) / max(1, min(len(p), len(q)))


MUERTE = re.compile(r"asesin|homicid|\bmat(?:aron|ó|an)\b|\bmuert[oea]|\bmurió|falleci", re.I)


def mismo_homicidio(mapa, a, b):
    """El mismo homicidio aunque cada medio nombre un barrio: misma edad, un día de diferencia como mucho y barrios pegados."""
    edades = [re.findall(r"\b(\d{1,2}) años", n["titular"]) for n in (a, b)]
    if a["medio"] == b["medio"] or edades[0] != edades[1] or len(edades[0]) != 1 or not all(n["tipo"] == "suceso" and MUERTE.search(n["titular"]) for n in (a, b)):
        return False
    if len({bool(re.search(r"\b(?:mujer|una joven|una adolescente|niña)\b", n["titular"], re.I)) for n in (a, b)}) > 1:
        return False
    if abs((datetime.fromisoformat(a["fecha"]) - datetime.fromisoformat(b["fecha"])).days) > 1:
        return False
    if "lat" in a and "lat" in b:
        return metros((a["lat"], a["lon"]), (b["lat"], b["lon"])) < 1500
    if not all(z in mapa.zonas for n in (a, b) for z in n["zonas"]):
        return False
    return any(mapa.a_zona(q, y, x) < 500 for p in a["zonas"] for q in b["zonas"] for r in anillos(mapa.zonas[p]["geometry"]) for x, y in r)


def unir_homicidios(mapa, lista):
    """Una sola ficha por homicidio, con todos los barrios que nombran los medios."""
    sale = []
    for n in lista:
        v = next((v for v in sale if mismo_homicidio(mapa, v, n)), None)
        if not v:
            sale.append(n)
            continue
        if set(v["zonas"]) != set(n["zonas"]):
            v["barrio_dudoso"] = True
        v["zonas"] = [*v["zonas"], *(z for z in n["zonas"] if z not in v["zonas"])]
        ya = [v["medio"], *(o["medio"] for o in v.get("otros", []))]
        v["otros"] = (v.get("otros", []) + [o for o in ({k: n[k] for k in ("medio", "url", "fecha")}, *n.get("otros", [])) if o["medio"] not in ya])[:3]
        if "lat" in n and "lat" not in v:
            v.update({k: n[k] for k in ("lugar", "lat", "lon")})
    return sale


def anadir(lista, n):
    """Junta la misma noticia contada por varios medios. Se queda la primera y guarda los otros enlaces."""
    for v in lista:
        dias = abs((datetime.fromisoformat(v["fecha"]) - datetime.fromisoformat(n["fecha"])).days)
        cerca = "lat" in v and "lat" in n and metros((v["lat"], v["lon"]), (n["lat"], n["lon"])) < 150
        if v["url"] == n["url"]:
            return
        if (cerca and dias <= 6) or (dias <= 3 and set(v["zonas"]) & set(n["zonas"]) and not ("lat" in v and "lat" in n) and parecidos(v["titular"], n["titular"]) >= 0.5):
            if len(v.setdefault("otros", [])) < 3 and n["medio"] not in [v["medio"], *(o["medio"] for o in v["otros"])]:
                v["otros"].append({"medio": n["medio"], "url": n["url"], "fecha": n["fecha"]})
            if "lat" in n and "lat" not in v and v["tipo"] == n["tipo"]:
                v.update({k: n[k] for k in ("lugar", "lat", "lon", "zonas")})
            return
    lista.append(n)


def main():
    ahora = datetime.now(UY)
    hoy = ahora.date()
    antes = json.loads(SALIDA.read_text()) if SALIDA.exists() else {"noticias": [], "vistos": {}}
    vistos, fallos, cola = dict(antes.get("vistos", {})), [], []

    def leer(m):
        try:
            return m[0], listado(bajar(m[1])[0])
        except Exception as e:  # un medio caído no para a los demás
            print("No se pudo leer", m, repr(e)[:120])
            return m[0], None
    with ThreadPoolExecutor(4) as ex:
        for medio, l in ex.map(leer, MEDIOS):
            if not l:
                fallos.append(medio)
                continue
            for url, titulo, f in l:
                if f and url.startswith("https://") and (hoy - datetime.fromisoformat(f).date()).days <= DIAS_ATRAS and url not in vistos and url not in [c[1] for c in cola]:
                    if interesa(titulo) and not FUERA.search(titulo):
                        cola.append((medio, url, titulo, f))
    mapa, nuevas = Mapa(), 0
    lista = antes["noticias"]
    for medio, url, titulo, f in sorted(cola, key=lambda c: c[3])[:MAX_PAGINAS]:
        try:
            h, final = bajar(url)
        except Exception as e:
            print("No se pudo abrir", url, repr(e)[:120])
            continue
        time.sleep(0.5)
        _, _, cuerpo = articulo(h)
        vistos[url] = f
        d, motivo = decidir(mapa, titulo, f, cuerpo)
        print(f"{f} [{motivo}] {medio}: {titulo[:90]}" + (f" → {d.get('lugar') or ''} {d['zonas']}" if d else ""))
        if d:
            n = len(lista)
            anadir(lista, {"titular": titulo, "medio": medio, "url": final if final.startswith("https://") else url, **d})
            nuevas += len(lista) - n
    sitios = mallorca.Sitios(dentro)
    for medio, url_lista in mallorca.MEDIOS:
        try:
            l = listado_atom(bajar(url_lista)[0])
            if not l:
                raise ValueError("lista vacía")
        except Exception as e:
            print("No se pudo leer", medio, repr(e)[:120])
            fallos.append(medio)
            continue
        for url, titulo, f, resumen in l:
            if not f or not url.startswith("https://") or url in vistos or (hoy - datetime.fromisoformat(f).date()).days > DIAS_MALLORCA:
                continue
            vistos[url] = f
            d, motivo = mallorca.decidir(sitios, titulo, f, resumen)
            print(f"{f} [{motivo}] {medio}: {titulo[:90]}" + (f" → {d['zonas']}" if d else ""))
            if d:
                n = len(lista)
                anadir(lista, {"titular": titulo, "medio": medio, "url": url, **d})
                nuevas += len(lista) - n
    lista = unir_homicidios(mapa, lista)
    lista = sorted((n for n in lista if (hoy - datetime.fromisoformat(n["fecha"]).date()).days <= CADUCA[n["tipo"]]), key=lambda n: n["fecha"], reverse=True)
    vistos = {u: f for u, f in vistos.items() if (hoy - datetime.fromisoformat(f).date()).days <= DIAS_MALLORCA + 1}
    d = {"revisado": ahora.isoformat(timespec="minutes"), "fallos": sorted(set(fallos)), "noticias": lista, "vistos": vistos}
    # Sin novedades, la hora de revisión se apunta como mucho cada 6 horas, para no publicar la web sin motivo.
    igual = json.dumps(lista) == json.dumps(json.loads(SALIDA.read_text())["noticias"]) if SALIDA.exists() else False
    igual = igual and d["fallos"] == antes.get("fallos")
    if igual and ahora - datetime.fromisoformat(antes["revisado"]) < timedelta(hours=5, minutes=45):
        print("Sin novedades.")
        return
    SALIDA.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n")
    print(f"{nuevas} noticias nuevas; {len(lista)} en total, {sum('lat' in n for n in lista)} con punto. Fallos: {fallos or 'ninguno'}")


if __name__ == "__main__":
    main()
