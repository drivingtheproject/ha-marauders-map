#!/usr/bin/env python3
"""Makes app/games/countries/*.json: the maps for "One country" in the World Map game (regions and cities).
The results are committed; run this again only to add a country or change the detail:
  pip install shapely pyshp
  python3 professorhome/tools/country-maps.py <folder>
<folder> gets (or already has) two Natural Earth 1:10m sets (public domain), from naturalearth.s3.amazonaws.com.

Out: { n, view: [w, s, e, n], main: the same of its biggest piece, q, word: 'state', regions: [{ n, l: level or 0 = don't ask, same: 1 = also a city's name, k: colour, r: [ring, ...] }],
       cities: [[name, lon, lat, level, capital 0/1]], capitals: [[name, lon, lat, index of its region]] }
  ring = like world.json: [lon, lat, dlon, dlat, ...] in 1/q degrees."""
import io, json, math, os, re, sys, urllib.request, zipfile
import shapefile
from shapely import coverage_simplify
from shapely.geometry import shape, Point
from shapely.ops import unary_union
from shapely.affinity import translate
from shapely.validation import make_valid
from shapely.prepared import prep

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'games', 'countries')
BASE = 'https://naturalearth.s3.amazonaws.com/10m_cultural/'

# id, name in Natural Earth, how the parts are made: 'parts' as they are, 'region' joined by their region,
# 'none' one plain shape (the parts are out of date, or not names a child would know)
COUNTRIES = [
    ('ar', 'Argentina', 'parts'), ('au', 'Australia', 'parts'), ('at', 'Austria', 'parts'), ('be', 'Belgium', 'parts'), ('br', 'Brazil', 'parts'),
    ('ca', 'Canada', 'parts'), ('cl', 'Chile', 'parts'), ('cn', 'China', 'parts'), ('co', 'Colombia', 'parts'), ('dk', 'Denmark', 'parts'), ('eg', 'Egypt', 'parts'),
    ('fi', 'Finland', 'parts'), ('fr', 'France', 'region'), ('de', 'Germany', 'parts'), ('gr', 'Greece', 'parts'), ('is', 'Iceland', 'none'),
    ('in', 'India', 'parts'), ('id', 'Indonesia', 'none'), ('ie', 'Ireland', 'parts'), ('it', 'Italy', 'region'), ('jp', 'Japan', 'region'), ('ke', 'Kenya', 'none'),
    ('my', 'Malaysia', 'parts'), ('mx', 'Mexico', 'parts'), ('ma', 'Morocco', 'none'), ('np', 'Nepal', 'none'), ('nl', 'Netherlands', 'parts'),
    ('nz', 'New Zealand', 'parts'), ('ng', 'Nigeria', 'parts'), ('no', 'Norway', 'none'), ('pk', 'Pakistan', 'parts'), ('pe', 'Peru', 'parts'), ('ph', 'Philippines', 'none'),
    ('pl', 'Poland', 'parts'), ('pt', 'Portugal', 'parts'), ('ru', 'Russia', 'parts'), ('sa', 'Saudi Arabia', 'parts'), ('za', 'South Africa', 'parts'),
    ('kr', 'South Korea', 'parts'), ('es', 'Spain', 'region'), ('lk', 'Sri Lanka', 'none'), ('se', 'Sweden', 'parts'), ('ch', 'Switzerland', 'parts'),
    ('th', 'Thailand', 'parts'), ('tr', 'Turkey', 'parts'), ('gb', 'United Kingdom', 'geonunit'), ('us', 'United States of America', 'parts'), ('vn', 'Vietnam', 'none'),
]
# names as children learn them
NAMES = {
    'Piemonte': 'Piedmont', 'Lombardia': 'Lombardy', 'Toscana': 'Tuscany', 'Sicily': 'Sicily', 'Sicilia': 'Sicily', 'Sardegna': 'Sardinia', 'Puglia': 'Apulia',
    "Valle d'Aosta": 'the Aosta Valley', 'Trentino-Alto Adige': 'South Tyrol and Trentino', 'Friuli-Venezia Giulia': 'Friuli Venezia Giulia',
    'Castilla y León': 'Castile and León', 'Castilla-La Mancha': 'Castile-La Mancha', 'Cataluña': 'Catalonia', 'Andalucía': 'Andalusia', 'Aragón': 'Aragon',
    'País Vasco': 'the Basque Country', 'Foral de Navarra': 'Navarre', 'Islas Baleares': 'the Balearic Islands', 'Canary Is.': 'the Canary Islands',
    'Islas Canarias': 'the Canary Islands', 'Comunidad de Madrid': 'Madrid', 'Región de Murcia': 'Murcia', 'Valenciana': 'Valencia', 'Bretagne': 'Brittany', 'Normandie': 'Normandy',
    'Corse': 'Corsica', 'Hauts-de-France': 'Hauts-de-France', "Provence-Alpes-Côte-d'Azur": 'Provence and the Riviera', 'Bourgogne-Franche-Comté': 'Burgundy',
    'Kinki': 'Kansai', 'Federal Capital Territory': '', 'Autonomous City of Buenos Aires': '', 'Federal District': '', 'Free State': 'the Free State',
    'Cusco Departament': 'Cusco', 'Free Hanseatic City of Bremen': 'Bremen', 'Thessalia': 'Thessaly', 'Centre Macedonia': 'Central Macedonia', 'Mount Athos': '',
    'Archipelago of Saint Andréws': '', 'Dún Laoghaire–Rathdown': '', 'Fingal': '', 'South Dublin': '', 'Islamabad Capital Territory': '', 'Al Madinah Region': 'Medina', 'Makkah Region': 'Mecca',
    'Masovian Voivodeship': 'Masovia', 'Warmian-Masurian Voivodeship': 'Warmia-Masuria', 'West Pomeranian Voivodeship': 'West Pomerania', 'Podlaskie Voivodeship': 'Podlasie',
    'Pomeranian Voivodeship': 'Pomerania', 'Lower Silesian Voivodeship': 'Lower Silesia', 'Kuyavian-Pomeranian Voivodeship': 'Kuyavia-Pomerania',
    'Podkarpackie Voivodeship': 'Subcarpathia', 'Silesian Voivodeship': 'Silesia', 'Świętokrzyskie Voivodeship': 'Holy Cross', 'Magellan and the Chilean Antarctic Region': 'Magallanes',
    'Federally Administered Tribal Areas': '', 'Capital Region of Denmark': '', 'Dadra and Nagar Haveli and Daman and Diu': '', 'Kashmir': 'Jammu and Kashmir', 'Brussels Capital Region': 'Brussels',
    'Federal Territory of Labuan': 'Labuan', 'Grisons': 'Graubünden', 'Mexico City': '',
}
# what the parts are called, when it is not 'state'
WORD = {'province': 'Argentina Belgium Canada China Netherlands Pakistan South_Africa Saudi_Arabia Sri_Lanka Thailand Turkey South_Korea',
        'region': 'Chile Denmark Finland France Greece Italy Japan Peru New_Zealand Russia Spain', 'canton': 'Switzerland', 'county': 'Ireland Sweden',
        'governorate': 'Egypt', 'department': 'Colombia', 'district': 'Portugal', 'country': 'United_Kingdom', 'voivodeship': 'Poland'}
