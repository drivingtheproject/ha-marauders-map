#!/usr/bin/env python3
"""Makes app/games/cities/*.json: the maps for "One city" in the World Map game (water, parks and main roads, no names).
The results are committed; run this again after adding a city to app/games/cities.js:
  pip install shapely pyarrow
  python3 professorhome/tools/city-maps.py [id,id,...]
Data: Overture Maps, read straight from its public bucket. It comes from OpenStreetMap, so the game shows
"© OpenStreetMap contributors, Overture Maps" on these maps (ODbL).

Out: { view: [w, s, e, n], q, water: [ring, ...], parks: [ring, ...], roads: [[line, ...] big, [line, ...] small] }
  ring and line like world.json: [lon, lat, dlon, dlat, ...] in 1/q degrees. Rings are filled even-odd."""
import json, math, os, pickle, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from shapely import from_wkb, make_valid
from shapely.geometry import box
from shapely.ops import linemerge, unary_union

REL = '2026-12-16.0'
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'games')
CACHE = os.environ.get('CITY_CACHE')          # a folder that keeps what was downloaded
LAND = ['park', 'protected', 'recreation', 'golf', 'cemetery']
ROADS = ['motorway', 'trunk', 'primary', 'secondary']

cities = json.loads(subprocess.check_output(['node', '-e', 'global.PH={};require(process.argv[1]);console.log(JSON.stringify(PH.WORLD_CITIES))', os.path.join(APP, 'cities.js')]))
if len(sys.argv) > 1: cities = [c for c in cities if c['id'] in sys.argv[1].split(',')]


def view(c, m=0.12):
    xs, ys = [s[3] for s in c['sights']], [s[4] for s in c['sights']]
    k = math.cos(math.radians((min(ys) + max(ys)) / 2))
    w, h = (max(xs) - min(xs)) * k, max(ys) - min(ys)
    W = max(w, h * 1.9) * (1 + 2 * m); H = max(h * (1 + 2 * m), W / 1.9)
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    return [cx - W / 2 / k, cy - H / 2, cx + W / 2 / k, cy + H / 2]


VIEWS = {c['id']: view(c) for c in cities}


def fetch(theme, typ, field, keep):
    """Every row of this kind inside a city's view: { id: [(subtype, class, wkb), ...] }"""
    if CACHE and os.path.exists(os.path.join(CACHE, typ + '.pkl')): return pickle.load(open(os.path.join(CACHE, typ + '.pkl'), 'rb'))
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
    files = [f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/{REL}/theme={theme}/type={typ}')) if f.size]
    K = ('xmin', 'ymin', 'xmax', 'ymax')

    def groups(f):                            # only the blocks whose bounds touch a city
        md = pq.ParquetFile(f, filesystem=s3).metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ix, out = [names.index('bbox.' + k) for k in K], []
        for g in range(md.num_row_groups):
            t = [md.row_group(g).column(i).statistics for i in ix]
            if any(t[0].min <= v[2] and t[2].max >= v[0] and t[1].min <= v[3] and t[3].max >= v[1] for v in VIEWS.values()): out.append((f, g))
        return out

    def read(fg):
        t = pq.ParquetFile(fg[0], filesystem=s3).read_row_group(fg[1], columns=['subtype', 'class', 'bbox', 'geometry'])
        if keep: t = t.filter(pc.is_in(t[field], value_set=pa.array(keep)))
        b = t['bbox'].combine_chunks(); X = [b.field(k) for k in K]; out = []
        for i, v in VIEWS.items():
            m = pc.and_(pc.and_(pc.less_equal(X[0], v[2]), pc.greater_equal(X[2], v[0])), pc.and_(pc.less_equal(X[1], v[3]), pc.greater_equal(X[3], v[1])))
            out.append((i, [(r['subtype'], r['class'], r['geometry']) for r in t.filter(m).drop(['bbox']).to_pylist()]))
        return out
    res = {i: [] for i in VIEWS}
    with ThreadPoolExecutor(24) as ex: todo = [x for g in ex.map(groups, files) for x in g]
    with ThreadPoolExecutor(10) as ex:
        for out in ex.map(read, todo):
            for i, rows in out: res[i] += rows
    if CACHE: pickle.dump(res, open(os.path.join(CACHE, typ + '.pkl'), 'wb'))
    return res


def parts(g, kind):
    if g.is_empty: return []
    if g.geom_type == kind: return [g]
    return [p for x in getattr(g, 'geoms', []) for p in parts(x, kind)]


def enc(coords, q, closed):
    d, px, py = [], 0, 0
    pts = list(coords)[:-1] if closed else list(coords)
    for k, p in enumerate(pts):
        x, y = round(p[0] * q), round(p[1] * q)
        if k and x == px and y == py: continue
        d += [x - px, y - py]; px, py = x, y
    return d


water, land, road = fetch('base', 'water', 'subtype', None), fetch('base', 'land_use', 'subtype', LAND), fetch('transportation', 'segment', 'class', ROADS)
os.makedirs(os.path.join(APP, 'cities'), exist_ok=True)


def make(c):
    v = VIEWS[c['id']]; clip = box(*v); W = v[2] - v[0]
    tol, q = W / 2600, round(4000 / W)                  # about half a pixel on a wide screen, zoomed in twice

    def area(rows, least, skip=()):
        g = [make_valid(from_wkb(w)) for s, k, w in rows if s not in skip and k not in skip]
        g = unary_union([p for x in g for p in parts(x.intersection(clip), 'Polygon') if p.area > least / 4])
        g = g.buffer(tol).buffer(-tol).simplify(tol)    # close little gaps
        out = []
        for p in parts(g, 'Polygon'):
            if p.area < least: continue
            out += [enc(r.coords, q, True) for r in [p.exterior] + [i for i in p.interiors if box(*i.bounds).area > least]]
        return [r for r in out if len(r) >= 6]

    def lines(classes, least):
        g = unary_union([x for s, k, w in road[c['id']] if s == 'road' and k in classes for x in parts(from_wkb(w).intersection(clip), 'LineString')])
        g = linemerge(g) if g.geom_type == 'MultiLineString' else g
        return [r for r in (enc(p.simplify(tol).coords, q, False) for p in parts(g, 'LineString') if p.length > least) if len(r) >= 4]
    least = W * W / 90000
    small = ['secondary'] if W < 0.3 else []
    out = {'view': [round(x, 4) for x in v], 'q': q,
           'water': area(water[c['id']], least / 3, ('human_made', 'stream', 'spring', 'physical')),
           'parks': area(land[c['id']], least, ('marina', 'pitch', 'stadium', 'track')),
           'roads': [lines(['motorway', 'trunk'], tol * 4), lines(['primary'] + small, tol * 6)]}
    f = os.path.join(APP, 'cities', c['id'] + '.json')
    json.dump(out, open(f, 'w'), separators=(',', ':'))
    return c['id'], os.path.getsize(f) // 1024, round(W, 2), len(out['water']), len(out['parks']), [len(x) for x in out['roads']]


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(min(4, os.cpu_count())) as pool:
        for x in pool.imap_unordered(make, cities): print(*x, flush=True)
