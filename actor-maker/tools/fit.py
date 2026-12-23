import gzip,struct,json,sys,numpy as np
from scipy.optimize import lsq_linear
D='/home/user/directors-cut/actor-maker/data/'
def rd(n):
    b=gzip.decompress(open(D+n+'.bin','rb').read());k=struct.unpack('<I',b[:4])[0];h=json.loads(b[4:4+k])
    return h['meta'],{a[0]:np.frombuffer(b,a[1],a[3],4+k+a[2]) for a in h['arrays']}
m,b=rd('body');B=b['pos'].reshape(-1,3).astype(float)
def delta(s,k):
    meta,t=s;D=np.zeros_like(B)
    if k in meta['at']:
        a,n=meta['at'][k];i=t['i'][a:a+n];D[i]=np.stack([t[c][a:a+n] for c in'xyz'],1)*meta['step']/1000
    return D
det=rd('detail')
def base(g,age,asian,muscle='average',fat='average',fatmin=0.0):
    P=B.copy();a=[('child',(25-age)/15),('young',(age-10)/15)] if age<25 else [('young',1)]
    for n,w in a:
        s=rd(f'macro-{g}-{n}')
        for r,rw in(('asian',asian),('caucasian',1-asian)):P+=w*rw*delta(s,r)
        P+=w*((1-fatmin)*delta(s,'average-average')+fatmin*delta(s,'average-min'))
    return P
def near(x,y,z,front=True):
    d=((B[:13380]-[x,y,z])**2).sum(1);return int(d.argmin())
L=dict(in_=near(.125,7.27,1.40),out=near(.475,7.28,1.30),up=near(.31,7.335,1.42),lo=near(.31,7.215,1.40),wing=near(.185,6.90,1.47),base=near(0,6.83,1.56),mc=near(.27,6.60,1.41),lt=near(0,6.71,1.57),lb=near(0,6.51,1.55),lm=near(0,6.61,1.55),chin=near(0,6.14,1.37),brow=near(.3,7.47,1.42))
L.update(in_=7821,out=7781,up=7774,lo=7761)
# 옆선은 그 높이에서 가장 바깥 점
def side(y): 
    c=[i for i in range(13380) if abs(B[i,1]-y)<.05 and B[i,2]>.45 and B[i,0]>0];return max(c,key=lambda i:B[i,0])
L['face']=max([i for i in range(13380) if abs(B[i,1]-7.2)<.06 and B[i,2]>.68 and B[i,0]>0],key=lambda i:B[i,0]);L['jaw']=side(6.6);L['ch2']=side(6.3)
S=[('head-scale-horiz',),('head-scale-vert',),('head-fat',),('l-eye-scale',),('l-eye-height2',),('l-eye-height1',),('l-eye-height3',),('l-eye-trans','in','out'),('l-eye-trans','down','up'),('l-eye-corner1','down','up'),('l-eye-push1','in','out'),('l-eye-push2','in','out'),('eyebrows-trans','down','up'),('nose-scale-vert',),('nose-scale-horiz',),('nose-width3',),('nose-trans','down','up'),('nose-flaring',),('mouth-scale-horiz',),('mouth-trans','down','up'),('mouth-upperlip-height',),('mouth-lowerlip-height',),('chin-height',),('chin-jaw-drop',),('l-cheek-bones',)]
def obs(P):
    zc=P[L['face']][2];p={k:P[v]*np.array([(c:=10/(10-(P[v][2]-zc))),1,1])+0 for k,v in L.items()}
    ey=P[L['up']][1]
    for k in p: c=10/(10-(P[L[k]][2]-zc)); p[k]=np.array([p[k][0],ey+(p[k][1]-ey)*c,p[k][2]])
    e=p['up'][1]*.5+p['lo'][1]*.5
    return np.array([p['out'][0]-p['in_'][0],2*p['in_'][0],p['up'][1]-p['lo'][1],e-p['base'][1],e-p['lm'][1],e-p['chin'][1],2*p['wing'][0],2*p['mc'][0],2*p['jaw'][0],2*p['ch2'][0],p['lt'][1]-p['lm'][1],p['lm'][1]-p['lb'][1],p['brow'][1]-e,(p['out'][1]-p['in_'][1])]),2*p['face'][0]
N=['눈너비','눈사이','눈높이','코밑','입','턱끝','코너비','입너비','턱선','턱아래','윗입술','아랫입술','눈썹','눈꼬리']
def solve(P0,target,reg=.05,wt=None):
    o0,_=obs(P0);J=[];names=[]
    for s in S:
        k=s[0];lo,hi=s[1:] if len(s)>1 else('decr','incr')
        for e,sg in((lo,-1),(hi,1)):
            d=delta(det,f'{k}-{e}')+(delta(det,f'r-{k[2:]}-{e}') if k[:2]=='l-' else 0);J.append((obs(P0+d)[0]-o0,obs(P0+d)[1]-obs(P0)[1]));names.append((k,e,sg))
    A=np.array([j[0]-np.array(target)*j[1] for j in J]).T;r=np.array(target)*obs(P0)[1]-o0
    w=np.array(wt or [1]*len(r));A2=np.vstack([A*w[:,None],reg*np.eye(A.shape[1])*.3]);x=lsq_linear(A2,np.r_[r*w,np.zeros(A.shape[1])],(0,np.array([2. if n[0]=='l-eye-scale' and n[2]>0 else .85 for n in names]))).x
    out={}
    P=P0.copy()
    for (k,e,sg),v in zip(names,x):
        P+=v*(delta(det,f'{k}-{e}')+(delta(det,f'r-{k[2:]}-{e}') if k[:2]=='l-' else 0))
        if v>.03: out[f'{k}-{e}']=round(float(v)/(2 if k=='l-eye-scale' else 1),3)
    return out,P
ALL={}
if __name__=='__main__':
    print({k:B[v].round(2).tolist() for k,v in L.items()})
    T={'female':[.215,.283,.092,.355,.53,.84,.225,.325,.80,.42,.068,.084,.13,.02],'male':[.215,.27,.074,.385,.555,.90,.245,.36,.85,.50,.058,.078,.105,.018]}
    for g,t in T.items():
        P0=base(g,25,.75,fatmin=.45);PRE={'female':{'nose-scale-depth-incr':.25,'nose-greek-incr':.2,'mouth-upperlip-volume-incr':.25,'mouth-lowerlip-volume-incr':.1,'nose-point-width-decr':.5,'chin-prominent-incr':.15,'head-invertedtriangular':.45,'chin-triangle':.45,'chin-width-decr':.3},'male':{'nose-scale-depth-incr':.45,'nose-greek-incr':.3,'nose-point-width-decr':.3,'mouth-upperlip-volume-incr':.3,'mouth-lowerlip-volume-incr':.3,'chin-prominent-incr':.3,'head-invertedtriangular':.35,'chin-triangle':.2}}[g]
        for k,v in PRE.items(): P0=P0+v*delta(det,k)
        o,w=obs(P0);x,P=solve(P0,t);o2,w2=obs(P);print(g);print(' '.join(f'{n} {a:.3f}>{c:.3f}({b:.3f})' for n,a,b,c in zip(N,o/w,t,o2/w2)));print(json.dumps(x)); x={**PRE,**x}; ALL[g]=x; json.dump(ALL,open('fit.json','w'))
