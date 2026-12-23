# 왼쪽과 오른쪽을 따로 원본 자리에 놓는다. 그림 면을 따라서만 옮기고 앞뒤 깊이는 대칭으로 푼 값을 믿는다
import numpy as np
A=lambda *a:np.array(a,float)
EAR=[(12012,(962,517),None),(12015,(996,548),None),(12038,(1000,585),(122,595)),(12018,(973,665),(140,665)),(12030,(908,764),(166,735)),(12053,(870,783),(188,765)),(12315,(850,752),None)]
NECK=[A((366,1095),(385,1160),(408,1235)),A((846,810),(843,900),(848,1000),(864,1045))]
def asym(S,S0,B,P,CON,cam,rot,q,O,mir,at,skin,fixed,up,lo,EC,RR,N):
    S=S.copy();Y=rot(q[:3]);base=S.copy();vert=[]
    for v,r,l,w in P:
        if v==mir[v] or abs(B[v,0])<.005: vert.append((v,r,w))
        else: vert+=[(v,r,w),(mir[v],l,w)]
    for v,r,l in EAR:
        vert.append((v,A(*r),1)); 
        if l is not None: vert.append((mir[v],A(*l),1))
    sk=set(skin.tolist());ears=np.array([i for i in range(N) if B[i,0]>.76 and 6.65<B[i,1]<7.6 and B[i,2]<.62]);neck=np.array([i for i in range(N) if 5.35<B[i,1]<6.95 and -.4<B[i,2]<1.0 and abs(B[i,0])<.95 and i not in sk and i not in set(ears.tolist())])
    EARC=A((948,528),(962,514),(985,530),(1000,555),(1000,585),(990,625),(975,660),(966,690),(945,730),(915,758),(890,778),(880,783),(858,783))
    fx=np.array([i for i in range(N) if B[i,1]<5.0 and i%9==0]+[i for i in range(N) if (B[i,2]<-.1 and B[i,1]>5.9) and i%25==0]+[i for i in range(N) if B[i,1]>7.95 and B[i,2]>0 and i%12==0])
    def lift(s,g): # 그림 속 차이를 그 깊이의 이동량으로
        y=(s-O)@Y.T;w=15/(15-y[2]);k=(g-cam(s,q))/(q[5]*w);return np.array([k[0],-k[1],0])@Y
    for it in range(7):
        src=[];mv=[];wt=[]
        for v,g,w in vert: src.append(v);mv.append(lift(S[v],g));wt.append(w)
        for pool,CS,n0 in((skin,CON,18),(neck,NECK,12),(ears,[EARC],14)):
            U=cam(S[pool],q)
            for C in CS:
                C=at(C,np.linspace(0,1,n0));n=np.stack([np.gradient(C[:,1]),-np.gradient(C[:,0])],-1);n/=np.linalg.norm(n,axis=1)[:,None];n*=np.sign(((C-([925,650] if pool is ears else [600,750]))*n).sum(1))[:,None]
                for c,k in zip(C,n):
                    d=U-c;ok=(abs(d@np.array([-k[1],k[0]]))<24)&(abs(d@k)<160)
                    if ok.any(): i=np.where(ok)[0][(d[ok]@k).argmax()];v=int(pool[i]);src.append(v);mv.append(lift(S[v],U[i]-k*(d[i]@k)));wt.append(.9)
        src=np.array(src);u,ix=np.unique(src,return_index=True);mv=np.array(mv)[ix];wt=np.array(wt)[ix];s=np.r_[u,fx];D=np.concatenate([mv,(base[fx]-S[fx])]);c0=base[s]
        K=lambda a,b:-np.linalg.norm(a[:,None]-b[None],axis=-1);n=len(s);M=np.zeros((n+4,n+4));M[:n,:n]=K(c0,c0)+np.diag(np.r_[.012/wt,np.full(len(fx),.02)]);H=np.c_[np.ones(n),c0];M[:n,n:]=H;M[n:,:n]=H.T
        W=np.linalg.lstsq(M,np.r_[D,np.zeros((4,3))],rcond=None)[0];nr=np.where((B[:,1]>4.8)&(abs(B[:,0])<1.6))[0];fade=np.clip((B[nr,1]-4.8)/.5,0,1)[:,None]
        S[nr]+=.85*fade*(K(base[nr],c0)@W[:n]+np.c_[np.ones(len(nr)),base[nr]]@W[n:])
        e=np.array([np.linalg.norm(cam(S[v],q)-g) for v,g,w in vert]);print('좌우',it,e.mean().round(2),e.max().round(1),vert[e.argmax()][0])
    EC2=[]
    for sg in(1,-1):
        ring=[v if sg>0 else mir[v] for v in up+lo];d=(S[ring]-base[ring]).mean(0);c=EC*[sg,1,1]+d*[1,1,0];EC2.append(c)
        for v in ring: S[v,2]=c[2]+np.sqrt(max(.004,RR**2-((S[v,:2]-c[:2])**2).sum()))
    return S,EC2
