import numpy as np
from PIL import Image
from scipy import ndimage as nd
p=np.asarray(Image.open('../sr/photo.png').convert('RGB')).astype(int);z=np.asarray(Image.open('z1.png').convert('RGB')).astype(int)
d=np.abs(p-z).max(-1);m=np.zeros(d.shape,bool);m[16:1233,18:1024]=1
print('10미만',round((d[m]<10).mean()*100,2),'30초과',round((d[m]>30).mean()*100,3))
T=20;l,n=nd.label(nd.binary_dilation((d>T)&m,iterations=3));s=nd.sum(((d>T)&m),l,range(1,n+1))
for i in np.argsort(-s)[:12]:
  o=nd.find_objects(l)[i];print(int(s[i]),'u',o[1].start,o[1].stop,'v',o[0].start,o[0].stop)
