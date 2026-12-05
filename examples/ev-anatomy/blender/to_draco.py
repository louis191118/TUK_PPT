# AO를 구운 압축 전 GLB(<이름>.ao.raw.glb)를 Draco로 압축해 <이름>.ao.glb로 쓴다(정점 색·extras 유지).
# 실행: Blender -b --factory-startup -P to_draco.py -- web/assets/ev/ioniq6.ao.raw.glb
import bpy, sys, os

argv = sys.argv[sys.argv.index("--") + 1:]
src = os.path.abspath(argv[0])
out = src.replace(".ao.raw.glb", ".ao.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in bpy.context.scene.objects:
    if o.type != "MESH" or not o.data.color_attributes:
        continue
    me = o.data
    ca = me.color_attributes[0]
    me.color_attributes.active_color = ca
    me.attributes.render_color_index = me.color_attributes.find(ca.name)
want = dict(filepath=out, export_format="GLB", use_selection=False, export_yup=True, export_apply=False,
            export_normals=True, export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
            export_extras=True, export_attributes=False, export_materials="EXPORT", export_animations=False,
            export_gpu_instances=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
            export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14, export_draco_normal_quantization=10,
            export_draco_color_quantization=8, export_draco_generic_quantization=12)
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in props})
print("DRACO WROTE", out, os.path.getsize(out))
