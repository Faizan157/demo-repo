import { SCENTS, SIZES, TRIO_PRICE, CURRENCY, STORE } from './data.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const N = SCENTS.length, money = v => CURRENCY + (Number.isInteger(+v.toFixed(2)) ? v.toFixed(0) : v.toFixed(2)), mod = (v, m) => ((v % m) + m) % m;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const by = id => SCENTS.find(s => s.id === id);
const pic = s => `assets/${s.id}.webp`;

/* ---------- static lists ---------- */
$('#raws').innerHTML = SCENTS.map(s => `<li>${s.raw}</li>`).join('');
let size = 0;                         // 0 = 50 ml, 1 = 100 ml
$('#cards').innerHTML = SCENTS.map((s, i) => `<li class="card" style="--c:${s.card}">
  <h3>${s.name}</h3><p>${s.type}</p>
  <img src="${pic(s)}" alt="${s.name} bottle" width="600" height="900" loading="lazy">
  <p>${s.notes.flat().join(', ')}</p>
  <div><span class="price" data-price="${i}"></span><button data-add="${s.id}" aria-label="Add ${s.name} to bag">Add</button></div>
  <a href="${STORE}/products/${s.handle}">View details</a></li>`).join('');
$('#picks').innerHTML = SCENTS.map(s => `<button data-pick="${s.id}" style="--c:${s.bg}"><img src="${pic(s)}" alt="" width="600" height="900"><span>${s.name}</span></button>`).join('');
$('#sizes').innerHTML = SIZES.map((t, i) => `<button data-size="${i}">${t}</button>`).join('');
function setSize(n) {
  size = n;
  $$('#sizes button').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  $$('[data-price]').forEach(el => { const s = SCENTS[el.dataset.price]; el.innerHTML = `<b>${money(s.price[n])}</b> <s>${money(s.was[n])}</s>`; });
  label();
}
$('#sizes').onclick = e => { const b = e.target.closest('button'); if (b) setSize(+b.dataset.size); };

/* ---------- carousel ---------- */
let target = 0, cur = 0, chapter = -1;
const active = () => SCENTS[mod(target, N)];
const label = () => { $('#scentAdd').textContent = `Add ${SIZES[size]}, ${money(active().price[size])}`; };
function choose(n) {
  target = n;
  const s = active(), root = document.documentElement.style;
  root.setProperty('--scent', s.bg); root.setProperty('--scent-ink', s.ink); root.setProperty('--scent-hot', s.card);
  $('#scentName').textContent = s.name; $('#scentLine').textContent = s.line;
  $('#scentAdd').dataset.add = s.id; label();
  $('#fallback').src = pic(s); $('#fallback2').src = pic(s);
  $$('#dots button').forEach((b, i) => b.setAttribute('aria-pressed', i === mod(n, N)));
  const list = a => new Intl.ListFormat('en').format(a.map((n, i) => i ? n.toLowerCase() : n));
  const ch = [
    ['Opening', list(s.notes[0]), 'The first thing you meet when you spray it.'],
    ['Heart', list(s.notes[1]), 'What comes through as the opening settles.'],
    ['Base', list(s.notes[2]), 'The warm trail it leaves behind.'],
    [s.name, s.type, `Extrait de parfum. ${money(s.price[0])} for 50 ml, ${money(s.price[1])} for 100 ml.`],
  ];
  $$('#chapters article').forEach((a, i) => { $('h2', a).textContent = ch[i][0]; $('h3', a).textContent = ch[i][1]; $('p', a).textContent = ch[i][2]; });
}
$('#dots').innerHTML = SCENTS.map((s, i) => `<button data-go="${i}" aria-label="${s.name}" style="--c:${s.card}"></button>`).join('');
const nearest = i => { const d = mod(i - target + N / 2, N) - N / 2; return target + Math.round(d); };
$('#dots').onclick = e => { const b = e.target.closest('[data-go]'); if (b) choose(nearest(+b.dataset.go)); };
$('#prev').onclick = () => choose(target - 1);
$('#next').onclick = () => choose(target + 1);
$('#scents').addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') choose(target - 1); else if (e.key === 'ArrowRight') choose(target + 1);
});
let down = null, stage = null;
const pad = $('#swipe');
pad.addEventListener('pointerdown', e => { down = e.clientX; });
pad.addEventListener('pointerup', e => {
  if (down === null) return;
  const dx = e.clientX - down; down = null;
  if (Math.abs(dx) > 36) return choose(target - Math.sign(dx));
  const gap = stage ? stage.spacing() : .2;
  const n = clamp(Math.round((e.clientX / innerWidth - .5) / gap), -2, 2);
  if (n) choose(target + n);
});
pad.addEventListener('pointercancel', () => { down = null; });

