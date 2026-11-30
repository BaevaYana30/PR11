import bpy, os, math
# Run in Blender: creates a separate shelf collection and exports it.
bpy.ops.object.select_all(action='DESELECT')
c=bpy.data.collections.new('VINYL Shelf'); bpy.context.scene.collection.children.link(c)
def box(name,loc,dim,color,bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    for old in list(o.users_collection):old.objects.unlink(o)
    c.objects.link(o);m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);o.data.materials.append(m)
    b=o.modifiers.new('Rounded edges','BEVEL');b.width=bevel;b.segments=3;o.modifiers.new('Normals','WEIGHTED_NORMAL');return o
box('Base',(0,0,.05),(2.4,1.25,.1),(.24,.12,.055))
for x in [-1.15,1.15]:box('Side',(x,0,.63),(.1,1.25,1.2),(.36,.19,.08))
box('Back',(0,.58,.63),(2.3,.09,1.2),(.24,.12,.055))
for i in range(9):
    box('Sleeve_%02d'%i,(-.92+i*.23,0,.65),(.10,1.05,1.08),[(.17,.26,.19),(.68,.45,.21),(.15,.15,.16)][i%3],.008)
bpy.ops.object.select_all(action='DESELECT')
for o in c.objects:o.select_set(True)
folder=os.path.dirname(bpy.data.filepath) if bpy.data.filepath else os.path.expanduser('~')
bpy.ops.export_scene.gltf(filepath=os.path.join(folder,'vinyl-shelf.glb'),export_format='GLB',use_selection=True)
