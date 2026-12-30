# 연속 그림을 표로 묶는다: 가로 5, 세로 6, 왼쪽 위에 초
d=$1; mkdir -p $d/sheets; python3 - "$d" <<'P'
import sys,glob,os
from PIL import Image,ImageDraw,ImageFont
d=sys.argv[1]; f=ImageFont.load_default(20)
fs=sorted(glob.glob(d+'/strip/*.jpg'))
for n in range(0,len(fs),20):
    s=Image.new('RGB',(4*480,5*283),'black'); g=ImageDraw.Draw(s)
    for i,p in enumerate(fs[n:n+20]):
        x,y=i%4*480,i//4*283; s.paste(Image.open(p),(x,y+22)); g.text((x+4,y),os.path.basename(p)[:-4].split('_')[1]+'s',fill='yellow',font=f)
    s.save(f'{d}/sheets/{n//20+1:02d}.jpg',quality=85)
P