# the capital of each part: written down here, because the ones in Natural Earth are not all right
CAPITALS = {
    'India': 'Rajasthan=Jaipur|Madhya Pradesh=Bhopal|Maharashtra=Mumbai|Uttar Pradesh=Lucknow|Gujarat=Gandhinagar@72.64,23.22|Karnataka=Bengaluru|Andhra Pradesh=Amaravati@80.52,16.54|Odisha=Bhubaneswar@85.82,20.30|Chhattisgarh=Raipur|Tamil Nadu=Chennai|Telangana=Hyderabad|Bihar=Patna|West Bengal=Kolkata|Arunachal Pradesh=Itanagar|Assam=Dispur|Jharkhand=Ranchi|Ladakh=Leh|Himachal Pradesh=Shimla|Uttarakhand=Dehradun|Jammu and Kashmir=Srinagar|Kerala=Thiruvananthapuram|Meghalaya=Shillong|Manipur=Imphal|Mizoram=Aizawl|Nagaland=Kohima|Tripura=Agartala|Sikkim=Gangtok|Goa=Panaji',
    'Germany': 'Bavaria=Munich|Lower Saxony=Hanover|North Rhine-Westphalia=Düsseldorf|Baden-Württemberg=Stuttgart|Brandenburg=Potsdam|Mecklenburg-Western Pomerania=Schwerin|Saxony-Anhalt=Magdeburg|Hesse=Wiesbaden|Rhineland-Palatinate=Mainz|Saxony=Dresden|Schleswig-Holstein=Kiel|Thuringia=Erfurt|Saarland=Saarbrücken',
    'United States of America': 'Alabama=Montgomery|Alaska=Juneau|Arizona=Phoenix|Arkansas=Little Rock|California=Sacramento|Colorado=Denver|Connecticut=Hartford|Delaware=Dover|Florida=Tallahassee|Georgia=Atlanta|Hawaii=Honolulu|Idaho=Boise|Illinois=Springfield|Indiana=Indianapolis|Iowa=Des Moines|Kansas=Topeka|Kentucky=Frankfort|Louisiana=Baton Rouge|Maine=Augusta|Maryland=Annapolis|Massachusetts=Boston|Michigan=Lansing|Minnesota=Saint Paul@-93.09,44.95|Mississippi=Jackson|Missouri=Jefferson City|Montana=Helena|Nebraska=Lincoln|Nevada=Carson City|New Hampshire=Concord|New Jersey=Trenton|New Mexico=Santa Fe|New York=Albany|North Carolina=Raleigh|North Dakota=Bismarck|Ohio=Columbus|Oklahoma=Oklahoma City|Oregon=Salem|Pennsylvania=Harrisburg|Rhode Island=Providence|South Carolina=Columbia|South Dakota=Pierre|Tennessee=Nashville|Texas=Austin|Utah=Salt Lake City|Vermont=Montpelier|Virginia=Richmond|Washington=Olympia|West Virginia=Charleston|Wisconsin=Madison|Wyoming=Cheyenne',
    'Canada': 'Nunavut=Iqaluit|Northwest Territories=Yellowknife|Quebec=Quebec City|Ontario=Toronto|British Columbia=Victoria|Alberta=Edmonton|Manitoba=Winnipeg|Saskatchewan=Regina|Yukon=Whitehorse|Newfoundland and Labrador=St. John\'s|New Brunswick=Fredericton|Nova Scotia=Halifax|Prince Edward Island=Charlottetown',
    'Australia': 'Western Australia=Perth|Queensland=Brisbane|Northern Territory=Darwin|South Australia=Adelaide|New South Wales=Sydney|Victoria=Melbourne|Tasmania=Hobart',
    'Austria': 'Lower Austria=St. Pölten@15.63,48.20|Styria=Graz|Tyrol=Innsbruck|Upper Austria=Linz|Carinthia=Klagenfurt|Burgenland=Eisenstadt|Vorarlberg=Bregenz',
    'China': 'Xinjiang=Ürümqi|Inner Mongolia=Hohhot|Tibet=Lhasa|Qinghai=Xining|Heilongjiang=Harbin|Sichuan=Chengdu|Gansu=Lanzhou|Yunnan=Kunming|Jilin=Changchun|Guangxi=Nanning|Shaanxi=Xi’an|Hebei=Shijiazhuang|Hunan=Changsha|Hubei=Wuhan|Henan=Zhengzhou|Shanxi=Taiyuan|Guizhou=Guiyang|Liaoning=Shenyang@123.43,41.80|Shandong=Jinan|Guangdong=Guangzhou|Jiangxi=Nanchang|Anhui=Hefei|Fujian=Fuzhou|Jiangsu=Nanjing|Zhejiang=Hangzhou|Ningxia=Yinchuan|Hainan=Haikou',
    'Brazil': 'Amazonas=Manaus|Pará=Belém|Mato Grosso=Cuiabá|Minas Gerais=Belo Horizonte|Bahia=Salvador|Mato Grosso do Sul=Campo Grande|Goiás=Goiânia|Maranhão=São Luís|Rio Grande do Sul=Porto Alegre|Tocantins=Palmas|Piauí=Teresina|Rondônia=Porto Velho|Roraima=Boa Vista|Paraná=Curitiba|Acre=Rio Branco|Ceará=Fortaleza|Amapá=Macapá|Santa Catarina=Florianópolis|Pernambuco=Recife|Paraíba=João Pessoa|Rio Grande do Norte=Natal|Espírito Santo=Vitória|Alagoas=Maceió|Sergipe=Aracaju',
    'Mexico': 'Sonora=Hermosillo|Coahuila=Saltillo|Tamaulipas=Ciudad Victoria|Jalisco=Guadalajara|Baja California=Mexicali|Baja California Sur=La Paz|Chiapas=Tuxtla Gutiérrez|Veracruz=Xalapa|Nuevo León=Monterrey|Guerrero=Chilpancingo|Sinaloa=Culiacán|Michoacán=Morelia|Quintana Roo=Chetumal|Yucatán=Mérida|Nayarit=Tepic|Tabasco=Villahermosa|State of Mexico=Toluca|Hidalgo=Pachuca|Morelos=Cuernavaca',
    'Netherlands': 'North Brabant=\'s-Hertogenbosch|Gelderland=Arnhem|Friesland=Leeuwarden|North Holland=Haarlem|Overijssel=Zwolle|South Holland=The Hague|Drenthe=Assen|Flevoland=Lelystad@5.475,52.518|Limburg=Maastricht|Zeeland=Middelburg',
    'Belgium': 'Hainaut=Mons|West Flanders=Bruges|East Flanders=Ghent|Limburg=Hasselt|Flemish Brabant=Leuven@4.70,50.88|Luxembourg=Arlon|Walloon Brabant=Wavre@4.61,50.72',
    'Poland': 'Masovia=Warsaw|Greater Poland=Poznań|Warmia-Masuria=Olsztyn|West Pomerania=Szczecin|Podlasie=Białystok|Pomerania=Gdańsk|Lower Silesia=Wrocław|Subcarpathia=Rzeszów|Lesser Poland=Kraków|Silesia=Katowice|Holy Cross=Kielce',
    'Switzerland': 'Graubünden=Chur|Valais=Sion|Vaud=Lausanne|Ticino=Bellinzona|Aargau=Aarau|Thurgau=Frauenfeld|Jura=Delémont|Uri=Altdorf|Basel-Landschaft=Liestal|Obwalden=Sarnen|Nidwalden=Stans',
    'Italy': 'Piedmont=Turin|Lombardy=Milan|Sicily=Palermo|Tuscany=Florence|Emilia-Romagna=Bologna|Sardinia=Cagliari|Veneto=Venice|Apulia=Bari|Lazio=Rome|South Tyrol and Trentino=Trento|Calabria=Catanzaro|Campania=Naples|Abruzzo=L\'Aquila@13.40,42.35|Basilicata=Potenza|Marche=Ancona|Umbria=Perugia|Friuli Venezia Giulia=Trieste|Liguria=Genoa|Molise=Campobasso',
    'France': 'Nouvelle-Aquitaine=Bordeaux|Occitanie=Toulouse|Auvergne-Rhône-Alpes=Lyon|Grand Est=Strasbourg|Burgundy=Dijon|Centre-Val de Loire=Orléans|Hauts-de-France=Lille|Pays de la Loire=Nantes|Normandy=Rouen|Provence and the Riviera=Marseille|Brittany=Rennes|Île-de-France=Paris|Corsica=Ajaccio',
    'Spain': 'Castile and León=Valladolid|Andalusia=Seville|Castile-La Mancha=Toledo|Aragon=Zaragoza|Extremadura=Mérida@-6.35,38.92|Catalonia=Barcelona|Galicia=Santiago de Compostela@-8.545,42.88|Asturias=Oviedo|Navarre=Pamplona|the Basque Country=Vitoria|Cantabria=Santander|La Rioja=Logroño|the Balearic Islands=Palma',
    'South Africa': 'Northern Cape=Kimberley|Eastern Cape=Bhisho|Western Cape=Cape Town|the Free State=Bloemfontein|Limpopo=Polokwane|KwaZulu-Natal=Pietermaritzburg|Mpumalanga=Mbombela|Gauteng=Johannesburg',
    'Malaysia': 'Sarawak=Kuching|Sabah=Kota Kinabalu|Pahang=Kuantan|Perak=Ipoh|Johor=Johor Bahru|Kelantan=Kota Baharu|Terengganu=Kuala Terengganu|Kedah=Alor Setar|Selangor=Shah Alam|Negeri Sembilan=Seremban|Penang=George Town|Perlis=Kangar',
    'Argentina': 'Santa Cruz=Río Gallegos|Chubut=Rawson|La Pampa=Santa Rosa|Buenos Aires=La Plata|Río Negro=Viedma|Chaco=Resistencia|Jujuy=San Salvador de Jujuy|Tierra del Fuego=Ushuaia|Misiones=Posadas|Entre Ríos=Paraná',
    'Pakistan': 'Balochistan=Quetta|Punjab=Lahore|Sindh=Karachi|Khyber Pakhtunkhwa=Peshawar|Gilgit-Baltistan=Gilgit',
    'United Kingdom': 'England=London|Scotland=Edinburgh|Wales=Cardiff|Northern Ireland=Belfast',
}
SKIP = {'Lord Howe Island', 'Macquarie Island', 'Ashmore and Cartier Islands', 'Jervis Bay Territory', 'Paracel Islands', 'Chatham Islands', 'Auckland Islands', 'Campbell Islands', 'Antipodes Islands', 'Bounty Islands', 'Snares Islands', 'Three Kings Islands', 'IJsselmeer', 'Zeeuwse meren'}
CITY = {'Grand Prairie': 'Grande Prairie', 'København': 'Copenhagen', 'Århus': 'Aarhus', 'Göteborg': 'Gothenburg', 'Antwerpen': 'Antwerp', 'Gent': 'Ghent', 'Brugge': 'Bruges', 'Luzern': 'Lucerne', 'Nürnberg': 'Nuremberg',
        'Ōsaka': 'Osaka', 'Québec': 'Quebec City', 'Iraklio': 'Heraklion', 'Kerkira': 'Corfu Town', 'Rodos': 'Rhodes Town', 'Hania': 'Chania', 'Patra': 'Patras', 'Ioanina': 'Ioannina', 'Bur Said': 'Port Said',
        'La Coruña': 'A Coruña', 'Simla': 'Shimla', 'Xian': 'Xi’an', 'Muineachan': 'Monaghan', 'Ros Comain': 'Roscommon', 'Siracusa': 'Syracuse', 'Castello': 'Castellón', 'Bandjarmasin': 'Banjarmasin',
        'Makkah': 'Mecca', 'Dehra Dun': 'Dehradun', 'Thiruvananthapuram': 'Thiruvananthapuram', 'Saint Gallen': 'St. Gallen', 'St. Paul': 'Saint Paul', 'Qal at Bishah': 'Bisha', 'Hail': 'Ha’il', 'İzmir': 'Izmir', 'İzmit': 'Izmit', 'Bangalore': 'Bengaluru', 'Calcutta': 'Kolkata', 'Bombay': 'Mumbai', 'Kiev': 'Kyiv', 'Washington, D.C.': 'Washington, D.C.', 'Frankfurt am Main': 'Frankfurt'}


