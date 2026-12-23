# 눈동자를 눈알 좌표로 옮긴다. k.png는 찍은 자리에서 눈알의 어느 점이 어느 화소에 놓이는지 적은 그림이다. 이렇게 옮기면 눈동자의 모양과 테두리가 원본과 같고 시선을 따라 움직인다
import sys
from PIL import Image
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import griddata
D=sys.argv[1];p=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype('f4');k=np.asarray(Image.open(f'{D}/k.png').convert('RGB')).astype('f4');L=p@np.array([.3,.59,.11],'f4');N=512;eye=np.asarray(Image.open(f'{D}/eye.png').convert('RGB')).astype('f4').copy();yy,xx=np.mgrid[:p.shape[0],:p.shape[1]];out=[]
for blue,(cx,cy,x0,x1,y0,y1) in ((204,(325,553,285,390,520,592)),(255,(637,560,590,692,528,595))):
    box=(xx>x0)&(xx<x1)&(yy>y0)&(yy<y1);on=(np.abs(k[...,2]-blue)<8)&box
    dark=(nd.gaussian_filter(L,.5)<72)&on&(((xx-cx)/42)**2+((yy-cy)/34)**2<1);lab,n=nd.label(dark);dark=nd.binary_fill_holes(lab==lab[cy,cx]);dark=nd.binary_opening(dark,iterations=3)&dark
    d=np.where(dark,-nd.distance_transform_edt(dark),nd.distance_transform_edt(~dark))
    # 화소마다 읽은 자리는 계단처럼 끊겨 있어서 매끈한 식으로 바꿔 쓴다
    X=(xx[on]-cx)/45.;Y=(yy[on]-cy)/35.;B=np.stack([X**i*Y**j for i in range(6) for j in range(6-i)],-1);P=B@np.linalg.lstsq(B,k[on][:,:2]/255*N,rcond=None)[0];print('맞춤 오차',np.abs(P-k[on][:,:2]/255*N).mean());g=np.stack(np.meshgrid(np.arange(N)+.5,np.arange(N)+.5),-1)
    c=np.stack([griddata(P,p[on][:,i],g,'linear') for i in range(3)],-1);s=griddata(P,d[on].astype('f4'),g,'linear');bad=np.isnan(s)
    r=np.hypot(g[...,0]/N-.5,g[...,1]/N-.5)*2*1.4;iy,ix=nd.distance_transform_edt(bad|(s>-2),return_distances=False,return_indices=True);inner=np.stack([nd.gaussian_filter(c[iy,ix][...,i],8) for i in range(3)],-1)
    fall=np.clip((r-1.0)*36,-9,9);s=np.where(bad,fall,s);c=np.where(bad[...,None],inner,c)
    a=1-np.clip((s-2.2)/1.6,0,1);a=np.where(bad,1-np.clip((r-.97)/.05,0,1),a) # 테두리 바깥 두 화소까지 담아야 원본의 또렷한 선이 남는다
    out.append(np.dstack([c,1+a*254])[::-1])
    # 눈동자를 지우고 메운 흰자가 눈동자 바깥까지 번져 있어서 바깥은 원본으로 되돌린다
    w=(np.clip((d-1.5)/2,0,1)*(((xx-cx)/58)**2+((yy-cy)/44)**2<1))[...,None];eye=eye*(1-w)+p*w
    print(dark.sum(),bad.mean())
Image.fromarray(np.hstack(out).clip(0,255).astype('uint8')).save(f'{D}/iris.png')
Image.fromarray(eye.clip(0,255).astype('uint8')).save(f'{D}/eye.png')
