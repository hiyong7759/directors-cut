# 사람의 윤곽을 원본에서 떠낸다. 투명도 0은 배경, 절반부터 1까지는 윤곽에서 안쪽으로 들어온 거리. 배경 그림도 윤곽 바로 앞까지 원본으로 채운다
import sys
from PIL import Image,ImageDraw
import numpy as np
from scipy import ndimage as nd
D=sys.argv[1];p=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype('f4');H,W=p.shape[:2]
L=p@np.array([.3,.59,.11],'f4');cool=nd.gaussian_filter(p[...,2]-p[...,0],1.2)
seed=np.asarray(Image.open('bgm.png').convert('L'))>128;seed&=nd.gaussian_filter(L,1)>110
c=Image.new('L',(W,H));ImageDraw.Draw(c).polygon([(965,30),(1020,30),(1020,120)],fill=255);ImageDraw.Draw(c).polygon([(22,24),(90,24),(50,110),(30,175),(22,205)],fill=255);seed|=np.asarray(c)>0 # 오른쪽 위 배경
near=nd.binary_dilation(seed,iterations=60)
sky=(L>100)&(cool>-1)&near|seed;sky|=(L>172)&near # 윤곽을 따라 난 흰 테두리까지 배경으로 본다
lab,n=nd.label(sky);keep=np.unique(lab[seed]);sky=np.isin(lab,keep[keep>0]);sky=nd.binary_opening(nd.binary_fill_holes(sky),iterations=2)|seed
w=np.zeros((H,W),bool);w[930:970,850:876]=True;sky|=nd.binary_opening(w&(L>132),iterations=1) # 목덜미 머리카락 사이로 보이는 배경
# 거울처럼 이어 붙인 가장자리는 원본이 아니라서 쓰지 않는다
real=np.zeros((H,W),bool);real[15:1235,16:1026]=True
sky[222:328,16:38]=True # 왼쪽 위 번진 자국은 머리카락이 아니라 배경이다
d=nd.distance_transform_edt(~sky);a=np.where(sky,0,127+128*np.clip(d/16,0,1));a=np.where(~real&(a<255)&(a>0),255,a);a=np.where(~real&sky,1,a)
# 살과 옷, 귀와 머리가 만나는 안쪽 선도 원본 색을 쓴다. 표정을 지어도 움직이지 않는 곳만 고른다
g=Image.new('L',(W,H));dr=ImageDraw.Draw(g)
for q in ([(851,968),(855,1000),(863,1040),(830,1094),(797,1146),(736,1236)],[(909,983),(900,1006),(883,1026),(866,1041)],[(850,786),(846,830),(842,880),(842,920),(850,968)],[(850,782),(885,782),(915,762),(940,735)],[(858,940),(868,962),(884,964)],[(848,770),(872,700),(905,605),(932,565),(946,592)],[(934,566),(965,516),(985,530),(1001,548)],[(366,1112),(378,1148),(402,1213),(412,1236)],[(120,575),(137,650),(160,710),(186,760)],[(172,540),(172,640),(190,760)],[(839,745),(839,795),(835,830),(829,858)],[(872,935),(871,966)],[(930,738),(922,770)],[(851,900),(854,935)],[(136,590),(150,640)],[(826,850),(822,866)],[(368,1088),(378,1104),(379,1122)]):
    dr.line(q,fill=255,width=16,joint='curve')
    for x,y in q: dr.ellipse([x-8,y-8,x+8,y+8],fill=255)
dr.polygon([(935,568),(965,518),(985,532),(1001,550),(1001,575),(965,575)],fill=255)
for q,w in (([(368,1095),(400,1116),(430,1126),(480,1132)],26),([(384,1112),(396,1160)],24),([(343,591),(356,584),(367,573)],11),([(604,577),(616,590),(638,598)],11)): dr.line(q,fill=255,width=w,joint='curve')
g=np.asarray(g)>0;a=np.where(g&~sky&(a>183),234,a)
Image.fromarray(np.dstack([p,a]).clip(0,255).astype('uint8')).save(f'{D}/trace.png')
b=np.asarray(Image.open('back.png').convert('RGB')).astype('f4');s=nd.gaussian_filter((sky&real).astype('f4'),.6)*(sky&real);e=sky&real;e[205:345,16:44]=True;w=np.where(e,1,0)[...,None];Image.fromarray((b*(1-w)+p*w).astype('uint8')).save(f'{D}/back.png')
v=p.copy();e=sky^nd.binary_erosion(sky);v[e]=[255,0,0];Image.fromarray(v.astype('uint8')).save('trace_view.png');print(sky.mean())

# 귀 위쪽에서 머리카락과 귀 사이가 비지 않게 머리카락을 귀 쪽으로 조금 늘인다
h=np.asarray(Image.open(f'{D}/hair.png')).astype('f4').copy();PX,PY=160,260;
for (v0,v1,u0,u1) in ((505,575,955,1012),(14,160,900,1026),(60,320,30,110)):
    r=h[PY+v0:PY+v1,PX+u0:PX+u1];solid=r[...,3]>235;ds,(iy,ix)=nd.distance_transform_edt(~solid,return_indices=True);m=(ds<(24 if v0>400 else 6))&~solid&~sky[v0:v1,u0:u1];r[m]=np.dstack([r[...,:3],np.full(r.shape[:2],255.)])[iy,ix][m]
Image.fromarray(h.clip(0,255).astype('uint8')).save(f'{D}/hair.png')
