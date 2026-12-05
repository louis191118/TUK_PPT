"""E-GMP(아이오닉 6 AWD 롱레인지 치수) 내부 구조 세트 → GLB + 미리보기 PNG.

실행:
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build_egmp.py [-- --no-render] [-- --fast]

좌표: 미터, +X 앞, +Y 왼쪽, +Z 위, 지면 z=0, 원점 = 앞뒤 차축 중간·차 중심선.
모든 부품은 bmesh로 직접 만들고 베벨은 지오메트리에 바로 적용(모디파이어 없음).
법선: 전부 smooth + 각도 기준 sharp + WeightedNormal(적용 후 내보냄).
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
DECK = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
GLB = os.path.join(HERE, "src", "egmp.glb")   # AO 굽기 전 원본. 배포본은 bake_ao.py → to_draco.py가 web/assets/ev/egmp.ao.glb로
BODY_GLB = os.path.join(HERE, "src", "ioniq6.glb")   # 차체(같은 좌표계). 맞춤 측정·검사에만 쓰고 내보내지 않음
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
NO_RENDER = "--no-render" in ARGS
FAST = "--fast" in ARGS
FIT = "--fit" in ARGS        # 차체와 겹침 검사 + 겹친 렌더(overlay_*.png)

PI = math.pi
D2R = math.radians

# ---------------------------------------------------------------- 치수
WB = 2.95
XF, XR = WB / 2, -WB / 2          # 앞/뒤 차축 x
TRACK_Y = 0.809                   # 바퀴 중심 y (ioniq6.glb 실측)
AXLE_Z = 0.343                    # 차축 높이 (ioniq6.glb 실측)
KNUCKLE_Y = 0.775                 # 너클 허브 보스 |y|
# 브레이크 디스크: ioniq6.glb 바퀴 메시 실측(반지름 0.164, 두께 0.024, 중심면 |y| 0.850)
DISC_R, DISC_T, DISC_Y, HUB_FACE_Y = 0.164, 0.024, 0.850, 0.874

# ---------------------------------------------------------------- 재질 (Principled BSDF만)
MAT_DEF = {
    # name: (base color linear, metallic, roughness)
    "alu_anodized": ((0.80, 0.81, 0.82), 1.0, 0.35),
    "alu_cast": ((0.64, 0.65, 0.66), 1.0, 0.55),
    "alu_pipe": ((0.86, 0.87, 0.88), 1.0, 0.28),
    "steel_ecoat_black": ((0.022, 0.023, 0.025), 0.3, 0.5),
    "steel_zinc": ((0.60, 0.61, 0.63), 1.0, 0.38),
    "steel_chrome": ((0.90, 0.90, 0.92), 1.0, 0.12),
    "copper_busbar": ((0.95, 0.50, 0.30), 1.0, 0.30),
    "hv_orange": ((1.0, 0.144, 0.0065), 0.0, 0.45),
    "rubber_black": ((0.016, 0.016, 0.016), 0.0, 0.8),
    "plastic_black": ((0.028, 0.028, 0.031), 0.0, 0.5),
    "plastic_gray": ((0.22, 0.23, 0.24), 0.0, 0.5),
    "module_case": ((0.13, 0.17, 0.22), 0.5, 0.42),
    "cooling_plate": ((0.82, 0.83, 0.85), 1.0, 0.30),
    "cover_pressed": ((0.50, 0.52, 0.55), 1.0, 0.42),
    "cast_iron_disc": ((0.40, 0.40, 0.41), 1.0, 0.42),
    "caliper_paint": ((0.08, 0.08, 0.09), 0.2, 0.38),
    "spring_paint": ((0.03, 0.035, 0.04), 0.3, 0.35),
    "label_yellow": ((1.0, 0.70, 0.0), 0.0, 0.5),
    "label_white": ((0.85, 0.85, 0.85), 0.0, 0.5),
    "radiator_core": ((0.52, 0.53, 0.54), 1.0, 0.5),
    "terminal_lead": ((0.48, 0.48, 0.50), 1.0, 0.5),
    "cap_red": ((0.60, 0.02, 0.015), 0.0, 0.45),
}
MATS = {}


def make_materials():
    for name, (col, met, rough) in MAT_DEF.items():
        m = bpy.data.materials.new("mat_" + name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Metallic"].default_value = met
        bsdf.inputs["Roughness"].default_value = rough
        m.diffuse_color = (*col, 1.0)
        MATS[name] = m


# ---------------------------------------------------------------- 수학
def rot_of(r):
    if r is None:
        return Matrix.Identity(4)
    if isinstance(r, Matrix):
        return r.to_4x4()
    return Euler(r, "XYZ").to_matrix().to_4x4()


def TRS(loc=(0, 0, 0), rot=None, scale=None):
    M = Matrix.Translation(Vector(loc)) @ rot_of(rot)
    if scale is not None:
        M = M @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    return M


def frame_z(d, up=(0, 0, 1)):
    """회전 행렬: 로컬 z → d, 로컬 y ≈ up."""
    z = Vector(d).normalized()
    u = Vector(up).normalized()
    if abs(z.dot(u)) > 0.98:
        u = Vector((1, 0, 0)) if abs(z.x) < 0.9 else Vector((0, 1, 0))
    x = u.cross(z).normalized()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_4x4()


RZ2Y = Euler((-PI / 2, 0, 0)).to_matrix().to_4x4()   # 로컬 z → +y
RZ2X = Euler((0, PI / 2, 0)).to_matrix().to_4x4()    # 로컬 z → +x


def at(loc, R):
    return Matrix.Translation(Vector(loc)) @ R


def cr_point(p0, p1, p2, p3, t, alpha=0.5):
    def tj(ti, a, b):
        return ti + max((b - a).length, 1e-6) ** alpha
    t0 = 0.0
    t1 = tj(t0, p0, p1)
    t2 = tj(t1, p1, p2)
    t3 = tj(t2, p2, p3)
    t = t1 + (t2 - t1) * t
    A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
    A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
    A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
    B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
    B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
    return (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2


def spline(ctrl, step=0.015):
    P = [Vector(c) for c in ctrl]
    ext = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    pts = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        n = max(2, int((p2 - p1).length / step))
        for k in range(n):
            pts.append(cr_point(p0, p1, p2, p3, k / n))
    pts.append(P[-1])
    return pts


def path_len(pts):
    return sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))


def path_at(pts, s):
    """경로 위 거리 s의 점과 접선."""
    acc = 0.0
    for i in range(len(pts) - 1):
        L = (pts[i + 1] - pts[i]).length
        if acc + L >= s or i == len(pts) - 2:
            t = 0 if L == 0 else min(1.0, max(0.0, (s - acc) / L))
            return pts[i].lerp(pts[i + 1], t), (pts[i + 1] - pts[i]).normalized()
        acc += L
    return pts[-1], (pts[-1] - pts[-2]).normalized()


def sub_path(pts, s0, s1):
    out = []
    acc = 0.0
    p, _ = path_at(pts, s0)
    out.append(p)
    for i in range(len(pts) - 1):
        L = (pts[i + 1] - pts[i]).length
        acc += L
        if s0 < acc < s1:
            out.append(pts[i + 1].copy())
    p, _ = path_at(pts, s1)
    if (p - out[-1]).length > 1e-5:
        out.append(p)
    return out


def path_frames(pts, up=None):
    n = len(pts)
    T = []
    for i in range(n):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, n - 1)]
        T.append((b - a).normalized())
    u = Vector(up) if up is not None else Vector((0, 0, 1))
    if abs(T[0].dot(u)) > 0.95:
        u = Vector((1, 0, 0)) if abs(T[0].x) < 0.9 else Vector((0, 1, 0))
    N = [(u - T[0] * u.dot(T[0])).normalized()]
    for i in range(1, n):
        nn = N[-1] - T[i] * N[-1].dot(T[i])
        if nn.length < 1e-8:
            nn = N[-1]
        N.append(nn.normalized())
    B = [T[i].cross(N[i]) for i in range(n)]
    return T, N, B


def circle2d(r, n, phase=0.0):
    return [(r * math.cos(phase + 2 * PI * i / n), r * math.sin(phase + 2 * PI * i / n)) for i in range(n)]


def rrect2d(w, h, r, n=4):
    """둥근 사각형 외곽(반시계)."""
    pts = []
    cs = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for cx, cy, a0 in cs:
        for k in range(n + 1):
            a = D2R(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# ---------------------------------------------------------------- 부품 빌더
class Part:
    def __init__(self, name, group):
        self.name = name
        self.group = group
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def _fin(self, verts, mat, bevel=0.0, segs=2, ang=35.0):
        idx = self.mi(mat)
        faces = set()
        for v in verts:
            faces.update(v.link_faces)
        for f in faces:
            f.material_index = idx
            f.smooth = True
        if bevel > 0:
            edges = set()
            for v in verts:
                edges.update(v.link_edges)
            sel = [e for e in edges if e.is_manifold and e.calc_face_angle(0.0) > D2R(ang)]
            if sel:
                bmesh.ops.bevel(self.bm, geom=sel, offset=bevel, offset_type="OFFSET", segments=segs,
                                profile=0.5, affect="EDGES", clamp_overlap=True, material=-1)

    # --- 기본 도형
    def box(self, mat, size, loc, rot=None, bevel=0.002, segs=2):
        M = TRS(loc, rot, size)
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)
        b = min(bevel, 0.42 * min(size))
        self._fin(r["verts"], mat, b, segs)

    def box_mm(self, mat, lo, hi, bevel=0.002, segs=2):
        lo, hi = Vector(lo), Vector(hi)
        self.box(mat, tuple(hi - lo), tuple((lo + hi) / 2), None, bevel, segs)

    def cyl(self, mat, r, h, loc, rot=None, segs=24, bevel=0.0015, bsegs=2, r2=None):
        M = TRS(loc, rot)
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r,
                                    radius2=r if r2 is None else r2, depth=h, matrix=M)
        b = min(bevel, 0.4 * h, 0.4 * min(r, r if r2 is None else r2) if (r2 is None or r2 > 0) else bevel)
        self._fin(res["verts"], mat, b, bsegs)

    def cyl_between(self, mat, p0, p1, r, segs=16, bevel=0.0, bsegs=2, r2=None, up=(0, 0, 1)):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        self.cyl(mat, r, d.length, (p0 + p1) / 2, frame_z(d, up), segs, bevel, bsegs, r2)

    def beam(self, mat, p0, p1, w, h, up=(0, 0, 1), bevel=0.003, segs=2, ext=0.0):
        """p0→p1 축 박스. w = 로컬 x, h = up 쪽."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length + 2 * ext
        self.box(mat, (w, h, L), (p0 + p1) / 2, frame_z(d, up), bevel, segs)

    def lathe(self, mat, prof, M, segs=32, bevel=0.0, bsegs=2, closed=False, ang=35.0):
        bm = self.bm
        rings = []
        allv = []
        for r, z in prof:
            if r <= 1e-7:
                ring = [bm.verts.new(M @ Vector((0, 0, z)))]
            else:
                ring = [bm.verts.new(M @ Vector((r * math.cos(2 * PI * j / segs), r * math.sin(2 * PI * j / segs), z)))
                        for j in range(segs)]
            rings.append(ring)
            allv += ring
        pairs = [(i, i + 1) for i in range(len(rings) - 1)]
        if closed:
            pairs.append((len(rings) - 1, 0))
        for i, k in pairs:
            A, B = rings[i], rings[k]
            if len(A) == 1 and len(B) == 1:
                continue
            for j in range(segs):
                j2 = (j + 1) % segs
                try:
                    if len(A) == 1:
                        bm.faces.new((A[0], B[j2], B[j]))
                    elif len(B) == 1:
                        bm.faces.new((A[j], A[j2], B[0]))
                    else:
                        bm.faces.new((A[j], A[j2], B[j2], B[j]))
                except ValueError:
                    pass
        self._fin(allv, mat, bevel, bsegs, ang)

    def ring(self, mat, r_in, r_out, h, M, segs=32, bevel=0.0):
        self.lathe(mat, [(r_in, -h / 2), (r_out, -h / 2), (r_out, h / 2), (r_in, h / 2)], M, segs, bevel, closed=True)

    def sweep(self, mat, pts, section, up=None, caps=True):
        pts = [Vector(p) for p in pts]
        T, N, B = path_frames(pts, up)
        bm = self.bm
        rings = []
        allv = []
        for i, p in enumerate(pts):
            ring = [bm.verts.new(p + B[i] * u + N[i] * v) for (u, v) in section]
            rings.append(ring)
            allv += ring
        n = len(section)
        faces = []
        for i in range(len(rings) - 1):
            A, C = rings[i], rings[i + 1]
            for j in range(n):
                j2 = (j + 1) % n
                try:
                    faces.append(bm.faces.new((A[j], A[j2], C[j2], C[j])))
                except ValueError:
                    pass
        if caps:
            for ring in (rings[0], rings[-1]):
                try:
                    faces.append(bm.faces.new(ring))
                except ValueError:
                    pass
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        self._fin(allv, mat, 0.0)

    def tube(self, mat, pts, r, sides=12, up=None, caps=True):
        self.sweep(mat, pts, circle2d(r, sides), up, caps)

    def plate(self, mat, outline, holes, t, M, bevel=0.0, segs=2):
        bm = self.bm
        edges = []
        allv = []
        for lp in [outline] + list(holes):
            vs = [bm.verts.new(M @ Vector((x, y, 0))) for x, y in lp]
            allv += vs
            for i in range(len(vs)):
                edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
        nrm = (M.to_3x3() @ Vector((0, 0, 1))).normalized()
        r = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=edges, normal=nrm)
        faces = [g for g in r["geom"] if isinstance(g, bmesh.types.BMFace)]
        ex = bmesh.ops.extrude_face_region(bm, geom=faces)
        nv = [g for g in ex["geom"] if isinstance(g, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=nrm * t, verts=nv)
        allv += nv
        fs = list({f for v in allv for f in v.link_faces})
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        self._fin(allv, mat, bevel, segs)

    # --- 체결·작은 부품
    def bolt(self, p, n, d=0.008, mat="steel_zinc", washer=True, flange=False):
        p = Vector(p)
        n = Vector(n).normalized()
        R = frame_z(n)
        wt = 0.0012 if washer else 0.0
        if washer:
            self.cyl(mat, d * 1.08, wt, p + n * (wt / 2), R, segs=12, bevel=0)
        if flange:
            self.cyl(mat, d * 1.0, d * 0.18, p + n * (wt + d * 0.09), R, segs=12, bevel=d * 0.05, bsegs=1)
            wt += d * 0.18
        hh = d * 0.6
        self.cyl(mat, d * 0.8, hh, p + n * (wt + hh / 2), R, segs=6, bevel=d * 0.09, bsegs=1)

    def bolt_circle(self, center, axis, r, count, d=0.007, phase=0.0, mat="steel_zinc", skip=None):
        axis = Vector(axis).normalized()
        R = frame_z(axis)
        for i in range(count):
            a = phase + 2 * PI * i / count
            if skip and skip(a):
                continue
            p = Vector(center) + (R.to_3x3() @ Vector((r * math.cos(a), r * math.sin(a), 0)))
            self.bolt(p, axis, d, mat)

    def clamp(self, p, t, r, w=0.008):
        """호스 클램프: 띠 + 나사 하우징."""
        R = frame_z(t)
        self.ring("steel_zinc", r * 0.98, r + 0.0018, w, at(p, R), segs=20)
        side = R.to_3x3() @ Vector((1, 0, 0))
        self.box("steel_zinc", (0.009, 0.007, w * 1.1), p + side * (r + 0.004), R, bevel=0.0008)

    def connector(self, p, d, size=(0.03, 0.02, 0.025), mat="plastic_black", up=(0, 0, 1)):
        """작은 신호 커넥터(몸통 + 래치)."""
        R = frame_z(d, up)
        p = Vector(p)
        dz = R.to_3x3() @ Vector((0, 0, 1))
        dy = R.to_3x3() @ Vector((0, 1, 0))
        self.box(mat, (size[0], size[1], size[2]), p + dz * size[2] / 2, R, bevel=0.0015)
        self.box(mat, (size[0] * 0.4, 0.004, size[2] * 0.6), p + dz * size[2] * 0.45 + dy * (size[1] / 2 + 0.002), R, bevel=0.0008)
        self.box("plastic_gray", (size[0] * 0.8, size[1] * 0.8, 0.006), p + dz * (size[2] + 0.003), R, bevel=0.001)

    def bushing(self, p, axis, r, L, mat_outer="steel_ecoat_black"):
        R = frame_z(axis)
        M = at(p, R)
        self.ring(mat_outer, r * 0.82, r, L, M, segs=20, bevel=0.0012)
        self.ring("rubber_black", r * 0.45, r * 0.82, L * 0.92, M, segs=20)
        self.ring("steel_zinc", r * 0.30, r * 0.45, L * 1.06, M, segs=16)

    def coil_spring(self, mat, M, R, wire, z0, z1, turns, segs_per_turn=20):
        pts = []
        n = int(turns * segs_per_turn)
        for i in range(n + 1):
            t = i / n
            a = 2 * PI * turns * t
            # 양 끝 0.8바퀴는 피치를 줄여 평평한 끝감김
            e = 0.8 / turns
            if t < e:
                zt = (t / e) ** 1.0 * 0.35 * e
            elif t > 1 - e:
                zt = 1 - ((1 - t) / e) * 0.35 * e
            else:
                zt = 0.35 * e + (t - e) / (1 - 2 * e) * (1 - 0.7 * e)
            z = z0 + (z1 - z0) * zt
            pts.append(M @ Vector((R * math.cos(a), R * math.sin(a), z)))
        self.tube(mat, pts, wire, sides=10)

    def boot(self, mat, M, r0, r1, z0, z1, pleats, amp=0.25, segs=24):
        prof = [(r0 * 0.8, z0), (r0, z0)]
        n = pleats * 2
        for i in range(1, n):
            t = i / n
            r = r0 + (r1 - r0) * t
            rr = r * (1 + amp) if i % 2 == 1 else r
            prof.append((rr, z0 + (z1 - z0) * t))
        prof += [(r1, z1), (r1 * 0.8, z1)]
        self.lathe(mat, prof, M, segs, closed=True)

    # --- 마무리
    def build(self, collection, center_origin=True):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        for f in self.bm.faces:
            f.smooth = True
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(MATS[m])
        me.set_sharp_from_angle(angle=D2R(32))
        obj = bpy.data.objects.new(self.name, me)
        collection.objects.link(obj)
        apply_weighted_normals(obj)
        if center_origin:
            me = obj.data
            if len(me.vertices):
                lo = Vector((1e9, 1e9, 1e9))
                hi = Vector((-1e9, -1e9, -1e9))
                for v in me.vertices:
                    for k in range(3):
                        lo[k] = min(lo[k], v.co[k])
                        hi[k] = max(hi[k], v.co[k])
                c = (lo + hi) / 2
                me.transform(Matrix.Translation(-c))
                obj.location = c
        obj["part"] = self.name
        obj["group"] = self.group
        return obj


def apply_weighted_normals(obj):
    mod = obj.modifiers.new("wn", "WEIGHTED_NORMAL")
    mod.mode = "FACE_AREA"
    mod.weight = 50
    mod.keep_sharp = True
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me2 = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    obj.modifiers.remove(mod)
    obj.data = me2
    nm = old.name
    bpy.data.meshes.remove(old)
    me2.name = nm


# ================================================================ 배터리 레이아웃
MOD_D = 0.106     # 모듈 x 깊이(셀 적층 방향)
MOD_H = 0.105
MOD_CELL_Y = 0.28  # 셀 반길이
MOD_Y_C = 0.34    # 모듈 중심 |y|
BAYS = 8
MOD_GAP = 0.004
CM_W = 0.022       # 크로스멤버 폭
CM_CLR = 0.003
MARGIN = 0.004
WALL = 0.025
BMS_ZONE = 0.11
PACK_XR = -1.046   # 팩 길이 2.09: 앞뒤 끝이 휠아치 가장자리(x≈±1.08, ioniq6.glb)보다 안쪽
Z_FLOOR = 0.150
Z_FLOOR_T = 0.157
Z_CP_T = 0.166      # 냉각판 윗면
Z_MOD = 0.172       # 모듈 바닥
Z_COVER = 0.283     # 덮개 아랫면
SILL_IN = 0.665
SILL_OUT = 0.745

X_IN0 = PACK_XR + WALL                     # 내부 시작
BAY_LEN = 2 * MOD_D + MOD_GAP
X_BAY0 = X_IN0 + MARGIN
BAY_X = []        # 각 베이 시작 x
CM_X = []         # 크로스멤버 중심 x
_x = X_BAY0
for b in range(BAYS):
    BAY_X.append(_x)
    _x += BAY_LEN
    if b < BAYS - 1:
        CM_X.append(_x + CM_CLR + CM_W / 2)
        _x += CM_W + 2 * CM_CLR
X_MOD_END = _x + MARGIN
X_BMS_CM = X_MOD_END + CM_W / 2              # BMS 구역 앞 크로스멤버
X_IN1 = X_MOD_END + BMS_ZONE
PACK_XF = X_IN1 + WALL

MODULE_XFORMS = []   # (name, loc, rotz)
for b in range(BAYS):
    for k in range(2):
        xc = BAY_X[b] + MOD_D / 2 + k * (MOD_D + MOD_GAP)
        for side in (1, -1):
            MODULE_XFORMS.append((xc, side * MOD_Y_C, k))
MODULE_XFORMS.sort(key=lambda t: (-t[0], -t[1]))


def module_world(xc, yc, k):
    rz = PI if k == 1 else 0.0
    return Matrix.Translation((xc, yc, Z_MOD)) @ Euler((0, 0, rz)).to_matrix().to_4x4()


# ================================================================ 배터리
def build_module():
    p = Part("module_mesh", "battery")
    D, H = MOD_D, MOD_H
    ep = 0.007
    Yc = MOD_CELL_Y
    # 바닥판
    p.box("alu_anodized", (D, 2 * Yc + 0.01, 0.005), (0, 0, 0.0025), bevel=0.0012)
    # 셀 12장
    inner = D - 2 * ep
    pitch = inner / 12
    for i in range(12):
        x = -inner / 2 + pitch * (i + 0.5)
        p.box("module_case", (pitch - 0.0009, 2 * Yc, H - 0.012), (x, 0, 0.005 + (H - 0.012) / 2), bevel=0.0013, segs=2)
    # 엔드플레이트(x 양끝) + 가로 리브 + 너트
    for sx in (1, -1):
        x = sx * (D / 2 - ep / 2)
        p.box("alu_cast", (ep, 2 * Yc + 0.008, H - 0.004), (x, 0, (H - 0.004) / 2), bevel=0.0015)
        for z in (0.025, 0.055, 0.085):
            p.box("alu_cast", (0.004, 2 * Yc - 0.03, 0.006), (x + sx * (ep / 2 + 0.002), 0, z), bevel=0.0015)
        for y in (-Yc + 0.02, Yc - 0.02):
            for z in (0.018, H - 0.022):
                p.bolt((x + sx * ep / 2, y, z), (sx, 0, 0), 0.0055, washer=False)
    # 고정 귀(−x 쪽만: 크로스멤버 쪽)
    for y in (-0.21, 0.21):
        p.box("alu_cast", (0.016, 0.03, 0.005), (-D / 2 - 0.006, y, H - 0.012), bevel=0.0012)
        p.bolt((-D / 2 - 0.008, y, H - 0.0095), (0, 0, 1), 0.006)
    # 압축 밴드 2줄
    for y in (-0.15, 0.15):
        p.box("steel_zinc", (D + 0.002, 0.018, 0.0012), (0, y, H - 0.0065), bevel=0.0004, segs=1)
        for sx in (1, -1):
            p.box("steel_zinc", (0.0012, 0.018, H - 0.03), (sx * (D / 2 + 0.0006), y, H / 2), bevel=0.0004, segs=1)
    # 끝단 버스바 커버(y 양끝) + 구리 버스바 + 단자 + 커넥터
    for sy in (1, -1):
        yc = sy * (Yc + 0.0125)
        p.box("plastic_black", (D - 0.004, 0.025, H - 0.01), (0, yc, 0.005 + (H - 0.01) / 2), bevel=0.0025)
        # 창(어두운 홈) + 구리 띠
        for xo in (-0.028, 0.0, 0.028):
            p.box("copper_busbar", (0.014, 0.003, 0.05), (xo, sy * (Yc + 0.0255), 0.045), bevel=0.0007)
        # 위 단자(구리판 + 볼트)
        p.box("copper_busbar", (0.03, 0.022, 0.003), (0.022, sy * (Yc + 0.012), H + 0.0015), bevel=0.0007)
        p.bolt((0.022, sy * (Yc + 0.012), H + 0.003), (0, 0, 1), 0.006)
        p.box("plastic_gray", (0.026, 0.02, 0.006), (-0.022, sy * (Yc + 0.012), H + 0.002), bevel=0.0012)
        # 감지 커넥터
        p.connector((0.0, sy * (Yc + 0.025), 0.072), (0, sy, 0), (0.026, 0.014, 0.014))
    return p


def build_pack_tray(col):
    p = Part("pack_tray", "battery")
    zt = Z_COVER - 0.003
    x0, x1 = PACK_XR, PACK_XF
    L = x1 - x0
    xc = (x0 + x1) / 2
    # 바닥판
    p.box_mm("alu_cast", (x0 + 0.01, -SILL_IN - 0.01, Z_FLOOR), (x1 - 0.01, SILL_IN + 0.01, Z_FLOOR_T), bevel=0.002)
    # 아래 보강 비드(세로 6줄 + 가로)
    for y in (-0.56, -0.34, -0.12, 0.12, 0.34, 0.56):
        p.box_mm("alu_cast", (x0 + 0.05, y - 0.016, Z_FLOOR - 0.005), (x1 - 0.05, y + 0.016, Z_FLOOR + 0.0005), bevel=0.0018)
    for xcm in CM_X + [X_BMS_CM]:
        p.box_mm("alu_cast", (xcm - 0.02, -SILL_IN + 0.02, Z_FLOOR - 0.004), (xcm + 0.02, SILL_IN - 0.02, Z_FLOOR + 0.0005), bevel=0.0015)
    # 바닥판 둘레 볼트(아래 방향)
    nb = 22
    for i in range(nb):
        x = x0 + 0.04 + i * (L - 0.08) / (nb - 1)
        for y in (-SILL_IN + 0.012, SILL_IN - 0.012):
            p.bolt((x, y, Z_FLOOR), (0, 0, -1), 0.007)
    for i in range(1, 12):
        y = -SILL_IN + 0.012 + i * (2 * SILL_IN - 0.024) / 12
        for x in (x0 + 0.03, x1 - 0.03):
            p.bolt((x, y, Z_FLOOR), (0, 0, -1), 0.007)
    for xcm in CM_X + [X_BMS_CM]:
        for y in (-0.56, -0.34, -0.12, 0.12, 0.34, 0.56):
            p.bolt((xcm, y + 0.035, Z_FLOOR - 0.004), (0, 0, -1), 0.0065)
    # 아래 드레인/벤트 플러그
    for (x, y) in ((x0 + 0.3, 0.45), (x1 - 0.4, -0.45), (0.0, 0.0)):
        p.cyl("plastic_black", 0.016, 0.006, (x, y, Z_FLOOR - 0.003), segs=16, bevel=0.0015)
    # 사이드 실(다중 챔버 압출 단면)
    for sy in (1, -1):
        yi, yo = sy * SILL_IN, sy * SILL_OUT
        ym = (yi + yo) / 2
        w = SILL_OUT - SILL_IN
        h0, h1 = Z_FLOOR, zt
        for (yy, ww) in ((yi + sy * 0.0025, 0.005), (yo - sy * 0.0025, 0.005)):
            p.box("alu_anodized", (L, ww, h1 - h0), (xc, yy, (h0 + h1) / 2), bevel=0.0015)
        for z in (h0 + 0.003, h1 - 0.003, 0.215):
            p.box("alu_anodized", (L - 0.003, w - 0.002, 0.005), (xc, ym, z), bevel=0.0012)
        # 대각 웹
        ang = math.atan2(0.215 - h0, w) * sy
        p.box("alu_anodized", (L - 0.005, 0.004, math.hypot(w, 0.215 - h0) - 0.004), (xc, ym, (h0 + 0.215) / 2), (ang - sy * PI / 2 + PI / 2, 0, 0), bevel=0.001)
        ang2 = math.atan2(h1 - 0.215, w) * sy
        p.box("alu_anodized", (L - 0.005, 0.004, math.hypot(w, h1 - 0.215) - 0.004), (xc, ym, (h1 + 0.215) / 2), (-ang2 + PI, 0, 0), bevel=0.001)
        # 바깥 차체 체결 플랜지 + 슬리브 + 볼트
        p.box("alu_anodized", (L - 0.06, 0.04, 0.008), (xc, yo + sy * 0.02, 0.209), bevel=0.0025)
        for i in range(8):
            x = x0 + 0.12 + i * (L - 0.24) / 7
            p.box("alu_anodized", (0.008, 0.04, 0.05), (x + 0.03, yo + sy * 0.02, 0.188), bevel=0.0015)
            p.box("alu_anodized", (0.008, 0.04, 0.05), (x - 0.03, yo + sy * 0.02, 0.188), bevel=0.0015)
            p.cyl("steel_zinc", 0.011, 0.05, (x, yo + sy * 0.022, 0.188), segs=16, bevel=0.0012)
            p.bolt((x, yo + sy * 0.022, 0.2132), (0, 0, 1), 0.011, flange=True)
            p.cyl("steel_zinc", 0.006, 0.02, (x, yo + sy * 0.022, 0.158), segs=8, bevel=0.0008)
    # 앞·뒤 벽(리브)
    for (xa, xb, sx) in ((x0, x0 + WALL, -1), (x1 - WALL, x1, 1)):
        p.box_mm("alu_cast", (xa, -SILL_IN, Z_FLOOR), (xb, SILL_IN, zt), bevel=0.003)
        xo = xb if sx > 0 else xa
        for z in (0.185, 0.235):
            p.box("alu_cast", (0.008, 2 * SILL_IN - 0.06, 0.008), (xo + sx * 0.004, 0, z), bevel=0.0025)
        for y in (-0.55, -0.33, -0.11, 0.11, 0.33, 0.55):
            p.box("alu_cast", (0.009, 0.007, zt - Z_FLOOR - 0.03), (xo + sx * 0.0045, y, (Z_FLOOR + zt) / 2), bevel=0.0022)
    # 가운데 세로 레일
    p.box_mm("alu_anodized", (X_IN0, -0.015, Z_CP_T), (X_MOD_END, 0.015, 0.25), bevel=0.002)
    p.box_mm("alu_anodized", (X_IN0, -0.022, 0.246), (X_MOD_END, 0.022, 0.252), bevel=0.0015)
    # 크로스멤버(햇 단면 + 상부 플랜지 + 모듈 보스)
    for xcm in CM_X + [X_BMS_CM]:
        for sy in (1, -1):
            ya, yb = sy * 0.015, sy * SILL_IN
            lo, hi = min(ya, yb), max(ya, yb)
            p.box_mm("alu_anodized", (xcm - CM_W / 2, lo, Z_CP_T), (xcm + CM_W / 2, hi, 0.262), bevel=0.0022)
            p.box_mm("alu_anodized", (xcm - CM_W / 2 - 0.007, lo, 0.262), (xcm + CM_W / 2 + 0.007, hi, 0.266), bevel=0.0015)
            p.box_mm("alu_anodized", (xcm - CM_W / 2 - 0.006, lo, Z_CP_T), (xcm + CM_W / 2 + 0.006, hi, Z_CP_T + 0.004), bevel=0.0012)
            if xcm != X_BMS_CM:
                for yy in (0.13, 0.55):
                    p.cyl("alu_cast", 0.009, 0.004, (xcm, sy * yy, 0.268), segs=16, bevel=0.001)
    # 덮개 체결용 너트 인서트(실 윗면)
    return p.build(col)


def pack_perimeter_points(step=0.11):
    pts = []
    x0, x1 = PACK_XR + 0.03, PACK_XF - 0.03
    n = int((x1 - x0) / step)
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        for sy in (1, -1):
            pts.append((x, sy * (SILL_IN + 0.04)))
    ny = int((2 * SILL_IN) / step)
    for i in range(1, ny):
        y = -SILL_IN + 2 * SILL_IN * i / ny
        for x in (PACK_XR + 0.015, PACK_XF - 0.015):
            pts.append((x, y))
    return pts


def build_pack_cover(col):
    p = Part("pack_cover", "battery")
    x0, x1 = PACK_XR + 0.003, PACK_XF - 0.003
    zb, zt = Z_COVER, Z_COVER + 0.004
    xc = (x0 + x1) / 2
    p.box_mm("cover_pressed", (x0, -SILL_OUT + 0.003, zb), (x1, SILL_OUT - 0.003, zt), bevel=0.002)
    # 가장자리 스커트
    p.box_mm("cover_pressed", (x0, SILL_OUT - 0.007, zb - 0.008), (x1, SILL_OUT - 0.003, zt), bevel=0.0012)
    p.box_mm("cover_pressed", (x0, -SILL_OUT + 0.003, zb - 0.008), (x1, -SILL_OUT + 0.007, zt), bevel=0.0012)
    # 프레스 필로(베이마다 좌우)
    for b in range(BAYS):
        bx = BAY_X[b] + BAY_LEN / 2
        for sy in (1, -1):
            p.box("cover_pressed", (BAY_LEN - 0.02, 0.56, 0.008), (bx, sy * 0.345, zt), bevel=0.0035, segs=3)
            # 가로 비드(y 방향) 1줄 + 모서리 딤플 4
            p.box("cover_pressed", (0.014, 0.50, 0.006), (bx, sy * 0.345, zt + 0.004), bevel=0.0028, segs=2)
            for (u, v) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
                p.cyl("cover_pressed", 0.008, 0.004, (bx + u * (BAY_LEN / 2 - 0.035), sy * 0.345 + v * 0.245, zt + 0.004), segs=16, bevel=0.0015)
    # 가운데 세로 비드
    p.box_mm("cover_pressed", (X_IN0 + 0.02, -0.02, zt - 0.001), (X_MOD_END - 0.02, 0.02, zt + 0.004), bevel=0.0025, segs=3)
    # BMS 구역 볼록판
    p.box_mm("cover_pressed", (X_MOD_END + 0.015, -0.5, zt - 0.002), (X_IN1 - 0.01, 0.5, zt + 0.012), bevel=0.006, segs=3)
    # 경고 라벨
    p.box("label_yellow", (0.09, 0.07, 0.0012), (X_MOD_END + 0.075, 0.25, zt + 0.0125), bevel=0.0005, segs=1)
    p.box("plastic_black", (0.05, 0.004, 0.0005), (X_MOD_END + 0.075, 0.25, zt + 0.0133), (0, 0, D2R(90)), bevel=0)
    p.box("label_white", (0.12, 0.08, 0.0012), (X_MOD_END + 0.075, -0.25, zt + 0.0125), bevel=0.0005, segs=1)
    p.box("label_yellow", (0.07, 0.05, 0.0012), (BAY_X[0] + 0.1, 0.345, zt + 0.0045), bevel=0.0005, segs=1)
    # 볼트 줄
    for (x, y) in pack_perimeter_points():
        p.bolt((x, y, zt), (0, 0, 1), 0.0075)
    for xcm in CM_X:
        for y in (-0.13, 0.13):
            p.bolt((xcm, y, zt), (0, 0, 1), 0.007)
    return p.build(col)


def build_cooling_plate(col):
    p = Part("cooling_plate", "battery")
    xa, xb = X_IN0 + 0.004, X_MOD_END + 0.06
    for sy in (1, -1):
        p.box_mm("cooling_plate", (xa, min(sy * 0.02, sy * (SILL_IN - 0.006)), Z_FLOOR_T + 0.001),
                 (xb, max(sy * 0.02, sy * (SILL_IN - 0.006)), Z_CP_T), bevel=0.0015)
        # 서펜타인 채널(6 왕복)
        lanes = [0.06 + i * 0.105 for i in range(6)]
        pts = []
        xs, xe = xa + 0.04, X_MOD_END - 0.03
        for i, y in enumerate(lanes):
            ya = sy * y
            if i % 2 == 0:
                seg = [(xe, ya), (xs, ya)]
            else:
                seg = [(xs, ya), (xe, ya)]
            if pts:
                # U턴 반원
                (px, py) = pts[-1]
                cx = px
                r = abs(ya - py) / 2
                cy = (py + ya) / 2
                sgn = -1 if px < 0 else 1
                for k in range(1, 8):
                    a = PI / 2 - PI * k / 8
                    pts.append((cx + sgn * r * math.cos(a), cy + (r * math.sin(a)) * (1 if py > ya else -1)))
            pts += seg
        # 앞쪽 매니폴드로 연결
        pts = [(xb - 0.01, sy * 0.06)] + pts + [(xe + 0.03, sy * lanes[-1]), (xe + 0.05, sy * 0.06 * 0)]
        P = [Vector((x, y, Z_CP_T)) for (x, y) in pts]
        P3 = []
        for v in P:
            if not P3 or (v - P3[-1]).length > 1e-4:
                P3.append(v)
        p.sweep("cooling_plate", P3, rrect2d(0.022, 0.009, 0.004, 2), up=(0, 0, 1))
        # 채널 사이 스폿 용접점 줄
        for i in range(5):
            y = sy * (lanes[i] + 0.0525)
            for k in range(14):
                x = xs + 0.06 + k * (xe - xs - 0.12) / 13
                p.cyl("cooling_plate", 0.004, 0.001, (x, y, Z_CP_T + 0.0005), segs=8, bevel=0)
    # 앞 매니폴드(가로 파이프) + 입출구 포트 2개(앞벽 관통)
    xm = X_MOD_END + 0.045
    p.tube("alu_pipe", [Vector((xm, -0.62, Z_CP_T + 0.012)), Vector((xm, 0.62, Z_CP_T + 0.012))], 0.011, 20)
    p.tube("alu_pipe", [Vector((xm + 0.03, -0.62, Z_CP_T + 0.012)), Vector((xm + 0.03, 0.62, Z_CP_T + 0.012))], 0.011, 20)
    for y in (-0.62, 0.62):
        for xo in (0, 0.03):
            p.cyl("alu_pipe", 0.013, 0.004, (xm + xo, y, Z_CP_T + 0.012), RZ2Y, segs=20, bevel=0.001)
    for (y, xo) in ((-0.12, 0.0), (-0.22, 0.03)):
        pts = [Vector((xm + xo, y, Z_CP_T + 0.012)), Vector((xm + xo + 0.01, y, Z_CP_T + 0.012)),
               Vector((PACK_XF + 0.03, y, Z_CP_T + 0.012))]
        p.tube("alu_pipe", spline(pts, 0.01), 0.010, 18)
        # 비드·퀵커넥터
        p.cyl("alu_pipe", 0.0125, 0.004, (PACK_XF + 0.012, y, Z_CP_T + 0.012), RZ2X, segs=20, bevel=0.0012)
        p.cyl("plastic_black", 0.016, 0.026, (PACK_XF + 0.04, y, Z_CP_T + 0.012), RZ2X, segs=20, bevel=0.002)
        p.box("plastic_gray", (0.006, 0.036, 0.008), (PACK_XF + 0.034, y, Z_CP_T + 0.03), bevel=0.0015)
    return p.build(col)


def build_modules(col):
    mod = build_module()
    proto = mod.build(col, center_origin=False)
    mesh = proto.data
    bpy.data.objects.remove(proto)
    parent = bpy.data.objects.new("modules", None)
    col.objects.link(parent)
    parent.empty_display_size = 0.2
    pc = Vector(((PACK_XR + X_MOD_END) / 2, 0, Z_MOD))
    parent.location = pc
    parent["part"] = "modules"
    parent["group"] = "battery"
    objs = []
    for i, (xc, yc, k) in enumerate(MODULE_XFORMS):
        o = bpy.data.objects.new("module_%02d" % i, mesh)
        col.objects.link(o)
        o.parent = parent
        o.location = Vector((xc, yc, Z_MOD)) - pc
        o.rotation_euler = (0, 0, PI if k == 1 else 0.0)
        o["part"] = "module"
        o["group"] = "battery"
        o["index"] = i
        objs.append(o)
    mesh.name = "module"
    return parent


def module_point(xc, yc, k, local):
    return module_world(xc, yc, k) @ Vector(local)


def build_bms(col):
    p = Part("bms", "battery")
    z0 = Z_FLOOR_T + 0.012
    xz0, xz1 = X_MOD_END + CM_W + 0.008, X_IN1 - 0.008
    # BMS(BMU) 알루미늄 박스
    xm = (xz0 + xz1) / 2
    p.box_mm("alu_cast", (xz0 + 0.005, 0.12, z0), (xz1 - 0.005, 0.42, z0 + 0.04), bevel=0.003)
    p.box_mm("alu_cast", (xz0 + 0.012, 0.13, z0 + 0.04), (xz1 - 0.012, 0.41, z0 + 0.046), bevel=0.0018)
    for i in range(6):
        y = 0.15 + i * 0.048
        p.box("alu_cast", (xz1 - xz0 - 0.04, 0.006, 0.004), (xm, y, z0 + 0.048), bevel=0.0012)
    for (x, y) in ((xz0 + 0.01, 0.125), (xz1 - 0.01, 0.125), (xz0 + 0.01, 0.415), (xz1 - 0.01, 0.415)):
        p.bolt((x, y, z0 + 0.04), (0, 0, 1), 0.006)
    for y in (0.2, 0.28, 0.36):
        p.connector((xz0 + 0.004, y, z0 + 0.02), (-1, 0, 0), (0.03, 0.02, 0.016))
    # PRA(파워 릴레이 어셈블리)
    pa, pb = (xz0, -0.46, z0), (xz1, -0.06, z0 + 0.075)
    p.box_mm("plastic_black", pa, pb, bevel=0.004)
    p.box_mm("plastic_black", (xz0 + 0.004, -0.456, z0 + 0.075), (xz1 - 0.004, -0.064, z0 + 0.082), bevel=0.002)
    for y in (-0.40, -0.31):
        p.cyl("plastic_gray", 0.024, 0.03, (xm, y, z0 + 0.097), segs=24, bevel=0.003)
        p.cyl("plastic_black", 0.018, 0.006, (xm, y, z0 + 0.115), segs=24, bevel=0.0015)
        for sx in (-1, 1):
            p.box("copper_busbar", (0.012, 0.016, 0.004), (xm + sx * 0.03, y, z0 + 0.084), bevel=0.0008)
            p.bolt((xm + sx * 0.03, y, z0 + 0.086), (0, 0, 1), 0.006)
    p.box("label_white", (0.05, 0.03, 0.012), (xm, -0.22, z0 + 0.088), bevel=0.002)   # 퓨즈
    p.box("copper_busbar", (0.012, 0.11, 0.004), (xm, -0.15, z0 + 0.084), bevel=0.0008)
    p.connector((xm, -0.11, z0 + 0.082), (0, 0, 1), (0.03, 0.02, 0.014))
    # PRA → 앞 HV 커넥터 구리 버스바
    for y, h in ((0.17, 0.0), (0.23, 0.008)):
        pts = [Vector((xm + 0.03, -0.31 if y < 0.2 else -0.40, z0 + 0.088 + h)), Vector((xm + 0.03, -0.1, z0 + 0.09 + h)),
               Vector((xz1 - 0.01, y, z0 + 0.09 + h)), Vector((PACK_XF - 0.01, y, 0.225))]
        p.sweep("copper_busbar", spline(pts, 0.01), rrect2d(0.02, 0.004, 0.0012, 1), up=(0, 0, 1))
    # 감지 하네스(가운데 레일 위 + 모듈 가지)
    zh = 0.258
    for dy in (-0.006, 0.0, 0.006):
        p.tube("plastic_black", [Vector((X_IN0 + 0.02, dy, zh)), Vector((X_MOD_END + 0.05, dy, zh)), Vector((xz0 + 0.01, 0.2 + dy, z0 + 0.02))], 0.0035, 8)
    for xi in range(16):
        x = X_IN0 + 0.05 + xi * (X_MOD_END - X_IN0 - 0.08) / 15
        p.box("plastic_black", (0.012, 0.03, 0.008), (x, 0, zh), bevel=0.0015)
    for (xc, yc, k) in MODULE_XFORMS:
        sy = 1 if yc > 0 else -1
        # 모듈 안쪽 끝 커넥터 위치(월드)
        lp = (0.0, -sy * (MOD_CELL_Y + 0.025) if k == 0 else sy * (MOD_CELL_Y + 0.025), 0.079)
        cp = module_point(xc, yc, k, lp)
        pts = [Vector((xc, sy * 0.008, zh)), Vector((xc, sy * 0.02, zh - 0.004)), cp + Vector((0, -sy * 0.0, 0.03)), cp + Vector((0, sy * 0.012, 0.004))]
        p.tube("plastic_black", spline(pts, 0.008), 0.0022, 6)
    # 모듈 간 버스바(바깥쪽 끝: 베이 안 A↔B, 안쪽 끝: 베이 사이)
    zb = Z_MOD + MOD_H + 0.0045
    for sy in (1, -1):
        for b in range(BAYS):
            xa = BAY_X[b] + MOD_D / 2
            xbb = xa + MOD_D + MOD_GAP
            yo = sy * (MOD_Y_C + MOD_CELL_Y + 0.012)
            # A 단자(k=0) 로컬 x +0.022, B(k=1, 180°)는 −0.022 → 월드
            pa = Vector((xa + 0.022, yo, zb))
            pb = Vector((xbb - 0.022, yo, zb))
            p.beam("copper_busbar", pa, pb, 0.022, 0.003, up=(0, 0, 1), bevel=0.0008, ext=0.012)
            p.box("plastic_black", ((pb - pa).length * 0.6, 0.024, 0.0035), ((pa + pb) / 2), bevel=0.0012)
            if b < BAYS - 1:
                yi = sy * (MOD_Y_C - MOD_CELL_Y - 0.012)
                pa = Vector((xbb + 0.022, yi, zb))
                pb = Vector((BAY_X[b + 1] + MOD_D / 2 - 0.022, yi, zb))
                p.beam("copper_busbar", pa, pb, 0.022, 0.003, up=(0, 0, 1), bevel=0.0008, ext=0.012)
                p.box("plastic_black", ((pb - pa).length * 0.6, 0.024, 0.0035), ((pa + pb) / 2), bevel=0.0012)
    return p.build(col)


def build_pack_connector(col):
    p = Part("pack_connector", "battery")
    # 앞 HV 출력 커넥터(+x 면)
    xf = PACK_XF
    y0, z0 = 0.20, 0.222
    p.box_mm("alu_cast", (xf, y0 - 0.085, z0 - 0.045), (xf + 0.007, y0 + 0.085, z0 + 0.045), bevel=0.002)
    p.box_mm("hv_orange", (xf + 0.007, y0 - 0.065, z0 - 0.032), (xf + 0.045, y0 + 0.065, z0 + 0.032), bevel=0.005, segs=3)
    for y in (y0 - 0.03, y0 + 0.03):
        p.cyl("hv_orange", 0.019, 0.025, (xf + 0.055, y, z0), RZ2X, segs=24, bevel=0.003)
    p.box("plastic_gray", (0.012, 0.11, 0.01), (xf + 0.03, y0, z0 + 0.037), bevel=0.002)  # 잠금 레버
    p.cyl("hv_orange", 0.012, 0.02, (xf + 0.04, y0 - 0.1, z0 - 0.02), RZ2X, segs=20, bevel=0.002)   # 압축기용 소형
    for (y, z) in ((y0 - 0.075, z0 - 0.037), (y0 + 0.075, z0 - 0.037), (y0 - 0.075, z0 + 0.037), (y0 + 0.075, z0 + 0.037)):
        p.bolt((xf + 0.007, y, z), (1, 0, 0), 0.006)
    p.connector((xf + 0.007, y0 + 0.14, z0), (1, 0, 0), (0.035, 0.022, 0.025))
    # 뒤 HV 커넥터(−x 면): 위 2구 = 뒤 인버터, 아래 2구 = ICCU
    xr = PACK_XR
    y1 = 0.42
    p.box_mm("alu_cast", (xr - 0.007, y1 - 0.09, 0.168), (xr, y1 + 0.09, 0.268), bevel=0.002)
    p.box_mm("hv_orange", (xr - 0.045, y1 - 0.07, 0.175), (xr - 0.007, y1 + 0.07, 0.262), bevel=0.005, segs=3)
    for z in (0.240, 0.197):
        for y in (y1 - 0.03, y1 + 0.03):
            p.cyl("hv_orange", 0.017, 0.022, (xr - 0.055, y, z), RZ2X, segs=24, bevel=0.003)
    for (y, z) in ((y1 - 0.08, 0.175), (y1 + 0.08, 0.175), (y1 - 0.08, 0.26), (y1 + 0.08, 0.26)):
        p.bolt((xr - 0.007, y, z), (-1, 0, 0), 0.006)
    p.connector((xr - 0.007, y1 - 0.15, 0.22), (-1, 0, 0), (0.035, 0.022, 0.025))
    return p.build(col)


# 케이블 끝점(다른 부품과 공유)
PACK_F_SOCK = [Vector((PACK_XF + 0.067, 0.17, 0.222)), Vector((PACK_XF + 0.067, 0.23, 0.222))]
PACK_F_SMALL = Vector((PACK_XF + 0.05, 0.10, 0.202))
PACK_R_SOCK_INV = [Vector((PACK_XR - 0.066, 0.39, 0.240)), Vector((PACK_XR - 0.066, 0.45, 0.240))]
PACK_R_SOCK_ICCU = [Vector((PACK_XR - 0.066, 0.39, 0.197)), Vector((PACK_XR - 0.066, 0.45, 0.197))]

# ================================================================ PE 공통
RM = dict(ax=Vector((-1.27, 0, 0.37)), r=0.122, y0=-0.10, y1=0.26)      # 뒤 모터
FM = dict(ax=Vector((1.635, 0, 0.405)), r=0.104, y0=-0.20, y1=0.08)     # 앞 모터


def motor(p, ax, r, y0, y1, flip, mats=("alu_cast",)):
    """y축 원통형 모터. flip=True면 감속기 쪽이 +y(앞), 끝 커버가 −y."""
    L = y1 - y0
    if not flip:
        M = at((ax.x, y0, ax.z), RZ2Y)       # 로컬 z 0 = 감속기 맞댐면(y0)
        sgn = 1
    else:
        M = at((ax.x, y1, ax.z), Euler((PI / 2, 0, 0)).to_matrix().to_4x4())  # 로컬 z → −y
        sgn = -1
    prof = [(0.0, 0.0), (r - 0.012, 0.0), (r + 0.014, 0.0), (r + 0.014, 0.018), (r, 0.022)]
    for zc in (0.25, 0.55, 0.85):
        z = 0.022 + (L - 0.06) * zc
        prof += [(r, z - 0.008), (r + 0.006, z - 0.005), (r + 0.006, z + 0.005), (r, z + 0.008)]
    prof += [(r, L - 0.045), (r + 0.01, L - 0.042), (r + 0.01, L - 0.03), (r - 0.004, L - 0.028),
             (r - 0.006, L - 0.012), (r * 0.78, L - 0.004), (r * 0.42, L + 0.004), (r * 0.42, L + 0.016),
             (r * 0.25, L + 0.02), (0.0, L + 0.02)]
    p.lathe("alu_cast", prof, M, segs=64, bevel=0.0015, bsegs=2)
    # 축방향 냉각핀(윗부분은 인버터 자리라 비움)
    nf = 30
    for i in range(nf):
        a = 2 * PI * i / nf
        # 로컬 방향 → 월드에서 위(+z) 방향 판별
        d = (M.to_3x3() @ Vector((math.cos(a), math.sin(a), 0)))
        if d.z > 0.55:
            continue
        rr = r + 0.0065
        c = M @ Vector((rr * math.cos(a), rr * math.sin(a), 0.028 + (L - 0.078) / 2))
        R = M.to_3x3().to_4x4() @ Euler((0, 0, a)).to_matrix().to_4x4()
        p.box("alu_cast", (0.013, 0.0035, L - 0.09), c, R, bevel=0.0012, segs=1)
    # 끝 커버 볼트 · 맞댐 플랜지 볼트
    cz = M @ Vector((0, 0, L - 0.03))
    axis = (M.to_3x3() @ Vector((0, 0, 1))).normalized()
    p.bolt_circle(cz, axis, r + 0.002, 12, 0.0075, phase=0.13)
    p.bolt_circle(M @ Vector((0, 0, 0.018)), axis, r + 0.007, 14, 0.0075, phase=0.05)
    # 레졸버 커넥터 · 온도센서
    p.connector(M @ Vector((r * 0.55, r * 0.2, L - 0.0)), axis, (0.03, 0.02, 0.02))
    p.cyl("plastic_black", 0.008, 0.02, M @ Vector((-r * 0.3, r * 0.55, L + 0.008)), M.to_3x3().to_4x4(), segs=12, bevel=0.001)
    return M, L


def mount_lug(p, base, tip, axis, r_b):
    p.beam("alu_cast", base, tip, 0.05, 0.03, up=(0, 0, 1), bevel=0.004, segs=2)
    p.bushing(tip, axis, r_b, 0.05)


def reducer(p, mot_ax, out_ax, ya, yb, r_m, r_o, sgn):
    """감속기 하우징: 모터축 원통 + 출력축 원통 + 연결 몸통. ya→yb 범위(y)."""
    yA, yB = min(ya, yb), max(ya, yb)
    ymid_flange = ya + (yb - ya) * 0.45
    for (y0, y1, grow) in ((yA, yB, 0.0),):
        L = y1 - y0
        yc = (y0 + y1) / 2
        p.cyl("alu_cast", r_m, L, (mot_ax.x, yc, mot_ax.z), RZ2Y, segs=48, bevel=0.006, bsegs=3)
        p.cyl("alu_cast", r_o, L - 0.004, (out_ax.x, yc, out_ax.z), RZ2Y, segs=40, bevel=0.006, bsegs=3)
        d = Vector((mot_ax.x - out_ax.x, 0, mot_ax.z - out_ax.z))
        mid = (mot_ax + out_ax) / 2
        ang = math.atan2(d.z, d.x)
        p.box("alu_cast", (d.length, L - 0.009, 2 * min(r_m, r_o) * 0.98), (mid.x, yc, mid.z), (0, -ang, 0), bevel=0.006, segs=3)
    # 분할 플랜지
    fl = 0.012
    yf = ymid_flange
    p.cyl("alu_cast", r_m + 0.012, fl, (mot_ax.x, yf, mot_ax.z), RZ2Y, segs=48, bevel=0.002)
    p.cyl("alu_cast", r_o + 0.012, fl - 0.0015, (out_ax.x, yf, out_ax.z), RZ2Y, segs=40, bevel=0.002)
    d = Vector((mot_ax.x - out_ax.x, 0, mot_ax.z - out_ax.z))
    mid = (mot_ax + out_ax) / 2
    ang = math.atan2(d.z, d.x)
    p.box("alu_cast", (d.length, fl - 0.003, 2 * min(r_m, r_o) + 0.022), (mid.x, yf, mid.z), (0, -ang, 0), bevel=0.002)
    # 플랜지 볼트(바깥쪽 면, sgn 방향)
    nrm = Vector((0, sgn, 0))
    for (c, r, other, ro) in ((mot_ax, r_m + 0.005, out_ax, r_o), (out_ax, r_o + 0.005, mot_ax, r_m)):
        for i in range(14):
            a = 2 * PI * i / 14 + 0.1
            pt = Vector((c.x + r * math.cos(a), yf + sgn * fl / 2, c.z + r * math.sin(a)))
            if (Vector((pt.x, 0, pt.z)) - Vector((other.x, 0, other.z))).length < ro + 0.02:
                continue
            # 연결 몸통 안쪽이면 생략
            rel = Vector((pt.x - out_ax.x, pt.z - out_ax.z))
            dd = Vector((d.x, d.z)).normalized()
            along = rel.dot(dd)
            perp = abs(rel.x * dd.y - rel.y * dd.x)
            if 0 < along < d.length and perp < min(r_m, r_o) - 0.005:
                continue
            p.bolt(pt, nrm, 0.0068)
    # 바깥 면 방사 리브 + 출력 보스 + 실
    yo = yb if sgn > 0 else ya
    for i in range(7):
        a = 2 * PI * i / 7 + 0.3
        tip = Vector((out_ax.x + (r_o - 0.01) * math.cos(a), yo, out_ax.z + (r_o - 0.01) * math.sin(a)))
        base = Vector((out_ax.x, yo, out_ax.z))
        if tip.z < out_ax.z - r_o * 0.6 and False:
            continue
        p.beam("alu_cast", base, tip, 0.008, 0.012, up=(0, sgn, 0), bevel=0.0025)
    for i in range(6):
        a = 2 * PI * i / 6
        tip = Vector((mot_ax.x + (r_m - 0.012) * math.cos(a), yo, mot_ax.z + (r_m - 0.012) * math.sin(a)))
        p.beam("alu_cast", Vector((mot_ax.x, yo, mot_ax.z)), tip, 0.008, 0.012, up=(0, sgn, 0), bevel=0.0025)
    p.cyl("alu_cast", 0.05, 0.016, (mot_ax.x, yo + sgn * 0.008, mot_ax.z), RZ2Y, segs=32, bevel=0.003)
    M = at((out_ax.x, yo, out_ax.z), RZ2Y if sgn > 0 else Euler((PI / 2, 0, 0)).to_matrix().to_4x4())
    p.lathe("alu_cast", [(0.0, -0.001), (0.06, -0.001), (0.06, 0.012), (0.048, 0.02), (0.046, 0.034), (0.034, 0.036), (0.034, 0.042), (0.0, 0.042)], M, 40, bevel=0.0015)
    p.ring("rubber_black", 0.022, 0.036, 0.006, M @ Matrix.Translation((0, 0, 0.043)), 32)
    # 주입·배출 플러그, 브리더, 파킹락 액추에이터
    p.bolt((out_ax.x - r_o * 0.6, yo, out_ax.z - r_o * 0.55), (0, sgn, 0), 0.012, mat="steel_zinc", washer=True)
    p.bolt((mot_ax.x + r_m * 0.5, yo, mot_ax.z + r_m * 0.3), (0, sgn, 0), 0.012)
    yc = (ya + yb) / 2
    p.cyl("plastic_black", 0.007, 0.03, (mid.x, yc, mid.z + r_o + 0.01), segs=12, bevel=0.001)
    p.cyl("plastic_black", 0.011, 0.008, (mid.x, yc, mid.z + r_o + 0.028), segs=16, bevel=0.002)
    pk = Vector((out_ax.x - 0.03, yc, out_ax.z + r_o * 0.85))
    p.cyl("alu_cast", 0.024, 0.06, pk, RZ2X, segs=24, bevel=0.003)
    p.connector(pk + Vector((-0.03, 0, 0)), (-1, 0, 0), (0.028, 0.02, 0.018))
    return yf


def inverter(p, lo, hi, dc_face, dc_pos, dc_dir, cool_face_pts, cool_dir, sig_pos, sig_dir):
    lo, hi = Vector(lo), Vector(hi)
    p.box_mm("alu_cast", lo, (hi.x, hi.y, hi.z - 0.012), bevel=0.004, segs=3)
    # 덮개
    p.box_mm("alu_cast", (lo.x + 0.006, lo.y + 0.006, hi.z - 0.013), (hi.x - 0.006, hi.y - 0.006, hi.z), bevel=0.003, segs=2)
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    W, D = hi.x - lo.x, hi.y - lo.y
    for i in range(5):
        x = lo.x + 0.03 + i * (W - 0.06) / 4
        p.box("alu_cast", (0.006, D - 0.04, 0.006), (x, cy, hi.z + 0.002), bevel=0.0018)
    for i in range(3):
        y = lo.y + 0.04 + i * (D - 0.08) / 2
        p.box("alu_cast", (W - 0.04, 0.006, 0.005), (cx, y, hi.z + 0.0015), bevel=0.0016)
    # 덮개 볼트
    nx, ny = 5, 6
    for i in range(nx):
        x = lo.x + 0.012 + i * (W - 0.024) / (nx - 1)
        for y in (lo.y + 0.012, hi.y - 0.012):
            p.bolt((x, y, hi.z), (0, 0, 1), 0.006)
    for j in range(1, ny - 1):
        y = lo.y + 0.012 + j * (D - 0.024) / (ny - 1)
        for x in (lo.x + 0.012, hi.x - 0.012):
            p.bolt((x, y, hi.z), (0, 0, 1), 0.006)
    # 아래 다리
    for (x, y) in ((lo.x + 0.03, lo.y + 0.03), (hi.x - 0.03, lo.y + 0.03), (lo.x + 0.03, hi.y - 0.03), (hi.x - 0.03, hi.y - 0.03)):
        p.box("alu_cast", (0.03, 0.03, 0.03), (x, y, lo.z - 0.008), bevel=0.003)
    # DC 커넥터(주황)
    R = frame_z(dc_dir)
    dc_pos = Vector(dc_pos)
    dz = Vector(dc_dir).normalized()
    side = R.to_3x3() @ Vector((1, 0, 0))
    p.box("hv_orange", (0.11, 0.05, 0.03), dc_pos + dz * 0.015, R, bevel=0.004, segs=3)
    for s in (-1, 1):
        p.cyl("hv_orange", 0.017, 0.02, dc_pos + dz * 0.04 + side * s * 0.03, R, segs=24, bevel=0.003)
    p.box("plastic_gray", (0.09, 0.008, 0.012), dc_pos + dz * 0.02 + (R.to_3x3() @ Vector((0, 0.028, 0))), R, bevel=0.0015)
    # 냉각수 포트
    for cp in cool_face_pts:
        cp = Vector(cp)
        cd = Vector(cool_dir).normalized()
        Rc = frame_z(cd)
        p.cyl("alu_cast", 0.016, 0.008, cp + cd * 0.004, Rc, segs=20, bevel=0.002)
        p.cyl("alu_pipe", 0.0095, 0.03, cp + cd * 0.023, Rc, segs=20, bevel=0.001)
        p.ring("alu_pipe", 0.009, 0.0115, 0.004, at(cp + cd * 0.03, Rc), 20)
    p.connector(sig_pos, sig_dir, (0.045, 0.024, 0.028))
    p.connector(Vector(sig_pos) + Vector((0, 0, -0.0)) + (frame_z(sig_dir).to_3x3() @ Vector((0.055, 0, 0))), sig_dir, (0.03, 0.02, 0.022))


def cv_shaft(p, p_in, p_out, r_in=0.05, r_out=0.047):
    p_in, p_out = Vector(p_in), Vector(p_out)
    d = p_out - p_in
    L = d.length
    M = at(p_in, frame_z(d))
    # 안쪽 트라이포드 하우징
    p.lathe("alu_cast", [(0.0, 0.0), (0.03, 0.0), (0.03, 0.02), (r_in * 0.9, 0.03), (r_in, 0.045), (r_in, 0.085),
                         (r_in - 0.004, 0.092), (r_in * 0.7, 0.094), (0.0, 0.094)], M, 36, bevel=0.002)
    for k in range(3):
        a = 2 * PI * k / 3
        p.box("alu_cast", (0.014, 0.012, 0.045), M @ Vector(((r_in + 0.004) * math.cos(a), (r_in + 0.004) * math.sin(a), 0.065)),
              M.to_3x3().to_4x4() @ Euler((0, 0, a)).to_matrix().to_4x4(), bevel=0.003)
    # 안쪽 부츠 + 클램프
    zb0, zb1 = 0.09, 0.19
    p.boot("rubber_black", M, r_in * 0.92, 0.017, zb0, zb1, 6, amp=0.2)
    p.ring("steel_zinc", r_in * 0.9, r_in * 0.97, 0.008, M @ Matrix.Translation((0, 0, zb0 + 0.006)), 32)
    p.ring("steel_zinc", 0.0165, 0.0195, 0.007, M @ Matrix.Translation((0, 0, zb1 - 0.004)), 24)
    # 축
    za, zc = zb1 - 0.01, L - 0.16
    p.lathe("steel_ecoat_black", [(0.0, za), (0.0135, za), (0.0135, zc), (0.0, zc)], M, 20)
    p.ring("rubber_black", 0.0135, 0.026, 0.03, M @ Matrix.Translation((0, 0, (za + zc) / 2)), 24, bevel=0.003)  # 댐퍼
    # 바깥 부츠 + 조인트
    zo0, zo1 = L - 0.17, L - 0.075
    p.boot("rubber_black", M, 0.017, r_out * 0.9, zo0, zo1, 5, amp=0.22)
    p.ring("steel_zinc", 0.0165, 0.0195, 0.007, M @ Matrix.Translation((0, 0, zo0 + 0.004)), 24)
    p.ring("steel_zinc", r_out * 0.86, r_out * 0.93, 0.008, M @ Matrix.Translation((0, 0, zo1 - 0.006)), 32)
    p.lathe("alu_cast", [(0.0, L - 0.08), (r_out * 0.8, L - 0.08), (r_out, L - 0.06), (r_out, L - 0.035), (0.028, L - 0.01),
                         (0.026, L), (0.022, L + 0.035), (0.0, L + 0.035)], M, 36, bevel=0.002)
    p.cyl("steel_zinc", 0.017, 0.012, M @ Vector((0, 0, L + 0.04)), M.to_3x3().to_4x4(), segs=6, bevel=0.0015)


# ================================================================ 뒤 PE
R_OUT = Vector((XR, 0, AXLE_Z))


def build_rear_pe(col):
    out = []
    # 모터
    p = Part("rear_motor", "rear_pe")
    M, L = motor(p, RM["ax"], RM["r"], RM["y0"], RM["y1"], flip=False)
    ax = RM["ax"]
    for y in (-0.02, 0.18):
        mount_lug(p, Vector((ax.x + 0.08, y, ax.z - 0.06)), Vector((ax.x + 0.11, y, ax.z - 0.115)), (1, 0, 0), 0.026)
    mount_lug(p, Vector((ax.x - 0.06, 0.25, ax.z - 0.03)), Vector((ax.x - 0.09, 0.3, ax.z - 0.09)), (0, 1, 0), 0.026)
    out.append(p.build(col))
    # 감속기
    p = Part("rear_reducer", "rear_pe")
    reducer(p, ax, R_OUT, RM["y0"], -0.24, 0.142, 0.112, -1)
    # 왼쪽 중간축 하우징(출력축 따라 +y로) + 지지 브래킷
    p.lathe("alu_cast", [(0.0, -0.004), (0.05, -0.004), (0.05, 0.01), (0.034, 0.02), (0.03, 0.28), (0.042, 0.29),
                         (0.042, 0.31), (0.0, 0.31)], at((R_OUT.x, RM["y0"], R_OUT.z), RZ2Y), 32, bevel=0.0015)
    p.beam("alu_cast", Vector((R_OUT.x, 0.19, R_OUT.z)), Vector((ax.x - RM["r"] + 0.01, 0.19, ax.z)), 0.03, 0.05, up=(0, 1, 0), bevel=0.004)
    for z in (-0.02, 0.02):
        p.bolt((ax.x - RM["r"] - 0.02, 0.19 + 0.0, ax.z + z), (-1, 0, 0), 0.007)
    p.ring("rubber_black", 0.022, 0.034, 0.006, at((R_OUT.x, 0.212, R_OUT.z), RZ2Y), 32)
    mount_lug(p, Vector((R_OUT.x - 0.06, -0.17, R_OUT.z - 0.05)), Vector((R_OUT.x - 0.13, -0.17, R_OUT.z - 0.11)), (1, 0, 0), 0.028)
    out.append(p.build(col))
    # 인버터
    p = Part("rear_inverter", "rear_pe")
    lo = (ax.x - 0.135, -0.08, ax.z + RM["r"] + 0.012)
    hi = (ax.x + 0.125, 0.24, ax.z + RM["r"] + 0.082)
    zc = (lo[2] + hi[2]) / 2 - 0.004
    inverter(p, lo, hi, None, (ax.x - 0.06, 0.24, zc), (0, 1, 0),
             [(ax.x + 0.07, -0.08, zc), (ax.x - 0.02, -0.08, zc)], (0, -1, 0),
             (ax.x + 0.125, 0.10, zc), (1, 0, 0))
    out.append(p.build(col))
    # 구동축
    p = Part("rear_driveshafts", "rear_pe")
    cv_shaft(p, (XR, 0.215, AXLE_Z), (XR, KNUCKLE_Y - 0.04, AXLE_Z))
    cv_shaft(p, (XR, -0.285, AXLE_Z), (XR, -(KNUCKLE_Y - 0.04), AXLE_Z))
    out.append(p.build(col))
    return out


REAR_INV_DC = [Vector((RM["ax"].x - 0.09, 0.28, 0.537)), Vector((RM["ax"].x - 0.03, 0.28, 0.537))]
REAR_INV_COOL = [Vector((RM["ax"].x + 0.07, -0.11, 0.537)), Vector((RM["ax"].x - 0.02, -0.11, 0.537))]

# ================================================================ 앞 PE
F_OUT = Vector((XF, 0, AXLE_Z))


def build_front_pe(col):
    out = []
    ax = FM["ax"]
    p = Part("front_motor", "front_pe")
    motor(p, ax, FM["r"], FM["y0"], FM["y1"], flip=True)
    for y in (-0.16, -0.02):
        mount_lug(p, Vector((ax.x + 0.06, y, ax.z - 0.07)), Vector((ax.x + 0.10, y, ax.z - 0.12)), (1, 0, 0), 0.024)
    mount_lug(p, Vector((ax.x - 0.02, -0.19, ax.z - 0.02)), Vector((ax.x - 0.02, -0.25, ax.z - 0.06)), (0, 1, 0), 0.024)
    out.append(p.build(col))
    p = Part("front_reducer", "front_pe")
    reducer(p, ax, F_OUT, FM["y1"], 0.20, 0.124, 0.10, 1)
    # 오른쪽 중간축(−y로)
    p.lathe("alu_cast", [(0.0, -0.004), (0.045, -0.004), (0.045, 0.01), (0.03, 0.02), (0.027, 0.27), (0.038, 0.28),
                         (0.038, 0.3), (0.0, 0.3)], at((F_OUT.x, FM["y1"], F_OUT.z), Euler((PI / 2, 0, 0)).to_matrix().to_4x4()), 32, bevel=0.0015)
    p.beam("alu_cast", Vector((F_OUT.x, -0.20, F_OUT.z)), Vector((ax.x - FM["r"] + 0.01, -0.20, ax.z)), 0.03, 0.045, up=(0, 1, 0), bevel=0.004)
    p.ring("rubber_black", 0.02, 0.031, 0.006, at((F_OUT.x, -0.222, F_OUT.z), RZ2Y), 32)
    mount_lug(p, Vector((ax.x + 0.02, 0.17, ax.z + 0.05)), Vector((ax.x + 0.02, 0.26, ax.z + 0.09)), (0, 1, 0), 0.025)
    out.append(p.build(col))
    p = Part("front_inverter", "front_pe")
    lo = (ax.x - 0.11, -0.19, ax.z + FM["r"] + 0.01)
    hi = (ax.x + 0.10, 0.07, ax.z + FM["r"] + 0.072)
    zc = (lo[2] + hi[2]) / 2 - 0.004
    inverter(p, lo, hi, None, (lo[0], -0.02, zc), (-1, 0, 0),
             [(hi[0], -0.13, zc), (hi[0], -0.05, zc)], (1, 0, 0),
             (ax.x + 0.0, 0.07, zc), (0, 1, 0))
    out.append(p.build(col))
    p = Part("front_driveshafts", "front_pe")
    cv_shaft(p, (XF, 0.245, AXLE_Z), (XF, KNUCKLE_Y - 0.04, AXLE_Z), 0.046, 0.045)
    cv_shaft(p, (XF, -0.225, AXLE_Z), (XF, -(KNUCKLE_Y - 0.04), AXLE_Z), 0.046, 0.045)
    out.append(p.build(col))
    return out


FRONT_INV_DC = [Vector((FM["ax"].x - 0.11 - 0.04, -0.05, 0.534)), Vector((FM["ax"].x - 0.11 - 0.04, 0.01, 0.534))]
FRONT_INV_COOL = [Vector((FM["ax"].x + 0.10 + 0.032, -0.13, 0.534)), Vector((FM["ax"].x + 0.10 + 0.032, -0.05, 0.534))]

# ================================================================ 충전
ICCU_LO = Vector((-1.99, -0.05, 0.455))
ICCU_HI = Vector((-1.71, 0.31, 0.525))
# 충전구: 바깥면 중심·자세는 fit_charge_port()가 차체 외판 레이캐스트로 정한다(차체 파일이 없으면 아래 값).
CP_W, CP_H = 0.150, 0.165
CP = {"c": Vector((-1.95, -0.838, 0.845)), "R": frame_z((0.0, -0.80, 0.60), up=(0, 0, 1))}


def build_charging(col):
    out = []
    p = Part("iccu", "charging")
    lo, hi = ICCU_LO, ICCU_HI
    p.box_mm("alu_cast", lo, (hi.x, hi.y, hi.z - 0.01), bevel=0.004, segs=3)
    p.box_mm("alu_cast", (lo.x + 0.005, lo.y + 0.005, hi.z - 0.011), (hi.x - 0.005, hi.y - 0.005, hi.z), bevel=0.0025)
    # 위 방열 핀
    for i in range(14):
        y = lo.y + 0.03 + i * (hi.y - lo.y - 0.06) / 13
        p.box("alu_cast", (hi.x - lo.x - 0.07, 0.004, 0.014), ((lo.x + hi.x) / 2, y, hi.z + 0.006), bevel=0.0012, segs=1)
    for i in range(6):
        x = lo.x + 0.012 + i * (hi.x - lo.x - 0.024) / 5
        for y in (lo.y + 0.01, hi.y - 0.01):
            p.bolt((x, y, hi.z), (0, 0, 1), 0.006)
    # 브래킷
    for (x, y) in ((lo.x + 0.04, lo.y), (hi.x - 0.04, lo.y), (lo.x + 0.04, hi.y), (hi.x - 0.04, hi.y)):
        sy = -1 if y == lo.y else 1
        p.box("steel_ecoat_black", (0.04, 0.03, 0.004), (x, y + sy * 0.015, lo.z + 0.004), bevel=0.0012)
        p.bolt((x, y + sy * 0.02, lo.z + 0.006), (0, 0, 1), 0.007)
    zc = (lo.z + hi.z) / 2 - 0.004
    # HV 입력(앞면 +x), DC/AC 출력(오른쪽 −y), 냉각 포트(오른쪽), LV 출력(뒷면)
    for (pos, d, w) in (((hi.x, 0.25, zc), (1, 0, 0), 0.10), ((-1.83, lo.y, zc), (0, -1, 0), 0.12)):
        R = frame_z(d)
        dz = Vector(d)
        side = R.to_3x3() @ Vector((1, 0, 0))
        p.box("hv_orange", (w, 0.045, 0.026), Vector(pos) + dz * 0.013, R, bevel=0.004)
        for s in (-1, 1):
            p.cyl("hv_orange", 0.016, 0.018, Vector(pos) + dz * 0.035 + side * s * 0.03, R, segs=24, bevel=0.003)
    p.cyl("hv_orange", 0.012, 0.025, (-1.92, lo.y - 0.012, zc), Euler((PI / 2, 0, 0)), segs=20, bevel=0.002)
    for x in (-1.75, -1.78):
        p.cyl("alu_cast", 0.014, 0.008, (x - 0.0, lo.y - 0.004, zc), Euler((PI / 2, 0, 0)), segs=20, bevel=0.0015)
    for x in (-1.75, -1.78):
        pass
    p.cyl("alu_pipe", 0.0085, 0.03, (-1.745, lo.y - 0.02, zc), Euler((PI / 2, 0, 0)), segs=16, bevel=0.001)
    p.cyl("alu_pipe", 0.0085, 0.03, (-1.785, lo.y - 0.02, zc), Euler((PI / 2, 0, 0)), segs=16, bevel=0.001)
    p.cyl("terminal_lead", 0.008, 0.02, (lo.x - 0.01, 0.12, zc), RZ2X, segs=6, bevel=0.001)
    p.box("cap_red", (0.02, 0.03, 0.03), (lo.x - 0.012, 0.12, zc), bevel=0.004)
    p.connector((lo.x, 0.22, zc), (-1, 0, 0), (0.04, 0.022, 0.025))
    out.append(p.build(col))

    # 충전구(콤보 CCS1: 위 AC 5핀 + 아래 DC 2핀). 로컬 z = 외판 바깥 법선, 로컬 y = 위.
    # 모듈 바깥면(로컬 z=0)은 차체 외판보다 최소 1 cm 안쪽(fit_charge_port에서 결정). 덮개는 닫힘(0°).
    p = Part("charge_port", "charging")
    c = CP["c"]
    Rf = CP["R"]
    W, H = CP_W, CP_H

    def L(u, v, w):
        return c + Rf.to_3x3() @ Vector((u, v, w))
    nz = Rf.to_3x3() @ Vector((0, 0, 1))
    # 하우징 포켓(안쪽 깊이 0.06) + 차체 안판 체결 플랜지 + 볼트
    p.box("plastic_black", (W - 0.02, H - 0.02, 0.06), L(0, 0, -0.042), Rf, bevel=0.006, segs=3)
    p.plate("plastic_black", rrect2d(W + 0.03, H + 0.03, 0.02, 3), [rrect2d(W - 0.02, H - 0.02, 0.01, 3)], 0.003, at(L(0, 0, -0.024), Rf), bevel=0.001)
    for (u, v) in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        p.bolt(L(u * (W / 2 + 0.006), v * (H / 2 + 0.006), -0.021), nz, 0.006)
    # 베젤(바깥 테두리)
    p.plate("plastic_black", rrect2d(W, H, 0.024, 4), [rrect2d(W - 0.03, H - 0.03, 0.016, 4)], 0.006, at(L(0, 0, -0.012), Rf), bevel=0.0015)
    zs = -0.022   # 소켓 입구 깊이(덮개와 겹치지 않게)
    # AC 부분
    acM = at(L(0, 0.03, zs), Rf)
    p.lathe("plastic_black", [(0.0, -0.025), (0.036, -0.025), (0.036, 0.004), (0.039, 0.006), (0.039, 0.011), (0.03, 0.011), (0.03, -0.014), (0.0, -0.014)], acM, 40, bevel=0.0008)
    for (u, v, r) in ((-0.012, 0.012, 0.0052), (0.012, 0.012, 0.0052), (0.0, -0.014, 0.0052), (-0.016, -0.006, 0.0028), (0.016, -0.006, 0.0028)):
        p.cyl("plastic_gray", r + 0.003, 0.012, L(u, 0.03 + v, zs - 0.008), Rf, segs=16, bevel=0.0006)
        p.cyl("steel_chrome", r * 0.55, 0.012, L(u, 0.03 + v, zs - 0.004), Rf, segs=12, bevel=0.0004)
    # DC 부분
    for sx in (-1, 1):
        p.lathe("plastic_black", [(0.0, -0.025), (0.02, -0.025), (0.02, 0.004), (0.022, 0.006), (0.022, 0.009), (0.015, 0.009), (0.015, -0.014), (0.0, -0.014)],
                at(L(sx * 0.026, -0.045, zs), Rf), 32, bevel=0.0006)
        p.cyl("steel_chrome", 0.0055, 0.016, L(sx * 0.026, -0.045, zs - 0.006), Rf, segs=16, bevel=0.0006)
    p.box("plastic_black", (0.03, 0.018, 0.012), L(0, -0.045, zs - 0.002), Rf, bevel=0.002)
    # 덮개(닫힘): 바깥판(차체색) + 안쪽 보강판 + 힌지
    p.plate("cover_pressed", rrect2d(W - 0.004, H - 0.004, 0.022, 4), [], 0.0035, at(L(0, 0, -0.0035), Rf), bevel=0.0012)
    p.plate("plastic_black", rrect2d(W - 0.036, H - 0.036, 0.014, 3), [], 0.003, at(L(0, 0, -0.0068), Rf), bevel=0.001)
    for v in (-0.04, 0.04):
        p.box("plastic_gray", (0.012, 0.02, 0.01), L(W / 2 - 0.022, v, -0.014), Rf, bevel=0.002)
        p.cyl("steel_zinc", 0.003, 0.026, L(W / 2 - 0.016, v, -0.014), Rf @ Euler((PI / 2, 0, 0)).to_matrix().to_4x4(), segs=10, bevel=0)
    p.box("plastic_gray", (0.012, 0.016, 0.012), L(-W / 2 + 0.024, 0.0, -0.014), Rf, bevel=0.002)   # 덮개 잠금 액추에이터
    # 뒷면 하네스 출구
    p.box("plastic_black", (0.09, 0.05, 0.10), L(0, -0.005, -0.095), Rf, bevel=0.004)
    out.append(p.build(col))

    # 12V 보조 배터리
    p = Part("lv_battery", "charging")
    lo, hi = Vector((1.80, 0.30, 0.53)), Vector((2.02, 0.47, 0.70))
    p.box_mm("plastic_black", (lo.x - 0.01, lo.y - 0.01, lo.z - 0.018), (hi.x + 0.01, hi.y + 0.01, lo.z), bevel=0.003)   # 트레이
    p.box_mm("plastic_gray", lo, (hi.x, hi.y, hi.z - 0.015), bevel=0.006, segs=3)
    p.box_mm("plastic_black", (lo.x - 0.003, lo.y - 0.003, hi.z - 0.018), (hi.x + 0.003, hi.y + 0.003, hi.z), bevel=0.004, segs=2)
    for i in range(6):
        p.cyl("plastic_black", 0.011, 0.004, (lo.x + 0.03 + i * 0.032, (lo.y + hi.y) / 2 + 0.03, hi.z + 0.002), segs=16, bevel=0.0012)
    for (x, cap) in ((lo.x + 0.035, "cap_red"), (hi.x - 0.035, "plastic_black")):
        p.cyl("terminal_lead", 0.009, 0.022, (x, lo.y + 0.03, hi.z + 0.011), segs=20, bevel=0.0015, r2=0.008)
        p.box(cap, (0.04, 0.035, 0.028), (x, lo.y + 0.03, hi.z + 0.016), bevel=0.005, segs=2)
    # 고정 바 + J볼트
    p.box("steel_ecoat_black", (0.02, hi.y - lo.y + 0.03, 0.008), ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, hi.z + 0.004), bevel=0.002)
    for y in (lo.y - 0.012, hi.y + 0.012):
        p.cyl("steel_zinc", 0.004, hi.z - lo.z + 0.02, ((lo.x + hi.x) / 2, y, (lo.z + hi.z) / 2), segs=8)
        p.bolt(((lo.x + hi.x) / 2, y, hi.z + 0.008), (0, 0, 1), 0.008)
    p.box("label_white", (0.1, 0.0012, 0.06), ((lo.x + hi.x) / 2, lo.y - 0.0006, (lo.z + hi.z) / 2), bevel=0.0003, segs=1)
    # 배터리 센서 + 케이블
    p.box("plastic_black", (0.03, 0.03, 0.02), (hi.x - 0.035, lo.y + 0.03, hi.z + 0.035), bevel=0.003)
    p.tube("rubber_black", spline([Vector((lo.x + 0.035, lo.y + 0.03, hi.z + 0.03)), Vector((lo.x + 0.0, lo.y + 0.03, hi.z + 0.05)), Vector((lo.x - 0.06, lo.y + 0.0, hi.z + 0.02)), Vector((lo.x - 0.12, lo.y - 0.05, hi.z - 0.06))], 0.01), 0.007, 10)
    p.tube("rubber_black", spline([Vector((hi.x - 0.035, lo.y + 0.03, hi.z + 0.045)), Vector((hi.x - 0.035, lo.y - 0.02, hi.z + 0.05)), Vector((hi.x + 0.03, lo.y - 0.05, hi.z - 0.02)), Vector((hi.x + 0.04, lo.y - 0.05, lo.z))], 0.01), 0.007, 10)
    out.append(p.build(col))
    return out


