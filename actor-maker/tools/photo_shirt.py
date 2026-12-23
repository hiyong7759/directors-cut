# 원본에서 보이는 셔츠 깃의 색을 떼어 옷에 비출 그림을 만든다. 깃 바깥은 가장 가까운 깃 색으로 메우고 멀어질수록 옅게 한다
from PIL import Image,ImageDraw,ImageFilter
import numpy as np
from scipy import ndimage as nd
im=np.asarray(Image.open('photo.png').convert('RGB')).astype('f4');H,W=im.shape[:2]
R=[(853,972),(866,970),(883,970),(906,981),(927,1006),(953,1053),(978,1097),(1023,1147),(1040,1160),(1040,1230),(742,1230),(797,1146),(830,1094),(866,1046),(855,1000)]
L=[(366,1113),(345,1148),(326,1192),(311,1225),(408,1225),(394,1192),(378,1148)]
m=Image.new('L',(W,H));d=ImageDraw.Draw(m)
for q in (R,L): d.polygon(q,fill=255)
m=np.asarray(m)>128;c=nd.binary_erosion(m,iterations=4,border_value=1);dist,(iy,ix)=nd.distance_transform_edt(~c,return_indices=True)
f=im[iy,ix];b=np.stack([nd.gaussian_filter(f[...,k],5) for k in range(3)],-1);t=np.clip(dist/6,0,1)[...,None];f=f*(1-t)+b*t
a=127+np.clip(1-(dist-25)/70,0,1)*128 # 투명도가 0에 가까우면 색이 깨져서 절반부터 쓴다
Image.fromarray(np.dstack([f,a]).clip(0,255).astype('uint8')).save('shirt.png');print('깃 색',im[c].mean(0).round(1))
