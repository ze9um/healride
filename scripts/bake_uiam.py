# 춘천 의암호 코스 자료 굽기: python3 scripts/bake_uiam.py <자료 폴더>
# 길·건물·물가·숲: Overture Maps (OpenStreetMap, ODbL), 땅 높이: AWS Terrain Tiles, 지붕 색: Copernicus Sentinel-2
# 자료 폴더에는 scripts/fetch_uiam.py 로 받은 parquet과 sat.tif 를 둔다
import sys, os, json, math, collections, heapq, numpy as np, pyarrow.parquet as pq, shapely
from shapely.geometry import Point, LineString, Polygon
from shapely.ops import unary_union
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bake_dem import grid
SRC = os.path.abspath(sys.argv[1]) + '/'; ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/..') + '/'; os.chdir(SRC)
LAT, LON, WORLD = 37.8600, 127.6764, 6144
KX = 40075016.7 / 360 * math.cos(math.radians(LAT)); KY = 110985.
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
    r = int(sig * 3); k = np.exp(-.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum(); f = lambda v: np.convolve(np.r_[2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2:-r - 2:-1]], k, 'valid'); return np.c_[tuple(f(c) for c in P.T)] if P.ndim > 1 else f(P)
BAN = {'track', 'path', 'steps', 'service', 'motorway'}
pt = lambda lo, la: (X(lo), Z(la))
# 의암호 순환 자전거길 27.8 km(uiam_loop.json: 10 m 간격, 동경 127.70 북위 37.88에서 잰 m) 가운데 11.4~19.5 km (현암리 → 붕어섬 → 삼악산 아래 → 신연교 → 의암스카이워크)
loop = np.array(json.load(open(ROOT + 'scripts/uiam_loop.json'))).T[1140:1952]; loop = np.c_[X(127.70 + loop[:, 0] / (111320 * math.cos(math.radians(37.88)))), Z(37.88 + loop[:, 1] / 111000)]
path = even(blur(even(loop, 2), 5), 2)
car = graph(lambda p: 0 if p['class'] in BAN | {'cycleway', 'footway'} else 1 if name(p) in ('박사로', 'Baksa-ro') or '403' in str(p['routes']) else 5)
road = route(car, [pt(127.6871, 37.8870), pt(127.6735, 37.8571), pt(127.6735, 37.8397), pt(127.6715, 37.8352)])
road = even(blur(even(road, 2), 4), 4)
# ---------- 땅 ----------
water = [geom(p).buffer(0) for p in load('water') if shapely.from_wkb(p['geometry']).geom_type.endswith('Polygon')]; water = unary_union([w for w in water if w.area > 2000] + [shapely.box(-150, 2590, 82, 2735)])  # 지도의 호수는 댐 조금 앞에서 끝난다
n = WORLD // 16 + 1; H = grid(LAT, LON, WORLD / 2, 16)
H = np.clip(H, 40, 900)
m = WORLD // 8 + 1; u = np.linspace(-WORLD / 2, WORLD / 2, m); gx, gz = np.meshgrid(u, u); P8 = shapely.points(gx, gz)
box = shapely.box(-WORLD, -WORLD, WORLD, WORLD); W = shapely.intersection(water, box); shapely.prepare(W); ins = shapely.contains(W, P8); sd = shapely.distance(shapely.boundary(water).intersection(box), P8) * np.where(ins, -1, 1)
CL = {'forest': 1, 'shrub': 1, 'crop': 2, 'grass': 3, 'urban': 4, 'barren': 5, 'wetland': 6}
cls = np.zeros((m, m), 'uint8')
for p in sorted(load('lcov'), key=lambda p: p['subtype'] != 'forest'):
    g = geom(p); shapely.prepare(g); cls[shapely.contains(g, P8)] = CL.get(p['subtype'], 0)
lake = np.median(H[::1, ::1][(sd[::2, ::2] < -40) & (gz[::2, ::2] < 1500)]); print('호수면', lake, '종류', np.bincount(cls.ravel()))
WL = float(round(lake, 1))
def at(A, x, z, c): 
    i = np.clip((x + WORLD / 2) / c, 0, len(A) - 1.001); j = np.clip((z + WORLD / 2) / c, 0, len(A) - 1.001); a, b = i.astype(int), j.astype(int); f, g = i - a, j - b
    return (A[b, a] * (1 - f) + A[b, a + 1] * f) * (1 - g) + (A[b + 1, a] * (1 - f) + A[b + 1, a + 1] * f) * g
