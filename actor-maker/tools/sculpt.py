import json,numpy as np,sys
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from PIL import Image
from fit import B,b,rd,near
P0_=np.array(json.load(open('P0.json'))['P']).reshape(-1,3);P0=P0_; N=13380
mir=cKDTree(B).query(B*[-1,1,1])[1]
S0=(P0+P0[mir]*[-1,1,1])/2
R=lambda *a:np.array(a,float)
# 원본에서 찍은 점. [그림 왼쪽(배우의 오른쪽), 그림 오른쪽]
EU=[R((382,579),(366,552),(350,536),(332,527),(312,527),(292,533),(270,546),(244,562)),R((553,583),(568,562),(583,547),(600,540),(620,536),(645,535),(668,540),(690,550),(714,567))]
EL=[R((382,579),(366,587),(345,589),(322,590),(300,587),(284,581),(265,573),(244,562)),R((553,583),(575,593),(600,597),(620,600),(640,600),(660,595),(682,585),(714,567))]
LT=[R((460,877),(425,872),(395,878),(370,893),(343,908)),R((460,877),(486,868),(515,881),(548,899),(581,914))]
LM=[R((458,914),(405,911),(343,909)),R((458,914),(520,913),(581,914))]
LB=[R((460,975),(410,967),(380,945),(358,922),(343,909)),R((460,975),(510,972),(545,950),(565,930),(581,914))]
CON=[R((172,640),(190,760),(205,810),(222,870),(244,925),(278,980),(315,1030),(360,1088),(400,1110),(455,1122)),R((848,640),(845,740),(838,810),(820,870),(790,930),(750,975),(700,1020),(640,1068),(580,1102),(520,1120),(455,1122))]
def at(c,t):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];s/=s[-1];return np.stack([np.interp(t,s,c[:,k]) for k in(0,1)],-1)
up=[7821,7797,7793,7792,7791,7774,7773,7775,7776,7777,7781];lo=[7821,7789,7788,7787,7786,7785,7784,7783,7781]
def par(vs):
    q=B[vs][:,:2];s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];return s/s[-1]
# 입술 테두리
im=np.asarray(Image.open('/home/user/directors-cut/actor-maker/data/mask-lips.webp').convert('L'),float)
uv=b['uv'].reshape(-1,2);vert=b['vert'];m=np.zeros(N)
for i,v in enumerate(vert):
    if v<N: m[v]=max(m[v],im[min(1023,int((1-uv[i,1])*1023)),int(uv[i,0]*1023)])
tri=vert[b['tri']].reshape(-1,3);tri=tri[(tri<N).all(1)]
nb={}
for t in tri:
    for i in range(3): nb.setdefault(int(t[i]),set()).update(int(x) for x in t if x!=t[i])
edge=[v for v in range(N) if m[v]>110 and B[v,0]>-.01 and B[v,2]>1.2 and any(m[q]<110 for q in nb.get(v,[]))]
lt=sorted([v for v in edge if B[v,1]>6.62],key=lambda v:B[v,0]);lb=sorted([v for v in edge if B[v,1]<6.60],key=lambda v:B[v,0])
if __name__=='__main__': print('윗입술',[(v,B[v].round(2).tolist()) for v in lt]);print('아랫입술',[(v,B[v].round(2).tolist()) for v in lb])
def rot(r):
    a=np.linalg.norm(r)+1e-9;k=r/a;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
DIST=15.
def cam(X,q): # q: 회전3, 화면 위치2, 배율
    Y=(X-O)@rot(q[:3]).T;w=DIST/(DIST-Y[...,2]);return np.stack([q[3]+q[5]*Y[...,0]*w,q[4]-q[5]*Y[...,1]*w],-1)
