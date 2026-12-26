"""Pofi'nin oyun içi 3D modeli: low-poly, dört animasyonlu, GLB olarak dışa aktarılır.
Çalıştır:  python3 tools/3d/pofi.py
"""
import bpy, math, os, sys
from mathutils import Vector
D, C = bpy.data, bpy.context
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "models", "pofi.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)

# Renkler (lineer): oyunun paletiyle aynı
INK=(0.055,0.027,0.11,1); CORAL=(1.0,0.175,0.09,1); PEACH=(1.0,0.52,0.36,1)
GREEN=(0.18,0.62,0.22,1); WHITE=(0.95,0.95,0.95,1); PINK=(1.0,0.18,0.30,1)

def mat(name, rgb, rough=0.6):
    m=D.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=rgb
    b.inputs["Roughness"].default_value=rough
    b.inputs["Metallic"].default_value=0.0
    return m
M={k:mat(k,v) for k,v in dict(coral=CORAL,peach=PEACH,green=GREEN,white=WHITE,ink=INK,pink=PINK).items()}

SEG, RING = 20, 11   # low-poly: web için
def ball(r, loc, scale=(1,1,1), m='coral', seg=SEG, ring=RING, smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=ring)
    o=C.object; o.scale=scale
    o.data.materials.append(M[m])
    if smooth: bpy.ops.object.shade_smooth()
    return o

parts={}
parts['body']  = ball(1.0,(0,0,1.0),(1.0,0.92,1.05))
parts['belly'] = ball(0.58,(0,-0.66,0.56),(1.0,0.30,0.66),'peach')
parts['mouth'] = ball(0.19,(0,-0.88,0.95),(1.05,0.42,0.62),'ink')
parts['tongue']= ball(0.095,(0,-0.95,0.90),(1.0,0.5,0.55),'pink')
for sx,side in ((-1,'l'),(1,'r')):
    parts[f'eye_{side}']   = ball(0.30,(0.34*sx,-0.80,1.28),(1,0.55,1.12),'white')
    parts[f'pupil_{side}'] = ball(0.155,(0.355*sx,-0.94,1.26),(1,0.7,1.15),'ink')
    parts[f'shine_{side}'] = ball(0.055,(0.30*sx,-1.00,1.36),(1,1,1),'white',12,7)
    parts[f'cheek_{side}'] = ball(0.17,(0.70*sx,-0.66,0.95),(1,0.35,0.62),'pink',14,8)
    parts[f'arm_{side}']   = ball(0.25,(0.95*sx,0.10,0.78),(0.72,0.72,1.05))
    parts[f'foot_{side}']  = ball(0.34,(0.42*sx,-0.22,0.12),(1.0,1.25,0.45))
# filiz
bpy.ops.curve.primitive_bezier_curve_add(location=(0,0,2.0))
stem=C.object; stem.name="stem"; stem.data.bevel_depth=0.045; stem.data.resolution_u=4
stem.data.bevel_resolution=2
p=stem.data.splines[0].bezier_points
p[0].co=Vector((0,0,-0.1)); p[0].handle_left=Vector((0,0,-0.3)); p[0].handle_right=Vector((0,0,0.2))
p[1].co=Vector((0.05,0,0.42)); p[1].handle_left=Vector((-0.02,0,0.2)); p[1].handle_right=Vector((0.1,0,0.6))
stem.data.materials.append(M['ink'])
parts['stem']=stem
for sx,side,rot,sc in ((-1,'l',0.9,1.0),(1,'r',-0.75,0.85)):
    lf = ball(0.34,(0.30*sx,0,2.46),(1,1,1),'green',16,9)
    lf.rotation_euler=(0,rot,0.25*sx); lf.scale=(sc*1.0,0.2,sc*0.52)
    parts[f'leaf_{side}']=lf

# kök: tüm parçalar buna bağlanır, oyunda tek nesne gibi taşınır
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0,0,0))
root=C.object; root.name="Pofi"
for name,o in parts.items():
    o.name=name
    o.parent=root
    o.matrix_parent_inverse=root.matrix_world.inverted()

# ---------- animasyonlar ----------
def key(obj, frame, loc=None, rot=None, scl=None):
    if loc is not None: obj.location=loc; obj.keyframe_insert("location", frame=frame)
    if rot is not None: obj.rotation_euler=rot; obj.keyframe_insert("rotation_euler", frame=frame)
    if scl is not None: obj.scale=scl; obj.keyframe_insert("scale", frame=frame)

def start_action(obj, name):
    if obj.animation_data is None: obj.animation_data_create()
    a=D.actions.new(f"{name}_{obj.name}")
    obj.animation_data.action=a
    return a

