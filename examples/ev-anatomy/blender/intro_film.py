# 오프닝 영상(Cycles). 실시간 페이지의 오프닝과 같은 순서·같은 카메라 길:
#   0.5 s 헤드램프 점등(한 번 깜박, 바닥에 빛 웅덩이) → 1.6 s 머리 위 소프트박스 → 2.35 s 양옆 띠 조명 → 3.1 s 나머지 전부
#   카메라: 낮은 앞 3/4(방위 84°, 고도 2°, 거리 7.2 m) → 외관 단계 자세(38°, 9°, 9.6 m), 0.1~5.7 s, smootherstep. 7 s에서 끝
# 마지막 프레임 = 실시간 외관 단계 첫 화면(같은 카메라·화각 20° 세로) → 페이지가 영상 끝에서 실시간 3D로 겹쳐 넘어간다.
# 좌표: 차 모델 = tools/blender/ev/src/ioniq6.glb. Blender +X 앞 · +Y 왼쪽 · +Z 위. three(x, y, z) = Blender(x, z, -y)
# 실행:
#   Blender -b --factory-startup -P intro_film.py -- --test            # 시험 프레임 몇 장(낮은 해상도) → intro_test/
#   Blender -b --factory-startup -P intro_film.py -- [--samples 64]    # 전체 210프레임 PNG → intro_frames/ (이미 있는 프레임은 건너뜀)
import bpy, sys, os, math
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src", "ioniq6.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
TEST = "--test" in argv
SAMPLES = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else (24 if TEST else 64)
ONLY = [int(x) for x in argv[argv.index("--frames") + 1].split(",")] if "--frames" in argv else None
OUT = os.path.join(HERE, "intro_test" if TEST else "intro_frames")
FPS, DUR = 30, 7.0
NF = int(FPS * DUR)
T_LAMP, T1, T2, T3 = 0.5, 1.6, 2.35, 3.1
EXPO = float(argv[argv.index("--expo") + 1]) if "--expo" in argv else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.02
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 8
sc.cycles.glossy_bounces = 4
sc.cycles.transmission_bounces = 6
sc.cycles.caustics_reflective = False
sc.cycles.caustics_refractive = False
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y = (1600, 900) if "--hd" not in argv else (1920, 1080)
if "--gpu" in argv:
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "METAL"; pr.refresh_devices()
    for d in pr.devices: d.use = (d.type == "METAL")
    sc.cycles.device = "GPU"
sc.render.resolution_percentage = int(argv[argv.index("--pct") + 1]) if "--pct" in argv else (50 if TEST else 100)
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, NF
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "None"
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.render.use_overwrite = False
sc.render.use_placeholder = True

world = bpy.data.worlds.new("w"); sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.002, 0.0022, 0.0025, 1)

def t2f(t):  # 초 → 프레임(1부터)
    return 1 + t * FPS

def emit_mat(name, rgb, strength):
    # 앞면으로만 빛나는 판(뒷면은 투명): 조명이 벽으로 새지 않게
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission"); e.name = "Emission"; e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = strength
    lp = nt.nodes.new("ShaderNodeNewGeometry"); tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mx = nt.nodes.new("ShaderNodeMixShader")
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(lp.outputs["Backfacing"], mx.inputs[0]); nt.links.new(e.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], o.inputs[0])
    return m, e.inputs[1]

def diffuse_mat(name, g, rough, spec=0.3):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (g, g, g, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = spec
    return m

def plane(name, w, h, loc, aim, mat, camera_visible=True):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = (w, h, 1)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(aim) - Vector(loc)).to_track_quat("Z", "Y")
    o.data.materials.append(mat)
    o.visible_camera = camera_visible
    return o

def step_keys(obj, prop, frames_vals):
    # 계단식(조명 탁 켜짐): 바뀌기 0.5프레임 전에(너무 가까우면 Blender가 키를 합침) 앞 값을 한 번 더 박아 선형 보간을 계단으로 만든다
    prev = None
    for f, v in frames_vals:
        if prev is not None and f - 0.5 > 1:
            setattr(obj, prop, prev); obj.keyframe_insert(prop, frame=f - 0.5)
        setattr(obj, prop, v); obj.keyframe_insert(prop, frame=f)
        prev = v
def snap(sock, frames_vals):
    step_keys(sock, "default_value", frames_vals)

# ── 무대: 밝은 바닥(살짝 광택 → 차가 비침) + 원통 벽 ──
bpy.ops.mesh.primitive_circle_add(vertices=128, radius=16, fill_type="NGON", location=(0, 0, 0))
floor = bpy.context.object; floor.name = "floor"
floor.data.materials.append(diffuse_mat("floor", 0.72, 0.32, 0.45))
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=15, depth=9, location=(0, 0, 4.5), end_fill_type="NOTHING")
wall = bpy.context.object; wall.name = "wall"; wall.data.materials.append(diffuse_mat("wall", 0.55, 0.9, 0.1))
bpy.ops.object.shade_smooth()

