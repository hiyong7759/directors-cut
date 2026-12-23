const fs=require('fs');(async()=>{const {p,errs,end}=await require('./lib').open(8223,'/t.html',{width:300,height:300});await p.waitForFunction('window.ready');
const d=await p.evaluate(async a=>{await shot(a,'near',200,200);const B=await import('/human.js');return{P:Array.from(H.P),fl:H.floor}},eval('('+(process.argv[2]||'{man:1}')+')'));
fs.writeFileSync(process.argv[3]||'P.json',JSON.stringify(d));console.log(d.P.length,errs);await end()})()
