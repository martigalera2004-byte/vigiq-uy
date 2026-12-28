"""Crea data/comisarias.json. Uso:  python3 herramientas/construir_comisarias.py

Direcciones, teléfonos y horarios: listas del Ministerio del Interior (consultadas el 28/12/2026).
Situación en el mapa: OpenStreetMap, y Wikidata para las que quedan fuera del mapa guardado. Las de Montevideo se han comparado
con la calle de la dirección oficial. Lo que no sale en una fuente oficial no se pone; si falta la situación, se dice en la app.
"""
import json
from pathlib import Path

B = "https://www.gub.uy/ministerio-interior/"
S = B + "tramites-y-servicios/servicios/"
FUENTES = {
    "m": S + "dependencias-jefatura-policia-montevideo",
    "d": S + "dependencias-jefatura-maldonado",
    "r": S + "dependencias-jefatura-policia-rocha",
    "t": B + "comunicacion/noticias/policia-rocha-informa-sus-telefonos-contacto",
}
# nombre, dirección oficial, teléfono, latitud, longitud, fuente, abierta 24 horas según la fuente, nota
L = [
    ("Seccional 1ª", "25 de Mayo 238", "20302402", -34.907653, -56.210867, "m", 1),
    ("Seccional 2ª", "Zelmar Michelini 1176", "20302302", -34.90914, -56.189725, "m", 1),
    ("Seccional 3ª", "Paysandú 1230", "20302303", -34.902092, -56.189951, "m", 1),
    ("Seccional 4ª", "Miguelete 1973", "20302304", -34.893178, -56.177022, "m", 1),
    ("Seccional 5ª", "Dr. Joaquín de Salterain 1221", "20302305", -34.906703, -56.169909, "m", 1),
    ("Seccional 6ª", "Av. Agraciada 2473", "20302306", -34.886516, -56.191608, "m", 1),
    ("Seccional 7ª", "Félix Olmedo 3670", "20302307", -34.864362, -56.208817, "m", 1),
    ("Seccional 8ª", "Av. Millán 4491", "20302308", -34.84251, -56.208469, "m", 1),
    ("Seccional 9ª", "Luis Sambucetti 2687", "20302309", -34.890824, -56.15815, "m", 1),
    ("Seccional 10ª", "Gabriel Pereira 3020", "20302310", -34.907085, -56.150174, "m", 1),
    ("Seccional 11ª", "Velsen 4575", "20302311", -34.893402, -56.110992, "m", 1),
    ("Seccional 12ª", "Av. Millán 3946", "20302312", -34.854625, -56.19678, "m", 1),
    ("Seccional 13ª", "Bulevar General Artigas 3145", "20302313", -34.869626, -56.171631, "m", 1),
    ("Seccional 14ª", "Av. Italia 5569", "20302314", -34.883242, -56.091278, "m", 1),
    ("Seccional 15ª", "8 de Octubre 3720", "20302315", -34.875611, -56.14121, "m", 1),
    ("Seccional 16ª", "Carreras Nacionales 3407", "20302316", -34.850778, -56.143822, "m", 1),
    ("Seccional 17ª", "Aparicio Saravia, esquina pasaje 322", "20302317", -34.83639, -56.172736, "m", 1),
    ("Seccional 18ª", "Ing. Castiglioni 7905", "20302318", -34.800603, -56.087056, "m", 1),
    ("Seccional 19ª", "Av. Carlos María Ramírez 181", "20302319", -34.857006, -56.224707, "m", 1),
    ("Seccional 20ª", "Av. Luis Batlle Berres 150", "20302320", -34.788898, -56.353512, "m", 1),
    ("Seccional 21ª", "Albérico Passadore 1937", "20302321", -34.80469, -56.221617, "m", 1),
    ("Seccional 22ª", "Camino Melilla 6347", "20302322", -34.798951, -56.25685, "m", 1),
    ("Seccional 23ª", "Av. Luis Batlle Berres 6527", "20302323", -34.837072, -56.270165, "m", 1),
    ("Seccional 24ª", "Prusia 1895", "20302324", -34.88726, -56.253052, "m", 1),
    ("Seccional 25ª", "Camino Maldonado, esquina Susana Pintos", "20302325", -34.837204, -56.11604, "m", 1),
    ("Seccional 1ª de Maldonado", "25 de Mayo 775", "20305191", -34.909241, -54.958407, "d", 1),
    ("Seccional 2ª, San Carlos", "18 de Julio 802", "20305228", -34.792779, -54.915414, "d", 1),
    ("Seccional 3ª, Pan de Azúcar", "Washington Quintela 611", "44349014", -34.777711, -55.226621, "d", 1),
    ("Seccional 5ª, Balneario Solís", "Artigas y Alción", "44381077", -34.795638, -55.379768, "d", 1),
    ("Seccional 6ª, Maldonado Nuevo", "", "42240968", -34.894938, -54.939902, "d", 1),
    ("Seccional 10ª, Punta del Este", "2 de Febrero y Mareantes", "20305221", -34.964999, -54.950926, "d", 1),
    ("Seccional 11ª, Piriápolis", "Simón del Pino y Reconquista", "20305242", -34.860466, -55.277903, "d", 1),
    ("Seccional 12ª, La Barra", "Juan Pedro López y Humberto Pereira", "20305255", -34.911304, -54.864526, "d", 1),
    ("Seccional 13ª, José Ignacio", "Los Teros y Las Golondrinas", "44862021", -34.845803, -54.637021, "d", 1),
    ("Subcomisaría Solanas", "Ruta 10, km 27", "42578583", -34.885068, -55.040635, "d", 1),
    ("Subcomisaría Cerro Pelado", "Cerro del Toro y Cuchilla India Muerta", "42250950", -34.882151, -54.975817, "d", 1),
    ("Seccional 1ª de Rocha", "Rincón 89", "20305400", -34.480183, -54.337787, "r", 1),
    ("Seccional 2ª, La Coronilla", "Leopoldo Fernández s/n", "44762955", -33.896176, -53.517903, "r", 1),
    ("Seccional 4ª, Castillos", "", "44758785", -34.198231, -53.85387, "t", 0),
    ("Seccional 5ª, Chuy", "", "20305424", -33.693256, -53.446193, "t", 0),
    ("Seccional 11ª, La Paloma", "", "20305420", -34.65764, -54.159465, "t", 0),
    ("Seccional 12ª, Rocha", "", "20305463", -34.476012, -54.316641, "t", 0),
    ("Subcomisaría Punta del Diablo", "", "44772072", -34.04641, -53.539038, "t", 0),
    ("Subcomisaría La Pedrera", "", "44792030", -34.591804, -54.124779, "t", 0, "El mapa marca dos puestos de policía en La Pedrera. Llama antes para saber a cuál ir."),
    ("Guardia Republicana, Aguas Dulces", "", "44752081", -34.275296, -53.782303, "t", 0),
    ("Destacamento La Esmeralda", "", "44705512", -34.1586, -53.6909, "t", 0, "sin"),
    ("Destacamento Barra de Valizas", "", "44754056", -34.3378, -53.7935, "t", 0, "sin"),
]
sale = []
for n, d, t, la, lo, f, h, *x in L:
    c = {"n": n, "t": t, "lat": la, "lon": lo, "f": f}
    if d: c["d"] = d
    if h: c["h"] = 1
    if x and x[0] == "sin": c["sin"] = 1  # no se sabe dónde está: la situación es el centro del pueblo
    elif x: c["x"] = x[0]
    sale.append(c)
Path(__file__).resolve().parent.parent.joinpath("data/comisarias.json").write_text(json.dumps({"consultado": "2026-12-28", "fuentes": FUENTES, "lista": sale}, ensure_ascii=False, separators=(",", ":")))
print(len(sale), "comisarías")
