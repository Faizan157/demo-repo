const W = window.__mock = window.__mock || { root:{}, ls:[], n:0, discon:[] };
const parts = p => p.split('/').filter(Boolean);
function getAt(p){ let o=W.root; for(const k of parts(p)){ if(o==null||typeof o!=='object') return undefined; o=o[k]; } return o; }
function fix(v){ if(v&&typeof v==='object'){ if(v['.sv']==='timestamp') return Date.now(); const o={}; for(const k in v) o[k]=fix(v[k]); return o;} return v; }
function setAt(p,v,remote){ const ks=parts(p); let o=W.root; for(let i=0;i<ks.length-1;i++){ if(typeof o[ks[i]]!=='object'||o[ks[i]]==null) o[ks[i]]={}; o=o[ks[i]]; } if(v==null) delete o[ks.at(-1)]; else o[ks.at(-1)]=fix(v); notify(p); if(!remote&&window.__relay) window.__relay(p,v==null?null:getAt(p)); }
// test5 links two browsers: each local write is copied to the other page through __relay/__applyRemote
window.__applyRemote=(p,v)=>setAt(p,v,true);
const snap=(key,val)=>({key,val:()=>val===undefined?null:JSON.parse(JSON.stringify(val)),exists:()=>val!==undefined&&val!==null});
function notify(p){ for(const l of [...W.ls]){ if(p.startsWith(l.path+'/')||p===l.path||l.path.startsWith(p+'/')) l.fire(); } }
export function getDatabase(){ return {}; }
export function ref(db,path){ return {path}; }
export function query(r,lim){ return {path:r.path,lim:lim.n}; }
export function limitToLast(n){ return {n}; }
export function serverTimestamp(){ return {'.sv':'timestamp'}; }
export async function get(r){ return snap(parts(r.path).at(-1), getAt(r.path)); }
export async function set(r,v){ setAt(r.path,v); }
export async function push(r,v){ const k='k'+String(Date.now()).padStart(15,'0')+String(W.n++).padStart(5,'0')+Math.random().toString(36).slice(2,6); setAt(r.path+'/'+k,v); return {key:k}; }
export function onDisconnect(r){ return {remove(){}}; }
export function onValue(r,cb){ const l={path:r.path,fire:()=>cb(snap(parts(r.path).at(-1),getAt(r.path)))}; W.ls.push(l); setTimeout(l.fire,0); return ()=>{W.ls=W.ls.filter(x=>x!==l)}; }
export function onChildAdded(q,cb){ const seen=new Set(); const l={path:q.path,fire:()=>{ const o=getAt(q.path)||{}; for(const k of Object.keys(o).sort()){ if(!seen.has(k)){ seen.add(k); cb(snap(k,o[k])); } } }}; W.ls.push(l); setTimeout(l.fire,0); return ()=>{W.ls=W.ls.filter(x=>x!==l)}; }
