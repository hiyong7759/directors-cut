# 앞머리에 가렸던 이마를 깨끗한 살로 메우고, 앞머리는 밝기로 투명도를 다시 뜬다.
# 거칠게 오린 그림을 그대로 쓰면 고개를 돌렸을 때 가닥 둘레에 살색 테두리가 남는다.
import sys,numpy as np,cv2
from PIL import Image
D=sys.argv[1];im=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype('f4');H,W=im.shape[:2]
skin=np.asarray(Image.open(D+'/skin.rough.png').convert('RGB')).astype('f4').copy();hair=np.asarray(Image.open(D+'/hair.rough.png').convert('RGBA')).astype('f4').copy()
v,u=np.mgrid[0:H,0:W].astype('f4');st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));bl=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
# 1. 살: 맨살로 보이는 곳만 남기고 나머지는 부드러운 면으로 메운다
r=np.sqrt(((u-452)/245)**2+((v-440)/262)**2);L=im.mean(2)
good=((L>150)&(v>205)&(v<520)&(u>335)&(u<535)&(np.abs(u-452)<np.where(v<400,115-np.clip(330-v,0,130)*.35,60))).astype('f4');good=cv2.erode(good,np.ones((9,9)))
yy=(v-330)/150;xx=(u-452)/200;A=np.stack([np.ones_like(u),xx,yy,xx*xx,yy*yy,xx*yy],-1);m=good>0;fill=np.zeros_like(im)
k=np.linalg.lstsq(A[m][::7],L[m][::7],rcond=None)[0];k[3]=min(k[3],-6);k[4]=min(k[4],0);tone=im[m].mean(0)/L[m].mean();fill=np.clip((A*k).sum(-1),120,185)[...,None]*tone # 색조는 하나로 두고 밝기만 둥글게 한다
side=1-.34*st(.62,1.05,r);fill=fill*np.array([1.012,.994,.994])*side[...,None]**np.array([.85,1.05,1.05]);fill+=bl(np.random.default_rng(3).normal(0,1,im.shape).astype('f4'),.8)*3
near=bl(good,14);keep=np.clip(near*1.6-.3,0,1)*(L>140);open_=((L>136)&(u>322)&(u<548)&(v>183)&(v<425)).astype('u1');cn,lb,sa,_=cv2.connectedComponentsWithStats(open_);open_=(lb==1+np.argmax(sa[1:,4])).astype('f4');inner=cv2.erode(open_,np.ones((9,9)));gap=bl((im-fill)*inner[...,None],26)/np.maximum(bl(inner,26),2e-3)[...,None]*np.clip(bl(inner,60)*6,0,1)[...,None];fill=fill+gap;keep=np.maximum(keep,st(.35,1,bl(cv2.erode(open_,np.ones((7,7))),7))) # 맨살이 보이는 곳은 끝까지 그림 그대로 쓴다
# 눈썹 윗선은 가닥처럼 들쭉날쭉하게 살로 넘어간다
n=bl(np.random.default_rng(5).normal(0,1,(1,W)).astype('f4').repeat(3,0),1.6)[1];n=n/np.abs(n).max()
arch=np.interp(u[0],[200,320,350,375,400,430,490,505,520,545,700],[436,430,456,480,500,505,505,482,452,432,436])[None]+n[None]*np.interp(u[0],[330,360,520,545],[6,2,2,6])[None]
above=1-st(-9,9,v-arch)
zone=above*st(1.12,1.0,r) if 0 else above*(1-st(1.0,1.12,r));w=zone*(1-keep)
skin=skin*(1-w[...,None])+fill*w[...,None]
# 코 옆으로 내려온 가닥 자리도 살로 메운다
s=np.zeros((H,W),'u1');cv2.polylines(s,[np.array([(512,415),(507,470),(512,500),(517,555)])],False,255,26);s2=bl(s.astype('f4')/255,3)
ip=cv2.inpaint(skin.clip(0,255).astype('u1'),(s>0).astype('u1')*255,9,cv2.INPAINT_TELEA).astype('f4');ip=bl(ip,3);skin=skin*(1-s2[...,None])+ip*s2[...,None]
# 눈두덩에 비친 가닥 얼룩은 옆으로 넓게 펴서 고른 그늘로 만든다. 눈썹과 쌍꺼풀 선은 둔다
for P in ([(215,492),(300,484),(352,494),(366,520),(352,538),(330,524),(290,520),(250,528),(222,540),(205,520)],[(540,505),(600,487),(640,480),(662,472),(700,484),(742,510),(768,540),(740,552),(690,534),(640,522),(590,524),(560,540),(545,535)]):
    g=np.zeros((H,W),'u1');cv2.fillPoly(g,[np.array(P)],255);g=bl(g.astype('f4')/255,5);wgt=np.clip(g,.02,1);flat=np.stack([cv2.GaussianBlur(skin[...,q]*wgt,(0,0),sigmaX=30,sigmaY=5)/cv2.GaussianBlur(wgt,(0,0),sigmaX=30,sigmaY=5) for q in range(3)],-1)
    lum=flat.mean(2,keepdims=True);flat=lum*1.07*np.array([1.095,.955,.95])+bl(np.random.default_rng(4).normal(0,1,im.shape).astype('f4'),.8)*2;skin=skin*(1-.88*g[...,None])+flat*.88*g[...,None]
