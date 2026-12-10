const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
const [,, html, outdir, N]=process.argv;
await p.goto('file://'+html);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
fs.mkdirSync(outdir,{recursive:true});
for(let i=0;i<+N;i++){await p.evaluate(t=>show(t),i/30);await p.screenshot({path:`${outdir}/${String(i).padStart(3,'0')}.png`,omitBackground:true});}
await b.close()})();
