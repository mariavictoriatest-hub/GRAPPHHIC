const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
const dir=process.argv[2];const N=+process.argv[3];
await p.goto('file://'+dir+'titulos.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
fs.mkdirSync(dir+'ov',{recursive:true});
for(let i=0;i<N;i++){await p.evaluate(t=>show(t),i/30);await p.screenshot({path:`${dir}ov/${String(i).padStart(3,'0')}.png`,omitBackground:true});}
await b.close()})();
