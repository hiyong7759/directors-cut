const fs=require('fs');const LL=[
[[462,165],[435,130],[390,118],[345,138],[312,185],[297,240],[296,300],[312,365]],[[440,110],[380,95],[330,120],[295,190],[285,260],[300,330],[325,400],[355,455]],[[450,80],[380,70],[320,90],[280,150],[262,230],[265,310],[285,390],[312,445]],[[455,55],[370,40],[300,70],[250,130],[225,210],[215,300],[225,390],[250,445]],
[[455,30],[360,10],[270,40],[210,110],[180,200],[165,290],[175,380],[215,480]],[[450,5],[340,-20],[240,10],[170,80],[130,180],[125,280],[140,400],[178,505]],[[445,-20],[320,-50],[200,-20],[120,60],[80,160],[80,280],[100,410],[150,570]],[[440,-45],[300,-85],[170,-60],[80,30],[48,150],[50,290],[80,440],[130,570],[178,725]]],
RR=[[[468,165],[500,128],[532,122],[556,150],[563,200],[560,250],[552,310],[538,375]],[[490,90],[540,70],[575,100],[590,170],[580,260],[565,340],[545,400],[520,455]],[[485,65],[550,45],[600,80],[625,150],[620,240],[600,320],[590,400],[585,455]],[[485,40],[560,20],[620,50],[660,120],[670,210],[655,300],[645,380],[655,450]],[[480,20],[570,-5],[640,20],[690,90],[715,180],[715,280],[700,380],[722,500]],
[[480,0],[590,-25],[680,10],[740,90],[775,180],[780,290],[775,410],[800,530]],[[480,-20],[610,-50],[730,-10],[800,80],[840,180],[850,310],[845,480],[850,710]],[[475,-40],[640,-80],[790,-40],[880,50],[930,160],[940,280],[925,410],[905,575]],[[470,-60],[660,-110],[850,-70],[960,30],[1020,150],[1035,280],[1028,400],[985,545]]];
const T=[.07,.12,.15,.19,.23,.27,.3,.31,.32];
for(const S of[LL,RR])for(const l of S){const[a,b]=l.slice(-2),k=S.indexOf(l)<5?1.05:.4;l[l.length-1]=[b[0]+(b[0]-a[0])*k,b[1]+(b[1]-a[1])*k]}
(async()=>{const {p,errs,end}=await require('./lib').open(8224,'/t.html',{width:300,height:300});await p.waitForFunction('window.ready');
const d=await p.evaluate(async([LL,RR,T])=>{await shot({man:1,sc:1,uneven:0,hair:''},'near',200,200);const{field,RAW}=await import('/human.js');const F=field(H.P,RAW.pos),C=F.C,[a,b,g,u0,v0,sc]=CAMQ.q,D=CAMQ.D;
const V=(x,y,z)=>[x,y,z],r=Math.hypot(a,b,g),k=[a/r,b/r,g/r],c=Math.cos(r),s=Math.sin(r);const inv=v=>{const S=-s,cr=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]],dt=k[0]*v[0]+k[1]*v[1]+k[2]*v[2];return v.map((x,i)=>x*c+cr[i]*S+k[i]*dt*(1-c))};
const E=inv([0,0,D]).map((x,i)=>x+CAMQ.O[i]);
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
const lift=(l,j)=>{const N=16,L=[0];for(let i=1;i<l.length;i++)L.push(L[i-1]+Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]));return Array.from({length:N+1},(_,n)=>{const w=n/N*L.at(-1);let i=1;while(i<l.length-1&&L[i]<w)i++;const f=(w-L[i-1])/(L[i]-L[i-1]),u=l[i-1][0]+(l[i][0]-l[i-1][0])*f,v=l[i-1][1]+(l[i][1]-l[i-1][1])*f;
 const dir=inv([(u-u0)/sc,-(v-v0)/sc,-D]),dl=Math.hypot(...dir),q=dir.map(x=>x/dl);const th=T[j]*smooth(0,.3,n/N)*(j<4?1-.35*smooth(.6,1,n/N):1-.75*smooth(.55,1,n/N))+.02;
 let best=null,bd=1e9;for(let t=D-2.5;t<D+1.5;t+=.01){const X=E.map((e,i)=>e+q[i]*t),o=X.map((x,i)=>x-C[i]),R=Math.hypot(...o),e=R-F.head(...X)-th;if(e<=0){best=o;bd=0;break}if(e<bd){bd=e;best=o}}
 const R=Math.hypot(...best);const X=best.map((x,i)=>x+C[i]);return[...best.map(x=>x/R),bd?R-F.head(...X):th].map(x=>+x.toFixed(4))})};
return{right:LL.map(lift),left:RR.map(lift)}},[LL,RR,T]);
fs.writeFileSync('/home/user/directors-cut/actor-maker/data/hair-lock.json',JSON.stringify(d));console.log(JSON.stringify(d).length,errs,d.right[6].map(x=>x[3]).join(' '));await end()})()
