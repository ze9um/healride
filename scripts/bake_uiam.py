# 춘천 코스 자료 굽기: python3 scripts/bake_uiam.py <자료 폴더> [uiam|soyang]
# 길·건물·물가·숲: Overture Maps (OpenStreetMap, ODbL), 땅 높이: AWS Terrain Tiles, 지붕 색: Copernicus Sentinel-2
# 자료 폴더에는 scripts/fetch_uiam.py 로 받은 parquet과 sat.tif 를 둔다
import sys, os, json, math, collections, heapq, numpy as np, pyarrow.parquet as pq, shapely
from shapely.geometry import Point, LineString, Polygon
from shapely.ops import unary_union
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bake_dem import grid
SRC = os.path.abspath(sys.argv[1]) + '/'; WHO = (sys.argv[2:] or ['uiam'])[0]; SOY = WHO == 'soyang'; ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/..') + '/'; os.chdir(SRC)
KX = 40075016.7 / 360 * math.cos(math.radians(37.911 if SOY else 37.86)); KY = 110985.
LAT, LON, WORLD = (37.911, 127.7568, 8192) if SOY else (37.86 + 2190 / KY, 127.6764 + 2038 / KX, 12288)  # 한 바퀴의 가운데
X = lambda lo: (lo - LON) * KX
Z = lambda la: -(la - LAT) * KY
load = lambda n: pq.read_table(SRC + n + '.parquet').to_pylist()
def geom(p): return shapely.transform(shapely.force_2d(shapely.from_wkb(p['geometry'])), lambda a: np.c_[X(a[:, 0]), Z(a[:, 1])])
name = lambda p: (p.get('names') or {}).get('primary') or ''
seg = [(p, geom(p)) for p in load('cc') if p['subtype'] == 'road']
# ---------- 길 찾기 ----------
def graph(cost):
    G = collections.defaultdict(list)
    for p, g in seg:
        k = cost(p)
        if not k: continue
        c = [(round(x, 2), round(y, 2)) for x, y in g.coords]
        for a, b in zip(c, c[1:]): d = math.dist(a, b); G[a].append((b, d * k)); G[b].append((a, d * k))
    return G
def route(G, pts):
    out = []; key = list(G); K = np.array(key); w = [key[np.hypot(*(K - q).T).argmin()] for q in pts]
    for s, t in zip(w, w[1:]):
        D, P, q = {s: 0}, {}, [(0, s)]
        while q:
            d, u = heapq.heappop(q)
            if u == t: break
            if d > D[u]: continue
            for v, c in G[u]:
                if d + c < D.get(v, 1e18): D[v] = d + c; P[v] = u; heapq.heappush(q, (d + c, v))
        r = [t]
        while r[-1] != s: r.append(P[r[-1]])
        out += r[::-1][bool(out):]
    return np.array(out)
def even(P, ds):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = max(2, round(s[-1] / ds)); u = np.linspace(0, s[-1], n + 1); return np.c_[np.interp(u, s, P[:, 0]), np.interp(u, s, P[:, 1])]
def blur(P, sig, keep=True):
    r = min(int(sig * 3), len(P) - 2); k = np.exp(-.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum(); f = lambda v: np.convolve(np.r_[2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2:-r - 2:-1]], k, 'valid'); return np.c_[tuple(f(c) for c in P.T)] if P.ndim > 1 else f(P)
