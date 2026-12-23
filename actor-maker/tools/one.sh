O="man:1,sc:1,uneven:0,irisSize:.42,sleepy:.1,clean:.94,skin:'#d2bfbc',shine:.35,shadowColor:'#8a5a58',liner:.75,fold:.6,lip:0,blush:0,shadow:.3,contour:0,browThick:1.25,browDark:1.4,hair:'m-lock',hairColor:'#2f2e31',shoesColor:'#2a2526'"
(timeout 55 node s.js 8222 b.png "[[{$O,face:'미소'},'ref',640,740],[{$O,face:'크게 웃음'},'ref',640,740],[{$O},'nearq',640,740]]" 1920 740 >/dev/null)& timeout 55 node s.js 8221 a.png "[[{$O},'ref',960,1110]]" 1920 1110; wait
python3 -c "
from PIL import Image
r=Image.open('/tmp/claude-0/-home-user/96333a14-8119-5c5e-af52-3bee5f2c56ee/images/1.webp').convert('RGB').crop((126,447,230,567)).resize((960,1110),1)
o=Image.new('RGB',(1920,1850));o.paste(r,(0,0));o.paste(Image.open('a.png').convert('RGB').crop((0,0,960,1110)),(960,0));o.paste(Image.open('b.png').convert('RGB'),(0,1110));o.save('one.png')"
python3 -c "
from PIL import Image
i=Image.open('one.png');o=Image.new('RGB',(1800,900))
o.paste(i.crop((130,400,830,1100)).resize((900,900),3),(0,0));o.paste(i.crop((1090,400,1790,1100)).resize((900,900),3),(900,0));o.save('z.png')"
