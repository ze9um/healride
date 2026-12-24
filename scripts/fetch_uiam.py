# 춘천 코스의 원자료 받기: python3 scripts/fetch_uiam.py <자료 폴더> [uiam|soyang]  (pyarrow, rasterio 필요)
# Overture Maps는 달마다 새로 나오고 오래된 것은 지워지므로, 받을 수 없으면 REL을 새 날짜로 바꾼다
import os, sys, rasterio, pyarrow as pa, pyarrow.fs as fs, pyarrow.parquet as pq, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
from rasterio.warp import transform
from rasterio.windows import from_bounds
OUT = os.path.abspath(sys.argv[1]) + '/'; os.makedirs(OUT, exist_ok=True); REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
CA = os.environ.get('SSL_CERT_FILE'); s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'), **({'tls_ca_file_path': CA} if CA else {}))
SMALL, WIDE = ((127.705, 37.875, 127.82, 37.955), (127.68, 37.855, 127.845, 37.975)) if sys.argv[2:] == ['soyang'] else ((127.625, 37.82, 127.775, 37.94), (127.60, 37.80, 127.84, 37.98))
SETS = {'cc': ('transportation/type=segment', WIDE), 'water': ('base/type=water', WIDE), 'bld': ('buildings/type=building', SMALL), 'infra': ('base/type=infrastructure', SMALL), 'land': ('base/type=land', SMALL), 'lcov': ('base/type=land_cover', SMALL), 'plc': ('places/type=place', SMALL)}
KEEP = ['geometry', 'bbox', 'subtype', 'class', 'names', 'routes', 'height', 'num_floors', 'categories', 'confidence']
def scan(path, box):
    pf = pq.ParquetFile(s3.open_input_file(path)); m = pf.metadata; ix = {m.schema.column(i).path: i for i in range(m.num_columns)}; x0, y0, x1, y1 = box; hit = []
    for r in range(m.num_row_groups):
        st = lambda k: m.row_group(r).column(ix['bbox.' + k]).statistics
        if st('xmin').min <= x1 and st('xmax').max >= x0 and st('ymin').min <= y1 and st('ymax').max >= y0: hit.append(r)
    if not hit: return None
    T = pf.read_row_groups(hit, columns=[c for c in KEEP if c in pf.schema_arrow.names]); b = T['bbox'].combine_chunks(); q = lambda k: pc.struct_field(b, k)
    return T.filter(pc.and_(pc.and_(pc.less_equal(q('xmin'), x1), pc.greater_equal(q('xmax'), x0)), pc.and_(pc.less_equal(q('ymin'), y1), pc.greater_equal(q('ymax'), y0))))
for name, (kind, box) in SETS.items():
    files = [i.path for i in s3.get_file_info(fs.FileSelector(REL + 'theme=' + kind)) if i.size]
    with ThreadPoolExecutor(16) as e: R = [r for r in e.map(lambda p: scan(p, box), files) if r is not None and r.num_rows]
    T = pa.concat_tables(R); pq.write_table(T, OUT + name + '.parquet'); print(name, T.num_rows)
os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'
with rasterio.open('/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/CG/2026/5/S2B_52SCG_20260531_0_L2A/TCI.tif') as d:
    x, y = transform('EPSG:4326', d.crs, [SMALL[0] + .003, SMALL[2] - .003], [SMALL[1] + .003, SMALL[3] - .003]); w = from_bounds(x[0], y[0], x[1], y[1], d.transform); a = d.read(window=w); p = d.profile; p.update(driver='GTiff', height=a.shape[1], width=a.shape[2], transform=d.window_transform(w)); p.pop('blockxsize', 0); p.pop('blockysize', 0)
    with rasterio.open(OUT + 'sat.tif', 'w', **p) as o: o.write(a)
