"""Sketchfab 'Hyundai Ioniq 6'(Car2022, CC-BY-4.0) 원본을 three.js 전기차 해부 장면용 GLB로 정리한다.

This work is based on "Hyundai Ioniq 6" by Car2022 (CC-BY-4.0)
https://sketchfab.com/3d-models/hyundai-ioniq-6-84b503d8606542ae80c09a859e9fd2f2

원본은 SketchUp→Collada→Sketchfab 변환본이다.
- 모든 면이 앞/뒤 두 장(같은 위치, 반대 감김)으로 들어 있다 → 한 장만 남기고 재질은 doubleSided로.
- 재질별로 노드가 합쳐져 있다 → 섬(연결된 면 덩어리) 단위로 위치를 보고 노드를 다시 나눈다.
- edge_color000255(알파 0 모서리선), 번호판·번호판 글씨, 카메라 노드는 지운다.

좌표계(내부 구조 GLB와 같게): 미터, Blender +X=차 앞, +Y=차 왼쪽, +Z=위, 지면 z=0(타이어 바닥),
원점 = 앞뒤 바퀴 중심의 중간(x=0), 중심선 y=0. 휠베이스 2.95 m가 되게 균일 축척. glTF는 +Y up으로 내보낸다.

사용법 (헤드리스):
  Blender -b -P prep_ioniq6.py -- --src <scene.gltf> --out <raw.glb> [--stats <json>]
  Blender -b -P prep_ioniq6.py -- --preview <raw.glb> --png-dir <dir> [--samples 48]
"""
import bpy
import bmesh
import json
import math
import os
import sys
from collections import Counter, defaultdict
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


WHEELBASE = 2.95
PREFIX = "2023_Hyundai_Ioniq_6_"

# ---------------------------------------------------------------- 새 재질 (Principled BSDF → glTF)
# name: (base sRGB hex, metallic, roughness, extra)
NEW_MATS = {
    "paint": ("#3A3F44", 0.6, 0.32, {"coat": 1.0, "coat_rough": 0.05}),
    "glass": ("#0E1418", 0.0, 0.05, {"alpha": 0.42}),
    "trim_black": ("#0C0C0D", 0.0, 0.45, {}),
    "gloss_black": ("#050505", 0.0, 0.08, {}),
    "trim_silver": ("#B9BDC1", 1.0, 0.30, {}),
    "chrome": ("#DADCDE", 1.0, 0.25, {}),
    "aluminum": ("#C9CBCD", 1.0, 0.32, {}),
    "rim_dark": ("#2C2F32", 1.0, 0.30, {}),
    "tire": ("#121212", 0.0, 0.85, {}),
    "metal_dark": ("#3C3D3F", 1.0, 0.45, {}),
    "lamp_lens": ("#E9EEF2", 0.0, 0.05, {"alpha": 0.28}),
    "lamp_emissive_front": ("#FFFFFF", 0.0, 0.30, {"emit": "#FFFFFF"}),
    "lamp_emissive_rear": ("#B3101C", 0.0, 0.30, {"emit": "#FF1A1A"}),
    "lamp_amber": ("#FF8A00", 0.0, 0.30, {"emit": "#FF7A00"}),
    "interior_black": ("#161616", 0.0, 0.60, {}),
    "interior_gray": ("#58595B", 0.0, 0.55, {}),
    "interior_screen": ("#0B1015", 0.0, 0.10, {}),
}

