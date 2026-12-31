"""엑스트라와 조연에게 입힐 몸, 옷, 머리, 얼굴형을 만들어 wardrobe/ 에 넣는다. 배우를 새로 그리지 않고 이 조각들을 섞어 여러 명을 만든다.
VRoid 샘플은 몸과 얼굴의 점 배치가 모두 같다. 그래서 한 사람의 옷을 다른 사람에게 맞추거나 얼굴끼리 섞을 수 있다.
쓰는 법: python3 wardrobe.py 티셔츠샘플.vrm 양갈래샘플.vrm   (numpy, scipy, pillow 필요)
  티셔츠샘플 = VRM1_Constraint_Twist_Sample(pixiv), 양갈래샘플 = AvatarSample_B(VRoid Project). 둘 다 상업 이용, 수정, 재배포가 된다
좌표는 배우 파일과 같다. 얼굴이 -Z를 보고, 왼팔이 -X에 있다. f는 여자 몸, m은 남자 몸이다"""
import io, json, pathlib, struct, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

HERE = pathlib.Path(__file__).parent; OUT = HERE / 'wardrobe'
FILES = {'f': HERE / 'actors/woman.glb', 'm': HERE / 'actors/man.glb', 't': sys.argv[1], 'b': sys.argv[2]}
TYPE = {5121: 'u1', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


class Source:
    """배우 파일 하나를 점과 면으로 푼다"""
    def __init__(self, path):
        d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; self.j = j = json.loads(d[20:20 + n]); self.raw = d[28 + n:]; nodes = j['nodes']
        self.up = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}; turn = np.array([-1, 1, -1.]) if 'VRMC_vrm' in j['extensions'] else np.ones(3); self.bone, self.part = {}, {}
        for i, x in enumerate(nodes):
            if (x.get('name') or '').startswith('J_Bip'): self.bone[x['name'][6:]] = self.place(i) * turn
        for x in nodes:
            if 'mesh' not in x: continue
            names = np.array([self.owner(i) for i in j['skins'][x['skin']]['joints']])
            for q in j['meshes'][x['mesh']]['primitives']:
                a, I = q['attributes'], self.read(q['indices']).ravel(); u = np.unique(I); mat = j['materials'][q['material']]
                self.part[mat['name'].split(' ')[0]] = dict(P=self.read(a['POSITION'])[u] * turn, U=self.read(a['TEXCOORD_0'])[u], J=names[self.read(a['JOINTS_0'])[u]], W=self.read(a['WEIGHTS_0'])[u].astype(float), I=np.searchsorted(u, I).reshape(-1, 3), tex=mat['pbrMetallicRoughness']['baseColorTexture']['index'])
    def place(self, i):
        M = np.eye(4)
        while i is not None:
            x = self.j['nodes'][i]; a, b, c, w = x.get('rotation', [0, 0, 0, 1]); L = np.eye(4)
            L[:3, :3] = np.array([[1 - 2 * (b * b + c * c), 2 * (a * b - c * w), 2 * (a * c + b * w)], [2 * (a * b + c * w), 1 - 2 * (a * a + c * c), 2 * (b * c - a * w)], [2 * (a * c - b * w), 2 * (b * c + a * w), 1 - 2 * (a * a + b * b)]]) * np.array(x.get('scale', [1, 1, 1]))
            L[:3, 3] = x.get('translation', [0, 0, 0]); M = L @ M; i = self.up.get(i)
        return M[:3, 3]
    def owner(self, i):
        while i is not None:
            n = self.j['nodes'][i].get('name') or ''
            if n.startswith('J_Bip'): return n[6:]
            if n.startswith(('J_Roll', 'J_Aim')): side, b = n.split('_')[2:]; return f"{side}_{b.replace('Tops', '').replace('Elbow', 'UpperArm')}"  # 비틀림을 나눠 맡는 보조 뼈
            i = self.up.get(i)
        return 'C_Hips'
    def read(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; n, t = WIDE[a['type']], np.dtype(TYPE[a['componentType']]); o, s = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or n * t.itemsize
        return np.ndarray((a['count'], n), t, self.raw, o, (s, t.itemsize)).copy()
    def image(self, t):
        v = self.j['bufferViews'][self.j['images'][self.j['textures'][t]['source']]['bufferView']]; return Image.open(io.BytesIO(self.raw[v.get('byteOffset', 0):][:v['byteLength']]))
    def find(self, key): return next(v for k, v in self.part.items() if key in k)


S = {k: Source(p) for k, p in FILES.items()}; BONES = sorted(S['f'].bone); AT = {b: i for i, b in enumerate(BONES)}
CHILD = {'C_Hips': 'C_Spine', 'C_Spine': 'C_Chest', 'C_Chest': 'C_UpperChest', 'C_UpperChest': 'C_Neck', 'C_Neck': 'C_Head'}
for s in 'LR': CHILD |= {f'{s}_{a}': f'{s}_{b}' for a, b in [('Shoulder', 'UpperArm'), ('UpperArm', 'LowerArm'), ('LowerArm', 'Hand'), ('Hand', 'Middle1'), ('UpperLeg', 'LowerLeg'), ('LowerLeg', 'Foot')]}


def weights(p):
    w = np.zeros((len(p['J']), len(BONES)))
    for k in range(4): np.add.at(w, (np.arange(len(w)), [AT.get(b, AT['C_Head']) for b in p['J'][:, k]]), p['W'][:, k])
    return w / w.sum(1, keepdims=True)

# ── 몸. 여자 몸을 기준으로 삼고, 남자 몸은 같은 그림 자리를 가진 점끼리 짝지어 옮긴다 ──
body = S['f'].find('Body_00_SKIN'); BW = weights(body); BI = body['I']; F = body['P'].astype(float)
def match(key, unit):
    q = S[key].find('Body_00_SKIN'); d, i = cKDTree(q['U'] if unit else np.c_[q['U'][:, 0] * .5, .5 + q['U'][:, 1] * .5]).query(body['U']); return q['P'][i].astype(float), d < 1e-4
def stretch(P, on, to, src, dst):
    """뼈마다 길이와 굵기를 얼마나 바꿔야 하는지. 굵기는 두 몸에서 짝이 맞는 점의 퍼진 정도로 잰다"""
    out, main = {}, BW.argmax(1)
    for i, b in enumerate(BONES):
        k = on & (main == i); s = np.ones(3)
        if k.sum() > 30: s = to[k].std(0) / P[k].std(0)
        c = CHILD.get(b)
        if c:
            a, z = src[c] - src[b], dst[c] - dst[b]; ax = np.abs(a).argmax(); s[ax] = abs(z[ax] / a[ax])
        out[i] = np.clip(s, .6, 1.7)
    for i, b in enumerate(BONES):
        if b[2:].rstrip('123') in ('Index', 'Middle', 'Ring', 'Little', 'Thumb', 'ToeBase'): out[i] = out[AT[f'{b[0]}_Hand' if b[2:5] != 'Toe' else f'{b[0]}_Foot']]
    return out
def refit(P, w, scale, src, dst):
    out = np.zeros(P.shape)
    for i, b in enumerate(BONES):
        if w[:, i].any(): out += w[:, i:i + 1] * (dst[b] + scale[i] * (P - src[b]))
    return out
def rings(P, I):
    """그림 이음매에서 갈라진 점을 하나로 보고, 점마다 이웃을 모은다"""
    _, w = np.unique(P.round(5), axis=0, return_inverse=True); w = w.ravel(); T = w[I]; n = w.max() + 1; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]; e = np.concatenate([e, e[:, ::-1]])
    from scipy.sparse import csr_matrix
    A = csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); return w, A.multiply(1 / np.maximum(1, A.sum(1))).tocsr(), T