def get(name):
    d = os.path.join(SRC, name)
    if not os.path.isdir(d):
        zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(BASE + name + '.zip', timeout=120).read())).extractall(d)
    return shapefile.Reader(os.path.join(d, name), encoding='utf-8')


def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for x in getattr(g, 'geoms', []) for p in polys(x)]


def rings(g, q, least):
    out = []
    for p in sorted(polys(g), key=lambda p: -p.area):
        if p.area < least and out: continue
        for r in [p.exterior] + [i for i in p.interiors if abs(shape({'type': 'Polygon', 'coordinates': [i.coords]}).area) > least]:
            d, px, py = [], 0, 0
            for k, (x, y) in enumerate(list(r.coords)[:-1]):
                x, y = round(x * q), round(y * q)
                if k and x == px and y == py: continue
                d += [x - px, y - py]; px, py = x, y
            if len(d) >= 6: out.append(d)
    return out


adm = {}
WANT = {c[1] for c in COUNTRIES if len(sys.argv) < 3 or c[0] in sys.argv[2].split(',')}
for sr in get('ne_10m_admin_1_states_provinces').iterShapeRecords():
    a = sr.record
    if a['admin'] in WANT and sr.shape.shapeType: adm.setdefault(a['admin'], []).append((a, make_valid(shape(sr.shape.__geo_interface__))))