# 원본 재질(접두어 뺀 이름) → (기본 노드, 새 재질). 바퀴 섬·실내 섬은 아래 규칙이 먼저 덮어쓴다.
BASE_MAP = {
    "Material__99": ("body_paint", "paint"),
    "High_Glossy": ("body_trim", "gloss_black"),
    "High_Glossy.001": ("body_trim", "gloss_black"),  # 트렁크 덱·루프 앞·안테나. 선루프 유리는 규칙으로 glass
    "side_skirt": ("body_trim", "trim_black"),
    "side1blinn7SG1": ("body_trim", "trim_black"),  # 디지털 사이드미러 몸체
    "side1initialShadingGroup1": ("body_trim", "gloss_black"),  # 디지털 사이드미러 렌즈 쪽
    "13_-_Default": ("lights", "lamp_amber"),  # 미러 방향지시등
    "06_-_Default": ("lights", "trim_silver"),  # 헤드램프 안 작은 부품
    "ionic6_reto_exterior04blinn1": ("body_trim", "trim_black"),  # 실내 상자 안이면 interior
    "ionic6_reto_exterior04blinn12": ("body_trim", "trim_black"),  # 와이퍼
    "Material__74": ("body_trim", "trim_silver"),  # 범퍼 모서리 세로 장식
    "aluminum": ("badges", "chrome"),  # 바퀴 밖 = 트렁크 레터링
    "matal": ("body_trim", "metal_dark"),
    "High_Glossy.002": ("body_trim", "gloss_black"),  # 앞바퀴 휠(바퀴 규칙)
    "plastic": ("body_trim", "gloss_black"),  # 뒷바퀴 휠(바퀴 규칙)
    "Tires": ("body_trim", "tire"),
    "wheel_logo": ("badges", "chrome"),
    "Material__102": ("badges", "gloss_black"),
    "Material__103": ("badges", "chrome"),
    "Material__104": ("badges", "gloss_black"),
    "E_NGBoxox_Default_Plastic_BlackGlo_7": ("badges", "gloss_black"),
    "E_XoXoX_RimFace_Metal_Trimcolor_6": ("badges", "chrome"),
    "E_XoXoX_RimFace_Metal_Trimcolor_10": ("badges", "chrome"),
    "E_xxx_HEMBLEM": ("badges", "chrome"),
    "E_xxx_HEMBLEM_1": ("badges", "chrome"),
    "led_light": ("lights", "lamp_emissive_front"),  # 뒤쪽이면 rear
    "led": ("interior", "interior_screen"),  # 실내 디지털 미러 화면
    "brake_light": ("lights", "lamp_emissive_rear"),
    "brake_light_02": ("lights", "lamp_emissive_rear"),
    "wind_spoiler_light": ("lights", "lamp_emissive_rear"),
    "light_GLASS": ("lights", "lamp_lens"),
    "wind_glass": ("glass", "glass"),
    "lambert5": ("interior", "interior_black"),
    "material_2": ("interior", "interior_black"),
    "material_3": ("interior", "interior_black"),
    "ionic6_reto_exterior04lambert2": ("interior", "interior_gray"),
    "ionic6_reto_exterior04lambert5": ("interior", "interior_screen"),
    "ionic6_reto_exterior04lambert6": ("interior", "interior_gray"),  # 운전대
    "ionic6_reto_exterior04I_xogICo001_Default_Icon_White1": ("interior", "interior_screen"),
}
# 바퀴 섬 안에서 쓰는 재질
WHEEL_MAP = {
    "Tires": "tire",
    "High_Glossy.002": "rim_dark",
    "plastic": "rim_dark",
    "aluminum": "aluminum",
    "matal": "chrome",  # 휠너트·밸브
    "ionic6_reto_exterior04blinn1": "metal_dark",  # 허브
    "wheel_logo": "chrome",
    "Material__99": "chrome",
    "Material__103": "chrome",
    "E_XoXoX_RimFace_Metal_Trimcolor_6": "chrome",
    "E_XoXoX_RimFace_Metal_Trimcolor_10": "chrome",
}
DELETE_MATS = {"edge_color000255", "Color_M00", "Color_M09", "material", "material_0"}  # 모서리선·번호판·글씨
INTERIOR_IF_INSIDE = {"ionic6_reto_exterior04blinn1"}
# 겹친 앞/뒤 면의 재질이 다를 때 남길 우선순위(작을수록 남김)
KEEP_PRIO = defaultdict(lambda: 5, {"material_2": 8, "material_3": 9})
# 실내 상자(원본 단위: x=폭, y=길이(뒤로 +), z=위)
CABIN_RAW = ((28, 120, 30), (203, 480, 162))


def short(name):
    return name[len(PREFIX):] if name.startswith(PREFIX) else name


def hex_lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def make_material(name, spec):
    hexc, metal, rough, ex = spec
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs["BSDF"], out.inputs["Surface"])
    col = hex_lin(hexc)
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if "coat" in ex:
        b.inputs["Coat Weight"].default_value = ex["coat"]
        b.inputs["Coat Roughness"].default_value = ex["coat_rough"]
    if "alpha" in ex:
        b.inputs["Alpha"].default_value = ex["alpha"]
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    if "emit" in ex:
        b.inputs["Emission Color"].default_value = (*hex_lin(ex["emit"]), 1)
        b.inputs["Emission Strength"].default_value = 1.0
    m.use_backface_culling = False  # glTF doubleSided
    m.diffuse_color = (*col, ex.get("alpha", 1))
    return m


