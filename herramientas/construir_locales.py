"""Restaurantes, bares, súper, farmacias… a partir de Overture Maps (lugares de Meta, Microsoft, Foursquare y otros).

Uso:  python3 -I herramientas/construir_locales.py CARPETA
  CARPETA  {mallorca,montevideo,maldonado,rocha}-place.parquet, recortados de overturemaps.org
Escribe data/locales-{mallorca,uruguay}.json: {fuente, version, tipos: [nombre], l: [[categoría, nombre, lat·1e5, lon·1e5, tipo o -1, teléfono o 0], …]}
No hay horarios ni opiniones en estos datos: la app no los inventa y enlaza a Google Maps.
"""
import json, re, sys
from pathlib import Path
import pyarrow.parquet as pq
import shapely

RAIZ = Path(__file__).resolve().parent.parent
CATS = ["comer", "cafe", "bar", "super", "farmacia", "dinero", "gasolina", "hospital"]
BASICA = {"restaurant": 0, "casual_eatery": 0, "fast_food_restaurant": 0, "cafe": 1, "coffee_shop": 1, "bar": 2, "grocery_store": 3, "convenience_store": 3, "food_and_beverage_store": 3,
          "pharmacy_and_drug_store": 4, "atm": 5, "bank_or_credit_union": 5, "gas_station": 6, "hospital": 7}
SOLO = {3: {"grocery_store", "convenience_store", "organic_grocery_store", "supermarket", "produce_store", "food_and_beverage_store"}, 4: {"pharmacy", "drugstore"}}
FUERA = {"internet_cafe", "animal_cafe", "truck_gas_station", "coffee_roastery"}
TIPOS = {"tapas_bar": "Tapas", "spanish_restaurant": "Cocina española", "mediterranean_restaurant": "Mediterráneo", "pizza_restaurant": "Pizza", "bakery": "Panadería", "italian_restaurant": "Italiano", "ice_cream_shop": "Heladería",
         "fast_food_restaurant": "Comida rápida", "burger_restaurant": "Hamburguesas", "bar_and_grill_restaurant": "Parrilla", "barbecue_restaurant": "Parrilla", "steakhouse": "Carnes", "cafeteria": "Cafetería", "chinese_restaurant": "Chino", "indian_restaurant": "Indio",
         "sushi_restaurant": "Sushi", "japanese_restaurant": "Japonés", "sandwich_shop": "Bocadillos", "dessert_shop": "Dulces", "delicatessen": "Para llevar", "seafood_restaurant": "Pescado y marisco", "vegetarian_restaurant": "Vegetariano", "vegan_restaurant": "Vegano",
         "breakfast_and_brunch_restaurant": "Desayunos y brunch", "mexican_restaurant": "Mexicano", "thai_restaurant": "Tailandés", "asian_restaurant": "Asiático", "kebab_shop": "Kebab", "doner_kebab": "Kebab", "chicken_restaurant": "Pollo", "argentine_restaurant": "Argentino",
         "pub": "Pub", "cocktail_bar": "Cócteles", "wine_bar": "Vinos", "sports_bar": "Bar deportivo", "beer_bar": "Cervecería", "irish_pub": "Pub irlandés", "beach_bar": "Bar de playa", "hotel_bar": "Bar de hotel",
         "produce_store": "Frutería", "convenience_store": "Tienda pequeña", "organic_grocery_store": "Ecológico", "atm": "Cajero", "bank": "Banco", "bank_or_credit_union": "Banco"}
MINIMO = {"mallorca": .77}
CAJA = {"mallorca": (2.25, 39.2, 3.55, 40)}


def main(carpeta):
    for tierra, regiones in (("mallorca", ["mallorca"]), ("uruguay", ["montevideo", "maldonado", "rocha"])):
        tipos, l, vistos = {}, [], set()
        for r in regiones:
            for x in pq.read_table(carpeta / f"{r}-place.parquet", columns=["geometry", "names", "basic_category", "taxonomy", "operating_status", "confidence", "phones"]).to_pylist():
                c, t, n = BASICA.get(x["basic_category"]), (x["taxonomy"] or {}).get("primary"), " ".join(((x["names"] or {}).get("primary") or "").split())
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
                l.append([c, n, round(la * 1e5), round(lo * 1e5), tipos.setdefault(nombre, len(tipos)) if nombre else -1, tel])
        l.sort()
        p = RAIZ / f"data/locales-{tierra}.json"
        p.write_text(json.dumps({"fuente": "Overture Maps", "version": "2026-12-16", "cats": CATS, "tipos": list(tipos), "l": l}, ensure_ascii=False, separators=(",", ":")))
        print(p.name, p.stat().st_size // 1024, "KB", len(l), [sum(x[0] == i for x in l) for i in range(8)])


main(Path(sys.argv[1]))