ICCU_HV_IN = [Vector((ICCU_HI.x + 0.044, 0.22, 0.486)), Vector((ICCU_HI.x + 0.044, 0.28, 0.486))]
ICCU_DC_OUT = [Vector((-1.86, ICCU_LO.y - 0.044, 0.486)), Vector((-1.80, ICCU_LO.y - 0.044, 0.486))]
ICCU_AC_OUT = Vector((-1.92, ICCU_LO.y - 0.025, 0.486))
ICCU_COOL = [Vector((-1.745, ICCU_LO.y - 0.035, 0.486)), Vector((-1.785, ICCU_LO.y - 0.035, 0.486))]


def cp_local(u, v, w):
    return CP["c"] + CP["R"].to_3x3() @ Vector((u, v, w))

# ================================================================ HV 케이블


def build_hv(col):
    p = Part("hv_cables", "hv")

    def cable(ctrl, r, grommet_ends=True):
        pts = spline(ctrl, 0.012)
        p.tube("hv_orange", pts, r, 14)
        if grommet_ends:
            for (pt, tg) in ((pts[0], pts[1] - pts[0]), (pts[-1], pts[-2] - pts[-1])):
                R = frame_z(tg)
                M = at(pt, R)
                p.lathe("rubber_black", [(r * 0.9, 0.0), (r + 0.006, 0.0), (r + 0.006, 0.006), (r + 0.004, 0.008), (r + 0.004, 0.014),
                                         (r + 0.0025, 0.03), (r * 0.98, 0.034)], M, 20, closed=True)
                p.ring("steel_zinc", r + 0.0005, r + 0.002, 0.006, M @ Matrix.Translation((0, 0, 0.04)), 20)
        return pts

    def clips(pts_list, every=0.14, start=0.08):
        """두 케이블을 묶는 클립 + 고정 탭."""
        a = pts_list[0]
        L = path_len(a)
        s = start
        while s < L - start:
            pa, ta = path_at(a, s)
            if len(pts_list) > 1:
                b = pts_list[1]
                pb, _ = path_at(b, s * path_len(b) / L)
                mid = (pa + pb) / 2
                span = (pb - pa).length
                R = frame_z(ta, up=(pb - pa))
                p.box("plastic_black", (0.016, span + 0.03, 0.03), mid, R, bevel=0.004)
                p.box("plastic_black", (0.01, 0.02, 0.022), mid + (R.to_3x3() @ Vector((0.018, 0, 0))), R, bevel=0.002)
            else:
                R = frame_z(ta)
                p.ring("plastic_black", 0.011, 0.016, 0.014, at(pa, R), 16)
            s += every

    # 팩 앞 → 앞 인버터
    c = []
    for i in range(2):
        a = PACK_F_SOCK[i]
        b = FRONT_INV_DC[i]
        dy = (i - 0.5) * 0.06
        ctrl = [a, a + Vector((0.05, 0, 0)), Vector((1.24, 0.15 + dy, 0.27)), Vector((1.34, 0.06 + dy, 0.47)),
                Vector((1.43, -0.02 + dy, 0.534)), b - Vector((0.035, 0, 0)), b]
        c.append(cable(ctrl, 0.0115))
    clips(c)
    # 팩 앞 → 히트펌프 전동압축기
    a = PACK_F_SMALL
    ctrl = [a, a + Vector((0.04, 0, 0)), Vector((1.23, 0.0, 0.27)), Vector((1.33, -0.17, 0.47)), Vector((1.52, -0.29, 0.52)),
            Vector((1.68, -0.33, 0.56)), HP_COMP_IN + Vector((-0.03, 0, 0)), HP_COMP_IN]
    clips([cable(ctrl, 0.0075)], 0.16)
    # 팩 뒤 → 뒤 인버터
    c = []
    for i in range(2):
        a = PACK_R_SOCK_INV[i]
        b = REAR_INV_DC[i]
        dx = (i - 0.5) * 0.06
        ctrl = [a, a + Vector((-0.04, 0, 0)), Vector((-1.20 + dx * 0.3, 0.43 + dx, 0.30)), Vector((-1.25 + dx, 0.40, 0.45)),
                Vector((b.x, 0.34, b.z)), b + Vector((0, 0.03, 0)), b]
        c.append(cable(ctrl, 0.0115))
    clips(c, 0.12)
    # 팩 뒤 → ICCU
    c = []
    for i in range(2):
        a = PACK_R_SOCK_ICCU[i]
        b = ICCU_HV_IN[i]
        dy = (i - 0.5) * 0.04
        ctrl = [a, a + Vector((-0.04, 0, 0)), Vector((-1.22, 0.44 + dy, 0.27)), Vector((-1.42, 0.44 + dy, 0.285)),
                Vector((-1.56, 0.40 + dy, 0.31)), Vector((-1.62, 0.30 + dy, 0.43)), b + Vector((0.05, 0, 0)), b]
        c.append(cable(ctrl, 0.0095))
    clips(c, 0.13)
    # ICCU → 충전구(DC 2, AC 1)
    c = []
    for i in range(2):
        a = ICCU_DC_OUT[i]
        dx = (i - 0.5) * 0.05
        b = cp_local(dx, -0.02, -0.145)
        ctrl = [a, a + Vector((0, -0.04, 0)), Vector((-1.85 + dx, -0.30, 0.54)), Vector((-1.92 + dx, -0.52, 0.62)),
                cp_local(dx, -0.03, -0.20), b]
        c.append(cable(ctrl, 0.0125))
    clips(c, 0.13)
    a = ICCU_AC_OUT
    b = cp_local(0.0, 0.025, -0.145)
    cable([a, a + Vector((0, -0.04, 0)), Vector((-1.95, -0.30, 0.58)), Vector((-1.99, -0.52, 0.68)), cp_local(0.0, 0.03, -0.20), b], 0.008)
    return p.build(col)


