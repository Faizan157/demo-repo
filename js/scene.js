// The 3D journey: raw materials -> filled bottle -> line-up -> close look.
// Every pose is a pure function of scroll, so it runs backwards just as well.
import * as T from '../vendor/three.module.min.js';
import { SCENTS, LOGO } from './data.js';

const N = SCENTS.length, COUNT = 28, STEP = .6, SPAN = COUNT * STEP;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (v, m) => ((v % m) + m) % m;
export const wrap = d => mod(d + N / 2, N) - N / 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- bottles: path-traced in tools/studio.py, recombined here ----------
   Each picture holds K (light off the glass) on the left and T (light through it)
   on the right. The page shows through wherever T says the glass is clear. */
const PIC = [2.4, 3.4, .35];          // width, height, centre height of every render
const FRAMES = 24;                    // square bottle: 180 degrees, then it repeats
// a printed sheet, bent around a cylinder of radius r (or flat when r = 0)
const sheet = (r, w, h, y) => (r ? new T.CylinderGeometry(r, r, h, 40, 1, true, -w / r / 2, w / r) : new T.PlaneGeometry(w, h)).translate(0, y, 0);
const SHAPES = {
  tower: { r: .552, print: [.9, 1.55, .0], level: [-.86, .84], inner: .5 },
  flask: { r: .722, print: [1.12, 1.4, -.05], level: [-.8, .7], inner: .66 },
  square: { r: 0, z: .372, print: [1.4, 1.2, -.27], level: [-.86, .34], inner: .81 },
};
const loader = new T.TextureLoader();
const pic = (name, done) => loader.load(new URL(`../assets/render/${name}.webp`, import.meta.url).href, t => {
  t.colorSpace = T.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; done?.(t);
}, undefined, () => done?.(null));

const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const GLASS = `
varying vec2 u; uniform sampler2D full, empty; uniform float level, inner, brim; uniform vec3 tint;
vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 enc(vec3 c){ c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec2 p = (u - .5) * vec2(${PIC[0]}, ${PIC[1]}) + vec2(0., ${PIC[2]});
  if (abs(p.x) > 1.1) discard;
  vec2 a = vec2(u.x * .5, u.y), b = a + vec2(.5, 0.);
  vec3 K = texture2D(full, a).rgb, X = texture2D(full, b).rgb;
  if (level < 5.) {                       // still filling: wet below the line, dry above
    vec3 K0 = texture2D(empty, a).rgb, X0 = texture2D(empty, b).rgb;
    float h = abs(level - ${PIC[2]}) * inner / 12. + .006;
    float e = h * sqrt(max(0., 1. - pow(p.x / inner, 2.)));
    float w = fwidth(p.y), wet = 1. - smoothstep(-w, w, p.y - level + e);
    float top = (1. - smoothstep(-w, w, p.y - level - e)) * (1. - wet) * step(abs(p.x), inner);
    K = mix(K0, K, wet); X = mix(X0, X, wet);
    X = mix(X, enc(tint * .55 + .4), top);
  }
  K = lin(max(K - .02, 0.) / .98); X = lin(min(X / .98, 1.));
  float lo = min(X.r, min(X.g, X.b)), hi = max(X.r, max(X.g, X.b));
  float dye = clamp(((hi - lo) / max(hi, .02) - .16) / .14, 0., 1.);
  float side = min(1., abs(p.x) / inner), glow = 1.16 - .3 * smoothstep(-.9, 1., p.y);
  vec3 juice = pow(tint, vec3(1. + .9 * side * side * side)) * hi * 1.12;   // deeper where the glass curves away
  float wetted = 1. - smoothstep(brim + .01, brim + .05, p.y);   // never tint the metal
  vec3 c = K + mix(X, juice, .82 * wetted) * dye * glow;              // lit from behind
  c *= 1. - vec3(.5, .56, .66) * (1. - dye) * smoothstep(.05, .3, lo) * (1. - smoothstep(.75, .97, lo));   // glass edges go dark on a bright page
  float clear = enc(vec3(lo * (1. - dye))).r;                // plain glass lets the page through
  gl_FragColor = vec4(enc(c), 1. - clear);
}`;
const CAP = `varying vec2 u; uniform sampler2D map; void main(){ vec4 c = texture2D(map, u); gl_FragColor = vec4(c.rgb * c.a, c.a); }`;
const layer = (fragmentShader, uniforms, order) => {
  const m = new T.Mesh(new T.PlaneGeometry(PIC[0], PIC[1]).translate(0, PIC[2], 0), new T.ShaderMaterial({
    vertexShader: VERT, fragmentShader, uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true }));
  m.renderOrder = order; m.visible = false; return m;
};