s=np.zeros((H,W),'u1');cv2.polylines(s,[np.array([(752,528),(775,543),(800,557),(830,564)])],False,255,9);s2=bl(s.astype('f4')/255,2.5)[...,None];ip=bl(cv2.inpaint(skin.clip(0,255).astype('u1'),(s>0).astype('u1')*255,7,cv2.INPAINT_TELEA).astype('f4'),2.5);skin=skin*(1-s2)+ip*s2 # 눈꼬리 옆에 남은 오린 자국
# 얼굴 왼쪽 끝은 그림에서 아주 좁게 찍혀, 돌려 보면 눈꼬리 옆이 번진 얼룩으로 늘어난다. 볼 살색으로 고르게 이어 준다
g=np.zeros((H,W),'u1');cv2.fillPoly(g,[np.array([(120,440),(184,450),(196,500),(194,540),(204,610),(120,610)])],255);g=bl(g.astype('f4')/255,8)[...,None];tone2=skin[600:640,205:235].mean((0,1));flat=tone2*(.8+.2*st(470,560,v))[...,None]+bl(np.random.default_rng(6).normal(0,1,im.shape).astype('f4'),.8)*2;skin=skin*(1-g)+flat*g
# 눈 안쪽 구석의 검은 쐐기는 찍은 자리에서만 맞는다
e=np.zeros((H,W),'u1');cv2.fillPoly(e,[np.array([(364,548),(374,552),(388,584),(366,588),(362,566)])],255);e2=bl(e.astype('f4')/255,2);ip=cv2.inpaint(skin.clip(0,255).astype('u1'),cv2.dilate(e,np.ones((5,5))),5,cv2.INPAINT_TELEA).astype('f4');skin=skin*(1-e2[...,None])+(ip*.8+np.array([110,62,60])*.2)*e2[...,None]
# 아랫눈꺼풀에 묻은 흰자는 눈을 감거나 웃을 때 허연 띠로 보인다. 바로 아래 살색을 끌어올려 덮고 눈꺼풀 선만 붉게 남긴다
for P,row in (([(262,566),(300,574),(330,577),(372,572),(380,588),(350,600),(310,602),(276,594),(258,578)],612),([(596,572),(612,584),(640,590),(662,582),(672,586),(660,597),(636,603),(612,599),(596,588)],616)):
    g=np.zeros((H,W),'u1');cv2.fillPoly(g,[np.array(P)],255);g=bl(g.astype('f4')/255,3)[...,None];below=cv2.GaussianBlur(skin[row-6:row+6].mean(0)[None],(0,0),sigmaX=9,sigmaY=.1)[0]
    flat=below[None]*(1-.1*np.exp(-((v-row+34)/9)**2))[...,None]*np.array([1.01,.985,.985])+bl(np.random.default_rng(8).normal(0,1,im.shape).astype('f4'),.8)*2.5;skin=skin*(1-g*.9)+flat*g*.9