# ================================================================ BUILD
def build(src, out_glb, stats_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    # 부모 풀기(월드 변환 유지) → 빈 노드·카메라·모서리선 삭제
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in list(bpy.data.objects):
        if o.type != "MESH" or len(o.data.polygons) == 0:
            bpy.data.objects.remove(o)
    meshes = [o for o in bpy.data.objects]
    for o in list(meshes):
        if all(s.material and short(s.material.name) in DELETE_MATS for s in o.material_slots):
            bpy.data.objects.remove(o)
            meshes.remove(o)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = "car"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    src_mats = [short(s.material.name) for s in ob.material_slots]

    # 새 재질 슬롯
    new_idx = {}
    for n, spec in NEW_MATS.items():
        ob.data.materials.append(make_material(n, spec))
        new_idx[n] = len(ob.data.materials) - 1

    print("[ioniq6] custom normals (import):", ob.data.has_custom_normals)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.layers.int.new("grp")  # 레이어 추가는 참조를 무효화하므로 맨 먼저
    bm.normal_update()
    n0 = len(bm.faces)

    # ---- 1) 겹친 앞/뒤 면: 한 장만 남김. 번호판 관련 면은 둘 다 지움
    car_c = Vector((115.3, 270.0, 70.0))
    groups = defaultdict(list)
    for f in bm.faces:
        k = tuple(sorted((round(v.co.x, 3), round(v.co.y, 3), round(v.co.z, 3)) for v in f.verts))
        groups[k].append(f)
    dele = []
    for fs in groups.values():
        if any(src_mats[f.material_index] in DELETE_MATS for f in fs):
            dele += fs
            continue
        if len(fs) == 1:
            continue
        # 재질 우선순위 → 바깥(차 중심에서 먼 쪽)을 보는 면 우선
        fs.sort(key=lambda f: (KEEP_PRIO[src_mats[f.material_index]],
                               -f.normal.dot((f.calc_center_median() - car_c).normalized())))
        dele += fs[1:]
    bmesh.ops.delete(bm, geom=list(set(dele)), context="FACES_ONLY")
    n1 = len(bm.faces)
    nv0 = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)  # 원본 단위 0.001 ≈ 9 µm
    print(f"[ioniq6] faces {n0} -> {n1} (twins/plates removed), verts {nv0} -> {len(bm.verts)}")

    # ---- 2) 바퀴 위치(타이어 섬 4개)
    bm.faces.ensure_lookup_table()
    islands = []
    seen = set()
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, fs = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            fs.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        islands.append(fs)
    tires = []
    for fs in islands:
        if Counter(src_mats[f.material_index] for f in fs).most_common(1)[0][0] == "Tires" and len(fs) > 500:
            vs = {v for f in fs for v in f.verts}
            mn = Vector([min(v.co[i] for v in vs) for i in range(3)])
            mx = Vector([max(v.co[i] for v in vs) for i in range(3)])
            tires.append(((mn + mx) / 2, (mx - mn)))
    assert len(tires) == 4, f"tire islands {len(tires)}"
    xc = sum(t[0].x for t in tires) / 4
    yc = sum(t[0].y for t in tires) / 4
    z0 = min(t[0].z - t[1].z / 2 for t in tires)
    front = [t for t in tires if t[0].y < yc]
    rear = [t for t in tires if t[0].y > yc]
    wb_raw = sum(t[0].y for t in rear) / 2 - sum(t[0].y for t in front) / 2
    s = WHEELBASE / wb_raw
    # 원본(x 폭, y 뒤로, z 위) → 목표(X 앞, Y 왼쪽, Z 위). 원본 +x 쪽에 운전대(좌핸들) = 왼쪽 → Y = +x
    M = Matrix(((0, -s, 0, s * yc), (s, 0, 0, -s * xc), (0, 0, s, -s * z0), (0, 0, 0, 1)))
    wheels = {}
    for c, size in tires:
        name = "wheel_" + ("F" if c.y < yc else "R") + ("L" if c.x > xc else "R")
        wheels[name] = dict(c_raw=c.copy(), R=size.z / 2, w=size.x)
    print(f"[ioniq6] scale {s:.6f} m/unit, wheelbase raw {wb_raw:.2f}")

    # ---- 3) 섬마다 노드·재질 정하기
    grp_names = ["body_paint", "body_trim", "glass", "lights", "interior", "badges",
                 "wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"]
    glay = bm.faces.layers.int["grp"]
    cab0, cab1 = Vector(CABIN_RAW[0]), Vector(CABIN_RAW[1])
    log = Counter()
    kill = []
    for fs in islands:
        vs = {v for f in fs for v in f.verts}
        mn = Vector([min(v.co[i] for v in vs) for i in range(3)])
        mx = Vector([max(v.co[i] for v in vs) for i in range(3)])
        cen = sum((v.co for v in vs), Vector()) / len(vs)
        main = Counter(src_mats[f.material_index] for f in fs).most_common(1)[0][0]
        wheel = None
        for wn, w in wheels.items():
            c = w["c_raw"]
            rmax = max(math.hypot(v.co.y - c.y, v.co.z - c.z) for v in vs)
            if rmax <= w["R"] + 2 and abs((mn.x + mx.x) / 2 - c.x) <= 15:
                rmax_w = rmax
                off = math.hypot(cen.y - c.y, cen.z - c.z)
                if main == "ionic6_reto_exterior04blinn1" and off > 5:
                    wheel = "caliper"  # 캘리퍼는 돌지 않으니 차체 쪽
                else:
                    wheel = wn
                break
        inside = all(cab0[i] <= mn[i] and mx[i] <= cab1[i] for i in range(3))
        # 뒷유리 아래 겹친 검정 면(유리와 같은 자리) → 삭제
        if main == "High_Glossy.001" and 400 <= mn.y and mx.y <= 478 and mn.z >= 124 and mx.z <= 153:
            kill += fs
            log["deleted rear-window underlay"] += len(fs)
            continue
        for f in fs:
            sm = src_mats[f.material_index]
            if wheel and wheel != "caliper":
                g, nm = wheel, WHEEL_MAP.get(sm, "gloss_black")
                if sm == "matal" and rmax_w > 10:
                    nm = "metal_dark"  # 브레이크 디스크·밸브
            elif wheel == "caliper":
                g, nm = "body_trim", "metal_dark"
            else:
                g, nm = BASE_MAP.get(sm, ("body_trim", "trim_black"))
                if sm not in BASE_MAP:
                    log["UNMAPPED " + sm] += 1
                if sm in INTERIOR_IF_INSIDE and inside:
                    g, nm = "interior", "interior_black"
                if sm == "led_light" and cen.y > yc:
                    nm = "lamp_emissive_rear"
                if sm == "High_Glossy.001" and 240 <= mn.y and mx.y <= 332 and mn.z > 155 and len(fs) < 1000:
                    g, nm = "glass", "glass"  # 선루프 유리
            f[glay] = grp_names.index(g)
            f.material_index = new_idx[nm]
            log[f"{g}/{nm}"] += 1
    bmesh.ops.delete(bm, geom=kill, context="FACES_ONLY")
    for k in sorted(log):
        print(f"[ioniq6]   {k}: {log[k]}")
    bm.to_mesh(ob.data)
    bm.free()
    print("[ioniq6] custom normals (after dedupe/merge):", ob.data.has_custom_normals)

    # ---- 4) 목표 좌표로 (변환 적용 시 사용자 법선도 같이 돈다)
    ob.matrix_world = M
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # ---- 5) 노드별로 나누기
    objs = {}
    for gi, g in enumerate(grp_names):
        o = ob.copy()
        o.data = ob.data.copy()
        o.name = g
        o.data.name = g
        bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        gl = bm.faces.layers.int["grp"]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[gl] != gi], context="FACES_ONLY")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        if len(o.data.polygons) == 0:
            bpy.data.objects.remove(o)
            continue
        o.data.attributes.remove(o.data.attributes["grp"])
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.material_slot_remove_unused()
        objs[g] = o
    bpy.data.objects.remove(ob)

    # ---- 6) 바퀴: 원점 = 차축 중심, 센터캡 로고(과밀 삼각형) 줄이기
    for wn, w in wheels.items():
        o = objs[wn]
        c = M @ w["c_raw"]
        R = w["R"] * s
        w["c"] = c
        w["R_m"] = R
        o.data.transform(Matrix.Translation(-c))
        o.location = c
        # 센터캡 = 차축에서 반지름 4.2(원본 단위) 안의 면
        rcap = 4.2 * s
        bm = bmesh.new()
        bm.from_mesh(o.data)
        cap = [f for f in bm.faces if all(math.hypot(v.co.x, v.co.z) < rcap for v in f.verts)]
        ncap = len(cap)
        # 캡만 따로 떼서 Decimate
        bm.faces.ensure_lookup_table()
        keep_idx = {f.index for f in cap}
        bm2 = bm.copy()
        bmesh.ops.delete(bm, geom=cap, context="FACES_ONLY")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        bm2.faces.ensure_lookup_table()
        bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep_idx], context="FACES_ONLY")
        bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if not v.link_faces], context="VERTS")
        capme = bpy.data.meshes.new(wn + "_cap")
        bm2.to_mesh(capme)
        bm2.free()
        for m in o.data.materials:
            capme.materials.append(m)
        capo = bpy.data.objects.new(wn + "_cap", capme)
        bpy.context.scene.collection.objects.link(capo)
        capo.location = o.location
        mod = capo.modifiers.new("dec", "DECIMATE")
        mod.ratio = 0.12
        bpy.ops.object.select_all(action="DESELECT")
        capo.select_set(True)
        bpy.context.view_layer.objects.active = capo
        bpy.ops.object.modifier_apply(modifier="dec")
        for p in capme.polygons:
            p.use_smooth = False
        ncap2 = len(capme.polygons)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.join()
        print(f"[ioniq6] {wn}: cap tris {ncap} -> {ncap2}")
        bpy.ops.object.material_slot_remove_unused()

    # ---- 7) 쓰지 않는 재질 정리 & 내보내기
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    for o in bpy.data.objects:
        o.data.validate(clean_customdata=False)
    # 최상위 이름 노드 = 빈 노드(변환 깨끗: 바퀴는 차축 위치, 나머지는 원점, 축척 1).
    # 메시는 자식 '<이름>_geo'. meshopt 양자화가 넣는 축척·이동은 자식에만 붙어 바퀴 회전축이 흔들리지 않는다.
    for g, o in objs.items():
        o.name = g + "_geo"
        e = bpy.data.objects.new(g, None)
        bpy.context.scene.collection.objects.link(e)
        e.location = o.location.copy()
        o.parent = e
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.location = (0, 0, 0)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    want = dict(filepath=out_glb, export_format="GLB", use_selection=False, export_yup=True,
                export_apply=True, export_normals=True, export_texcoords=False, export_tangents=False,
                export_cameras=False, export_lights=False, export_extras=False, export_attributes=False,
                export_draco_mesh_compression_enable=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in props})

    # ---- 8) 측정
    st = measure(objs, wheels)
    st["scale_m_per_unit"] = s
    if stats_path:
        with open(stats_path, "w") as fp:
            json.dump(st, fp, indent=1, ensure_ascii=False)
    print("[ioniq6] STATS", json.dumps(st, ensure_ascii=False))


