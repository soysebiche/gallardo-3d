"""Post-process gallardo_v3.glb: KHR_mesh_quantization (lossless-enough int16 positions, int8 normals,
int16 UVs, uint8 colours) -- supported natively by three.js GLTFLoader, no decoder needed."""
import json, struct, sys
import numpy as np

src = sys.argv[1] if len(sys.argv) > 1 else 'gallardo_v3_raw.glb'
dst = sys.argv[2] if len(sys.argv) > 2 else 'gallardo_v3.glb'
b = open(src, 'rb').read()
jlen = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jlen])
blen = struct.unpack('<I', b[20 + jlen:24 + jlen])[0]
bin_ = b[28 + jlen:28 + jlen + blen]

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def read_acc(i):
    a = j['accessors'][i]
    bv = j['bufferViews'][a['bufferView']]
    dt = np.dtype(CT[a['componentType']])
    nc = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride')
    if stride and stride != dt.itemsize * nc:
        arr = np.ndarray((a['count'], nc), dt, bin_, off, (stride, dt.itemsize))
    else:
        arr = np.frombuffer(bin_, dt, a['count'] * nc, off).reshape(-1, nc)
    return np.array(arr)

# which accessors are used as what
usage = {}
for m in j['meshes']:
    for p in m['primitives']:
        for k, ai in p['attributes'].items():
            usage.setdefault(ai, set()).add(k)
        if 'indices' in p:
            usage.setdefault(p['indices'], set()).add('INDEX')

# node per mesh
mesh_nodes = {}
for ni, nd in enumerate(j['nodes']):
    if 'mesh' in nd:
        mesh_nodes.setdefault(nd['mesh'], []).append(ni)

new_data = {}   # accessor index -> (array, componentType, normalized)
stride_of = {}  # accessor index -> byteStride (padded VEC3 int8 -> 4)
pos_fix = {}    # accessor index -> (center, half) for node transform

# positions: one shared dequantization range per mesh (all primitives of a mesh share the node transform)
mesh_pos_range = {}
for mi, m in enumerate(j['meshes']):
    pts = []
    for p in m['primitives']:
        ai = p['attributes'].get('POSITION')
        if ai is not None:
            pts.append(read_acc(ai).astype(np.float64))
    if pts:
        P = np.concatenate(pts)
        mn, mx = P.min(0), P.max(0)
        c = (mn + mx) / 2
        h = (mx - mn) / 2
        h[h < 1e-9] = 1.0
        mesh_pos_range[mi] = (c, h)
acc_mesh = {}
acc_mesh_n = {}
for mi, m in enumerate(j['meshes']):
    for p in m['primitives']:
        ai = p['attributes'].get('NORMAL')
        if ai is not None:
            acc_mesh_n.setdefault(ai, set()).add(mi)
for mi, m in enumerate(j['meshes']):
    for p in m['primitives']:
        ai = p['attributes'].get('POSITION')
        if ai is not None:
            acc_mesh.setdefault(ai, set()).add(mi)

for ai, uses in usage.items():
    a = j['accessors'][ai]
    if uses == {'POSITION'}:
        ms = acc_mesh[ai]
        assert len(ms) == 1
        mi = ms.pop()
        c, h = mesh_pos_range[mi]
        hu = float(max(h))            # uniform step keeps normals unchanged
        h = np.array([hu, hu, hu])
        P = read_acc(ai).astype(np.float64)
        q = np.clip(np.round((P - c) / h * 32767), -32767, 32767).astype(np.int16)
        new_data[ai] = (q, 5122, False)
        pos_fix[ai] = (c, h)
    elif uses == {'NORMAL'}:
        N = read_acc(ai).astype(np.float64)
        q = np.clip(np.round(N * 127), -127, 127).astype(np.int8)
        q4 = np.zeros((len(q), 4), np.int8); q4[:, :3] = q
        new_data[ai] = (q4, 5120, True)
        stride_of[ai] = 4
    elif uses == {'TEXCOORD_0'}:
        pass
    elif uses == {'COLOR_0'}:
        Cm = read_acc(ai).astype(np.float64)
        if a['componentType'] == 5126:
            q = np.clip(np.round(Cm * 255), 0, 255).astype(np.uint8)
            new_data[ai] = (q, 5121, True)
    elif uses == {'INDEX'}:
        I = read_acc(ai)
        if I.max() < 65535 and a['componentType'] != 5123:
            new_data[ai] = (I.astype(np.uint16).reshape(-1, 1), 5123, False)

# apply node transforms for quantized positions
for mi, m in enumerate(j['meshes']):
    fixes = set()
    for p in m['primitives']:
        ai = p['attributes'].get('POSITION')
        if ai in pos_fix:
            fixes.add(ai)
    if not fixes:
        continue
    ai = fixes.pop()
    c, h = pos_fix[ai]
    nodes = mesh_nodes.get(mi, [])
    assert len(nodes) == 1
    nd = j['nodes'][nodes[0]]
    assert 'matrix' not in nd
    s = np.array(nd.get('scale', [1, 1, 1]), dtype=np.float64)
    t = np.array(nd.get('translation', [0, 0, 0]), dtype=np.float64)
    q = nd.get('rotation', [0, 0, 0, 1])
    x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    s2 = s * h / 32767.0
    t2 = t + R @ (s * c)
    nd['scale'] = [float(v) for v in s2]
    nd['translation'] = [float(v) for v in t2]

# rebuild buffer
out = bytearray()
new_bvs = []
acc_bv = {}
for ai, a in enumerate(j['accessors']):
    if ai in new_data:
        arr, ct, norm = new_data[ai]
        raw = np.ascontiguousarray(arr).tobytes()
        a['componentType'] = ct
        if norm:
            a['normalized'] = True
        else:
            a.pop('normalized', None)
        if a.get('type') == 'SCALAR' or True:
            pass
    else:
        bv = j['bufferViews'][a['bufferView']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = bv['byteLength'] - a.get('byteOffset', 0)
        raw = bin_[off:off + bv['byteLength']] if a.get('byteOffset', 0) == 0 and not bv.get('byteStride') else None
        if raw is None:
            arr = read_acc(ai)
            raw = np.ascontiguousarray(arr).tobytes()
    while len(out) % 4:
        out.append(0)
    _bv = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw)}
    if ai in stride_of:
        _bv['byteStride'] = stride_of[ai]
    new_bvs.append(_bv)
    a['bufferView'] = len(new_bvs) - 1
    a.pop('byteOffset', None)
    out += raw
while len(out) % 4:
    out.append(0)
j['bufferViews'] = new_bvs
j['buffers'] = [{'byteLength': len(out)}]

# update POSITION min/max to quantized integer values
for ai in pos_fix:
    arr = new_data[ai][0]
    j['accessors'][ai]['min'] = [int(v) for v in arr.min(0)]
    j['accessors'][ai]['max'] = [int(v) for v in arr.max(0)]

j.setdefault('extensionsUsed', [])
if 'KHR_mesh_quantization' not in j['extensionsUsed']:
    j['extensionsUsed'].append('KHR_mesh_quantization')
j.setdefault('extensionsRequired', [])
if 'KHR_mesh_quantization' not in j['extensionsRequired']:
    j['extensionsRequired'].append('KHR_mesh_quantization')

js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
total = 12 + 8 + len(js) + 8 + len(out)
with open(dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, total))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(bytes(out))
import os
print('quantized', src, os.path.getsize(src), '->', dst, os.path.getsize(dst))
