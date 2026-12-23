"""공개 인체 자료(MakeHuman, CC0)를 배우 만들기 화면이 바로 읽을 수 있는 작은 파일로 바꾼다.

원본은 점 하나하나가 글자로 적혀 있고 200MB가 넘어 웹에서 못 쓴다. 자료를 바꿀 때만 다시 돌린다.
쓰는 법: python3 -I bake.py <anny를 푼 폴더>/anny/data/mpfb2 <ara3d-data를 푼 폴더>/assets
  anny 0.6.2      https://pypi.org/project/anny/        몸, 변형, 뼈대, 표정
  ara3d-data 1.4  https://www.npmjs.com/package/ara3d-data  머리카락, 옷, 신발, 피부 그림
"""
import gzip, json, os, struct, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter

BODY, WEAR = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
os.makedirs(OUT, exist_ok=True)

# 배우는 늘 옷을 입고 나온다. 몸이 많이 드러나는 옷은 싣지 않는다
SKIP_WEAR = {'aethelraed_flapper_dress', 'female_sportsuit01', 'female_sportsuit01_racer', 'toigo_cut_out_dress',
             'toigo_bodice_dress_with_lace_ruffle_skirt', 'toigo_halter_dress_midi', 'toigo_halter_dress_with_fluted_skirt',
             'toigo_strapless_ruffle_top_dress', 'wdg_mycenaean_tunic', 'toigo_dress_with_tiered_skirt'}


def pack(name, meta, arrays):
    head, blob = [], b''
    for key, a in arrays.items():
        a = np.ascontiguousarray(a)
        head.append([key, a.dtype.name, len(blob), int(a.size)])
        blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    h = json.dumps({'meta': meta, 'arrays': head}, separators=(',', ':')).encode()
    h += b' ' * (-(len(h) + 4) % 4)
    data = gzip.compress(struct.pack('<I', len(h)) + h + blob, 9, mtime=0)
    open(os.path.join(OUT, name + '.bin'), 'wb').write(data)
    return len(data)


def unpack(path):
    b = gzip.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n]); base = 8 + n + (-(8 + n) % 4)
    t = {'Uint32Array': np.uint32, 'Float32Array': np.float32, 'Uint8Array': np.uint8, 'Uint16Array': np.uint16, 'Int16Array': np.int16}
    size = sum(0 for _ in h['arrays']); last = h['arrays'][-1]
    end = last['offset'] + last['length'] * np.dtype(t[last['type']]).itemsize
    base = 8 + n if len(b) - (8 + n) - end < 4 else base
    return h['meta'], {a['name']: np.frombuffer(b, t[a['type']], a['length'], base + a['offset']) for a in h['arrays']}


def target(path, step):
    """바뀌는 점의 번호와 움직인 거리. step은 저장 단위로, 1이 0.1mm다"""
    f = gzip.open(path, 'rt') if path.endswith('.gz') else open(path)
    rows = [l.split() for l in f if l.strip() and not l.startswith('#')]
    i = np.array([int(r[0]) for r in rows], np.uint16)
    d = np.array([[float(x) for x in r[1:4]] for r in rows], np.float32).reshape(-1, 3)
    d = np.clip(np.round(d * 1000 / step), -32767, 32767).astype(np.int16)
    keep = np.abs(d).max(1) > 0 if len(d) else np.zeros(0, bool)
    return i[keep], d[keep]


def pack_targets(name, items, step=1):
    meta, I, D, at = {}, [], [], 0
    for key, path in items:
        i, d = target(path, step)
        meta[key] = [at, len(i)]; at += len(i); I.append(i); D.append(d)
    D = np.concatenate(D)
    return pack(name, {'step': step, 'at': meta}, {'i': np.concatenate(I), 'x': D[:, 0], 'y': D[:, 1], 'z': D[:, 2]})


