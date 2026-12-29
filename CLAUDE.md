# Vigía

Web app (HTML, CSS y JavaScript sin compilar) en GitHub Pages, desde la rama `main`. El nombre del repositorio no se cambia: rompería los avisos y el icono de los móviles.

## Privacidad (norma fija)

El repositorio y la web son públicos.

- No escribir nunca, en archivos, ejemplos, pruebas ni commits: dónde se aloja nadie, fechas de viaje, vuelos, nombres de familiares o de la pareja, ni correos.
- No poner en los commits el enlace a la sesión de Claude.
- Antes de cada publicación, buscar esos datos en los cambios y avisar si aparece alguno.
- Al chat no va nunca el punto exacto: lo que se mide desde la persona se redondea a 500 m (`lejosDe` en `js/app/consultas.js`).
- Lo que guarda cada persona (búsquedas, sitios, estancia) se queda solo en su móvil: ni en el código, ni en la URL, ni en el servicio de avisos.
  - Única excepción: el enlace de «Compartir el itinerario», que la persona crea y envía a propósito. El itinerario va detrás de `#` (no llega a ningún servidor), sin fechas si no se marcan, nunca con la estancia, y se quita de la dirección al abrirlo.

## Datos

- No inventar nada. Si no hay información de un sitio, pone «sin datos», nunca «segura».
- Cada noticia lleva fecha y enlace. Cada nivel de zona, sus fuentes.
- Las denuncias oficiales pueden subir un nivel, nunca bajarlo.
- Nunca decir «ruta segura».
- Al describir un barrio, no atribuir los problemas a ningún grupo de personas.

## Antes de publicar

1. `git pull --rebase` (un robot hace commits de noticias cada hora).
2. `python3 -B herramientas/poner_version.py`
3. `node herramientas/pruebas/probar.cjs` (un minuto; móvil simulado, con Uruguay y con Mallorca). Si algo falla, no se publica. Decir siempre el resultado.
4. Al añadir o cambiar algo importante, añadir su prueba en `herramientas/pruebas/`, con datos inventados.

## Netlify

Plan gratis: 300 créditos al mes, y cada publicación gasta 15. Publicar allí solo cuando cambie `avisos/`, y juntar los cambios en una sola vez.
