const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname, OUT='/home/claude/testing/';
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
 await p.goto('http://localhost:8765/');
 const swipe=async()=>{ for(const k of ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight']) await p.keyboard.press(k); };
 const pin=async s=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };
 const vis=async id=>p.isVisible('#'+id);
 await swipe(); await p.waitForTimeout(300);
 console.log('login shown',await vis('loginScr'),'create link',await vis('toCreate'));
 await p.click('#toCreate'); await p.fill('#gName','The Squad'); await p.fill('#myName','Faiz'); await p.click('#createBtn');
 await p.waitForSelector('#codeScr:not([hidden])',{timeout:15000}); const codeA=await p.textContent('#codeShow'); console.log('codeA',codeA);
 await p.click('#codeDone'); await pin('1111'); await p.waitForTimeout(200); await pin('1111');
 await p.waitForSelector('#chat:not([hidden])',{timeout:15000}); await p.waitForTimeout(500);
 await p.fill('#input','hey everyone'); await p.click('#sendBtn'); await p.fill('#input','second one'); await p.click('#sendBtn'); await p.waitForTimeout(300);
 await p.click('#groupBtn'); await p.fill('.sheet input','Sam'); await p.click('.sheet button:text("Create login code")');
 await p.waitForSelector('#codeScr:not([hidden])',{timeout:15000}); const codeB=await p.textContent('#codeShow'); console.log('codeB',codeB);
 await p.click('#codeDone'); await p.waitForTimeout(300);
 // logout Faiz
 p.once('dialog',d=>d.accept()); await p.click('#groupBtn'); await p.click('.sheet button:text("Log out of this phone")'); await p.waitForTimeout(200);
 console.log('back at game',await vis('game'));
 // Sam logs in
 await swipe(); await p.waitForTimeout(300); await p.fill('#codeIn','zzzz-zzzz'); await p.click('#loginBtn'); await p.waitForTimeout(500); console.log('bad code msg:',await p.textContent('#loginErr'));
 await p.fill('#codeIn',codeB.toLowerCase().replace('-','')); await p.click('#loginBtn');
 await p.waitForSelector('#pinScr:not([hidden])',{timeout:15000}); await pin('2222'); await p.waitForTimeout(200); await pin('2222');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(600);
 await p.fill('#input','yo 😂'); await p.click('#sendBtn'); await p.fill('#input','🔥🔥'); await p.click('#sendBtn'); await p.waitForTimeout(300);
 // react to Faiz's first message via right click
 const first=p.locator('.row:not(.me) .bub').first(); await first.click({button:'right'}); await p.click('.picker button:text("❤️")'); await p.waitForTimeout(300);
 // simulate Faiz typing+online
 await p.evaluate(()=>{ const W=window.__mock; const g=W.root.groups.main; const faiz=Object.keys(g.roster).find(k=>!document.querySelector('.row.me')||true); });
 await p.evaluate(async()=>{ const W=window.__mock; const g=W.root.groups.main; const ids=Object.keys(g.roster); const s=JSON.parse(localStorage.getItem('sess')); const other=ids.find(i=>i!==s.mid); const d=await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'); await d.set(d.ref({},'groups/main/presence/'+other),Date.now()); await d.set(d.ref({},'groups/main/typing/'+other),Date.now()); });
 await p.waitForTimeout(400);
 console.log('header sub:',await p.textContent('#gSub'),'| title:',await p.textContent('#gTitle'));
 console.log('rows:',await p.$$eval('#msgs > *',els=>els.map(e=>e.className+': '+e.textContent.replace(/\s+/g,' ').trim())));
 await p.screenshot({path:OUT+'chat.png'});
 await p.click('#groupBtn'); await p.waitForTimeout(200); await p.screenshot({path:OUT+'members.png'}); await p.click('.veil',{position:{x:10,y:10}});
 // lock & wrong pin
 await p.click('#hideBtn'); await swipe(); await p.waitForTimeout(200); console.log('pin screen',await vis('pinScr'));
 await pin('9999'); await p.waitForTimeout(800); console.log('wrong pin msg:',await p.textContent('#pinErr'));
 await p.screenshot({path:OUT+'pin.png'});
 await pin('2222'); await p.waitForSelector('#chat:not([hidden])',{timeout:10000}); await p.waitForTimeout(500); console.log('reopened rows',await p.$$eval('.row',e=>e.length));
 console.log('errors',errs); await b.close();
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
