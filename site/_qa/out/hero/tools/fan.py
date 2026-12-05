# 새 장면에서 TUK_PPT 첫 화면 '펼쳐지는 덱'을 Cycles로 렌더. 사용자의 기존 파일은 건드리지 않는다(--factory-startup, 저장 안 함).
import bpy, math, sys, os
from mathutils import Euler, Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
FACES, OUT = argv[0], argv[1]
FRAMES = [float(x) for x in argv[2].split(',')]   # 펼침 정도 u 목록
W, H, SPP = int(argv[3]), int(argv[4]), int(argv[5])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('gpu?', e)
sc.cycles.samples = SPP; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = True
VT = os.environ.get('VT', 'AgX'); sc.view_settings.view_transform = VT; sc.view_settings.look = 'None'; sc.view_settings.exposure = float(os.environ.get('EXP', '0.6'))
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
# 세계: 흰 방(은은한 바운스)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.5

def srgb(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1,)
def mat_body(name, col, rough=0.3):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = col; p.inputs['Roughness'].default_value = rough
    for k, v in (('Coat Weight', 1.0), ('Coat Roughness', 0.08)):
        if k in p.inputs: p.inputs[k].default_value = v
    return m
def mat_face(path):
    m = bpy.data.materials.new(os.path.basename(path)); m.use_nodes = True
    nt = m.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(path); tx.interpolation = 'Cubic'
    nt.links.new(tx.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.62
    if 'Specular IOR Level' in p.inputs: p.inputs['Specular IOR Level'].default_value = 0.25
    if 'Coat Weight' in p.inputs: p.inputs['Coat Weight'].default_value = 0.0
    return m
WHITE = mat_body('white', srgb('#F7F8FA'), 0.28)
GREEN = mat_body('green', srgb('#1B8A4E'), 0.3)
N, ACC = 15, 9
PW, PH, PT = 1.6, 0.9, 0.075
faces = sorted(f for f in os.listdir(FACES) if f.endswith('.png'))
# three.js 좌표(y 위)로 만들고 루트를 x축 +90° 돌려 Blender(z 위)로 옮긴다
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)
root.rotation_euler = (math.pi / 2, 0, 0)
grp = bpy.data.objects.new('grp', None); sc.collection.objects.link(grp); grp.parent = root
grp.location = tuple(float(x) for x in os.environ.get("GL", "1.3,-1.95,0").split(",")); grp.scale = (float(os.environ.get("GS", "1.85")),) * 3; grp.rotation_mode = 'ZYX'; grp.rotation_euler = (-0.5, -0.62, 0)
holders = []
for i in range(N):
    h = bpy.data.objects.new(f'h{i}', None); sc.collection.objects.link(h); h.parent = grp; h.rotation_mode = 'ZYX'
    bpy.ops.mesh.primitive_cube_add(size=1); b = bpy.context.object; b.name = f'plate{i}'
    b.scale = (PW, PH, PT); bpy.ops.object.transform_apply(scale=True)
    bv = b.modifiers.new('bv', 'BEVEL'); bv.width = 0.03; bv.segments = 5; bv.limit_method = 'NONE'
    b.data.materials.append(GREEN if i == ACC else WHITE)
    for poly in b.data.polygons: poly.use_smooth = True
    b.parent = h; b.location = (PW / 2, 0, 0)
    bpy.ops.mesh.primitive_plane_add(size=1); f = bpy.context.object; f.name = f'face{i}'
    f.scale = (PW - 0.035, PH - 0.035, 1); bpy.ops.object.transform_apply(scale=True)
    f.data.materials.append(mat_face(os.path.join(FACES, faces[i])))
    f.parent = h; f.location = (PW / 2, 0, PT / 2 + 0.002)
    holders.append(h)
def pose(u, s=0.0):
    for i, h in enumerate(holders):
        t = i / (N - 1)
        a = (1.62 - t * 1.78) * u - 0.16 * (1 - u)
        h.location = (0, 0, i * 0.11); h.rotation_euler = (0, 0.02 * i, a)
# 카메라: three (0,0,9) fov 30(세로) → Blender (0,-9,0)
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -9, 0); cam.rotation_euler = (math.pi / 2, 0, 0)
cam_d.sensor_fit = 'VERTICAL'; cam_d.angle_y = math.radians(30)
cam_d.clip_start = 1; cam_d.clip_end = 40
# 빛: 왼쪽 위 앞 큰 소프트박스(키) + 오른쪽 위 뒤 띠 조명(림) + 오른쪽 낮은 반사판
def area(name, loc, size, power, color=(1, 1, 1), look=(1.5, 0, -0.5), shape='RECTANGLE', sy=None):
    d = bpy.data.lights.new(name, 'AREA'); d.energy = power; d.size = size; d.color = color; d.shape = shape
    if sy: d.size_y = sy
    o = bpy.data.objects.new(name, d); sc.collection.objects.link(o); o.location = loc
    dirv = Vector(look) - Vector(loc); o.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
    return o
area('key', (-4.5, -4.0, 5.5), 3.2, 700, (1, 0.985, 0.965))
area('rim', (4.0, 4.5, 4.0), 6.0, 260, (0.95, 0.97, 1.0), shape='RECTANGLE', sy=0.6)
area('bounce', (6, -3, -2), 4.0, 140, (0.96, 0.98, 1.0))
os.makedirs(OUT, exist_ok=True)
for k, u in enumerate(FRAMES):
    pose(u)
    sc.render.filepath = os.path.join(OUT, f'f{k:02d}.png')
    bpy.ops.render.render(write_still=True)
    print('done', k, u, flush=True)