const logo = new Path2D(LOGO);
function printTexture(s, w, h, back) {
  const W = 1024, H = Math.round(W * h / w), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = W; c.height = H; x.fillStyle = '#1c0f0a'; x.textAlign = 'center';
  const put = (t, y, size, font, weight = 500, sp = 0) => { x.letterSpacing = sp + 'px'; x.font = `${weight} ${size}px ${font}`;
    const k = Math.min(1, W * .94 / x.measureText(t).width); x.font = `${weight} ${size * k}px ${font}`; x.fillText(t, W / 2, y); };
  if (!back) {
    const k = W * .86 / 932; x.save(); x.translate(W * .07, H * .13); x.scale(k, k); x.fill(logo, 'evenodd'); x.restore();
    const y = H * .13 + 155 * k + 74;
    put('PERFUME MADE POETRY', y, 41, 'Jost', 600, 7);
    x.fillRect(W * .07, y - 17, 70, 5); x.fillRect(W * .93 - 70, y - 17, 70, 5);
    put('EXTRAIT DE PARFUM', H * .9, 44, 'Jost', 600, 4); put('100 ml', H * .9 + 56, 40, 'Jost', 600);
  } else {
    put(s.name, H * .14, 112, 'Cormorant', 700);
    ['Opening', 'Heart', 'Base'].forEach((k, i) => {
      const y = H * (.34 + i * .22);
      x.fillRect(W * .1, y - 84, W * .8, 4);
      put(k, y - 8, 78, 'Cormorant', 700); put(s.notes[i].join(', '), y + 66, 60, 'Jost', 500);
    });
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function bottleFactory() {
  const shared = {}, once = (n, done) => { (shared[n] ||= new Promise(r => pic(n, r))).then(done); return shared[n]; };
  const waits = [];
  const make = s => {
    const k = SHAPES[s.shape], g = new T.Group(), spin = new T.Group();
    const u = { full: { value: null }, empty: { value: null }, level: { value: 9 }, inner: { value: k.inner }, brim: { value: k.level[1] }, tint: { value: new T.Color(s.liquid) } };
    const body = layer(GLASS, u, 3), cap = layer(CAP, { map: { value: null } }, 5);
    const ready = Promise.all([
      once(`${s.shape}-full-${s.juice}`, t => { u.full.value = t; }), once(`${s.shape}-empty`, t => { u.empty.value = t; }),
      once(`${s.shape}-cap`, t => { cap.material.uniforms.map.value = t; }),
    ]).then(() => { g.userData.ready = true; });
    waits.push(ready);
    for (const back of [false, true]) {
      const [w, h, y] = k.print;
      const m = new T.Mesh(sheet(k.r, w, h, y), new T.MeshBasicMaterial({ map: printTexture(s, w, h, back), transparent: true, opacity: .92, depthWrite: false, toneMapped: false }));
      if (!k.r) m.position.z = back ? -k.z : k.z;
      if (back) m.rotation.y = Math.PI;
      m.renderOrder = 4; spin.add(m);
    }
    g.add(body, spin, cap);

    // round bottles look the same from every side, so only the print turns.
    // the square one plays a rendered turntable, keeping a few frames on the GPU
    const keep = new Map(); let want = -1, started = false, base = null;
    function turntable(angle) {
      const step = Math.PI / FRAMES, i = Math.round(angle / step), f = mod(i, FRAMES);
      if (!started) { started = true; for (let j = 0; j < FRAMES; j++) new Image().src = new URL(`../assets/render/turn/${j}.webp`, import.meta.url).href; }
      want = f;
      if (!keep.has(f)) {
        keep.set(f, null);
        pic(`turn/${f}`, t => {
          if (!t) return;
          keep.set(f, t);
          for (const [j, old] of keep) if (keep.size > 8 && j !== want && j !== f && old && old !== u.full.value) { old.dispose(); keep.delete(j); }
        });
      }
      const t = keep.get(f);
      if (t) { u.full.value = t; spin.rotation.y = g.userData.held = i * step; return true; }
      if (g.userData.held !== undefined && u.full.value !== base) { spin.rotation.y = g.userData.held; return true; }
      return false;
    }
    g.userData = { k, ready: false, pose(ry, level, capT) {
      const on = g.userData.ready; base ||= on ? u.full.value : null;
      body.visible = spin.visible = on; if (!on) { cap.visible = false; return; }
      u.level.value = level < 1 ? level > .01 ? mix(...k.level, level) : -3 : 9;
      spin.children.forEach(m => { m.material.opacity = .92 * ramp(level, .55, 1); });
      const turned = !k.r && level >= 1 && capT >= 1 && turntable(ry);
      if (!turned) { if (base) u.full.value = base; spin.rotation.y = k.r ? ry : 0; }
      cap.visible = capT > 0 && !turned; cap.position.y = (1 - capT) * 3;
    } };
    return g;
  };
  make.ready = () => Promise.all(waits);
  return make;
}

/* ---------- raw materials ----------
   Photographs, cut out by tools/photos.py into 3 x 3 sheets, on gently curved cards.
   Distance from the focal plane picks a blurrier mip, which reads as depth of field. */
const RAW = [['rose', .74], ['oud', .84], ['saffron', .8], ['magnolia', .96], ['bergamot', .8]];
const RAW_VERT = `
attribute float cell; varying vec2 u; varying float z, tilt; uniform vec3 shift;
void main(){
  u = (uv + vec2(mod(cell, 3.), 2. - floor(cell / 3.))) / 3.;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  z = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).z; tilt = normalize(mat3(instanceMatrix) * normal).y;
  w.xyz += shift * (1. + max(0., w.z) * .5);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const RAW_FRAG = `
varying vec2 u; varying float z, tilt; uniform sampler2D map; uniform float side, soft, fade;
void main(){
  if (side != 0. && z * side < 0.) discard;             // one pass behind the bottle, one in front
  vec4 c = texture2D(map, u, min(clamp(abs(z - .15) - .5, 0., 2.) * 1.2 + soft, 3.1));
  if (c.a < .004) discard;
  gl_FragColor = soft > 1. ? vec4(vec3(.3, .17, .07) * c.a, c.a) * .3 * fade : vec4(c.rgb * (.97 + .11 * tilt), c.a) * fade;
}`;
function rawRow(r, bits) {
  const [name, size] = RAW[r], g = new T.PlaneGeometry(size, size, 6, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -.5 * (p.getX(i) ** 2 + .6 * p.getY(i) ** 2));
  g.computeVertexNormals();
  g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(bits.map((_, i) => (i * 4 + r) % 9)), 1));
  const map = loader.load(new URL(`../assets/raw/${name}.webp`, import.meta.url).href);
  map.colorSpace = T.NoColorSpace; map.premultiplyAlpha = true; map.anisotropy = 4;
  const set = (side, soft, order, shift) => {
    const m = new T.InstancedMesh(g, new T.ShaderMaterial({ vertexShader: RAW_VERT, fragmentShader: RAW_FRAG, side: T.DoubleSide,
      transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true,
      uniforms: { map: { value: map }, side: { value: side }, soft: { value: soft }, fade: { value: 1 }, shift: { value: new T.Vector3(...shift) } } }), COUNT);
    m.frustumCulled = false; m.renderOrder = order; return m;
  };
  const back = set(-1, 0, 2, [0, 0, 0]), front = set(1, 0, 6, [0, 0, 0]), shade = set(0, 2.6, -3, [.2, -.3, 0]);
  front.instanceMatrix = shade.instanceMatrix = back.instanceMatrix;
  return { back, front, shade, all: [back, front, shade] };
}

/* ---------- stage ---------- */
export function createStage(canvas, { still = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: still });
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);
  cam.position.z = 12;

  const make = bottleFactory(), bottles = SCENTS.map(make);
  bottles.forEach(b => scene.add(b));

  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), sg = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, 'rgba(255,255,255,.9)'); sg.addColorStop(.35, 'rgba(255,255,255,.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shTex = new T.CanvasTexture(sc);
  const pool = (color, w, h, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: shTex, color, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = order; scene.add(m); return m; };
  const shadows = SCENTS.map(s => { const w = SHAPES[s.shape].inner; return [pool('#1a0f08', w * 3.4, .3, -2), pool(s.liquid, w * 4.6, .5, -1)]; });

  // far to near, so nearer pieces paint over farther ones
  const bits = RAW.map(() => Array.from({ length: COUNT }, (_, i) => ({
    x: i * STEP * 5 % SPAN + rnd() * .3, y: (rnd() - .5) * .46, z: mix(-1.5, 1.5, i / (COUNT - 1)),
    rx: (rnd() - .5) * 1.1, ry: (rnd() - .5) * 1.1, rz: rnd() * 6.3, s: .74 + rnd() * .42, late: rnd(), a: rnd() * 6.3, v: .4 + rnd() })));
  const rows = bits.map((b, r) => { const m = rawRow(r, b); scene.add(...m.all); return m; });

  const dummy = new T.Object3D();
  let vw = 1, vh = 1, ground = null;  // world units visible at z = 0; where the line-up stands
  function resize(w, h, dpr, floor) { // floor: page y the centre bottle must stay above
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    vh = 2 * 12 * Math.tan(Math.PI / 12); vw = vh * cam.aspect;
    ground = floor ? vh / 2 - floor / h * vh : null;
  }
  const spacing = () => clamp(vw * .19, 1.12, 1.95);

  /* f: film 0..1, k: line-up -> close look 0..1, q: close look 0..1, cur: carousel position */
  function frame({ f, k, q, cur, time }) {
    const narrow = vw < 5, gather = ramp(f, .07, .44);
    const active = mod(Math.round(cur), N), rise = ramp(f, .05, .27), level = ramp(f, .34, .62), capT = ramp(f, .6, .74);
    const spread = ramp(f, .8, .97);

    bottles.forEach((b, i) => {
      const d = wrap(i - cur), ad = Math.abs(d), on = i === active;
      // line-up pose
      const lx = d * spacing(), ls = (narrow ? .8 : .98) - Math.min(ad, 1) * .24 - Math.max(0, ad - 1) * .1;
      const edge = 1 - ramp(ad, 2.15, 2.5), ly = (ground === null ? .5 - .098 : Math.min(1.25, ground + 1.1 * .8)) + Math.min(ad, 1) * .07;
      // film pose
      const fs = narrow ? 1 : 1.4, fy = mix(-6, narrow ? -.12 : -.45, rise);
      let x = mix(0, lx, spread), y = mix(fy, ly, spread), z = mix(0, -ad * .9, spread), s = mix(fs, ls, spread) * mix(1, edge, spread);
      let ry = ramp(f, .77, .9) * Math.PI * 2 - d * (SCENTS[i].shape === 'square' ? .11 : .3) * spread, rz = 0;
      if (!on) s *= ramp(f, .8, .88);
      if (k > 0) {                    // close look
        const turn = [0, 1, 2, 3.0].map(v => v * Math.PI);
        const c = clamp(q * 4 - .5, 0, 3), n = Math.floor(c), t = ramp(c - n, .2, .8);
        const spin = mix(turn[n], turn[Math.min(3, n + 1)], t) + ramp(q, .84, .96) * Math.PI;
        if (on) {
          x = mix(x, 0, k); y = mix(y, narrow ? .5 : -.5, k); z = mix(z, 0, k); s = mix(s, narrow ? 1.02 : 1.42, k);
          ry += k * (SCENTS[i].shape === 'square' ? -.13 : -.24) + spin; rz = -.13 * k + Math.sin(k * Math.PI) * .25;
        } else { y += k * 5 * (1 + ad * .3); s *= 1 - ramp(k, .5, 1); }
      }
      const bob = still ? 0 : Math.sin(time * 1.1 + i) * .035 * Math.max(k, on ? spread : 0);
      b.visible = s > .01;
      b.position.set(x, y + bob, z); b.scale.setScalar(Math.max(s, .001)); b.rotation.set(0, 0, rz);
      if (b.visible) b.userData.pose(ry, on ? level : 1, on ? capT : 1);
      const o = Math.max(spread, on ? ramp(rise, .8, 1) : 0) * (1 - ramp(k, 0, .4)) * edge * (b.userData.ready ? 1 : 0);
      shadows[i].forEach((m, j) => {
        m.visible = o > .01; m.material.opacity = o * (j ? .55 : .6);
        m.position.set(x, y - (j ? 1.16 : 1.1) * s, z - .1 - j * .05); m.scale.setScalar(Math.max(s, .001));
      });
    });

    const g = gather, orbit = ramp(q, .72, .86) * (k > .99 ? 1 : 0);
    const idle = spread * (1 - ramp(k, 0, .5)) * clamp(1.6 - 3.6 * Math.abs(cur - Math.round(cur)));
    rows.forEach((m, r) => {
      const rowY = (narrow ? 2.05 : 2.2) - r * (narrow ? .72 : .78), dir = r % 2 ? -1 : 1, mine = r === active;
      const on = g < 1 || (mine && (orbit > 0 || idle > .01));
      m.all.forEach(x => { x.visible = on; });
      if (!on) return;
      m.shade.visible = g < .8; m.shade.material.uniforms.fade.value = 1 - ramp(g, 0, .7);
      m.back.material.uniforms.fade.value = m.front.material.uniforms.fade.value = g < 1 ? 1 : Math.max(idle, orbit);
      const drift = still ? 0 : time * .07;
      bits[r].forEach((b, i) => {
        const sway = Math.sin(time * .5 * b.v + b.a), turn = time * .12 * (b.v - .9);
        if (g < 1) {                  // drifting in rows, then pulled into the neck
          const t = clamp(g * 1.6 - b.late * .6), e = t * t * (3 - 2 * t);
          const hx = mod(b.x + dir * (f * 5 + drift), SPAN) - SPAN / 2, hy = rowY + b.y + sway * .04;
          const ang = b.a + e * 9, rad = mix(2.6, .02, e), near = ramp(t, 0, .55);
          dummy.position.set(mix(hx, Math.cos(ang) * rad, near), mix(hy, mix(2.6, .95, e), near), mix(b.z, Math.sin(ang) * rad * .7, near));
          dummy.scale.setScalar(Math.max(.001, b.s * (1 - ramp(t, .72, 1))));
          dummy.rotation.set(b.rx + sway * .25, b.ry + Math.sin(f * 9 + b.a) * .5, b.rz + turn + e * 5);
        } else if (k < .99) {         // a few pieces of the chosen scent hang around the line-up
          const side = i % 2 ? 1 : -1, n = i >> 1, show = i < 12 && i % 4 < 2;
          dummy.position.set(side * vw * (.2 + .36 * ((n * .37 + .1) % 1)), (2.15 - n * .5) + (1 - idle) * .8 + sway * .12 + k * 3, n % 4 === 0 ? 1.7 : -1.6 - n * .12);
          dummy.scale.setScalar(show ? b.s * mix(.6, n % 4 === 0 ? 1.25 : 1, idle) : .001);
          dummy.rotation.set(b.rx + sway * .3, b.ry, b.rz + turn);
        } else {                      // circling the bottle at the end
          const ang = b.a + q * 9 + time * .12, rad = (narrow ? 1.15 : 1.9) + b.z * .2 + (1 - orbit) * 3;
          dummy.position.set(Math.cos(ang) * rad, (narrow ? .7 : 0) + b.y * 6 + Math.sin(ang) * .5, Math.sin(ang) * rad * .8);
          dummy.scale.setScalar(Math.max(.001, i % 3 ? b.s * orbit * .85 : .001));
          dummy.rotation.set(b.rx + sway * .3, b.ry, b.rz + turn);
        }
        dummy.updateMatrix(); m.back.setMatrixAt(i, dummy.matrix);
      });
      m.back.instanceMatrix.needsUpdate = true;
    });
    renderer.render(scene, cam);
  }
  // one bottle alone, used by tools/render-bottles.mjs for the shop pictures
  async function portrait(i) {
    await make.ready();
    rows.forEach(m => m.all.forEach(x => { x.visible = false; })); shadows.flat().forEach(m => { m.visible = false; });
    bottles.forEach((b, j) => { const k = 5.9 / 3.1; b.visible = i === j; b.position.set(0, -2.95 + 1.1 * k, 0); b.scale.setScalar(k); b.rotation.set(0, 0, 0); b.userData.pose(0, 1, 1); });
    await new Promise(r => setTimeout(r, 400));
    renderer.render(scene, cam);
    return canvas.toDataURL('image/webp', .94);
  }
  return { resize, frame, portrait, spacing: () => spacing() / vw };
}