# ---------- 길 높이: 호숫가 표고 자료는 옆 산비탈에 끌려 올라가므로 수면에서 잰 높이를 줄여 쓴다 ----------
h = at(H, path[:, 0], path[:, 1], 16) - WL; y = blur(np.clip(h * .42, 3.4, 11), 45); d = at(sd, path[:, 0], path[:, 1], 8)
line = LineString(path); sdp = d
# 물 위를 지나는 곳은 데크나 다리다
br = []; on = sdp < 1.5; i = 0
while i < len(on):
    if on[i]:
        j = i
        while j < len(on) and on[j:j + 12].any(): j += 1
        if j - i > 6: br.append([i * 2, j * 2])
        i = j
    i += 1
# 지도의 다리 자료로 길이를 바로잡는다: [처음, 끝, 종류] (deck 물가 나무 데크, road 차도 겸용 신연교, bike 자전거 다리)
kind = []
for p in load('infra'):
    g = geom(p)
    if p['class'] == 'bridge' and g.distance(line) < 25 and g.length > 80 and g.geom_type == 'LineString':
        q = sorted(line.project(Point(c)) for c in shapely.get_coordinates(g))
        if q[-1] - q[0] > 80: kind.append([round(q[0]), round(q[-1]), 'deck' if g.length > 400 else 'bike' if name(p) else 'road'])
br = sorted(kind)
# 차도: 자전거길 오른쪽(산 쪽)에 붙어 가는 곳은 6.2 m 간격을 지킨다
from scipy.spatial import cKDTree
tan = np.gradient(path, axis=0); tan /= np.hypot(*tan.T)[:, None]; right = np.c_[-tan[:, 1], tan[:, 0]]; KT = cKDTree(path)
old = next(g for p, g in seg if name(p) == '옛경춘로' and g.distance(line) < 15 and g.length > 1000); old = np.array(old.coords); old = old if KT.query(old[0])[1] < KT.query(old[-1])[1] else old[::-1]
def beside(road, a, b):
    road = even(road, 4); KT_ = KT
    for _ in range(6):
        D, I = KT_.query(road); lat = ((road - path[I]) * right[I]).sum(1); push = np.where((D < 14) & (I * 2 < b) & (I * 2 > a), np.maximum(0, 7.1 - lat), 0); road = even(blur(road + right[I] * push[:, None], 3), 4)
    D, I = KT_.query(road); ry = blur(np.clip((at(H, road[:, 0], road[:, 1], 16) - WL) * .42, 3.4, 30), 20); k = np.clip((D - 9) / 30, 0, 1); return road, blur(y[I] * (1 - k) + ry * k, 6), D
sy = next(b for b in br if b[2] == 'road')  # 신연교
road, ry, D = beside(road, -1, sy[0] - 10); road2, ry2, D2 = beside(old, sy[1] + 25, br[-2][0] - 90)
print('다리', br, '길 km', line.length / 1000, '차도 km', LineString(road).length / 1000, '최소 간격', D.min(), D2.min(), '옛경춘로', len(road2) * 4)
for i in range(0, len(path), 250): print(i * 2, '물가', round(float(d[i]), 1), '높이', round(float(y[i]), 1), '차도까지', round(LineString(road).distance(Point(path[i])), 1), end=' | ')
print()
# ---------- 건물 ----------
sat = None
try:
    import rasterio; from rasterio.warp import transform; sat = rasterio.open(SRC + 'sat.tif'); SA = sat.read()
except Exception as e: print('위성사진 없음', e)
def tone(x, z):
    if sat is None: return [150, 150, 150]
    a, b = transform('EPSG:4326', sat.crs, [LON + x / KX], [LAT - z / KY]); r, c = sat.index(a[0], b[0]); return [int(v) for v in SA[:3, min(max(r, 0), sat.height - 1), min(max(c, 0), sat.width - 1)]]
