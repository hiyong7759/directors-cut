# 원본 배경에서 사람을 지우고 뒤에 세울 배경 그림을 만든다
from PIL import Image,ImageDraw
import numpy as np
from scipy import ndimage as nd
im=np.asarray(Image.open('photo.png').convert('RGB')).astype('f4');H,W=im.shape[:2]
L=im@np.array([.3,.59,.11],'f4');sat=im.max(2)-im.min(2)
pg=Image.new('L',(W,H));d=ImageDraw.Draw(pg);d.polygon([(0,0),(150,0),(60,130),(40,440),(105,560),(125,740),(185,780),(235,930),(362,1098),(362,1120),(335,1150),(300,1236),(0,1236)],fill=255);d.polygon([(960,440),(1040,440),(1040,1150),(1010,1120),(960,1040),(935,990),(905,965),(925,900),(925,790),(985,690),(1005,560)],fill=255)
bg=np.asarray(pg)>0;bg[1236:]=False;bg[:260,:70]=False;bg[200:340,:60]=False;bg[:460,955:]=False
lab,n=nd.label(bg);sz=nd.sum(bg,lab,range(1,n+1));bg=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>4000]);bg=nd.binary_erosion(nd.binary_closing(bg,iterations=3),iterations=9)
out=np.zeros_like(im);w=np.zeros((H,W),'f4');done=np.zeros((H,W),'f4')
for s in (6,20,60,160,400):
    k=nd.gaussian_filter(bg.astype('f4'),s);v=np.stack([nd.gaussian_filter(im[...,c]*bg,s) for c in range(3)],-1)/np.maximum(k,1e-6)[...,None]
    g=np.clip(k/0.12,0,1)*(1-done);out+=v*g[...,None];done+=g
out/=np.maximum(done,1e-6)[...,None];m=nd.gaussian_filter(bg.astype('f4'),4)*bg;out=out*(1-m[...,None])+im*m[...,None]
Image.fromarray(out.clip(0,255).astype('uint8')).save('back.png');Image.fromarray((bg*255).astype('uint8')).save('bgm.png');print(bg.mean())
