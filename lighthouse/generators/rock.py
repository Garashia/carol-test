# 角ばった岩。大きさはおよそ 2 x 2 x 1.4。倍率と回転を変えて使い回す。
import random
import bpy

random.seed(7)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
o = bpy.context.object
o.name = 'Rock'
for v in o.data.vertices:
    k = random.uniform(.78, 1.12)
    v.co.x *= k
    v.co.y *= k * .94
    v.co.z = max(-.35, v.co.z * k * .8 + (.25 if v.co.x > .2 else 0))
o.location.z = .35
m = bpy.data.materials.new('Rock')
m.use_nodes = True
b = m.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (.13, .17, .27, 1)
b.inputs['Roughness'].default_value = .92
o.data.materials.append(m)