def split_uv(faces, uv_faces):
    """같은 점이라도 그림 좌표가 다르면 나눠야 그릴 수 있다. 네모는 세모 둘로 나눈다"""
    seen, vert, uvi, tri = {}, [], [], []
    for f, u in zip(faces, uv_faces):
        ids = []
        for a in zip(f, u):
            if a not in seen: seen[a] = len(vert); vert.append(a[0]); uvi.append(a[1])
            ids.append(seen[a])
        for k in range(1, len(ids) - 1): tri += [ids[0], ids[k], ids[k + 1]]
    kind = np.uint16 if len(vert) < 65536 else np.uint32
    return np.array(vert, np.uint16), np.array(uvi), np.array(tri, kind)


# ── 몸 ──
V, T, F, U, group = [], [], [], [], ''
for l in open(f'{BODY}/3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': group = p[1]
    elif p[0] == 'f' and group == 'body':
        c = [q.split('/') for q in p[1:]]
        f = [int(q[0]) - 1 for q in c]; u = [int(q[1]) - 1 for q in c]
        if len(f) == 4 and f[3] == f[0]: f, u = f[:3], u[:3]
        F.append(f); U.append(u)
V = np.array(V, np.float32); T = np.array(T, np.float32)
vert, uvi, tri = split_uv(F, U)

rig = json.load(open(f'{BODY}/rigs/standard/rig.game_engine.json')); rig = rig.get('bones', rig)
groups = json.load(open(f'{BODY}/mesh_metadata/basemesh_vertex_groups.json'))


def anchor(e):
    s = e['strategy']
    if s == 'CUBE': return [i for a, b in groups[e['cube_name']] for i in range(a, b + 1)]
    if s == 'VERTEX': return [e['vertex_index']]
    if s == 'MEAN': return list(e['vertex_indices'])
    raise ValueError(s)


order = []
def visit(n):
    if n in order: return
    if rig[n]['parent']: visit(rig[n]['parent'])
    order.append(n)
for n in rig: visit(n)
bones = [{'name': n, 'parent': order.index(rig[n]['parent']) if rig[n]['parent'] else -1, 'head': anchor(rig[n]['head']), 'tail': anchor(rig[n]['tail'])} for n in order]
W = np.zeros((len(V), len(order)), np.float32)
for n, rows in json.load(open(f'{BODY}/rigs/standard/weights.game_engine.json'))['weights'].items():
    for i, w in rows: W[int(i), order.index(n)] = w
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1)
s = tw.sum(1, keepdims=True); tw = np.where(s > 0, tw / np.maximum(s, 1e-6), [[1, 0, 0, 0]])
marks = {k: [i for a, b in groups[k] for i in range(a, b + 1)] for k in ('joint-l-eye', 'joint-r-eye', 'joint-mouth', 'joint-head', 'joint-neck', 'joint-ground') if k in groups}
print('몸', pack('body', {'bones': bones, 'marks': marks}, {'pos': np.round(V, 4).reshape(-1), 'vert': vert, 'uv': T[uvi].reshape(-1), 'tri': tri,
      'bone': top.astype(np.uint8), 'weight': np.round(tw * 255).astype(np.uint8)}))

# ── 몸 전체를 정하는 변형: 성별, 나이, 근육, 살, 키, 얼굴 계열 ──
M = f'{BODY}/targets/macrodetails'


def macro(job):
    g, a = job
    items = [(r, f'{M}/{r}-{g}-{a}.target.gz') for r in ('asian', 'caucasian', 'african')]
    for m in ('min', 'average', 'max'):
        for w in ('min', 'average', 'max'):
            items.append((f'{m}-{w}', f'{M}/universal-{g}-{a}-{m}muscle-{w}weight.target.gz'))
            for h in ('min', 'max'):
                items.append((f'{m}-{w}-{h}', f'{M}/height/{g}-{a}-{m}muscle-{w}weight-{h}height.target.gz'))
    # 온몸이 크게 바뀌는 자료라 0.3mm 단위로도 차이가 안 보이고 용량은 많이 준다
    return pack_targets(f'macro-{g}-{a}', [i for i in items if os.path.exists(i[1])], 3)