def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def world_bounds(objs):
    mn = Vector((1e9,) * 3)
    mx = Vector((-1e9,) * 3)
    for o in objs:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            for i in range(3):
                mn[i] = min(mn[i], p[i])
                mx[i] = max(mx[i], p[i])
    return mn, mx


def measure(objs, wheels):
    st = {"nodes": {}, "wheels": {}}
    for n, o in objs.items():
        if o.name in bpy.data.objects:
            st["nodes"][n] = {"tris": tri_count(o), "materials": [m.name for m in o.data.materials]}
    st["tris_total"] = sum(v["tris"] for v in st["nodes"].values())
    for wn, w in wheels.items():
        o = objs[wn]
        mn, mx = world_bounds([o])
        st["wheels"][wn] = {"center": [round(x, 4) for x in w["c"]], "tire_radius": round((mx.z - mn.z) / 2, 4),
                            "tire_width": round(mx.y - mn.y, 4)}
    fl, rl = st["wheels"]["wheel_FL"]["center"], st["wheels"]["wheel_RL"]["center"]
    fr = st["wheels"]["wheel_FR"]["center"]
    st["wheelbase"] = round(fl[0] - rl[0], 4)
    st["track_front"] = round(fl[1] - fr[1], 4)
    allo = [o for o in objs.values() if o.name in bpy.data.objects]
    mn, mx = world_bounds(allo)
    st["overall"] = {"length": round(mx.x - mn.x, 4), "width_incl_mirrors": round(mx.y - mn.y, 4),
                     "height": round(mx.z - mn.z, 4), "min": [round(x, 4) for x in mn], "max": [round(x, 4) for x in mx]}
    pmn, pmx = world_bounds([objs["body_paint"]])
    st["body_paint_bounds"] = {"min": [round(x, 4) for x in pmn], "max": [round(x, 4) for x in pmx]}
    # 미러 제외 폭: 미러 높이대(z 0.95~1.1)를 뺀 차체 외판·트림
    ys = []
    for n in ("body_paint", "body_trim"):
        o = objs[n]
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            if not (0.9 < p.z < 1.15 and 0.5 < p.x < 0.9):
                ys.append(p.y)
    st["width_body_no_mirrors"] = round(max(ys) - min(ys), 4)
    zs = [(o.matrix_world @ v.co).z for n in ("body_paint", "body_trim") for o in [objs[n]] for v in o.data.vertices]
    st["underbody_min_z"] = round(min(zs), 4)
    return st


