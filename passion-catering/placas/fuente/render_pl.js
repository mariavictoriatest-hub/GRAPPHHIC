const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
const dir=__dirname+'/';
await p.goto('file://'+dir+'placas.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
const only=process.argv[2];const FR=30,DUR=3.0;
for(const k of (only?[only]:['A','B','C'])){fs.mkdirSync(dir+'f'+k,{recursive:true});
 for(let i=0;i<FR*DUR;i++){await p.evaluate(([k,t])=>show(k,t),[k,i/FR]);await p.screenshot({path:`${dir}f${k}/${String(i).padStart(3,'0')}.png`});}}
await b.close()})();