BAN = {'track', 'path', 'steps', 'service', 'motorway'}
pt = lambda lo, la: (X(lo), Z(la))
# 의암호 순환 자전거길 한 바퀴(uiam_loop.json: 10 m 간격, 동경 127.70 북위 37.88에서 잰 m). 현암리에서 떠나 의암댐 → 스카이워크 → 공지천 → 소양2교 → 신매대교 → 서면을 거쳐 돌아온다. 호수는 늘 왼쪽이다
loop = None if SOY else np.roll(np.array(json.load(open(ROOT + 'scripts/uiam_loop.json'))).T[:-1], -1140, 0); loop = loop if SOY else np.c_[X(127.70 + loop[:, 0] / (111320 * math.cos(math.radians(37.88)))), Z(37.88 + loop[:, 1] / 111000)]
def ring(P, ds, sig):  # 닫힌 길을 고르게 나누고 매끈하게 한다. 이음매가 남지 않게 앞뒤를 겹친 뒤 잘라 낸다
    Q = np.r_[P[-60:], P, P[:60]]; Q = blur(even(Q, ds), sig); 
    i0 = np.hypot(*(Q[:2000] - P[0]).T).argmin(); i1 = len(Q) - 2000 + np.hypot(*(Q[-2000:] - P[0]).T).argmin(); R = Q[i0:i1 + 1].copy(); g = R[-1] - R[0]; w = np.clip((np.arange(len(R)) - (len(R) - 40)) / 39, 0, 1); R -= g * w[:, None]; return R
def despur(P):  # 막다른 샛길로 들어갔다 되돌아 나온 곳을 잘라 낸다
    P = even(P, 4); i = 0; out = []
    while i < len(P):
        out.append(P[i]); D = np.hypot(*(P[i + 5:i + 45] - P[i]).T); k = np.where(D < 7)[0]; i = i + 5 + int(k[-1]) if len(k) else i + 1
    return np.array(out)
def ease(P, R=14):  # 자전거로 돌 수 없게 꺾인 곳만 풀어 반지름 R m 이상으로 만든다. 나머지는 거의 그대로다
    for _ in range(6000):
        if _ % 25 == 0: P = even(np.r_[P, P[:1]], 2)[:-1]  # 점이 몰리면 덜 꺾인 것으로 잘못 잰다
        t = np.roll(P, -3, 0) - P; u = P - np.roll(P, 3, 0); a = np.abs((np.arctan2(t[:, 1], t[:, 0]) - np.arctan2(u[:, 1], u[:, 0]) + np.pi) % (2 * np.pi) - np.pi); w = np.clip(a * R / 6 - 1, 0, 1)
        if a.max() < 6.3 / R: break
        w = np.maximum.reduce([np.roll(w, k) for k in range(-6, 7)]); P = P + w[:, None] * .5 * ((np.roll(P, -3, 0) + np.roll(P, 3, 0)) / 2 - P)
    print('꺾임 풀기', _, '번, 가장 급한 반지름', round(6 / a.max(), 1)); return P
if SOY:  # 소양강 순환: 소양2교 남쪽에서 떠나 남쪽 둑을 거슬러 오르고, 윗샘밭교를 건너 북쪽 둑과 우두강둑길로 돌아온다. 강은 늘 왼쪽이다
    G = graph(lambda p: 0 if p['class'] in BAN else 1 if p['class'] == 'cycleway' else 3 if p['class'] == 'footway' else 1.8)
    loop = route(G, [(-2600, 1890), pt(127.7370, 37.8926), pt(127.760, 37.9236), pt(127.790, 37.9273), pt(127.760, 37.926), pt(127.7425, 37.9183), (-2500, 1375), (-2600, 1890)])[:-1]; loop = np.roll(even(np.r_[loop, loop[:1]], 4)[:-1], -30, 0)
