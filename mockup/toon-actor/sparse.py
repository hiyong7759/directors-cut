"""표정 값에서 0인 점을 빼고 저장해 배우 파일을 줄인다. 값은 그대로다. 화면에 올릴 때만 쓴다.
쓰는 법: python3 sparse.py actors/man.glb 결과.glb"""
import json, struct, sys
import numpy as np

b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); raw = b[28 + n:]
acc, views = j['accessors'], j['bufferViews']; out, fresh = bytearray(), []
def put(d, old=None):
    out.extend(b'\0' * (-len(out) % 4)); v = {**(old or {}), 'buffer': 0, 'byteOffset': len(out), 'byteLength': len(d)}; out.extend(d); fresh.append(v); return len(fresh) - 1

morph = {i for m in j['meshes'] for p in m['primitives'] for t in p.get('targets', []) for i in t.values()}
kept = {a['bufferView'] for i, a in enumerate(acc) if i not in morph and 'bufferView' in a} | {im['bufferView'] for im in j['images']}
move = {k: put(raw[views[k].get('byteOffset', 0):][:views[k]['byteLength']], views[k]) for k in sorted(kept)}
for im in j['images']: im['bufferView'] = move[im['bufferView']]
for i, a in enumerate(acc):
    if i not in morph:
        if 'bufferView' in a: a['bufferView'] = move[a['bufferView']]
        continue
    v = views[a.pop('bufferView')]; assert a['componentType'] == 5126 and a['type'] == 'VEC3' and not v.get('byteStride') and a['count'] < 65536
    d = np.frombuffer(raw, '<f4', a['count'] * 3, v.get('byteOffset', 0) + a.pop('byteOffset', 0)).reshape(-1, 3); at = np.nonzero(d.any(1))[0]
    if len(at): a['sparse'] = {'count': len(at), 'indices': {'bufferView': put(at.astype('<u2').tobytes()), 'componentType': 5123}, 'values': {'bufferView': put(d[at].tobytes())}}
j['bufferViews'] = fresh; out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