got, on = match('m', True); scale = stretch(F, on, got, S['f'].bone, S['m'].bone); M = refit(F, BW, scale, S['f'].bone, S['m'].bone)
w0, A0, _ = rings(F, BI); gap = np.zeros((w0.max() + 1, 3)); known = np.zeros(len(gap), bool); gap[w0[on]] = (got - M)[on]; known[w0[on]] = True; keep = gap.copy()
for _ in range(400): gap = A0 @ gap; gap[known] = keep[known]
M = M + gap[w0]; BODY = {'f': F, 'm': M}

def normals(P, I, w):
    n = np.zeros((w.max() + 1, 3)); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(n, w[I[:, k]], f)
    return (n / np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True)))[w]

PARTS, blob = {}, bytearray()
def put(a, t):
    a = np.ascontiguousarray(a.astype(t)); blob.extend(b'\0' * (-len(blob) % 4)); at = len(blob); blob.extend(a.tobytes()); return at
def part(name, pos, uv, w, I, **more):
    """점은 1/15000m 단위 정수로 줄여 적는다"""
    k = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, k, 1); v /= v.sum(1, keepdims=True); b = np.round(v * 255).astype(int); b[:, 0] += 255 - b.sum(1)
    PARTS[name] = dict(n=len(uv), tris=len(I), uv=put(uv, 'f4'), j=put(k, 'u1'), w=put(b, 'u1'), i=put(I, 'u2'), **{s: put(np.round(np.clip(pos[s], -2.18, 2.18) * 15000), 'i2') for s in pos}, **more); print(f'{name:12} 점 {len(uv):6} 면 {len(I):6}')
part('body', BODY, body['U'], BW, BI)

# ── 옷 짓기. 몸을 겉으로 부풀려 천을 만들고, 원하는 높이에서 반듯하게 자른다 ──
def clip(P, w, I, f):
    """f가 0보다 큰 쪽만 남긴다. 경계에 걸친 면은 잘라 새 점을 만든다"""
    P, w, f = {k: list(v) for k, v in P.items()}, list(w), list(f); made, out = {}, []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in made:
            t = f[a] / (f[a] - f[b])
            for v in P.values(): v.append(v[a] + (v[b] - v[a]) * t)
            w.append(w[a] + (w[b] - w[a]) * t); made[k] = len(w) - 1; f.append(0)
        return made[k]
    for t in I:
        s = [f[i] > 0 for i in t]
        if all(s): out.append(t); continue
        if not any(s): continue
        poly = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            if s[a]: poly.append(t[a])
            if s[a] != s[b]: poly.append(mid(t[a], t[b]))
        out += [[poly[0], poly[k], poly[k + 1]] for k in range(1, len(poly) - 1)]
    I = np.array(out); u = np.unique(I); return {k: np.array(v)[u] for k, v in P.items()}, np.array(w)[u], np.searchsorted(u, I)
