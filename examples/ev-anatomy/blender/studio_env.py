# 자동차 스튜디오 조명 리그 → 360° HDR 환경맵(Cycles). three.js가 이 HDR로 차를 비춘다(PMREM).
# 빛 층을 나눠 굽는다: 오프닝에서 실제 스튜디오처럼 조명이 하나씩 켜지게 하려고.
#   env_top.hdr  = 머리 위 큰 소프트박스만
#   env_side.hdr = 소프트박스 + 양옆 긴 띠 조명(차 옆면에 길게 비치는 하이라이트 줄)
#   env_full.hdr = 위 + 앞 보조광·뒤 따뜻한 윤곽광·높은 띠 조명까지 전부
# 좌표: Blender +X 앞 · +Y 왼쪽 · +Z 위(차와 같은 좌표계). 카메라 = 차 가운데 높이 0.7 m.
# 실행:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P studio_env.py -- [--test] [--res 1024] [--samples 96]
#   --test : 방향 확인용 표지(빨강=+Y 왼쪽, 초록=+X 앞)만 낮은 해상도로 → env_test.png
import bpy, sys, os, math

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "..", "..", "web", "assets", "env"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
TEST = "--test" in argv
RES = int(argv[argv.index("--res") + 1]) if "--res" in argv else 1024
SAMPLES = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 96

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 16 if TEST else SAMPLES
sc.cycles.use_denoising = not TEST
sc.cycles.max_bounces = 6
sc.render.resolution_x = 256 if TEST else RES
sc.render.resolution_y = 128 if TEST else RES // 2
sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"

world = bpy.data.worlds.new("w"); sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.004, 0.0045, 0.005, 1); bg.inputs[1].default_value = 1.0

def mat_emit(name, rgb, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = strength
    o = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o.inputs[0])
    return m

def mat_diffuse(name, g, rough=0.9, spec=0.2):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (g, g, g, 1); b.inputs["Roughness"].default_value = rough
    try: b.inputs["Specular IOR Level"].default_value = spec
    except KeyError: pass
    return m

def plane(name, w, h, loc, aim, mat):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = (w, h, 1)
    # 면의 법선(+Z)이 aim 쪽을 보게
    d = [aim[i] - loc[i] for i in range(3)]
    o.rotation_mode = "QUATERNION"
    from mathutils import Vector
    o.rotation_quaternion = Vector(d).to_track_quat("Z", "Y")
    o.data.materials.append(mat)
    return o

col = {}
def group(name):
    c = bpy.data.collections.new(name); sc.collection.children.link(c); col[name] = c; return c
def into(c, o):
    for cc in o.users_collection: cc.objects.unlink(o)
    c.objects.link(o)

base = group("base")
if TEST:
    into(base, plane("mk_left", 2, 2, (0, 6, 0.7), (0, 0, 0.7), mat_emit("red", (1, 0, 0), 5)))
    into(base, plane("mk_front", 2, 2, (6, 0, 0.7), (0, 0, 0.7), mat_emit("green", (0, 1, 0), 5)))
else:
    # 바닥: 밝은 스튜디오 바닥(빛을 받아 아래쪽 반구를 밝힌다) · 벽: 중간 회색 원통(칠 위 지평선 줄)
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=16, fill_type="NGON", location=(0, 0, 0))
    fl = bpy.context.object; fl.data.materials.append(mat_diffuse("floor", 0.3, 0.45, 0.4)); into(base, fl)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=15, depth=9, location=(0, 0, 4.5), end_fill_type="NOTHING")
    wl = bpy.context.object; wl.data.materials.append(mat_diffuse("wall", 0.16)); into(base, wl)
    bpy.ops.object.shade_smooth()

    top = group("top")       # 1단계
    side = group("side")     # 2단계
    rest = group("rest")     # 3단계
    W = (1.0, 0.985, 0.97)
    into(top, plane("softbox_top", 7.5, 2.8, (0, 0, 4.4), (0, 0, 0), mat_emit("sb", W, 9.0)))
    for s in (1, -1):
        into(side, plane(f"strip_low_{s}", 10, 0.32, (0, 4.4 * s, 1.55), (0, 0, 1.0), mat_emit(f"sl{s}", W, 34.0)))
        into(rest, plane(f"strip_high_{s}", 9, 0.22, (0, 3.2 * s, 3.5), (0, 0, 0.6), mat_emit(f"sh{s}", W, 22.0)))
    into(rest, plane("fill_front", 3.0, 2.4, (6.5, 0, 1.9), (0, 0, 0.7), mat_emit("ff", W, 5.0)))
    into(rest, plane("rim_rear", 2.6, 2.0, (-6.5, 0, 2.2), (0, 0, 0.8), mat_emit("rr", (1.0, 0.86, 0.72), 6.0)))
    into(rest, plane("kick_front_low", 4.0, 0.25, (5.2, 2.8, 0.35), (0, 0, 0.5), mat_emit("kf", W, 14.0)))

bpy.ops.object.camera_add(location=(0, 0, 0.7))
cam = bpy.context.object; sc.camera = cam
cam.data.type = "PANO"
try:
    cam.data.panorama_type = "EQUIRECTANGULAR"
except AttributeError:
    cam.data.cycles.panorama_type = "EQUIRECTANGULAR"
cam.rotation_euler = (math.radians(90), 0, math.radians(-90))  # 정면 = +X(차 앞)
os.makedirs(OUT, exist_ok=True)

def render(path, fmt):
    sc.render.image_settings.file_format = fmt
    if fmt == "PNG":
        sc.render.image_settings.color_mode = "RGB"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("ENV WROTE", path)

if TEST:
    render(os.path.join(HERE, "env_test.png"), "PNG")
else:
    stages = [("env_top", ["top"]), ("env_side", ["top", "side"]), ("env_full", ["top", "side", "rest"])]
    for name, on in stages:
        for k in ("top", "side", "rest"):
            col[k].hide_render = k not in on
        render(os.path.join(OUT, name + ".hdr"), "HDR")
    # 미리보기(사람 눈 확인용, 노출 낮춤)
    sc.view_settings.view_transform = "AgX"; sc.view_settings.exposure = -2.5
    sc.cycles.samples = 32
    render(os.path.join(HERE, "env_full_preview.png"), "PNG")
