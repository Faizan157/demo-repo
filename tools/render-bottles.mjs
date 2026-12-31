// Re-renders assets/*.webp from the 3D bottle. Run after changing colours, names or notes:
//   python3 -m http.server 8080   (from the project root, in another terminal)
//   node tools/render-bottles.mjs (needs Playwright)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL || 'http://localhost:8080/';
const b = await chromium.launch(), p = await b.newPage();
await p.route('**/__blank', r => r.fulfill({ contentType: 'text/html', body: '<link rel=stylesheet href="/css/style.css"><canvas></canvas>' }));
await p.goto(url + '__blank');
const out = await p.evaluate(async () => {
  await Promise.all([document.fonts.load('700 80px Cormorant'), document.fonts.load('600 40px Jost')]);
  const { createStage } = await import('/js/scene.js'), { SCENTS } = await import('/js/data.js');
  const s = createStage(document.querySelector('canvas'), { still: true });
  s.resize(640, 960, 1);
  const out = [];
  for (let i = 0; i < SCENTS.length; i++) out.push([SCENTS[i].id, await s.portrait(i)]);
  return out;
});
for (const [id, d] of out) { writeFileSync(new URL(`../assets/${id}.webp`, import.meta.url), Buffer.from(d.split(',')[1], 'base64')); console.log(id); }
await b.close();
