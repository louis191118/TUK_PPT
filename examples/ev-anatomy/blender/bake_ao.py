# 앰비언트 오클루전(틈·안쪽 그늘)을 Cycles로 구워 정점 색(COLOR_0)에 넣는다. three.js가 이 값을 간접광(환경맵)에만 곱한다.
#   body : ioniq6.glb — 차체·트림·유리·바퀴가 서로 가리는 그늘까지(거리 0.55 m)
#   egmp : egmp.glb  — 부품 하나 안의 그늘만(only_local, 거리 0.22 m). 분해해도 맞도록 이웃 부품은 보지 않는다
# 입력: tools/blender/ev/src/<이름>.glb · 출력: web/assets/ev/<이름>.ao.raw.glb (압축 전) → to_draco.py가 <이름>.ao.glb(Draco)로 압축
# 실행: Blender -b --factory-startup -P bake_ao.py -- body|egmp [--samples 48] [--draco]
import bpy, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, "..", "..", "..", "web", "assets", "ev"))
SRCDIR = os.path.join(HERE, "src")  # AO 굽기 전 원본(ioniq6.glb · egmp.glb)
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
WHICH = argv[0] if argv else "body"
SAMPLES = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 48
SRC = {"body": "ioniq6.glb", "egmp": "egmp.glb"}[WHICH]
DIST, LOCAL = {"body": (0.55, False), "egmp": (0.22, True)}[WHICH]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
bpy.ops.import_scene.gltf(filepath=os.path.join(SRCDIR, SRC))

# AO만 내는 재질: AO 노드 색 → 방출(빛 계산 없이 그대로 굽힘)
ao = bpy.data.materials.new("__ao"); ao.use_nodes = True
nt = ao.node_tree; nt.nodes.clear()
n_ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
n_ao.samples = 32; n_ao.only_local = LOCAL; n_ao.inputs["Distance"].default_value = DIST
n_em = nt.nodes.new("ShaderNodeEmission"); n_out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(n_ao.outputs["AO"], n_em.inputs["Color"]); nt.links.new(n_em.outputs[0], n_out.inputs[0])

meshes = [o for o in sc.objects if o.type == "MESH"]
# 같은 메시를 나눠 쓰는 오브젝트(배터리 모듈 32개)는 한 번만 굽는다
seen, targets = set(), []
for o in meshes:
    if o.data.name in seen:
        continue
    seen.add(o.data.name); targets.append(o)
saved = {}
for o in meshes:
    saved[o.name] = [s.material for s in o.material_slots]
    if not o.material_slots:
        o.data.materials.append(ao)
    for s in o.material_slots:
        s.link = "OBJECT"; s.material = ao
for o in targets:
    me = o.data
    ca = me.color_attributes.get("AO") or me.color_attributes.new("AO", "BYTE_COLOR", "POINT")
    me.color_attributes.active_color = ca
    me.attributes.render_color_index = me.color_attributes.find("AO")

sc.render.bake.target = "VERTEX_COLORS"
total = len(targets)
for i, o in enumerate(targets):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="EMIT")
    print(f"AO BAKED {i + 1}/{total} {o.name} verts={len(o.data.vertices)}", flush=True)

# 재질 되돌리기(데이터 슬롯으로)
for o in meshes:
    for s, m in zip(o.material_slots, saved[o.name]):
        s.link = "OBJECT"; s.material = None; s.link = "DATA"; s.material = m
bpy.data.materials.remove(ao)

out = os.path.join(ASSETS, SRC.replace(".glb", ".ao.raw.glb"))
want = dict(filepath=out, export_format="GLB", use_selection=False, export_yup=True, export_apply=False,
            export_normals=True, export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
            export_extras=True, export_attributes=False, export_materials="EXPORT", export_animations=False,
            export_gpu_instances=False, export_draco_mesh_compression_enable=False,
            export_vertex_color="ACTIVE", export_all_vertex_colors=False)
if "--draco" in argv:  # 압축본: Draco(위치 14비트·법선 10비트·색 8비트). three는 DRACOLoader로 푼다
    want.update(filepath=os.path.join(ASSETS, SRC.replace(".glb", ".ao.glb")), export_draco_mesh_compression_enable=True,
                export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
                export_draco_normal_quantization=10, export_draco_color_quantization=8, export_draco_generic_quantization=12)
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in props})
print("AO WROTE", want["filepath"])
