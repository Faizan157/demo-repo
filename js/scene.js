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

/* ---------- bottles: the three shapes in the range ---------- */
const V = (...p) => p.map(q => new T.Vector2(...q));
const lathe = pts => new T.LatheGeometry(V(...pts), 72);
function box(w, h, d, r, y) {        // rounded block standing on y
  const s = new T.Shape(), a = w / 2 - r;
  s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - 2 * r); s.lineTo(-a, h - 2 * r); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 5 });
  g.translate(0, y + r, -(d - 2 * r) / 2);
  return toCreasedNormals(g, .7);
}
// a printed sheet, bent around a cylinder of radius r (or flat when r = 0)
const sheet = (r, w, h, y) => (r ? new T.CylinderGeometry(r, r, h, 40, 1, true, -w / r / 2, w / r) : new T.PlaneGeometry(w, h)).translate(0, y, 0);

const BASE = -1.1;
const SHAPES = {
  tower: () => ({
    glass: lathe([[0, BASE], [.5, BASE], [.55, BASE + .05], [.55, 1.03], [.5, 1.1], [.22, 1.12]]),
    fill: lathe([[0, -.88], [.44, -.88], [.48, -.83], [.48, .9], [.44, .96], [0, .96]]),
    neck: lathe([[0, 1.1], [.26, 1.1], [.27, 1.13], [.27, 1.32], [0, 1.32]]),
    cap: lathe([[0, 1.24], [.25, 1.24], [.27, 1.27], [.27, 1.36], [.3, 1.38], [.38, 1.46], [.42, 1.6], [.42, 1.7], [.44, 1.71], [.44, 1.77], [.41, 1.79], [.4, 1.84], [.34, 1.87], [0, 1.88]]),
    capKind: 'gold', r: .555, print: [.86, 1.6, .06], level: [-.9, 1], tall: 2.98 }),
  flask: () => ({
    glass: lathe([[0, BASE], [.66, BASE], [.72, BASE + .06], [.72, .84], [.66, .93], [.24, .96]]),
    fill: lathe([[0, -.82], [.58, -.82], [.63, -.77], [.63, .7], [.58, .78], [0, .78]]),
    neck: lathe([[0, .93], [.3, .93], [.3, 1.04], [0, 1.04]]),
    cap: lathe([[0, .98], [.4, .98], [.42, 1], [.42, 1.82], [.4, 1.85], [0, 1.86]]),
    capKind: 'wine', r: .725, print: [1.08, 1.42, .03], level: [-.84, .82], tall: 2.96 }),
  square: () => ({
    glass: box(1.86, 1.72, .72, .07, BASE), fill: box(1.62, 1.36, .5, .05, -.9),
    neck: lathe([[0, .6], [.27, .6], [.27, 1.02], [0, 1.02]]), cap: box(.96, .46, .56, .035, .94),
    capKind: 'gold', r: 0, z: .368, print: [1.4, 1.3, -.2], level: [-.92, .5], tall: 2.5 }),
};

