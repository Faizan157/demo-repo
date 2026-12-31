"""Path-traced bottle studio (Blender/Cycles, `pip install bpy==4.2.0 pillow` on Python 3.11).

Each picture is rendered as two layers that the site recombines live:
  K  light reflected off the bottle in the studio
  T  how much of the page behind it passes through, per colour channel
so real glass and tinted liquid work on any page colour.

  python studio.py OUT shape:kind:colour:degrees ...     kind = empty | full | cap | whole
"""
import sys, math, os
import bpy, numpy as np
from mathutils import Vector
from PIL import Image

W, H, CY, DIST = 2.4, 3.4, .35, 12          # world window the picture covers
PX = int(os.environ.get('PX', 960)); SPP = int(os.environ.get('SPP', 160))
D = bpy.data

def lin(h): return [((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]

def mat(name, **kw):
    m = D.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m

def add(name, verts, faces, m, smooth=True):
    me = D.meshes.new(name); me.from_pydata(verts, [], faces); me.validate()
    o = D.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o

def rounded(pts, r=.02, n=6):
    """round the corners of a lathe profile"""
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        rr = b[2] if len(b) > 2 else r
        A, B, C = (Vector(p[:2]) for p in (a, b, c))
        u, v = A - B, C - B
        k = min(rr, u.length * .48, v.length * .48)
        p, q = B + u.normalized() * k, B + v.normalized() * k
        for i in range(n + 1):
            t = i / n; out.append(tuple(p * (1 - t) ** 2 + B * 2 * t * (1 - t) + q * t * t))
    return out + [pts[-1]]

def lathe(name, pts, m, seg=160, r=.02):
    prof = rounded([tuple(p) for p in pts], r); vs, fs = [], []
    for x, y in (p[:2] for p in prof):
        for i in range(seg):
            a = 2 * math.pi * i / seg; vs.append((max(x, 1e-4) * math.cos(a), max(x, 1e-4) * math.sin(a), y))
    for j in range(len(prof) - 1):
        for i in range(seg):
            k = (i + 1) % seg; fs.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    o = add(name, vs, fs, m); fix(o); return o

def fix(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=3e-4); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()

def block(name, w, d, z0, z1, m, bev=.03, seg=6, taper=1):
    x, y = w / 2, d / 2; t = taper
    vs = [(-x*t, -y*t, z0), (x*t, -y*t, z0), (x*t, y*t, z0), (-x*t, y*t, z0), (-x, -y, z1), (x, -y, z1), (x, y, z1), (-x, y, z1)]
    o = add(name, vs, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, False)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.harden_normals = True
    for p in o.data.polygons: p.use_smooth = True
    return o

def flip(o):
    o.data.flip_normals(); return o

def build(shape, kind, colour):
    glass = mat('glass', Base_Color=(1, 1, 1, 1), Roughness=0, IOR=1.5, Transmission_Weight=1)
    gold = mat('gold', Base_Color=(.9, .56, .2, 1), Metallic=1, Roughness=.17)
    wine = mat('wine', Base_Color=(.035, .004, .005, 1), Roughness=.17, Specular_IOR_Level=.35)
    tube = mat('tube', Base_Color=(1, 1, 1, 1), Roughness=.02, IOR=1.4, Transmission_Weight=1)
    juice = mat('juice', Base_Color=(1, 1, 1, 1), Roughness=0, IOR=1.36, Transmission_Weight=1)
    if colour:
        nt = juice.node_tree; v = nt.nodes.new('ShaderNodeVolumeAbsorption')
        v.inputs['Color'].default_value = (*lin(colour), 1); v.inputs['Density'].default_value = 1.9
        nt.links.new(v.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
    body, cap, objs = kind != 'cap', kind in ('cap', 'whole'), []
    wet = kind in ('full', 'whole')
    if shape in ('tower', 'flask'):
        R, top, floor, neck, fill, wall = (.55, 1.1, -.86, .22, .84, .055) if shape == 'tower' else (.72, .96, -.8, .25, .7, .062)
        if body:
            r = R - wall
            lathe('outer', [(0, -1.1), (R, -1.1, .07), (R, top - .02, .1), (neck + .03, top + .015, .03), (neck, top + .1), (neck - .05, top + .1), (neck - .05, top - .04, .03), (r, top - .1, .09), (r, floor, .13), (0, floor - .02)], glass)
            if wet:   # overlaps the wall a hair, so there is no false air gap
                q = r + .004
                lathe('juice', [(0, fill), (q - .02, fill, .005), (q, fill + .012, .005), (q, floor - .004, .13), (0, floor - .024)], juice)
            lathe('pump', [(0, top - .16), (.075, top - .16), (.075, top + .1), (0, top + .1)], gold)
            lathe('tube', [(.024, top - .15), (.024, floor + .06), (0, floor + .06)], tube, 32, .001)
            if shape == 'tower': lathe('neck', [(0, 1.1), (.262, 1.1, .012), (.262, 1.36, .012), (0, 1.36)], gold)
            else: lathe('neck', [(0, .965), (.31, .965, .012), (.31, 1.05, .012), (0, 1.05)], gold)
        if cap and shape == 'tower':
            lathe('cap', [(0, 1.25), (.27, 1.25, .01), (.27, 1.352, .008), (.255, 1.36, .006), (.255, 1.375, .006), (.30, 1.385, .02), (.385, 1.47, .07), (.415, 1.6, .03), (.415, 1.655, .008), (.40, 1.665, .005), (.40, 1.68, .005), (.43, 1.69, .012), (.43, 1.765, .014), (.405, 1.775, .008), (.395, 1.85, .035), (.33, 1.868, .01), (.32, 1.86, .006), (0, 1.86)], gold)
        if cap and shape == 'flask':
            lathe('cap', [(0, 1.0), (.41, 1.0, .015), (.42, 1.86, .025), (0, 1.866)], wine)
    else:
        if body:
            block('outer', 1.86, .74, -1.1, .62, glass, .035, taper=.96)
            if wet: 
                block('juice', 1.62, .5, -.86, .34, juice, .05, taper=.965)
                flip(block('air', 1.62, .5, .345, .5, glass, .03))
            else: flip(block('cavity', 1.62, .5, -.86, .5, glass, .05, taper=.965))
            lathe('pump', [(0, .36), (.075, .36), (.075, .62), (0, .62)], gold)
            lathe('tube', [(.024, .4), (.024, -.8), (0, -.8)], tube, 32, .001)
            lathe('neck', [(0, .61), (.27, .61, .01), (.27, 1.0, .01), (0, 1.0)], gold)
        if cap: block('cap', .98, .56, .92, 1.42, gold, .022)

def light(name, w, h, loc, power, col=(1, 1, 1)):
    l = D.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = h; l.energy = power; l.color = col
    o = D.objects.new(name, l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((0, 0, .3)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def render(path):
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True)
    im = D.images.load(path); a = np.array(im.pixels[:], np.float32).reshape(s.render.resolution_y, s.render.resolution_x, 4)[::-1]
    D.images.remove(im); os.remove(path); return a

def enc(x): x = np.clip(x, 0, 1); return np.where(x < .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def save(a, p):
    n = a.shape[1] // 2; a[:, :n][a[:, :n] < .003] = 0; a[:, n:][a[:, n:] > .985] = 1   # clean paper outside the bottle
    Image.fromarray((enc(a) * 255 + .5).astype(np.uint8)).save(p, quality=95, method=6)

def shoot(out, shape, kind, colour, deg):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; r = s.render
    build(shape, kind, colour)
    for o in list(s.objects): o.rotation_euler[2] = math.radians(float(deg))
    c = D.cameras.new('c'); co = D.objects.new('c', c); s.collection.objects.link(co); s.camera = co
    co.location = (0, -DIST, CY); co.rotation_euler = (math.pi / 2, 0, 0)
    c.sensor_fit = 'VERTICAL'; c.angle = 2 * math.atan(H / 2 / DIST)
    r.engine = 'CYCLES'; r.resolution_x = PX; r.resolution_y = round(PX * H / W); r.film_transparent = kind == 'cap'
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'
    y = s.cycles; y.samples = SPP; y.use_denoising = True; y.max_bounces = 24; y.transmission_bounces = 24; y.glossy_bounces = 10; y.sample_clamp_indirect = 6
    y.caustics_refractive = y.caustics_reflective = False; y.pixel_filter_type = 'BLACKMAN_HARRIS'
    s.view_settings.view_transform = 'Standard'
    w = D.worlds.new('w'); s.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    # T: only the page behind the bottle glows
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeMapRange')
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Y'], rp.inputs['Value'])
    rp.inputs['From Min'].default_value = .25; rp.inputs['From Max'].default_value = .5
    link = nt.links.new(rp.outputs[0], bg.inputs['Strength']); bg.inputs['Color'].default_value = (1, 1, 1, 1)
    tag = '-'.join([shape, kind] + ([colour[1:]] if colour else []) + ([f'{int(float(deg)):03d}'] if kind == 'whole' else []))
    if kind != 'cap': T = render('/tmp/%d.exr' % os.getpid())[..., :3]
    # K: the studio. Tall strips for clean vertical highlights, dark in between
    nt.links.remove(link); bg.inputs['Strength'].default_value = 0
    light('left', .8, 6.5, (-5.2, -3.2, 1), 210); light('right', .4, 6.5, (5.2, -1.6, 1), 130, (1, .94, .86))
    light('top', 5, 2.5, (0, -1.5, 6), 190); light('rimL', .5, 6, (-4, 4.5, 1), 150); light('rimR', .5, 6, (4, 4.5, 1), 150)
    # broad warm panels only the metal can see: they give gold its gradient without fogging the glass
    solid = D.collections.new('solid')
    for o in s.objects:
        if o.type == 'MESH' and o.data.materials[0].name == 'gold': solid.objects.link(o)
    flat = .28 if shape == 'square' else 1   # flat gold faces mirror a whole panel at once
    for l in (light('panelL', 6, 9, (-5, -9, 2.5), 620 * flat, (1, .95, .88)), light('panelR', 3, 9, (7, -7, 3), 260 * flat, (1, .9, .78)), light('floor', 12, 5, (0, -6, -6), 420, (1, .8, .6)), light('panelF', 20, 3.2, (0, -13, 3.6), 250, (1, .95, .88))):
        l.light_linking.receiver_collection = solid
    a = render('/tmp/%d.exr' % os.getpid()); K = a[..., :3]
    K = np.where(K > .7, .7 + .3 * (1 - np.exp(-(K - .7) / .3)), K)
    p = os.path.join(out, tag)
    if kind == 'cap':
        al = np.clip(a[..., 3:], 0, 1); im = np.concatenate([enc(np.clip(K / np.maximum(al, 1e-4), 0, 1)), al], 2)
        Image.fromarray((im * 255 + .5).astype(np.uint8)).save(p + '.webp', quality=92, method=6)
    else: save(np.concatenate([K, T], 1), p + '.webp')   # K left, T right
    print('done', tag, flush=True)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for job in sys.argv[2:]:
        shape, kind, colour, deg = (job.split(':') + ['', '0'])[:4]; shoot(out, shape, kind, colour, deg or 0)
