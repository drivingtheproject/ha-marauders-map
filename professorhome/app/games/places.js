/* What the World Map game asks for (games/worldmap.js). Longitudes are east, latitudes north, in degrees.
 * Levels: 1 easy, 2 medium, 3 hard. Emoji: only ones the frame's Android 8.1 can draw (Unicode 9 or older). */
(function () {
  'use strict';

  // [code, name, label at, fact]
  var CONTINENTS = [
    ['AF', 'Africa', [20, 5], 'Lions, elephants and the Sahara desert live here'],
    ['AS', 'Asia', [92, 45], 'The biggest continent, where most people live'],
    ['EU', 'Europe', [22, 52], 'Small, with more than 40 countries'],
    ['NA', 'North America', [-102, 45], 'From icy Greenland down to sunny Panama'],
    ['SA', 'South America', [-60, -13], 'Home of the Amazon rainforest'],
    ['OC', 'Australia and Oceania', [134, -25], 'Kangaroos, koalas and thousands of islands'],
    ['AN', 'Antarctica', [60, -76], 'The coldest place on Earth, full of penguins']
  ];

  // [name, level, label at, fact, outline, outline, ...]: rough outlines, the land is drawn on top
  var SEAS = [
    ['the Pacific Ocean', 1, [-140, 5], 'The biggest and deepest ocean',
      [[180, 65], [163, 60], [157, 51], [143, 43], [141, 35], [131, 31], [122, 24], [121, 18], [126, 12], [126, 6], [135, 2], [150, -2], [153, -10], [152, -25], [150, -37], [147, -43], [147, -60], [180, -60]],
      [[-180, 65], [-168, 65], [-155, 60], [-140, 61], [-122, 48], [-115, 32], [-104, 22], [-94, 17], [-84, 11], [-79, 9], [-76, 2], [-79, -6], [-69, -18], [-71, -40], [-73, -52], [-68, -60], [-180, -60]]],
    ['the Atlantic Ocean', 1, [-35, 25], 'It lies between America, Europe and Africa',
      [[-64, 60], [-45, 60], [-40, 66], [-22, 66], [-10, 62], [-5, 58], [-8, 52], [-2, 49], [-1, 44], [-8, 43], [-5.6, 36], [-15, 28], [-15, 14], [-8, 5], [9, 5], [11, -1], [14, -12], [20, -34], [20, -60], [-67, -60], [-67, -54], [-62, -40], [-48, -27], [-36, -8], [-50, 0], [-60, 9], [-60, 15], [-65, 18.5], [-72, 20], [-81, 25], [-81, 31], [-75, 40], [-66, 45], [-56, 52]]],
    ['the Indian Ocean', 1, [78, -22], 'The warmest ocean, south of India',
      [[20, -34], [33, -26], [39, -12], [42, -1], [50, 12], [58, 22], [66, 26], [74, 18], [77, 9], [80, 16], [90, 23], [95, 16], [98, 6], [105, -6], [120, -9], [130, -12], [122, -18], [116, -34], [135, -32], [147, -40], [147, -60], [20, -60]]],
    ['the Arctic Ocean', 1, [-160, 77], 'The smallest ocean, mostly covered in ice around the North Pole',
      [[-180, 70], [-140, 69], [-122, 70], [-120, 76], [-85, 80], [-60, 82], [-20, 80], [-8, 73], [20, 70], [70, 68], [180, 69], [180, 84], [-180, 84]]],
    ['the Southern Ocean', 2, [-120, -66], 'The cold ocean all around Antarctica',
      [[-180, -60], [180, -60], [180, -79], [-180, -79]]],

    ['the Mediterranean Sea', 1, [18, 35], 'Between Europe and Africa',
      [[-5.6, 35], [-5.6, 36.8], [-1, 39], [3, 43.8], [9, 44.8], [12, 46], [14, 46], [20, 41.5], [23, 41.2], [26, 41], [27.5, 38], [30, 37], [36.8, 37], [36, 31], [25, 30.5], [19, 29.8], [10, 33], [10, 36.5], [0, 35]]],
    ['the Red Sea', 2, [38, 21], 'Between Africa and Arabia, with bright coral reefs',
      [[32.3, 30.2], [35.3, 30], [40, 22], [43.6, 13.5], [43, 11.8], [39, 14.5], [36.5, 19], [35, 24], [32.3, 29]]],
    ['the Black Sea', 2, [34, 43.4], 'Between Turkey and Ukraine',
      [[27, 41.5], [27.5, 43.5], [31, 47], [38, 47.6], [42, 43], [42, 41], [35, 41], [30, 41]]],
    ['the Caribbean Sea', 2, [-74, 15], 'Warm, with lots of islands. Real pirates sailed here',
      [[-87.5, 21], [-85, 22], [-77, 20], [-72, 18.8], [-65, 18.3], [-61.3, 16.5], [-60.8, 10.5], [-71, 9], [-77, 7.5], [-83, 9], [-84.5, 14], [-88.8, 15.5]]],
    ['the North Sea', 2, [3, 56.3], 'Between Britain, Norway and Germany',
      [[-3, 58.8], [-1, 61], [5, 61.5], [7, 58], [9, 57], [9, 53], [4, 51], [1.5, 51], [-0.5, 53], [-3, 56]]],
    ['the Baltic Sea', 2, [19.5, 57], 'Between Sweden, Finland and Poland',
      [[10, 53.8], [10, 55], [12.5, 56], [16, 58], [17, 61], [21, 66], [26, 66], [22.5, 61.3], [30, 60.7], [30, 59], [24, 56.8], [21.3, 54], [14, 53.6]]],
    ['the Arabian Sea', 2, [64, 15], 'Between India and Arabia',
      [[51.2, 12], [58, 21], [60, 25.6], [67, 25.6], [74, 19], [77.5, 8], [73, 7], [52, 10]]],
    ['the Bay of Bengal', 2, [88, 14], 'On the east side of India',
      [[80, 8], [79.5, 16], [87, 22.5], [92, 22.8], [95, 16], [94, 8], [92, 6], [81, 6]]],
    ['the Gulf of Mexico', 2, [-90, 25], 'Between Mexico and the south of the USA',
      [[-98, 26], [-95, 30], [-84, 30.4], [-81.2, 25], [-85, 22], [-90, 20.8], [-91, 18.2], [-96.5, 18.5]]],
    ['the Caspian Sea', 3, [50.5, 42], 'Really the biggest lake in the world',
      [[46.5, 47.2], [54, 47.2], [54.5, 37], [49, 36.3], [46.8, 43]]],
    ['the South China Sea', 3, [114, 13], 'Between Vietnam and the Philippines',
      [[105, 9], [109.5, 12], [107, 18], [110, 21], [117, 23.7], [120.5, 22], [120.3, 16], [118, 10], [115, 5], [109, 2], [104, 2]]],
    ['the Persian Gulf', 3, [51.5, 27], 'Between Iran and Arabia',
      [[47.8, 30.6], [50.5, 30.2], [56.8, 27.2], [56, 24.3], [51, 23.8], [48, 28]]],
    ['the Sea of Japan', 3, [135, 40], 'Between Japan and Korea',
      [[128.5, 35], [129, 41], [135, 44.5], [141, 51], [142, 45], [140.5, 41], [137, 36.3], [132, 34.5]]],
    ['the Tasman Sea', 3, [160, -38], 'Between Australia and New Zealand',
      [[152.5, -30], [168, -33], [173, -41], [167, -46.5], [148, -44], [149.5, -37]]],
    ['Hudson Bay', 3, [-85, 59.5], 'A huge bay in Canada where polar bears hunt',
      [[-95, 61], [-87, 64.5], [-78, 63], [-76.5, 56], [-79, 51], [-82.5, 52], [-94.5, 57.3]]]
  ];

  // [name in the map data, level, capital, what to call it (when different)]
  var COUNTRIES = [
    ['India', 1, 'New Delhi'], ['China', 1, 'Beijing'], ['United States of America', 1, 'Washington, D.C.', 'the USA'],
    ['Canada', 1, 'Ottawa'], ['Brazil', 1, 'Brasília'], ['Australia', 1, 'Canberra'], ['Russia', 1, 'Moscow'],
    ['United Kingdom', 1, 'London', 'the United Kingdom'], ['France', 1, 'Paris'], ['Germany', 1, 'Berlin'], ['Italy', 1, 'Rome'],
    ['Spain', 1, 'Madrid'], ['Egypt', 1, 'Cairo'], ['Japan', 1, 'Tokyo'], ['Mexico', 1, 'Mexico City'],
    ['Argentina', 1, 'Buenos Aires'], ['South Africa', 1, 'Pretoria, Cape Town and Bloemfontein'],

    ['Norway', 2, 'Oslo'], ['Sweden', 2, 'Stockholm'], ['Finland', 2, 'Helsinki'], ['Poland', 2, 'Warsaw'], ['Greece', 2, 'Athens'],
    ['Turkey', 2, 'Ankara'], ['Portugal', 2, 'Lisbon'], ['Ireland', 2, 'Dublin'], ['Iceland', 2, 'Reykjavík'],
    ['Switzerland', 2, 'Bern'], ['Austria', 2, 'Vienna'], ['Netherlands', 2, 'Amsterdam', 'the Netherlands'], ['Belgium', 2, 'Brussels'],
    ['Denmark', 2, 'Copenhagen'], ['Ukraine', 2, 'Kyiv'], ['Saudi Arabia', 2, 'Riyadh'], ['Iran', 2, 'Tehran'], ['Pakistan', 2, 'Islamabad'],
    ['Sri Lanka', 2, 'Sri Jayawardenepura Kotte'], ['Nepal', 2, 'Kathmandu'], ['Thailand', 2, 'Bangkok'], ['Indonesia', 2, 'Jakarta'],
    ['Vietnam', 2, 'Hanoi'], ['Philippines', 2, 'Manila', 'the Philippines'], ['South Korea', 2, 'Seoul'], ['Mongolia', 2, 'Ulaanbaatar'],
    ['New Zealand', 2, 'Wellington'], ['Kenya', 2, 'Nairobi'], ['Nigeria', 2, 'Abuja'], ['Morocco', 2, 'Rabat'], ['Madagascar', 2, 'Antananarivo'],
    ['Ethiopia', 2, 'Addis Ababa'], ['Algeria', 2, 'Algiers'], ['Peru', 2, 'Lima'], ['Chile', 2, 'Santiago'], ['Colombia', 2, 'Bogotá'],
    ['Cuba', 2, 'Havana'], ['Singapore', 2, 'Singapore'],

    ['Czechia', 3, 'Prague'], ['Hungary', 3, 'Budapest'], ['Romania', 3, 'Bucharest'], ['Bulgaria', 3, 'Sofia'], ['Croatia', 3, 'Zagreb'],
    ['Serbia', 3, 'Belgrade'], ['Estonia', 3, 'Tallinn'], ['Latvia', 3, 'Riga'], ['Lithuania', 3, 'Vilnius'], ['Slovakia', 3, 'Bratislava'],
    ['Slovenia', 3, 'Ljubljana'], ['Luxembourg', 3, 'Luxembourg'], ['Malta', 3, 'Valletta'], ['Jordan', 3, 'Amman'], ['Iraq', 3, 'Baghdad'],
    ['Yemen', 3, 'Sanaa'], ['Oman', 3, 'Muscat'], ['United Arab Emirates', 3, 'Abu Dhabi', 'the United Arab Emirates'], ['Qatar', 3, 'Doha'],
    ['Afghanistan', 3, 'Kabul'], ['Uzbekistan', 3, 'Tashkent'], ['Kazakhstan', 3, 'Astana'], ['Georgia', 3, 'Tbilisi', 'the country Georgia'],
    ['Bangladesh', 3, 'Dhaka'], ['Bhutan', 3, 'Thimphu'], ['Myanmar', 3, 'Naypyidaw'], ['Laos', 3, 'Vientiane'], ['Cambodia', 3, 'Phnom Penh'],
    ['Malaysia', 3, 'Kuala Lumpur'], ['Maldives', 3, 'Malé', 'the Maldives'], ['Papua New Guinea', 3, 'Port Moresby'], ['Fiji', 3, 'Suva'],
    ['Ghana', 3, 'Accra'], ['Senegal', 3, 'Dakar'], ['Mali', 3, 'Bamako'], ['Chad', 3, 'N’Djamena'], ['Sudan', 3, 'Khartoum'], ['Libya', 3, 'Tripoli'],
    ['Tunisia', 3, 'Tunis'], ['Cameroon', 3, 'Yaoundé'], ['Dem. Rep. Congo', 3, 'Kinshasa', 'DR Congo'], ['Uganda', 3, 'Kampala'],
    ['Tanzania', 3, 'Dodoma'], ['Zambia', 3, 'Lusaka'], ['Zimbabwe', 3, 'Harare'], ['Namibia', 3, 'Windhoek'], ['Botswana', 3, 'Gaborone'],
    ['Mozambique', 3, 'Maputo'], ['Angola', 3, 'Luanda'], ['Venezuela', 3, 'Caracas'], ['Ecuador', 3, 'Quito'], ['Bolivia', 3, 'Sucre and La Paz'],
    ['Paraguay', 3, 'Asunción'], ['Uruguay', 3, 'Montevideo'], ['Suriname', 3, 'Paramaribo'], ['Panama', 3, 'Panama City'],
    ['Costa Rica', 3, 'San José'], ['Guatemala', 3, 'Guatemala City'], ['Jamaica', 3, 'Kingston'], ['Haiti', 3, 'Port-au-Prince']
  ];

  // [name, level, lon, lat, icon, fact]
  var PLACES = [
    ['the Eiffel Tower', 1, 2.29, 48.86, '🗼', 'In Paris, France'],
    ['the Pyramids', 1, 31.13, 29.98, '🐫', 'At Giza, Egypt. They are over 4,500 years old'],
    ['the Taj Mahal', 1, 78.04, 27.17, '🕌', 'In Agra, India'],
    ['the Statue of Liberty', 1, -74.04, 40.69, '🗽', 'In New York, USA'],
    ['the North Pole', 1, 0, 90, '❄️', 'The top of the world, in the Arctic Ocean'],
    ['the South Pole', 1, 0, -90, '🐧', 'The bottom of the world, in Antarctica'],
    ['London', 1, -0.12, 51.5, '🎡', 'The capital of the United Kingdom'],
    ['Paris', 1, 2.35, 48.86, '🥐', 'The capital of France'],
    ['New York', 1, -74.0, 40.71, '🏙️', 'The biggest city in the USA'],
    ['Tokyo', 1, 139.7, 35.68, '🍣', 'The capital of Japan'],
    ['Greenland', 1, -41, 73, '🐋', 'The biggest island in the world'],
    ['the Amazon rainforest', 1, -62, -4, '🐒', 'Mostly in Brazil: the biggest rainforest in the world'],
    ['the Sahara desert', 1, 10, 23, '🐪', 'In the north of Africa: the biggest hot desert'],
    ['Mount Everest', 1, 86.93, 27.99, '🏔️', 'Between Nepal and China: the highest mountain'],

    ['Sydney', 2, 151.21, -33.87, '🐨', 'The biggest city in Australia'],
    ['Rome', 2, 12.5, 41.9, '🍕', 'The capital of Italy, with the Colosseum'],
    ['Berlin', 2, 13.4, 52.52, '🐻', 'The capital of Germany'],
    ['Delhi', 2, 77.21, 28.61, '🐅', 'New Delhi is the capital of India'],
    ['Mumbai', 2, 72.88, 19.08, '🏏', 'A huge city by the sea in India'],
    ['Dubai', 2, 55.27, 25.2, '🏙️', 'In the United Arab Emirates, with the tallest building in the world'],
    ['Moscow', 2, 37.62, 55.75, '⛄', 'The capital of Russia'],
    ['Cairo', 2, 31.24, 30.04, '🐫', 'The capital of Egypt'],
    ['Rio de Janeiro', 2, -43.2, -22.91, '🏖️', 'In Brazil, famous for its carnival'],
    ['Los Angeles', 2, -118.24, 34.05, '🎬', 'In the USA, where Hollywood is'],
    ['Beijing', 2, 116.4, 39.9, '🐼', 'The capital of China'],
    ['Cape Town', 2, 18.42, -33.92, '🐧', 'In South Africa. Penguins live on its beaches'],
    ['the Great Wall of China', 2, 116.57, 40.43, '🐉', 'The longest wall in the world'],
    ['the Grand Canyon', 2, -112.11, 36.1, '🏜️', 'In Arizona, USA'],
    ['Niagara Falls', 2, -79.07, 43.08, '🌊', 'Between Canada and the USA'],
    ['the Great Barrier Reef', 2, 147.7, -18.3, '🐠', 'In Australia: the biggest coral reef'],
    ['Hawaii', 2, -155.6, 19.7, '🌋', 'Islands in the Pacific, part of the USA'],
    ['Stonehenge', 2, -1.83, 51.18, '🗿', 'In England, about 5,000 years old'],
    ['the Alps', 2, 9.5, 46.6, '⛷️', 'The highest mountains in the middle of Europe'],
    ['the Himalayas', 2, 84, 28.6, '🏔️', 'In Nepal, India, Bhutan, China and Pakistan'],

    ['Machu Picchu', 3, -72.55, -13.16, '🏔️', 'An old Inca city high up in Peru'],
    ['Easter Island', 3, -109.35, -27.11, '🗿', 'A far-away island that belongs to Chile'],
    ['the Galápagos Islands', 3, -90.5, -0.7, '🐢', 'Islands of Ecuador with giant tortoises'],
    ['Mount Kilimanjaro', 3, 37.36, -3.07, '🏔️', 'In Tanzania: the highest mountain in Africa'],
    ['Victoria Falls', 3, 25.86, -17.92, '🌊', 'Between Zambia and Zimbabwe'],
    ['Petra', 3, 35.44, 30.33, '🐫', 'A city cut into pink rock in Jordan'],
    ['Angkor Wat', 3, 103.87, 13.41, '🐘', 'A huge temple in Cambodia'],
    ['Uluru', 3, 131.04, -25.34, '🐍', 'A giant red rock in the middle of Australia'],
    ['the Panama Canal', 3, -79.7, 9.1, '🚢', 'Ships cross from the Atlantic to the Pacific here'],
    ['the Suez Canal', 3, 32.35, 30.5, '🚢', 'Ships cross from the Red Sea to the Mediterranean here'],
    ['Mount Fuji', 3, 138.73, 35.36, '🗻', 'The highest mountain in Japan'],
    ['Istanbul', 3, 28.98, 41.01, '🕌', 'In Turkey, half in Europe and half in Asia'],
    ['Buenos Aires', 3, -58.38, -34.6, '💃', 'The capital of Argentina, where tango was born'],
    ['Nairobi', 3, 36.82, -1.29, '🦁', 'The capital of Kenya, with lions in a park beside the city'],
    ['Bangkok', 3, 100.5, 13.76, '🐘', 'The capital of Thailand'],
    ['Athens', 3, 23.73, 37.98, '🏛️', 'The capital of Greece, where the Olympics come from'],
    ['Venice', 3, 12.33, 45.44, '🎭', 'In Italy, with canals instead of streets'],
    ['Bali', 3, 115.19, -8.41, '🌺', 'An island in Indonesia'],
    ['Cape Horn', 3, -67.27, -55.98, '⛵', 'The stormy southern tip of South America'],
    ['the Strait of Gibraltar', 3, -5.6, 35.95, '⛵', 'Between Spain and Morocco'],
    ['Vancouver', 3, -123.12, 49.28, '🐻', 'A city on the west coast of Canada'],
    ['Reykjavík', 3, -21.94, 64.15, '🌋', 'The capital of Iceland']
  ];

  PH.WORLD_PLACES = { continents: CONTINENTS, seas: SEAS, countries: COUNTRIES, places: PLACES };
})();
