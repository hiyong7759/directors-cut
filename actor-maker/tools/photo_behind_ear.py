# 귓불 뒤 머리: 귀에 가려 안 보이는 윗부분이 비어 있어서, 고개를 숙이면 귀와 머리 사이로 배경이 비친다. 귀 뒤로 더 이어 준다
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1:3]; k = 4
h = Image.open(src); a = np.array(h).astype(float)
x0, y0, x1, y1 = 850, 680, 960, 800
m = Image.new('L', ((x1 - x0) * k, (y1 - y0) * k), 0)
ImageDraw.Draw(m).polygon([((x - x0) * k, (y - y0) * k) for x, y in [(872, 800), (874, 768), (896, 756), (900, 700), (908, 693), (920, 694), (934, 700), (941, 710), (942, 730), (939, 748), (934, 765), (926, 784), (918, 800)]], fill=255)
m = np.array(m.filter(ImageFilter.GaussianBlur(4)).resize((x1 - x0, y1 - y0), Image.BOX)).astype(float) / 255
s = a[y0 + 260:y1 + 260, x0 + 160:x1 + 160]; old = s[..., 3:] / 255
tone = np.array([17, 17, 18.]) + 5 * np.sin(np.arange(x0, x1)[None, :, None] * .9 + np.arange(y0, y1)[:, None, None] * .22) * np.sin(np.arange(x0, x1)[None, :, None] * .37)
s[..., :3] = s[..., :3] * old + tone * (1 - old); s[..., 3] = np.maximum(s[..., 3], m * 255)
Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(out)
