"""Create a bevelled cylinder in stages. No camera, image or movie render."""
from math import cos, sin, pi


def cylinder_steps(radius=1.0, height=2.0, sides=40):
    vertices, faces = [], []

    def ring(r, z):
        return [(r*cos(2*pi*i/sides), r*sin(2*pi*i/sides), z) for i in range(sides)]

    def lift(r, z):
        start = len(vertices)
        vertices.extend(ring(r, z))
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((start-sides+i, start-sides+j, start+j, start+i))

    bevel = min(radius*0.09, height*0.07)
    vertices.extend(ring(radius-bevel, 0.0))
    faces.append(tuple(reversed(range(sides))))
    yield "base", vertices, faces
    lift(radius, bevel)
    yield "lower_edge", vertices, faces
    for level in range(1, 5):
        lift(radius, bevel+(height-2*bevel)*level/4)
        yield "wall", vertices, faces
    lift(radius-bevel, height)
    yield "upper_edge", vertices, faces
    faces.append(tuple(range(len(vertices)-sides, len(vertices))))
    yield "cap", vertices, faces


def install_in_blender(radius=1.0, height=2.0, sides=40, stream=False):
    import bpy
    import json
    import time

    obj = next((item for item in bpy.context.scene.objects
                if item.type == 'MESH' and item.get('rea_live_cylinder')), None)
    material = bpy.data.materials.get("Rea • glazed turquoise") or bpy.data.materials.new("Rea • glazed turquoise")
    material.diffuse_color = (0.043, 0.51, 0.43, 1.0)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = 0.30
    steps = iter(cylinder_steps(radius, height, sides))

    def advance():
        nonlocal obj
        try:
            stage, vertices, faces = next(steps)
        except StopIteration:
            return None
        mesh = bpy.data.meshes.new("Cylinder " + stage)
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(material)
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) == 4
        if obj is None:
            obj = bpy.data.objects.new("Rea Cylinder", mesh)
            bpy.context.collection.objects.link(obj)
            obj['rea_live_cylinder'] = True
        else:
            previous, obj.data = obj.data, mesh
            if not previous.users:
                bpy.data.meshes.remove(previous)
        bpy.context.view_layer.update()
        if stream:
            print("REA " + json.dumps(dict(stage=stage, version=bpy.app.version_string,
                vertices=[list(v.co) for v in mesh.vertices],
                faces=[list(f.vertices) for f in mesh.polygons])), flush=True)
            time.sleep(0.42)
        return 0.43

    advance()
    if bpy.app.background:
        while advance() is not None:
            pass
    else:
        previous_timer = bpy.app.driver_namespace.get('rea_cylinder_timer')
        if previous_timer and bpy.app.timers.is_registered(previous_timer):
            bpy.app.timers.unregister(previous_timer)
        bpy.app.driver_namespace['rea_cylinder_timer'] = advance
        bpy.app.timers.register(advance, first_interval=0.43)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


if __name__ == "__main__":
    import sys
    if "--" in sys.argv:
        import json
        args = json.loads(sys.argv[sys.argv.index("--")+1])
        install_in_blender(**args, stream=True)
    else:
        install_in_blender()
