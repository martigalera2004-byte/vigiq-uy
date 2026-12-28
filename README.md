# Vigía

Mapa de Montevideo para ir a pie. Muestra tu posición y el nivel de aviso de cada barrio, con sus fuentes.

- **Niveles:** opinión local revisada (`data/fuentes.json`) más denuncias oficiales. Las denuncias pueden subir un nivel, nunca bajarlo.
- **Denuncias altas:** los 15 barrios de 62 con más robos con violencia, en total o por km² (en este caso solo si están en la mitad con más casos). También los 15 con más tirones y atracos a peatones por km².
- **Calles concretas:** `data/avisos.json`. Cada una lleva fecha, motivo y enlace, y caduca sola.
- **Sin datos no significa segura.**

Los datos se regeneran con `herramientas/construir_datos.py`.

Fuentes: Ministerio del Interior de Uruguay (delitos denunciados), INE (límites de barrios, 2011), IDEUy (callejero), OpenStreetMap (mapa de fondo). Usa [Leaflet](https://leafletjs.com).
