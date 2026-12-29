# Vigía

Mapa de Montevideo y de la costa de Maldonado y Rocha para ir a pie. Dice qué zonas conviene rodear, por qué, y busca un camino que las evite.

- **Niveles:** opinión local revisada (`data/fuentes.json`) más denuncias oficiales. Las denuncias pueden subir un nivel, nunca bajarlo.
- **Buena fama (verde claro):** solo si una fuente con nombre y fecha habla bien de ese sitio en concreto y nada sube su nivel.
- **Sin alertas oficiales (azul):** lo bueno que se dice es del país o de la costa en general. No significa segura.
- **Denuncias altas en Montevideo:** los 15 barrios de 62 con más robos con violencia, en total o por km² (en este caso solo si están en la mitad con más casos). También los 15 con más tirones y atracos a peatones por km². La mitad con más robos con violencia (31 de 62) es como mínimo «Atención».
- **Noche:** si el 40 % o más de los tirones y atracos a gente a pie es entre las 20:00 y las 6:00, el barrio sube un nivel de noche.
- **Cerca de una zona:** a menos de 150 m se usa esa zona y se dice «junto a».
- **Costa:** las denuncias son por comisaría y cubren zonas muy grandes, así que se enseñan pero no cambian el nivel. Los límites de Maldonado Nuevo son un círculo aproximado.
- **Calles concretas:** `data/avisos.json`. Cada una lleva fecha, motivo y enlace, y caduca sola.
- **Sin datos no significa segura.**

## Pantallas

4 pestañas abajo (`js/app/pestanas.js`): Mapa, Explorar, Mi viaje y Más. La encendida sale de la pantalla que se ve. Lo que no necesita el mapa ocupa la pantalla entera; lo demás, la hoja de abajo. «Cómo te mueves» se guarda solo en el móvil. Lo propio de cada destino está en `js/tierras.js`.

## Estilo

Los colores, los 4 tamaños de letra, las 2 esquinas y los espacios (4, 8, 12, 16 y 24) están al principio de `css/app.css`; el resto los usa por su nombre. Las tonalidades del atardecer están en `CIELO` (`js/app/capas.js`) y las del mapa de fondo en `TONOS` (`js/mapa.js`). Cada nivel tiene color y dibujo (`[data-n]`), también dentro de su zona en el mapa. El rojo y el naranja son solo para avisos. La letra sigue el tamaño que la persona tiene puesto en el móvil.

## Búsqueda y caminos

Todo se calcula en el móvil (`js/rutas.js`) con el callejero de `data/red-*.json`: ni la posición ni el destino se envían a ningún servidor. El dibujo del mapa sí se descarga de OpenFreeMap. El camino que evita zonas «alarga» los metros según el nivel; por el borde de una zona cuenta la cuarta parte. No es una garantía: no sabe de obras, luz ni gente, y puede unir calles que se cruzan a distinta altura.

## Día y noche

`js/sol.js` calcula en el móvil la salida y la puesta del sol. La app cambia sola entre los avisos de día y los de noche. Si se elige una hora de salida, el nivel, el consejo, el camino, los buses y el taxi son los de esa hora (`aplicarHora` en `js/app/capas.js`).

## Sitios para visitar y mapa de fondo