const logo = new Path2D(LOGO);
function printTexture(s, w, h, back) {
  const W = 768, H = Math.round(W * h / w), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = W; c.height = H; x.fillStyle = '#1c0f0a'; x.textAlign = 'center';
  const put = (t, y, size, font, weight = 500, sp = 0) => { x.letterSpacing = sp + 'px'; x.font = `${weight} ${size}px ${font}`;
    const k = Math.min(1, W * .94 / x.measureText(t).width); x.font = `${weight} ${size * k}px ${font}`; x.fillText(t, W / 2, y); };
  if (!back) {
    const k = W * .86 / 932; x.save(); x.translate(W * .07, H * .13); x.scale(k, k); x.fill(logo, 'evenodd'); x.restore();
    const y = H * .13 + 155 * k + 58;
    put('PERFUME MADE POETRY', y, 31, 'Jost', 600, 5);
    x.fillRect(W * .07, y - 13, 60, 4); x.fillRect(W * .93 - 60, y - 13, 60, 4);
    put(s.name, H * .62, 72, 'Cormorant', 700);
    put('EXTRAIT DE PARFUM', H * .88, 34, 'Jost', 600, 3); put('100 ml', H * .88 + 42, 30, 'Jost', 600);
  } else {
    put(s.name, H * .16, 86, 'Cormorant', 700);
    ['Opening', 'Heart', 'Base'].forEach((k, i) => {
      const y = H * (.34 + i * .22);
      x.fillRect(W * .1, y - 62, W * .8, 3);
      put(k, y, 58, 'Cormorant', 700); put(s.notes[i].join(', '), y + 58, 46, 'Jost', 500);
    });
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function bottleFactory() {
  const cache = {}, gold = new T.MeshStandardMaterial({ color: '#e2b562', metalness: 1, roughness: .2 });
  const wine = new T.MeshPhysicalMaterial({ color: '#3d0c0d', roughness: .3, clearcoat: 1, clearcoatRoughness: .12 });
  return s => {
    const k = cache[s.shape] ||= SHAPES[s.shape](), g = new T.Group();
    const liquid = new T.MeshPhysicalMaterial({ color: s.liquid, emissive: s.liquid, emissiveIntensity: .34, roughness: .25, side: T.DoubleSide, envMapIntensity: .45 });
    const glass = new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, transparent: true, opacity: .05, depthWrite: false, envMapIntensity: 1 });
    glass.onBeforeCompile = sh => {  // keep highlights solid while the pane stays clear
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
        `float lum = dot(outgoingLight, vec3(.3,.59,.11));
         float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5);
         diffuseColor.a = clamp(opacity + max(0., lum - .25) * .3 + rim * .45, 0., .92);
         #include <opaque_fragment>`);
    };
    const outer = new T.Mesh(k.glass, glass); outer.renderOrder = 3;
    const print = back => {
      const [w, h, y] = k.print;
      const m = new T.Mesh(sheet(k.r, w, h, y), new T.MeshBasicMaterial({ map: printTexture(s, w, h, back), transparent: true, depthWrite: false }));
      if (!k.r) m.position.z = back ? -k.z : k.z;
      if (back) m.rotation.y = Math.PI;
      m.renderOrder = 4; return m;
    };
    const cap = new T.Mesh(k.cap, k.capKind === 'gold' ? gold : wine);
    g.add(new T.Mesh(k.fill, liquid), outer, print(false), print(true), new T.Mesh(k.neck, gold), cap);
    g.userData = { liquid, cap, level: k.level, tall: k.tall };
    return g;
  };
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
  renderer.localClippingEnabled = true;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);
  cam.position.z = 12;
  scene.environment = studio(renderer);
  const key = new T.DirectionalLight('#fff1e4', 1.6); key.position.set(-4, 5, 6); scene.add(key);

  const make = bottleFactory(), bottles = SCENTS.map(make);
  bottles.forEach(b => scene.add(b));

  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), sg = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, 'rgba(20,20,10,.5)'); sg.addColorStop(1, 'rgba(20,20,10,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shTex = new T.CanvasTexture(sc);
  const shadows = bottles.map(() => {
    const m = new T.Mesh(new T.PlaneGeometry(2.6, .5), new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    m.renderOrder = -1; scene.add(m); return m;
  });

  const rawMat = [.45, .75, .5, .5, .5].map(r => new T.MeshStandardMaterial({ vertexColors: true, roughness: r, side: T.DoubleSide }));
  const rows = rawGeos().map((g, r) => { const m = new T.InstancedMesh(g, rawMat[r], PER_ROW * 2); m.frustumCulled = false; scene.add(m); return m; });
  const bits = rows.map(() => Array.from({ length: PER_ROW * 2 }, (_, i) => ({
    x: Math.floor(i / 2) * STEP + (i % 2) * STEP / 2 + rnd() * .22, y: (rnd() - .5) * .42, z: (rnd() - .5) * 1.5,
    rx: rnd() * 6.3, ry: rnd() * 6.3, rz: rnd() * 6.3, s: .72 + rnd() * .5, late: rnd(), a: rnd() * 6.3, v: .4 + rnd() })));

  const plane = new T.Plane(new T.Vector3(0, -1, 0), 0), dummy = new T.Object3D();
  let vw = 1, vh = 1;                 // world units visible at z = 0
  function resize(w, h, dpr) {
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    vh = 2 * 12 * Math.tan(Math.PI / 12); vw = vh * cam.aspect;
  }
  const spacing = () => clamp(vw * .19, 1.02, 1.95);

  /* f: film 0..1, k: line-up -> close look 0..1, q: close look 0..1, cur: carousel position */
  function frame({ f, k, q, cur, time }) {
    const narrow = vw < 5, gather = f => ramp(f, .16, .5);
    const active = mod(Math.round(cur), N), rise = ramp(f, .16, .36), level = ramp(f, .36, .64), capT = ramp(f, .62, .76);
    const spread = ramp(f, .8, .97);

    bottles.forEach((b, i) => {
      const d = wrap(i - cur), ad = Math.abs(d), on = i === active;
      // line-up pose
      const lx = d * spacing(), ls = (narrow ? .8 : .98) - Math.min(ad, 1) * .24 - Math.max(0, ad - 1) * .1;
      const edge = 1 - ramp(ad, 2.15, 2.5), ly = .5 - ls * .1 + ad * .05;
      // film pose
      const fy = mix(-6, narrow ? -.1 : -.45, rise), fs = narrow ? 1 : 1.4;
      let x = mix(0, lx, spread), y = mix(fy, ly, spread), z = mix(0, -ad * .9, spread), s = mix(fs, ls, spread) * mix(1, edge, spread);
      let ry = mix(capT * Math.PI * 2, Math.PI * 2 - d * .3, spread), rz = 0;
      if (!on) s *= ramp(f, .8, .88);
      if (k > 0) {                    // close look
        const turn = [0, 1, 2, 3.0].map(v => v * Math.PI);
        const c = clamp(q * 4 - .5, 0, 3), n = Math.floor(c), t = ramp(c - n, .2, .8);
        const spin = mix(turn[n], turn[Math.min(3, n + 1)], t) + ramp(q, .84, .96) * Math.PI;
        if (on) {
          x = mix(x, 0, k); y = mix(y, narrow ? .5 : -.5, k); z = mix(z, 0, k); s = mix(s, narrow ? 1.02 : 1.42, k);
          ry += k * (-.24) + spin; rz = -.13 * k + Math.sin(k * Math.PI) * .25;
        } else { y += k * 5 * (1 + ad * .3); s *= 1 - ramp(k, .5, 1); }
      }
      const bob = still ? 0 : Math.sin(time * 1.1 + i) * .035 * Math.max(k, on ? spread : 0);
      b.visible = s > .01;
      b.position.set(x, y + bob, z); b.scale.setScalar(Math.max(s, .001)); b.rotation.set(0, ry, rz);
      const u = b.userData, filling = on && level < 1;
      u.liquid.clippingPlanes = filling ? [plane] : null;
      if (filling) plane.constant = y + bob + mix(...u.level, level) * s;
      u.cap.position.y = on ? (1 - capT) * 3 : 0;
      u.cap.visible = !on || capT > 0;
      const sh = shadows[i];
      sh.material.opacity = spread * (1 - ramp(k, 0, .4)) * edge;
      sh.visible = sh.material.opacity > .01;
      sh.position.set(x, y - 1.12 * s, z - .1); sh.scale.setScalar(Math.max(s, .001));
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
  function portrait(i) {
    rows.forEach(m => m.visible = false); shadows.forEach(m => m.visible = false);
    bottles.forEach((b, j) => { b.visible = i === j; const k = 5.9 / 3.1; b.position.set(0, -2.95 - BASE * k, 0); b.scale.setScalar(k); b.rotation.set(0, -.16, 0); b.userData.cap.position.y = 0; });
    renderer.render(scene, cam);
    return canvas.toDataURL('image/webp', .9);
  }
  return { resize, frame, portrait, spacing: () => spacing() / vw };
}