path = ring(despur(loop), 2, 5); path = path[:-1]
path = ease(path)
path = np.r_[path, path[:1]]; path = even(path, 2); path = path[:len(path) - (len(path) - 1) % 3]; path[-1] = path[0]
car = graph(lambda p: 0 if p['class'] in BAN | {'cycleway', 'footway'} else 1 if name(p) in ('박사로', 'Baksa-ro') or '403' in str(p['routes']) else 5)
on_ = lambda s: tuple(path[int(s / 2) % (len(path) - 1)])
road = None if SOY else route(car, [on_(20060), on_(20640), on_(20968), on_(294), pt(127.6871, 37.8870), pt(127.6735, 37.8571), pt(127.6735, 37.8397), pt(127.6715, 37.8352)])
road = road if SOY else even(blur(even(road, 2), 4), 4)
city = graph(lambda p: {'primary': 1, 'secondary': 1, 'tertiary': 1, 'residential': 1.6, 'unclassified': 1.6}.get(p['class'], 0))
# 소양강 코스의 나란한 차도 [이름, 처음, 끝]
SIDES = [['소양강로', 60, 5150], ['솔밭길', 6420, 7420], ['양정교', 7480, 8640], ['윗샘밭교', 8690, 9085], ['신북 둑길', 10560, 12700], ['소양2교', 17330, 18040]]
# ---------- 땅 ----------
from PIL import ImageDraw; from scipy.ndimage import distance_transform_edt as edt
water = [geom(p).buffer(0) for p in load('water') if shapely.from_wkb(p['geometry']).geom_type.endswith('Polygon')]; water = [w for w in water if w.area > 2000] + ([] if SOY else [shapely.box(-2188, 4780, -1956, 4925)])  # 지도의 호수는 댐 조금 앞에서 끝난다
n = WORLD // 16 + 1; H = grid(LAT, LON, WORLD / 2, 16); H = np.clip(H, 40, 900)
def fill(polys, c, val=1, base=None):  # c m 격자에 다각형을 칠한다
    k = WORLD // c + 1; im = base or Image.new('L', (k, k)); d = ImageDraw.Draw(im); q = lambda r: [tuple(v) for v in (np.asarray(r.coords) + WORLD / 2) / c]
    for P in polys:
        for g in getattr(P, 'geoms', [P]):
            if g.geom_type != 'Polygon' or g.is_empty: continue
            if g.interiors:
                m = Image.new('1', (k, k)); e = ImageDraw.Draw(m); e.polygon(q(g.exterior), fill=1); [e.polygon(q(h), fill=0) for h in g.interiors]; im.paste(val, mask=m)
            else: d.polygon(q(g.exterior), fill=val)
    return im
w2 = np.asarray(fill(water, 2)) > 0; sd = np.where(w2, -edt(w2), edt(~w2))[::4, ::4] * 2.; m = WORLD // 8 + 1; u = np.linspace(-WORLD / 2, WORLD / 2, m); gx, gz = np.meshgrid(u, u)
CL = {'forest': 1, 'shrub': 1, 'crop': 2, 'grass': 3, 'urban': 4, 'barren': 5, 'wetland': 6}; ci = None
for p in sorted(load('lcov'), key=lambda p: p['subtype'] != 'forest'): ci = fill([geom(p)], 8, CL.get(p['subtype'], 0), ci)
cls = np.asarray(ci).copy()
lake = np.median(H[(sd[::2, ::2] < -40) & (gz[::2, ::2] > 800)]) if SOY else np.median(H[(sd[::2, ::2] < -40) & (gz[::2, ::2] < 3690) & (gz[::2, ::2] > 0)]); print('호수면', lake, '종류', np.bincount(cls.ravel()))
WL = float(round(lake, 1))
def at(A, x, z, c): 
    i = np.clip((x + WORLD / 2) / c, 0, len(A) - 1.001); j = np.clip((z + WORLD / 2) / c, 0, len(A) - 1.001); a, b = i.astype(int), j.astype(int); f, g = i - a, j - b
    return (A[b, a] * (1 - f) + A[b, a + 1] * f) * (1 - g) + (A[b + 1, a] * (1 - f) + A[b + 1, a + 1] * f) * g
