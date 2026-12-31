// Multiple chats: make a chat, messages stay in their own chat, unread dot for the other person,
// switching back keeps history, the chat list survives hiding, and the old "main" chat keeps its paths.
const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname, OUT=process.argv[2];
const ok=(name,cond)=>{ console.log((cond?'PASS ':'FAIL ')+name); if(!cond) process.exitCode=1; };
const KEYS=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight'];
(async()=>{
 const b=await chromium.launch(); const errs=[];
 async function client(){
   const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});
   const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
   await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
   await p.route('https://tiles-relay.tiles-22d676.workers.dev/**', r=>r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{}'}));
   return p;
 }
 const A=await client(), B=await client();
 await A.exposeFunction('__relay',(path,v)=>B.evaluate(([path,v])=>window.__applyRemote&&window.__applyRemote(path,v),[path,v]).catch(()=>{}));
 await B.exposeFunction('__relay',(path,v)=>A.evaluate(([path,v])=>window.__applyRemote&&window.__applyRemote(path,v),[path,v]).catch(()=>{}));
 await A.goto('http://localhost:8765/'); await B.goto('http://localhost:8765/');
 await B.evaluate(()=>import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'));
 const swipe=async p=>{ for(const k of KEYS) await p.keyboard.press(k); };
 const pin=async(p,s)=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };
 const say=async(p,t)=>{ await p.fill('#input',t); await p.click('#sendBtn'); await p.waitForTimeout(300); };
 const texts=p=>p.$$eval('#msgs .bub',els=>els.map(e=>e.textContent));

 await swipe(A); await A.waitForTimeout(300);
 await A.click('#toCreate'); await A.fill('#gName','The Squad'); await A.fill('#myName','Faiz'); await A.click('#createBtn');
 await A.waitForSelector('#codeScr:not([hidden])',{timeout:15000}); await A.click('#codeDone');
 await pin(A,'1111'); await A.waitForTimeout(200); await pin(A,'1111'); await A.waitForSelector('#chat:not([hidden])'); await A.waitForTimeout(300);
 await A.click('#groupBtn'); await A.fill('.sheet input','Sam'); await A.click('.sheet button:text("Create login code")');
 await A.waitForSelector('#codeScr:not([hidden])'); const codeS=await A.textContent('#codeShow'); await A.click('#codeDone'); await A.waitForTimeout(200);
 await say(A,'hello main');

 await swipe(B); await B.waitForTimeout(300); await B.fill('#codeIn',codeS); await B.click('#loginBtn');
 await B.waitForSelector('#pinScr:not([hidden])',{timeout:15000}); await pin(B,'2222'); await B.waitForTimeout(200); await pin(B,'2222');
 await B.waitForSelector('#chat:not([hidden])'); await B.waitForTimeout(600);
 ok('Sam sees the main chat', (await texts(B)).some(t=>t.includes('hello main')));
 ok('no unread dot to start', await B.isHidden('#chatsDot'));

 // Faiz makes a chat called "Weekend"
 await A.click('#chatsBtn'); await A.waitForSelector('.sheet .chatrow');
 ok('chat list shows the main chat by the group name', (await A.textContent('.sheet .chatrow')).includes('The Squad'));
 await A.fill('.sheet input','Weekend'); await A.click('.sheet button:text("Create chat")'); await A.waitForTimeout(500);
 ok('new chat opens with its name', (await A.textContent('#gTitle'))==='Weekend');
 ok('new chat starts empty except the note', !(await texts(A)).some(t=>t.includes('hello main')) && (await A.textContent('#msgs')).includes('made this chat'));
 await say(A,'beach saturday?');
 const db=await A.evaluate(()=>{ const g=window.__mock.root.groups.main; const id=Object.keys(g.chatlist||{})[0];
   return { id, name:JSON.stringify(g.chatlist[id]), main:Object.keys(g.messages).length, sub:Object.keys(g.chats[id].messages).length, last:Object.keys(g.last||{}) }; });
 ok('chat name is stored encrypted', db.id && !db.name.includes('Weekend'));
 ok(`messages go to the chat's own place (main ${db.main}, weekend ${db.sub})`, db.main===3 && db.sub===2);
 ok('last-message times kept per chat', db.last.includes('main') && db.last.includes(db.id));

 // Sam, still in main, gets an unread dot and doesn't see Weekend messages there
 await B.waitForTimeout(400);
 ok('unread dot shows for Sam', await B.isVisible('#chatsDot'));
 ok("Sam's main chat doesn't show Weekend messages", !(await texts(B)).some(t=>t.includes('beach')));
 await B.click('#chatsBtn'); await B.waitForSelector('.sheet .chatrow');
 ok('Weekend is listed with an unread dot', await B.isVisible('.sheet .chatrow:has-text("Weekend") .udot'));
 if (OUT) await B.screenshot({path:OUT+'/chats.png'});
 await B.click('.sheet .chatrow:has-text("Weekend")'); await B.waitForTimeout(500);
 ok('Sam opens Weekend and sees its messages', (await B.textContent('#gTitle'))==='Weekend' && (await texts(B)).some(t=>t.includes('beach saturday?')));
 ok('dot clears after opening', await B.isHidden('#chatsDot'));
 await say(B,'yes!!');
 await A.waitForTimeout(400);
 ok('Faiz sees the reply in Weekend', (await texts(A)).some(t=>t.includes('yes!!')));
 // typing in one chat doesn't show in the other
 await A.click('#chatsBtn'); await A.click('.sheet .chatrow:has-text("The Squad")'); await A.waitForTimeout(400);
 ok('switching back keeps the main history', (await A.textContent('#gTitle'))==='The Squad' && (await texts(A)).some(t=>t.includes('hello main')) && !(await texts(A)).some(t=>t.includes('beach')));
 await B.fill('#input','typing in weekend'); await B.dispatchEvent('#input','input'); await A.waitForTimeout(600);
 ok("typing in Weekend doesn't show in main", !(await A.textContent('#gSub')).includes('typing'));
 await B.fill('#input','');
 // reactions stay per chat
 await A.locator('.bub').first().dblclick(); await A.waitForTimeout(300);
 const rx=await A.evaluate(()=>{ const g=window.__mock.root.groups.main; const id=Object.keys(g.chatlist)[0]; return { main:Object.keys(g.reactions||{}).length, sub:Object.keys(g.chats[id].reactions||{}).length }; });
 ok('reaction saved in the main chat only', rx.main===1 && rx.sub===0);

 // hiding and coming back opens the last chat used
 await B.click('#hideBtn'); await B.waitForSelector('#game:not([hidden])');
 ok('hiding clears messages from the screen', (await B.textContent('#msgs'))==='');
 await swipe(B); await B.waitForSelector('#pinScr:not([hidden])'); await pin(B,'2222');
 await B.waitForSelector('#chat:not([hidden])'); await B.waitForTimeout(700);
 ok('reopening goes back to Weekend', (await B.textContent('#gTitle'))==='Weekend' && (await texts(B)).some(t=>t.includes('yes!!')));
 if (OUT) await B.screenshot({path:OUT+'/chat-weekend.png'});
 ok('no page errors '+JSON.stringify(errs), errs.length===0);
 await b.close();
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