/* ---------- bag ---------- */
const KEY = 'ameerah-bag-2';
let bag = [];                        // {key, ids, size, qty}
try { bag = JSON.parse(localStorage.getItem(KEY) || '[]').filter(l => l.ids?.length && l.ids.every(by) && SIZES[l.size] && l.qty > 0); } catch { bag = []; }
const trio = l => l.ids.length === 3;
const cost = l => trio(l) ? TRIO_PRICE : by(l.ids[0]).price[l.size];
function addLine(ids, size) {
  const key = [...ids].sort().join('+') + size, l = bag.find(l => l.key === key);
  if (l) l.qty++; else bag.push({ key, ids: [...ids], size, qty: 1 });
  drawBag();
}
function cartLink() {                // Shopify cart permalink: /cart/variant:qty,variant:qty
  const n = {};
  bag.forEach(l => l.ids.forEach(id => { const v = by(id).v[l.size]; n[v] = (n[v] || 0) + l.qty; }));
  return `${STORE}/cart/${Object.entries(n).map(e => e.join(':')).join(',')}`;
}
function drawBag() {
  try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch { /* private mode */ }
  const n = bag.reduce((a, l) => a + l.qty, 0);
  $('#count').textContent = n; $('#bagBtn').setAttribute('aria-label', `Open bag, ${n} item${n === 1 ? '' : 's'}`);
  $('#lines').innerHTML = bag.length ? bag.map((l, i) => `<li>
    <img src="${pic(by(l.ids[0]))}" alt="" width="600" height="900" style="background:${by(l.ids[0]).bg}">
    <div><b>${trio(l) ? 'Your trio' : by(l.ids[0]).name}</b><small>${trio(l) ? l.ids.map(d => by(d).name).join(', ') + ', ' : ''}${SIZES[l.size]}</small>
    <span class="qty"><button data-q="${i},-1" aria-label="One fewer">−</button>${l.qty}<button data-q="${i},1" aria-label="One more">+</button></span></div>
    <b>${money(cost(l) * l.qty)}</b></li>`).join('') : '<li class="empty">Your bag is empty. Any bottle you add shows up here.</li>';
  $('#total').textContent = money(bag.reduce((a, l) => a + cost(l) * l.qty, 0));
  const go = $('#checkout'); go.hidden = !bag.length; go.href = bag.length ? cartLink() : STORE;
  $('#payNote').hidden = !bag.some(trio);
}
const drawer = $('#bag');
const say = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => el.classList.remove('on'), 2200); };
$('#bagBtn').onclick = () => drawer.showModal();
$('#closeBag').onclick = () => drawer.close();
drawer.onclick = e => { if (e.target === drawer) drawer.close(); };
$('#lines').onclick = e => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const [i, d] = b.dataset.q.split(',').map(Number);
  bag[i].qty += d; if (bag[i].qty < 1) bag.splice(i, 1); drawBag();
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  addLine([b.dataset.add], size); say(`${by(b.dataset.add).name}, ${SIZES[size]}, is in your bag`);
});