def cloth(name, fields, ease, soft=12, least=.004, top=1.36, tall=.6, leg=None, arm=None):
    """fields: 남길 곳을 정하는 셈들(여자 몸 좌표로). ease: 몸에서 띄우는 거리. soft: 몸 굴곡을 지우는 횟수. leg, arm: 통의 반지름(위, 끝)"""
    P, w, I = {k: v.copy() for k, v in BODY.items()}, BW, BI; cover = np.ones(len(F), bool)
    skin = {s: normals(BODY[s], BI, w0) for s in BODY}; P |= {f'n{s}': skin[s] for s in skin}
    for g in fields: cover &= g(F) > .003; P, w, I = clip(P, w, I, g(P['f']))
    weld, A, T = rings(P['f'], I); edge = np.zeros(weld.max() + 1, bool); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); edge[u[c == 1].ravel()] = True; pos = {}
    for s in BODY:
        n = np.zeros((len(edge), 3)); n[weld] = P[f'n{s}'] / np.maximum(1e-9, np.linalg.norm(P[f'n{s}'], axis=1, keepdims=True)); p = np.zeros_like(n); p[weld] = P[s]; h = np.zeros((len(edge), 1)); h[weld] = np.broadcast_to(ease(P['f']), len(P['f']))[:, None]; q = p + n * h; hem = q.copy(); ref = np.zeros_like(p); ref[weld] = P['f']; tip = np.abs(ref[:, 0]) > .3; hem[tip, 0] = p[tip, 0]; low = edge & ~tip & (ref[:, 1] < 1.1); hem[low, 1] = p[low, 1]; q[edge] = hem[edge]  # 단은 반듯하게
        for k in range(soft):
            q = q * .4 + (A @ q) * .6; q[edge] = hem[edge]
            low = ((q - p) * n).sum(1, keepdims=True); q += n * np.maximum(0, np.maximum(least, h * .8) - low)
        pos[s] = pipe(q[weld], P['f'], s, leg, arm)
    uv, pos, w, I = panels(pos, w, I, top, tall); part(name, pos, uv['f'], w, I, uvm=put(uv['m'], 'f4'), cover=put(np.packbits(cover, bitorder='little'), 'u1'))
def pipe(q, ref, s, leg, arm):
    """바지통과 소매를 몸 모양이 아니라 곧은 통 모양으로 넓힌다. 안 그러면 쫄쫄이처럼 보인다"""
    b, q, big = S[s].bone, q.copy(), 1.0 if s == 'f' else 1.13
    def widen(k, a, c, R, grow):
        d = np.stack([q[k][:, a[0]] - c[0], q[k][:, a[1]] - c[1]], 1); r = np.linalg.norm(d, axis=1); d *= (1 + (np.maximum(r, R) / np.maximum(r, 1e-6) - 1) * grow)[:, None]; q[np.where(k)[0][:, None], a] = d + np.stack(c, 1)
    if leg:
        for side in 'LR':
            u, m, f = (b[f'{side}_{n}'] for n in ('UpperLeg', 'LowerLeg', 'Foot')); k = (ref[:, 1] < .84) & (ref[:, 0] * u[0] > 0); y = q[k][:, 1]; cz = np.interp(y, [f[1], m[1], u[1]], [f[2] - .006, m[2], u[2]]); widen(k, [0, 2], [np.full(k.sum(), u[0]), cz], np.interp(ref[k][:, 1], [.06, .5, .8], [leg[1], (leg[0] + leg[1]) / 2, leg[0]]) * big, 1 - smooth(ref[k][:, 1], .62, .84))
    if arm:
        for side in 'LR':
            u, h = b[f'{side}_UpperArm'], b[f'{side}_Hand']; k = ref[:, 0] * u[0] > 0; k &= np.abs(ref[:, 0]) > .15; n = k.sum(); widen(k, [1, 2], [np.full(n, u[1] - .003), np.full(n, u[2])], np.interp(np.abs(ref[k][:, 0]), [.2, .55], arm) * big, smooth(np.abs(ref[k][:, 0]), .15, .27))
    return q
# 천 그림판의 자리. 앞판은 왼쪽, 뒤판은 가운데, 소매는 오른쪽. 그림은 여자 몸 치수로 그리면 남자 몸에도 맞는다
def panels(pos, w, I, top, tall):
    b = S['m'].bone; P = pos['f']; own = {'f': P, 'm': np.c_[pos['m'][:, 0] * np.where(np.abs(P[:, 0]) > .115, np.abs(P[:, 0]) / np.maximum(1e-6, np.abs(pos['m'][:, 0])), .87), np.interp(pos['m'][:, 1], [0] + [b[k][1] for k in ('L_Foot', 'L_LowerLeg', 'L_UpperLeg', 'C_Hips', 'C_Chest', 'C_Neck')] + [b['C_Neck'][1] + .12], [0, .086, .495, .859, .895, 1.059, 1.28, 1.4]), pos['m'][:, 2]]}; n = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); arm = [AT[b] for b in BONES if b[2:] in ('UpperArm', 'LowerArm', 'Hand')]; c = P[I].mean(1); kind = np.where((np.abs(c[:, 0]) > .115) & (c[:, 1] > 1.12), 2, np.where(np.where(c[:, 1] > 1.2, c[:, 2] < .012, n[:, 2] < 0), 0, 1)); uv, keep, out = {'f': [], 'm': []}, [], np.zeros_like(I)
    for k in range(3):
        T = I[kind == k]
        if not len(T): continue
        u = np.unique(T); base = len(np.concatenate(keep)) if keep else 0
        for g, Q in own.items():
          q = Q[u]
          if k < 2: a = (.36 * k) + .18 + (-1 if k == 0 else 1) * q[:, 0] * .55; b = (top - q[:, 1]) / tall
          else: a = .76 + .2 * (q[:, 2] + .09) / .18; b = (np.abs(q[:, 0]) - .1) / .5
          uv[g].append(np.c_[a, b])
        keep.append(u); out[kind == k] = np.searchsorted(u, T) + base
    k = np.concatenate(keep); return {g: np.concatenate(v) for g, v in uv.items()}, {s: v[k] for s, v in pos.items()}, w[k], out

