"""Restaurantes, bares, súper, farmacias… a partir de Overture Maps (lugares de Meta, Microsoft, Foursquare y otros).

Uso:  python3 -I herramientas/construir_locales.py CARPETA
  CARPETA  {mallorca,montevideo,maldonado,rocha}-place.parquet, recortados de overturemaps.org
Escribe data/locales-{mallorca,uruguay}.json: {fuente, version, tipos: [nombre], l: [[categoría, nombre, lat·1e5, lon·1e5, tipo o -1, teléfono o 0], …]}
Y data/contacto-{mallorca,uruguay}.json, en el mismo orden que «l»: 0 o [dirección o 0, web o 0, Facebook o 0]. Va aparte porque solo hace falta al abrir una ficha.
No hay horarios ni opiniones en estos datos: la app no los inventa. Los horarios que haya salen de construir_fichas.py.
"""
import json, re, sys
from pathlib import Path
import pyarrow.parquet as pq
import shapely

RAIZ = Path(__file__).resolve().parent.parent
CATS = ["comer", "cafe", "bar", "super", "farmacia", "dinero", "gasolina", "hospital", "cambio"]
BASICA = {"restaurant": 0, "casual_eatery": 0, "fast_food_restaurant": 0, "cafe": 1, "coffee_shop": 1, "bar": 2, "grocery_store": 3, "convenience_store": 3, "food_and_beverage_store": 3,
          "pharmacy_and_drug_store": 4, "atm": 5, "bank_or_credit_union": 5, "gas_station": 6, "hospital": 7}
SOLO = {3: {"grocery_store", "convenience_store", "organic_grocery_store", "supermarket", "produce_store", "food_and_beverage_store"}, 4: {"pharmacy", "drugstore"}}
MAL_PUESTAS = {"Gales Servicios Financieros Ciudad Vieja"}  # su dirección es Rincón 453, pero el punto cae a más de un kilómetro; la de Rincón ya está
FUERA = {"internet_cafe", "animal_cafe", "truck_gas_station", "coffee_roastery"}
TIPOS = {"tapas_bar": "Tapas", "spanish_restaurant": "Cocina española", "mediterranean_restaurant": "Mediterráneo", "pizza_restaurant": "Pizza", "bakery": "Panadería", "italian_restaurant": "Italiano", "ice_cream_shop": "Heladería",
         "fast_food_restaurant": "Comida rápida", "burger_restaurant": "Hamburguesas", "bar_and_grill_restaurant": "Parrilla", "barbecue_restaurant": "Parrilla", "steakhouse": "Carnes", "cafeteria": "Cafetería", "chinese_restaurant": "Chino", "indian_restaurant": "Indio",
         "sushi_restaurant": "Sushi", "japanese_restaurant": "Japonés", "sandwich_shop": "Bocadillos", "dessert_shop": "Dulces", "delicatessen": "Para llevar", "seafood_restaurant": "Pescado y marisco", "vegetarian_restaurant": "Vegetariano", "vegan_restaurant": "Vegano",
         "breakfast_and_brunch_restaurant": "Desayunos y brunch", "mexican_restaurant": "Mexicano", "thai_restaurant": "Tailandés", "asian_restaurant": "Asiático", "kebab_shop": "Kebab", "doner_kebab": "Kebab", "chicken_restaurant": "Pollo", "argentine_restaurant": "Argentino",
         "pub": "Pub", "cocktail_bar": "Cócteles", "wine_bar": "Vinos", "sports_bar": "Bar deportivo", "beer_bar": "Cervecería", "irish_pub": "Pub irlandés", "beach_bar": "Bar de playa", "hotel_bar": "Bar de hotel",
         "produce_store": "Frutería", "convenience_store": "Tienda pequeña", "organic_grocery_store": "Ecológico", "atm": "Cajero", "bank": "Banco", "bank_or_credit_union": "Banco"}
# Casas de cambio: por el nombre, porque la categoría falla mucho (hay cajeros de bitcoin y puntos de pago metidos). Un Redpagos, un Abitab o un Western Union a secas no cuentan: no consta que cambien moneda.
CAMBIO = re.compile(r"\bcambio\s+(?!de\b)\w|\b(varlix|indumex|cambilex|nixus|brimar|finacam|aeromar|casa cambiaria|gales servicios)\b|^gales$", re.I)
CAMBIO_ES = re.compile(r"\b(eurochange|casa de cambio|money exchange|currency exchange)\b", re.I)
MINIMO = {"mallorca": .77}
CAJA = {"mallorca": (2.25, 39.2, 3.55, 40)}