/* ---------- gift trio ---------- */
let slots = ['zafran', null, null];
function drawBox() {
  $$('#slots button').forEach((el, i) => {
    const s = slots[i] && by(slots[i]);
    if (el.dataset.id === (slots[i] || '')) return;
    el.dataset.id = slots[i] || '';
    el.innerHTML = s ? `<img src="${pic(s)}" alt="" width="600" height="900"><i aria-hidden="true">×</i>` : '';
    el.setAttribute('aria-label', s ? `Remove ${s.name}` : 'Empty space'); el.disabled = !s;
  });
  const n = slots.filter(Boolean).length;
  $('#picked').textContent = `${n} of 3 chosen`;
  const b = $('#addTrio'); b.disabled = n < 3;
  b.textContent = n < 3 ? `Pick ${3 - n} more` : `Add to bag, ${money(TRIO_PRICE)}`;
  const full = slots.reduce((a, id) => a + (id ? by(id).price[1] : 0), 0);
  $('#save').textContent = n < 3 ? `Three for ${money(TRIO_PRICE)}` : `You save ${money(full - TRIO_PRICE)}`;
  $$('#picks button').forEach(p => { const c = slots.filter(x => x === p.dataset.pick).length; p.dataset.n = c || ''; p.setAttribute('aria-label', `${by(p.dataset.pick).name}, ${c} in box`); });
}
$('#picks').onclick = e => {
  const b = e.target.closest('[data-pick]'); if (!b) return;
  const i = slots.indexOf(null);
  if (i < 0) return say('The box is full. Tap a bottle to take it out.');
  slots[i] = b.dataset.pick; drawBox();
};
$('#slots').onclick = e => { const b = e.target.closest('button'); if (b) { slots[$$('#slots button').indexOf(b)] = null; drawBox(); } };
$('#addTrio').onclick = () => { addLine(slots, 1); slots = [null, null, null]; drawBox(); say('Your trio is in your bag'); };

/* ---------- scroll ---------- */
const film = $('#film'), scents = $('#scents'), inside = $('#inside'), shop = $('#shop'), canvas = $('#stage');
const caps = $$('#film .cap'), arts = $$('#chapters article'), rail = $$('#rail button'), nums = $('#num');
const through = el => clamp(-el.getBoundingClientRect().top / (el.offsetHeight - innerHeight));
function read() {
  return { f: through(film), k: clamp(1 - inside.getBoundingClientRect().top / innerHeight), q: through(inside), live: shop.getBoundingClientRect().top > 0 };
}
rail.forEach((b, i) => b.onclick = () => scrollTo({
  top: inside.offsetTop + (inside.offsetHeight - innerHeight) * (i + .5) / 4, behavior: calm.matches ? 'auto' : 'smooth' }));
const navs = $$('#nav a');
function dom(r) {
  const i = r.f < .13 ? 0 : r.f < .42 ? 1 : r.f < .8 ? 2 : 3;
  caps.forEach((c, j) => c.classList.toggle('on', j === i));
  $('#raws').classList.toggle('on', r.f < .1);
  $('.pick').style.opacity = 1 - clamp(r.k * 3);
  const c = Math.min(3, Math.floor(r.q * 4));
  if (c !== chapter) {
    chapter = c; nums.textContent = '0' + (c + 1);
    arts.forEach((a, j) => a.classList.toggle('on', j === c)); rail.forEach((b, j) => b.setAttribute('aria-current', j === c));
  }
  document.body.classList.toggle('reading', !r.live);
  $('#film .back').style.setProperty('--f', r.f.toFixed(3));
  let here = '';
  navs.forEach(a => { if ($(a.hash).getBoundingClientRect().top < innerHeight * .5) here = a.hash; });
  navs.forEach(a => a.setAttribute('aria-current', a.hash === here));
}

choose(0); setSize(0); drawBag(); drawBox(); dom(read());
addEventListener('scroll', () => dom(read()), { passive: true });

async function start() {
  try {
    await Promise.all([document.fonts.load('700 80px Cormorant'), document.fonts.load('600 40px Jost')]);
    const { createStage } = await import('./scene.js');
    stage = createStage(canvas);
  } catch (err) { console.warn('3D is off:', err); document.documentElement.classList.add('flat'); return; }
  const fit = () => stage.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, canvas.clientWidth < 700 ? 2 : 1.6), innerWidth < 860 ? $('.pick').offsetTop - 6 : 0);
  fit(); addEventListener('resize', fit);
  const s = read(); let last = performance.now(), clock = 0;
  (function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - last) / 1000) || 0; last = now;
    const r = read();
    canvas.style.visibility = r.live ? 'visible' : 'hidden';
    if (!r.live) { Object.assign(s, r); return; }
    const e = calm.matches ? 1 : 1 - Math.exp(-dt * 10);
    for (const p of ['f', 'k', 'q']) { s[p] += (r[p] - s[p]) * e; if (Math.abs(r[p] - s[p]) < 1e-4) s[p] = r[p]; }
    cur += (target - cur) * (calm.matches ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(target - cur) < 1e-3) cur = target;
    if (!calm.matches) clock += dt;
    stage.frame({ ...s, cur, time: clock });
  })(last);
}
start();
