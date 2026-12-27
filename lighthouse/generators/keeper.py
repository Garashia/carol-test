# 灯をともして歩く人。高さ約 1.7。手前 (+Z) が背中で、ランタンは右手。
import math
import bpy

def material(name, color, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = .9
    if glow:
        b.inputs['Emission Color'].default_value = (*color, 1)
        b.inputs['Emission Strength'].default_value = glow
    return m

cloak = material('Cloak', (.30, .36, .52))
hood = material('Hood', (.20, .25, .40))
light = material('Lantern', (.70, .88, 1.0), 1.0)

def add(name, mat):
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)

bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=.42, radius2=.14, depth=1.3, location=(0, 0, .65))
add('Cloak', cloak)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.22, location=(0, .02, 1.42))
add('Head', hood)
bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.25, radius2=.02, depth=.42, location=(0, -.05, 1.6), rotation=(.35, 0, 0))
add('Hood', hood)
bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=.03, depth=.5, location=(.36, .12, 1.0), rotation=(.2, math.pi / 2, 0))
add('Arm', cloak)
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.09, depth=.2, location=(.58, .15, .82))
add('Lantern', light)