neck = lambda drop: (lambda P: np.where(np.abs(P[:, 0]) < .13, 1.287 - drop * smooth(np.cos(np.arctan2(P[:, 0], .028 - P[:, 2])), 0, .9) - P[:, 1], 1))  # 앞쪽 목둘레를 drop만큼 판다
sleeve = lambda x: (lambda P: x - np.abs(P[:, 0])); above = lambda y: (lambda P: np.where(np.abs(P[:, 0]) > .2, 1, P[:, 1] - y)); below = lambda y: (lambda P: y - P[:, 1])
arms = lambda P: smooth(np.abs(P[:, 0]), .1, .2); hips = lambda P: 1 - smooth(P[:, 1], .86, 1.0)
cloth('shirt', [neck(.014), sleeve(.536), above(.845)], lambda P: .009 + .007 * arms(P) + .006 * hips(P), arm=(.044, .034))
cloth('knit', [neck(.02), sleeve(.540), above(.835)], lambda P: .016 + .012 * arms(P) + .006 * hips(P), 16, arm=(.050, .037))
cloth('jacket', [neck(.024), sleeve(.530), above(.80)], lambda P: .021 + .011 * arms(P) + .010 * hips(P), 18, arm=(.054, .043))
cloth('slacks', [below(.995), lambda P: P[:, 1] - .055], lambda P: .010 + .016 * (1 - smooth(P[:, 1], .1, .75)) + .004, 14, top=1.02, tall=1, leg=(.074, .057))

def tube(name, top, hem, ease, flare, front=None, seg=64, rows=16, bib=None):
    """치마와 외투 자락. 높이마다 몸 둘레를 재고, 그보다 조금 넓은 통을 만든다. front를 주면 앞을 그만큼 트고, bib를 주면 앞쪽만 만든다"""
    a = np.linspace(np.pi - bib, np.pi + bib, seg + 1) if bib else np.linspace(-np.pi + (front or 0), np.pi - (front or 0), seg + 1); y = np.linspace(top, hem, rows + 1); pos = {}
    for s in BODY:
        P = BODY[s]; k = np.abs(P[:, 0]) < .23; B, bone = P[k], S[s].bone; fy = lambda v: np.interp(v, [0, .086, .495, .859, .895, 1.059, 1.28, 1.4], [0] + [bone[b][1] for b in ('L_Foot', 'L_LowerLeg', 'L_UpperLeg', 'C_Hips', 'C_Chest', 'C_Neck')] + [bone['C_Neck'][1] + .12]); grid, before = [], None
        for r, v in enumerate(y):
            h = fy(v); near = B[np.abs(B[:, 1] - h) < .022]; hull = np.array([np.max(near[:, [0, 2]] @ [np.sin(t), np.cos(t)]) for t in a]); R = np.maximum(hull, .02); x, z = np.sin(a), np.cos(a)
            # 둘레를 받침점으로 삼아 볼록한 테두리를 되살린다
            P2 = near[:, [0, 2]]; ang = np.arctan2(P2[:, 0], P2[:, 1]); wide = np.array([min(R[j] / max(.2, np.cos(t - a[j])) for j in range(len(a)) if abs(np.cos(t - a[j])) > .2 and np.cos(t - a[j]) > 0) for t in a]) + ease + flare * (r / rows) ** 1.1
            if before is not None: wide = np.maximum(wide, before - .0015)
            before = wide; t = a if not bib else np.pi + (a - np.pi) * (1 - .52 * smooth(v, .99, 1.03)); k = np.interp(t, a, wide); grid.append(np.c_[np.sin(t) * k, np.full(len(a), h), np.cos(t) * k])
        pos[s] = np.concatenate(grid)
    P = pos['f']; n = seg + 1; w = np.zeros((len(P), len(BONES))); leg = smooth(-P[:, 1], -.93, -.70) * .92; side = smooth(P[:, 0], -.075, .075); knee = smooth(-P[:, 1], -.52, -.40) * .75
    w[:, AT['C_Hips']] = 1 - leg
    if top > 1: up = smooth(P[:, 1], .95, 1.1); w[:, AT['C_Spine']] = up; w[:, AT['C_Hips']] *= 1 - up
    for s, v in (('R', side), ('L', 1 - side)): w[:, AT[f'{s}_UpperLeg']] = leg * v * (1 - knee); w[:, AT[f'{s}_LowerLeg']] = leg * v * knee
    I = np.array([t for r in range(rows) for c in range(seg) for t in ([r * n + c, (r + 1) * n + c, r * n + c + 1], [r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1])]); uv = np.c_[np.tile(np.linspace(0, 1, n), rows + 1), np.repeat(np.linspace(0, 1, rows + 1), n)]; part(name, pos, uv, w, I, **({} if front or bib else dict(cover=put(np.packbits((np.abs(F[:, 0]) < .2) & (F[:, 1] < .97) & (F[:, 1] > hem + .07), bitorder='little'), 'u1'))))