# ── 부위별 변형과 표정 ──
items = []
for d in ('head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'chin', 'cheek', 'ears', 'neck', 'asym', 'torso', 'hip', 'stomach', 'arms', 'legs', 'hands', 'feet', 'buttocks'):
    for f in sorted(os.listdir(f'{BODY}/targets/{d}')):
        k = f.split('.')[0]
        if 'breast' in k or 'bust' in k or 'pregnant' in k or 'navel' in k or 'pointed' in k or not f.endswith('.target.gz'): continue
        items.append((k, f'{BODY}/targets/{d}/{f}'))
print('부위', len(items), pack_targets('detail', items))
E = f'{BODY}/targets/expression/units'
items = [(f'{r}/{f.split(".")[0]}', f'{E}/{r}/{f}') for r in ('asian', 'caucasian', 'african') for f in sorted(os.listdir(f'{E}/{r}'))]
print('표정', len(items), pack_targets('face', items))

# ── 머리카락, 옷, 신발, 눈, 눈썹 ──
cat = json.load(open(f'{WEAR}/catalog.json')); cat['eyes3d'] = [dict(id='eyes', file=cat['eyeMesh'] if isinstance(cat['eyeMesh'], str) else 'proxies/eyes_high-poly.pack')]


LOGO = {'outfit_female_casualsuit01.jpg': (.70, .14, .885, .33, .43), 'outfit_female_casualsuit01_dye.jpg': (.70, .14, .885, .33, .43), 'outfit_female_casualsuit01_normal.jpg': (.70, .14, .885, .33, .43)}


def picture(src, dst, size, q=82):
    im = Image.open(f'{WEAR}/textures/{src}')
    im = im.convert('RGBA') if im.mode in ('P', 'RGBA', 'LA') else im.convert('RGB')
    if im.mode == 'RGBA' and im.getextrema()[3][0] == 255: im = im.convert('RGB')
    if im.width > size: im = im.resize((size, size), Image.LANCZOS)
    if im.mode == 'RGBA':
        # 투명한 자리의 색이 검으면 머리카락 끝에 검은 테가 생긴다. 둘레 색을 번지게 채운다
        a = np.asarray(im, np.float32); al = a[..., 3:] / 255; pre = Image.fromarray((a[..., :3] * al).astype(np.uint8)); am = Image.fromarray(a[..., 3].astype(np.uint8))
        fill = np.zeros_like(a[..., :3]); done = np.zeros(al.shape, bool)
        for rad in (2, 6, 20, 60):
            f = ImageFilter.BoxBlur(rad); w = np.asarray(am.filter(f), np.float32)[..., None] / 255; ok = (w > .02) & ~done
            fill = np.where(ok, np.asarray(pre.filter(f), np.float32) / np.maximum(w, .02), fill); done |= ok
        mean = (a[..., :3] * al).sum((0, 1)) / al.sum(); fill = np.where(done, fill, mean)
        a[..., :3] = np.where(al > .5, a[..., :3], np.clip(fill, 0, 255)); im = Image.fromarray(a.astype(np.uint8))
    if src in LOGO:
        # 원본 티셔츠 앞가슴의 자료 제작처 표시를 지운다. 바로 옆 민무늬 천을 옮겨 덮는다
        s = im.width; x0, y0, x1, y1, dx = (int(v * s) for v in LOGO[src]); patch = im.crop((x0 - dx, y0, x1 - dx, y1)); soft = Image.new('L', patch.size, 0)
        soft.paste(255, (s // 90, s // 90, patch.width - s // 90, patch.height - s // 90)); im.paste(patch, (x0, y0), soft.filter(ImageFilter.GaussianBlur(s / 260)))
    im.save(f'{OUT}/{dst}.webp', quality=q, method=4, exact=True); return dst


def wear(kind, item):
    meta, a = unpack(f'{WEAR}/{item["file"]}')
    faces, uvs, at = [], [], 0
    step = 4 if len(a['faceVerts']) == 4 * len(a['faceSizes']) else 0
    for n in a['faceSizes'].tolist():
        faces.append(a['faceVerts'][at:at + n].tolist()); uvs.append(a['faceUVs'][at:at + n].tolist()); at += step or n
    v, u, t = split_uv(faces, uvs)
    name = f'{kind}-{item["id"]}'; more = {}
    if kind == 'eyeball':
        uv = a['uvs'].reshape(-1, 2)[u]; clear = (uv[t.reshape(-1, 3), 0].mean(1) > .86) & (uv[t.reshape(-1, 3), 1].mean(1) < .14)
        more['film'] = t.reshape(-1, 3)[clear].reshape(-1); t = t.reshape(-1, 3)[~clear].reshape(-1); print('눈 막', clear.sum(), (~clear).sum())
    pack(name, {'scale': meta['scale'], 'z': meta.get('zDepth', 0)}, {'ref': a['refs'].astype(np.uint16), 'w': np.round(a['weights'], 4), 'off': np.round(a['offsets'], 4),
         'vert': v, 'uv': a['uvs'].reshape(-1, 2)[u].astype(np.float32).reshape(-1), 'tri': t, 'hide': a['deleteVerts'].astype(np.uint16), **more})
    m = item.get('material', meta.get('material', {})); row = {'id': item['id'], 'rough': m.get('roughness', .8), 'cut': m.get('alpha') == 'mask'}
    size = {'hair': 2048, 'outfit': 1024}.get(kind, 1024)
    if m.get('diffuse'): row['map'] = picture(m['diffuse'], name, size)
    if m.get('dye'): row['dye'] = picture(m['dye'], name + '-dye', 1024)
    if m.get('normal'): row['bump'] = picture(m['normal'], name + '-normal', 1024, 85)
    return row


def iris(i):
    return {'id': i['id'], 'map': picture(i['material']['diffuse'], 'iris-' + i['id'], 512, 88)}


# ── 피부 그림. 몸의 민감한 부분은 둘레 색으로 덮는다 ──
def cover():
    out = np.zeros((2048, 2048), np.float32)
    for n in ('aureolae', 'crotch', 'genitals'):
        out = np.maximum(out, np.asarray(Image.open(f'{BODY}/textures/mpfb_{n}.jpg').convert('L').resize((2048, 2048)), np.float32))
    return Image.fromarray(np.where(out > 12, 255, 0).astype(np.uint8)).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.GaussianBlur(14))


def skin(i):
    im = Image.open(f'{WEAR}/textures/{i["material"]["diffuse"]}').convert('RGB').resize((2048, 2048))
    tone = Image.new('RGB', im.size, tuple(int(x) for x in np.median(np.asarray(im.resize((256, 256))).reshape(-1, 3), 0)))
    Image.composite(tone, im, cover()).save(f'{OUT}/skin-{i["id"]}.webp', quality=84, method=4)
    return i['id']


if __name__ == '__main__':
    kinds = {'hair': cat['hair'], 'outfit': [i for i in cat['outfits'] if i['id'] not in SKIP_WEAR], 'shoes': cat['shoes'], 'brow': cat['eyebrows'],
             'lash': cat['eyelashes'], 'teeth': cat['teeth'][:1], 'tongue': [cat['tongue']] if isinstance(cat['tongue'], dict) else cat['tongue'][:1], 'eyeball': cat['eyes3d']}
    with Pool() as pool:
        big = pool.map_async(macro, [(g, a) for g in ('female', 'male') for a in ('baby', 'child', 'young', 'old')], 1)
        worn = {k: pool.starmap_async(wear, [(k, i) for i in v], 1) for k, v in kinds.items()}
        eyes, skins = pool.map_async(iris, cat['eyes'], 1), pool.map_async(skin, cat['skins'], 1)
        list_ = {k: v.get() for k, v in worn.items()}
        list_['iris'], list_['skin'] = eyes.get(), skins.get(); print('큰 변형', big.get())
    for n in ('lips', 'eyelids', 'face'): Image.open(f'{BODY}/textures/mpfb_{n}.jpg').convert('L').resize((1024, 1024)).save(f'{OUT}/mask-{n}.webp', quality=80)
    json.dump(list_, open(f'{OUT}/list.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print('모두', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB', len(os.listdir(OUT)), '개')
