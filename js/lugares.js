// Lo que se sabe de un sitio: horario, web, teléfono, dirección… Junta OpenStreetMap (data/fichas-*) y Overture Maps (data/contacto-*).
const Lugares = (() => {
  'use strict';
  // Cómo se llama cada tipo de sitio del mapa de fondo (clase o subclase de OpenMapTiles).
  const TIPO = { restaurant: 'Restaurante', fast_food: 'Comida rápida', cafe: 'Café', bar: 'Bar', pub: 'Pub', biergarten: 'Cervecería', beer: 'Cervecería', nightclub: 'Discoteca', food_court: 'Zona de restaurantes', ice_cream: 'Heladería', bakery: 'Panadería', butcher: 'Carnicería', supermarket: 'Supermercado', convenience: 'Tienda pequeña', greengrocer: 'Frutería', marketplace: 'Mercado', deli: 'Tienda gourmet', department_store: 'Grandes almacenes', grocery: 'Alimentación', mall: 'Centro comercial', confectionery: 'Dulces', chocolate: 'Chocolatería', coffee: 'Tienda de café', frozen_food: 'Congelados', alcohol: 'Vinos y licores', alcohol_shop: 'Vinos y licores', wine: 'Vinos', beverages: 'Bebidas', seafood: 'Pescadería', tobacco: 'Tabaco', kiosk: 'Quiosco', newsagent: 'Prensa',
    clothes: 'Ropa', clothing_store: 'Ropa', shoes: 'Zapatería', bag: 'Bolsos', fashion_accessories: 'Complementos', accessories: 'Complementos', jewelry: 'Joyería', watches: 'Relojería', gift: 'Regalos y recuerdos', toys: 'Juguetería', books: 'Librería', stationery: 'Papelería', art: 'Tienda de arte', antiques: 'Antigüedades', second_hand: 'Segunda mano', charity: 'Tienda solidaria', music: 'Tienda de música', musical_instrument: 'Instrumentos', video_games: 'Videojuegos', video: 'Videoclub', perfumery: 'Perfumería', cosmetics: 'Cosmética', beauty: 'Belleza', massage: 'Masajes', tattoo: 'Tatuajes', hairdresser: 'Peluquería', chemist: 'Droguería', optician: 'Óptica', hearing_aids: 'Audífonos', medical_supply: 'Ortopedia', mobile_phone: 'Móviles', electronics: 'Electrónica', computer: 'Informática', hifi: 'Sonido', camera: 'Fotografía', photo: 'Fotografía', copyshop: 'Copistería', furniture: 'Muebles', interior_decoration: 'Decoración', bed: 'Colchones', carpet: 'Alfombras', kitchen: 'Cocinas', lamps: 'Lámparas', fabric: 'Telas', sewing: 'Costura', hardware: 'Ferretería', doityourself: 'Bricolaje', paint: 'Pinturas', garden_centre: 'Jardinería', florist: 'Floristería', pet: 'Tienda de mascotas', sports: 'Deportes', outdoor: 'Montaña y aire libre', scuba_diving: 'Buceo', bicycle: 'Bicicletas', bicycle_rental: 'Alquiler de bicis', motorcycle: 'Motos', car: 'Coches', car_repair: 'Taller', car_parts: 'Recambios', car_rental: 'Alquiler de coches', car_wash: 'Lavadero', travel_agency: 'Agencia de viajes', ticket: 'Venta de entradas', laundry: 'Lavandería', dry_cleaning: 'Tintorería', locksmith: 'Cerrajería', weapons: 'Armería', erotic: 'Tienda erótica', shop: 'Tienda', variety_store: 'Bazar', general: 'Tienda',
    hotel: 'Hotel', hostel: 'Hostal', guest_house: 'Casa de huéspedes', motel: 'Motel', chalet: 'Casa rural', bed_and_breakfast: 'Alojamiento', dormitory: 'Residencia', camp_site: 'Camping', campsite: 'Camping', caravan_site: 'Zona de caravanas', alpine_hut: 'Refugio', lodging: 'Alojamiento',
    pharmacy: 'Farmacia', hospital: 'Hospital', clinic: 'Clínica', doctors: 'Médico', dentist: 'Dentista', veterinary: 'Veterinario', bank: 'Banco', atm: 'Cajero', bureau_de_change: 'Casa de cambio', post_office: 'Correos', post: 'Correos', parcel_locker: 'Taquillas de paquetes', police: 'Policía', fire_station: 'Bomberos', town_hall: 'Ayuntamiento', townhall: 'Edificio público', courthouse: 'Juzgado', community_centre: 'Centro social', public_building: 'Edificio público', library: 'Biblioteca', school: 'Escuela', kindergarten: 'Escuela infantil', college: 'Centro de estudios', university: 'Universidad', toilets: 'Baños públicos', fuel: 'Gasolinera', charging_station: 'Cargador eléctrico', parking: 'Aparcamiento', taxi: 'Taxis',
    museum: 'Museo', gallery: 'Galería de arte', art_gallery: 'Arte', artwork: 'Obra de arte', arts_centre: 'Centro cultural', theatre: 'Teatro', cinema: 'Cine', attraction: 'Para visitar', viewpoint: 'Mirador', monument: 'Monumento', memorial: 'Monumento', castle: 'Castillo', ruins: 'Ruinas', archaeological_site: 'Yacimiento', theme_park: 'Parque de atracciones', water_park: 'Parque acuático', aquarium: 'Acuario', zoo: 'Zoo', casino: 'Casino', information: 'Información', office: 'Oficina', diplomatic: 'Embajada o consulado', government: 'Oficina pública', lawyer: 'Abogados', insurance: 'Seguros', estate_agent: 'Inmobiliaria', association: 'Asociación', company: 'Empresa', foundation: 'Fundación',
    park: 'Parque', garden: 'Jardín', playground: 'Zona de juegos', picnic_site: 'Merendero', dog_park: 'Parque para perros', nature_reserve: 'Reserva natural', beach: 'Playa', beach_resort: 'Club de playa', golf: 'Golf', golf_course: 'Golf', stadium: 'Estadio', sports_centre: 'Centro deportivo', fitness_centre: 'Gimnasio', swimming_pool: 'Piscina', swimming_area: 'Zona de baño', pitch: 'Pista deportiva', marina: 'Puerto deportivo', harbor: 'Puerto', place_of_worship: 'Lugar de culto', christian: 'Iglesia', jewish: 'Sinagoga', muslim: 'Mezquita', cemetery: 'Cementerio', grave_yard: 'Cementerio',
    bus_stop: 'Parada de bus', bus_station: 'Estación de buses', bus: 'Parada de bus', railway: 'Estación', station: 'Estación', subway: 'Metro', halt: 'Apeadero', tram_stop: 'Parada de tranvía', ferry_terminal: 'Puerto de ferris', aerialway: 'Teleférico', airport: 'Aeropuerto' };
  const COCINA = { pizza: 'pizza', burger: 'hamburguesas', regional: 'cocina de la zona', local: 'cocina de la zona', traditional: 'cocina tradicional', mallorcan: 'mallorquina', mallorquina: 'mallorquina', mallorquin: 'mallorquina', majorcan: 'mallorquina', spanish: 'española', galician: 'gallega', paella: 'paella', rice: 'arroces', italian: 'italiana', italian_pizza: 'pizza', pasta: 'pasta', pastas: 'pasta', mediterranean: 'mediterránea', tapas: 'tapas', steak_house: 'carnes', meat: 'carnes', carnes: 'carnes', grill: 'parrilla', barbecue: 'parrilla', parrilla: 'parrilla', asado: 'parrilla', uruguayan: 'uruguaya', argentinian: 'argentina', chivito: 'chivitos', milanesa: 'milanesas', empanada: 'empanadas', churro: 'churros', seafood: 'marisco', fish: 'pescado', fish_and_chips: 'pescado frito', chicken: 'pollo', sandwich: 'bocadillos', hot_dog: 'perritos calientes', hotdog: 'perritos calientes', kebab: 'kebab', shawarma: 'shawarma', arab: 'árabe', armenian: 'armenia', turkish: 'turca', greek: 'griega', moroccan: 'marroquí', lebanese: 'libanesa', chinese: 'china', japanese: 'japonesa', sushi: 'sushi', ramen: 'ramen', noodle: 'fideos', noodles: 'fideos', wok: 'wok', korean: 'coreana', thai: 'tailandesa', vietnamese: 'vietnamita', asian: 'asiática', indian: 'india', curry: 'curry', mexican: 'mexicana', 'tex-mex': 'tex-mex', peruvian: 'peruana', brazilian: 'brasileña', venezuelan: 'venezolana', colombian: 'colombiana', cuban: 'cubana', latin_american: 'latinoamericana', american: 'estadounidense', french: 'francesa', german: 'alemana', russian: 'rusa', european: 'europea', international: 'internacional', fusion: 'fusión', fine_dining: 'alta cocina', coffee_shop: 'cafetería', cafe: 'cafetería', tea: 'té', cake: 'tartas', dessert: 'postres', pastry: 'bollería', ice_cream: 'helados', frozen_yogurt: 'yogur helado', crepe: 'crepes', pancake: 'tortitas', donut: 'dónuts', bagel: 'bagels', breakfast: 'desayunos', brunch: 'brunch', salad: 'ensaladas', juice: 'zumos', smoothie: 'batidos', fries: 'patatas fritas', buffet: 'bufé', vegetarian: 'vegetariana', vegan: 'vegana', poke: 'poke', organic: 'ecológica' };
  const EXTRAS = { t: 'Terraza', l: 'Para llevar', r: 'A domicilio', v: 'Opciones vegetarianas', V: 'Opciones veganas', w: 'Wifi', k: 'Aceptan tarjeta', b: 'Se puede reservar' };
  const SILLA = { yes: 'Accesible en silla de ruedas', limited: 'Acceso en silla de ruedas con dificultad', no: 'Sin acceso en silla de ruedas' };

  const datos = {}, pidiendo = {};
  const bajar = (n) => fetch(`data/${n}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); });
  // Cada archivo va por su cuenta: con uno solo ya hay ficha.
  function cargar(k) {
    return (pidiendo[k] ||= Promise.allSettled([bajar('fichas-' + k), bajar('contacto-' + k)]).then(([a, b]) => {
      if (a.status === 'rejected' && b.status === 'rejected') throw a.reason;
      const l = (a.value?.l || []).map(([id, n, la, lo, d]) => ({ id, n, lat: la / 1e5, lon: lo / 1e5, d }));
      datos[k] = { fecha: a.value?.fecha, l, id: new Map(l.map((x) => [x.id, x])), contacto: b.value || [] };
      if (a.status === 'rejected' || b.status === 'rejected') delete pidiendo[k];
    }).catch((e) => { delete pidiendo[k]; throw e; }));
  }
  // Si dos nombres son del mismo sitio: «Restaurante La Piazza» y «La Piazza».
  const VACIAS = new Set(['restaurante', 'restaurant', 'bar', 'cafe', 'cafeteria', 'hotel', 'hostal', 'farmacia', 'supermercado', 'pizzeria', 'panaderia', 'forn', 'de', 'del', 'la', 'el', 'los', 'las', 'les', 'es', 'sa', 'ses', 'the', 'and', 'y', 'i', 'a', 'en', 'of', 'l', 's', 'd', 'montevideo', 'palma', 'mallorca', 'uruguay']);
  // La palabra que dice qué es: «Hotel Catedral» y «Restaurante Catedral» no son el mismo sitio.
  const QUE_ES = { restaurante: 'comer', restaurant: 'comer', bar: 'comer', cafe: 'comer', cafeteria: 'comer', pizzeria: 'comer', panaderia: 'pan', forn: 'pan', hotel: 'dormir', hostal: 'dormir', farmacia: 'farmacia', supermercado: 'super' };
  const queEs = (n) => new Set(Rutas.normal(n).split(/[^a-z0-9ñ]+/).map((w) => QUE_ES[w]).filter(Boolean));
  const claves = (n) => { const l = Rutas.normal(n).replace(/[^a-z0-9ñ]+/g, ' ').trim().split(' '), f = l.filter((w) => !VACIAS.has(w)); return f.length ? f : l; };
  // «estricto»: con un monumento no vale que solo uno de los dos diga lo que es («Teatro Solís» y «Café Teatro Solís»).
  function mismoNombre(a, b, estricto) {
    const p = queEs(a), q = queEs(b);
    if ((p.size && q.size && ![...p].some((w) => q.has(w))) || (estricto && p.size !== q.size)) return 0;
    const x = claves(a), y = claves(b), [c, l] = x.length <= y.length ? [x, y] : [y, x];
    if (x.join('') === y.join('')) return 2;
    return c.every((w) => l.includes(w)) && c.join('').length > 3 && c.length * 2 >= l.length ? 1 : 0;
  }
  // El de la lista que se llama igual y está al lado, o null.
  function pareja(x, l, estricto = false) {
    let mejor = null, menos = Infinity;
    for (const y of l) {
      if (Math.abs(y.lat - x.lat) > 0.0014 || Math.abs(y.lon - x.lon) > 0.0018) continue;
      const d = Rutas.metrosEntre([x.lat, x.lon], [y.lat, y.lon]), m = d < 150 ? mismoNombre(x.n, y.n, estricto) : 0;
      if (m && (m === 2 || d < 80) && d - m * 100 < menos) { menos = d - m * 100; mejor = y; }
    }
    return mejor;
  }
  const enRed = (u, sitio) => { const m = new RegExp(`^https?://(?:www\\.|m\\.)?${sitio}/(?:#!/)?@?([\\w.-]{2,60})/?(?:[?#].*)?$`).exec(u || ''); return m && !['p', 'reel', 'pages', 'profile.php', 'groups', 'explore'].includes(m[1]) ? m[1] : ''; };
  const direccionWeb = (u) => (/^https?:\/\/[^\s<>"']+$/.test(u || '') ? u : '');
  // x: {n, lat, lon, osm?, i?, tel?}. «i»: su puesto en data/locales-*. null si aún no se ha cargado.
  function ficha(k, x) {
    const D = datos[k];
    if (!D) return null;
    if (x.ficha?.de === D) return x.ficha;
    const o = (x.osm && D.id.get(x.osm)) || pareja(x, D.l, x.i === undefined), d = o?.d || {}, [dir, web, fb] = D.contacto[x.i] || [];
    const f = { de: D, h: d.h || '', web: direccionWeb(d.w), carta: direccionWeb(d.m), tel: d.p || x.tel || '', ig: d.i || '', fb: d.f || (fb ? String(fb) : ''), wa: '', dir: d.d || dir || '', cocina: [...new Set((d.c || '').split(';').map((c) => COCINA[c.trim().toLowerCase()]).filter(Boolean))], estrellas: parseInt(d.e, 10) || 0, extras: [...(d.o || '')].map((c) => EXTRAS[c]).filter(Boolean), silla: SILLA[d.s] || '', wiki: '', visto: o ? d.u || '' : '', osm: !!o, ov: !!(D.contacto[x.i] || (x.tel && !d.p)) };
    for (const u of [f.web ? '' : direccionWeb(web), f.web]) {
      if (!u) continue;
      const ig = enRed(u, 'instagram\\.com'), cara = enRed(u, 'facebook\\.com'), wa = /^https?:\/\/(?:wa\.me|api\.whatsapp\.com)\//.test(u);
      if (ig) f.ig ||= ig; else if (cara) f.fb ||= cara; else if (wa) f.wa = u; else { f.web = u; continue; }
      if (u === f.web) f.web = '';
    }
    const w = /^([a-z]{2,3}):(.+)$/.exec(d.q || '');
    if (w) f.wiki = `https://${w[1]}.wikipedia.org/wiki/${encodeURIComponent(w[2].replace(/ /g, '_'))}`;
    f.hay = !!(f.h || f.web || f.carta || f.tel || f.ig || f.fb || f.wa || f.dir || f.cocina.length || f.wiki);
    return (x.ficha = f);
  }
  return { cargar, listo: (k) => !!datos[k], ficha, pareja, mismoNombre, tipo: (clase, sub) => TIPO[sub] || TIPO[clase] || 'Sitio' };
})();