# ---------- 길 높이: 호숫가 표고 자료는 옆 산비탈에 끌려 올라가므로 수면에서 잰 높이를 줄여 쓴다 ----------
def wblur(v, sig): k = int(sig * 4); return blur(np.r_[v[-k - 1:-1], v, v[1:k + 1]], sig)[k:-k]  # 닫힌 값
h = at(H, path[:, 0], path[:, 1], 16) - WL; y = np.clip(h * .42, 4.6 if SOY else 3.4, 9 if SOY else 11); d = at(sd, path[:, 0], path[:, 1], 8)
line = LineString(path); sdp = d
# 지도의 다리 자료로 길이를 바로잡는다: [처음, 끝, 종류] (deck 물가 나무 데크, road 차도 겸용 신연교, bike 자전거 다리)
near = [(p, geom(p)) for p in load('infra') if p['class'] == 'bridge' and p['geometry']]; near = [(p, g) for p, g in near if g.geom_type == 'LineString' and g.distance(line) < 14]; spans = []
def along(g): q = [line.project(Point(c)) for c in shapely.get_coordinates(g)]; return min(q), max(q)
for p, g in near:
    a, b = along(g)
    if g.distance(line) > (8 if g.length < 40 else 3) or g.length < 20 or b - a < g.length * .8 or b - a > g.length * 1.3 or '평화로' in name(p): continue
    par = [q for q, h in near if h is not g and h.length > 80 and 5 < shapely.distance(h, line.interpolate((a + b) / 2)) < 14]
    spans.append([round(a), round(b), 'side' if par else 'road' if not name(p) and g.length > 200 else 'deck' if g.length > (100 if SOY else 200) else 'bike'])
br = []
for b in sorted(spans):
    if br and b[0] < br[-1][1] - 5: br[-1][1] = max(br[-1][1], b[1])
    else: br.append(b)