# ================================================================ 열관리
RAD_X = 2.18
HP_C = Vector((1.82, -0.40, 0.575))
HP_COMP_IN = Vector((HP_C.x - 0.195, HP_C.y + 0.065, HP_C.z - 0.01))
RAD_OUT = Vector((RAD_X - 0.045, -0.365, 0.305))
RAD_IN = Vector((RAD_X - 0.045, 0.365, 0.575))


def build_thermal(col):
    out = []
    # 라디에이터 + 팬 슈라우드
    p = Part("radiator", "thermal")
    x = RAD_X
    yw, z0, z1 = 0.31, 0.28, 0.60     # 낮은 앞 후드(x 2.2에서 z≈0.71) 아래
    p.box_mm("radiator_core", (x - 0.014, -yw, z0), (x + 0.014, yw, z1), bevel=0.001)
    n = 40
    for i in range(n):
        z = z0 + 0.006 + i * (z1 - z0 - 0.012) / (n - 1)
        p.box("alu_pipe", (0.032, 2 * yw, 0.0022), (x, 0, z), bevel=0.0007, segs=1)
    for zz in (z0 - 0.006, z1 + 0.006):
        p.box("alu_pipe", (0.034, 2 * yw + 0.01, 0.012), (x, 0, zz), bevel=0.0015)
    for sy in (1, -1):
        p.box_mm("plastic_black", (x - 0.022, sy * yw if sy > 0 else -yw - 0.055, z0 - 0.02), (x + 0.022, yw + 0.055 if sy > 0 else -yw, z1 + 0.02), bevel=0.006, segs=3)
        for zr in (0.36, 0.44, 0.52):
            p.box("plastic_black", (0.05, 0.006, 0.01), (x, sy * (yw + 0.052), zr), bevel=0.002)
        for zz in (z0 - 0.03, z1 + 0.03):
            p.cyl("rubber_black", 0.009, 0.02, (x, sy * (yw + 0.03), zz), segs=16, bevel=0.002)
    for (pt, sy) in ((RAD_OUT, -1), (RAD_IN, 1)):
        p.cyl("plastic_black", 0.019, 0.04, (pt.x + 0.02, pt.y, pt.z), RZ2X, segs=20, bevel=0.002)
        p.ring("plastic_black", 0.019, 0.023, 0.005, at((pt.x + 0.006, pt.y, pt.z), RZ2X), 20)
    p.cyl("plastic_black", 0.014, 0.02, (x, 0.34, z1 + 0.035), segs=16, bevel=0.002)   # 배기 캡
    # 슈라우드(구멍 2개) — 라디에이터 뒤(−x)
    xs = x - 0.032
    Rs = frame_z((-1, 0, 0), up=(0, 0, 1))
    outline = rrect2d(0.66, 0.34, 0.02, 3)
    holes = [list(reversed(circle2d(0.142, 40)))]
    hole_c = [(-0.165, 0.0), (0.165, 0.0)]
    holes = [[(cx + u, cy + v) for (u, v) in circle2d(0.135, 40)] for (cx, cy) in hole_c]
    Ms = at((xs, 0, (z0 + z1) / 2), Rs)
    p.plate("plastic_black", outline, holes, 0.004, Ms, bevel=0.0012)
    for (cx, cy) in hole_c:
        c3 = Ms @ Vector((cx, cy, 0))
        Mf = at(c3, Rs)
        p.ring("plastic_black", 0.135, 0.142, 0.05, Mf @ Matrix.Translation((0, 0, 0.025)), 48, bevel=0.0015)
        # 팬: 허브 + 7날개
        p.lathe("plastic_black", [(0.0, 0.012), (0.05, 0.012), (0.052, 0.02), (0.052, 0.045), (0.042, 0.05), (0.0, 0.05)], Mf, 32, bevel=0.002)
        for k in range(7):
            a = 2 * PI * k / 7
            Rb = Rs @ Euler((0, 0, a)).to_matrix().to_4x4() @ Euler((D2R(32), 0, 0)).to_matrix().to_4x4()
            pos = c3 + (Rs.to_3x3() @ Vector((0.09 * math.cos(a), 0.09 * math.sin(a), 0.03)))
            p.box("plastic_black", (0.082, 0.043, 0.0028), pos, Rb, bevel=0.001, segs=1)
        # 모터 + 스트럿 4
        p.cyl("steel_ecoat_black", 0.04, 0.045, Mf @ Vector((0, 0, 0.075)), Rs, segs=28, bevel=0.003)
        for k in range(4):
            a = PI / 4 + PI / 2 * k
            p.beam("plastic_black", Mf @ Vector((0.04 * math.cos(a), 0.04 * math.sin(a), 0.07)), Mf @ Vector((0.14 * math.cos(a), 0.14 * math.sin(a), 0.045)), 0.008, 0.012, up=(Rs.to_3x3() @ Vector((0, 0, 1))), bevel=0.002)
        p.connector(Mf @ Vector((0.0, 0.0, 0.098)), (-1, 0, 0), (0.024, 0.018, 0.016))
    out.append(p.build(col))

    # 히트펌프 모듈
    p = Part("heat_pump", "thermal")
    c = HP_C
    p.box_mm("steel_ecoat_black", (c.x - 0.13, c.y - 0.12, c.z - 0.075), (c.x + 0.13, c.y + 0.12, c.z - 0.068), bevel=0.0018)   # 받침
    for (x, y) in ((c.x - 0.12, c.y - 0.11), (c.x + 0.12, c.y - 0.11), (c.x - 0.12, c.y + 0.11), (c.x + 0.12, c.y + 0.11)):
        p.cyl("rubber_black", 0.012, 0.014, (x, y, c.z - 0.083), segs=16, bevel=0.002)
    # 전동 압축기(x축)
    Mc = at((c.x - 0.03, c.y + 0.065, c.z - 0.01), RZ2X)
    prof = [(0.0, -0.11), (0.05, -0.11), (0.058, -0.1), (0.058, -0.04)]
    for z in (-0.03, 0.0, 0.03, 0.06):
        prof += [(0.058, z - 0.004), (0.064, z), (0.058, z + 0.004)]
    prof += [(0.058, 0.08), (0.05, 0.09), (0.0, 0.09)]
    p.lathe("alu_cast", prof, Mc, 40, bevel=0.0015)
    p.box("alu_cast", (0.07, 0.11, 0.05), Mc @ Vector((0, 0.0, -0.13)), RZ2X, bevel=0.005, segs=2)   # 인버터 캡
    for (u, v) in ((0.04, 0.025), (-0.04, 0.025), (0.04, -0.025), (-0.04, -0.025)):
        p.bolt(Mc @ Vector((u * 0.8, v * 1.6, -0.155)), (-1, 0, 0), 0.006)
    # 어큐뮬레이터(세로)
    Ma = at((c.x + 0.07, c.y - 0.06, c.z - 0.068), Matrix.Identity(4))
    p.lathe("alu_pipe", [(0.0, 0.0), (0.03, 0.002), (0.038, 0.012), (0.038, 0.13), (0.03, 0.142), (0.012, 0.148), (0.0, 0.148)], Ma, 32, bevel=0.001)
    p.box("steel_ecoat_black", (0.012, 0.09, 0.016), (c.x + 0.07, c.y - 0.06, c.z + 0.0), bevel=0.002)
    # 칠러(판 적층)
    cx0 = Vector((c.x + 0.07, c.y + 0.06, c.z - 0.03))
    p.box("alu_anodized", (0.09, 0.07, 0.07), cx0, bevel=0.004)
    for i in range(10):
        p.box("alu_anodized", (0.092, 0.072, 0.0015), cx0 + Vector((0, 0, -0.03 + i * 0.0066)), bevel=0.0004, segs=1)
    # 밸브블록 + 솔레노이드 4
    vb = Vector((c.x - 0.06, c.y - 0.06, c.z - 0.035))
    p.box("alu_anodized", (0.12, 0.06, 0.06), vb, bevel=0.004, segs=2)
    for i in range(4):
        q = vb + Vector((-0.045 + i * 0.03, 0, 0.03))
        p.cyl("steel_zinc", 0.008, 0.015, q + Vector((0, 0, 0.0075)), segs=12, bevel=0.0008)
        p.cyl("plastic_black", 0.013, 0.03, q + Vector((0, 0, 0.03)), segs=20, bevel=0.002)
        p.connector(q + Vector((0, 0.013, 0.035)), (0, 1, 0), (0.016, 0.012, 0.012))
    for (x, col_) in ((-0.02, "plastic_black"), (0.02, "cap_red")):
        p.cyl(col_, 0.006, 0.014, vb + Vector((x, -0.03, 0.0)), Euler((PI / 2, 0, 0)), segs=12, bevel=0.0012)
    # 냉매 배관
    p.tube("alu_pipe", spline([vb + Vector((0.06, 0, 0.0)), vb + Vector((0.09, 0.0, 0.01)), Vector((c.x + 0.07, c.y - 0.06, c.z + 0.08))], 0.01), 0.0055, 12)
    p.tube("alu_pipe", spline([cx0 + Vector((0, 0, 0.035)), cx0 + Vector((0, 0, 0.06)), Vector((c.x - 0.03, c.y + 0.065, c.z + 0.07)), Vector((c.x - 0.03, c.y + 0.065, c.z + 0.048))], 0.01), 0.0065, 12)
    p.tube("alu_pipe", spline([vb + Vector((0.0, 0.03, 0.0)), vb + Vector((0.0, 0.08, 0.0)), cx0 + Vector((-0.045, 0.0, 0.0))], 0.01), 0.005, 12)
    p.tube("alu_pipe", spline([Vector((c.x + 0.07, c.y - 0.06, c.z + 0.08)), Vector((c.x + 0.07, c.y - 0.06, c.z + 0.11)), Vector((c.x - 0.03, c.y + 0.0, c.z + 0.1)), Vector((c.x - 0.03, c.y + 0.065, c.z + 0.06))], 0.01), 0.006, 12)
    out.append(p.build(col))

    # 냉각수 배관
    p = Part("coolant_lines", "thermal")

    def run(ctrl, pipe=(0.25, 0.75), r_h=0.0115, r_p=0.0085):
        pts = spline(ctrl, 0.012)
        L = path_len(pts)
        s0, s1 = L * pipe[0], L * pipe[1]
        if pipe[1] > pipe[0]:
            p.tube("rubber_black", sub_path(pts, 0, s0 + 0.01), r_h, 14)
            p.tube("alu_pipe", sub_path(pts, s0 - 0.02, s1 + 0.02), r_p, 14)
            p.tube("rubber_black", sub_path(pts, s1 - 0.01, L), r_h, 14)
            for s in (s0 - 0.005, s1 + 0.005):
                q, t = path_at(pts, s)
                p.clamp(q, t, r_h)
            for s in (s0 - 0.022, s1 + 0.022):
                q, t = path_at(pts, s)
                p.ring("alu_pipe", r_p, r_p + 0.0022, 0.003, at(q, frame_z(t)), 14)
        else:
            p.tube("rubber_black", pts, r_h, 14)
        for s in (0.012, L - 0.012):
            q, t = path_at(pts, s)
            p.clamp(q, t, r_h)
        return pts

    # 라디에이터 ↔ 앞 인버터
    a = RAD_OUT
    b = FRONT_INV_COOL[0]
    run([a, a + Vector((-0.04, 0, 0)), Vector((1.98, -0.32, 0.36)), Vector((1.86, -0.24, 0.44)), Vector((1.80, -0.13, 0.52)), b + Vector((0.03, 0, 0)), b], (0.3, 0.6))
    a = RAD_IN
    b = FRONT_INV_COOL[1]
    run([a, a + Vector((-0.04, 0, 0)), Vector((2.06, 0.25, 0.64)), Vector((1.90, 0.22, 0.62)), Vector((1.80, 0.02, 0.57)), b + Vector((0.04, 0, 0.0)), b], (0.25, 0.55))
    # 칠러 ↔ 팩 냉각판 포트
    chp = [Vector((HP_C.x + 0.115, HP_C.y + 0.06, HP_C.z - 0.03)), Vector((HP_C.x + 0.115, HP_C.y + 0.06, HP_C.z - 0.005))]
    p.cyl("alu_pipe", 0.008, 0.03, chp[0] - Vector((0.012, 0, 0)), RZ2X, segs=14)
    p.cyl("alu_pipe", 0.008, 0.03, chp[1] - Vector((0.012, 0, 0)), RZ2X, segs=14)
    for i, (y, xo) in enumerate(((-0.12, 0.0), (-0.22, 0.0))):
        pp = Vector((PACK_XF + 0.053, y, Z_CP_T + 0.012))
        a = chp[i] + Vector((0.005, 0, 0))
        run([a, a + Vector((0.03, 0, 0)), Vector((1.98, -0.35 + i * 0.03, 0.5)), Vector((1.85, -0.30 + i * 0.03, 0.45)),
             Vector((1.55, -0.26 - i * 0.03, 0.47)), Vector((1.36, -0.20 - i * 0.03, 0.46)), Vector((1.22, y, 0.26)), pp + Vector((0.05, 0, 0.01)), pp], (0.35, 0.8))
    # 뒤 루프: 팩 오른쪽 실 바깥을 따라가는 알루미늄 관 2개
    ys = -(SILL_OUT + 0.03)       # 팩 체결 플랜지 위, 차체 사이드 실 안쪽
    for i, zz in enumerate((0.236, 0.262)):
        dy = 0.03 * i
        ctrl = [Vector((HP_C.x - 0.08 + i * 0.03, HP_C.y - 0.12, HP_C.z - 0.03)), Vector((HP_C.x - 0.08 + i * 0.03, HP_C.y - 0.16, HP_C.z - 0.06)),
                Vector((1.56, -0.46 + dy, 0.47)), Vector((1.32, -0.48 + dy, 0.35)), Vector((1.10, -0.53 + dy, 0.315)),
                Vector((0.97, -0.69 + dy, 0.305)), Vector((0.84, ys, zz)), Vector((0.0, ys, zz)), Vector((-0.84, ys, zz)),
                Vector((-0.97, -0.69 + dy, 0.305)), Vector((-1.10, -0.53 + dy, 0.315))]
        if i == 0:
            b = REAR_INV_COOL[0]
            ctrl += [Vector((-1.15, -0.40, 0.34)), Vector((-1.19, -0.25, 0.47)), b + Vector((0, -0.04, 0)), b]
            pipe = (0.14, 0.86)
        else:
            b = ICCU_COOL[0]
            ctrl += [Vector((-1.30, -0.44, 0.30)), Vector((-1.62, -0.40, 0.31)), Vector((-1.73, -0.22, 0.44)), b + Vector((0, -0.04, 0)), b]
            pipe = (0.14, 0.80)
        run(ctrl, pipe)
    # 뒤 인버터 ↔ ICCU 연결 호스
    a = REAR_INV_COOL[1]
    b = ICCU_COOL[1]
    run([a, a + Vector((0, -0.04, 0)), Vector((-1.36, -0.24, 0.50)), Vector((-1.60, -0.22, 0.52)), Vector((-1.77, -0.15, 0.50)), b + Vector((0, -0.03, 0)), b], (0, 0))
    # 실 바깥 클립(플랜지에 볼트)
    for i in range(7):
        x = -0.80 + i * 1.60 / 6
        p.box("plastic_black", (0.02, 0.03, 0.062), (x, ys, 0.243), bevel=0.004)
        p.box("steel_ecoat_black", (0.02, 0.05, 0.003), (x, -(SILL_OUT + 0.025), 0.2145), bevel=0.001)
    out.append(p.build(col))
    return out


