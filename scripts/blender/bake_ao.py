# 앰비언트 오클루전(틈·안쪽 그늘)을 Cycles로 구워 GLB 정점 색(COLOR_0)에 넣는다. Blender가 있을 때만 쓰는 길(references/3d-quality.md §5).
# 런타임은 이 값을 간접광(환경맵 확산·반사·클리어코트)에만 곱한다 — 기본 색에 곱하면 칠 하이라이트까지 탁해진다.
#   셰이더 고리 예: examples/ev-anatomy/web/ev-anatomy.js "구운 AO" (정점 색 속성 이름을 aAo로 바꿔 기본 색에 곱하지 않게)
#
# 실행 (deck.mjs blender가 Blender를 찾아 -b --factory-startup로 돌린다):
#   deck.mjs blender bake_ao -- --in web/assets/3d/car.glb --out web/assets/3d/car.ao.glb [--dist 0.55] [--local] [--samples 48] [--draco]
#   --dist  가림을 보는 거리(미터). 비우면 모델 대각선 × 0.10 (--local이면 × 0.04)
#   --local 부품 하나 안의 그늘만(이웃 부품을 보지 않음) — 분해하는 내부 부품. 늘 붙어 있는 외피는 빼고 서로 가림까지 굽는다
#   --draco 출력 GLB를 Draco로 압축(위치 14·법선 10·색 8비트). three는 DRACOLoader로 푼다(stage3d.js loadGLB가 늘 붙임)
# 같은 메시를 나눠 쓰는 오브젝트(반복 모듈)는 한 번만 굽는다. extras({part, group})는 그대로 내보낸다.
import bpy, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(k, d=None):
    return argv[argv.index(k) + 1] if k in argv else d
SRC, OUT = arg("--in"), arg("--out")
if not SRC or not OUT:
    print("사용: bake_ao -- --in <원본.glb> --out <결과.glb> [--dist m] [--local] [--samples 48] [--draco]"); sys.exit(2)
SRC, OUT = os.path.abspath(SRC), os.path.abspath(OUT)
LOCAL = "--local" in argv
SAMPLES = int(arg("--samples", 48))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in sc.objects if o.type == "MESH"]
if not meshes:
    print("메시가 없다:", SRC); sys.exit(1)

lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
diag = (hi - lo).length
DIST = float(arg("--dist", diag * (0.04 if LOCAL else 0.10)))
print(f"AO 대각선 {diag:.3f} m · 거리 {DIST:.3f} m · {'부품 안만' if LOCAL else '서로 가림 포함'} · 샘플 {SAMPLES}")

ao = bpy.data.materials.new("__ao"); ao.use_nodes = True
nt = ao.node_tree; nt.nodes.clear()
n_ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
n_ao.samples = 32; n_ao.only_local = LOCAL; n_ao.inputs["Distance"].default_value = DIST
n_em = nt.nodes.new("ShaderNodeEmission"); n_out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(n_ao.outputs["AO"], n_em.inputs["Color"]); nt.links.new(n_em.outputs[0], n_out.inputs[0])

seen, targets, saved = set(), [], {}
for o in meshes:
    if o.data.name not in seen:
        seen.add(o.data.name); targets.append(o)
for o in meshes:
    saved[o.name] = [s.material for s in o.material_slots]
    if not o.material_slots:
        o.data.materials.append(None)
    for s in o.material_slots:
        s.link = "OBJECT"; s.material = ao
for o in targets:
    me = o.data
    ca = me.color_attributes.get("AO") or me.color_attributes.new("AO", "BYTE_COLOR", "POINT")
    me.color_attributes.active_color = ca
    me.attributes.render_color_index = me.color_attributes.find("AO")

sc.render.bake.target = "VERTEX_COLORS"
for i, o in enumerate(targets):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="EMIT")
    print(f"AO {i + 1}/{len(targets)} {o.name} 정점 {len(o.data.vertices)}", flush=True)

for o in meshes:
    for s, m in zip(o.material_slots, saved[o.name]):
        s.link = "OBJECT"; s.material = None; s.link = "DATA"; s.material = m
bpy.data.materials.remove(ao)

want = dict(filepath=OUT, export_format="GLB", use_selection=False, export_yup=True, export_apply=False,
            export_normals=True, export_texcoords=True, export_tangents=False, export_cameras=False, export_lights=False,
            export_extras=True, export_attributes=False, export_materials="EXPORT", export_animations=False,
            export_gpu_instances=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
            export_draco_mesh_compression_enable="--draco" in argv, export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14, export_draco_normal_quantization=10,
            export_draco_color_quantization=8, export_draco_generic_quantization=12)
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in props})
print(f"AO 씀 {OUT} {os.path.getsize(OUT) / 1e6:.2f} MB")