# ================================================================ PREVIEW
def preview(glb, png_dir, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.92, 0.93, 0.94, 1)
    bg.inputs["Strength"].default_value = 1.0
    # 바닥 + 조명
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    fl = bpy.context.active_object
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    fl.data.materials.append(fm)
    for loc, en, sz in (((4, -5, 7), 1500, 6), ((-6, 4, 5), 600, 8), ((0, 0, 9), 800, 10)):
        L = bpy.data.lights.new("l", "AREA")
        L.energy, L.size = en, sz
        lo = bpy.data.objects.new("l", L)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.6)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(lo)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_end = 200

    def shoot(name, loc, target=(0, 0, 0.65), lens=50, ortho=None):
        cam.location = loc
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        if ortho:
            cam.data.type = "ORTHO"
            cam.data.ortho_scale = ortho
        else:
            cam.data.type = "PERSP"
            cam.data.lens = lens
        sc.render.filepath = os.path.join(png_dir, f"ioniq6_preview_{name}.png")
        bpy.ops.render.render(write_still=True)
        print("[preview] saved", sc.render.filepath)

    only = (arg("--only") or "front34,side,top,wheels").split(",")
    if "front34" in only:
        shoot("front34", (6.2, 5.2, 2.6), lens=50)
    if "rear34" in only:
        shoot("rear34", (-6.0, -5.0, 2.4), lens=50)
    if "side" in only:
        shoot("side", (0, 12, 0.75), target=(0, 0, 0.75), ortho=5.6)
    if "nowheels" in only or "bottom" in only:
        # 진단용: 바퀴를 숨기고 옆(바퀴 자리에 남은 조각 확인)·아래(바닥 구멍 확인)
        for o in bpy.data.objects:
            if o.name.startswith("wheel_"):
                o.hide_render = True
        if "nowheels" in only:
            shoot("nowheels", (2.0, 7.5, 0.6), target=(0.6, 0, 0.45), lens=50)
        if "bottom" in only:
            bpy.data.objects["Plane"].hide_render = True
            shoot("bottom", (0, 0, -14), target=(0, 0, 0), ortho=5.8)
        for o in bpy.data.objects:
            if o.name.startswith("wheel_"):
                o.hide_render = False
        bpy.data.objects["Plane"].hide_render = False
    if "top" in only:
        # 위에서, 차체 반투명(내부가 비치게)
        for m in bpy.data.materials:
            b = m.node_tree.nodes.get("Principled BSDF") if m.node_tree else None
            if b and m.name in ("paint", "trim_black", "gloss_black", "glass"):
                b.inputs["Alpha"].default_value = 0.25
                try:
                    m.surface_render_method = "BLENDED"
                except Exception:
                    pass
        shoot("top", (0, 0, 14), target=(0, 0, 0), ortho=5.8)
    if "wheels" in only:
        # 바퀴만 띄워서 분리 확인: 차체 숨기고 바퀴를 바깥으로 0.6 m, 위로 0.5 m 띄움
        for o in bpy.data.objects:
            if o.type == "MESH" and o.name not in ("Plane",) and not o.name.startswith("wheel_"):
                o.hide_render = True
        for o in bpy.data.objects:
            if o.name.startswith("wheel_") and o.parent is None:  # 최상위 바퀴 노드만 움직인다
                o.location.y += 0.6 * (1 if o.location.y > 0 else -1)
                o.location.z += 0.5
                o.rotation_mode = "XYZ"
                o.rotation_euler = (0, 0.6, 0)  # 차축(Y) 기준 회전도 확인
        shoot("wheels", (5.5, 5.0, 3.2), target=(0, 0, 0.7), lens=45)


if "--preview" in argv:
    preview(arg("--preview"), arg("--png-dir"), int(arg("--samples", "48")))
else:
    build(arg("--src"), arg("--out"), arg("--stats"))