# 왼쪽 눈썹 끝은 머리카락 밑으로 이어진다. 메운 살을 두면 옆에서 볼 때 머리 가장자리가 자로 그은 듯 보이므로 그림의 어두운 결을 그대로 깐다
g=np.zeros((H,W),'u1');cv2.fillPoly(g,[np.array([(672,404),(700,396),(812,398),(822,548),(790,540),(748,522),(728,500),(704,458),(676,446)])],255);g=bl(g.astype('f4')/255,5)[...,None];skin=skin*(1-g)+im*g
Image.fromarray(skin.clip(0,255).astype('u1')).save(D+'/skin.png')
# 2. 앞머리: 살보다 얼마나 어두운가로 투명도를 정하고, 섞여 든 살색을 뺀다
S=bl(fill.mean(2),5)/side*.98;al=np.clip((S-10-L)/(S-10-62),0,1);al=st(0,1,np.clip((bl(al,.7)-.06)/.9,0,1)) # 잡티가 점으로 남지 않게 아주 옅은 곳은 비운다
fg=np.where(al[...,None]>.05,(im-(1-al[...,None])*(bl(fill,5)/side[...,None]))/np.maximum(al[...,None],.05),30).clip(8,95);fg=fg*.3+fg.mean(2,keepdims=True)*.7*np.array([1.02,.98,1.0])
tip=426+n[None]*16+bl(np.random.default_rng(9).normal(0,1,(1,W)).astype('f4').repeat(3,0),6)[1][None]*60;end=1-st(-22,20,v-tip)
strand=np.zeros((H,W),'f4');sub=hair[260:,160:160+W];old=sub[...,3]/255
strand=bl(cv2.dilate(((old>.5)&(((u>335)&(u<372)&(v>395)&(v<460))|((u>495)&(u<530)&(v>395)&(v<560)))).astype('f4'),np.ones((5,5))),1.5)
a=al*np.maximum(end,strand);low=st(300,400,v);inn=(1-st(.93,1.03,r))*low+(1-st(1.04,1.18,r))*(1-low);inn=np.where(v>470,np.where((u>480)&(u<540)&(v<570),st(480,490,u)*(1-st(530,540,u)),0),inn)*(np.abs(u-452)<290)
sub[...,3]=(old*(1-inn)+a*inn)*255;sub[...,:3]=sub[...,:3]*(1-inn[...,None])+fg*inn[...,None]
lone=(sub[...,3]>60).astype('u1');cnt,lab,sta,_=cv2.connectedComponentsWithStats(lone);small=np.isin(lab,[i for i in range(1,cnt) if sta[i,4]<900])&(inn>.05);sub[...,3]*=1-np.clip(bl(cv2.dilate(small.astype('f4'),np.ones((9,9))),1.5),0,1) # 외딴 조각은 점처럼 떠 보인다
# 눈썹 끝을 덮는 머리는 가장자리를 넓게 풀어 준다. 밑에 같은 결이 깔려 있어서 비쳐도 티가 안 난다
g=np.zeros((H,W),'u1');cv2.fillPoly(g,[np.array([(640,380),(692,396),(712,430),(734,476),(756,512),(800,530),(822,548),(700,600),(600,500)])],255);g=bl(g.astype('f4')/255,11);g*=st(392,420,v)*(1-st(516,540,v))*st(676,692,u);sub[...,3]*=1-g
sub[...,3]*=1-((u>376)&(u<488)&(v>436)&(v<490)) # 미간에 남은 옅은 점
hair[260:,160:160+W]=sub
rgb=hair[...,:3];q=(hair[...,3:]/255>.25).astype('f4');b=bl(rgb*q,5)/np.maximum(bl(q[...,0],5)[...,None],1e-3);t=np.clip(hair[...,3:]/255/.25,0,1)*1.;hair[...,:3]=np.where(q[...,0:1]>0,rgb,np.where(bl(q[...,0],5)[...,None]>.02,b,rgb))
Image.fromarray(hair.clip(0,255).astype('u1')).save(D+'/hair.png')
