// Voice messages, video messages and calls, with two people in two browsers.
// Chromium's fake camera and microphone stand in for the phone's.
const { chromium } = require('playwright');
const fs=require('fs'), M=__dirname, OUT=process.argv[2]||'/tmp';
const ok=(name,cond)=>{ console.log((cond?'PASS ':'FAIL ')+name); if(!cond) process.exitCode=1; };
const KEYS=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight'];
(async()=>{
 const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 const errs=[];
 async function client(){
   const ctx=await b.newContext({viewport:{width:390,height:844},permissions:['camera','microphone']});
   const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
   await p.route('https://www.gstatic.com/firebasejs/**', r=>{ const u=r.request().url(); const f=u.includes('app.js')?'app.js':u.includes('auth')?'auth.js':'db.js'; r.fulfill({contentType:'application/javascript',body:fs.readFileSync(M+'/'+f,'utf8')}); });
   p.posts=[];
   await p.route('https://tiles-relay.tiles-22d676.workers.dev/**', r=>{
     const u=r.request().url(); if(u.endsWith('/ice')) return r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"iceServers":[]}'});
     try{ p.posts.push(JSON.parse(r.request().postData()||'{}')); }catch(e){} r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{}'}); });
   return p;
 }
 const A=await client(), B=await client();
 await A.exposeFunction('__relay',(path,v)=>B.evaluate(([path,v])=>window.__applyRemote&&window.__applyRemote(path,v),[path,v]).catch(()=>{}));
 await B.exposeFunction('__relay',(path,v)=>A.evaluate(([path,v])=>window.__applyRemote&&window.__applyRemote(path,v),[path,v]).catch(()=>{}));
 await A.goto('http://localhost:8765/'); await B.goto('http://localhost:8765/');
 // load the mock db module in B so it can receive writes before B logs in
 await B.evaluate(()=>import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'));
 const swipe=async p=>{ for(const k of KEYS) await p.keyboard.press(k); };
 const pin=async(p,s)=>{ for(const c of s) await p.click(`#pad button:text-is("${c}")`); };

 // Faiz creates the group and adds Sam
 await swipe(A); await A.waitForTimeout(300);
 await A.click('#toCreate'); await A.fill('#gName','The Squad'); await A.fill('#myName','Faiz'); await A.click('#createBtn');
 await A.waitForSelector('#codeScr:not([hidden])',{timeout:15000}); await A.click('#codeDone');
 await pin(A,'1111'); await A.waitForTimeout(200); await pin(A,'1111'); await A.waitForSelector('#chat:not([hidden])'); await A.waitForTimeout(300);
 await A.click('#groupBtn'); await A.fill('.sheet input','Sam'); await A.click('.sheet button:text("Create login code")');
 await A.waitForSelector('#codeScr:not([hidden])'); const codeS=await A.textContent('#codeShow'); await A.click('#codeDone'); await A.waitForTimeout(200);

 // composer: mic when empty, send when typing
 ok('mic shows when the box is empty', await A.isVisible('#micBtn') && await A.isHidden('#sendBtn'));
 await A.fill('#input','hi'); ok('send shows when typing', await A.isVisible('#sendBtn') && await A.isHidden('#micBtn'));
 await A.click('#sendBtn'); await A.waitForTimeout(200);

 // voice message
 await A.click('#micBtn'); await A.waitForSelector('#recBar:not([hidden])'); await A.waitForTimeout(2300);
 ok('recording timer runs', (await A.textContent('#recTime'))!=='0:00');
 await A.click('#recSend'); await A.waitForSelector('.aud',{timeout:15000}); await A.waitForTimeout(300);
 const f1=await A.evaluate(()=>{ const f=window.__mock.root.groups.main.files; const k=Object.keys(f); return {n:k.length,parts:Object.keys(f[k[0]]).length}; });
 ok('voice message stored encrypted in files/', f1.n===1 && f1.parts>=1);
 ok('voice bubble shows duration '+await A.textContent('.aud small'), /^0:0[1-3]$/.test(await A.textContent('.aud small')));
 // cancel a recording: nothing sent
 await A.click('#micBtn'); await A.waitForSelector('#recBar:not([hidden])'); await A.waitForTimeout(800); await A.click('#recCancel'); await A.waitForTimeout(500);
 ok('cancelled recording is not sent', (await A.$$('.aud')).length===1);

 // video message
 await A.click('#plusBtn'); await A.click('.menu button:text("Video message")');
 await A.waitForSelector('#vrec video'); await A.waitForTimeout(800);
 await A.click('#vrec [data-rec]'); await A.waitForTimeout(2500); await A.click('#vrec [data-rec]');
 await A.waitForSelector('#vrec [data-send]:not([hidden])',{timeout:10000});
 await A.screenshot({path:OUT+'/videorec.png'});
 await A.click('#vrec [data-send]'); await A.waitForSelector('.vid',{timeout:15000}); await A.waitForTimeout(300);
 ok('camera is released after sending', await A.evaluate(()=>!document.getElementById('vrec')));
 ok('video bubble shows '+await A.textContent('.vid small'), /Video · 0:0[2-3]/.test(await A.textContent('.vid small')));
 await A.click('.vid'); await A.waitForSelector('.viewer video',{timeout:10000}); await A.waitForTimeout(800);
 const vplay=await A.evaluate(()=>{ const v=document.querySelector('.viewer video'); return [v.src.slice(0,5), v.readyState>0 || v.networkState>0]; });
 ok('video opens and plays from memory '+JSON.stringify(vplay), vplay[0]==='blob:');
 await A.click('.viewer button');
 await A.screenshot({path:OUT+'/media.png'});

 // Sam logs in on the second phone and plays Faiz's voice message
 await swipe(B); await B.waitForTimeout(300); await B.fill('#codeIn',codeS); await B.click('#loginBtn');
 await B.waitForSelector('#pinScr:not([hidden])',{timeout:15000}); await pin(B,'2222'); await B.waitForTimeout(150); await pin(B,'2222');
 await B.waitForSelector('#chat:not([hidden])'); await B.waitForSelector('.aud',{timeout:10000});
 await B.click('.aud button'); await B.waitForTimeout(1200);
 ok('Sam plays the voice message', (await B.textContent('.aud button'))==='❚❚');
 await B.click('.aud button');

 // video call: Faiz calls, Sam joins
 await A.click('#videoCallBtn'); await A.waitForSelector('#callScr'); await A.waitForTimeout(800);
 ok('caller waits for others', (await A.textContent('#callInfo')).includes('Waiting'));
 await B.waitForSelector('#callBanner:not([hidden])',{timeout:10000});
 ok('Sam sees "Video call with Faiz" banner', (await B.textContent('#callBannerText')).includes('Video call with Faiz'));
 ok('Sam sees "started a video call"', (await B.$$eval('.sys',e=>e.map(x=>x.textContent))).some(t=>t.includes('started a video call')));
 await B.click('#joinBtn');
 const connected=async p=>p.waitForFunction(()=>{ const v=document.querySelector('#callGrid video'); return v && v.videoWidth>0 && !document.querySelector('#callGrid span').textContent.includes('connecting'); },null,{timeout:20000}).then(()=>true).catch(()=>false);
 ok('Faiz sees and hears Sam (connected, video flowing)', await connected(A));
 ok('Sam sees and hears Faiz (connected, video flowing)', await connected(B));
 await A.waitForTimeout(1500);
 ok('call timer runs '+await A.textContent('#callInfo small'), /^0:0\d$/.test(await A.textContent('#callInfo small')));
 await A.screenshot({path:OUT+'/call.png'});
 // mute and camera
 await B.click('#cMute'); ok('mute turns the mic off', await B.evaluate(()=>document.getElementById('cMute').textContent==='Unmute'));
 // Sam hides the app mid-call: his side ends and Faiz sees him leave
 await B.click('#callHide'); await B.waitForTimeout(1200);
 ok('hiding ends Sam\'s call and shows the game', await B.isVisible('#game') && !(await B.$('#callScr')));
 ok('camera and mic are released on hide', await B.evaluate(()=>!document.querySelector('video')?.srcObject));
 await A.waitForFunction(()=>document.querySelector('#callInfo')?.textContent.includes('Waiting'),null,{timeout:10000}).then(()=>ok('Faiz sees Sam leave',true)).catch(()=>ok('Faiz sees Sam leave',false));
 await A.click('#cEnd'); await A.waitForTimeout(600);
 ok('ending the last call clears it', await A.evaluate(()=>{ const g=window.__mock.root.groups.main; return !g.call && !Object.keys(g.rtc||{}).length; }));

 // voice call
 await A.click('#voiceCallBtn'); await A.waitForSelector('#callScr'); await A.waitForTimeout(500);
 await swipe(B); await pin(B,'2222'); await B.waitForSelector('#callBanner:not([hidden])',{timeout:10000});
 ok('voice banner', (await B.textContent('#callBannerText')).includes('Voice call'));
 await B.click('#joinBtn');
 const vc=await A.waitForFunction(()=>{ const s=document.querySelector('#callGrid span'); return s && !s.textContent.includes('connecting') && document.querySelector('#callGrid .av').style.display!=='none'; },null,{timeout:20000}).then(()=>true).catch(()=>false);
 ok('voice call connects and shows avatars, no video', vc);
 await A.screenshot({path:OUT+'/voicecall.png'});
 await B.click('#cEnd'); await A.click('#cEnd'); await A.waitForTimeout(400);
 ok('call cleared after both end', await A.evaluate(()=>!window.__mock.root.groups.main.call));
 console.log('errors', errs); await b.close();
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
