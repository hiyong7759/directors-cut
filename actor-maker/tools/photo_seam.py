# 목 오른쪽 선과 왼쪽 귀 바깥 선. 그림의 색을 선 끝까지 살리고, 선 밖은 끝의 색을 이어서 모델이 그림보다 조금 넓어도 다른 색 띠가 보이지 않게 한다
import sys
from PIL import Image,ImageDraw
import numpy as np
from scipy import ndimage as nd
D=sys.argv[1];p=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype('f4');H,W=p.shape[:2]
def poly(q):
    m=Image.new('L',(W,H));ImageDraw.Draw(m).polygon(q,fill=255);return np.asarray(m)>0
def lay(f,inside,area,soft):
    o=np.asarray(Image.open(f'{D}/{f}').convert('RGB')).astype('f4');iy,ix=nd.distance_transform_edt(~inside,return_distances=False,return_indices=True);c=p[iy,ix];s=np.stack([nd.gaussian_filter(c[...,k],2.5) for k in range(3)],-1);c=np.where(inside[...,None],c,s)
    w=np.clip(nd.gaussian_filter(area.astype('f4'),soft)*2-1,0,1)[...,None];Image.fromarray((o*(1-w)+c*w).clip(0,255).astype('uint8')).save(f'{D}/{f}')
neck=poly([(770,960),(812,900),(832,840),(843,797),(847,797),(840,850),(838,900),(841,945),(848,1000),(857,1036),(815,1100),(740,1100)])
for f in('skin.png','neck.png'): lay(f,neck,poly([(770,960),(812,900),(832,840),(840,792),(925,792),(925,1110),(740,1110)]),5)
ear=poly([(118,562),(124,590),(130,620),(137,655),(144,690),(152,715),(164,740),(176,755),(186,758),(200,758),(200,562)])
lay('neck.png',ear,poly([(85,560),(170,560),(188,758),(180,775),(85,775)]),2)
s=np.asarray(Image.open(f'{D}/skin.png')).astype('f4').copy();t=np.linspace(0,1,17)[None,:,None];s[548:578,178:195]=s[548:578,176:177]*(1-t)+s[548:578,196:197]*t;Image.fromarray(s.clip(0,255).astype('uint8')).save(f'{D}/skin.png')
