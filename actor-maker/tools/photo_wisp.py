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
Image.fromarray(h.clip(0,255).astype('uint8')).save(f)
