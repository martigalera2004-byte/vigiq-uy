// Lo que cambia de un sitio a otro: teléfonos, reloj, moneda, vistas, transporte y textos. La app elige sola según dónde miras o dónde estás.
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
  },
  mallorca: {
    nombre: 'Mallorca', caja: [39.2, 2.25, 40, 3.55], tz: 'Europe/Madrid', centro: [39.5755, 2.6535], deCentro: 'el centro de Palma', sos: '112', prefijo: '+34',
    redes: ['mallorca'], regiones: { mallorca: 'Mallorca' }, donde: { mallorca: 'Mallorca, España' },
    moneda: 'EUR', vista: [[39.548, 2.612], [39.602, 2.7]], entera: [[39.26, 2.34], [39.96, 3.48]],
    sugeridos: ['Plaça d\'Espanya (Estació Intermodal)', 'Aeroport de Palma', 'Catedral de Mallorca'], ejemplo: 'Aragó y Manacor', bus: 'Bus y tren',
    islas: [
      { n: 'Sa Dragonera', r: 750, p: [[39.5745, 2.3055], [39.579, 2.3115], [39.583, 2.318], [39.5875, 2.325], [39.592, 2.3305], [39.597, 2.3365]], t: 'Los barcos salen de Sant Elm, de marzo a octubre. También hay empresas desde Port d\'Andratx y Santa Ponça. Horas y precio de los barcos: sin datos.', f: 'Govern de les Illes Balears', u: 'https://www.caib.es/sites/espaisnaturalsprotegits/es/parc_natural_de_sa_dragonera/' },
    ],
    medios: 'Última Hora',
  },
};
