"""Cuts the scanned TVS Jupiter free of the ground it was scanned on and stands it level, facing +z.
  python3 scripts/models/scan.py <unzipped Sketchfab folder> <glTF folder for bake.mjs>/jupiter
"""
import json, os, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; g = json.load(open(src+'/scene.gltf')); raw = open(src+'/scene.bin','rb').read()
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    return np.frombuffer(raw, {5126:'<f4',5125:'<u4'}[a['componentType']], a['count']*n, v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
q = g['meshes'][0]['primitives'][0]; P, UV, T = acc(q['attributes']['POSITION']).astype(float), acc(q['attributes']['TEXCOORD_0']), acc(q['indices']).reshape(-1,3).astype(int)
P = (np.c_[P, np.ones(len(P))] @ np.array(g['nodes'][0]['matrix']).reshape(4,4))[:,:3]
rot = lambda a, b: (lambda v, c: np.eye(3)+(K:=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]))+K@K/(1+c))(np.cross(a,b), a@b)
# Find the ground: the level plane that the most points lie on.
rng, best = np.random.default_rng(1), (0,)
for _ in range(1500):
    a, b, c = P[rng.choice(len(P),3,False)]; n = np.cross(b-a,c-a); l = np.linalg.norm(n)
    if l < 1e-6 or abs(n[1]/l) < .9: continue
    n = n/l*np.sign(n[1]); k = (np.abs(P@n-n@a) < .12).sum()
    if k > best[0]: best = (k, n, n@a)
_, n, d = best; R = rot(n, np.array([0,1.,0])); P = P@R.T; P[:,1] -= (R@(n*d))[1]
def keep(mask):
    """Drop triangles, then loose scraps."""
    global T; T = T[mask[T].all(1)]; _, weld = np.unique(np.round(P,3), axis=0, return_inverse=True); W = weld.ravel()[T]; root = np.arange(W.max()+1)
    for _ in range(400):
        m = root[W].min(1); new = root.copy()
        for c in range(3): np.minimum.at(new, W[:,c], m)
        new = new[new]
        if (new == root).all(): break
        root = new
    r = root[W[:,0]]; T = T[r == np.bincount(r).argmax()]