places = {}
for r in get('ne_10m_populated_places').iterRecords(): places.setdefault(r['ADM0NAME'], []).append(r)

os.makedirs(OUT, exist_ok=True)
total = 0
only = sys.argv[2].split(',') if len(sys.argv) > 2 else None      # just these ids
for cid, name, how in COUNTRIES:
    if only and cid not in only: continue
    groups = {}
    for a, g in adm[name]:
        n = a['name_en'] or a['name'] or ''
        if n in SKIP or a['name'] in SKIP or 'ater' in (a['type_en'] or ''): continue
        if name == 'Russia': g = unary_union([translate(p, 360) if p.bounds[2] < 0 else p for p in polys(g)])   # past the date line
        key = n if how == 'parts' else a['region'] if how == 'region' else a['geonunit'] if how == 'geonunit' else ''
        groups.setdefault(key or '', []).append(g)
    parts = {k: unary_union(v) for k, v in groups.items()}
    # leave out far-away bits (French Guiana, the Azores, ...): farther from the main land than it is wide
    main = max(polys(unary_union(list(parts.values()))), key=lambda p: p.area)
    b = main.bounds; kx = math.cos(math.radians((b[1] + b[3]) / 2)); diag = math.hypot((b[2] - b[0]) * kx, b[3] - b[1])
    def far(p):
        c = p.bounds
        return math.hypot(max(0, b[0] - c[2], c[0] - b[2]) * kx, max(0, b[1] - c[3], c[1] - b[3])) > diag * (0.35 if name in ('New Zealand', 'Chile', 'Portugal', 'Norway') else 0.95)
    parts = {k: unary_union([p for p in polys(g) if not far(p) and p.area > main.area / 20000]) for k, g in parts.items()}
    parts = {k: g for k, g in parts.items() if not g.is_empty}
    keys = list(parts)
    tol = diag / 900
    shapes = coverage_simplify([parts[k] for k in keys], tol) if len(keys) > 1 else [parts[keys[0]].simplify(tol)]
    whole = unary_union(list(parts.values()))
    w = whole.bounds
    if w[2] - w[0] > 300:                # the Aleutian Islands cross the date line: leave those out
        parts = {k: unary_union([p for p in polys(g) if p.bounds[0] < 0]) for k, g in parts.items()}
        shapes = [unary_union([p for p in polys(g) if p.bounds[0] < 0]) for g in shapes]
        whole = unary_union(shapes); w = whole.bounds
    near = prep(whole.simplify(tol).buffer(0.1))
    q = 1000 if diag < 12 else 200 if diag < 50 else 50
    # cities: the biggest, not too close together
    cs, seen = [], set()
    for r in sorted(places.get(name, []), key=lambda r: (-(r['FEATURECLA'] == 'Admin-0 capital'), -r['POP_MAX'])):
        n = CITY.get(r['NAME'], r['NAME']).strip('\u200e ')
        lon, lat = r['LONGITUDE'], r['LATITUDE']
        if name == 'Russia' and lon < 0: lon += 360
        if n in seen or not near.contains(Point(lon, lat)): continue
        if any(math.hypot((c[1] - lon) * kx, c[2] - lat) < diag * 0.022 for c in cs): continue
        seen.add(n)
        i = len(cs)
        cs.append([n, round(lon, 3), round(lat, 3), 1 if i < 7 else 2 if i < 18 else 3, 1 if r['FEATURECLA'] == 'Admin-0 capital' else 0])
        if len(cs) >= 34: break
    # the capital of each part, also the small ones: [name, lon, lat, number of the part]
    caps = []
    regs = sorted(zip(keys, shapes), key=lambda t: -t[1].area)
    small = [k for k, g in regs]
    colour = {}
    out = []
    for i, (k, g) in enumerate(regs):
        used = {colour[j] for j, h in regs[:i] if h.intersects(g)}
        free = [c for c in range(6) if c not in used]
        colour[k] = free[i % min(len(free), 4)] if free else 0
        n = NAMES[k] if k in NAMES else re.sub(r' (Province|State|Region|Governorate|Voivodeship|County|Oblast)$|^(Province|Region|County) of ', '', k)
        if n == name: n = ''
        plain = not n or re.fullmatch(r'(North|South|East|West|Central|Eastern|Western|Northern|Southern|Capital)( .*(Region|Province))?', n)
        out.append({'n': n, 'l': 0 if plain else 1 if i < 5 or how == 'geonunit' else 2 if i < 14 else 3, 'k': colour[k], 'r': rings(g, q, tol * tol * 3)})
        if n in seen: out[-1]['same'] = 1     # a city has this name too: only asked when the topic is the parts
    spot = {}
    for r in sorted(places.get(name, []), key=lambda r: -r['POP_MAX']): spot.setdefault((CITY.get(r['NAME'], r['NAME'])), []).append((r['LONGITUDE'], r['LATITUDE']))
    for e in filter(None, CAPITALS.get(name, '').split('|')):
        part, c = e.split('=')
        i = next((i for i, o in enumerate(out) if o['n'] == part), None)
        if '@' in c: at = [tuple(map(float, c.split('@')[1].split(',')))]
        else: at = spot.get(c, [])
        at = [p for p in at if i is not None and regs[i][1].buffer(diag * 0.01).contains(Point(p))]
        if not at: print('  ?? no capital', e); continue
        caps.append([c.split('@')[0], round(at[0][0], 3), round(at[0][1], 3), i])
    word = next((k for k, v in WORD.items() if name.replace(' ', '_') in v.split()), 'state')
    f = os.path.join(OUT, cid + '.json')
    json.dump({'n': name, 'view': [round(x, 2) for x in w], 'main': [round(x, 2) for x in b], 'q': q, 'word': word, 'regions': out, 'cities': cs, 'capitals': caps}, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    total += os.path.getsize(f)
    print(cid, os.path.getsize(f) // 1024, 'KB', [round(x, 1) for x in w], '|', ', '.join(o['n'] + ':' + str(o['l']) for o in out if o['l']), '| caps', ', '.join(c[0] + '=' + out[c[3]]['n'] for c in caps), '|', ', '.join(c[0] for c in cs))
print(len(COUNTRIES), 'countries', total // 1024, 'KB')
