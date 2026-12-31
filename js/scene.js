// The 3D journey: raw materials -> filled bottle -> line-up -> close look.
// Every pose is a pure function of scroll, so it runs backwards just as well.
import * as T from '../vendor/three.module.min.js';
import { toCreasedNormals, mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { SCENTS, LOGO } from './data.js';

const N = SCENTS.length, PER_ROW = 26, STEP = .64, SPAN = PER_ROW * STEP;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (v, m) => ((v % m) + m) % m;
export const wrap = d => mod(d + N / 2, N) - N / 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- light ---------- */
function studio(renderer) {
  const s = new T.Scene();
  s.background = new T.Color('#2a2c26');
  const box = (color, power, w, h, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box('#fff4ea', 9, 3, 9, -7, 2, 4);
  box('#ffd6de', 6, 1.4, 9, 7, 1, 3);
  box('#ffffff', 7, 9, 3, 0, 8, 1);
  box('#ffb08a', 3, 8, 3, 0, -7, 3);
  box('#ffffff', 3, 5, 5, 0, 1, -8);
  const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, .03).texture;
  p.dispose();
  return t;
}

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

/* ---------- raw materials ---------- */
function petalGeo(w, h, curl) {
  const g = new T.PlaneGeometry(w, h, 8, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / h + .5, u = p.getX(i) / w * 2;
    const x = u * w / 2 * Math.pow(Math.sin(Math.PI * (.1 + .78 * v)), .7);
    p.setXYZ(i, x, p.getY(i) - Math.abs(u) * h * .06 * v, curl * (u * u * .7 + (v - .4) ** 2 * 1.6));
  }
  g.computeVertexNormals(); return g;
}
function paint(g, a, b) {            // vertical two-tone, baked to vertex colours
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, p = g.attributes.position, c = new Float32Array(p.count * 3), A = new T.Color(a), B = new T.Color(b), k = new T.Color();
  for (let i = 0; i < p.count; i++) k.lerpColors(A, B, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(c, i * 3);
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
function flower(a, b, heart, w, l) {
  const parts = [];
  for (let i = 0; i < 5; i++) parts.push(paint(petalGeo(w, l, .1), a, b).translate(0, l * .52, 0).rotateZ(i * Math.PI * .4));
  parts.push(paint(new T.SphereGeometry(.05, 10, 8), heart, heart));
  return mergeGeometries(parts);
}
function slice() {                   // bergamot, cut across
  const parts = [paint(new T.CylinderGeometry(.27, .27, .06, 32), '#3f8f2a', '#5cad35').rotateX(Math.PI / 2)];
  for (const side of [1, -1]) {
    parts.push(paint(new T.CircleGeometry(.245, 32), '#f7fbd8', '#f7fbd8').rotateY(side < 0 ? Math.PI : 0).translate(0, 0, .032 * side));
    for (let i = 0; i < 8; i++) parts.push(paint(new T.CircleGeometry(.2, 6, i * Math.PI / 4 + .07, Math.PI / 4 - .14), '#a9d83c', '#c9ea62').rotateY(side < 0 ? Math.PI : 0).translate(0, 0, .036 * side));
  }
  return mergeGeometries(parts);
}
function rawGeos() {
  const chip = new T.BoxGeometry(.2, .52, .13, 2, 5, 2), p = chip.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const n = Math.sin(p.getX(i) * 31 + p.getY(i) * 17) * .035;
    p.setXYZ(i, p.getX(i) * (1 + p.getY(i) * .6) + n, p.getY(i) + n, p.getZ(i) + n * .7);
  }
  const thread = i => paint(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(i * .05, -.3, 0), new T.Vector3(i * .09 + .05, -.08, .04), new T.Vector3(i * .02 - .04, .14, 0), new T.Vector3(i * .13, .33, .05)]), 16, .017, 6), '#ff9a1a', '#c41205');
  return [
    paint(petalGeo(.5, .54, .34), '#f0506f', '#a80a2c'),
    paint(toCreasedNormals(chip, .5), '#4a1f0c', '#a65a2a'),
    mergeGeometries([thread(-1), thread(0), thread(1)]),
    flower('#ffc4d3', '#fffaf5', '#e9b63e', .27, .3),
    slice(),
  ];
}