# ================================================================ 섀시
def build_subframe_front(col):
    p = Part("front_subframe", "chassis")
    m = "steel_ecoat_black"
    for sy in (1, -1):
        y = sy * 0.40
        p.beam(m, (1.12, y, 0.31), (1.24, y, 0.265), 0.065, 0.07, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        p.beam(m, (1.24, y, 0.265), (1.96, y, 0.265), 0.065, 0.07, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        p.beam(m, (1.96, y, 0.265), (2.05, sy * 0.44, 0.33), 0.06, 0.065, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        # 용접 플랜지 줄
        p.box(m, (0.70, 0.004, 0.012), (1.60, y + sy * 0.034, 0.232), bevel=0.0015)
        # 차체 마운트(앞/뒤)
        for (x, z) in ((1.12, 0.31), (2.05, 0.33)):
            yy = sy * (0.40 if x < 1.5 else 0.44)
            p.ring(m, 0.032, 0.042, 0.075, at((x, yy, z + 0.02), Matrix.Identity(4)), 28, bevel=0.002)
            p.ring("rubber_black", 0.012, 0.032, 0.065, at((x, yy, z + 0.02), Matrix.Identity(4)), 24)
            p.cyl("steel_zinc", 0.012, 0.09, (x, yy, z + 0.02), segs=16)
            p.bolt((x, yy, z + 0.065), (0, 0, 1), 0.016, flange=True)
            p.cyl("steel_zinc", 0.045, 0.004, (x, yy, z + 0.06), segs=24, bevel=0.001)
        # 로어암 브래킷(클레비스)
        for (x, ax_) in ((1.56, (1, 0, 0)), (1.22, (0, 0, 1))):
            for d in (-1, 1):
                if ax_[0]:
                    p.box(m, (0.005, 0.07, 0.07), (x + d * 0.032, sy * 0.39, 0.245), bevel=0.0015)
                else:
                    p.box(m, (0.07, 0.07, 0.005), (x, sy * 0.39, 0.245 + d * 0.032), bevel=0.0015)
            p.bolt((x + 0.035, sy * 0.40, 0.245) if ax_[0] else (x, sy * 0.40, 0.28), ax_, 0.012)
    # 가로 멤버
    p.beam(m, (1.96, -0.44, 0.28), (1.96, 0.44, 0.28), 0.06, 0.06, up=(0, 0, 1), bevel=0.006, segs=3)
    # 뒤 가로판(경량화 구멍) + 위아래 플랜지
    holes = [[(u + cx, v) for (u, v) in rrect2d(0.12, 0.045, 0.02, 3)] for cx in (-0.22, 0.0, 0.22)]
    p.plate(m, rrect2d(0.84, 0.12, 0.01, 2), holes, 0.006, at((1.25, 0, 0.29), Euler((0, 0, PI / 2)).to_matrix().to_4x4()), bevel=0.0015)
    p.box(m, (0.012, 0.84, 0.05), (1.19, 0, 0.27), bevel=0.003)
    p.box(m, (0.012, 0.84, 0.05), (1.31, 0, 0.27), bevel=0.003)
    p.box(m, (0.13, 0.84, 0.006), (1.25, 0, 0.247), bevel=0.0015)
    # 모터 마운트 받침
    for (x, y) in ((FM["ax"].x + 0.10, -0.16), (FM["ax"].x + 0.10, -0.02)):
        p.beam(m, (x, y, 0.29), (x, y, FM["ax"].z - 0.15), 0.05, 0.05, up=(1, 0, 0), bevel=0.004)
    p.beam(m, (FM["ax"].x + 0.10, -0.24, 0.27), (FM["ax"].x + 0.10, 0.06, 0.27), 0.05, 0.04, up=(0, 0, 1), bevel=0.004)
    for x in (FM["ax"].x + 0.10,):
        for y in (-0.24, 0.06):
            p.beam(m, (x, y, 0.27), (x, sy * 0.0 + (0.40 if y > 0 else -0.40), 0.265), 0.04, 0.035, up=(0, 0, 1), bevel=0.003)
    # 랙 클램프 받침
    for y in (-0.30, 0.20):
        p.box(m, (0.06, 0.05, 0.06), (1.30, y, 0.32), bevel=0.004)
    return p.build(col)


def build_subframe_rear(col):
    p = Part("rear_subframe", "chassis")
    m = "steel_ecoat_black"
    for sy in (1, -1):
        y = sy * 0.42
        p.beam(m, (-1.12, y, 0.30), (-1.22, y, 0.24), 0.065, 0.07, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        p.beam(m, (-1.22, y, 0.24), (-1.70, y, 0.24), 0.065, 0.07, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        p.beam(m, (-1.70, y, 0.24), (-1.84, y, 0.32), 0.06, 0.065, up=(0, 1, 0), bevel=0.006, segs=3, ext=0.02)
        p.box(m, (0.46, 0.004, 0.012), (-1.46, y + sy * 0.034, 0.21), bevel=0.0015)
        for (x, z) in ((-1.12, 0.30), (-1.84, 0.32)):
            p.ring(m, 0.034, 0.045, 0.08, at((x, y, z + 0.02), Matrix.Identity(4)), 28, bevel=0.002)
            p.ring("rubber_black", 0.012, 0.034, 0.07, at((x, y, z + 0.02), Matrix.Identity(4)), 24)
            p.cyl("steel_zinc", 0.012, 0.095, (x, y, z + 0.02), segs=16)
            p.bolt((x, y, z + 0.068), (0, 0, 1), 0.016, flange=True)
            p.cyl("steel_zinc", 0.048, 0.004, (x, y, z + 0.062), segs=24, bevel=0.001)
        # 링크 브래킷: 위 2, 아래 1(폭), 토우 1
        for (x, z) in ((-1.30, 0.50), (-1.66, 0.48)):
            p.beam(m, (x, y, 0.27), (x, sy * 0.38, z), 0.05, 0.03, up=(1, 0, 0), bevel=0.004)
            for d in (-1, 1):
                p.box(m, (0.005, 0.05, 0.05), (x + d * 0.025, sy * 0.38, z), bevel=0.0015)
        for x in (-1.39, -1.57):
            for d in (-1, 1):
                p.box(m, (0.005, 0.06, 0.06), (x + d * 0.03, sy * 0.40, 0.23), bevel=0.0015)
            p.bolt((x + 0.034, sy * 0.40, 0.23), (1, 0, 0), 0.012)
        for d in (-1, 1):
            p.box(m, (0.06, 0.06, 0.005), (-1.74, sy * 0.41, 0.29 + d * 0.025), bevel=0.0015)
    p.beam(m, (-1.13, -0.42, 0.235), (-1.13, 0.42, 0.235), 0.06, 0.055, up=(0, 0, 1), bevel=0.006, segs=3)
    p.beam(m, (-1.76, -0.42, 0.25), (-1.76, 0.42, 0.25), 0.065, 0.06, up=(0, 0, 1), bevel=0.006, segs=3)
    # 대각 보강
    for sy in (1, -1):
        p.beam(m, (-1.15, sy * 0.30, 0.225), (-1.70, sy * 0.10, 0.235), 0.04, 0.025, up=(0, 0, 1), bevel=0.003)
    # 모터 마운트 받침
    ax = RM["ax"]
    for y in (-0.02, 0.18):
        p.beam(m, (ax.x + 0.11, y, 0.235), (ax.x + 0.11, y, ax.z - 0.14), 0.05, 0.05, up=(1, 0, 0), bevel=0.004)
    p.beam(m, (R_OUT.x - 0.13, -0.17, 0.25), (R_OUT.x - 0.13, -0.17, R_OUT.z - 0.135), 0.05, 0.05, up=(1, 0, 0), bevel=0.004)
    p.beam(m, (R_OUT.x - 0.13, -0.42, 0.24), (R_OUT.x - 0.13, 0.42, 0.24), 0.05, 0.03, up=(0, 0, 1), bevel=0.003)
    return p.build(col)


def link(p, a, b, r, eye_r, eye_axis=(1, 0, 0), mat="steel_ecoat_black", eye_a=True, eye_b=True):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    p.cyl_between(mat, a + d * eye_r * 0.8, b - d * eye_r * 0.8, r, segs=16, bevel=0.0)
    for (q, e) in ((a, eye_a), (b, eye_b)):
        if e:
            p.bushing(q, eye_axis, eye_r, 0.045, mat)


def knuckle(p, sy, hub, pts, mat="alu_cast"):
    """허브 보스 + 링크 점마다 팔(빔) + 끝 보스."""
    hub = Vector(hub)
    p.cyl(mat, 0.062, 0.05, hub + Vector((0, -sy * 0.01, 0)), RZ2Y, segs=36, bevel=0.004, bsegs=2)
    p.cyl(mat, 0.075, 0.012, hub + Vector((0, sy * 0.018, 0)), RZ2Y, segs=36, bevel=0.002)
    p.bolt_circle(hub + Vector((0, sy * 0.024, 0)), (0, sy, 0), 0.066, 4, 0.008, phase=PI / 4)
    for q, w in pts:
        q = Vector(q)
        p.beam(mat, hub + (q - hub).normalized() * 0.03, q, w, w * 0.7, up=(0, 1, 0), bevel=0.006, segs=2)
        p.cyl(mat, w * 0.62, w * 1.1, q, RZ2X, segs=20, bevel=0.003)


STRUT_TOP_Z = 0.935   # 후드 안쪽면(z≈0.97, ioniq6.glb)보다 아래


def build_front_suspension(col):
    p = Part("front_suspension", "chassis")
    for sy in (1, -1):
        hub = Vector((XF, sy * KNUCKLE_Y, AXLE_Z))
        B = Vector((XF, sy * 0.645, 0.47))
        T = Vector((XF - 0.03, sy * 0.56, 0.965))
        bj = Vector((XF + 0.005, sy * 0.715, 0.215))
        tre = Vector((1.33, sy * 0.67, 0.375))
        # 너클
        knuckle(p, sy, hub, [(B + Vector((0, 0, -0.03)), 0.05), (bj + Vector((0, 0, 0.02)), 0.045), (tre + Vector((0.03, 0, 0)), 0.035),
                             (Vector((XF + 0.11, sy * 0.69, 0.40)), 0.03), (Vector((XF + 0.11, sy * 0.69, 0.30)), 0.03)])
        # 스트럿
        d = (T - B).normalized()
        k = (STRUT_TOP_Z - B.z) / (d.z * 0.542)     # 위 너트가 후드 아래(STRUT_TOP_Z)에 오도록 축방향 축소
        Ms = at(B, frame_z(d)) @ Matrix.Diagonal((1.0, 1.0, k, 1.0))
        p.lathe("steel_ecoat_black", [(0.0, -0.03), (0.03, -0.03), (0.03, 0.30), (0.024, 0.31), (0.0, 0.31)], Ms, 28, bevel=0.002)
        p.lathe("steel_ecoat_black", [(0.0, -0.06), (0.04, -0.06), (0.04, 0.03), (0.0, 0.03)], Ms, 28, bevel=0.003)   # 클램프
        p.bolt(Ms @ Vector((0.045, 0, -0.03)), Ms.to_3x3() @ Vector((1, 0, 0)), 0.01)
        p.bolt(Ms @ Vector((0.045, 0, 0.0)), Ms.to_3x3() @ Vector((1, 0, 0)), 0.01)
        p.cyl_between("steel_chrome", B + d * 0.30 * k, B + d * 0.49 * k, 0.011, segs=16)
        p.boot("rubber_black", Ms, 0.024, 0.022, 0.31, 0.44, 7, amp=0.25, segs=20)
        p.lathe("steel_ecoat_black", [(0.024, 0.255), (0.088, 0.255), (0.092, 0.265), (0.088, 0.272), (0.03, 0.275)], Ms, 36, closed=True, bevel=0.0015)
        p.lathe("steel_ecoat_black", [(0.02, 0.455), (0.092, 0.455), (0.092, 0.468), (0.05, 0.48), (0.02, 0.48)], Ms, 36, closed=True, bevel=0.0015)
        p.coil_spring("spring_paint", Ms, 0.07, 0.0068, 0.272, 0.455, 4.3)
        # 탑 마운트
        p.lathe("rubber_black", [(0.0, 0.48), (0.07, 0.48), (0.075, 0.49), (0.07, 0.505), (0.0, 0.505)], Ms, 32, bevel=0.002)
        p.lathe("steel_ecoat_black", [(0.0, 0.505), (0.085, 0.505), (0.085, 0.511), (0.035, 0.53), (0.0, 0.53)], Ms, 32, bevel=0.0015)
        for k in range(3):
            a = 2 * PI * k / 3
            p.bolt(Ms @ Vector((0.068 * math.cos(a), 0.068 * math.sin(a), 0.511)), d, 0.008)
        p.cyl("steel_zinc", 0.012, 0.012, Ms @ Vector((0, 0, 0.536)), frame_z(d), segs=6, bevel=0.0015)
        # 로어암(전방 부싱 + 후방 부싱 + 볼조인트)
        fb = Vector((1.56, sy * 0.40, 0.245))
        rb = Vector((1.22, sy * 0.40, 0.25))
        p.beam("alu_cast", fb + Vector((0, sy * 0.03, 0)), bj, 0.05, 0.026, up=(0, 0, 1), bevel=0.007, segs=3)
        p.beam("alu_cast", rb + Vector((0.03, sy * 0.02, 0)), bj + (fb - bj) * 0.25, 0.042, 0.024, up=(0, 0, 1), bevel=0.007, segs=3)
        p.beam("alu_cast", bj + (fb - bj) * 0.3, bj + (rb - bj) * 0.3, 0.012, 0.03, up=(0, 0, 1), bevel=0.003)
        p.bushing(fb, (1, 0, 0), 0.03, 0.06)
        p.bushing(rb, (0, 0, 1), 0.036, 0.055)
        p.cyl("alu_cast", 0.03, 0.03, bj, segs=24, bevel=0.003)
        p.lathe("rubber_black", [(0.0, 0.015), (0.026, 0.015), (0.03, 0.03), (0.02, 0.045), (0.012, 0.05), (0.0, 0.05)], at(bj, Matrix.Identity(4)), 24)
        p.cyl("steel_zinc", 0.012, 0.008, bj + Vector((0, 0, 0.055)), segs=6, bevel=0.001)
        # 스태빌라이저 드롭링크
        sbe = Vector((1.39, sy * 0.58, 0.32))
        top = B + d * 0.1 * k + Vector((-0.04, -sy * 0.0, 0))
        p.cyl_between("steel_ecoat_black", sbe, top, 0.0075, segs=12)
        for q in (sbe, top):
            p.lathe("steel_ecoat_black", [(0.0, -0.016), (0.014, -0.012), (0.016, 0.0), (0.014, 0.012), (0.0, 0.016)], at(q, RZ2Y), 16)
        p.box("steel_ecoat_black", (0.04, 0.012, 0.03), top + Vector((0.02, 0, 0)), bevel=0.002)
    # 스태빌라이저 바
    pts = []
    for (x, y, z) in ((1.39, 0.58, 0.32), (1.33, 0.52, 0.315), (1.27, 0.44, 0.31), (1.26, 0.30, 0.305), (1.26, 0.0, 0.305),
                      (1.26, -0.30, 0.305), (1.27, -0.44, 0.31), (1.33, -0.52, 0.315), (1.39, -0.58, 0.32)):
        pts.append(Vector((x, y, z)))
    p.tube("steel_ecoat_black", spline(pts, 0.012), 0.0115, 16)
    for sy in (1, -1):
        q = Vector((1.26, sy * 0.30, 0.305))
        p.ring("rubber_black", 0.0115, 0.022, 0.03, at(q, RZ2Y), 20)
        p.box("steel_ecoat_black", (0.05, 0.035, 0.004), q + Vector((0, 0, 0.022)), bevel=0.001)
        for dx in (-0.02, 0.02):
            p.bolt(q + Vector((dx, 0, 0.024)), (0, 0, 1), 0.007)
    return p.build(col)


def build_rear_suspension(col):
    p = Part("rear_suspension", "chassis")
    for sy in (1, -1):
        hub = Vector((XR, sy * KNUCKLE_Y, AXLE_Z))
        uf_o, uf_i = Vector((-1.40, sy * 0.655, 0.55)), Vector((-1.30, sy * 0.38, 0.50))
        ur_o, ur_i = Vector((-1.55, sy * 0.655, 0.545)), Vector((-1.66, sy * 0.38, 0.48))
        lo_o = Vector((-1.48, sy * 0.675, 0.24))
        toe_o, toe_i = Vector((-1.68, sy * 0.655, 0.31)), Vector((-1.74, sy * 0.41, 0.29))
        tr_o, tr_i = Vector((-1.40, sy * 0.68, 0.33)), Vector((-1.02, sy * 0.64, 0.40))
        knuckle(p, sy, hub, [(uf_o, 0.04), (ur_o, 0.04), (lo_o, 0.05), (toe_o, 0.035), (tr_o, 0.04)])
        link(p, uf_o, uf_i, 0.012, 0.022)
        link(p, ur_o, ur_i, 0.012, 0.022)
        link(p, toe_o, toe_i, 0.011, 0.02)
        link(p, tr_o, tr_i, 0.014, 0.03, eye_axis=(0, 1, 0))
        p.box("steel_ecoat_black", (0.07, 0.006, 0.07), tr_i + Vector((0, sy * 0.03, 0)), bevel=0.002)
        for dz in (-0.022, 0.022):
            p.bolt(tr_i + Vector((0.025, sy * 0.033, dz)), (0, sy, 0), 0.008)
        # 아래 스프링 링크(넓은 프레스 암)
        li_f, li_r = Vector((-1.39, sy * 0.40, 0.23)), Vector((-1.57, sy * 0.40, 0.23))
        sc = Vector((-1.48, sy * 0.55, 0.255))
        outline = [(-0.09, -0.15), (0.09, -0.15), (0.10, 0.05), (0.08, 0.14), (0.0, 0.17), (-0.08, 0.14), (-0.10, 0.05)]
        Ml = at((-1.48, sy * 0.53, 0.235), Euler((0, 0, 0 if sy > 0 else PI)).to_matrix().to_4x4())
        p.plate("steel_ecoat_black", outline, [], 0.006, Ml, bevel=0.002)
        for s in (-1, 1):
            p.box("steel_ecoat_black", (0.006, 0.30, 0.035), Ml @ Vector((s * 0.095, 0.0, -0.012)), Ml.to_3x3().to_4x4(), bevel=0.0018)
        p.lathe("steel_ecoat_black", [(0.0, 0.0), (0.075, 0.0), (0.078, 0.02), (0.07, 0.024), (0.0, 0.024)], at(sc + Vector((0, 0, -0.016)), Matrix.Identity(4)), 32, bevel=0.002)
        p.bushing(li_f, (1, 0, 0), 0.028, 0.05)
        p.bushing(li_r, (1, 0, 0), 0.028, 0.05)
        p.beam("steel_ecoat_black", li_f, sc + Vector((0.05, 0, -0.02)), 0.03, 0.02, bevel=0.003)
        p.beam("steel_ecoat_black", li_r, sc + Vector((-0.05, 0, -0.02)), 0.03, 0.02, bevel=0.003)
        p.beam("steel_ecoat_black", sc + Vector((0, sy * 0.05, -0.02)), lo_o, 0.06, 0.022, bevel=0.004)
        p.bushing(lo_o, (1, 0, 0), 0.03, 0.05)
        # 스프링
        Msp = at(sc + Vector((0, 0, 0.008)), Matrix.Identity(4))
        p.coil_spring("spring_paint", Msp, 0.062, 0.0072, 0.0, 0.215, 4.6)
        p.lathe("rubber_black", [(0.0, 0.215), (0.07, 0.215), (0.075, 0.225), (0.07, 0.24), (0.0, 0.24)], Msp, 32, bevel=0.002)
        # 댐퍼(뒤쪽)
        db = Vector((-1.56, sy * 0.62, 0.25))
        dt = Vector((-1.70, sy * 0.57, 0.73))
        dd = (dt - db).normalized()
        Md = at(db, frame_z(dd))
        p.lathe("steel_ecoat_black", [(0.0, 0.0), (0.026, 0.0), (0.026, 0.27), (0.02, 0.28), (0.0, 0.28)], Md, 24, bevel=0.002)
        p.cyl_between("steel_chrome", db + dd * 0.28, db + dd * 0.45, 0.010, segs=14)
        p.boot("rubber_black", Md, 0.022, 0.02, 0.28, 0.42, 6, amp=0.25, segs=20)
        p.bushing(db, (1, 0, 0), 0.025, 0.04)
        p.lathe("rubber_black", [(0.0, 0.45), (0.04, 0.45), (0.045, 0.47), (0.04, 0.49), (0.0, 0.49)], Md, 24, bevel=0.002)
        p.box("steel_ecoat_black", (0.09, 0.08, 0.006), Md @ Vector((0, 0, 0.495)), frame_z(dd), bevel=0.002)
        for k in range(2):
            p.bolt(Md @ Vector((0.03 * (2 * k - 1), 0, 0.498)), dd, 0.008)
        # 스태빌라이저 드롭링크
        se = Vector((-1.82, sy * 0.52, 0.27))
        lt = Vector((-1.62, sy * 0.58, 0.25))
        p.cyl_between("steel_ecoat_black", se + Vector((0, 0, 0.0)), se + Vector((0.0, 0, 0.12)), 0.006, segs=12)
    pts = [Vector(v) for v in ((-1.62, 0.56, 0.25), (-1.72, 0.54, 0.27), (-1.80, 0.48, 0.28), (-1.82, 0.30, 0.285), (-1.82, 0.0, 0.285),
                               (-1.82, -0.30, 0.285), (-1.80, -0.48, 0.28), (-1.72, -0.54, 0.27), (-1.62, -0.56, 0.25))]
    p.tube("steel_ecoat_black", spline(pts, 0.012), 0.0095, 16)
    for sy in (1, -1):
        q = Vector((-1.82, sy * 0.30, 0.285))
        p.ring("rubber_black", 0.0095, 0.02, 0.028, at(q, RZ2Y), 20)
        p.box("steel_ecoat_black", (0.045, 0.032, 0.004), q + Vector((0, 0, 0.02)), bevel=0.001)
    return p.build(col)


def brake_corner(p, sy, x, front):
    rD = DISC_R
    th = DISC_T
    yc = sy * DISC_Y
    yhat = sy * HUB_FACE_Y
    Mh = at((x, 0, AXLE_Z), RZ2Y if sy > 0 else Euler((PI / 2, 0, 0)).to_matrix().to_4x4())
    yl = abs(yc)
    # 디스크(벤틸레이티드: 두 판 + 베인)
    gap = 0.009 if front else 0.0
    plate_t = (th - gap) / 2 if front else th
    if front:
        for zc in (yl - th / 2 + plate_t / 2, yl + th / 2 - plate_t / 2):
            p.lathe("cast_iron_disc", [(0.098, zc - plate_t / 2), (rD, zc - plate_t / 2), (rD, zc + plate_t / 2), (0.098, zc + plate_t / 2)], Mh, 72, bevel=0.0008, closed=True)
        for k in range(40):
            a = 2 * PI * k / 40
            r = (rD + 0.1) / 2
            p.box("cast_iron_disc", (rD - 0.105, 0.005, gap + 0.0005), Mh @ Vector((r * math.cos(a), r * math.sin(a), yl)),
                  Mh.to_3x3().to_4x4() @ Euler((0, 0, a + 0.25)).to_matrix().to_4x4(), bevel=0.0006, segs=1)
    else:
        p.lathe("cast_iron_disc", [(0.098, yl - th / 2), (rD, yl - th / 2), (rD, yl + th / 2), (0.098, yl + th / 2)], Mh, 72, bevel=0.0008, closed=True)
    # 햇 + 휠허브 플랜지 + 스터드
    p.lathe("cast_iron_disc", [(0.0, abs(yhat) - 0.006), (0.034, abs(yhat) - 0.006), (0.034, abs(yhat)), (0.085, abs(yhat)), (0.092, abs(yhat) - 0.006),
                               (0.096, yl - 0.004), (0.102, yl - th / 2 + 0.002), (0.098, yl - th / 2 + 0.002), (0.088, yl - 0.004), (0.08, abs(yhat) - 0.008), (0.0, abs(yhat) - 0.008)],
            Mh, 64, bevel=0.0008, closed=False)
    p.cyl("steel_zinc", 0.032, 0.012, Mh @ Vector((0, 0, abs(yhat) + 0.005)), Mh.to_3x3().to_4x4(), segs=32, bevel=0.002)
    for k in range(5):
        a = 2 * PI * k / 5 + PI / 2
        q = Mh @ Vector((0.0572 * math.cos(a), 0.0572 * math.sin(a), abs(yhat) + 0.008))
        p.cyl("steel_zinc", 0.0065, 0.02, q, Mh.to_3x3().to_4x4(), segs=12, bevel=0.0008)
    # 허브 베어링(너클 → 햇)
    y0b = KNUCKLE_Y + 0.025
    p.lathe("steel_zinc", [(0.0, y0b), (0.052, y0b), (0.052, y0b + 0.01), (0.043, y0b + 0.016), (0.043, abs(yhat) - 0.008), (0.0, abs(yhat) - 0.008)],
            Mh, 40, bevel=0.0012)
    # 캘리퍼
    phi = D2R(5)          # 차체 모델과 같이 앞뒤 모두 차축 앞쪽
    rc = rD - 0.03
    cxz = Vector((x + rc * math.cos(phi), 0, AXLE_Z + rc * math.sin(phi)))
    rad = Vector((math.cos(phi), 0, math.sin(phi)))
    tan = Vector((-math.sin(phi), 0, math.cos(phi)))
    Rc = Matrix((rad, Vector((0, 1, 0)), tan.cross(Vector((0, 0, 0))) if False else rad.cross(Vector((0, 1, 0))))).transposed().to_4x4()
    # Rc 열: x=rad, y=+y, z=rad×y(=접선 방향)
    W = 0.175 if front else 0.16
    yin = yl - th / 2
    yout = yl + th / 2

    def C(u, w, yy):
        return Vector((cxz.x, 0, cxz.z)) + rad * u + Rc.to_3x3() @ Vector((0, 0, w)) + Vector((0, sy * yy, 0))

    m = "caliper_paint"
    # 안쪽 피스톤 몸통(둥근 주조) + 브리지 두 팔(사이로 패드가 보임) + 바깥 손가락 2
    p.box(m, (0.066, 0.03, W), C(-0.004, 0, yin - 0.019), Rc, bevel=0.011, segs=3)
    for w in (-W * 0.36, W * 0.36):
        p.box(m, (0.036, th + 0.056, W * 0.22), C(0.04, w, yl), Rc, bevel=0.009, segs=3)
    p.box(m, (0.03, th + 0.05, W * 0.6), C(0.05, 0, yl), Rc, bevel=0.008, segs=3)
    for w in (-W * 0.24, W * 0.24):
        p.box(m, (0.056, 0.016, W * 0.36), C(-0.002, w, yout + 0.012), Rc, bevel=0.007, segs=3)
    p.box(m, (0.022, 0.006, W * 0.5), C(0.022, 0, yout + 0.021), Rc, bevel=0.0025, segs=2)   # 바깥 리브
    # 앵커 브래킷(강철)
    p.box("steel_ecoat_black", (0.02, 0.012, W + 0.03), C(-0.045, 0, yin - 0.006), Rc, bevel=0.004, segs=2)
    for w in (-W / 2 - 0.006, W / 2 + 0.006):
        p.bolt(C(-0.045, w, yin - 0.012), (0, -sy, 0), 0.009)
    # 브래킷 → 너클
    for w in (-W * 0.38, W * 0.38):
        p.beam("steel_ecoat_black", C(-0.05, w, KNUCKLE_Y + 0.01), C(-0.05, w, yin - 0.01), 0.022, 0.014, up=(0, 0, 1), bevel=0.003)
    for w in (-W * 0.22, W * 0.22):
        p.cyl(m, 0.021 if front else 0.019, 0.02, C(-0.005, w, yin - 0.036), RZ2Y, segs=28, bevel=0.003)
    for s in (-1, 1):
        p.cyl("rubber_black", 0.009, 0.03, C(-0.02, s * (W / 2 + 0.008), yin - 0.01), RZ2Y, segs=16, bevel=0.002)
        p.box("steel_ecoat_black", (0.03, 0.02, 0.02), C(-0.03, s * (W / 2 + 0.005), yin - 0.02), Rc, bevel=0.003)
    for s in (-1, 1):
        p.box("steel_zinc", (0.045, 0.004, W * 0.7), C(-0.005, 0, yl + s * (th / 2 + 0.003)), Rc, bevel=0.0008)
    p.cyl("steel_zinc", 0.004, 0.012, C(0.02, W * 0.35, yin - 0.035), RZ2Y, segs=6)
    # 브레이크 호스
    h0 = C(0.01, -W * 0.3, yin - 0.03)
    h1 = h0 + Vector((0, -sy * 0.08, 0.20))
    p.tube("rubber_black", spline([h0, h0 + Vector((0, -sy * 0.02, 0.04)), h1 + Vector((0, 0, -0.06)), h1], 0.012), 0.005, 10)
    p.cyl("steel_zinc", 0.0075, 0.02, h0, RZ2Y, segs=6, bevel=0.001)
    if not front:
        # EPB 모터
        q = C(-0.03, W * 0.15, yin - 0.06)
        p.cyl("plastic_black", 0.022, 0.06, q + Vector((0, 0, 0)), frame_z(tan), segs=24, bevel=0.003)
        p.connector(q + tan * 0.03, tan, (0.02, 0.016, 0.014))
    # 더스트 실드
    p.lathe("steel_zinc", [(0.07, yl - th / 2 - 0.022), (rD + 0.004, yl - th / 2 - 0.016), (rD + 0.006, yl - th / 2 - 0.006)], Mh, 64, closed=False)


def build_brakes(col):
    p = Part("brakes", "chassis")
    for sy in (1, -1):
        brake_corner(p, sy, XF, True)
        brake_corner(p, sy, XR, False)
    return p.build(col)


def build_steering(col):
    p = Part("steering_rack", "chassis")
    x, z = 1.31, 0.36
    M = at((x, -0.40, z), RZ2Y)
    p.lathe("alu_cast", [(0.0, 0.0), (0.03, 0.0), (0.03, 0.02), (0.026, 0.03), (0.026, 0.62), (0.03, 0.63), (0.03, 0.66), (0.0, 0.66)], M, 32, bevel=0.0015)
    # 피니언 하우징 + 입력축(+y 쪽 운전석 LHD: 왼쪽)
    pin = Vector((x, 0.18, z))
    p.cyl("alu_cast", 0.045, 0.09, pin, None, segs=32, bevel=0.004)
    p.cyl_between("steel_ecoat_black", pin + Vector((0, 0, 0.045)), pin + Vector((-0.10, 0.0, 0.30)), 0.012, segs=16)
    p.lathe("rubber_black", [(0.0, 0.0), (0.035, 0.0), (0.04, 0.02), (0.025, 0.04), (0.0, 0.04)], at(pin + Vector((-0.02, 0, 0.09)), frame_z((-0.10, 0, 0.255))), 24)
    p.lathe("steel_zinc", [(0.0, -0.01), (0.018, -0.01), (0.018, 0.02), (0.0, 0.02)], at(pin + Vector((-0.10, 0.0, 0.30)), frame_z((-0.10, 0, 0.255))), 20, bevel=0.002)
    # 벨트 구동 R-MDPS 모터(랙 평행)
    mp = Vector((x - 0.07, -0.12, z - 0.01))
    p.cyl("alu_cast", 0.04, 0.15, mp, RZ2Y, segs=36, bevel=0.004)
    p.box("alu_cast", (0.12, 0.05, 0.10), (x - 0.04, -0.20, z), bevel=0.006, segs=3)
    p.cyl("alu_cast", 0.045, 0.06, (x, -0.20, z), RZ2Y, segs=32, bevel=0.003)
    p.box("alu_cast", (0.07, 0.10, 0.06), (x - 0.10, -0.12, z + 0.035), bevel=0.005)
    p.connector((x - 0.10, -0.12, z + 0.065), (0, 0, 1), (0.04, 0.025, 0.02))
    p.bolt_circle(mp + Vector((0, 0.075, 0)), (0, 1, 0), 0.032, 4, 0.006)
    # 클램프
    for y in (-0.30, 0.20):
        Mc = at((x, y, z), RZ2Y)
        p.ring("steel_ecoat_black", 0.026, 0.034, 0.03, Mc, 24, bevel=0.002)
        p.box("steel_ecoat_black", (0.08, 0.03, 0.006), (x, y, z - 0.03), bevel=0.0015)
        for dx in (-0.03, 0.03):
            p.bolt((x + dx, y, z - 0.027), (0, 0, 1), 0.008)
    # 부츠 + 타이로드 + 타이로드 엔드
    for sy in (1, -1):
        y0 = 0.26 if sy > 0 else -0.40
        Mb = at((x, y0, z), RZ2Y if sy > 0 else Euler((PI / 2, 0, 0)).to_matrix().to_4x4())
        p.boot("rubber_black", Mb, 0.03, 0.013, 0.0, 0.14, 8, amp=0.3)
        tre = Vector((1.33, sy * 0.67, 0.375))
        a = Vector((x, sy * (abs(y0) + 0.13), z))
        p.cyl_between("steel_zinc", a, tre - (tre - a).normalized() * 0.06, 0.009, segs=14)
        p.cyl_between("steel_ecoat_black", tre - (tre - a).normalized() * 0.08, tre - (tre - a).normalized() * 0.01, 0.013, segs=6, bevel=0.0015)
        p.lathe("steel_ecoat_black", [(0.0, -0.02), (0.02, -0.02), (0.022, 0.0), (0.02, 0.02), (0.0, 0.02)], at(tre, Matrix.Identity(4)), 20)
        p.lathe("rubber_black", [(0.0, 0.015), (0.016, 0.015), (0.012, 0.035), (0.0, 0.035)], at(tre, Matrix.Identity(4)), 16)
        p.cyl("steel_zinc", 0.01, 0.008, tre + Vector((0, 0, -0.03)), segs=6, bevel=0.001)
    return p.build(col)


# ================================================================ 씬
GROUPS = {}


def build_all():
    make_materials()
    col = bpy.data.collections.new("EGMP")
    bpy.context.scene.collection.children.link(col)
    objs = []
    objs.append(build_pack_tray(col))
    objs.append(build_pack_cover(col))
    objs.append(build_cooling_plate(col))
    objs.append(build_modules(col))
    objs.append(build_bms(col))
    objs.append(build_pack_connector(col))
    objs += build_rear_pe(col)
    objs += build_front_pe(col)
    objs += build_charging(col)
    objs.append(build_hv(col))
    objs += build_thermal(col)
    objs.append(build_subframe_front(col))
    objs.append(build_subframe_rear(col))
    objs.append(build_front_suspension(col))
    objs.append(build_rear_suspension(col))
    objs.append(build_brakes(col))
    objs.append(build_steering(col))
    return col, objs


def tri_count(objs):
    total = 0
    unique = 0
    seen = set()
    for o in objs:
        if o.type != "MESH":
            continue
        me = o.data
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        total += n
        if me.name not in seen:
            seen.add(me.name)
            unique += n
    return total, unique


def export(col):
    bpy.ops.object.select_all(action="DESELECT")
    for o in col.all_objects:
        o.select_set(True)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_extras=True,
                              export_yup=True, export_apply=False, export_normals=True, export_tangents=False,
                              export_materials="EXPORT", export_animations=False, export_gpu_instances=False)


# ================================================================ 미리보기
EXPLODE = {
    "pack_cover": (-0.25, 0, 1.25),
    "modules": (0, 0, 0.52),
    "bms": (0.10, 0, 0.52),
    "cooling_plate": (0, 0, 0.16),
    "pack_connector": (0.0, 0, 0.0),
    "rear_motor": (-0.45, 0.05, 0.30),
    "rear_reducer": (-0.45, -0.25, 0.30),
    "rear_inverter": (-0.45, 0.05, 0.62),
    "rear_driveshafts": (-0.45, 0, 0.0),
    "front_motor": (0.50, -0.05, 0.30),
    "front_reducer": (0.50, 0.25, 0.30),
    "front_inverter": (0.50, -0.05, 0.62),
    "front_driveshafts": (0.50, 0, 0.0),
    "iccu": (-0.55, 0.0, 0.62),
    "charge_port": (-0.2, -0.35, 0.35),
    "lv_battery": (0.40, 0.25, 0.55),
    "radiator": (0.55, 0, 0.20),
    "heat_pump": (0.45, -0.25, 0.70),
    "coolant_lines": (0, 0, 0.0),
    "hv_cables": (0, 0, 0.0),
    "front_subframe": (0.50, 0, -0.18),
    "rear_subframe": (-0.45, 0, -0.18),
    "front_suspension": (0.50, 0, 0.0),
    "rear_suspension": (-0.45, 0, 0.0),
    "brakes": (0, 0, 0.0),
    "steering_rack": (0.50, 0, -0.08),
}


def setup_render():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 24 if FAST else 64
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.resolution_x = 1600
    sc.render.resolution_y = 1000
    sc.render.resolution_percentage = 60 if FAST else 100
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = -1.1
    try:
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    w = bpy.data.worlds.new("studio")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.30, 0.32, 0.35, 1)
    bg.inputs[1].default_value = 0.45
    sc.world = w
    # 바닥
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.name = "_floor"
    fm = bpy.data.materials.new("_floor")
    fm.use_nodes = True
    b = fm.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (0.30, 0.31, 0.33, 1)
    b.inputs["Roughness"].default_value = 0.6
    fl.data.materials.append(fm)
    # 조명
    def area(name, loc, rot, size, power, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.size = size
        ld.energy = power
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        sc.collection.objects.link(lo)
        return lo
    def aim(o, target):
        d = Vector(target) - o.location
        o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    k = area("_key", (3.0, 3.5, 5.0), (0, 0, 0), 3.0, 3200)
    aim(k, (0, 0, 0.3))
    f = area("_fill", (-3.5, -4.0, 3.0), (0, 0, 0), 5.0, 700, (0.88, 0.93, 1.0))
    aim(f, (0, 0, 0.3))
    r = area("_rim", (-4.0, 3.5, 2.5), (0, 0, 0), 2.0, 1800, (1.0, 0.96, 0.9))
    aim(r, (0, 0, 0.3))
    u = area("_under", (0.0, 0.0, -2.2), (0, 0, 0), 5.0, 0)
    aim(u, (0, 0, 0.3))
    cam_d = bpy.data.cameras.new("_cam")
    cam_d.lens = 45
    cam = bpy.data.objects.new("_cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam, fl, u


def shoot(cam, loc, target, path, lens=45):
    cam.location = loc
    cam.data.lens = lens
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def preview(objs):
    cam, floor, under = setup_render()
    shoot(cam, (4.3, 3.6, 2.5), (0.05, 0, 0.32), os.path.join(HERE, "preview_front34.png"), 42)
    floor.hide_render = True
    under.data.energy = 450
    shoot(cam, (2.9, -3.5, -1.9), (0.05, 0, 0.30), os.path.join(HERE, "preview_under.png"), 33)
    floor.hide_render = False
    under.data.energy = 0
    for o in objs:
        off = EXPLODE.get(o.name)
        if off:
            o.location += Vector(off)
    shoot(cam, (4.4, 4.6, 3.3), (-0.15, 0, 0.55), os.path.join(HERE, "preview_exploded34.png"), 34)
    for o in objs:
        off = EXPLODE.get(o.name)
        if off:
            o.location -= Vector(off)


# ================================================================ 차체 맞춤
from mathutils.bvhtree import BVHTree  # noqa: E402


def load_body():
    """ioniq6.glb를 BODY 컬렉션으로 불러온다(렌더·내보내기 제외)."""
    if not os.path.exists(BODY_GLB):
        print("EGMP body model not found:", BODY_GLB)
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=BODY_GLB)
    new = [o for o in bpy.data.objects if o not in before]
    bc = bpy.data.collections.new("BODY")
    bpy.context.scene.collection.children.link(bc)
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        bc.objects.link(o)
        o.hide_render = True
    return bc


def body_bvh(bc, prefixes):
    V, P = [], []
    for o in bc.objects:
        if o.type != "MESH" or not any(o.name.startswith(pf) for pf in prefixes):
            continue
        M = o.matrix_world
        off = len(V)
        V += [M @ v.co for v in o.data.vertices]
        P += [[off + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V, P) if P else None


def fit_charge_port(skin, x0=-1.95, z0=0.84, inset=0.010):
    """외판(body_paint)에 레이캐스트해 충전구 바깥면을 외판과 평행하게, 가장 가까운 점이 inset만큼 안쪽이 되게 둔다."""
    h = skin.ray_cast(Vector((x0, -2.0, z0)), Vector((0, 1, 0)))
    if h[0] is None:
        print("EGMP charge port: no skin hit, using defaults")
        return
    p0 = h[0]
    n = h[1].normalized()
    if n.y > 0:
        n = -n
    R = frame_z(n, up=(0, 0, 1))
    ux, vy = R.to_3x3().col[0], R.to_3x3().col[1]

    def S(u, v):
        q = p0 + ux * u + vy * v
        hh = skin.ray_cast(q + n * 0.3, -n)
        return hh[0]
    W, H = CP_W / 2, CP_H / 2
    t = S(0, H) - S(0, -H)
    r = S(W, 0) - S(-W, 0)
    n2 = r.cross(t).normalized()
    if n2.dot(n) < 0:
        n2 = -n2
    samples = [S(u * W, v * H) for u in (-1, -0.5, 0, 0.5, 1) for v in (-1, -0.5, 0, 0.5, 1)]
    samples = [q for q in samples if q is not None]
    c0 = sum(samples, Vector()) / len(samples)
    off = min((q - c0).dot(n2) for q in samples) - inset
    CP["c"] = c0 + n2 * off
    CP["R"] = frame_z(n2, up=(0, 0, 1))
    print("EGMP charge port face center %s normal %s (skin hit %s)" % (tuple(round(v, 4) for v in CP["c"]),
                                                                      tuple(round(v, 3) for v in n2), tuple(round(v, 4) for v in p0)))


WHEELS = [(sx * XF, sy * TRACK_Y) for sx in (1, -1) for sy in (1, -1)]


def escapes(bvh, v, d, tilt_axis, ang=8.0):
    """v에서 d 방향과 tilt_axis 쪽으로 ±ang° 기운 광선 3개가 모두 막히지 않으면 True(패널 이음 틈 오검출 방지)."""
    for a in (0.0, ang, -ang):
        dd = (Matrix.Rotation(D2R(a), 3, d.cross(tilt_axis).normalized()) @ d) if a else d
        if bvh.ray_cast(v + dd * 0.003, dd)[0] is not None:
            return False
    return True


def via_wheel(v):
    """옆 광선이 바퀴 원판(반지름 0.344) 안을 지나면 휠 스포크 사이로 보이는 것(정상)."""
    return any(wy * v.y > 0 and math.hypot(v.x - wx, v.z - AXLE_Z) < 0.344 for (wx, wy) in WHEELS)


def fit_check(col, bc):
    """부품 정점에서 바깥(옆·위·앞뒤)으로 쏜 광선이 차체·바퀴에 막히지 않고 빠져나가면 '차체 밖'으로 센다.
    사이드 실 높이(z 0.215)보다 낮은 점은 바닥 노출로 허용하되, 두 차축 사이에서 사이드 실 외판보다 바깥(|y|)이면 센다.
    타이어 부피(반지름 0.25~0.344, 폭 0.689~0.929)와 겹치는 점도 센다. 브레이크는 휠 안쪽이라 옆 검사 제외."""
    occ = body_bvh(bc, ("body_paint", "body_trim", "wheel_", "glass", "lights", "badges"))
    skin = body_bvh(bc, ("body_paint", "body_trim"))
    print("EGMP FIT  part                  verts  side_out  up_out  end_out  under_lat  tire  (arch_gap_view)")
    bad = {}
    for o in sorted(col.all_objects, key=lambda o: o.name):
        if o.type != "MESH" or (o.name.startswith("module_") and o.name != "module_00"):
            continue
        M = o.matrix_world
        vs = o.data.vertices
        step = max(1, len(vs) // 8000)
        n = so = uo = eo = ul = tire = ag = 0
        ex = []
        for k in range(0, len(vs), step):
            v = M @ vs[k].co
            n += 1
            sy = 1.0 if v.y >= 0 else -1.0
            if v.z >= 0.215 and o.name != "brakes":
                if escapes(occ, v, Vector((0, sy, 0)), Vector((0, 0, 1))) and not via_wheel(v):
                    if abs(v.y) < 0.66 and any(abs(v.x - wx) < 0.45 for (wx, _) in WHEELS):
                        ag += 1        # 휠아치 틈(타이어 앞뒤)으로 안쪽이 보이는 것: 차체 밖이 아님
                    else:
                        so += 1
                        ex.append(("side", v))
            if v.z >= 0.215 and escapes(occ, v, Vector((0, 0, 1)), Vector((1, 0, 0))):
                uo += 1
                ex.append(("up", v))
            if abs(v.x) > 1.7 and v.z >= 0.215:
                sx = 1.0 if v.x > 0 else -1.0
                if escapes(occ, v, Vector((sx, 0, 0)), Vector((0, 0, 1))):
                    eo += 1
                    ex.append(("end", v))
            if v.z < 0.215 and abs(v.x) < 1.0:
                h = skin.ray_cast(Vector((v.x, sy * 3.0, 0.215)), Vector((0, -sy, 0)))
                if h[0] is not None and abs(v.y) > abs(h[0].y) - 0.01:
                    ul += 1
                    ex.append(("under", v))
            for (wx, wy) in WHEELS:
                if wy * v.y > 0 and 0.689 < abs(v.y) < 0.929:
                    r = math.hypot(v.x - wx, v.z - AXLE_Z)
                    if 0.25 < r < 0.344:
                        tire += 1
                        ex.append(("tire", v))
        flag = so + uo + eo + ul + tire
        print("EGMP FIT  %-20s %6d %8d %7d %8d %10d %5d  (%d)%s" % (o.name, n, so, uo, eo, ul, tire, ag, "  <--" if flag else ""))
        if flag:
            bad[o.name] = ex
            for kind in ("side", "up", "end", "under", "tire"):
                pts = [v for (kk, v) in ex if kk == kind]
                if pts:
                    lo = [min(q[c] for q in pts) for c in range(3)]
                    hi = [max(q[c] for q in pts) for c in range(3)]
                    print("EGMP FIT      %-5s %4d  x %.3f..%.3f  y %.3f..%.3f  z %.3f..%.3f" % (kind, len(pts), lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]))
    # 충전구 바깥면 → 외판 거리(법선 방향 최소값)
    o = bpy.data.objects.get("charge_port")
    if o is not None:
        n = CP["R"].to_3x3() @ Vector((0, 0, 1))
        skin_only = body_bvh(bc, ("body_paint",))
        ds = []
        for vv in o.data.vertices:
            v = o.matrix_world @ vv.co
            h = skin_only.ray_cast(v, n)
            if h[0] is not None:
                ds.append((h[0] - v).length)
        if ds:
            print("EGMP FIT  charge_port 외판까지 최소 %.4f m (법선 %s)" % (min(ds), tuple(round(c, 3) for c in n)))
    return bad


def overlay(objs, bc):
    """차체 반투명 + 부품: 옆·위·앞 정투영 렌더."""
    cam, floor, under = setup_render()
    sc = bpy.context.scene
    floor.hide_render = True
    sc.cycles.samples = 16 if FAST else 48
    sc.cycles.transparent_max_bounces = 64
    sc.render.resolution_percentage = 100
    sc.view_settings.exposure = -0.6
    g = bpy.data.materials.new("_ghost")
    g.use_nodes = True
    nt = g.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    pb = nt.nodes.new("ShaderNodeBsdfPrincipled")
    pb.inputs["Base Color"].default_value = (0.25, 0.45, 0.85, 1)
    pb.inputs["Roughness"].default_value = 0.4
    mix.inputs[0].default_value = 0.16
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(pb.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    for o in bc.objects:
        if o.type != "MESH":
            continue
        keep = o.name.startswith(("body_paint", "body_trim", "wheel_"))
        o.hide_render = not keep
        if keep:
            for i in range(len(o.data.materials)):
                o.data.materials[i] = g
    cam.data.type = "ORTHO"

    def ortho(loc, d, scale, rx, ry, name):
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        cam.data.ortho_scale = scale
        cam.location = loc
        cam.rotation_euler = Vector(d).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = os.path.join(HERE, name)
        bpy.ops.render.render(write_still=True)
    ortho((-0.1, -8.0, 0.74), (0, 1, 0), 5.2, 1800, 760, "overlay_side.png")
    ortho((-0.1, 0.0, 8.0), (0, 0, -1), 5.2, 1800, 820, "overlay_top.png")
    ortho((8.0, 0.0, 0.74), (-1, 0, 0), 2.35, 1200, 860, "overlay_front.png")
    for o in bc.objects:
        o.hide_render = True
    cam.data.type = "PERSP"


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bc = load_body()
    if bc is not None:
        skin = body_bvh(bc, ("body_paint",))
        fit_charge_port(skin)
    col, objs = build_all()
    total, unique = tri_count(list(col.all_objects))
    print("EGMP pack x: %.3f .. %.3f" % (PACK_XR, PACK_XF))
    print("EGMP triangles on screen: %d, unique meshes: %d" % (total, unique))
    for o in objs:
        if o.type == "MESH":
            print("  %-20s %7d" % (o.name, len(o.data.loop_triangles)))
    export(col)
    print("EGMP exported", GLB, os.path.getsize(GLB) // 1024, "KB")
    if bc is not None and (FIT or NO_RENDER is False):
        fit_check(col, bc)
    if FIT and bc is not None:
        overlay(objs, bc)
    elif not NO_RENDER:
        preview(objs)


main()