tube('skirt', 1.0, .50, .010, .085); tube('mini', 1.0, .62, .010, .06); tube('long', 1.0, .17, .010, .10); tube('tail', .93, .42, .030, .07, .10); tube('apron', 1.17, .53, .034, .02, bib=1.15)

def strap():
    """앞치마 어깨끈. 가슴받이 모서리에서 어깨를 넘어 목 뒤로 간다"""
    pos = {}
    for s in BODY:
        P, b = BODY[s], S[s].bone; big = b['C_Neck'][1] / S['f'].bone['C_Neck'][1]; tree = cKDTree(P); n = normals(P, BI, w0); side = []
        for x in (-1, 1):
            way = np.array([[.066, 1.165, -.14], [.068, 1.21, -.12], [.066, 1.25, -.07], [.060, 1.275, -.01], [.045, 1.28, .05], [.015, 1.265, .09], [-.002, 1.26, .09]]) * [x * (1.12 if s == 'm' else 1), big, 1]; t = np.linspace(0, 6, 25); q = np.stack([np.interp(t, np.arange(7), way[:, i]) for i in range(3)], 1); i = tree.query(q)[1]; m = n[i]; m = (m + np.roll(m, 1, 0) + np.roll(m, -1, 0)) / 3; m[0], m[-1] = m[1], m[-2]; q = P[i] + n[i] * .024; q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4; q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4; go = unit(np.gradient(q, axis=0)); e = unit(np.cross(go, m)) * .009; side += [q - e, q + e]
        pos[s] = np.concatenate(side)
    w = np.zeros((100, len(BONES))); w[:, AT['C_UpperChest']] = 1; I = np.array([t for k in (0, 50) for i in range(24) for t in ([k + i, k + i + 1, k + 25 + i], [k + i + 1, k + 26 + i, k + 25 + i])]); part('strap', pos, np.full((100, 2), .5), w, I)
unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True); strap(); tube('waist', .99, .56, .030, .03, bib=1.35)
def collar(name, high, fold, spread, gap, out):
    """목둘레에 서는 깃. 안쪽에서 올라가 밖으로 접힌다"""
    seg = 40; a = np.linspace(-np.pi + gap, np.pi - gap, seg + 1); pos = {}
    for s in BODY:
        b, P = S[s].bone, BODY[s]; k = s == 'm'; c = np.array([0, b['C_Neck'][1], b['C_Neck'][2]]); near = P[(np.abs(P[:, 1] - c[1] - .040) < .012) & (np.abs(P[:, 0]) < .1)]; mid = (near.max(0) + near.min(0)) / 2; r = (near.max(0) - near.min(0)) / 2; x, z = np.sin(a), np.cos(a); face = smooth(-z, -.2, 1); rows = []
        for lift, grow in ((-.012, out - .012), (high * .55, .006 + out * .5), (high, .007 + out * .4), (high * .95, .011 + out * .5), (high - fold * .5, .015 + out + spread * .4), (high - fold, .019 + out + spread)):
            rows.append(np.c_[x * (r[0] + grow), c[1] + lift - face * .030, mid[2] + z * (r[2] + grow) - face * .006])
        pos[s] = np.concatenate(rows)
    n, m = seg + 1, len(rows); w = np.zeros((n * m, len(BONES))); up = np.repeat([0, .25, .35, .35, .2, .05], n); w[:, AT['C_Neck']] = up; w[:, AT['C_UpperChest']] = 1 - up
    I = np.array([t for r in range(m - 1) for c in range(seg) for t in ([r * n + c, r * n + c + 1, (r + 1) * n + c], [r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c])]); part(name, pos, np.c_[np.tile(np.linspace(0, 1, n), m), np.repeat(np.linspace(0, 1, m), n)], w, I)
collar('collar', .040, .030, .010, .16, -.001); collar('stand', .042, .022, .006, .10, .001); collar('lapel', .030, .040, .020, .95, .012); collar('turtle', .052, .052, .008, 0, .003)

# ── 샘플 배우가 입고 있던 옷. 그림에서 색을 빼고 명암만 남겨 어떤 색으로도 물들일 수 있게 한다 ──
def gray(im, box=None, side=512, keep=1., on=None):
    a = np.asarray(im.convert('RGB').crop(box) if box else im.convert('RGB')).astype(float) @ [.3, .55, .15]; k = a > 12; mid = np.percentile(a[k] if on is None else a[tuple((np.clip(on[:, ::-1], 0, .999) * a.shape).astype(int).T)], 60); a = np.clip((a / mid - 1) * keep + 1, .35, 1.18) / 1.18 * 255; o = Image.fromarray(a.astype('uint8')); o.thumbnail((side, side), Image.LANCZOS); return o
def save(im, name): OUT.mkdir(exist_ok=True); im.save(OUT / f'{name}.webp', 'WEBP', quality=86, method=6)
def worn(name, key, find, pick=None, keep=1., side=512, hides=None):
    s = S[key]; p = s.find(find); P, U, I, w = p['P'].astype(float), p['U'], p['I'], weights(p)
    if pick is not None: I = I[pick(P[I].mean(1), U[I].mean(1))]; u = np.unique(I); P, U, w, I = P[u], U[u], w[u], np.searchsorted(u, I)
    unit = key != 't'; got, on = match(key, unit) if key in 'mt' else (F, np.ones(len(F), bool)); pos = {}
    for g in 'fm': pos[g] = P if g == key else refit(P, w, stretch(got, on, BODY[g], s.bone, S[g].bone), s.bone, S[g].bone)
    im = s.image(p['tex']); lo, hi = U.min(0), U.max(0); lo, hi = np.maximum(0, lo - .004), np.minimum(1, hi + .004); W, H = im.size; save(gray(im, (int(lo[0] * W), int(lo[1] * H), int(hi[0] * W), int(hi[1] * H)), side, keep), name)
    part(name, pos, (U - lo) / (hi - lo), w, I, tex=name, **(dict(cover=put(np.packbits(hides(np.abs(F[:, 0]), F[:, 1]), bitorder='little'), 'u1')) if hides else {}))
