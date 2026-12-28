// Lo que cambia de un sitio a otro: teléfonos, reloj, vistas, transporte y textos. La app elige sola según dónde miras o dónde estás.
const TIERRAS = {
  uruguay: {
    nombre: 'Uruguay', caja: [-35.3, -58.7, -30, -53], tz: 'America/Montevideo', centro: [-34.9058, -56.1913], deCentro: 'el centro de Montevideo', sos: '911', prefijo: '+598',
    redes: ['montevideo', 'maldonado', 'rocha'], regiones: { montevideo: 'Montevideo', maldonado: 'Maldonado', rocha: 'Rocha' },
    donde: { montevideo: 'Montevideo, Uruguay', maldonado: 'Maldonado, Uruguay', rocha: 'Rocha, Uruguay' },
    vistas: { Montevideo: [[-34.938, -56.225], [-34.865, -56.075]], Maldonado: [[-34.98, -55.31], [-34.82, -54.78]], Rocha: [[-34.68, -54.2], [-34.0, -53.5]] },
    sugeridos: ['Terminal Tres Cruces (buses y shopping)', 'Mercado del Puerto', 'Punta Carretas Shopping'], ejemplo: '18 de Julio y Ejido', bus: 'Bus',
    medios: 'Montevideo Portal, Telenoche, Subrayado, El Observador, Cadena del Mar y FM Gente',
  },
  mallorca: {
    nombre: 'Mallorca', caja: [39.2, 2.25, 40, 3.55], tz: 'Europe/Madrid', centro: [39.5755, 2.6535], deCentro: 'el centro de Palma', sos: '112', prefijo: '+34',
    redes: ['mallorca'], regiones: { mallorca: 'Mallorca' }, donde: { mallorca: 'Mallorca, España' },
    vistas: { Palma: [[39.548, 2.612], [39.602, 2.7]], 'Toda la isla': [[39.26, 2.34], [39.96, 3.48]] },
    sugeridos: ['Plaça d\'Espanya (Estació Intermodal)', 'Aeroport de Palma', 'Catedral de Mallorca'], ejemplo: 'Aragó y Manacor', bus: 'Bus y tren', medios: 'Última Hora',
  },
};
