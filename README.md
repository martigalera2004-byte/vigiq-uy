# Vigía

Mapa de Montevideo y de la costa de Maldonado y Rocha para ir a pie. Dice qué zonas conviene rodear, por qué, y busca un camino que las evite.

- **Niveles:** opinión local revisada (`data/fuentes.json`) más denuncias oficiales. Las denuncias pueden subir un nivel, nunca bajarlo.
- **Buena fama (verde claro):** solo si una fuente con nombre y fecha habla bien de la zona y nada sube su nivel.
- **Denuncias altas en Montevideo:** los 15 barrios de 62 con más robos con violencia, en total o por km² (en este caso solo si están en la mitad con más casos). También los 15 con más tirones y atracos a peatones por km².
- **Costa:** las denuncias son por comisaría y cubren zonas muy grandes, así que se enseñan pero no cambian el nivel. Los límites de Maldonado Nuevo son un círculo aproximado.
- **Calles concretas:** `data/avisos.json`. Cada una lleva fecha, motivo y enlace, y caduca sola.
- **Sin datos no significa segura.**

## Búsqueda y caminos

Todo se calcula en el móvil (`js/rutas.js`) con el callejero de `data/red-*.json`: ni la posición ni el destino se envían a ningún servidor. El dibujo del mapa sí se descarga de OpenStreetMap. El camino que evita zonas «alarga» los metros según el nivel; por el borde de una zona cuenta la cuarta parte. No es una garantía: no sabe de obras, luz ni gente, y puede unir calles que se cruzan a distinta altura.

## Regenerar los datos

1. `python3 herramientas/construir_datos.py DENUNCIAS.csv BARRIOS.shp LOCALIDADES.shp`
2. `python3 herramientas/construir_red.py CARPETA_EJES CARPETA_DIRECCIONES`

Fuentes: Ministerio del Interior de Uruguay (delitos denunciados), INE (límites, 2011), IDEUy (calles y números), Wikiviajes (lugares, CC BY-SA), OpenStreetMap (mapa de fondo). Usa [Leaflet](https://leafletjs.com) y la letra [Gabarito](https://github.com/naipefoundry/gabarito) (OFL).
