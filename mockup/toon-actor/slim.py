"""VRoid 캐릭터 파일(.vrm)을 웹에서 바로 열 만큼 줄인다. 그림은 webp로 바꾸고 미리보기 그림은 뺀다.
쓰는 법: python3 slim.py 원본.vrm 결과.glb [man]
man을 붙이면 붉은 눈동자를 갈색으로 바꾸고, 코끝의 붉은 얼룩을 걷어 낸다. 진지한 연기에 어울리지 않아서다"""
import io, json, struct, sys
import numpy as np
from PIL import Image

def repaint(im):
    a = np.asarray(im.convert('RGBA')).astype(float); s = im.width / 700; out = a.copy()
    for x in (45, 215):
        k = np.s_[int(565 * s):int(650 * s), int(x * s):int((x + 90) * s)]; c = a[k][..., :3]; g = c @ [.5, .3, .2]
        out[k][..., :3] = np.stack([g * 1.05, g * .74, g * .52], -1).clip(0, 255)
    y, x = np.mgrid[0:im.height, 0:im.width]; near = np.clip(1.9 - np.hypot(x / s - 174.5, y / s - 216) / 15, 0, 1); skin = a[int(120 * s), int(174 * s), :3]
    keep = np.clip((235 - a[..., :3].sum(-1) / 3 - 75) / 60, 0, 1); w = (near * .8 * (1 - keep))[..., None]; out[..., :3] = out[..., :3] * (1 - w) + skin * w
    return Image.fromarray(out.astype('uint8'))

b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); raw = b[28 + n:]
views, out = j['bufferViews'], bytearray(); images = {i['bufferView']: i for i in j['images'] if 'bufferView' in i}
face = {j['images'][j['textures'][p['textureProperties'][k]]['source']]['bufferView'] for p in j['extensions']['VRM']['materialProperties'] if 'EyeIris' in p['name'] for k in ('_MainTex', '_ShadeTexture')}
for k, v in enumerate(views):
    d = raw[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    if k in images:
        im = Image.open(io.BytesIO(d))
        if sys.argv[3:] == ['man'] and k in face: im = repaint(im)
        side = 64 if images[k].get('name') == 'Thumbnail' else 2048; im.thumbnail((side, side), Image.LANCZOS)
        im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB'); s = io.BytesIO(); im.save(s, 'WEBP', quality=90, method=6, exact=True)
        if len(s.getvalue()) < len(d): d = s.getvalue(); images[k]['mimeType'] = 'image/webp'
    out += b'\0' * (-len(out) % 4); v['byteOffset'], v['byteLength'] = len(out), len(d); out += d
out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
