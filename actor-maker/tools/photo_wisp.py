# 정수리 옆으로 떨어져 나온 가닥과 그 사이로 비치는 빛을 원본에서 그대로 옮긴다. 틈을 뚫어 두면 뒷머리가 비쳐 원본보다 두꺼워 보인다
import sys
from PIL import Image,ImageDraw,ImageFilter
import numpy as np
f=sys.argv[1];h=np.asarray(Image.open(f)).astype('f4').copy();p=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype('f4');X,Y=160,260
def mask(q,b):
    m=Image.new('L',(h.shape[1],h.shape[0]));ImageDraw.Draw(m).polygon([(x+X,y+Y) for x,y in q],fill=255);return np.asarray(m.filter(ImageFilter.GaussianBlur(b))).astype('f4')[...,None]/255
full=np.zeros_like(h);full[Y:Y+p.shape[0],X:X+p.shape[1],:3]=p;full[...,3]=255
outR=[(926,14),(966,65),(986,100),(1026,156),(1050,196),(1090,196),(1090,-30),(926,-30)];m=mask(outR,.7);h[...,3:]*=1-m # 가닥 바깥에 붙은 조각
for q in ([(149,16),(136,28),(100,68),(80,97),(62,130),(50,165),(41,195),(33,222),(31,238),(38,262),(46,290),(48,262),(52,222),(66,196),(84,158),(100,112),(122,76),(146,44)],[(926,16),(966,67),(986,102),(1026,158),(1026,214),(1010,186),(990,145),(968,104),(940,68),(920,44)]):
    m=mask(q,1.2);h=h*(1-m)+full*m
# 오른쪽 관자놀이 옆머리. 옆에서 보면 떠 보여서 지웠던 자리를 되살리고, 찍은 자리에서만 보이게 하는 일은 화면 쪽에서 한다
L=full[...,:3]@np.array([.3,.59,.11],'f4');dark=np.clip((78-L)/34,0,1)[...,None]*mask([(173,474),(200,474),(196,560),(188,576),(173,576)],2);keep=np.maximum(h[...,3:]/255,dark);h=np.concatenate([h[...,:3]*(1-dark)+full[...,:3]*dark,keep*255],-1)
# 귀에 걸친 옆머리는 그림의 검은 데까지 다 채운다. 덜 채우면 귀 앞에 밝은 테가 보인다
dark=np.clip((64-L)/22,0,1)[...,None]*mask([(842,560),(925,490),(968,500),(948,600),(912,606),(874,720),(842,772),(836,740)],2);keep=np.maximum(h[...,3:]/255,dark);h=np.concatenate([h[...,:3]*(1-dark)+full[...,:3]*dark,keep*255],-1)
Image.fromarray(h.clip(0,255).astype('uint8')).save(f)