def contacto(x):
    a = (x["addresses"] or [{}])[0]
    d = " ".join((a.get("freeform") or "").split())
    d = ", ".join(dict.fromkeys(t for t in (d, a.get("locality") or "") if t)) if d and len(d) <= 90 else 0
    bien = lambda u, n=160: u if u and re.fullmatch(r"https?://[^\s<>\"'\\\\]{4,%d}" % n, u) and "." in u.split("/")[2] else 0
    w = next((u for u in map(bien, x["websites"] or []) if u), 0)
    w = re.sub(r"[?&](utm_|igsh|fbclid|gclid|y_source).*$", "", w) if w else 0
    f = next((u for u in map(bien, x["socials"] or []) if u and "facebook.com/" in u), 0)
    return [d, w, f.split("facebook.com/")[1].strip("/") if f else 0] if d or w or f else 0


def casa(n):
    n = re.sub(r"^redpagos\s+|\s+redpagos?$|\s*,\s*montevideo$", "", n, flags=re.I)
    n = re.split(r"\s+[|]\s+|\s+-\s+Compro", n)[0].replace("Matríz", "Matriz")
    return re.sub(r"\b[A-Z]{5,}\b", lambda m: m[0].title(), n)


def clave(n):
    return next((w for w in re.findall(r"\w+", n.lower()) if w not in ("cambio", "casa", "de", "servicios")), n)


def main(carpeta):
    for tierra, regiones in (("mallorca", ["mallorca"]), ("uruguay", ["montevideo", "maldonado", "rocha"])):
        tipos, l, vistos, casas = {}, [], set(), []
        for r in regiones:
            for x in pq.read_table(carpeta / f"{r}-place.parquet", columns=["geometry", "names", "basic_category", "taxonomy", "operating_status", "confidence", "phones", "websites", "socials", "addresses"]).to_pylist():
                c, t, n = BASICA.get(x["basic_category"]), (x["taxonomy"] or {}).get("primary"), " ".join(((x["names"] or {}).get("primary") or "").split())
                es = x["basic_category"] in ("financial_service", "bank_or_credit_union") or t in ("currency_exchange", "accountant", "financial_advising")
                if es and (CAMBIO_ES if r == "mallorca" else CAMBIO).search(n):
                    if n not in MAL_PUESTAS and x["operating_status"] in (None, "open") and x["confidence"] >= (.77 if r == "mallorca" else .4):
                        casas.append((x["confidence"], casa(n), *reversed(shapely.from_wkb(x["geometry"]).coords[0]), re.sub(r"[^\d+]", "", (x["phones"] or [""])[0]) or 0, contacto(x)))
                    continue
                c = 1 if t in ("bakery", "cafeteria", "ice_cream_shop") else c
                if c is None or not n or len(n) > 70 or x["operating_status"] not in (None, "open") or x["confidence"] < MINIMO.get(r, .6) or t in FUERA or (c in SOLO and t not in SOLO[c]):
                    continue
                lo, la = shapely.from_wkb(x["geometry"]).coords[0]
                a, b = CAJA.get(r), (lo, la)
                if a and not (a[0] <= lo <= a[2] and a[1] <= la <= a[3]):
                    continue
                k = (c, re.sub(r"\W+", "", n.lower()), round(la, 3), round(lo, 3))
                if k in vistos:
                    continue
                vistos.add(k)
                nombre = TIPOS.get(t)
                tel = re.sub(r"[^\d+]", "", (x["phones"] or [""])[0]) or 0
                l.append([c, n, round(la * 1e5), round(lo * 1e5), tipos.setdefault(nombre, len(tipos)) if nombre else -1, tel, contacto(x)])
        # La misma casa sale varias veces, con nombres parecidos: se queda la ficha más segura, y el teléfono de la que lo tenga.
        puestas = []
        for f, n, la, lo, tel, con in sorted(casas, key=lambda x: (-x[0], x[1])):
            m = next((y for y in puestas if abs(y[2] - la) < .0008 and abs(y[3] - lo) < .001 and ((tel and tel == y[5]) or clave(n) == clave(y[1]))), None)
            if m:
                m[5], m[6] = m[5] or tel, m[6] or con
            else:
                puestas.append([8, n, la, lo, -1, tel, con])
        l += [[c, n, round(la * 1e5), round(lo * 1e5), t, tel, con] for c, n, la, lo, t, tel, con in puestas]
        l.sort(key=lambda x: x[:4])
        mas = RAIZ / f"data/contacto-{tierra}.json"
        mas.write_text(json.dumps([x.pop() for x in l], ensure_ascii=False, separators=(",", ":")))
        p = RAIZ / f"data/locales-{tierra}.json"
        p.write_text(json.dumps({"fuente": "Overture Maps", "version": "2026-12-16", "cats": CATS, "tipos": list(tipos), "l": l}, ensure_ascii=False, separators=(",", ":")))
        print(p.name, p.stat().st_size // 1024, "KB", len(l), [sum(x[0] == i for x in l) for i in range(len(CATS))])


main(Path(sys.argv[1]))
