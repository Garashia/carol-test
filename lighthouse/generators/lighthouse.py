# 灯台。carol generator run lighthouse --replace で web/assets/models/lighthouse.glb になる。
# 高さは 1 単位 = 1m のつもりで約 9。world.json の size は倍率として掛かる。
# "Lamp" という名前の部品をゲーム側が探して光らせるので、名前は変えないこと。
import math
import bpy

def material(name, color, metallic=0.0, rough=0.8, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if glow:
        b.inputs['Emission Color'].default_value = (*color, 1)
        b.inputs['Emission Strength'].default_value = glow
    return m

plaster = material('Plaster', (.62, .66, .74))
band = material('Band', (.16, .22, .38))
iron = material('Iron', (.05, .07, .12), .7, .45)
stone = material('Stone', (.20, .24, .33))
glass = material('Lamp', (1.0, .72, .36), 0, .3)
wood = material('Door', (.20, .11, .07))

def add(name, mat):
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    return o

def cone(name, mat, z0, z1, r0, r1, sides=16):
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r0, radius2=r1,
                                    depth=z1 - z0, location=(0, 0, (z0 + z1) / 2))
    return add(name, mat)

# 土台と塔。塔は上に行くほど細く、帯で区切る。
cone('Plinth', stone, 0, .5, 1.75, 1.6, 10)
levels = 6
radius = lambda t: 1.25 - .5 * t ** .8
for i in range(levels):
    a, b = i / levels, (i + 1) / levels
    cone('Tower%d' % i, band if i % 2 else plaster, .5 + 5.9 * a, .5 + 5.9 * b, radius(a), radius(b))
cone('Gallery', iron, 6.4, 6.58, 1.12, 1.2)
for k in range(12):
    t = k * math.tau / 12
    bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=.025, depth=.5,
        location=(1.12 * math.cos(t), 1.12 * math.sin(t), 6.83))
    add('Post%d' % k, iron)
bpy.ops.mesh.primitive_torus_add(major_radius=1.12, minor_radius=.03, major_segments=24,
    minor_segments=5, location=(0, 0, 7.08))
add('Rail', iron)
cone('Lamp', glass, 6.62, 7.7, .5, .5, 12)
for k in range(6):
    t = k * math.tau / 6
    bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=.035, depth=1.12,
        location=(.56 * math.cos(t), .56 * math.sin(t), 7.16))
    add('Frame%d' % k, iron)
cone('Roof', band, 7.7, 8.5, .85, .06)
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.11, location=(0, 0, 8.55))
add('Finial', iron)
# 扉と窓。Blender の -Y がゲームの +Z (手前) になる。
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -1.18, 1.15))
add('Door', wood).scale = (.62, .3, 1.3)
for k, z in enumerate((3.2, 4.9)):
    t = -math.pi / 2 + .9 * (k + .4)
    r = radius((z - .5) / 5.9) - .04
    bpy.ops.mesh.primitive_cube_add(size=1, location=(r * math.cos(t), r * math.sin(t), z), rotation=(0, 0, t))
    add('Window%d' % k, iron).scale = (.16, .26, .46)
# 描画回数を減らすため、光る Lamp 以外を1つにまとめる。
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    o.select_set(o.name != 'Lamp')
bpy.context.view_layer.objects.active = bpy.data.objects['Plinth']
bpy.ops.object.join()