/* ---------- stage ---------- */
export function createStage(canvas, { still = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: still });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);
  cam.position.z = 12;
  scene.environment = studio(renderer);
  const key = new T.DirectionalLight('#fff1e4', 1.6); key.position.set(-4, 5, 6); scene.add(key);

  const make = bottleFactory(), bottles = SCENTS.map(make);
  bottles.forEach(b => scene.add(b));

  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), sg = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, 'rgba(255,255,255,.9)'); sg.addColorStop(.35, 'rgba(255,255,255,.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shTex = new T.CanvasTexture(sc);
  const pool = (color, w, h, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: shTex, color, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = order; scene.add(m); return m; };
  const shadows = SCENTS.map(s => { const w = SHAPES[s.shape].inner; return [pool('#1a0f08', w * 3.4, .3, -2), pool(s.liquid, w * 4.6, .5, -1)]; });

  const rawMat = [.45, .75, .5, .5, .5].map(r => new T.MeshStandardMaterial({ vertexColors: true, roughness: r, side: T.DoubleSide }));
  const rows = rawGeos().map((g, r) => { const m = new T.InstancedMesh(g, rawMat[r], PER_ROW * 2); m.frustumCulled = false; scene.add(m); return m; });
  const bits = rows.map(() => Array.from({ length: PER_ROW * 2 }, (_, i) => ({
    x: Math.floor(i / 2) * STEP + (i % 2) * STEP / 2 + rnd() * .22, y: (rnd() - .5) * .42, z: (rnd() - .5) * 1.5,
    rx: rnd() * 6.3, ry: rnd() * 6.3, rz: rnd() * 6.3, s: .72 + rnd() * .5, late: rnd(), a: rnd() * 6.3, v: .4 + rnd() })));

  const dummy = new T.Object3D();
  let vw = 1, vh = 1;                 // world units visible at z = 0
  function resize(w, h, dpr) {
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    vh = 2 * 12 * Math.tan(Math.PI / 12); vw = vh * cam.aspect;
  }
  const spacing = () => clamp(vw * .19, 1.12, 1.95);

  /* f: film 0..1, k: line-up -> close look 0..1, q: close look 0..1, cur: carousel position */
  function frame({ f, k, q, cur, time }) {
    const narrow = vw < 5, gather = f => ramp(f, .16, .5);
    const active = mod(Math.round(cur), N), rise = ramp(f, .16, .36), level = ramp(f, .36, .64), capT = ramp(f, .62, .74);
    const spread = ramp(f, .8, .97);

    bottles.forEach((b, i) => {
      const d = wrap(i - cur), ad = Math.abs(d), on = i === active;
      // line-up pose
      const lx = d * spacing(), ls = (narrow ? .8 : .98) - Math.min(ad, 1) * .24 - Math.max(0, ad - 1) * .1;
      const edge = 1 - ramp(ad, 2.15, 2.5), ly = .5 - ls * .1 + ad * .05;
      // film pose
      const fy = mix(-6, narrow ? -.1 : -.45, rise), fs = narrow ? 1 : 1.4;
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
      const o = spread * (1 - ramp(k, 0, .4)) * edge * (b.userData.ready ? 1 : 0);
      shadows[i].forEach((m, j) => {
        m.visible = o > .01; m.material.opacity = o * (j ? .55 : .6);
        m.position.set(x, y - (j ? 1.16 : 1.1) * s, z - .1 - j * .05); m.scale.setScalar(Math.max(s, .001));
      });
    });

    const g = gather(f), orbit = ramp(q, .72, .86) * (k > .99 ? 1 : 0);
    rows.forEach((m, r) => {
      const rowY = (narrow ? 2.05 : 2.2) - r * (narrow ? .72 : .78), dir = r % 2 ? -1 : 1;
      m.visible = g < 1 || (orbit > 0 && r === active);
      if (!m.visible) return;
      const drift = still ? 0 : time * .06;
      bits[r].forEach((b, i) => {
        const spinT = time * .25 * b.v;
        if (g < 1) {
          const t = clamp(g * 1.6 - b.late * .6), e = t * t * (3 - 2 * t);
          const hx = mod(b.x + dir * (f * 7 + drift), SPAN) - SPAN / 2, hy = rowY + b.y;
          const ang = b.a + e * 9, rad = mix(2.6, .02, e), near = ramp(t, 0, .55);
          dummy.position.set(mix(hx, Math.cos(ang) * rad, near), mix(hy, mix(2.6, .95, e), near), mix(b.z, Math.sin(ang) * rad * .7, near));
          dummy.scale.setScalar(Math.max(.001, b.s * (1 - ramp(t, .72, 1))));
          dummy.rotation.set(b.rx + spinT + e * 5, b.ry + f * 6, b.rz + spinT * .6);
        } else {
          const ang = b.a + q * 9 + time * .12, rad = (narrow ? 1.15 : 1.9) + b.z * .35 + (1 - orbit) * 3;
          dummy.position.set(Math.cos(ang) * rad, (narrow ? .7 : 0) + b.y * 5 + Math.sin(ang) * .5, Math.sin(ang) * rad * .8);
          dummy.scale.setScalar(Math.max(.001, i % 3 ? b.s * orbit * .85 : .001));
          dummy.rotation.set(b.rx + spinT, b.ry + spinT, b.rz);
        }
        dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    });
    renderer.render(scene, cam);
  }
  // one bottle alone, used by tools/render-bottles.mjs for the shop pictures
  async function portrait(i) {
    await make.ready();
    rows.forEach(m => { m.visible = false; }); shadows.flat().forEach(m => { m.visible = false; });
    bottles.forEach((b, j) => { const k = 5.9 / 3.1; b.visible = i === j; b.position.set(0, -2.95 + 1.1 * k, 0); b.scale.setScalar(k); b.rotation.set(0, 0, 0); b.userData.pose(0, 1, 1); });
    await new Promise(r => setTimeout(r, 400));
    renderer.render(scene, cam);
    return canvas.toDataURL('image/webp', .94);
  }
  return { resize, frame, portrait, spacing: () => spacing() / vw };
}
