// Un destino = una entrada aquí más sus archivos en data/. Todo lo que cambia de un sitio a otro está en esta lista: moneda, emergencias, taxis, transporte, fuentes y textos.
// La app elige sola según dónde miras o dónde estás, y en «Más» se puede elegir a mano.
// Los textos con enlaces van en trozos: 'texto' o ['texto del enlace', 'dirección']. La dirección puede ser una web, 'tel:…', 'app:…' (una de APPS) o 'fuente:…' (una de data/comisarias.json).
const TIERRAS = {
  uruguay: {
    nombre: 'Uruguay', caja: [-35.3, -58.7, -30, -53], tz: 'America/Montevideo', centro: [-34.9058, -56.1913], deCentro: 'el centro de Montevideo', sos: '911', prefijo: '+598',
    redes: ['montevideo', 'maldonado', 'rocha'], regiones: { montevideo: 'Montevideo', maldonado: 'Maldonado', rocha: 'Rocha' },
    donde: { montevideo: 'Montevideo, Uruguay', maldonado: 'Maldonado, Uruguay', rocha: 'Rocha, Uruguay' },
    moneda: 'UYU', vista: [[-34.938, -56.225], [-34.865, -56.075]], entera: [[-34.98, -58], [-33.7, -53.4]], // «vista»: por dónde se abre el mapa; «entera»: para marcar un punto del viaje
    sugeridos: ['Terminal Tres Cruces (buses y shopping)', 'Mercado del Puerto', 'Punta Carretas Shopping'], ejemplo: '18 de Julio y Ejido', bus: 'Bus',
    // Islas sin puente: ahí no hay ruta a pie, en bici ni en coche. r: metros alrededor de esos puntos.
    islas: [
      { n: 'Isla Gorriti', r: 600, p: [[-34.9505, -54.9735], [-34.955, -54.9708], [-34.9595, -54.9718]], t: 'El servicio de pasajeros sale del puerto de Punta del Este. Horario y precio: sin datos.', f: 'Ministerio de Transporte de Uruguay, 2021', u: 'https://www.gub.uy/ministerio-transporte-obras-publicas/institucional/normativa/resolucion-n-64021-servicios-transporte-regular-pasajeros-agua-entre-puerto' },
      { n: 'Isla de Lobos', r: 900, p: [[-35.027, -54.884], [-35.0284, -54.8707]], t: 'De dónde salen los barcos y si se puede bajar: sin datos.' },
      { n: 'Isla de Flores', r: 600, p: [[-34.9455, -55.932], [-34.942, -55.926], [-34.938, -55.9195]], t: 'De dónde salen los barcos y si se puede bajar: sin datos.' },
      { n: 'Isla de las Gaviotas', r: 160, p: [[-34.9027, -56.1043]], t: 'Es reserva nacional. Si hay barcos y si se puede bajar: sin datos.', f: 'Decreto 680/990', u: 'https://www.impo.com.uy/bases/decretos/680-1990' },
    ],
    medios: 'Montevideo Portal, Telenoche, Subrayado, El Observador, Cadena del Mar y FM Gente',
    zonas: 'data/zonas.geojson',
    regionesLargas: { montevideo: 'Todo Montevideo', maldonado: 'Toda la costa de Maldonado', rocha: 'Toda la costa de Rocha' },
    transbordos: false, // buses directos (js/transporte.js); true: bus, tren y metro con transbordos y paradas en el mapa (js/viajes.js)
    urbana: 'montevideo', // la región con horarios de bus dentro de la ciudad; en las demás, buses entre ciudades
    horarios: 'Oficiales previstos, no en tiempo real.',
    eventos: true, sur: true, // sur: las estaciones van al revés
    divisas: 'Pesos, euros, dólares y otras monedas', conCambio: true, // los precios se dan también en euros y dólares
    casasDeCambio: 'Solo están las que constan como casa de cambio en Montevideo, Maldonado y Rocha. Puede haber más.',
    consejo: ['No lleves collares ni cadenas al cuello. ', ['Lo pide la Embajada de España', 'https://www.exteriores.gob.es/Embajadas/montevideo/es/ViajarA/Paginas/Recomendaciones-de-viaje.aspx']],
    taxis: [
      { uber: true },
      { t: 'Cabify', tienda: true, a: 'app:cabify' },
      { t: 'Taxi 141', s: 'App de la Radio Taxi 141, de Montevideo', a: 'app:taxi141' },
      { t: 'Voy en Taxi', s: 'Otra app de taxis de Uruguay', a: 'app:voyEnTaxi' },
    ],
    taxisNota: ['Antes de subir, comprueba la matrícula y el nombre. Montevideo aprobó que, desde el 1 de enero de 2027, los taxis no trabajen dentro de Uber ni Cabify; los coches particulares siguen. ', ['El Observador, 26 nov 2026', 'https://www.elobservador.com.uy/nacional/junta-departamental-prohibio-que-los-taxis-continuen-trabajando-las-aplicaciones-uber-y-cabify-n6065295']],
    // Para volver de noche: el primero que se pueda abrir. «lejos»: fuera de la capital.
    volver: [['Pedir un taxi (app Taxi 141)', 'app:taxi141'], ['Pedir un taxi (app Voy en Taxi)', 'app:voyEnTaxi']], volverLejos: [],
    finDeSemana: false, festivos: (f) => Transporte.feriado(f), // cuándo vale la tarifa cara del taxi todo el día, además del domingo
    bici: ['Montevideo retiró sus bicis públicas y no me consta que haya otras. Tendrías que alquilar una. ', ['El Observador, 2 ago 2024', 'https://www.elobservador.com.uy/nacional/que-paso-los-monopatines-y-bicicletas-publicas-montevideo-el-problema-la-ultima-milla-y-que-fracasaron-n5954103']],
    policia: {
      nombre: 'Ministerio del Interior', situacion: 'Situación: OpenStreetMap y Wikidata. ',
      datos: ['Datos del Ministerio del Interior, consultados el {fecha}: ', ['Montevideo', 'fuente:m'], ', ', ['Maldonado', 'fuente:d'], ', ', ['Rocha', 'fuente:t'], '. La situación en el mapa es de OpenStreetMap y Wikidata. Pueden cambiar.'],
      denuncia: [['Ve a una comisaría con tu pasaporte, si lo tienes, y pide una copia: el seguro te la puede pedir.'],
        ['También hay ', ['denuncia por internet', 'https://denuncia.minterior.gub.uy/'], ', pero no sé si acepta pasaportes extranjeros.'],
        ['Atención al turista de la policía: ', ['0800 8226', 'tel:08008226'], ', según la ', ['Embajada de España', 'https://www.exteriores.gob.es/Embajadas/montevideo/es/ViajarA/Paginas/Seguridad-y-otros-aspectos.aspx'], '.']],
      papeles: ['¿También el pasaporte?', ['Avisa a tu consulado. El de España tiene un teléfono de urgencias, las 24 horas: ', ['094 526 613', 'tel:+59894526613'], '. ', ['Consulado', 'https://www.exteriores.gob.es/Consulados/montevideo/es/Consulado/Paginas/Horario%2C-Localizacion-y-Contacto.aspx']]],
    },
    ideas: ['¿Qué sitios te parecen guays en Montevideo?', '¿Conviene ir a la Ciudad Vieja de noche?', '¿Cómo voy a Punta del Este?', '¿Dónde como cerca?'],
    // La clave de sitio que entiende el servicio del chat (avisos/) al pedir un itinerario.
    paraClaude: (p) => (p.lon > -55.5 && p.lat < -33.6 ? 'costa' : Rutas.metrosEntre([p.lat, p.lon], [-34.9058, -56.1913]) < 25000 ? 'montevideo' : 'uruguay'),
  },
  mallorca: {
    nombre: 'Mallorca', caja: [39.2, 2.25, 40, 3.55], tz: 'Europe/Madrid', centro: [39.5755, 2.6535], deCentro: 'el centro de Palma', sos: '112', prefijo: '+34',
    redes: ['mallorca'], regiones: { mallorca: 'Mallorca' }, donde: { mallorca: 'Mallorca, España' },
    moneda: 'EUR', vista: [[39.548, 2.612], [39.602, 2.7]], entera: [[39.26, 2.34], [39.96, 3.48]],
    sugeridos: ['Plaça d\'Espanya (Estació Intermodal)', 'Aeroport de Palma', 'Catedral de Mallorca'], ejemplo: 'Aragó y Manacor', bus: 'Bus y tren',
    islas: [
      { n: 'Sa Dragonera', r: 750, p: [[39.5745, 2.3055], [39.579, 2.3115], [39.583, 2.318], [39.5875, 2.325], [39.592, 2.3305], [39.597, 2.3365]], t: 'Los barcos salen de Sant Elm, de marzo a octubre. También hay empresas desde Port d\'Andratx y Santa Ponça. Horas y precio de los barcos: sin datos.', f: 'Govern de les Illes Balears', u: 'https://www.caib.es/sites/espaisnaturalsprotegits/es/parc_natural_de_sa_dragonera/' },
    ],
    medios: 'Última Hora', pocosMedios: 'Es un solo medio, así que faltarán. ',
    zonas: 'data/zonas-mallorca.geojson',
    regionesLargas: { mallorca: 'Toda Mallorca' },
    transbordos: true, urbana: null,
    horarios: 'Oficiales de TIB y EMT; «en directo» solo donde se dice.',
    eventos: false, sur: false,
    divisas: 'Euros, dólares y otras monedas', conCambio: false,
    casasDeCambio: 'Solo están las que constan como casa de cambio. Puede haber más.',
    consejo: null,
    sinDenuncias: 'no he encontrado cifras oficiales por barrio, solo de toda la isla. Por eso aquí cuentan la prensa y los vecinos.',
    taxis: [
      { t: 'Taxi en Palma: 971 401 414', s: 'Taxis Palma Radio, por teléfono', a: 'tel:+34971401414' },
      { t: 'Taxis Palma', s: 'Su app, para pedirlo sin llamar', a: 'app:taxisPalma' },
      { t: 'Taxi en otros pueblos', s: 'Teléfonos de cada municipio, en la web del TIB', a: 'https://www.tib.org/es/web/ctm/taxi' },
      { uber: true },
    ],
    taxisNota: ['Uber lleva desde 2023 en Mallorca, pero no sé si hay coches en toda la isla: míralo en la app. ', ['Mallorca Magazin, 6 ago 2025', 'https://www.mallorcamagazin.com/service/urlaub-und-freizeit-auf-mallorca/taxi-und-fahrdienste/2025/08/06/140557/taxifahren-palma-mallorca-rufen-sie-schnell-und-einfach-ein-taxi.html']],
    volver: [['Llamar a un taxi de Palma', 'tel:+34971401414']], volverLejos: [['Teléfonos de taxi de cada pueblo', 'https://www.tib.org/es/web/ctm/taxi']],
    finDeSemana: true, festivos: (f) => ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25', '12-26'].includes(f.slice(5)),
    bici: ['En Palma hay bicis públicas, BiciPalma, con su propia app. Desde 2025 también las pueden usar turistas. ', ['Ver la app', 'app:biciPalma'], ' · ', ['Mallorca Magazin, 16 ene 2025', 'https://www.mallorcamagazin.com/nachrichten/lokales/2025/01/16/132149/verwaltungsrat-von-bicipalma-gibt-fahrradverleihsystem-fur-touristen-auf-mallorca-frei.html']],
    policia: {
      nombre: 'Policía Nacional', situacion: '',
      otros: ['En los pueblos suele atender la Guardia Civil: ', ['062', 'tel:062'], '. Policía Nacional: ', ['091', 'tel:091'], '.'], otrosChat: 'Policía Nacional 091, Guardia Civil 062 (pueblos)',
      datos: ['Datos de la ', ['Policía Nacional', 'fuente:es'], ', consultados el {fecha}. No están los cuarteles de la Guardia Civil ni la Policía Local.'],
      denuncia: [['Ve a una comisaría con tu DNI o pasaporte, si lo tienes, y pide una copia: el seguro te la puede pedir. En los pueblos, a la Guardia Civil.'],
        ['Si no hubo violencia, algunas se pueden empezar por internet: ', ['Policía Nacional', 'https://www.policia.es/_es/denuncias.php'], '.']],
      papeles: ['¿También el DNI?', ['Dilo en la denuncia. Para renovarlo, pide cita en ', ['citapreviadnie.es', 'https://www.citapreviadnie.es'], '.']],
    },
    alias: { 'la seu': 'Catedral de Mallorca', 'la seu de mallorca': 'Catedral de Mallorca' }, // cómo llama la gente a un sitio que en los datos tiene otro nombre
    ideas: ['¿Qué sitios te parecen guays?', '¿Dónde como cerca?', '¿Cómo voy a Sóller?', '¿Conviene pasar por Son Gotleu?', '¿Qué buses pasan cerca?'],
    paraClaude: () => 'mallorca',
  },
};