worn('tee', 't', 'Tops', hides=lambda x, y: (y > .87) & (y < 1.262) & (x < .22)); worn('shorts', 't', 'Bottoms', keep=.5, hides=lambda x, y: (y > .75) & (y < .96)); worn('sneakers', 't', 'Shoes', side=256)
worn('loafers', 'f', 'Bottoms', lambda c, u: c[:, 1] < .1, side=256); worn('boots', 'm', 'Shoes', lambda c, u: c[:, 1] < .2, keep=.5, side=256); worn('cargo', 'm', 'Shoes', lambda c, u: (u[:, 0] > .5) & (u[:, 0] < .745) & (c[:, 1] > .2) & (c[:, 1] < 1.2), keep=.45, hides=lambda x, y: (y > .24) & (y < .97) & (x < .2))

# ── 얼굴형. 네 사람 얼굴의 점 배치가 같으므로 섞으면 새 얼굴이 된다. 머리 뼈를 기준으로 적는다 ──
face = S['f'].find('Face_00_SKIN'); FACES = {}
for k in 'fmtb':
    q = S[k].find('Face_00_SKIN'); d, i = cKDTree(q['U'] * (.5 if k == 't' else 1)).query(face['U']); assert d.max() < 1e-4; FACES[k] = put(np.round((q['P'][i] - S[k].bone['C_Head']) * 100000), 'i2')
FACES['uv'] = put(face['U'], 'f4'); FACES['n'] = len(face['U'])

# ── 머리 ──
def hair(name, key, *finds, front=None):
    q = [S[key].find(k) for k in finds]; at = np.cumsum([0] + [len(x['P']) for x in q]); P = np.concatenate([x['P'] for x in q]) - S[key].bone['C_Head']; I = np.concatenate([x['I'] + o for x, o in zip(q, at)])
    if front:  # 앞머리 가락만 골라낸다. 묶은 머리나 짧은 머리에 덧붙인다
        w, _, T = rings(P, I); from scipy.sparse.csgraph import connected_components; from scipy.sparse import csr_matrix
        lab = connected_components(csr_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (w.max() + 1,) * 2), False)[1][w]; ok = [k for k in np.unique(lab) if (lambda q: q[q[:, 1].argmin()][2] < -.045 and abs(q[q[:, 1].argmin()][0]) < .105 and np.ptp(q[:, 1]) > .03 and q[:, 1].min() > (.0 if front > .12 else .03))(P[lab == k])]; I = I[np.isin(lab[I[:, 0]], ok)]
        if key == 'f': k = [k for k in ok if P[lab == k][:, 0].mean() > .035]; T = I[np.isin(lab[I[:, 0]], k)]; n = len(P); P = np.concatenate([P, P * [-1, 1, 1]]); q = [{**q[0], 'U': np.concatenate([q[0]['U']] * 2)}]; I = np.concatenate([I, T[:, ::-1] + n])  # 한쪽으로 쏠린 앞머리를 반대쪽에도 채운다
    U = np.concatenate([x['U'] / [len(q), 1] + [i / len(q), 0] for i, x in enumerate(q)]); im = Image.new('L', (1024 * len(q), 1024))
    for i, x in enumerate(q): im.paste(gray(S[key].image(x['tex']), None, 1024, .6, x['U']).resize((1024, 1024)), (1024 * i, 0))
    u = np.unique(I); P, U, I = P[u], U[u], np.searchsorted(u, I); im.thumbnail((1024, 1024)); front or save(im, name); PARTS[name] = dict(n=len(P), tris=len(I), h=put(np.round(P * 15000), 'i2'), uv=put(U, 'f4'), i=put(I, 'u2'), face=key, tex={'bangs': 'bob', 'fringe': 'crop'}.get(name, name)); print(name, len(P), len(I))
hair('bob', 'f', 'Hair_00'); hair('bangs', 'f', 'Hair_00', front=.13); hair('fringe', 'm', 'Hair_00', front=.10); hair('crop', 'm', 'Hair_00'); hair('straight', 't', 'Hair_00', 'HairBack')

# 머리카락을 새로 심는다. 가락은 두피를 따라가는 납작한 띠이고, 끝으로 갈수록 가늘어진다. 샘플에 없는 가르마, 묶은 머리, 파마, 짧은 머리를 만든다
C = np.array([0, .10, .004]); skull = np.concatenate([F[(BW[:, AT['C_Head']] > .5) & (F[:, 1] > S['f'].bone['C_Head'][1] - .02)], S['f'].find('Face_00_SKIN')['P']]) - S['f'].bone['C_Head']
ray = unit(skull - C); far = np.linalg.norm(skull - C, axis=1); tree = cKDTree(ray)
def surf(d):
    d = unit(np.asarray(d, float)); g, i = tree.query(d, 8); w = 1 / (g + .02) ** 2; return C + d * (np.sum(far[i] * w, -1) / w.sum(-1))[..., None]