print('다리', br)
for a, b, k in br:  # 큰 다리는 물 위로 높이 지나간다
    if k == 'side': y[a // 2 - 6:b // 2 + 6] = np.maximum(y[a // 2 - 6:b // 2 + 6], 8.5 if b - a > 300 else 5.2)
y = wblur(y, 45); y[-1] = y[0]
# 차도: 자전거길 오른쪽(산 쪽)에 붙어 가는 곳은 6.2 m 간격을 지킨다
from scipy.spatial import cKDTree
tan = np.gradient(path, axis=0); tan /= np.hypot(*tan.T)[:, None]; right = np.c_[-tan[:, 1], tan[:, 0]]; KT = cKDTree(path)
def beside(road, wins, low=3.4):
    road = even(road, 4); ok = lambda I: np.any([(I * 2 >= a) & (I * 2 <= b) for a, b in wins], 0)
    for _ in range(6):
        D, I = KT.query(road); lat = ((road - path[I]) * right[I]).sum(1); push = np.where((D < 14) & ok(I), np.maximum(0, 7.1 - lat), 0); road = even(blur(road + right[I] * push[:, None], 3), 4)
    D, I = KT.query(road); hh = at(H, road[:, 0], road[:, 1], 16) - WL; f = np.clip((D - 40) / 120, 0, 1); ry = blur(np.clip(hh * (.42 * (1 - f) + f), low, 60), 20); k = np.clip((D - 11) / 40, 0, 1); return road, blur(y[I] * (1 - k) + ry * k, 6), D
END = line.length
if SOY:
    side = {}
    for nm, a, b in SIDES:  # 나란히 가는 차도: 자전거길 오른쪽 9 m를 따라가는 길을 찾는다
        u = np.linspace(a, b, max(3, int((b - a) / 500) + 1)); c = [tuple(path[min(len(path) - 1, int(v / 2))] + right[min(len(path) - 1, int(v / 2))] * 9) for v in u]; side[nm] = beside(blur(even(route(city, c), 2), 4), [(a + 20, b - 20)])
else:
    old = next(g for p, g in seg if name(p) == '옛경춘로' and g.distance(line) < 15 and g.length > 1000); old = np.array(old.coords); old = old if KT.query(old[0])[1] < KT.query(old[-1])[1] else old[::-1]
    sy = next(b for b in br if b[2] == 'road')  # 신연교
    END = line.length; side = {'박사로': beside(road, [(0, sy[0] - 10), (20090, 21028), (END - 478, END)]), '옛경춘로': beside(old, [(sy[1] + 25, 7180)])}
    for nm, ab, win in [('공지천교', (12876, 13414), (12916, 13394)), ('소양2교', (15354, 17282), (15394, 17242))]:
        c = path[ab[0] // 2] + right[ab[0] // 2] * 9, path[(ab[0] + ab[1]) // 4] + right[(ab[0] + ab[1]) // 4] * 9, path[ab[1] // 2] + right[ab[1] // 2] * 9; side[nm] = beside(blur(even(route(city, c), 2), 4), [win])
D = np.concatenate([v[2] for v in side.values()])
if SOY:  # 자전거길을 덮는 끝토막은 잘라 낸다
    for k, v in side.items(): g = np.where(v[2] > 6.6)[0]; i, j = g[0], g[-1] + 1; side[k] = tuple(np.asarray(w)[i:j] for w in v); print(k, '가까운 자리', sorted({int(q * 2) // 20 * 20 for q in KT.query(side[k][0][side[k][2] < 6.6])[1]}) if (side[k][2] < 6.6).any() else '')
    D = np.concatenate([v[2] for v in side.values()])
for k, v in side.items(): print(k, '길이', len(v[0]) * 4, '최소 간격', round(v[2].min(), 2), '가장 가까운 자리', int(KT.query(v[0])[1][v[2].argmin()] * 2), '7 m 안쪽 점', int((v[2] < 6.9).sum()), '높이', v[1].min().round(1), v[1].max().round(1))
print('길 km', line.length / 1000, '이음매', np.hypot(*(path[0] - path[-1])), '경사 %', np.abs(np.diff(y) / 2 * 100).max())
# ---------- 건물 ----------
sat = None
try:
    import rasterio; from rasterio.warp import transform; sat = rasterio.open(SRC + 'sat.tif'); SA = sat.read()
except Exception as e: print('위성사진 없음', e)
def tone(x, z):
    if sat is None: return [150, 150, 150]
    a, b = transform('EPSG:4326', sat.crs, [LON + x / KX], [LAT - z / KY]); r, c = sat.index(a[0], b[0]); return [int(v) for v in SA[:3, min(max(r, 0), sat.height - 1), min(max(c, 0), sat.width - 1)]]
B = []; L = shapely.MultiLineString([v[0] for v in side.values()])
for p in load('bld'):
    g = geom(p); 
    for q in getattr(g, 'geoms', [g]):
        q = q.simplify(.4); c = q.centroid
        if q.area < 18 or max(abs(c.x), abs(c.y)) > WORLD / 2 - 30 or q.distance(line) < 2.6 or q.distance(L) < 4.4: continue
        near = q.distance(line); apt = p.get('class') in ('apartments', 'dormitory') 
        if SOY and (near > 130 and q.area < 130 or near > 320 and q.area < 320 and not apt or near > 800 and q.area < 900 and not apt or near > 1500): continue
        if (near > 220 and q.area < 110) or (near > 500 and q.area < 260 and not apt) or (near > 1100 and q.area < 700 and not apt) or near > 2200: continue
        hh = p.get('height') or (p.get('num_floors') or 0) * 3.3 or (42 if apt and q.area > 350 else 0); e = shapely.get_coordinates(q.simplify(.4 if near < 150 else 1.2).exterior)[:-1]; B.append([[round(float(v), 1) for v in e.ravel()], round(hh, 1), tone(c.x, c.y), name(p), round(q.area)])
infra = load('infra'); pyl = [[round(v, 1) for v in geom(p).coords[0]] for p in infra if p['class'] == 'pylon']; cab = dam = isl = None
if not SOY:
    cab = next(geom(p) for p in infra if p['class'] == 'gondola'); dam = next(geom(p) for p in infra if p['class'] == 'dam')
    isl = next(geom(p) for p in load('land') if name(p) == '붕어섬' and 'Polygon' in shapely.from_wkb(p['geometry']).geom_type)
stop = [[name(p), *[round(v, 1) for v in geom(p).coords[0]]] for p in infra if p['class'] == 'bus_stop' and geom(p).distance(L) < 40]
plc = [[name(p), (p.get('categories') or {}).get('primary'), *[round(v, 1) for v in geom(p).coords[0]]] for p in load('plc') if (p.get('confidence') or 0) > .6 and geom(p).distance(line) < 60]
peaks = [[name(p), *[round(v) for v in geom(p).centroid.coords[0]]] for p in load('land') if p['class'] == 'peak' and name(p)]
if SOY:  # 자전거길이 밑으로 지나거나 만나는 큰 다리: [이름, x0, z0, x1, z1, 폭(m)]
    over = []
    for p in infra:
        g = geom(p) if p['class'] == 'bridge' and p['geometry'] else None
        if g is None or g.geom_type != 'LineString' or not 200 < g.length < 700 or g.distance(line) > 20: continue
        a, b = along(g)
        if a < b - g.length * 1.3: over.append([name(p), *[round(float(v), 1) for v in (*g.coords[0], *g.coords[-1])]]); print('가로지르는 다리', name(p), round(a), round(b), over[-1])
r1 = lambda A: [round(float(v), 2) for v in np.asarray(A).ravel()]
# 차도와 주차장: 4 m 격자에 그려 8 m로 줄인다. 셀마다 포장이 덮은 비율(0~255)
n4 = sd.shape[0] * 2; im = Image.new('L', (n4, n4)); dr = ImageDraw.Draw(im); px = lambda c: [((x / 4) + n4 / 2, (z / 4) + n4 / 2) for x, z in c]
WID = {'motorway': 5, 'trunk': 5, 'primary': 4, 'secondary': 2, 'tertiary': 2, 'residential': 1, 'unclassified': 1, 'service': 1, 'living_street': 1}
for p, g in seg:
    if p['class'] in WID and g.distance(line) > 12 and max(map(abs, g.bounds)) < WORLD: dr.line(px(g.coords), fill=255, width=WID[p['class']])
for p in infra:
    g = geom(p)
    if p['class'] == 'parking' and g.geom_type == 'Polygon': dr.polygon(px(g.exterior.coords), fill=255)
pave = np.asarray(im.resize((n4 // 2, n4 // 2), Image.BOX)).astype(cls.dtype)
out = dict(wl=WL, path=r1(path[::3]), py=r1(y[::3]), side=[dict(name=k, p=r1(v[0]), y=r1(v[1])) for k, v in side.items()], bridges=br, pylons=pyl, **(dict(over=over) if SOY else dict(cable=r1(cab.coords), dam=r1(shapely.get_coordinates(dam)), island=r1(shapely.get_coordinates(isl)))), stops=stop, places=plc, peaks=peaks, bld=[b[:4] for b in B])
os.makedirs(ROOT + 'public/' + WHO, exist_ok=True); json.dump(out, open(ROOT + f'src/world/{WHO}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
v = np.clip(H * 40, 0, 65535).round().astype('uint16'); Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype('uint8')).save(ROOT + f'public/{WHO}/ground.png', optimize=True)
Image.fromarray(np.dstack([np.clip(sd * 2 + 128, 0, 255).round(), cls * 30, pave]).astype('uint8')).save(ROOT + f'public/{WHO}/shore.png', optimize=True)
F = grid(LAT, LON, 16000, 62.5); v = np.clip((F + 100) * 20, 0, 65535).round().astype('uint16'); Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype('uint8')).save(ROOT + f'public/{WHO}/far.png', optimize=True)
print('건물', len(B), '지주', len(pyl), '장소', len(plc), '봉우리', peaks)
for f in [f'src/world/{WHO}.json', f'public/{WHO}/ground.png', f'public/{WHO}/shore.png', f'public/{WHO}/far.png']: print(f, os.path.getsize(ROOT + f) // 1024, 'KB')
