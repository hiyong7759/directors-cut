import numpy as np
from PIL import Image
import os
S=os.environ.get('MK','./')+'/';D=os.environ.get('LOOK','look/m-classic')+'/'
im0=Image.open(S+'skin.b4jaw.png');nk0=Image.open(S+'neck.b4jaw.png');print(im0.mode,nk0.mode)
A=np.array(im0.convert('RGBA')).astype(float);c=A[...,:3];e=np.array(Image.open(D+'eye.png').convert('RGB')).astype(float);nk=np.array(nk0.convert('RGBA')).astype(float)
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
X=np.arange(1040)
# 1 볼 끝 톱니와 쐐기: 양옆 색으로 잇는다
for y in range(560,800):
  L,R=832,(860 if y<715 else int(np.interp(y,[715,745,800],[858,849,846])))
  l=c[y-2:y+3,L-4:L].mean((0,1));r=c[y-2:y+3,R:R+3].mean((0,1));t=sm(L,R,X[L:R])[:,None];w=sm(560,590,y)
  c[y,L:R]=c[y,L:R]*(1-w)+(l*(1-t)+r*t)*w
# 2 네모난 갈색 자국 위쪽을 서서히 잇는다
for a in (c,nk[...,:3]):
  top=a[784:790].mean(0)
  for y in range(788,870):
    w=(1-sm(788,868,y))*sm(836,850,X)[:,None]*(X<925)[:,None]; a[y]=a[y]*(1-w)+top*w
# 3 끊긴 턱선: 원본의 그늘을 위로 갈수록 옅게 비춘다
for y in range(770,900):
  xm=np.interp(y,[770,845,900],[846,842,836]); w=sm(772,850,y)*(1-sm(xm-8,xm,X))*sm(800,815,X)*(1-sm(870,898,y)); w=w[:,None]*0.9; c[y]=c[y]*(1-w)+e[y]*w
# 4 귓불 밑에 남은 검은 머리 조각
from PIL import ImageFilter
R=c[725:775,900:950];m=(R.mean(2)<112)&(R[...,0]-R[...,2]<22);mi=np.array(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))).astype(float)[...,None]/255
c[725:775,900:950]=R*(1-mi)+c[776:779,900:950].mean((0,1))*mi
A[...,:3]=c
Image.fromarray(A.clip(0,255).round().astype('uint8')).convert(im0.mode).save(D+'skin.png',optimize=True);Image.fromarray(nk.clip(0,255).round().astype('uint8')).convert(nk0.mode).save(D+'neck.png',optimize=True)