# ── 조명 리그(studio_env.py와 같은 자리·세기). 층마다 켜지는 시각에 계단식 키 ──
W = (1.0, 0.985, 0.97)
def light(name, w, h, loc, aim, rgb, strength, t_on):
    m, sock = emit_mat(name, rgb, strength)
    plane(name, w, h, loc, aim, m, camera_visible=False)
    snap(sock, [(1, 0.0), (t2f(t_on), strength)])
light("softbox_top", 7.5, 2.8, (0, 0, 4.4), (0, 0, 0), W, 9.0, T3)
# 1단계: 머리 위 좁은 스폿 하나 — 차와 그 아래 바닥만 밝고 무대는 어둡다
sd = bpy.data.lights.new("top_spot", "SPOT"); sd.spot_size = math.radians(52); sd.spot_blend = 0.6; sd.shadow_soft_size = 0.9
so = bpy.data.objects.new("top_spot", sd); sc.collection.objects.link(so); so.location = (2.6, 0, 4.0)  # 소프트박스 판(높이 4.4)보다 아래 — 판에 가리지 않게
so.rotation_euler = (Vector((0.4, 0, 0.4)) - so.location).to_track_quat("-Z", "Y").to_euler()  # 차 앞쪽 위에서 비스듬히
step_keys(sd, "energy", [(1, 0.0), (t2f(T1), 9000.0), (t2f(T3), 2000.0)])
for s in (1, -1):
    light(f"strip_low_{s}", 10, 0.32, (0, 4.4 * s, 1.55), (0, 0, 1.0), W, 34.0, T2)
    light(f"strip_high_{s}", 9, 0.22, (0, 3.2 * s, 3.5), (0, 0, 0.6), W, 22.0, T3)
# 3단계에 벽을 고르게 밝히는 보이지 않는 넓은 조명(밝은 스튜디오로 끝나게 — 실시간 흰 무대로 넘어가기 쉽게)
light("cyc_wash", 30, 6, (0, 0, 7.8), (0, 0, 0), W, 1.6, T3)
light("fill_front", 3.0, 2.4, (6.5, 0, 1.9), (0, 0, 0.7), W, 5.0, T3)
light("rim_rear", 2.6, 2.0, (-6.5, 0, 2.2), (0, 0, 0.8), (1.0, 0.86, 0.72), 6.0, T3)
light("kick_front_low", 4.0, 0.25, (5.2, 2.8, 0.35), (0, 0, 0.5), W, 14.0, T3)

# ── 차 ──
bpy.ops.import_scene.gltf(filepath=SRC)
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    b = m.node_tree.nodes.get("Principled BSDF")
    if not b:
        continue
    n = m.name.lower()
    if n == "paint":  # 실시간 페이지와 같은 칠(화이트 펄 느낌, 클리어코트)
        b.inputs["Base Color"].default_value = (0.69, 0.72, 0.75, 1)   # #D9DDE1 (선형)
        b.inputs["Metallic"].default_value = 0.35; b.inputs["Roughness"].default_value = 0.22
        b.inputs["Coat Weight"].default_value = 1.0; b.inputs["Coat Roughness"].default_value = 0.02
    if n.startswith("lamp_emissive"):
        b.inputs["Emission Strength"].default_value = 0.0
        on = 24.0 if "front" in n else 14.0
        f0 = t2f(T_LAMP)
        snap(b.inputs["Emission Strength"], [(1, 0.0), (f0, on), (f0 + 2, on * 0.06), (f0 + 5, on)])

# 헤드램프가 바닥에 던지는 빛: 램프 발광 면 가운데에서 앞·아래로 비추는 스폿 둘
pts = {1: [], -1: []}
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    mi = [i for i, s in enumerate(o.material_slots) if s.material and s.material.name.lower().startswith("lamp_emissive_front")]
    if not mi:
        continue
    mw = o.matrix_world
    for p in o.data.polygons:
        if p.material_index in mi:
            c = mw @ p.center
            pts[1 if c.y >= 0 else -1].append(c)