rng = np.random.default_rng(7)
class Wig:
    def __init__(s): s.P, s.U, s.I, s.n = [], [], [], 0
    def ribbon(s, line, wide, thick=.35, tip=.15, root=.7, out=None):
        line = np.asarray(line, float); m = len(line); t = np.linspace(0, 1, m); go = unit(np.gradient(line, axis=0)); up = unit(line - C) if out is None else out; side = unit(np.cross(go, up)); up = unit(np.cross(side, go)); r = wide * (root + (1 - root) * smooth(t, 0, .3)) * (1 - (1 - tip) * smooth(t, .55, 1)); u0 = rng.integers(8) / 8
        for a, h in ((-1, -.25), (-.55, .75), (0, 1), (.55, .75), (1, -.25)): s.P.append(line + side * (r * a)[:, None] + up * (r * h * thick)[:, None]); s.U.append(np.c_[np.full(m, u0 + (a + 1) / 16), t])
        for k in range(4):
            for i in range(m - 1): a, b = s.n + k * m + i, s.n + (k + 1) * m + i; s.I += [[a, b, a + 1], [b, b + 1, a + 1]]
        s.n += 5 * m
    def lay(s, pts, lift, wide, drop=0, k=9, **o):
        """두피의 자리 몇 개를 이어 가락을 눕힌다. lift는 두피에서 뜨는 높이(뿌리, 가운데, 끝)"""
        d = unit(np.asarray(pts, float) - C); t = np.linspace(0, 1, k); d = unit(np.stack([np.interp(t, np.linspace(0, 1, len(d)), d[:, i]) for i in range(3)], 1)); d = unit(np.concatenate([d[:1], (d[:-2] + d[1:-1] * 2 + d[2:]) / 4, d[-1:]])); q = surf(d) + d * np.interp(t, [0, .5, 1], lift)[:, None]; q[:, 1] -= drop * smooth(t, .6, 1); s.ribbon(q, wide, **o)
    def cap(s, line, lift=.005):
        """가락 사이로 두피가 비치지 않게 안쪽을 덮는다. line보다 앞쪽은 남긴다"""
        A, B = 48, 14; g = np.zeros((B + 1, A + 1, 3))
        for j in range(B + 1):
            for i in range(A + 1): a = i / A * 2 * np.pi; e = np.pi / 2 - (np.pi / 2 - line(a)) * j / B; d = np.array([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)]); g[j, i] = surf(d) + d * lift * (1 - .8 * (j == B))
        n = A + 1; s.P.append(g.reshape(-1, 3)); s.U.append(np.c_[np.tile(np.linspace(0, 6, n) % 1, B + 1), np.repeat(np.linspace(0, .9, B + 1), n)]); s.I += [[x + s.n for x in t] for j in range(B) for i in range(A) for t in ([j * n + i, j * n + i + 1, (j + 1) * n + i], [j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i])]; s.n += (B + 1) * n
    def done(s, name):
        P, U, I = np.concatenate(s.P), np.concatenate(s.U), np.array(s.I); PARTS[name] = dict(n=len(P), tris=len(I), h=put(np.round(P * 15000), 'i2'), uv=put(U, 'f4'), i=put(I, 'u2'), face='f', tex='strand'); print(name, len(P), len(I))
# 이마선. 앞은 이마 위, 옆은 관자놀이를 지나 귀 위, 뒤는 목덜미
edge = lambda a, front=.41, ear=.02, nape=-.62: np.interp(abs((a + np.pi) % (2 * np.pi) - np.pi), [0, .45, .80, 1.10, 1.38, 1.62, 2.2, np.pi], [front, front - .03, front - .15, .03, -.12, ear, nape + .12, nape])
def at(a, e): return C + .1 * np.array([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)])
def rim(n, **k): return [(a, edge(a, **k)) for a in np.linspace(-np.pi, np.pi, n, endpoint=False) + np.pi / n]

w = Wig(); w.cap(edge)  # 옆 가르마로 빗어 넘긴 짧은 머리
for i in range(13): z = .55 + i * .125; w.lay([at(-.62 - i * .06, edge(-.62) + i * .055 + .02), at(-.1 + i * .03, 1.12), at(1.0 + i * .06, .95 - i * .02), at(1.35 + i * .1, .30 - i * .03)], (.004, .020, .006), .020, tip=.3)
for i in range(9): a = .38 - i * .13; w.lay([at(a, edge(a) + .02), at(a + .42, 1.0), at(1.3 + i * .1, .72)], (.006, .024, .010), .017, tip=.3)
for i in range(9): a = -.75 - i * .15; w.lay([at(-.7 - i * .05, .82 + i * .05), at(a - .25, .5), at(a - .45, edge(a - .45) + .03)], (.006, .012, .004), .018, tip=.25)
for a, e in rim(30):
    if abs(a) > 1.5: w.lay([at(a * .97, 1.0), at(a, .45), at(a, e - .02)], (.010, .013, .002), .018, tip=.25)
