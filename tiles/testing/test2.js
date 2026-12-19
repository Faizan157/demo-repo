const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname;
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
 await p.goto('http://localhost:8765/');
 const ok=(name,cond)=>console.log((cond?'PASS ':'FAIL ')+name);
 const swipe=async()=>{ for(const k of ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight']) await p.keyboard.press(k); };
 const pin=async s=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };
 const vis=id=>p.isVisible('#'+id);
 const hideApp=()=>p.evaluate(()=>{ Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document,'hidden',{value:false,configurable:true}); });

 // 1. offline first, then retry
 await p.evaluate(()=>window.__failAuth=1);
 await swipe(); await p.waitForTimeout(300);
 ok('offline shows error', (await p.textContent('#loginErr')).includes('connect'));
 await p.click('#loginScr .back'); await swipe(); await p.waitForTimeout(300);
 ok('retry after offline works (no duplicate-app)', await vis('toCreate'));

 // 2. create group, leave app on code screen, come back, continue
 await p.click('#toCreate'); await p.fill('#gName','The Squad'); await p.fill('#myName','Faiz'); await p.click('#createBtn');
 await p.waitForSelector('#codeScr:not([hidden])'); const codeA=await p.textContent('#codeShow');
 await hideApp(); await p.waitForTimeout(100);
 ok('code still showing after leaving app', await vis('codeScr') && (await p.textContent('#codeShow'))===codeA);
 await p.click('#codeDone'); await p.waitForSelector('#pinScr:not([hidden])',{timeout:15000});
 ok('continue after leaving goes to PIN setup', (await p.textContent('#pinTitle'))==='Choose a PIN');
 await pin('1111'); await p.waitForTimeout(200); await pin('1111');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(400);

 // 3. emoji sizing
 for (const t of ['1 😂','🇺🇸','👍🏽','ok']) { await p.fill('#input',t); await p.click('#sendBtn'); }
 await p.waitForTimeout(300);
 const bigs=await p.$$eval('.bub',els=>els.map(e=>[e.textContent,e.classList.contains('big')]));
 ok('emoji sizing '+JSON.stringify(bigs), JSON.stringify(bigs)===JSON.stringify([['1 😂',false],['🇺🇸',true],['👍🏽',true],['ok',false]]));

 // 4. add member, leave app on their code screen, continue -> back to game (not logged in as them)
 await p.click('#groupBtn'); await p.fill('.sheet input','Sam'); await p.click('.sheet button:text("Create login code")');
 await p.waitForSelector('#codeScr:not([hidden])'); const codeB=await p.textContent('#codeShow');
 await hideApp(); await p.click('#codeDone'); await p.waitForTimeout(300);
 ok('friend code screen after leaving -> game', await vis('game'));

 // 5. hide right while connecting (race)
 await swipe(); await pin('1111'); await p.click('#hideBtn').catch(()=>{}); await hideApp(); await p.waitForTimeout(800);
 const leaks=await p.evaluate(()=>window.__mock.ls.filter(l=>l.path.startsWith('groups')).length);
 ok('no listeners left after hiding mid-connect ('+leaks+')', leaks===0);
 ok('at game after hide', await vis('game'));

 // 6. Sam logs in on "another phone": clear session
 await p.evaluate(()=>localStorage.removeItem('sess'));
 await swipe(); await p.waitForTimeout(200); await p.fill('#codeIn',codeB); await p.click('#loginBtn');
 await p.waitForSelector('#pinScr:not([hidden])'); await pin('2222'); await p.waitForTimeout(150); await pin('2222');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(500);
 const names=await p.$$eval('.who',e=>e.map(x=>x.textContent)); ok('Sam sees Faiz name '+names, names.includes('Faiz'));
 const colors=await p.evaluate(()=>{ const r=window.__mock.root.groups.main.roster; return Object.keys(r).length; }); ok('2 members in roster', colors===2);
 // presence via server time
 await p.waitForTimeout(200); ok('header shows members', (await p.textContent('#gSub')).length>0);

 // 7. PIN lockout after 5
 await p.click('#hideBtn'); await swipe();
 for (let i=0;i<5;i++){ await pin('9999'); await p.waitForTimeout(700); }
 ok('5 wrong PINs -> login screen', await vis('loginScr'));
 console.log('errors', errs); await b.close();
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