for s, arr in pts.items():
    if not arr:
        continue
    c = sum(arr, Vector()) / len(arr)
    ld = bpy.data.lights.new(f"head_{s}", "SPOT"); ld.energy = 0.0; ld.spot_size = math.radians(52); ld.spot_blend = 0.85
    ld.color = (0.92, 0.95, 1.0); ld.shadow_soft_size = 0.05
    lo = bpy.data.objects.new(f"head_{s}", ld); sc.collection.objects.link(lo)
    lo.location = c + Vector((0.05, 0, 0))
    lo.rotation_euler = (Vector((4.0, c.y * 1.4, -0.6)) - lo.location).to_track_quat("-Z", "Y").to_euler()
    f0 = t2f(T_LAMP)
    step_keys(ld, "energy", [(1, 0.0), (f0, 260.0), (f0 + 2, 15.0), (f0 + 5, 260.0)])

# 노출: 조명이 켜지는 순간 살짝 번쩍(실시간과 같은 식: +0.22 × e^(-10t) → 스톱으로 근사)
vs = sc.view_settings
for f in range(1, NF + 1):
    t = (f - 1) / FPS
    flash = sum(math.exp(-(t - t0) * 10) * 0.22 for t0 in (T1, T2, T3) if t > t0)
    vs.exposure = EXPO + math.log2(1 + flash)
    vs.keyframe_insert("exposure", frame=f)

# ── 카메라: 실시간 오프닝과 같은 길. three 구면좌표 → Blender ──
cam_d = bpy.data.cameras.new("cam"); cam_d.sensor_fit = "VERTICAL"; cam_d.angle_y = math.radians(20)
cam_d.clip_start = 0.5; cam_d.clip_end = 200
cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
tgt = bpy.data.objects.new("tgt", None); sc.collection.objects.link(tgt)
con = cam.constraints.new("TRACK_TO"); con.target = tgt; con.track_axis = "TRACK_NEGATIVE_Z"; con.up_axis = "UP_Y"

def smoother(x):
    x = min(1, max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10)
A0, E0, D0, T0 = 84.0, 2.0, 7.2, (0.5, 0.5, 0.0)   # three 좌표 기준
A1, E1, D1, T1v = 38.0, 9.0, 9.6, (0.0, 0.6, 0.0)
for f in range(1, NF + 1):
    t = (f - 1) / FPS
    p = smoother((t - 0.1) / 5.6)
    az = math.radians(A0 + (A1 - A0) * p); el = math.radians(E0 + (E1 - E0) * p); d = D0 + (D1 - D0) * p
    tx, ty, tz = [T0[i] + (T1v[i] - T0[i]) * p for i in range(3)]
    px, py, pz = tx + d * math.cos(el) * math.cos(az), ty + d * math.sin(el), tz - d * math.cos(el) * math.sin(az)
    cam.location = (px, -pz, py); cam.keyframe_insert("location", frame=f)
    tgt.location = (tx, -tz, ty); tgt.keyframe_insert("location", frame=f)

if "--probe" in argv:
    sb = bpy.data.materials["softbox_top"].node_tree.nodes["Emission"].inputs[1]
    for f in (1, 40, 58, 82, 120):
        sc.frame_set(f)
        so_ = bpy.data.objects["top_spot"]; print("SPOTDIR", f, tuple(round(x,2) for x in so_.matrix_world.to_3x3() @ Vector((0,0,-1))), so_.hide_render, so_.data.energy, so_.users_collection[0].name)
        print("PROBE", f, "softbox", round(sb.default_value, 2), "spot", round(bpy.data.lights["top_spot"].energy, 1),
              "lamp", [round(m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value, 2) for m in bpy.data.materials if m.name.startswith("lamp_emissive_front")],
              "ad", bool(bpy.data.materials["softbox_top"].node_tree.animation_data and bpy.data.materials["softbox_top"].node_tree.animation_data.action))
    ad = bpy.data.lights["top_spot"].animation_data
    try:
        from bpy_extras import anim_utils
        cb = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
        for fc in cb.fcurves: print("SPOTKEYS", fc.data_path, [(round(k.co[0],2), round(k.co[1],1), k.interpolation) for k in fc.keyframe_points])
    except Exception as e: print("PROBE ERR", e)
    sys.exit(0)
os.makedirs(OUT, exist_ok=True)
frames = ONLY or ([1, 20, 40, 52, 75, 100, 140, NF] if TEST else list(range(1, NF + 1)))
if "--reverse" in argv:  # GPU는 앞에서, CPU는 뒤에서 — 둘을 동시에 돌려 가운데서 만난다
    frames = frames[::-1]
for f in frames:
    sc.frame_set(f)
    path = os.path.join(OUT, f"{f:04d}.png")
    if os.path.exists(path):  # 다른 렌더 프로세스가 맡았거나 끝난 프레임(빈 파일 = 자리표시, 중단되면 지우고 다시)
        continue
    open(path, "wb").close()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"FILM FRAME {f}/{NF}", flush=True)
print("FILM DONE")