w.done('part')
w = Wig(); w.cap(edge)  # 짧게 친 머리. 앞머리를 위로 세운다
for ring, (e0, n) in enumerate([(1.45, 8), (1.2, 15), (.95, 21), (.7, 25)]):
    for i in range(n):
        a = (i + ring * .5) / n * 2 * np.pi - np.pi
        if e0 < edge(a) + .06: continue
        f = smooth(-abs(a), -1.4, -.3); b = a + rng.uniform(-.12, .12); w.lay([at(a, e0 + .12), at(b, e0 - .08), at(b + .1, max(e0 - .34, edge(b) - .02))] if f < .3 else [at(a, max(e0 - .22, edge(a) + .02)), at(b, e0), at(b + .16, e0 + .28)], (.004, .013, .008 + .016 * f), .017, k=7, tip=.12)
for a, e in rim(34):
    if abs(a) > 1.25: w.lay([at(a, e + .5), at(a, e + .22), at(a, e - .02)], (.008, .009, .001), .014, k=6, tip=.2)
w.done('short')
def pulled(knot, lift=(.003, .012, .006), part=0):
    """모두 뒤로 당겨 묶은 머리. 가르마에서 갈라져 매듭으로 모인다"""
    w = Wig(); w.cap(edge); k = np.asarray(knot)
    for a, e in rim(46): mid = unit((at(a, e) - C) + unit(k - C) * .1) * .1 + C + [0, .012 * (abs(a) < 1.4), 0]; w.lay([at(a, e + .01), mid, k], lift, .0155, tip=.45)
    for i in range(12): a = (i - 5.5) * .11; w.lay([at(a, edge(a) + .04 + rng.uniform(0, .3)), at(a * 1.3, 1.45), k], (.002, .016, .009), .013, tip=.5, root=.25)
    for s in (-1, 1):  # 귀 앞 잔머리
        w.lay([at(s * .62, .60), at(s * .98, .22), at(s * 1.22, -.30)], (.008, .016, .013), .013, tip=.08); w.lay([at(s * .80, .55), at(s * 1.12, .2), at(s * 1.34, -.16)], (.008, .014, .010), .012, tip=.1)
    return w
def ball(w, c, r, turns=9):
    for i in range(turns):
        a = i / turns * np.pi * 2; ax = np.array([np.cos(a), np.sin(a) * .8, .35]); ax = unit(ax); u = unit(np.cross(ax, [0, 1, .2])); v = np.cross(ax, u); t = np.linspace(0, 1.55 * np.pi, 11); line = c + r * .62 * ax * np.sin(t * .65)[:, None] * .5 + r * (u * np.cos(t)[:, None] + v * np.sin(t)[:, None]); w.ribbon(line, r * .42, .5, tip=.5, out=unit(line - c))
knot = surf(at(np.pi, -.12)) + [0, 0, .006]; w = pulled(knot); ball(w, knot + [0, -.002, .022], .031); w.done('bun')
knot = surf(at(np.pi, .52)); w = pulled(knot)
for i in range(13):
    a = i / 13 * 2 * np.pi; o = np.array([np.cos(a), np.sin(a), 0]); t = np.linspace(0, 1, 12); r = .010 + .024 * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** .8 * (.55 + .45 * (i % 2)); w.ribbon(knot + np.c_[o[0] * r + .008 * np.sin(t * 5 + i), .012 - .27 * t ** 1.35 + o[1] * r * .6, .012 + .062 * np.sin(np.minimum(1, t * 1.5) * np.pi / 2) - .02 * t * t + o[1] * r * .7], .015, .45, tip=.08, out=unit(np.tile(o + [0, 0, .3], (12, 1))))
w.done('pony')
w = Wig(); w.cap(edge, .010)  # 뽀글뽀글한 파마
for ring, (e0, n) in enumerate([(1.35, 7), (1.05, 13), (.78, 18), (.5, 21), (.22, 22), (-.06, 20), (-.34, 16)]):
    for i in range(n):
        a = (i + .5 * (ring % 2)) / n * 2 * np.pi - np.pi
        if e0 < edge(a, .52, -.1) - .02: continue
        d = unit(at(a, e0) - C); c = surf(d) + d * .017; u = unit(np.cross(d, [0, 1, .01])); v = np.cross(d, u); r = .0135 * rng.uniform(.9, 1.15); q = rng.uniform(0, 6.3); t = np.linspace(0, 2.6 * np.pi, 13); s = (1 - .62 * t / t[-1])[:, None]; line = c + r * s * (u * np.cos(t + q)[:, None] + v * np.sin(t + q)[:, None]) + d * (.010 * t / t[-1])[:, None]; w.ribbon(line, .0085, .8, tip=.5, out=np.tile(d, (13, 1)))
w.done('perm')
g = np.tile(np.linspace(0, 1, 512)[:, None], (1, 512)); x = np.linspace(0, 1, 512); lines = sum(np.sin(x * 2 * np.pi * f + rng.uniform(0, 6)) * a for f, a in ((8, .05), (24, .05), (40, .05), (72, .04))); save(Image.fromarray((np.clip(.86 + lines[None] - .22 * np.exp(-((g - 0) / .12) ** 2) + .05 * g, .3, 1) * 255).astype('uint8')), 'strand')

im = S['t'].image(S['t'].find('Body_00_SKIN')['tex']).convert('RGB'); im.thumbnail((1024, 1024), Image.LANCZOS); save(im, 'skin')

OUT.mkdir(exist_ok=True); (OUT / 'parts.bin').write_bytes(blob); (OUT / 'parts.json').write_text(json.dumps(dict(bones=[f'J_Bip_{b}' for b in BONES], parts=PARTS, faces=FACES), separators=(',', ':'))); print(len(blob))