O=S0[[7821,mir[7821],474]].mean(0)-[0,0,.8]
if __name__=='__main__':
    # (배우 왼쪽 점, 그림 오른쪽 자리, 그림 왼쪽 자리, 무게)
    P=[];add=lambda v,r,l,w=1:P.append((v,np.array(r,float),np.array(l,float),w))
    for vs,C in((up,EU),(lo,EL),([v for v in lt if B[v,1]>6.635 and v in(7222,7219,7216,7211,11953,7207,7173)]+[7122],LT),([474,7265,7178,7122],LM),([492,7241,7235,7166,7199,7122],LB)):
        t=par(vs)
        for v,r,l in zip(vs,at(C[1],t),at(C[0],t)): add(v,r,l,1.5 if (C is EU or C is EL) else 1)
    add(11753,(549,768),(380,768));add(5054,(451,742),(451,742),.6);add(316,(452,799),(452,799));add(7095,(498,777),(408,783));add(133,(462,565),(462,565),.3)
    add(near(.32,7.46,1.42),(645,473),(300,466));add(near(.14,7.455,1.45),(545,482),(388,480),.7)
    for x,y,z,r,l in((.075,7.17,1.55,(489,640),(432,640)),(.08,7.03,1.6,(492,700),(424,700)),(.1,6.93,1.62,(496,745),(410,745))): v=near(x,y,z);print('콧대',v,B[v].round(3));add(v,r,l,.6)
    q=np.array([0,.2,0,480,700,480.]);S0=S0.copy();g=np.exp(-((B[:,0]/.11)**2))*np.where(B[:,2]>1.35,1,0);S0[:,2]+=g*(.0*np.exp(-((B[:,1]-6.95)/.13)**2)+.03*np.exp(-((B[:,1]-7.2)/.16)**2));S=S0.copy();fixed=[i for i in range(N) if B[i,1]<5.55 and i%9==0]+[i for i in range(N) if (B[i,2]<.0 and B[i,1]>5.5) and i%25==0]+[i for i in range(N) if B[i,1]>7.95 and B[i,2]>0 and i%12==0]
    ear=(abs(B[:N,0])>.72)&(B[:N,1]<7.6)&(B[:N,1]>6.75)&(B[:N,2]<.6)
    skin=[i for i in range(N) if B[i,2]>-.1 and not ear[i] and B[i,1]<7.7 and B[i,1]>6.1+max(0,1.15-B[i,2])*.55]
    skin=np.array(skin);nrm=lambda c:np.stack([np.gradient(c[:,1]),-np.gradient(c[:,0])],-1)
    for it in range(9):
        def res(p):
            return np.concatenate([w*np.r_[cam(S[v],p)-r,cam(S[mir[v]],p)-l] for v,r,l,w in P]+[[60*p[0],1500*(p[1]+.16)]])
        q=least_squares(res,q).x
        # 턱선은 지금 모양에서 바깥으로 가장 나온 점을 찾아 맞춘다
        U=cam(S[skin],q);T=[]
        for side,C in((-1,CON[0]),(1,CON[1])):
            C=at(C,np.linspace(0,1,15));n=nrm(C);n/=np.linalg.norm(n,axis=1)[:,None];n*=np.sign(((C-[500,750])*n).sum(1))[:,None]
            for c,k in zip(C,n):
                d=(U-c);tan=d@np.array([-k[1],k[0]]);out=d@k;ok=abs(tan)<28
                if ok.any(): i=np.where(ok)[0][out[ok].argmax()];T.append((int(skin[i]),U[i]-k*out[i],side))
        # 점마다 놓일 자리를 푼다. 앞뒤 깊이는 원래 얼굴을 믿는다
        src,mov,wt=[],[],[]
        def solve(pairs,s,wz):
            def f(p):
                e=[(cam(p*[1 if sd>0 else -1,1,1],q)-g)*w/q[5] for sd,g,w in pairs];return np.concatenate(e+[wz*(p-s)*[.05,.05,1]])
            return least_squares(f,s).x
        a_,b_=S[7821],S[7781];cx=a_[0]+.475*(b_[0]-a_[0]);cy=(S[7774][1]*.5+S[7787][1]*.5)+.016;RR=.1672*1.2+.002
        mz=(S[7774]+S[7787])/2;cz=mz[2]-np.sqrt(RR**2-(mz[0]-cx)**2-(S[7774][1]-cy)**2) if it<5 else cz;EC=np.array([cx,cy,cz]);lidset=set(up+lo)
        for v,r,l,w in P:
            s=S[v]*[1,1,1];p=solve([(1,r,w),(-1,l,w)],s,6 if abs(B[v,0])<.12 else .8)
            if v in lidset: p[2]=cz+np.sqrt(max(.004,RR**2-(p[0]-cx)**2-(p[1]-cy)**2))
            if abs(B[v,0])<.005:p[0]=0
            for a,g in((v,p),(mir[v],p*[-1,1,1])): src.append(a);mov.append(g);wt.append(w)
        # 턱선 점은 양쪽에서 나온 이동량을 평균
        for v,g,sd in T:
            s=S[v];Y=rot(q[:3]);u=cam(s,q);k=(g-u)/q[5];mv=np.array([k[0],-k[1],0])@Y
            for a,m_ in((v,mv),(mir[v],mv*[-1,1,1])): src.append(a);mov.append(S[a]+m_*.8);wt.append(.8)
        src=np.array(src+fixed);tgt=np.concatenate([np.array(mov),S0[fixed]]);
        D=tgt-S0[src] if 0 else tgt-S[src];ctr=S0[src]
        K=lambda A,B_:-np.linalg.norm(A[:,None]-B_[None],axis=-1)
        n=len(src);M=np.zeros((n+4,n+4));M[:n,:n]=K(ctr,ctr)+np.diag(np.r_[.02/np.array(wt),np.full(len(fixed),.02)]);H=np.c_[np.ones(n),ctr];M[:n,n:]=H;M[n:,:n]=H.T
        W=np.linalg.lstsq(M,np.r_[D,np.zeros((4,3))],rcond=None)[0]
        near_=np.where(B[:,1]>5.2)[0];S[near_]+=.8*(K(S0[near_],ctr)@W[:n]+np.c_[np.ones(len(near_)),S0[near_]]@W[n:])
        S=(S+S[mir]*[-1,1,1])/2
        e=np.array([np.abs(cam(S[v],q)-r).max() for v,r,l,w in P]);c=np.array([np.linalg.norm(cam(S[v],q)-g) for v,g,s in T])
        print(it,'점',e.mean().round(1),e.max().round(1),'턱',c.mean().round(1),'돌림',np.degrees(q[:3]).round(1),q[3:].round(0))
    from asym import asym
    S,EC2=asym(S,S0,B,P,CON,cam,rot,q,O,mir,at,skin,fixed,up,lo,EC,RR,N)
    # 목은 턱에 끌려 주름지므로 고르게 편다
    ed_=np.r_[tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]];ed_=ed_[(ed_<N).all(1)];w_=np.clip((6.12+np.maximum(0,1.15-B[:N,2])*.55-B[:N,1])/.12,0,1)*np.clip((B[:N,1]-5.2)/.3,0,1)*(abs(B[:N,0])<1);w_[(abs(B[:N,0])>.74)&(B[:N,1]>6.65)]=0
    for _ in range(14):
        s_=np.zeros((N,3));c_=np.zeros(N)
        for a_,b_ in((0,1),(1,0)): np.add.at(s_,ed_[:,a_],S[ed_[:,b_]]);np.add.at(c_,ed_[:,a_],1)
        S[:N]+=(s_/np.maximum(c_,1)[:,None]-S[:N])*w_[:,None]*.5*(c_>0)[:,None]
    from asym import NECK
    for C,sg in zip(NECK,(-1,1)): # 편 만큼 가늘어진 목을 원본 윤곽 자리로 되돌린다. 높이마다 한 값으로 밀어 주름을 만들지 않는다
        for _ in range(4):
            U=cam(S[:N],q);nk=w_>.3;vs=np.linspace(C[0,1],C[-1,1],9);dx=[]
            for v_ in vs: k_=nk&(abs(U[:,1]-v_)<22);dx.append(np.interp(v_,C[:,1],C[:,0])-(U[k_,0].max() if sg>0 else U[k_,0].min()) if k_.any() else 0)
            m_=np.interp(U[:,1],vs,dx)*w_*np.clip(sg*S[:N,0]/.5,0,1)**.7;S[:N,0]+=m_/q[5]*.9
        print('목',np.round(dx,1))
    # 눈알은 찌그러지면 안 되므로 통째로 옮기고, 눈꺼풀은 그 위에 얹는다
    marks=json.loads(json.dumps(m_['marks'])) if (m_:=rd('body')[0]) else 0
    for k,sg in(('l',1),('r',-1)):
        ring=[v if sg>0 else mir[v] for v in up+lo];ci=marks[f'joint-{k}-eye'];hv=np.arange(14598,14670) if sg>0 else np.arange(14670,14742)
        K=1.22;c0=S0[ci].mean(0);R0=np.linalg.norm(S0[hv]-c0,axis=1).max();lid=S[ring];c=np.array([(lid[0,0]+lid[10,0])/2,lid[:,1].mean(),c0[2]])
        K=1.2;c=EC2[0 if sg>0 else 1]
        print('눈알',R0.round(4),(c-c0).round(3))
        for v in list(hv)+list(ci): S[v]=c+(S0[v]-c0)*(K if v in range(14598,14742) else 1)
        r=np.linalg.norm(S[:N]-c,axis=1);n=np.where(r<R0*K*1.5)[0]
        for v in n:
            base=np.linalg.norm(S0[v]-c0)
            if base>=R0*.995 and r[v]<R0*K+.002: S[v]=c+(S[v]-c)/r[v]*(R0*K+.002)
    D=(S-P0)[:];D[np.abs(D).max(1)<1e-4]=0;D.astype('<f4').tofile('sculpt.f32')
    np.savez('S.npz',S=S,q=q,O=O);json.dump(dict(q=q.tolist(),O=O.tolist(),D=DIST),open('cam.json','w'))
    ref=np.asarray(Image.open('/tmp/claude-0/-home-user/96333a14-8119-5c5e-af52-3bee5f2c56ee/images/1.webp').convert('RGB').crop((126,447,230,572)).resize((1040,1250),3),float)/255;ref=np.where(ref<.04045,ref/12.92,((ref+.055)/1.055)**2.4)
    W_,H_=360,560;pos=np.full((H_,W_,3),np.nan);zb=np.full((H_,W_),-9.)
    F=tri[(B[tri][:,:,2].min(1)>.45)&(B[tri][:,:,1].min(1)>5.8)]
    for f in F:
        a=(B[f][:,:2]-[-.9,5.9])/[1.8,2.8]*[W_,H_];x0,y0=np.floor(a.min(0)).astype(int);x1,y1=np.ceil(a.max(0)).astype(int)
        gx,gy=np.meshgrid(np.arange(max(0,x0),min(W_,x1+1)),np.arange(max(0,y0),min(H_,y1+1)))
        if not gx.size: continue
        T_=np.array([a[1]-a[0],a[2]-a[0]]).T
        if abs(np.linalg.det(T_))<1e-9: continue
        w=np.linalg.solve(T_,(np.stack([gx,gy],-1).reshape(-1,2)-a[0]).T).T;w=np.c_[1-w.sum(1),w];ok=(w>-.01).all(1);z=w@B[f][:,2];Q=w@S[f]
        for (x,y),o_,zz,p in zip(np.stack([gx,gy],-1).reshape(-1,2),ok,z,Q):
            if o_ and zz>zb[y,x]: zb[y,x]=zz;pos[y,x]=p
    from scipy.ndimage import map_coordinates,gaussian_filter
    ok=~np.isnan(pos[...,0]);pos[~ok]=0
    def take(X): u=cam(X,q);return np.stack([map_coordinates(ref[...,k],[u[...,1],u[...,0]],order=1,mode='nearest') for k in range(3)],-1)
    c=(take(pos)+take(pos*[-1,1,1]))/2;Y,X=np.mgrid[0:H_,0:W_];X=abs(X/W_*1.8-.9);Y=Y/H_*2.8+5.9
    cheek=(X>.25)&(X<.45)&(Y>6.85)&(Y<7.05)&ok;mean=np.median(c[cheek],0);print('볼 색',mean)
    sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
    m_=ok*sm(7.42,7.34,Y)*sm(.62,.5,X+np.maximum(0,6.7-Y)*.35)*sm(6.14,6.24,Y);m_=gaussian_filter(m_.astype(float),3)
    t_=np.clip(c/mean,0,2);lum=t_@[.3,.5,.2];lipz=gaussian_filter(((X<.3)&(Y>6.46)&(Y<6.73)).astype(float),6)[...,None];t_=np.where(1,lum[...,None]**(.28+.57*lipz)*(t_/np.maximum(lum[...,None],.02))**(.22+.78*np.maximum(lipz,gaussian_filter(((X>.12)&(X<.52)&(Y>7.17)&(Y<7.4)|(X<.2)&(Y>6.76)&(Y<6.93)).astype(float),6)[...,None]*.8)),0);t_=np.minimum(t_,1.04);t_=1+(t_-1)*m_[...,None];np.save('tint.npy',t_);Image.fromarray((np.clip(t_/2,0,1)**(1/2.2)*255).astype('uint8')[::-1]).save('tint.png')
    from PIL import ImageDraw
    ref=Image.open('/tmp/claude-0/-home-user/96333a14-8119-5c5e-af52-3bee5f2c56ee/images/1.webp').convert('RGB').crop((126,447,230,572)).resize((1040,1250),3)
    o=Image.new('RGB',(2080,1250));o.paste(ref,(0,0));d=ImageDraw.Draw(o)
    Y=(S-O)@rot(q[:3]).T;U=cam(S,q);f=tri[(B[tri][:,:,1].mean(1)>5.6)];z=Y[f][:,:,2].mean(1);nn=np.cross(Y[f[:,1]]-Y[f[:,0]],Y[f[:,2]]-Y[f[:,0]]);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9
    for i in np.argsort(z):
        if nn[i,2]>0: g=int(60+180*max(0,nn[i]@[.2,.45,.87]));d.polygon([tuple(U[v]+[1040,0]) for v in f[i]],fill=(g,g,g))
    for v,r,l,w in P: 
        for g in(r,l): d.ellipse((g[0]-4,g[1]-4,g[0]+4,g[1]+4),fill=(0,255,0));d.ellipse((g[0]+1036,g[1]-4,g[0]+1044,g[1]+4),outline=(255,0,0))
    for c in CON: d.line([tuple(x+[1040,0]) for x in c],fill=(255,0,0),width=2)
    o.save('sc.png')
