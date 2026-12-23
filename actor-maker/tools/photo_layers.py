# 원본 그림을 피부 층과 머리카락 층으로 나눈다. 좌표는 가로 1040 기준(원본 104칸의 10배)
import numpy as np,cv2
from PIL import Image
W,H=1040,1250
up=np.asarray(Image.open('up12.png').resize((W,H),1)).astype('f4');rf=np.asarray(Image.open('ref.png').resize((W,H),3)).astype('f4')
g=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
im=np.clip(up+g(rf,14)-g(up,14),0,255)
b=14;im=cv2.copyMakeBorder(im[b:H-b,b:W-b],b,b,b,b,cv2.BORDER_REFLECT_101)   # 흰 테두리 걷어내기
Image.fromarray(im.astype('uint8')).save('photo.png')
L=im@np.array([.3,.59,.11],'f4')
poly=lambda *p:cv2.fillPoly(np.zeros((H,W),'uint8'),[np.array(p,'i4')],1).astype(bool)
# 머리카락이 아닌 어두운 곳: 눈, 콧구멍, 입, 귀 속, 옷
EARP=poly((904,590),(910,575),(924,592),(933,604),(934,562),(945,535),(962,513),(985,528),(1002,553),(1002,587),(992,627),(977,662),(968,692),(947,732),(917,761),(891,781),(880,785),(848,785),(842,770),(846,740),(860,710),(873,680),(884,650),(893,620))
temple=poly((186,505),(420,505),(420,640),(196,640))|poly((540,505),(730,505),(752,548),(752,640),(540,640))
eyes=poly((225,545),(300,515),(400,560),(400,600),(225,600))|poly((540,600),(560,560),(640,515),(740,560),(740,600))
no=eyes|poly((350,600),(560,600),(620,960),(330,960))|poly((0,960),(870,960),(1040,960),(1040,1250),(0,1250))|EARP|temple
dark=(L<88)&~no
n,lab,st,_=cv2.connectedComponentsWithStats(dark.astype('uint8'));keep=np.zeros_like(dark)
for i in range(1,n):
    if st[i,4]>400: keep|=lab==i
np.save('keep.npy',keep)
v=im.copy();v[keep]=v[keep]*.4+np.array([255,0,0])*.6;v[no]=v[no]*.7+np.array([0,255,0])*.3
Image.fromarray(np.hstack([im,v]).astype('uint8')).resize((1664,1000)).save('see.png')
# ── 두 층으로 나누기 ──
brow=poly((195,470),(230,435),(330,430),(400,480),(400,520),(195,520))|poly((520,470),(560,435),(700,430),(735,520),(520,520))
cut=no|poly((0,770),(330,770),(330,960),(0,960))|poly((600,700),(836,700),(843,750),(848,787),(845,960),(600,960))
dark=(L<88)&~cut;n,lab,st,_=cv2.connectedComponentsWithStats(dark.astype('uint8'));hair=np.zeros_like(dark)
for i in range(1,n):
    if st[i,4]>400: hair|=lab==i
def fill(im,ok): # 빈 곳을 둘레 색으로 부드럽게 메운다
    lv=[(im*ok[...,None],ok.astype('f4'))]
    while min(lv[-1][1].shape)>4: a,w=lv[-1];lv.append((cv2.resize(a,None,fx=.5,fy=.5,interpolation=3),cv2.resize(w,None,fx=.5,fy=.5,interpolation=3)))
    out=lv[-1][0]/np.maximum(lv[-1][1],1e-6)[...,None]
    for a,w in lv[-2::-1]:
        u=g(cv2.resize(out,(w.shape[1],w.shape[0]),interpolation=1),1);out=u*(1-np.clip(w,0,1))[...,None]+a/np.maximum(w,1e-6)[...,None]*np.clip(w,0,1)[...,None]
    return out
D=lambda m,k:cv2.dilate(m.astype('uint8'),np.ones((k,k),'uint8')).astype(bool)
rb=g(im[...,0]-im[...,2],2);cloth=(L<75)&poly((250,1090),(420,1090),(420,1250),(250,1250),(0,1250))|(L<80)&poly((700,960),(1040,900),(1040,1250),(700,1250))
bg=(rb<1)&(L>95);n,lab,st,_=cv2.connectedComponentsWithStats(bg.astype('uint8'));bg=np.zeros_like(bg)
for i in range(1,n):
    if st[i,4]>3000: bg|=lab==i
