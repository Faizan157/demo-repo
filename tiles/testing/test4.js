// Photos and replies: photo is shrunk, encrypted and shown; viewer opens; hiding wipes photos;
// reply from the picker shows a bar, sends a quote, and tapping the quote jumps to the original.
const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname, OUT=process.argv[2];
const ok=(name,cond)=>{ console.log((cond?'PASS ':'FAIL ')+name); if(!cond) process.exitCode=1; };
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
 await p.goto('http://localhost:8765/');
 const swipe=async()=>{ for(const k of ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight']) await p.keyboard.press(k); };
 const pin=async s=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };
 const say=async t=>{ await p.fill('#input',t); await p.click('#sendBtn'); await p.waitForTimeout(250); };
 await swipe(); await p.waitForTimeout(300);
 await p.click('#toCreate'); await p.fill('#gName','The Squad'); await p.fill('#myName','Faiz'); await p.click('#createBtn');
 await p.waitForSelector('#codeScr:not([hidden])',{timeout:15000});
 await p.click('#codeDone'); await pin('1111'); await p.waitForTimeout(200); await pin('1111');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(400);
 await say('where should we eat tonight?');

 // a big 3000x2000 photo made in the browser
 const png=await p.evaluate(async()=>{ const c=document.createElement('canvas'); c.width=3000; c.height=2000; const g=c.getContext('2d');
   for(let i=0;i<4000;i++){ g.fillStyle=`hsl(${Math.random()*360},70%,50%)`; g.fillRect(Math.random()*3000,Math.random()*2000,60,60); }
   const bl=await new Promise(r=>c.toBlob(r,'image/png')); return Array.from(new Uint8Array(await bl.arrayBuffer())); });
 await p.setInputFiles('#photoIn',{name:'IMG_1.png',mimeType:'image/png',buffer:Buffer.from(png)});
 await p.waitForSelector('.ph img',{timeout:15000}); await p.waitForTimeout(300);
 const img=await p.evaluate(()=>{ const g=window.__mock.root.groups.main.images; const k=Object.keys(g)[0]; return {n:Object.keys(g).length,len:g[k].c.length,plain:/JFIF|Exif/.test(atob(g[k].c).slice(0,64))}; });
 ok(`photo stored encrypted (${Math.round(img.len*3/4/1024)} KB from a ${Math.round(png.length/1024)} KB original)`, img.n===1 && img.len<1000000 && !img.plain);
 const dims=await p.evaluate(()=>{ const m=Object.values(window.__mock.root.groups.main.messages).length; const i=document.querySelector('.ph img'); return [i.naturalWidth,i.naturalHeight,i.src.slice(0,5),m]; });
 ok('photo shrunk to 1600px and shown from memory '+JSON.stringify(dims), dims[0]===1600 && dims[1]===1067 && dims[2]==='blob:');
 await p.click('.ph'); await p.waitForTimeout(200);
 ok('tapping opens full-screen viewer', await p.isVisible('.viewer img'));
 await p.screenshot({path:OUT+'/viewer.png'});
 await p.click('.viewer button'); ok('viewer closes', !(await p.isVisible('.viewer')));

 // reply to the first text message via the picker
 await p.locator('.bub').first().click({button:'right'}); await p.click('.picker .rep');
 ok('reply bar shows the original', (await p.textContent('#replyText')).includes('where should we eat'));
 await say('tacos?');
 ok('reply bar clears after sending', await p.isHidden('#replyBar'));
 const q=await p.$$eval('.quote',e=>e.map(x=>x.textContent)); ok('sent message shows the quote '+JSON.stringify(q), q.length===1 && q[0].includes('where should we eat'));
 // reply to the photo
 await p.locator('.bub.photo').click({button:'right'}); await p.click('.picker .rep');
 ok('replying to a photo says Photo', (await p.textContent('#replyText')).includes('Photo'));
 await p.click('#replyX'); ok('reply can be cancelled', await p.isHidden('#replyBar'));
 for (let i=0;i<14;i++) await say('filler message '+i);
 await p.locator('.quote').click(); await p.waitForTimeout(900);
 const inView=await p.evaluate(()=>{ const r=document.querySelector('.row[data-key]').getBoundingClientRect(); return r.top>0 && r.bottom<innerHeight; });
 ok('tapping the quote scrolls to the original', inView);
 await p.evaluate(()=>{ const box=document.getElementById('msgs'); box.scrollTop=0; });
 await p.waitForTimeout(300); await p.screenshot({path:OUT+'/chat.png'});

 // hiding wipes decrypted photos and the reply draft
 await p.locator('.bub').first().click({button:'right'}); await p.click('.picker .rep');
 await p.click('#hideBtn');
 const after=await p.evaluate(()=>[document.querySelectorAll('.ph img').length, document.getElementById('replyBar').hidden]);
 ok('hiding removes photos and the reply draft', after[0]===0 && after[1]===true);
 await swipe(); await pin('1111'); await p.waitForSelector('.ph img',{timeout:15000});
 ok('photo loads again after reopening', true);
 const q2=await p.$$eval('.quote',e=>e.length); ok('quote still there after reopening', q2===1);
 console.log('errors', errs); await b.close();
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