def push(obj, track_name):
    ad=obj.animation_data
    if ad is None or ad.action is None: return
    t=ad.nla_tracks.new(); t.name=track_name
    t.strips.new(ad.action.name, 1, ad.action)
    ad.action=None

BASE={n:(tuple(o.location), tuple(o.rotation_euler), tuple(o.scale)) for n,o in parts.items()}
BASE['Pofi']=((0,0,0),(0,0,0),(1,1,1))
def reset():
    for n,o in parts.items():
        o.location, o.rotation_euler, o.scale = Vector(BASE[n][0]), Vector(BASE[n][1]), Vector(BASE[n][2])
    root.location=Vector((0,0,0)); root.rotation_euler=Vector((0,0,0)); root.scale=Vector((1,1,1))

CLIPS={}
def clip(name, fn, end):
    reset()
    used=fn()
    for o in used: push(o, name)
    CLIPS[name]=end

# 1) idle — nefes alma ve hafif salınım
def a_idle():
    b=parts['body']; start_action(b,"idle"); start_action(root,"idle")
    for f,s in ((1,(1.0,0.92,1.05)),(30,(1.03,0.95,1.01)),(60,(1.0,0.92,1.05))):
        key(b,f,scl=s)
    for f,z in ((1,0),(30,0.05),(60,0)):
        key(root,f,loc=(0,0,z))
    ll,lr=parts['leaf_l'],parts['leaf_r']
    for o,amp in ((ll,0.12),(lr,-0.12)):
        start_action(o,"idle"); r=list(BASE[o.name][1])
        for f,k in ((1,0),(30,amp),(60,0)):
            key(o,f,rot=(r[0],r[1],r[2]+k))
    return [b,root,ll,lr]
clip('idle', a_idle, 60)

# 2) wave — sağ kolu sallama, gövde hafif yana
def a_wave():
    ar=parts['arm_r']; start_action(ar,"wave")
    base=BASE['arm_r'][1]
    for f,k in ((1,0),(10,-1.1),(20,-0.6),(30,-1.1),(40,-0.6),(48,0)):
        key(ar,f,rot=(base[0],base[1],base[2]+k))
    start_action(root,"wave")
    for f,k in ((1,0),(14,0.09),(34,0.09),(48,0)):
        key(root,f,rot=(0,k,0))
    b=parts['body']; start_action(b,"wave")
    for f,s in ((1,(1.0,0.92,1.05)),(24,(1.02,0.94,1.03)),(48,(1.0,0.92,1.05))):
        key(b,f,scl=s)
    return [ar,root,b]
clip('wave', a_wave, 48)

# 3) jump — çömelme, sıçrama, iniş
def a_jump():
    start_action(root,"jump"); b=parts['body']; start_action(b,"jump")
    for f,z,s in ((1,0,(1.0,0.92,1.05)),(6,-0.12,(1.12,0.86,0.88)),
                  (14,1.25,(0.9,1.0,1.18)),(22,1.45,(0.95,0.95,1.1)),
                  (30,0,(1.14,0.88,0.86)),(36,0,(1.0,0.92,1.05))):
        key(root,f,loc=(0,0,z)); key(b,f,scl=s)
    for side,sx in (('l',-1),('r',1)):
        a=parts[f'arm_{side}']; start_action(a,"jump"); br=BASE[f'arm_{side}'][1]
        for f,k in ((1,0),(14,-1.3*1),(30,0.2),(36,0)):
            key(a,f,rot=(br[0],br[1],br[2]+k*sx*-1))
    return [root,b,parts['arm_l'],parts['arm_r']]
clip('jump', a_jump, 36)

# 4) talk — ağız açılıp kapanma
def a_talk():
    m=parts['mouth']; t=parts['tongue']; start_action(m,"talk"); start_action(t,"talk")
    bm=BASE['mouth'][2]; bt=BASE['tongue'][2]
    seq=((1,0.45),(6,1.25),(12,0.6),(18,1.15),(24,0.5),(30,1.0),(36,0.45))
    for f,k in seq:
        key(m,f,scl=(bm[0],bm[1],bm[2]*k))
        key(t,f,scl=(bt[0],bt[1],bt[2]*max(0.3,k*0.8)))
    return [m,t]
clip('talk', a_talk, 36)

reset()
C.scene.frame_end=60
# ---------- dışa aktar ----------
for o in C.scene.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB',
                          export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_apply=True, export_yup=True)
tris=sum(len(o.data.loop_triangles) if o.type=='MESH' else 0 for o in C.scene.objects)
for o in C.scene.objects:
    if o.type=='MESH': o.data.calc_loop_triangles()
tris=sum(len(o.data.loop_triangles) for o in C.scene.objects if o.type=='MESH')
print(f"CLIPS={CLIPS}")
print(f"TRIS={tris}  GLB={os.path.getsize(os.path.abspath(OUT))//1024}KB")