bg&=~poly((180,560),(840,560),(840,850),(600,1090),(330,1040),(220,800))
hs=hair&~D(brow&(L<90),1)
bad=D(hs,25)|(D(hs,61)&(L<135)&~brow&~eyes)|D(bg,17)|D(cloth,15)
bad&=~(brow&~D(bg,3)); bad&=~(eyes&(np.arange(H)[:,None]>530))
face=poly((190,520),(400,150),(560,170),(850,520),(845,790),(600,1100),(330,1080),(200,800))
bad|=(L<70)&~face&~EARP
def smoothfill(im,ok,n=500): # 가장자리 색이 끊기지 않게 이어지도록 고르게 번지게 한다
    s=cv2.resize(fill(im,ok).astype('f4'),(W//4,H//4),interpolation=3);o4=cv2.resize(ok.astype('f4'),(W//4,H//4),interpolation=3)>.99;b0=cv2.resize(im.astype('f4'),(W//4,H//4),interpolation=3);k=np.array([[0,.25,0],[.25,0,.25],[0,.25,0]],'f4')
    s[o4]=b0[o4]
    for _ in range(n): s=cv2.filter2D(s,-1,k,borderType=cv2.BORDER_REPLICATE);s[o4]=b0[o4]
    s=cv2.resize(s,(W,H),interpolation=2);m=g(cv2.erode(ok.astype('f4'),np.ones((9,9))),3)[...,None];return im*m+s*(1-m)
# 얼굴, 목, 귀 테두리 안쪽만 살로 믿는다
faceP=poly((178,600),(190,740),(206,805),(226,868),(249,922),(284,978),(321,1028),(365,1084),(402,1103),(455,1114),(520,1112),(576,1095),(635,1062),(694,1014),(743,970),(782,926),(812,868),(831,810),(846,750),(854,640),(845,560),(820,500),(600,130),(400,130),(200,440))
neckP=poly((420,1122),(455,1132),(525,1130),(590,1110),(650,1075),(710,1027),(762,980),(800,935),(830,880),(838,850),(836,960),(842,1010),(845,1050),(720,1236),(420,1236),(398,1170),(384,1118))
jawP=cv2.morphologyEx((faceP|neckP).astype('uint8'),cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(41,41)));ok=(cv2.erode(jawP,np.ones((5,5)))>0)|(cv2.erode(EARP.astype('uint8'),np.ones((13,13)))>0)
ok&=~(D(hs,9)&~brow)
yy0=np.arange(H)[:,None];ok&=~((L<92)&(yy0<430))&~((D(hs,31)&(L<118))&~brow&~eyes)
src=im.copy();eye=im.copy()
# 눈 안쪽은 눈알이 따로 그려진다. 살 쪽은 위아래 눈꺼풀 가장자리 색으로 메우고, 눈알 쪽은 눈동자를 흰자로 메운다
EYE=[(((382,579),(366,554),(350,539),(332,530),(312,530),(292,536),(270,548),(244,561)),((265,570),(284,577),(300,583),(322,586),(345,585),(366,585)),(326,549,37,34)),(((553,583),(568,564),(583,550),(600,543),(620,539),(645,538),(668,543),(690,552),(714,566)),((682,581),(660,591),(640,596),(620,595),(600,593),(575,590)),(637,551,37,36))]
for up_,lo_,(ex,ey,ea,eb) in EYE:
    u_=np.array(sorted(up_));l_=np.array(sorted((up_[0],*lo_,up_[-1])));xs=np.arange(W);yu=np.interp(xs,u_[:,0],u_[:,1]);yl=np.interp(xs,l_[:,0],l_[:,1])-7;sb=g(im,3)
    cu=sb[np.clip(yu-1,0,H-1).astype(int),xs];cl=sb[np.clip(yl+9,0,H-1).astype(int),xs];cu=cv2.GaussianBlur(cu[None],(0,0),5)[0]*.8;cl=cv2.GaussianBlur(cl[None],(0,0),9)[0]
    Y=np.arange(H)[:,None];w_=np.clip((yl[None]-3-Y)/np.maximum(yl-yu,4)[None]*2.2-1.0,0,1)[...,None];rim=cu[None]*w_+cl[None]*(1-w_);iris_=((np.arange(W)[None]-ex)/(ea+4))**2+((Y-ey)/(eb+4))**2<1;sh=np.where(D(iris_,5)[...,None],999,g(src,1.5));rim=np.minimum(rim,sh)
    e_=g((poly(*up_,*lo_)&(Y<yl[None]+1)).astype('f4'),1.0)[...,None];src=src*(1-e_)+rim*e_
    yy1,xx1=np.mgrid[:H,:W];iris=((xx1-ex)/ea)**2+((yy1-ey)/eb)**2<.97;ring=D(iris,25)&~iris&(yy1>ey-8)
    c=fill(im,ring&(L>95));c=g(c.astype('f4'),6);m_=g(iris.astype('f4'),1.5)[...,None]*np.clip((yy1-(yu[None]+4))/10,0,1)[...,None];eye=eye*(1-m_)+np.minimum(c,205)*m_
# 눈동자만 떼어 둔다. 눈꺼풀에 가린 위쪽은 가까운 눈동자 색으로 메운다
T_=[]
for (up_,lo_,_),(ex,ey,ea,eb) in zip(EYE,((325,545,32.5,33.5),(638,549.5,34.5,34.5))):
    ky,kx=np.mgrid[:128,:128].astype('f4');kx=(kx+.5)/64*1.2-1.2;ky=1.2-(ky+.5)/64*1.2;mu=(ex+kx*ea).astype('f4');mv=(ey-ky*eb).astype('f4')
    u_=np.array(sorted(up_));t_=cv2.remap(im.astype('f4'),mu,mv,1);r_=np.hypot(kx,ky);ok_=(r_<.88)&(mv>np.interp(mu,u_[:,0],u_[:,1])+7)
    f_=fill(t_,ok_);m_=g(cv2.erode(ok_.astype('f4'),np.ones((3,3))),1)[...,None];T_.append(t_*m_+f_*(1-m_))
Image.fromarray(np.hstack(T_).clip(0,255).astype('uint8')).save('iris.png')
eye=np.where(eye>215,215+(eye-215)*.6,eye);Image.fromarray(eye.clip(0,255).astype('uint8')).save('eye.png')
nk=((cv2.erode(neckP.astype('uint8'),np.ones((9,9)))>0)|(np.where(np.arange(W)[None]>640,D(neckP,61),D(neckP,19))&faceP&(cv2.erode((faceP|neckP).astype('uint8'),np.ones((9,9)))>0)))&(np.arange(H)[:,None]<1226);nk0=cv2.erode(neckP.astype('uint8'),np.ones((25,25)))>0;Image.fromarray(np.where(cv2.dilate(neckP.astype('uint8'),np.ones((3,3)))[...,None]>0,smoothfill(im,nk,900),smoothfill(im,nk,900)).clip(0,255).astype('uint8')).save('neck.png')
im0=im;im=src
skin=smoothfill(im,ok);im=im0;far=np.clip(cv2.distanceTransform((~ok).astype('uint8'),2,5)/110,0,1)[...,None];md=np.median(im[600:760,600:780].reshape(-1,3),0);skin=skin*(1-far*.85)+md*far*.85
# 머리카락 층: 얼마나 가렸는지를 밝기 차이로 잰다. 가는 가닥이 반투명하게 남는다
under=np.where((faceP|neckP|EARP|brow)[...,None],skin,fill(im,bg))
Lu=under@np.array([.3,.59,.11],'f4');al=np.clip((Lu-L-6)/np.maximum(Lu-52,20),0,1)
near=D(hs,41)&~cut;al=al*g(near.astype('f4'),4);al=np.where(cv2.erode(hs.astype('uint8'),np.ones((5,5),'uint8'))>0,1,al)*(~cut)
bw=g(brow.astype('f4'),9);al=al*(1-bw*(1-np.clip((505-np.arange(H)[:,None])/80.,0,1)))
al=al*(1-g(poly((100,600),(143,585),(147,600),(152,560),(158,625),(164,560),(170,600),(176,552),(181,590),(192,556),(212,775),(100,775)).astype('f4'),1.5));al=np.clip((al-.08)/.88,0,1);al=g(al.astype('f4'),.8);hc=fill(im,(al>.93))
# 두 층을 겹치면 원본과 똑같아지도록, 머리카락이 옅은 자리에 남은 차이를 살 층에 돌려준다
sb_=cv2.GaussianBlur(im,(0,0),6)[:,826:827];sm_=g((poly((836,520),(925,520),(908,575),(892,622),(870,690),(846,758),(836,775))).astype('f4'),4)[...,None];skin=skin*(1-sm_)+sb_*sm_
inside=g(cv2.erode((faceP|brow|poly((190,440),(215,300),(270,150),(400,100),(640,100),(800,300),(835,480))).astype('uint8'),np.ones((9,9))).astype('f4'),3);back=(src-al[...,None]*hc)/np.maximum(1-al,.12)[...,None];m_=(np.clip((.88-al)/.12,0,1)*inside)[...,None];skin=skin*(1-m_)+np.clip(back,0,255)*m_
edge_=g((poly((100,540),(150,535),(172,535),(192,540),(200,790),(100,790))&~D(bg,5)).astype('f4'),1.5)[...,None];n_=np.asarray(Image.open('neck.png')).astype('f4');lw=g(poly((0,440),(260,440),(230,840),(0,840)).astype('f4'),8)[...,None];n_=n_*(1-lw)+skin*lw;Image.fromarray((n_*(1-edge_)+im*edge_).clip(0,255).astype('uint8')).save('neck.png') # 왼쪽 귀 앞머리는 너무 얇아서 살에 바로 그린다
m_=(np.clip((al-.5)/.2,0,1)*(1-g(D(bg,13).astype('f4'),2)))[...,None];hc=hc*(1-m_)+np.clip((src-(1-al[...,None])*skin)/np.maximum(al,.4)[...,None],0,255)*m_
px,py=160,260
# 원본은 정수리와 오른쪽 끝이 잘려 있다. 가까운 머리카락을 접어 이어 붙인다
yy,xx=np.mgrid[-py:H,-px:W+px].astype('f4');sx=np.where(xx<0,-xx,np.where(xx>1012,2024-xx,xx));sy=np.where(yy<4,4-(yy-4)*.62,yy)
rgba=cv2.remap(np.dstack([hc,al*255]).astype('f4'),sx.astype('f4'),sy.astype('f4'),1)
A=rgba[...,3];rag=g(np.random.default_rng(3).normal(size=A.shape).astype('f4'),3);rag=rag/rag.std()
dome=1-np.sqrt(((xx-532)/402)**2+((yy-40)/195)**2);A=np.where(yy<8,np.clip((dome+rag*.004)*60,0,1)*255,A)
side=(xx>1008);A=np.where(side,np.clip((40*np.sqrt(np.clip(1-((yy-325)/205)**2,0,1))+1006+rag*.7-xx)/3,0,1)*255*(abs(yy-325)<203),A);A=np.where(xx<6,A*(yy>150),A);A=np.where(xx<0,0,A);A=np.where((yy>110)&(yy<350),A*np.clip((xx-38)/12,0,1),A)
back_=cv2.fillPoly(np.zeros(A.shape,'uint8'),[np.array([(839,772),(852,770),(893,770),(906,762),(940,742),(925,800),(905,850),(880,915),(866,925),(855,950),(842,950)])+[px,py]],1)
A=np.maximum(A,g(back_.astype('f4'),1)*255);rgba[...,3]=A
# 머리카락 끝에서 색이 까맣게 빠지거나 살색이 묻은 점은 가까운 머리카락 색으로 메운다
lum_=rgba[...,:3]@np.array([.3,.59,.11],'f4');low_=(yy>530)&(yy<800)&(xx>120)&(xx<200);bad_=((lum_<17)&(A<253))|(low_&(A<250))
from scipy.ndimage import distance_transform_edt as edt_
ok_=~D(bad_,3)&(A>250)&(lum_<60);ix_=edt_(~ok_,return_distances=False,return_indices=True);fillc=rgba[ix_[0],ix_[1],:3];w_=g(D(bad_,3).astype('f4'),.7)[...,None];rgba[...,:3]=rgba[...,:3]*(1-w_)+fillc*w_
o_=rgba[py:,px:px+W];a_=o_[...,3:]/255;e=np.abs(skin*(1-a_)+o_[...,:3]*a_-im).mean(2);print('겹친 차이 이마',e[180:420,290:560].mean().round(2),e[200:270,300:360].max().round(1))
Image.fromarray(skin.clip(0,255).astype('uint8')).save('skin.png');Image.fromarray(rgba.clip(0,255).astype('uint8')).save('hair.png')
np.save('alpha.npy',al);Image.fromarray((cv2.erode((~bg).astype('uint8'),np.ones((21,21)))*255).astype('uint8')).resize((260,312),0).save('allow.png')
v=np.full(rgba.shape[:2]+(3,),[200,120,120],'f4');v=v*(1-A[...,None]/255)+rgba[...,:3]*A[...,None]/255
o=Image.new('RGB',(1900,1000));o.paste(Image.fromarray(im.astype('uint8')).resize((600,721)),(0,0));o.paste(Image.fromarray(skin.clip(0,255).astype('uint8')).resize((600,721)),(610,0));o.paste(Image.fromarray(v.clip(0,255).astype('uint8')).resize((680,755)),(1215,0));o.crop((0,0,1900,760)).save('see.png')
# 목이 옷깃보다 길어도 옷 색이 목에 묻지 않게, 옷깃 자리는 가까운 목 피부색으로 메운다
n_=np.asarray(Image.open('neck.png').convert('RGB')).astype('f4');ny,nx=np.mgrid[0:H,0:W];ln_=n_@np.array([.3,.59,.11],'f4')
co_=D((ny>1035)&((nx<440)|(nx>690))&(ln_<72),9)|((ny>1000)&((nx<345)|(nx>868)));ix_=edt_(co_,return_distances=False,return_indices=True)
fl_=n_[ix_[0],ix_[1]];fl_=cv2.GaussianBlur(fl_,(0,0),12);w_=g(co_.astype('f4'),3)[...,None];Image.fromarray((n_*(1-w_)+fl_*w_).clip(0,255).astype('uint8')).save('neck.png')
n_=np.asarray(Image.open('neck.png').convert('RGB')).astype('f4');ln_=cv2.GaussianBlur(n_@np.array([.3,.59,.11],'f4'),(0,0),3);k_=np.maximum(1,96/np.maximum(ln_,8));skin_=np.array([118,100,99],'f4')
w_=(g(((ny>830)&(nx<420)).astype('f4'),12)*np.clip((96-ln_)/14,0,1))[...,None];Image.fromarray((n_*(1-w_)+skin_*w_).clip(0,255).astype('uint8')).save('neck.png')
# 보이는 귀는 원본 그대로 쓴다. 앞에서 머리카락에 가린 살을 메우다가 귀 안쪽까지 흐려졌다
s_=np.asarray(Image.open('skin.png').convert('RGB')).astype('f4');er_=poly((911,582),(934,612),(934,566),(965,516),(1000,536),(1000,600),(975,680),(930,750),(885,781),(851,781),(850,752),(872,700),(895,632));w_=g(cv2.erode(er_.astype('uint8'),np.ones((3,3))).astype('f4'),1.2)[...,None]
Image.fromarray((s_*(1-w_)+im*w_).clip(0,255).astype('uint8')).save('skin.png')

# 목덜미 머리는 오려 낸 자리에 검은 테두리가 남아서 안쪽 색으로 메우고, 관자놀이에 걸린 머리 조각은 지운다
h_=np.asarray(Image.open('hair.png')).astype('f4');hy,hx=np.mgrid[0:h_.shape[0],0:h_.shape[1]];hx=hx-160;hy=hy-260
zn_=(hx>826)&(hx<935)&(hy>690)&(hy<990);in_=cv2.erode((h_[...,3]>200).astype('uint8'),np.ones((5,5)),iterations=3)>0;in_&=(hx>856)|(hy<690);ix_=edt_(~in_,return_distances=False,return_indices=True)
fl_=cv2.GaussianBlur(h_[ix_[0],ix_[1]][...,:3],(0,0),3);ed_=g((zn_&~in_).astype('f4'),1.5)[...,None]*zn_[...,None];h_[...,:3]=h_[...,:3]*(1-ed_)+fl_*ed_
h_[...,3]*=1-g(((hx>174)&(hx<200)&(hy>492)&(hy<610)).astype('f4'),2);Image.fromarray(h_.clip(0,255).astype('uint8')).save('hair.png')
