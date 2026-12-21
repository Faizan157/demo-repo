// Notifications: subscription saved encrypted, sender pings only offline others,
// 30s throttle, logout removes the subscription, service worker shows a disguised alert.
const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname, ROOT=M+'/..';
const ok=(name,cond)=>{ console.log((cond?'PASS ':'FAIL ')+name); if(!cond) process.exitCode=1; };
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844}});
 await ctx.grantPermissions(['notifications'],{origin:'http://localhost:8765'});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
 await p.route('http://localhost:8765/', r=>r.fulfill({contentType:'text/html',body:fs.readFileSync(ROOT+'/index.html','utf8').replace(/const NOTIFY_URL = '[^']*';/,"const NOTIFY_URL = 'https://notify.test/';")}));
 const posts=[]; await p.route('https://notify.test/**', r=>{ posts.push(JSON.parse(r.request().postData())); r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"results":[]}'}); });
 // Fake push subscriptions (headless Chromium has no push service); one per "device" id.
 await p.addInitScript(()=>{
   // headless Chromium reports 'denied' here even after granting; phones report it correctly
   Object.defineProperty(Notification,'permission',{get:()=>'granted'});
   PushManager.prototype.getSubscription=async function(){ const d=localStorage.getItem('fakesub'); return d?{toJSON:()=>JSON.parse(d),unsubscribe:async()=>{localStorage.removeItem('fakesub');return true;}}:null; };
   PushManager.prototype.subscribe=async function(){ const j={endpoint:'https://web.push.apple.com/'+localStorage.getItem('dev'),keys:{p256dh:'x',auth:'y'}}; localStorage.setItem('fakesub',JSON.stringify(j)); return {toJSON:()=>j,unsubscribe:async()=>true}; };
 });
 await p.goto('http://localhost:8765/');
 const swipe=async()=>{ for(const k of ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight']) await p.keyboard.press(k); };
 const pin=async s=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };
 const say=async t=>{ await p.fill('#input',t); await p.click('#sendBtn'); await p.waitForTimeout(400); };
 const pushRecs=()=>p.evaluate(()=>Object.values(window.__mock.root.groups.main.push||{}));

 await swipe(); await p.waitForTimeout(300);
 await p.click('#toCreate'); await p.fill('#gName','The Squad'); await p.fill('#myName','Faiz'); await p.click('#createBtn');
 await p.waitForSelector('#codeScr:not([hidden])',{timeout:15000});
 await p.click('#codeDone'); await pin('1111'); await p.waitForTimeout(200); await pin('1111');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(400);
 // Faiz turns notifications on
 await p.click('#groupBtn');
 ok('button says turn on', (await p.textContent('.sheet button.ghost >> nth=0')).includes('Turn on notifications'));
 await p.click('.sheet button:text("Turn on notifications")'); await p.waitForTimeout(500);
 ok('button now says on', (await p.textContent('.sheet button.ghost >> nth=0')).includes('Notifications: on'));
 let recs=await pushRecs();
 ok('subscription saved encrypted (no endpoint in plain text)', recs.length===1 && recs[0].c && !JSON.stringify(recs[0]).includes('push.apple'));
 await p.fill('.sheet input','Sam'); await p.click('.sheet button:text("Create login code")');
 await p.waitForSelector('#codeScr:not([hidden])'); const codeS=await p.textContent('#codeShow'); await p.click('#codeDone'); await p.waitForTimeout(200);
 await say('hi from faiz');
 ok('no ping when nobody else has notifications', posts.length===0);
 await p.click('#hideBtn');

 // Sam on "another phone": new device id, no session, no subscription
 await p.evaluate(()=>{ localStorage.removeItem('sess'); localStorage.removeItem('push'); localStorage.removeItem('fakesub'); localStorage.setItem('dev','samphone'); });
 await swipe(); await p.waitForTimeout(200); await p.fill('#codeIn',codeS); await p.click('#loginBtn');
 await p.waitForSelector('#pinScr:not([hidden])',{timeout:15000}); await pin('2222'); await p.waitForTimeout(150); await pin('2222');
 await p.waitForSelector('#chat:not([hidden])'); await p.waitForTimeout(500);
 await p.click('#groupBtn'); await p.click('.sheet button:text("Turn on notifications")'); await p.waitForTimeout(500); await p.click('.veil',{position:{x:10,y:10}});
 ok('two subscriptions stored', (await pushRecs()).length===2);
 await say('hey faiz');
 ok('one ping sent', posts.length===1);
 ok('ping goes to Faiz only, not Sam himself', posts[0]?.subs.length===1 && !posts[0].subs[0].endpoint.endsWith('samphone'));
 ok('ping carries no message text or names', !JSON.stringify(posts[0]).match(/hey faiz|Faiz|Sam/));
 await say('second msg right away');
 ok('throttled: no second ping within 30s', posts.length===1);

 // Faiz comes online -> after the throttle window, no ping for him
 await p.evaluate(async()=>{ const g=window.__mock.root.groups.main; const s=JSON.parse(localStorage.getItem('sess')); const faiz=Object.keys(g.roster).find(i=>i!==s.mid); const d=await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'); await d.set(d.ref({},'groups/main/presence/'+faiz),Date.now()); });
 await p.waitForTimeout(31000);
 await say('faiz is online now');
 ok('no ping to someone who is online', posts.length===1);

 // Logout removes this phone's subscription
 p.once('dialog',d=>d.accept()); await p.click('#groupBtn'); await p.click('.sheet button:text("Log out of this phone")'); await p.waitForTimeout(500);
 ok('logout removed Sam\'s subscription', (await pushRecs()).length===1);

 // Service worker: no fetch handler, and a push shows a disguised notification
 const sw=fs.readFileSync(ROOT+'/sw.js','utf8');
 ok('service worker has no fetch handler (no caching)', !sw.includes("'fetch'"));
 // Run sw.js with a fake service worker environment (headless Chromium crashes on real pushes).
 const vm=require('vm'); const handlers={}, shown=[], opened=[]; let badge=null;
 const self={ addEventListener:(t,f)=>handlers[t]=f, skipWaiting(){}, clients:{ claim:async()=>{}, matchAll:async()=>[], openWindow:async u=>opened.push(u) },
   registration:{ showNotification:async(t,o)=>shown.push([t,o.body,o.tag]) }, navigator:{ setAppBadge:async n=>{badge=n;} } };
 vm.runInNewContext(sw,{self,Math,Promise});
 for (let i=0;i<3;i++){ let w; handlers.push({ waitUntil:x=>w=x }); await w; }
 ok('push shows a disguised alert '+JSON.stringify(shown[0]), shown.length===3 && shown.every(([t,b,tag])=>t==='Tiles' && tag==='tiles' && b.length>5));
 ok('app badge set', badge===1);
 { let w; handlers.notificationclick({ notification:{close(){}}, waitUntil:x=>w=x }); await w; }
 ok('tapping the alert opens the app (the game)', opened[0]==='./');
 // Opening the chat clears it
 await p.evaluate(()=>localStorage.removeItem('sess'));
 console.log('errors', errs); await b.close();
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