- `data/sitios.json` sale de `herramientas/sitios.csv`, una lista elegida a mano. Las coordenadas son de Wikidata y las descripciones de Wikipedia o Wikiviajes, con enlace. Si no hay descripción, la app lo dice.
- `data/fotos.json` guarda qué fotos de Wikimedia Commons enseñar en cada sitio, con autor y licencia. Las imágenes no están en el repositorio: las carga el móvil al abrir un sitio. Lo crea `herramientas/construir_fotos.py`.
- `data/enlaces.json` se escribe a mano: webs oficiales de museos y empresas de bus, con precio y horario solo si salen en su web, y la fecha en que se miraron (`revisado`).
- El fondo es [OpenFreeMap](https://openfreemap.org), sin clave, dibujado con MapLibre GL dentro de Leaflet. Si no carga, se usa OpenStreetMap.
- «Capas» quita del mapa avisos, sitios, comercios o comisarías y filtra las zonas por color. También cambia entre día y noche y enseña qué significa cada color. Aun así, los caminos y los avisos siguen contando todo.

## Transporte

`js/transporte.js` busca buses directos en los horarios oficiales guardados en la app. No es en tiempo real ni hace transbordos.

- **Montevideo:** `data/buses-montevideo.json`, horarios por parada de la Intendencia.
- **Entre ciudades:** `data/buses-largos.json`, servicios de larga distancia de la Dirección Nacional de Transporte. Cada viaje lleva sus fechas de validez.
- **La ficha de un sitio** (horario, teléfono, web, redes, dirección) sale de archivos de la app: `data/fichas-*.json` (OpenStreetMap, una vez al mes con `fichas.yml`) y `data/contacto-*.json` (Overture Maps, con `construir_locales.py`). Al abrirla no se pide nada a nadie.
- **Uber y Google Maps** reciben la salida y el destino solo si se toca su botón.

## Antes de publicar

`python3 herramientas/poner_version.py` pone un número de versión a los archivos de la página. Sin eso, un móvil puede mezclar archivos nuevos con otros guardados y fallar.

`node herramientas/pruebas/probar.cjs` pasa las pruebas automáticas con un móvil simulado, en Uruguay y en Mallorca: niveles de día y de noche, hora de salida, caminos que evitan zonas, buses de noche, emergencias, borrar los datos, compartir un viaje, uso sin conexión, reintentos, escribir sin que se borre, GPS, chat y tiendas de cada móvil. Necesita Node y Playwright. Tarda un minuto. Si algo falla, no se publica.

## Regenerar los datos

1. `python3 herramientas/construir_datos.py DENUNCIAS.csv BARRIOS.shp LOCALIDADES.shp`
2. `python3 herramientas/construir_red.py CARPETA_EJES CARPETA_DIRECCIONES`
3. `python3 herramientas/construir_buses.py PASADAS.csv PARADAS.shp DESTINOS.shp LARGA_DISTANCIA.csv LOCALIDADES.shp FECHA`
4. `python3 herramientas/construir_sitios.py WIKIDATA.json`

Fuentes: Ministerio del Interior de Uruguay (delitos denunciados), INE (límites, 2011), IDEUy (calles y números), Intendencia de Montevideo y Dirección Nacional de Transporte (horarios de buses), Wikiviajes y Wikipedia (lugares, CC BY-SA), Wikidata (CC0), OpenFreeMap, OpenMapTiles y OpenStreetMap (mapa de fondo). Usa [Leaflet](https://leafletjs.com), [MapLibre GL](https://maplibre.org) y la letra [Gabarito](https://github.com/naipefoundry/gabarito) (OFL).

## Icono y uso sin conexión

- `manifest.webmanifest` e `img/icono-*.png`: icono en la pantalla de inicio del móvil.
- `sw.js` guarda la app entera (página, código y datos) en el móvil. Cada versión se guarda completa y comprobada con su huella, o no se guarda. La lista la escribe `herramientas/poner_version.py`, que hay que ejecutar **antes de cada publicación**. Los avisos (`data/avisos.json`) se piden siempre a internet y, si no hay, se usan los últimos guardados.
- `js/mapa.js` guarda el dibujo del mapa por zonas cuando el usuario pulsa «Guardar». Lo descarga el propio móvil desde OpenFreeMap, dentro de [sus límites](https://openfreemap.org/tos/): 3.000 cuadros, 50 MB y 4 peticiones a la vez por descarga. Los cuadros de cada zona están en `data/mapa.json` (`herramientas/construir_mapa.py`).

## Precios

En `data/enlaces.json` los precios van en pesos uruguayos entre llaves, por ejemplo `{400}`. La app añade el equivalente aproximado en dólares y euros con el cambio diario de [Exchange Rate API](https://www.exchangerate-api.com). Si no hay cambio, muestra solo los pesos.

## Noticias automáticas

- `.github/workflows/noticias.yml` ejecuta `herramientas/noticias.py` cada hora en GitHub y publica `data/noticias.json` si hay novedades.
- Lee las listas que publican seis medios para programas (sitemap de noticias o RSS). Son reglas fijas, sin inteligencia artificial. Guarda solo titular, medio, fecha y enlace.
- Pone un punto en el mapa si la noticia nombra un cruce que existe en el callejero y cuadra con el barrio. Si solo nombra una zona, sale en la ficha de la zona. Ante la duda, no publica. No cambia el color de las zonas.
- Una queja caduca a los 90 días y un suceso a los 30. Los avisos revisados a mano siguen en `data/avisos.json` y tienen preferencia.
- `herramientas/calles_numeradas.json`: números de las calles de la península de Punta del Este (OpenStreetMap).
- `data/noticias.json` cambia solo, así que no entra en la versión de `sw.js`. Antes de editar el repositorio hay que traer los cambios (`git pull --rebase`).

## Avisos en el móvil

- La app pide al móvil una dirección de avisos (Web Push) y la guarda, con las zonas elegidas, en un servicio pequeño en Netlify: `avisos/`.
- `movil.mjs` apunta, borra y prueba un móvil. `avisar.mjs` mira `data/noticias.json` dos veces por hora y avisa de las noticias nuevas.
- Las claves de firma se crean solas la primera vez y se quedan en el almacén privado de Netlify. No hay secretos en el código.
- El servicio no se publica solo al subir cambios aquí: hay que publicarlo desde la carpeta `avisos/`.
- «Aviso al llegar a una zona» solo explica cómo preparar la app Atajos del iPhone; la web no puede vigilar la ubicación estando cerrada.

## Guía del principio

`js/recorrido.js` enseña la app la primera vez, en 6 pasos, y se repite desde «Más». Al acabar abre «Déjalo listo», con 4 cosas opcionales (`js/app/pestanas.js`). En el móvil se guarda en `recorrido` qué versión se ha visto: al rehacer la guía se sube `VERSION` y se reescribe `NUEVO`, que es lo que ve una sola vez quien ya vio la anterior. Si se añade o se quita un botón importante, hay que revisar los pasos.

## Si pasa algo

- El botón de emergencias llama al número del país donde está la persona. Si la app no sabe dónde está, enseña los dos (911 en Uruguay, 112 en Mallorca).
- «Comisaría más cercana» usa `data/comisarias.json`, que crea `herramientas/construir_comisarias.py` con las listas del Ministerio del Interior. Si falta la dirección o el horario, la app lo dice.
- «Cuánto se tarda» calcula el coche en el móvil con `data/carreteras-*.json` (carreteras de OpenStreetMap, `herramientas/construir_carreteras.py`): son tiempos aproximados, sin tráfico. El taxi usa `data/taxi.json`, con las tarifas oficiales de Uruguay (por departamento) y de Mallorca (interurbana), su fecha y su enlace. Cuando salga una tarifa nueva, se cambia en `herramientas/construir_taxi.py`.
- «Me han robado» es una guía fija en `js/app/emergencias.js` (`vistaRobo`), con sus fuentes. Se abre directamente con `#robo`, y la lista de comisarías con `#comisaria`.
- Las comisarías salen también en el mapa (se ocultan en «Capas»). Las marcadas con `sin` no se dibujan, porque no se sabe dónde están.

## Preguntar (chat con Claude)

- `js/chat.js` pinta el chat; `avisos/netlify/functions/chat.mjs` pasa la conversación a Claude Haiku con la IA que incluye Netlify. No hay ninguna clave en el código.
- El modelo no contesta de memoria sobre zonas, rutas, horarios, locales, noticias ni comisarías: se lo pide a la app (`herramientas` en `js/app/consultas.js`), que responde con sus datos, sin coordenadas y con las distancias desde la persona redondeadas a 500 m.
- Las normas del chat están en `avisos/lib/guion.mjs`.
- **Tope de gasto** en `avisos/lib/gasto.mjs`: 0,05 $ al día y 0,40 $ cada 31 días (unos 72 de los 300 créditos mensuales del plan gratis de Netlify). Si se gastaran los 300, Netlify pararía también los avisos.
- No se guarda ni se registra lo que se pregunta. En el móvil, la conversación se pierde al cerrar la app.