keep(P[:,1] > .3); V = np.unique(T)
xz = P[V][:,[0,2]]; w, e = np.linalg.eigh(np.cov(xz.T)); f = e[:,1]; f = f if (P[V][P[V][:,1] > 11][:,[0,2]].mean(0)-xz.mean(0))@f > 0 else -f # mirrors are at the front
P = np.stack([P[:,0]*f[1]-P[:,2]*f[0], P[:,1], P[:,0]*f[0]+P[:,2]*f[1]], 1); lo, hi = P[V].min(0), P[V].max(0); L = hi[2]-lo[2]; print('size', hi-lo)
z = (P[:,2]-lo[2])/L; keep(~((P[:,1] < 2.05) & (z > .33) & (z < .70))) # the centre stand
V = np.unique(T); z = (P[:,2]-lo[2])/L; back, front = [V[(z[V] > a) & (z[V] < b)] for a, b in ((.05,.33),(.70,1))]
rb, fb = [P[k][P[k][:,1].argmin()] for k in (back, front)]; a = np.arctan2(rb[1]-fb[1], fb[2]-rb[2]); print('lean fixed', np.degrees(a)) # up on its stand, the back wheel hangs clear
c, s = np.cos(a), np.sin(a); P[:,1], P[:,2] = P[:,1]*c+P[:,2]*s, P[:,2]*c-P[:,1]*s
body = P[V][(P[V][:,1] > 1.5) & (P[V][:,1] < 9)]; P[:,0] -= (body[:,0].min()+body[:,0].max())/2; P[:,1] -= P[V][:,1].min(); L = np.ptp(P[V][:,2]); P[:,2] -= P[V][:,2].min()+L/2; P *= 1.834/L # the real one is 1,834 mm long
used, T = np.unique(T, return_inverse=True); T = T.reshape(-1,3); P, UV = P[used].astype('<f4'), UV[used].astype('<f4')
N = np.zeros_like(P); fn = np.cross(P[T[:,1]]-P[T[:,0]], P[T[:,2]]-P[T[:,0]]); _, weld = np.unique(np.round(P,4), axis=0, return_inverse=True); weld = weld.ravel(); A = np.zeros((weld.max()+1,3)) # smooth across texture seams
for c in range(3): np.add.at(A, weld[T[:,c]], fn)
N = (A/np.maximum(1e-9,np.linalg.norm(A,axis=1,keepdims=True)))[weld].astype('<f4'); print(len(T), 'triangles', P.min(0), P.max(0))
os.makedirs(out, exist_ok=True); parts = [P.tobytes(), N.tobytes(), UV.tobytes(), T.astype('<u4').tobytes()]; open(out+'/scene.bin','wb').write(b''.join(parts)); at = np.cumsum([0]+[len(p) for p in parts]).tolist()
json.dump({'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'scan'}],'buffers':[{'uri':'scene.bin','byteLength':at[4]}],
  'bufferViews':[{'buffer':0,'byteOffset':at[i],'byteLength':len(p)} for i,p in enumerate(parts)],'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(P),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(P),'type':'VEC2'},{'bufferView':3,'componentType':5125,'count':T.size,'type':'SCALAR'}]}, open(out+'/scene.gltf','w'))
Image.MAX_IMAGE_PIXELS = None; im = Image.open(src+'/textures/Material_0_baseColor.jpeg').convert('RGB'); im = im.resize((2048,2048), Image.LANCZOS)
# Somebody's real registration is on the scan, so paint an invented plate over it, front and back.
from PIL import ImageDraw, ImageFont
tex = np.asarray(im).copy()
def plate(w, h, lines, size):
    p = Image.new('RGB', (w,h), '#e9e9e2'); d = ImageDraw.Draw(p); d.rectangle([3,3,w-4,h-4], outline='#222222', width=4); f = ImageFont.load_default(size)
    for i, t in enumerate(lines): d.text((w/2, h*(i+.5)/len(lines)), t, font=f, fill='#15171a', anchor='mm', stroke_width=2, stroke_fill='#15171a')
    return np.asarray(p)
for sign, x0, x1, y0, y1, zmin, art in ((-1,-.104,.110,.397,.503,.55,plate(420,208,['KOLKATA','BIKE'],78)), (1,-.156,.142,.778,.852,.25,plate(800,199,['KOLKATA'],128))):
    for t in T:
        p, n = P[t], N[t].mean(0)
        if (p[:,2]*sign).min() < zmin or n[2]*sign < .15: continue
        q = np.c_[p[:,0]*sign, p[:,1]]
        if q[:,0].max() < x0 or q[:,0].min() > x1 or q[:,1].max() < y0 or q[:,1].min() > y1: continue
        u = UV[t]*2048; a, b = np.floor(u.min(0)-1).astype(int), np.ceil(u.max(0)+1).astype(int); X, Y = np.meshgrid(np.arange(max(0,a[0]),min(2048,b[0]+1)), np.arange(max(0,a[1]),min(2048,b[1]+1))); D = (u[1,1]-u[2,1])*(u[0,0]-u[2,0])+(u[2,0]-u[1,0])*(u[0,1]-u[2,1])
        if abs(D) < 1e-6 or not X.size: continue
        l0 = ((u[1,1]-u[2,1])*(X+.5-u[2,0])+(u[2,0]-u[1,0])*(Y+.5-u[2,1]))/D; l1 = ((u[2,1]-u[0,1])*(X+.5-u[2,0])+(u[0,0]-u[2,0])*(Y+.5-u[2,1]))/D; l2 = 1-l0-l1; e = -.12
        x, y = [l0*q[0,k]+l1*q[1,k]+l2*q[2,k] for k in (0,1)]; m = (l0 > e) & (l1 > e) & (l2 > e) & (x > x0) & (x < x1) & (y > y0) & (y < y1)
        tex[Y[m], X[m]] = art[((y1-y[m])/(y1-y0)*(art.shape[0]-1)).astype(int), ((x[m]-x0)/(x1-x0)*(art.shape[1]-1)).astype(int)]
Image.fromarray(tex).save('public/models/jupiter.webp', quality=84, method=6)
