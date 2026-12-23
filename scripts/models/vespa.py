"""Tidies the scanned Vespa: faces it +z, stands it on its wheels, straightens the turned handlebar, gives it a second mirror, and takes off its stand and lock.
  python3 scripts/models/vespa.py <unzipped Sketchfab folder> <output folder>
"""
import json, os, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; g = json.load(open(src+'/scene.gltf')); raw = open(src+'/scene.bin','rb').read()
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; t = {5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; z = int(t[-1]); s = v.get('byteStride', n*z)
    x = np.frombuffer(raw, t, (a['count']-1)*s//z+n, v.get('byteOffset',0)+a.get('byteOffset',0)); return np.lib.stride_tricks.as_strided(x, (a['count'],n), (s,z)).copy()
Ps, Us, Ts, n0 = [], [], [], 0
for m in g['meshes']:
    q = m['primitives'][0]; p = acc(q['attributes']['POSITION']); Ps.append(p); Us.append(acc(q['attributes']['TEXCOORD_0'])); Ts.append(acc(q['indices']).reshape(-1,3).astype(int)+n0); n0 += len(p)
P, UV, T = np.vstack(Ps).astype(float), np.vstack(Us), np.vstack(Ts)
P = np.stack([P[:,1], P[:,2], P[:,0]], 1) # the file has x ahead, z up; see below for handedness
P *= 1.77/np.ptp(P[:,2]); P[:,1] -= P[:,1].min()
Image.MAX_IMAGE_PIXELS = None; im = Image.open(src+'/textures/Vespa_125_Metal_mat_Mod_le_12_u0_v0_baseColor.png').convert('RGB'); W = im.size[0]; tex = np.asarray(im)
def loose(T, least):
    """Drops scraps smaller than `least` triangles."""
    _, weld = np.unique(np.round(P,4), axis=0, return_inverse=True); w = weld.ravel()[T]; root = np.arange(w.max()+1)
    for _ in range(600):
        m = root[w].min(1); new = root.copy()
        for c in range(3): np.minimum.at(new, w[:,c], m)
        new = new[new]
        if (new == root).all(): break
        root = new
    r = root[w[:,0]]; return T[np.bincount(r)[r] >= least]
# The blue cable lock
c = np.zeros((len(T),3)); 
for w in ((.34,.33,.33),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6)):
    u = (UV[T]*np.array(w)[None,:,None]).sum(1); px = np.clip((u*W).astype(int),0,W-1); c += tex[px[:,1],px[:,0]]/4
lock = c[:,2] > c[:,0]*1.4+10; mids = P[T].mean(1); L = mids[lock]; near = np.zeros(len(T), bool)
for k in np.where((mids[:,2] < L[:,2].max()+.02) & (mids[:,1] > .24))[0]: near[k] = ((L-mids[k])**2).sum(1).min() < .014**2
T = loose(T[~near], 700)
z0 = P[:,2].min(); back = P[(P[:,2] < z0+.45) & (P[:,1] < .16)]; mid = np.median(P[np.unique(T)][P[np.unique(T)][:,1] < .75][:,0]); print('middle', mid)
# The stand hangs below the footboard and beside the back wheel.
def drop(bad): 
    global T; T = T[~bad[T].any(1)]
drop((P[:,1] < .165) & (P[:,2] > z0+.455) & (P[:,2] < z0+1.2)); drop((P[:,1] < .11) & (np.abs(P[:,0]-mid) > .085) & (P[:,2] < z0+1.2)); T = loose(T, 60)
# Everything that turns with the handlebar: the head above the neck, and the front wheel with its fork and mudguard.
neck = np.array([mid, .988, z0+1.25]); axis = np.array([0, 310, -115.]); axis /= np.linalg.norm(axis); d = P-neck; head = (d@axis > 0) & (P[:,1] > .93) & (P[:,2] > z0+.82)
Y, Z = P[:,1], P[:,2]-z0; edge = np.interp(Y, [0,.17,.409,.6,.7], [1.36,1.385,1.40,1.56,1.62]); front = Z > edge
def turn(v, a): k = axis; q = v-neck; return neck+q*np.cos(a)+np.cross(k,q)*np.sin(a)+np.outer(q@k,k)*(1-np.cos(a))
tyre = P[front & (Y < .3)]; best = min(np.radians(np.arange(-60,61,.5)), key=lambda a: np.std(turn(tyre,a)[:,0])); print('handlebar was turned', np.degrees(best), 'wheel sits at', turn(tyre,best)[:,0].mean()-mid)
moved = head | front; same = (head[T].all(1)) | (front[T].all(1)) | (~moved[T]).all(1); print('cut', (~same).sum()); T = T[same]
P[moved] = turn(P[moved], best); shift = turn(tyre,best)[:,0].mean()-mid; P[front,0] -= shift
T = loose(T, 25); P[:,0] -= mid
# The lock hid part of the left flank, so take that side of the seat and body from the right.
def copy(M, m=0., k=0.):
    """Adds a mirror image of some triangles, reflected in the upright plane x = m + kz."""
    global P, UV, T; u, ix = np.unique(M, return_inverse=True); n = np.array([1,0,-k])/np.hypot(1,k); T = np.vstack([T, ix.reshape(-1,3)[:,::-1]+len(P)]); P = np.vstack([P, P[u]-2*np.outer((P[u]-[m,0,0])@n, n)]); UV = np.vstack([UV, UV[u]])
from scipy.spatial import cKDTree
b = P[np.unique(T)]; b = b[(b[:,2] < z0+.95) & (b[:,1] > .45)]; tree = cKDTree(b); side = b[b[:,0] < -.04][::7]
def off(m, k): n = np.array([1,0,-k])/np.hypot(1,k); return np.median(tree.query(side-2*np.outer((side-[m,0,0])@n, n))[0])
m, k = min(((m, k) for m in np.arange(-.03,.031,.002) for k in np.arange(-.06,.061,.01)), key=lambda q: off(*q)); print('mirror plane', m, k, off(m, k))
q = P[T].mean(1); d = q[:,0]-m-k*q[:,2]; tail = (q[:,2] < z0+.98) & (q[:,1] > .43); M = T[tail & (d < -.043)]; T = T[~(tail & (d > .055))]; copy(M, m, k)
# The scan has one mirror; copy it to the other side.
V = np.unique(T); print('box now', P[V].min(0), P[V].max(0))
m = (P[:,1] > 1.10) & (np.abs(P[:,0]) > .155); M = T[m[T].all(1)]; print('mirror', len(M), P[np.unique(M)].min(0), P[np.unique(M)].max(0))
copy(M)
used, T = np.unique(T, return_inverse=True); T = T.reshape(-1,3); P, UV = P[used], UV[used]; P[:,1] -= P[:,1].min(); P[:,2] -= (P[:,2].min()+P[:,2].max())/2; P *= 1.77/np.ptp(P[:,2]); P, UV = P.astype('<f4'), UV.astype('<f4')
N = np.zeros_like(P); fn = np.cross(P[T[:,1]]-P[T[:,0]], P[T[:,2]]-P[T[:,0]]); _, weld = np.unique(np.round(P,4), axis=0, return_inverse=True); weld = weld.ravel(); A = np.zeros((weld.max()+1,3)) # smooth across texture seams
for k in range(3): np.add.at(A, weld[T[:,k]], fn)
N = (A/np.maximum(1e-12,np.linalg.norm(A,axis=1,keepdims=True)))[weld].astype('<f4'); print(len(T), 'triangles', P.min(0), P.max(0))
os.makedirs(out, exist_ok=True); parts = [P.tobytes(), N.tobytes(), UV.tobytes(), T.astype('<u4').tobytes()]; open(out+'/scene.bin','wb').write(b''.join(parts)); at = np.cumsum([0]+[len(p) for p in parts]).tolist()
im.resize((4096,4096), Image.LANCZOS).save(out+'/base.png', compress_level=1)
json.dump({'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'images':[{'uri':'base.png'}],'textures':[{'source':0}],'materials':[{'name':'scan','doubleSided':True,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.6}}],'buffers':[{'uri':'scene.bin','byteLength':at[4]}],
  'bufferViews':[{'buffer':0,'byteOffset':at[i],'byteLength':len(p)} for i,p in enumerate(parts)],'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(P),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(P),'type':'VEC2'},{'bufferView':3,'componentType':5125,'count':T.size,'type':'SCALAR'}]}, open(out+'/scene.gltf','w'))