B = []; L = LineString(road)
for p in load('bld'):
    g = geom(p); 
    for q in getattr(g, 'geoms', [g]):
        q = q.simplify(.4); c = q.centroid
        if q.area < 18 or max(abs(c.x), abs(c.y)) > WORLD / 2 - 30 or q.distance(line) < 2.6 or q.distance(L) < 4.4: continue
        near = q.distance(line); 
        if near > 600 and q.area < 90: continue
        hh = p.get('height') or (p.get('num_floors') or 0) * 3.3; e = shapely.get_coordinates(q.exterior)[:-1]; B.append([[round(float(v), 1) for v in e.ravel()], round(hh, 1), tone(c.x, c.y), name(p), round(q.area)])
infra = load('infra'); pyl = [[round(v, 1) for v in geom(p).coords[0]] for p in infra if p['class'] == 'pylon']; cab = next(geom(p) for p in infra if p['class'] == 'gondola'); dam = next(geom(p) for p in infra if p['class'] == 'dam')
isl = next(geom(p) for p in load('land') if name(p) == '붕어섬'); stop = [[name(p), *[round(v, 1) for v in geom(p).coords[0]]] for p in infra if p['class'] == 'bus_stop' and geom(p).distance(L) < 40]
plc = [[name(p), (p.get('categories') or {}).get('primary'), *[round(v, 1) for v in geom(p).coords[0]]] for p in load('plc') if geom(p).distance(line) < 260 or '카누' in name(p) or 'walk' in name(p) or '스카이' in name(p)]
peaks = [[name(p), *[round(v) for v in geom(p).centroid.coords[0]]] for p in load('land') if p['class'] == 'peak' and name(p)]
r1 = lambda A: [round(float(v), 2) for v in np.asarray(A).ravel()]
# 차도와 주차장: 4 m 격자에 그려 8 m로 줄인다. 셀마다 포장이 덮은 비율(0~255)
from PIL import ImageDraw
n4 = sd.shape[0] * 2; im = Image.new('L', (n4, n4)); dr = ImageDraw.Draw(im); px = lambda c: [((x / 4) + n4 / 2, (z / 4) + n4 / 2) for x, z in c]
WID = {'motorway': 5, 'trunk': 5, 'primary': 4, 'secondary': 2, 'tertiary': 2, 'residential': 1, 'unclassified': 1, 'service': 1, 'living_street': 1}
for p, g in seg:
    if p['class'] in WID and g.distance(line) > 12: dr.line(px(g.coords), fill=255, width=WID[p['class']])
for p in infra:
    g = geom(p)
    if p['class'] == 'parking' and g.geom_type == 'Polygon': dr.polygon(px(g.exterior.coords), fill=255)
pave = np.asarray(im.resize((n4 // 2, n4 // 2), Image.BOX)).astype(cls.dtype)
out = dict(wl=WL, path=r1(path[::3]), py=r1(y[::3]), road=r1(road), ry=r1(ry), road2=r1(road2), ry2=r1(ry2), bridges=br, pylons=pyl, cable=r1(cab.coords), dam=r1(shapely.get_coordinates(dam)), island=r1(shapely.get_coordinates(isl)), stops=stop, places=plc, peaks=peaks, bld=[b[:4] for b in B])
json.dump(out, open(ROOT + 'src/world/uiam.json', 'w'), ensure_ascii=False, separators=(',', ':'))
v = np.clip(H * 40, 0, 65535).round().astype('uint16'); Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype('uint8')).save(ROOT + 'public/uiam/ground.png', optimize=True)
Image.fromarray(np.dstack([np.clip(sd * 2 + 128, 0, 255).round(), cls * 30, pave]).astype('uint8')).save(ROOT + 'public/uiam/shore.png', optimize=True)
F = grid(LAT, LON, 16000, 62.5); v = np.clip((F + 100) * 20, 0, 65535).round().astype('uint16'); Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype('uint8')).save(ROOT + 'public/uiam/far.png', optimize=True)
print('건물', len(B), '지주', pyl, '케이블', r1(cab.coords), '댐', out['dam'][:10], len(out['dam']) // 2, '섬', round(isl.area), '장소', len(plc), '봉우리', peaks)
for f in ['src/world/uiam.json', 'public/uiam/ground.png', 'public/uiam/shore.png', 'public/uiam/far.png']: print(f, os.path.getsize(ROOT + f) // 1024, 'KB')
