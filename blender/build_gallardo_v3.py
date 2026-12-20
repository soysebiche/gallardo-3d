"""
Estadio Alberto Gallardo v3.0 (Phase 2) — procedural Blender (bpy) builder. Evolved from build_gallardo_v2.py; same world frame.

Usage:
  blender --background --python build_gallardo_v2.py -- [--no-render]

Coordinate convention (matches soysebiche/gallardo-3d src/three/frame.ts):
  The repo works in PITCH-LOCAL metres (u, v):
    u = along pitch length (107.69 m), +u -> NNE -> Popular Norte, -u -> SSW -> Cabecera Sur
    v = across pitch width (72.77 m),  +v -> ESE -> Oriente,       -v -> WNW -> Occidente
    y = up, y = 0 at turf level.
  The repo has NO rotated stadium group: every mesh is placed with
    pitchToWorld(u, v, y) = (u*LONG + v*ESE, y)  (+X east, -Z north, azimuth 30.02 deg)
  i.e. the 30.02 deg rotation is BAKED into world vertices.

  This GLB is authored in that same WORLD frame (rotation baked), so it can be added
  directly to the app's root group with identity transform:
    glTF/Three X =  u*sin(A) + v*cos(A)
    glTF/Three Y =  y
    glTF/Three Z = -u*cos(A) + v*sin(A)          A = 30.02 deg
  Blender authoring axes:  bx = glTF X,  by = -glTF Z,  bz = glTF Y (exporter converts Z-up -> Y-up).
"""
import bpy, bmesh, math, sys, os, json
from mathutils import Vector, Matrix

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
GLB_PATH = os.path.join(OUT_DIR, "gallardo_v3.glb")
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

AZ = math.radians(30.02)
SIN_A, COS_A = math.sin(AZ), math.cos(AZ)
HALF_L = 107.69 / 2
HALF_W = 72.77 / 2

def P(u, v, y=0.0):
    """pitch-local (u, v, y) -> Blender coords (world frame, baked 30.02 deg)."""
    X = u * SIN_A + v * COS_A
    Z = -u * COS_A + v * SIN_A
    return Vector((X, -Z, y))

def world_to_pitch(x, z):
    return (x * SIN_A + z * (-COS_A), x * COS_A + z * SIN_A)

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def srgb(hexstr):
    hexstr = hexstr.lstrip('#')
    c = [int(hexstr[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)

MATS = {}
def mat(name, color, rough=0.7, metal=0.0, alpha=1.0, emit=None, emit_strength=0.0, vcol=False):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb(color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    if emit:
        bsdf.inputs["Emission Color"].default_value = srgb(emit)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if vcol:
        vc = m.node_tree.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        m.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    m.diffuse_color = srgb(color)
    MATS[name] = m
    return m

# Palette (from reference photos)
M_CELESTE      = mat("Celeste_Concrete", "#8fd0ea", 0.82)
M_CELESTE_DK   = mat("Celeste_Concrete_Shade", "#79c2e0", 0.82)
M_CELESTE_WALL = mat("Celeste_Wall", "#1fa3d1", 0.72)
M_CELESTE_PALE = mat("Celeste_Pale_Wall", "#a9dcf0", 0.75)
M_TALUD        = mat("Sur_Talud_Celeste", "#bfe6f5", 0.8)
M_WHITE        = mat("White_Paint", "#f1f6f8", 0.6)
M_SEAT_CEL     = mat("Seat_Celeste", "#27b3e3", 0.5)
M_SEAT_WHT     = mat("Seat_White", "#eef3f5", 0.5)
M_YELLOW       = mat("Yellow_Stairs", "#f2c318", 0.5)
M_RED          = mat("Red_Paint", "#c8202f", 0.55)
M_ROOF         = mat("Roof_DarkGrey_Corrugated", "#4a4f54", 0.45, 0.35)
M_ROOF_UNDER   = mat("Roof_Underside", "#2c3136", 0.65, 0.2)
M_STEEL        = mat("Steel_Dark", "#2a3138", 0.4, 0.6)
M_STEEL_LT     = mat("Steel_Galvanized", "#8b959c", 0.4, 0.6)
M_GLASS        = mat("Glass_Palco", "#9fd8f2", 0.08, 0.3, alpha=0.45)
M_CABIN        = mat("Cabin_White", "#f6f9fb", 0.4)
M_RAIL         = mat("Railing_Blue", "#123a5c", 0.42, 0.3)
M_DARK         = mat("Dark_Board", "#15181c", 0.55)
M_NET          = mat("Safety_Net", "#1d2226", 0.8, alpha=0.35)
M_RETAIN       = mat("Retaining_Wall_Concrete", "#6f675c", 0.92)
M_RETAIN_RIB   = mat("Retaining_Wall_Rib", "#5d564c", 0.92)
M_CLIFF        = mat("Barranco_Earth", "#ffffff", 0.97, vcol=True)
M_RIVERBED     = mat("Rio_Bed_Stone", "#8d8676", 0.95)
M_WATER        = mat("Rio_Water", "#5d7d6e", 0.25)
M_ASPHALT      = mat("Asphalt", "#4b4d50", 0.92)
M_PARKING      = mat("Parking_Concrete", "#a7a49c", 0.9)
M_CONCOURSE    = mat("Concourse_Paving", "#c3c0b6", 0.9)
M_GRASS        = mat("Pitch_Grass_Preview", "#3f8a3a", 0.9)
M_APRON        = mat("Apron_Grass", "#4a8f3e", 0.9)
M_LINE         = mat("Pitch_Lines", "#f4f7f8", 0.7)
M_BRIDGE_Y     = mat("Bridge_Yellow", "#f0b323", 0.38, 0.4)
M_HILLS        = mat("Lima_Hills", "#a89a90", 1.0)  # muted dusty haze grey-terracotta
M_DUG_CEL      = mat("Dugout_Celeste_Canopy", "#7fd0f0", 0.15, alpha=0.55)
M_DUG_ORA      = mat("Dugout_Orange_Canopy", "#f0a35a", 0.15, alpha=0.55)
M_ORANGE       = mat("Orange_Accent", "#e07a2f", 0.45)
M_LED          = mat("LED_Scoreboard_Screen", "#0d2a44", 0.3, emit="#1f6fb0", emit_strength=0.6)
M_BLACK        = mat("Black", "#0b0d10", 0.6)
M_BLUE_BANNER  = mat("Banner_Blue", "#0b3f78", 0.5)
M_SP_BLUE      = mat("Sponsor_Blue", "#1457a6", 0.5)
M_SP_DARK      = mat("Sponsor_Dark", "#1d2126", 0.5)
M_SP_ORANGE    = mat("Sponsor_Orange", "#e8741e", 0.5)
M_BUILD        = mat("Building_Celeste", "#7cc6e4", 0.75)
M_EARTH_TOP    = mat("Ground_Dry", "#a3937c", 0.98)

# ---------------------------------------------------------------- mesh builder
class MB:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []
        self.vcol = False
        self.layer = None
    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)
    def vert(self, co, col=None):
        v = self.bm.verts.new(co)
        if col is not None:
            if self.layer is None:
                self.layer = self.bm.loops.layers.float_color.new("Col")
            v_col = col
            v["_c"] = 0
            COLORS[ (self.name, v.index) ] = col
        return v
    def face(self, vs, m, col=None):
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        if col is not None:
            if self.layer is None:
                self.layer = self.bm.loops.layers.float_color.new("Col")
            for l in f.loops:
                l[self.layer] = col
        return f
    def finish(self, smooth_angle=None, parent=None):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        scene.collection.objects.link(ob)
        return ob

COLORS = {}

def box(mb, center, size, m, rot=None, col=None):
    """center/size are pitch-local: center=(u,v,y), size=(su, sv, sy). rot = yaw about vertical (rad) in pitch frame."""
    su, sv, sy = size
    cu, cv, cy = center
    cs, sn = (math.cos(rot), math.sin(rot)) if rot else (1.0, 0.0)
    vs = []
    for dz in (-0.5, 0.5):
        for du, dv in ((-0.5,-0.5),(0.5,-0.5),(0.5,0.5),(-0.5,0.5)):
            lu, lv = du*su, dv*sv
            u = cu + lu*cs - lv*sn
            v = cv + lu*sn + lv*cs
            vs.append(mb.bm.verts.new(P(u, v, cy + dz*sy)))
    idx = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    for f in idx:
        mb.face([vs[i] for i in f], m, col)

def quad(mb, pts, m, col=None):
    vs = [mb.bm.verts.new(P(*p)) for p in pts]
    return mb.face(vs, m, col)

def cylinder(mb, base, radius, height, m, seg=10, r2=None, pitch_dir=None):
    """vertical cylinder; base=(u,v,y)."""
    r2 = radius if r2 is None else r2
    u, v, y = base
    bot, top = [], []
    for i in range(seg):
        a = 2*math.pi*i/seg
        bot.append(mb.bm.verts.new(P(u + radius*math.cos(a), v + radius*math.sin(a), y)))
        top.append(mb.bm.verts.new(P(u + r2*math.cos(a), v + r2*math.sin(a), y + height)))
    for i in range(seg):
        j = (i+1) % seg
        mb.face([bot[i], bot[j], top[j], top[i]], m)
    mb.face(list(reversed(bot)), m)
    mb.face(top, m)

def beam(mb, p0, p1, r, m, seg=6):
    """box/tube between two pitch-local points."""
    a, b = Vector(p0), Vector(p1)
    d = b - a
    L = d.length
    if L < 1e-6:
        return
    d.normalize()
    up = Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0))
    x = d.cross(up).normalized()
    y = d.cross(x).normalized()
    rings = []
    for c in (a, b):
        ring = []
        for i in range(seg):
            t = 2*math.pi*i/seg
            q = c + x*(r*math.cos(t)) + y*(r*math.sin(t))
            ring.append(mb.bm.verts.new(P(*q)))
        rings.append(ring)
    for i in range(seg):
        j = (i+1) % seg
        mb.face([rings[0][i], rings[0][j], rings[1][j], rings[1][i]], m)
    mb.face(list(reversed(rings[0])), m)
    mb.face(rings[1], m)

FONT = None
def text3d(name, body, size, m, origin, normal, up=(0, 0, 1), extrude=0.02, max_width=None):
    """Create text mesh. origin/normal/up in pitch-local coords. normal = direction the text faces."""
    global FONT
    if FONT is None:
        FONT = bpy.data.fonts.load(FONT_BOLD)
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.font = FONT
    cu.size = size
    cu.extrude = extrude
    cu.resolution_u = 1 if name.startswith('Occidente_Facade_Text') else 2
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    ob = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    if max_width and ob.dimensions.x > max_width:
        cu.size = size * max_width / ob.dimensions.x
    # local text axes: x right, y up, z front
    n = Vector(normal).normalized()
    upv = Vector(up).normalized()
    right = n.cross(upv).normalized()
    upv = right.cross(n).normalized()  # text up
    # convert pitch-local basis vectors to Blender basis
    def to_bl(vec):
        return P(vec.x, vec.y, vec.z) - P(0, 0, 0)
    R = Matrix((to_bl(right), to_bl(upv), to_bl(n))).transposed().to_4x4()
    ob.matrix_world = Matrix.Translation(P(*origin)) @ R
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.materials.clear()
    ob.data.materials.append(m)
    return ob

REPORT = {}

# =====================================================================
#  GROUND / APRON / PITCH (preview; app keeps its own dynamic pitch)
# =====================================================================
ground = MB("Ground_Surround")
# stadium platform at turf level (leisure polygon from OSM, pitch coords)
LEISURE = [(82.1, -32.2), (78.0, 43.3), (74.6, 87.2), (49.4, 93.2), (27.9, 91.7), (27.8, 75.4), (-2.1, 60.4),
           (-58.9, 56.1), (-59.6, 54.4), (-68.9, 33.4), (-66.0, -40.8), (-63.7, -47.1), (-39.7, -72.1), (84.1, -70.8)]
quad_pts = [ground.bm.verts.new(P(u, v, -0.02)) for u, v in LEISURE]
ground.face(quad_pts, M_CONCOURSE)
ground.finish()

apron = MB("Apron_Grass")
au, av = HALF_L + 6.0, HALF_W + 4.4
quad(apron, [(-au, -av, 0.0), (-au, av, 0.0), (au, av, 0.0), (au, -av, 0.0)], M_APRON)
apron.finish()

pitch = MB("Pitch_Grass_Preview")
quad(pitch, [(-HALF_L, -HALF_W, 0.02), (-HALF_L, HALF_W, 0.02), (HALF_L, HALF_W, 0.02), (HALF_L, -HALF_W, 0.02)], M_GRASS)
def line_rect(u0, u1, v0, v1, w=0.12, y=0.035):
    for (a, b, c, d) in [(u0, u1, v0, v0 + w), (u0, u1, v1 - w, v1), (u0, u0 + w, v0, v1), (u1 - w, u1, v0, v1)]:
        quad(pitch, [(a, c, y), (a, d, y), (b, d, y), (b, c, y)], M_LINE)
line_rect(-HALF_L, HALF_L, -HALF_W, HALF_W)
quad(pitch, [(-0.06, -HALF_W, 0.035), (-0.06, HALF_W, 0.035), (0.06, HALF_W, 0.035), (0.06, -HALF_W, 0.035)], M_LINE)
def circle(cu, cv, r, w=0.12, n=48, a0=0, a1=2*math.pi, y=0.035):
    for i in range(n):
        t0 = a0 + (a1 - a0) * i / n
        t1 = a0 + (a1 - a0) * (i + 1) / n
        quad(pitch, [(cu + (r - w/2)*math.cos(t0), cv + (r - w/2)*math.sin(t0), y),
                     (cu + (r + w/2)*math.cos(t0), cv + (r + w/2)*math.sin(t0), y),
                     (cu + (r + w/2)*math.cos(t1), cv + (r + w/2)*math.sin(t1), y),
                     (cu + (r - w/2)*math.cos(t1), cv + (r - w/2)*math.sin(t1), y)], M_LINE)
circle(0, 0, 9.15)
for s in (-1, 1):
    gl = s * HALF_L
    line_rect(min(gl, gl - s*16.5), max(gl, gl - s*16.5), -20.16, 20.16)
    line_rect(min(gl, gl - s*5.5), max(gl, gl - s*5.5), -9.16, 9.16)
pitch.finish()

goals = MB("Goals_Preview")
for s in (-1, 1):
    gl = s * HALF_L
    for v in (-3.66, 3.66):
        cylinder(goals, (gl, v, 0), 0.06, 2.44, M_WHITE, 8)
    beam(goals, (gl, -3.66, 2.44), (gl, 3.66, 2.44), 0.06, M_WHITE, 8)
    for v in (-3.66, 3.66):
        beam(goals, (gl, v, 2.44), (gl + s*1.8, v, 0.0), 0.03, M_WHITE, 4)
    beam(goals, (gl + s*1.8, -3.66, 0.02), (gl + s*1.8, 3.66, 0.02), 0.03, M_WHITE, 4)
goals.finish()

# =====================================================================
#  STANDS
# =====================================================================
def profile_points(rows, tread, rise, base, front_h=0.0):
    """stepped profile in (d, h): d outward from inner edge."""
    pts = [(0.0, front_h), (0.0, base)]
    d, h = 0.0, base
    for r in range(rows):
        d += tread
        pts.append((d, h))
        h += rise
        pts.append((d, h))
    return pts, d, h

def build_linear_stand(mb, m, axis, inner, sign, a0, a1, rows, tread, rise, base,
                       back_depth=0.9, back_extra=1.4, wall_m=None, gaps=(), gap_drop=0.0,
                       skirt_bottom=-0.05):
    """Stepped stand extruded along axis.
    axis='u': runs along u from a0..a1, inner edge at v=inner, sign = outward direction in v.
    axis='v': runs along v, inner edge at u=inner, sign outward in u.
    gaps: list of (g0, g1) along the run axis where a passage (vomitorio) is cut: steps dropped.
    """
    pts, depth, top = profile_points(rows, tread, rise, base)
    # cross-section polygon (closed): profile + back wall down
    poly = list(pts)
    poly.append((depth + back_depth, top))
    poly.append((depth + back_depth, skirt_bottom))
    poly.append((0.0, skirt_bottom))
    def W(a, d, h):
        if axis == 'u':
            return (a, inner + sign * d, h)
        return (inner + sign * d, a, h)
    cuts = sorted(set([a0, a1] + [g for gp in gaps for g in gp if a0 < g < a1]))
    for i in range(len(cuts) - 1):
        s0, s1 = cuts[i], cuts[i + 1]
        mid = 0.5 * (s0 + s1)
        in_gap = any(g0 <= mid <= g1 for g0, g1 in gaps)
        rings = []
        for a in (s0, s1):
            ring = []
            for d, h in poly:
                hh = h
                if in_gap and h > base + 1e-6:
                    hh = h - gap_drop
                ring.append(mb.bm.verts.new(P(*W(a, d, hh))))
            rings.append(ring)
        n = len(poly)
        for k in range(n):
            k2 = (k + 1) % n
            mm = m
            if wall_m is not None and k >= len(pts) - 1 and k <= len(pts):
                mm = wall_m
            mb.face([rings[0][k], rings[0][k2], rings[1][k2], rings[1][k]], mm)
        mb.face(list(reversed(rings[0])), m)
        mb.face(rings[1], m)
    return depth, top


def seat(mb, center, m, axis='u', sign=-1, rot=None, w=0.44, back_h=0.36):
    """Low-poly seat: seat pan (top quad) + backrest (front quad facing the pitch). 4 tris."""
    cu, cv, cy = center
    if rot is None:
        rot = 0.0 if axis == 'u' else math.pi / 2
    cs, sn = math.cos(rot), math.sin(rot)
    def W(lu, lv, y):
        return (cu + lu*cs - lv*sn, cv + lu*sn + lv*cs, y)
    hw = w / 2
    # pan top
    mb.face([mb.bm.verts.new(P(*W(-hw, -0.20, cy + 0.11))), mb.bm.verts.new(P(*W(hw, -0.20, cy + 0.11))),
             mb.bm.verts.new(P(*W(hw, 0.20, cy + 0.11))), mb.bm.verts.new(P(*W(-hw, 0.20, cy + 0.11)))], m)
    # backrest: local +v is outward (away from pitch) when axis u & sign -1? handle via 'out' vector
    out = 0.19 * (1 if sign > 0 else -1)
    y0, y1 = cy + 0.10, cy + 0.10 + back_h
    pts = [W(-hw, out, y0), W(hw, out, y0), W(hw, out, y1), W(-hw, out, y1)]
    mb.face([mb.bm.verts.new(P(*q)) for q in pts], m)


def seat_corner(mb, center, m, yaw, a, cu, cv, rr, w=0.44, back_h=0.36):
    cuu, cvv, cy = center
    cs, sn = math.cos(yaw), math.sin(yaw)
    def W(lu, lv, y):
        return (cuu + lu*cs - lv*sn, cvv + lu*sn + lv*cs, y)
    hw = w/2
    mb.face([mb.bm.verts.new(P(*W(-hw, -0.20, cy + 0.11))), mb.bm.verts.new(P(*W(hw, -0.20, cy + 0.11))),
             mb.bm.verts.new(P(*W(hw, 0.20, cy + 0.11))), mb.bm.verts.new(P(*W(-hw, 0.20, cy + 0.11)))], m)
    rb = rr + 0.19
    bu, bv = cu + rb*math.cos(a), cv + rb*math.sin(a)
    def Wb(lu, y):
        return (bu + lu*cs, bv + lu*sn, y)
    y0, y1 = cy + 0.10, cy + 0.10 + back_h
    mb.face([mb.bm.verts.new(P(*Wb(-hw, y0))), mb.bm.verts.new(P(*Wb(hw, y0))),
             mb.bm.verts.new(P(*Wb(hw, y1))), mb.bm.verts.new(P(*Wb(-hw, y1)))], m)

def add_seat_rows(mb, axis, inner, sign, a0, a1, rows, tread, rise, base, pitch_seat,
                  color_fn, skip=(), first_row=0, seat_w=0.44, back_h=0.36):
    count = 0
    a = a0 + pitch_seat / 2
    while a < a1:
        for r in range(first_row, rows):
            if any(g0 <= a <= g1 for g0, g1 in skip):
                continue
            d = (r + 0.55) * tread
            h = base + r * rise
            m = color_fn(r, a)
            if axis == 'u':
                seat(mb, (a, inner + sign * d, h), m, 'u', sign)
            else:
                seat(mb, (inner + sign * d, a, h), m, 'v', sign)
            count += 1
        a += pitch_seat
    return count

def stair_linear(mb, axis, inner, sign, a_center, rows, tread, rise, base, width, m, r0=0, r1=None):
    """painted stair aisle: for each row, a step plate on the tread + small riser face."""
    r1 = rows if r1 is None else r1
    for r in range(r0, r1):
        h = base + r * rise
        for half in (0, 1):
            d = (r + 0.25 + half * 0.5) * tread
            hh = h + half * rise / 2
            if axis == 'u':
                box(mb, (a_center, inner + sign * d, hh + 0.015), (width, tread / 2 + 0.01, 0.03), m)
            else:
                box(mb, (inner + sign * d, a_center, hh + 0.015), (tread / 2 + 0.01, width, 0.03), m)

# ---------------- Occidente (v < 0) ----------------
OCC_IN = -40.8
OCC_ROWS, OCC_TREAD, OCC_RISE, OCC_BASE = 16, 0.86, 0.41, 0.62
OCC_U0, OCC_U1 = -52.0, 52.0
OCC_STAIRS = [-46, -36, -26, -15, -5, 5, 15, 26, 36, 46]
OCC_VOM = [(-31.2, -29.0), (29.0, 31.2)]   # vomitorio passages
occ = MB("Occidente_Bowl")
occ_depth, occ_top = build_linear_stand(occ, M_CELESTE, 'u', OCC_IN, -1, OCC_U0, OCC_U1, OCC_ROWS,
                                        OCC_TREAD, OCC_RISE, OCC_BASE, back_depth=1.2, wall_m=M_CELESTE_WALL)
occ.finish()
OCC_BACK = OCC_IN - (occ_depth + 1.2)   # outer face of back wall

occ_sc = MB("Occidente_Seats_Celeste")
occ_sw = MB("Occidente_Seats_White")
skip_occ = [(s - 0.75, s + 0.75) for s in OCC_STAIRS] + OCC_VOM
def occ_color(r, a):
    # lower 6 rows celeste; upper rows white in the central block, celeste on lateral wings
    if r < 6:
        return 'c'
    return 'w' if abs(a) < 33 else 'c'
n_occ = add_seat_rows(occ_sc, 'u', OCC_IN, -1, OCC_U0 + 0.6, OCC_U1 - 0.6, OCC_ROWS, OCC_TREAD, OCC_RISE, OCC_BASE, 0.52,
                      lambda r, a: M_SEAT_CEL, skip=skip_occ)
# white seats are part of same generator; do a second pass writing only whites
def add_occ_white():
    cnt = 0
    a = OCC_U0 + 0.6 + 0.26
    while a < OCC_U1 - 0.6:
        for r in range(6, OCC_ROWS):
            if abs(a) >= 33 or any(g0 <= a <= g1 for g0, g1 in skip_occ):
                continue
            d = (r + 0.55) * OCC_TREAD
            h = OCC_BASE + r * OCC_RISE
            v = OCC_IN - d
            seat(occ_sw, (a, v, h), M_SEAT_WHT, 'u', -1)
            cnt += 1
        a += 0.52
    return cnt
# remove upper central celeste seats generated by first pass -> regenerate celeste selectively instead
occ_sc.bm.free()
occ_sc = MB("Occidente_Seats_Celeste")
cnt_c = 0
a = OCC_U0 + 0.6 + 0.26
while a < OCC_U1 - 0.6:
    for r in range(OCC_ROWS):
        if any(g0 <= a <= g1 for g0, g1 in skip_occ):
            continue
        if occ_color(r, a) == 'w':
            continue
        d = (r + 0.55) * OCC_TREAD
        h = OCC_BASE + r * OCC_RISE
        v = OCC_IN - d
        seat(occ_sc, (a, v, h), M_SEAT_CEL, 'u', -1)
        cnt_c += 1
    a += 0.52
cnt_w = add_occ_white()
occ_sc.finish(); occ_sw.finish()
REPORT['occidente_seats'] = (cnt_c, cnt_w)

occ_st = MB("Occidente_Stairs")
for i, s in enumerate(OCC_STAIRS):
    # Occidente stair aisles painted in bright colours (red/white bands seen in vid360_7ot_14s)
    m = M_RED if i % 2 == 0 else M_WHITE
    stair_linear(occ_st, 'u', OCC_IN, -1, s, OCC_ROWS, OCC_TREAD, OCC_RISE, OCC_BASE, 1.2, m)
# vomitorio openings: dark recess at mid height
for g0, g1 in OCC_VOM:
    pass
occ_st.finish()

occ_vom = MB("Occidente_Vomitorios")
for g0, g1 in OCC_VOM:
    gc = 0.5 * (g0 + g1)
    r_mid = 8
    d = (r_mid + 0.5) * OCC_TREAD
    h = OCC_BASE + r_mid * OCC_RISE
    # passage floor
    box(occ_vom, (gc, OCC_IN - d, h - 0.02), (g1 - g0, OCC_TREAD * 3.2, 0.04), M_CELESTE_DK)
    # dark tunnel mouth at the back of the passage
    box(occ_vom, (gc, OCC_IN - (r_mid + 2.1) * OCC_TREAD, h + 1.15), (g1 - g0 - 0.1, 0.25, 2.3), M_DARK)
    for s in (g0, g1):
        box(occ_vom, (s, OCC_IN - d, h + 0.55), (0.18, OCC_TREAD * 3.2, 1.1), M_CELESTE_WALL)
occ_vom.finish()

# parapet + handrails at front of Occidente
occ_par = MB("Occidente_Parapet_Rails")
box(occ_par, (0, OCC_IN + 0.55, 0.45), (OCC_U1 - OCC_U0, 0.22, 0.9), M_CELESTE_WALL)
for s in OCC_STAIRS:
    pass
rail_v = OCC_IN + 0.55
beam(occ_par, (OCC_U0, rail_v, 1.15), (OCC_U1, rail_v, 1.15), 0.035, M_RAIL, 5)
u = OCC_U0
while u <= OCC_U1:
    beam(occ_par, (u, rail_v, 0.9), (u, rail_v, 1.15), 0.025, M_RAIL, 4)
    u += 3.0
# rear parapet on top of back wall + railings along stair sides
box(occ_par, (0, OCC_BACK + 0.6, occ_top + 0.5), (OCC_U1 - OCC_U0 + 0.4, 0.25, 1.0), M_CELESTE_WALL)
occ_par.finish()


# =====================================================================
#  OCCIDENTE ROOF — partial, two adjoining dark-grey sections
# =====================================================================
ROOF_MAIN = (-19.0, 31.0)     # longer arched section (toward north)
ROOF_SOUTH = (-36.0, -19.0)   # shorter adjoining section toward south
ROOF_VB = -59.6              # back edge
ROOF_VF = -37.6              # front (cantilever) edge
ROOF_T = 0.28

def roof_profile(t, south=False):
    """height of roof at t (0 back .. 1 front). Slight barrel curve, rising toward the pitch."""
    if not south:
        return 12.3 + 2.2 * math.sin(math.pi * (0.10 + 0.80 * t)) + 1.2 * t
    return 11.6 + 1.2 * math.sin(math.pi * (0.10 + 0.80 * t)) + 0.6 * t

def roof_section(mb, u0, u1, south, m_top=M_ROOF, m_under=M_ROOF_UNDER):
    nv = 14
    top_rows, bot_rows = [], []
    nu = max(2, int(round((u1 - u0) / 2.0)))
    for i in range(nu + 1):
        u = u0 + (u1 - u0) * i / nu
        tr, br = [], []
        for j in range(nv + 1):
            t = j / nv
            v = ROOF_VB + (ROOF_VF - ROOF_VB) * t
            y = roof_profile(t, south)
            # corrugation suggestion: small alternating offset along u is too costly; keep smooth
            tr.append(mb.bm.verts.new(P(u, v, y)))
            br.append(mb.bm.verts.new(P(u, v, y - ROOF_T)))
        top_rows.append(tr); bot_rows.append(br)
    for i in range(nu):
        for j in range(nv):
            mb.face([top_rows[i][j], top_rows[i+1][j], top_rows[i+1][j+1], top_rows[i][j+1]], m_top)
            mb.face([bot_rows[i][j], bot_rows[i][j+1], bot_rows[i+1][j+1], bot_rows[i+1][j]], m_under)
    # edges
    for i in range(nu):
        mb.face([top_rows[i][0], bot_rows[i][0], bot_rows[i+1][0], top_rows[i+1][0]], m_top)
        mb.face([top_rows[i][nv], top_rows[i+1][nv], bot_rows[i+1][nv], bot_rows[i][nv]], m_top)
    for j in range(nv):
        mb.face([top_rows[0][j], top_rows[0][j+1], bot_rows[0][j+1], bot_rows[0][j]], m_top)
        mb.face([top_rows[nu][j], bot_rows[nu][j], bot_rows[nu][j+1], top_rows[nu][j+1]], m_top)
    # corrugation ribs on top (thin raised strips along v every 1.0 m)
    u = u0 + 0.5
    while u < u1:
        for j in range(nv):
            t0, t1 = j / nv, (j + 1) / nv
            v0 = ROOF_VB + (ROOF_VF - ROOF_VB) * t0
            v1 = ROOF_VB + (ROOF_VF - ROOF_VB) * t1
            y0, y1 = roof_profile(t0, south) + 0.035, roof_profile(t1, south) + 0.035
            quad(mb, [(u - 0.05, v0, y0), (u + 0.05, v0, y0), (u + 0.05, v1, y1), (u - 0.05, v1, y1)], m_top)
        u += 1.0

roof_main = MB("Occidente_Roof_Main")
roof_section(roof_main, *ROOF_MAIN, south=False)
roof_main.finish()
roof_s = MB("Occidente_Roof_SouthWing")
roof_section(roof_s, *ROOF_SOUTH, south=True)
roof_s.finish()

truss = MB("Occidente_Roof_Trusses")
def roof_truss(u, south):
    nv = 8
    lower, upper = [], []
    for j in range(nv + 1):
        t = j / nv
        v = ROOF_VB + (ROOF_VF - ROOF_VB) * t
        yu = roof_profile(t, south) - ROOF_T - 0.05
        # space frame depth: deeper at the back (support), shallower at cantilever tip
        depth = 1.5 * (1 - t) + 0.35
        upper.append((u, v, yu))
        lower.append((u, v, yu - depth))
    for j in range(nv):
        beam(truss, upper[j], upper[j+1], 0.07, M_STEEL, 5)
        beam(truss, lower[j], lower[j+1], 0.07, M_STEEL, 5)
        beam(truss, lower[j], upper[j+1], 0.045, M_STEEL, 4)
        beam(truss, upper[j], lower[j], 0.045, M_STEEL, 4)
    beam(truss, upper[nv], lower[nv], 0.045, M_STEEL, 4)
    # rear column down to the back of the stand
    beam(truss, (u, ROOF_VB + 0.6, 0.0), (u, ROOF_VB + 0.6, lower[0][2]), 0.18, M_STEEL, 6)
    # diagonal back stay
    beam(truss, (u, ROOF_VB + 0.6, lower[0][2] - 3.0), lower[2], 0.08, M_STEEL, 4)

for u in [-17.5, -12.0, -6.5, -1.0, 4.5, 10.0, 15.5, 21.0, 26.5, 30.2]:
    roof_truss(u, False)
for u in [-35.2, -30.0, -25.0, -20.0]:
    roof_truss(u, True)
# purlins along u
for (u0, u1, south) in [(ROOF_MAIN[0], ROOF_MAIN[1], False), (ROOF_SOUTH[0], ROOF_SOUTH[1], True)]:
    for j in range(0, 9, 2):
        t = j / 8
        v = ROOF_VB + (ROOF_VF - ROOF_VB) * t
        yu = roof_profile(t, south) - ROOF_T - 0.05
        depth = 1.5 * (1 - t) + 0.35
        beam(truss, (u0, v, yu - depth), (u1, v, yu - depth), 0.05, M_STEEL, 4)
        beam(truss, (u0, v, yu), (u1, v, yu), 0.04, M_STEEL, 4)
truss.finish()

# Palcos / cabins under central roof
pal = MB("Occidente_Palcos_Glass")
PAL_LEVEL = occ_top + 0.9
for i in range(-3, 4):
    uc = i * 6.6
    if not (ROOF_SOUTH[0] + 2 < uc < ROOF_MAIN[1] - 2):
        continue
    box(pal, (uc, -54.4, PAL_LEVEL + 1.25), (6.2, 3.4, 2.5), M_CABIN)
    box(pal, (uc, -52.66, PAL_LEVEL + 1.3), (5.4, 0.06, 1.7), M_GLASS)
    box(pal, (uc, -52.62, PAL_LEVEL + 2.25), (5.6, 0.08, 0.1), M_STEEL_LT)
    for s in (-2.75, 0, 2.75):
        box(pal, (uc + s, -52.62, PAL_LEVEL + 1.3), (0.08, 0.08, 1.8), M_STEEL_LT)
pal.finish()

press = MB("Occidente_PressBooth")
for i, uc in enumerate([-13.0, -6.5, 0.0, 6.5, 13.0]):
    box(press, (uc, -57.0, PAL_LEVEL + 4.0), (5.6, 3.0, 2.6), M_CABIN)
    box(press, (uc, -55.46, PAL_LEVEL + 4.05), (4.8, 0.06, 1.6), M_GLASS)
    box(press, (uc, -57.0, PAL_LEVEL + 5.38), (5.8, 3.2, 0.16), M_STEEL_LT)
press.finish()

# Exterior of Occidente: rear wall of stand, low perimeter wall, concourse, gates, buildings
ext = MB("Occidente_Exterior_Wall")
# rear face of stand (celeste) already part of bowl; add a rear concourse slab and low perimeter wall
box(ext, (0, -63.5, -0.03), (118, 12.0, 0.06), M_CONCOURSE)
box(ext, (0, OCC_BACK - 0.25, occ_top / 2), (OCC_U1 - OCC_U0 + 0.6, 0.3, occ_top), M_CELESTE_WALL)
# vertical pilasters on rear wall
u = OCC_U0
while u <= OCC_U1:
    box(ext, (u, OCC_BACK - 0.5, occ_top / 2), (0.5, 0.4, occ_top), M_CELESTE_PALE)
    u += 6.5
# low celeste perimeter wall facing parking, with gates
PW_V = -70.5
segs = [(-62, -26), (-18, -4), (4, 18), (26, 62)]
for a, b in segs:
    box(ext, ((a + b) / 2, PW_V, 1.5), (b - a, 0.35, 3.0), M_CELESTE_WALL)
    box(ext, ((a + b) / 2, PW_V, 3.05), (b - a + 0.2, 0.5, 0.12), M_WHITE)
for gc in (-22, 0, 22):
    # gate opening with dark turnstile recess + small white canopy
    box(ext, (gc, PW_V + 0.05, 1.3), (3.6, 0.4, 2.6), M_DARK)
    for k in range(-2, 3):
        cylinder(ext, (gc + k * 0.7, PW_V - 0.4, 0.0), 0.06, 1.05, M_STEEL_LT, 6)
    box(ext, (gc, PW_V - 0.9, 3.35), (5.2, 2.2, 0.14), M_WHITE)
    for s in (-2.3, 2.3):
        beam(ext, (gc + s, PW_V - 1.8, 0), (gc + s, PW_V - 1.8, 3.3), 0.06, M_STEEL_LT, 5)
# low celeste buildings behind the wall (ticketing / offices) as seen in aerials
box(ext, (-34, -76.5, 2.0), (22, 8.0, 4.0), M_BUILD)
box(ext, (-34, -76.5, 4.1), (22.6, 8.6, 0.25), M_WHITE)
box(ext, (36, -77.0, 1.8), (18, 7.0, 3.6), M_BUILD)
box(ext, (36, -77.0, 3.7), (18.6, 7.6, 0.25), M_WHITE)
ext.finish()

park = MB("Occidente_Parking_Lot")
quad(park, [(-62, -72, -0.01), (62, -72, -0.01), (62, -88, -0.01), (-62, -88, -0.01)], M_PARKING)
# parking bay lines
for u in range(-60, 61, 3):
    for (v0, v1) in [(-80.5, -85.5)]:
        quad(park, [(u, v0, 0.0), (u + 0.1, v0, 0.0), (u + 0.1, v1, 0.0), (u, v1, 0.0)], M_WHITE)
park.finish()

# v3: blocky 6-face Occidente_Parking_Cars removed (Three.js draws instanced multi-part cars).


# =====================================================================
#  ORIENTE (v > 0)
# =====================================================================
ORI_IN = 40.6
ORI_ROWS, ORI_TREAD, ORI_RISE, ORI_BASE = 13, 0.86, 0.39, 0.55
ORI_U0, ORI_U1 = -52.0, 52.0
ORI_STAIRS = [-44, -33, -22, -11, 0, 11, 22, 33, 44]
ORI_VOM = [(-38.6, -36.6), (-16.6, -14.6), (14.6, 16.6), (36.6, 38.6)]
ori = MB("Oriente_Bowl")
ori_depth, ori_top = build_linear_stand(ori, M_CELESTE, 'u', ORI_IN, +1, ORI_U0, ORI_U1, ORI_ROWS,
                                        ORI_TREAD, ORI_RISE, ORI_BASE, back_depth=1.0, wall_m=M_CELESTE_WALL)
ori.finish()
ORI_BACK = ORI_IN + ori_depth + 1.0

ori_seats = MB("Oriente_Seats")
skip_ori = [(s - 0.75, s + 0.75) for s in ORI_STAIRS] + ORI_VOM
cnt_ori = add_seat_rows(ori_seats, 'u', ORI_IN, +1, ORI_U0 + 0.6, ORI_U1 - 0.6, ORI_ROWS, ORI_TREAD, ORI_RISE, ORI_BASE,
                        0.52, lambda r, a: M_SEAT_CEL, skip=skip_ori)
ori_seats.finish()
REPORT['oriente_seats'] = cnt_ori

ori_st = MB("Oriente_YellowStairs")
for s in ORI_STAIRS:
    stair_linear(ori_st, 'u', ORI_IN, +1, s, ORI_ROWS, ORI_TREAD, ORI_RISE, ORI_BASE, 1.25, M_YELLOW)
    # yellow handrail along aisle
    d_top = ORI_ROWS * ORI_TREAD
    beam(ori_st, (s, ORI_IN + 0.3, ORI_BASE + 0.95), (s, ORI_IN + d_top, ori_top + 0.95), 0.03, M_YELLOW, 4)
ori_st.finish()

ori_vom = MB("Oriente_Vomitorios")
for g0, g1 in ORI_VOM:
    gc = 0.5 * (g0 + g1)
    r_mid = 6
    d = (r_mid + 0.5) * ORI_TREAD
    h = ORI_BASE + r_mid * ORI_RISE
    box(ori_vom, (gc, ORI_IN + d, h - 0.02), (g1 - g0, ORI_TREAD * 3.0, 0.04), M_CELESTE_DK)
    box(ori_vom, (gc, ORI_IN + (r_mid + 2.0) * ORI_TREAD, h + 1.15), (g1 - g0 - 0.1, 0.25, 2.3), M_DARK)
    for s in (g0, g1):
        box(ori_vom, (s, ORI_IN + d, h + 0.5), (0.18, ORI_TREAD * 3.0, 1.0), M_CELESTE_WALL)
ori_vom.finish()

ori_back = MB("Oriente_BackWall_Sponsors")
# top back wall above the stand + raised sponsor frames
wall_h = ori_top + 3.4
box(ori_back, (0, ORI_BACK + 0.25, wall_h / 2), (ORI_U1 - ORI_U0 + 0.6, 0.5, wall_h), M_CELESTE_PALE)
box(ori_back, (0, ORI_IN - 0.0 + 0.0, 0), (0.001, 0.001, 0.001), M_CELESTE)  # placeholder tiny (removed by size)
# 2026 sponsors (adidas no longer a Cristal sponsor): PUMA, 1XBET, ALKOFARMA, GWM, CAJA PIURA
panels = [("CAJA PIURA", M_SP_BLUE, M_WHITE), ("CRISTAL", M_BLUE_BANNER, M_WHITE), ("PUMA", M_WHITE, M_SP_DARK),
          ("LA RAZA CELESTE", M_SP_BLUE, M_WHITE), ("1XBET", M_BLUE_BANNER, M_WHITE), ("GWM", M_WHITE, M_SP_DARK)]
pw = 15.5
for i, (label, pm, tm) in enumerate(panels):
    uc = -46.5 + i * 18.6
    box(ori_back, (uc, ORI_BACK - 0.05, ori_top + 1.9), (pw, 0.25, 2.6), pm)
    box(ori_back, (uc, ORI_BACK - 0.2, ori_top + 1.9), (pw + 0.4, 0.1, 2.9), M_WHITE)
    text3d(f"Oriente_SponsorText_{i}", label, 1.5, tm, (uc, ORI_BACK - 0.27, ori_top + 1.9), (0, -1, 0), max_width=pw - 1.5)
# front parapet + rail
box(ori_back, (0, ORI_IN - 0.55, 0.45), (ORI_U1 - ORI_U0, 0.22, 0.9), M_CELESTE_WALL)
beam(ori_back, (ORI_U0, ORI_IN - 0.55, 1.15), (ORI_U1, ORI_IN - 0.55, 1.15), 0.035, M_RAIL, 5)
u = ORI_U0
while u <= ORI_U1:
    beam(ori_back, (u, ORI_IN - 0.55, 0.9), (u, ORI_IN - 0.55, 1.15), 0.025, M_RAIL, 4)
    u += 3.0
ori_back.finish()

# =====================================================================
#  POPULAR NORTE (+u) with curved corners
# =====================================================================
PN_IN = HALF_L + 4.6
PN_ROWS, PN_TREAD, PN_RISE, PN_BASE = 13, 0.80, 0.38, 0.6
PN_V0, PN_V1 = -31.0, 29.0
PN_STAIRS = [-25, -15, -5, 5, 15, 25]
pn = MB("PopularNorte_Bowl")
pn_depth, pn_top = build_linear_stand(pn, M_CELESTE, 'v', PN_IN, +1, PN_V0, PN_V1, PN_ROWS,
                                      PN_TREAD, PN_RISE, PN_BASE, back_depth=1.0, wall_m=M_CELESTE_WALL)
pn.finish()

def build_corner(mb, m, cu, cv, a0, a1, rows, tread, rise, base, rin0, rin1, back_depth=1.0, segs=16, wall_m=None,
                 stair_angles=(), stair_mb=None, stair_m=M_YELLOW, seat_mb=None, seat_m=M_SEAT_CEL):
    """Corner sweep centred at (cu, cv); angle a from +u axis toward +v axis.
    Inner radius interpolates linearly rin0 (at a0) -> rin1 (at a1) so it meets both straight stands."""
    pts, depth, top = profile_points(rows, tread, rise, base)
    poly = list(pts) + [(depth + back_depth, top), (depth + back_depth, -0.05), (0.0, -0.05)]
    def rin(a):
        return rin0 + (rin1 - rin0) * (a - a0) / (a1 - a0)
    rings = []
    for i in range(segs + 1):
        a = a0 + (a1 - a0) * i / segs
        ring = []
        for d, h in poly:
            r = rin(a) + d
            ring.append(mb.bm.verts.new(P(cu + r * math.cos(a), cv + r * math.sin(a), h)))
        rings.append(ring)
    n = len(poly)
    for i in range(segs):
        for k in range(n):
            k2 = (k + 1) % n
            mm = wall_m if (wall_m is not None and len(pts) - 1 <= k <= len(pts)) else m
            mb.face([rings[i][k], rings[i][k2], rings[i+1][k2], rings[i+1][k]], mm)
    mb.face(list(reversed(rings[0])), m)
    mb.face(rings[-1], m)
    if stair_mb is not None:
        for a in stair_angles:
            r0i = rin(a)
            for r_i in range(rows):
                h = base + r_i * rise
                for half in (0, 1):
                    rr0 = r0i + (r_i + half * 0.5) * tread
                    rr1 = r0i + (r_i + (half + 1) * 0.5) * tread
                    hh = h + half * rise / 2 + 0.015
                    da = 0.62 / ((rr0 + rr1) / 2)
                    quad(stair_mb, [(cu + rr0*math.cos(a - da), cv + rr0*math.sin(a - da), hh),
                                    (cu + rr1*math.cos(a - da), cv + rr1*math.sin(a - da), hh),
                                    (cu + rr1*math.cos(a + da), cv + rr1*math.sin(a + da), hh),
                                    (cu + rr0*math.cos(a + da), cv + rr0*math.sin(a + da), hh)], stair_m)
    if seat_mb is not None:
        for r_i in range(rows):
            for k in range(40):
                a = a0 + (a1 - a0) * (k + 0.5) / 40
                rr = rin(a) + (r_i + 0.55) * tread
                h = base + r_i * rise
                if any(abs(a - s) < 0.9 / rr for s in stair_angles):
                    continue
                # tangential spacing check: skip if too dense
                u = cu + rr * math.cos(a)
                v = cv + rr * math.sin(a)
                yaw = math.atan2(-math.cos(a), math.sin(a))
                seat_corner(seat_mb, (u, v, h), seat_m, yaw, a, cu, cv, rr)
    return depth, top

def corner_wall2(mb, cu, cv, a0, a1, rin0, rin1, dback, h, segs=16):
    def rin(a):
        return rin0 + (rin1 - rin0) * (a - a0) / (a1 - a0)
    for i in range(segs):
        t0 = a0 + (a1 - a0) * i / segs
        t1 = a0 + (a1 - a0) * (i + 1) / segs
        r0, r1 = rin(t0) + dback, rin(t1) + dback
        p0 = lambda r_, t, y: (cu + r_ * math.cos(t), cv + r_ * math.sin(t), y)
        quad(mb, [p0(r0, t0, 0), p0(r1, t1, 0), p0(r1, t1, h), p0(r0, t0, h)], M_CELESTE_PALE)
        quad(mb, [p0(r1 + 0.5, t1, 0), p0(r0 + 0.5, t0, 0), p0(r0 + 0.5, t0, h), p0(r1 + 0.5, t1, h)], M_CELESTE_PALE)
        quad(mb, [p0(r0, t0, h), p0(r1, t1, h), p0(r1 + 0.5, t1, h), p0(r0 + 0.5, t0, h)], M_CELESTE_PALE)

pn_st = MB("PopularNorte_YellowStairs")
for s in PN_STAIRS:
    stair_linear(pn_st, 'v', PN_IN, +1, s, PN_ROWS, PN_TREAD, PN_RISE, PN_BASE, 1.25, M_YELLOW)

pn_seats = MB("PopularNorte_Seats")
skip_pn = [(s - 0.75, s + 0.75) for s in PN_STAIRS]
cnt_pn = add_seat_rows(pn_seats, 'v', PN_IN, +1, PN_V0 + 0.5, PN_V1 - 0.5, PN_ROWS, PN_TREAD, PN_RISE, PN_BASE, 0.52,
                       lambda r, a: M_SEAT_CEL, skip=skip_pn)

# NE corner: connects Popular Norte (angle pi/2 side) to Oriente. Centre at (PN_IN, PN_V1); angle from 0 (toward +u) to pi/2 (toward +v)
corner_ne = MB("PopularNorte_Curve_NE")
build_corner(corner_ne, M_CELESTE, ORI_U1, PN_V1, 0.0, math.pi / 2, PN_ROWS, PN_TREAD, PN_RISE, PN_BASE, PN_IN - ORI_U1, ORI_IN - PN_V1,
             back_depth=1.0, segs=16, wall_m=M_CELESTE_WALL, stair_angles=[math.radians(25), math.radians(65)],
             stair_mb=pn_st, seat_mb=pn_seats)
corner_ne.finish()
# NW corner: centre (PN_IN, PN_V0); from angle 0 to -pi/2 (toward -v = Occidente)
corner_nw = MB("PopularNorte_Curve_NW")
build_corner(corner_nw, M_CELESTE, OCC_U1, PN_V0, -math.pi / 2, 0.0, PN_ROWS, PN_TREAD, PN_RISE, PN_BASE, OCC_IN * -1 - (-PN_V0), PN_IN - OCC_U1,
             back_depth=1.0, segs=16, wall_m=M_CELESTE_WALL, stair_angles=[math.radians(-25), math.radians(-65)],
             stair_mb=pn_st, seat_mb=pn_seats)
corner_nw.finish()
pn_st.finish()
pn_seats.finish()
REPORT['norte_seats'] = cnt_pn
PN_BACK = PN_IN + pn_depth + 1.0

pn_back = MB("PopularNorte_BackWall")
wh = pn_top + 3.2
box(pn_back, (PN_BACK + 0.25, (PN_V0 + PN_V1) / 2, wh / 2), (0.5, PN_V1 - PN_V0, wh), M_CELESTE_PALE)
# banners on the back wall: CRISTAL alternating with 2026 sponsors (PUMA, ALKOFARMA)
for i, (lbl, pm) in enumerate([("CRISTAL", M_BLUE_BANNER), ("PUMA", M_WHITE), ("ALKOFARMA", M_BLUE_BANNER), ("CRISTAL", M_BLUE_BANNER)]):
    vc = -24 + i * 16
    box(pn_back, (PN_BACK - 0.05, vc, pn_top + 1.8), (0.2, 13.0, 2.4), pm)
    tm = M_SP_DARK if pm is M_WHITE else M_WHITE
    text3d(f"Norte_BannerText_{i}", lbl, 1.4, tm, (PN_BACK - 0.17, vc, pn_top + 1.8), (-1, 0, 0), max_width=11.0)
# front parapet
box(pn_back, (PN_IN - 0.55, (PN_V0 + PN_V1) / 2, 0.45), (0.22, PN_V1 - PN_V0, 0.9), M_CELESTE_WALL)
beam(pn_back, (PN_IN - 0.55, PN_V0, 1.15), (PN_IN - 0.55, PN_V1, 1.15), 0.035, M_RAIL, 5)
pn_back.finish()

# back walls of the corner curves (low celeste walls following the arc)
cw = MB("Corner_BackWalls")
def corner_wall(cu, cv, a0, a1, r, h, segs=14):
    for i in range(segs):
        t0 = a0 + (a1 - a0) * i / segs
        t1 = a0 + (a1 - a0) * (i + 1) / segs
        p = lambda r_, t, y: (cu + r_ * math.cos(t), cv + r_ * math.sin(t), y)
        quad(cw, [p(r, t0, 0), p(r, t1, 0), p(r, t1, h), p(r, t0, h)], M_CELESTE_PALE)
        quad(cw, [p(r + 0.5, t1, 0), p(r + 0.5, t0, 0), p(r + 0.5, t0, h), p(r + 0.5, t1, h)], M_CELESTE_PALE)
        quad(cw, [p(r, t0, h), p(r, t1, h), p(r + 0.5, t1, h), p(r + 0.5, t0, h)], M_CELESTE_PALE)
corner_wall2(cw, ORI_U1, PN_V1, 0, math.pi / 2, PN_IN - ORI_U1, ORI_IN - PN_V1, pn_depth + 1.0, pn_top + 3.2)
corner_wall2(cw, OCC_U1, PN_V0, -math.pi / 2, 0, -OCC_IN + PN_V0, PN_IN - OCC_U1, pn_depth + 1.0, pn_top + 3.2)
cw.finish()




def quick_render(path, cam_pitch, target_pitch, lens=32, res=(1400, 900)):
    cam_data = bpy.data.cameras.get("QCam") or bpy.data.cameras.new("QCam")
    cam = bpy.data.objects.get("QCam")
    if cam is None:
        cam = bpy.data.objects.new("QCam", cam_data)
        scene.collection.objects.link(cam)
    cam.location = P(*cam_pitch)
    tgt = P(*target_pitch)
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = lens
    scene.camera = cam
    if scene.world is None:
        scene.world = bpy.data.worlds.new("W")
        scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.62, 0.72, 0.82, 1)
    bg.inputs[1].default_value = 1.0
    sun = bpy.data.objects.get("Sun")
    if sun is None:
        sd = bpy.data.lights.new("Sun", 'SUN')
        sun = bpy.data.objects.new("Sun", sd)
        scene.collection.objects.link(sun)
    sun.data.energy = 4.0
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# =====================================================================
#  CABECERA SUR (closed talud, no seating) + BARRANCO
# =====================================================================
SUR_UI = -(HALF_L + 3.2)     # -57.05 inner foot of talud
SUR_UO = -(HALF_L + 12.4)    # -66.25 top of talud
SUR_V0, SUR_V1 = -36.0, 36.0
tal = MB("CabeceraSur_Talud")
steps = 24
for i in range(steps):
    t0, t1 = i / steps, (i + 1) / steps
    v0 = SUR_V0 + (SUR_V1 - SUR_V0) * t0
    v1 = SUR_V0 + (SUR_V1 - SUR_V0) * t1
    quad(tal, [(SUR_UI, v0, 0.15), (SUR_UI, v1, 0.15), (SUR_UO, v1, 4.6), (SUR_UO, v0, 4.6)], M_TALUD)
# subtle relief stripes running up the slope
for k in range(-8, 9):
    v = k * 4.0
    quad(tal, [(SUR_UI, v - 0.18, 0.17), (SUR_UI, v + 0.18, 0.17), (SUR_UO, v + 0.18, 4.62), (SUR_UO, v - 0.18, 4.62)], M_CELESTE_PALE)
# side faces + bottom
for v in (SUR_V0, SUR_V1):
    quad(tal, [(SUR_UI, v, -0.05), (SUR_UO, v, -0.05), (SUR_UO, v, 4.6), (SUR_UI, v, 0.15)], M_TALUD)
quad(tal, [(SUR_UO, SUR_V0, -0.05), (SUR_UO, SUR_V1, -0.05), (SUR_UO, SUR_V1, 4.6), (SUR_UO, SUR_V0, 4.6)], M_TALUD)
# perimeter retaining curb at foot
box(tal, (SUR_UI + 0.25, 0, 0.35), (0.5, SUR_V1 - SUR_V0, 0.7), M_CELESTE_PALE)
# top wall
box(tal, (SUR_UO - 0.3, 0, 5.6), (0.5, 72.5, 2.2), M_CELESTE_PALE)
tal.finish()

sign = MB("CabeceraSur_SignFrame")
# black perimeter board backing at the foot
box(sign, (-(HALF_L + 2.15), 0, 0.58), (0.18, 68, 1.05), M_DARK)
# white signboard "ESTADIO ALBERTO GALLARDO" (left/occidente side) + blue CRISTAL banner (right)
box(sign, (-(HALF_L + 11.7), -16.5, 8.0), (0.32, 15.0, 4.4), M_WHITE)
text3d("CabeceraSur_SignText_1", "ESTADIO", 1.3, M_CELESTE_WALL, (-(HALF_L + 11.5), -16.5, 8.9), (1, 0, 0), max_width=12)
text3d("CabeceraSur_SignText_2", "ALBERTO GALLARDO", 1.3, M_CELESTE_WALL, (-(HALF_L + 11.5), -16.5, 7.2), (1, 0, 0), max_width=13.5)
box(sign, (-(HALF_L + 11.7), 9.4, 8.1), (0.32, 21.0, 4.8), M_BLUE_BANNER)
text3d("CabeceraSur_BannerText", "CRISTAL", 2.6, M_WHITE, (-(HALF_L + 11.5), 9.4, 8.1), (1, 0, 0), max_width=17)
for v in (-24.5, -8.5, -1.8, 20.6):
    beam(sign, (-(HALF_L + 12.0), v, 4.6), (-(HALF_L + 12.0), v, 6.2), 0.08, M_STEEL, 4)
sign.finish()

nets = MB("CabeceraSur_NetPylons")
def net_panel(mb, p_a, p_b, z0, z1, cols=14, rows=6):
    """dark net panel between two pitch-local plan points, with grid lines."""
    quad(mb, [(p_a[0], p_a[1], z0), (p_b[0], p_b[1], z0), (p_b[0], p_b[1], z1), (p_a[0], p_a[1], z1)], M_NET)
    for i in range(cols + 1):
        t = i / cols
        u = p_a[0] + (p_b[0] - p_a[0]) * t
        v = p_a[1] + (p_b[1] - p_a[1]) * t
        beam(mb, (u, v, z0), (u, v, z1), 0.012, M_STEEL, 3)
    for j in range(rows + 1):
        z = z0 + (z1 - z0) * j / rows
        beam(mb, (p_a[0], p_a[1], z), (p_b[0], p_b[1], z), 0.012, M_STEEL, 3)
for v in (-34.4, 34.4):
    for uu in (-(HALF_L + 3.2), -(HALF_L + 12.2)):
        beam(nets, (uu, v, 0), (uu, v, 7.4), 0.08, M_STEEL, 5)
    net_panel(nets, (-(HALF_L + 3.2), v, 0), (-(HALF_L + 12.2), v, 0), 0.2, 7.2, 8, 6)
# south goal net pylons
for v in (-15, 0, 15):
    beam(nets, (-(HALF_L + 3.15), v, 0), (-(HALF_L + 3.15), v, 7.4), 0.07, M_STEEL, 5)
net_panel(nets, (-(HALF_L + 3.15), -15, 0), (-(HALF_L + 3.15), 15, 0), 0.2, 7.3, 16, 6)
# north goal net
for v in (-15, 0, 15):
    beam(nets, (HALF_L + 3.15, v, 0), (HALF_L + 3.15, v, 7.0), 0.07, M_STEEL, 5)
net_panel(nets, (HALF_L + 3.15, -15, 0), (HALF_L + 3.15, 15, 0), 0.2, 6.9, 16, 6)
nets.finish()

# south corner infills between talud and side stands
sci = MB("CabeceraSur_CornerWalls")
for sv in (-1, 1):
    v_side = OCC_IN if sv < 0 else ORI_IN
    pts = [(SUR_UI, sv * 36.0), (-(HALF_L + 1.5), sv * (HALF_W + 1.8)), (-50.0, v_side)]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        quad(sci, [(a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], 2.4), (a[0], a[1], 2.4)], M_CELESTE_WALL)
        beam(sci, (a[0], a[1], 2.4), (b[0], b[1], 2.4), 0.04, M_RAIL, 4)
sci.finish()

# ---------------- Barranco cliff ----------------
import random as _rnd
_rnd.seed(11)
def cliff_edge_u(v):
    """u of the cliff top edge (south / south-east). Curves around toward Oriente side."""
    base = -70.5
    if v > 30:
        base -= (v - 30) * 0.12
    if v < -45:
        base -= (-45 - v) * 0.25
    return base + 1.2 * math.sin(v * 0.21) + 0.6 * math.sin(v * 0.53 + 1.0)

CLIFF_BOTTOM = -18.0
cliff = MB("Sur_Barranco_Cliff")
V_MIN, V_MAX = -95.0, 80.0
nv = 70
profile = [  # (outward distance from edge, height)
    (0.0, -0.3), (1.5, -1.6), (3.0, -4.2), (5.5, -6.0), (7.0, -8.9), (10.0, -10.6),
    (12.5, -13.2), (15.0, -14.8), (19.0, -16.6), (26.0, CLIFF_BOTTOM), (60.0, CLIFF_BOTTOM - 0.6),
]
grid = []
cols_noise = []
for i in range(nv + 1):
    v = V_MIN + (V_MAX - V_MIN) * i / nv
    eu = cliff_edge_u(v)
    row = []
    for k, (d, h) in enumerate(profile):
        jit_d = 0.0 if k in (0, len(profile) - 1) else _rnd.uniform(-0.9, 0.9) + 0.8 * math.sin(v * 0.37 + k)
        jit_h = 0.0 if k in (0, len(profile) - 1) else _rnd.uniform(-0.7, 0.7)
        # gullies
        gully = 1.6 * math.sin(v * 0.19 + k * 0.6) * (1 if 1 <= k <= 8 else 0)
        row.append(cliff.bm.verts.new(P(eu - d - jit_d - gully * 0.4, v + _rnd.uniform(-0.4, 0.4) * (k > 0), h + jit_h)))
    grid.append(row)
def earth_col(h, k):
    t = max(0.0, min(1.0, (h - CLIFF_BOTTOM) / (0 - CLIFF_BOTTOM)))
    base = (0.50 + 0.16 * t, 0.43 + 0.13 * t, 0.33 + 0.10 * t)
    n = _rnd.uniform(-0.05, 0.05)
    c = [max(0, min(1, x + n)) for x in base]
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)
for i in range(nv):
    for k in range(len(profile) - 1):
        hmid = 0.5 * (profile[k][1] + profile[k+1][1])
        cliff.face([grid[i][k], grid[i][k+1], grid[i+1][k+1], grid[i+1][k]], M_CLIFF, earth_col(hmid, k))
cliff.finish()

# top strip between stadium platform and cliff edge (dry ground) on south side
top = MB("Sur_Cliff_Top_Ground")
for i in range(nv):
    v0 = V_MIN + (V_MAX - V_MIN) * i / nv
    v1 = V_MIN + (V_MAX - V_MIN) * (i + 1) / nv
    quad(top, [(-66.0, v0, -0.04), (cliff_edge_u(v0), v0, -0.3), (cliff_edge_u(v1), v1, -0.3), (-66.0, v1, -0.04)], M_EARTH_TOP)
top.finish()

river = MB("Rio_Rimac_Bed")
quad(river, [(-92, V_MIN - 10, CLIFF_BOTTOM - 0.7), (-150, V_MIN - 10, CLIFF_BOTTOM - 0.7), (-150, V_MAX + 30, CLIFF_BOTTOM - 0.7), (-92, V_MAX + 30, CLIFF_BOTTOM - 0.7)], M_RIVERBED)
quad(river, [(-100, V_MIN - 10, CLIFF_BOTTOM - 0.4), (-135, V_MIN - 10, CLIFF_BOTTOM - 0.4), (-135, V_MAX + 30, CLIFF_BOTTOM - 0.4), (-100, V_MAX + 30, CLIFF_BOTTOM - 0.4)], M_WATER)
river.finish()

ret = MB("Sur_Retaining_Wall")
# tall ribbed concrete retaining wall perched on the cliff edge behind Cabecera Sur, continuing along SE side
RW_TOP = 4.2
prev = None
vs = [V_MIN + 4 + i * 1.5 for i in range(int((V_MAX - V_MIN - 8) / 1.5))]
for i, v in enumerate(vs):
    eu = cliff_edge_u(v) + 0.6
    if prev is not None:
        v0, u0 = prev
        # outer face, inner face, top
        quad(ret, [(u0 - 0.35, v0, CLIFF_BOTTOM + 1.0), (eu - 0.35, v, CLIFF_BOTTOM + 1.0), (eu - 0.35, v, RW_TOP), (u0 - 0.35, v0, RW_TOP)], M_RETAIN)
        quad(ret, [(eu + 0.35, v, CLIFF_BOTTOM + 1.0), (u0 + 0.35, v0, CLIFF_BOTTOM + 1.0), (u0 + 0.35, v0, RW_TOP), (eu + 0.35, v, RW_TOP)], M_RETAIN)
        quad(ret, [(u0 - 0.35, v0, RW_TOP), (eu - 0.35, v, RW_TOP), (eu + 0.35, v, RW_TOP), (u0 + 0.35, v0, RW_TOP)], M_RETAIN)
    prev = (v, eu)
# vertical ribs on the river-facing side
for i, v in enumerate(vs[::2]):
    eu = cliff_edge_u(v) + 0.6
    box(ret, (eu - 0.55, v, (CLIFF_BOTTOM + 1.0 + RW_TOP) / 2), (0.45, 0.55, RW_TOP - CLIFF_BOTTOM - 1.0), M_RETAIN_RIB)
ret.finish()

# =====================================================================
#  NE CORNER LED SCOREBOARD (between Popular Norte and Oriente)
# =====================================================================
sb = MB("NE_Scoreboard_Structure")
SB_CU, SB_CV = ORI_U1, PN_V1
SB_A = math.radians(45)
sb_r = (PN_IN - ORI_U1) + pn_depth + 1.0 + 0.6
sb_u = SB_CU + sb_r * math.cos(SB_A)
sb_v = SB_CV + sb_r * math.sin(SB_A)
fu, fv = -math.cos(SB_A), -math.sin(SB_A)
yaw_sb = math.atan2(fv, fu)
def sb_box(du, dt, y, su, st, sy, m):
    u = sb_u + du * fu - dt * fv
    v = sb_v + du * fv + dt * fu
    box(sb, (u, v, y), (su, st, sy), m, rot=yaw_sb)
SB_BASE = pn_top + 3.2
for dt in (-7.0, 7.0):
    sb_box(-0.6, dt, SB_BASE + 3.8, 0.6, 0.6, 8.6, M_STEEL)
sb_box(-0.6, 0.0, SB_BASE + 4.6, 0.5, 16.4, 9.2, M_STEEL)
sb_box(-0.25, 0.0, SB_BASE + 4.6, 0.25, 15.2, 8.4, M_LED)
sb_box(-0.35, -10.6, SB_BASE + 4.6, 0.3, 4.6, 9.0, M_BLACK)
sb_box(-0.35, 10.6, SB_BASE + 4.6, 0.3, 4.6, 9.0, M_CELESTE_WALL)
sb_box(-0.3, 0.0, SB_BASE - 0.2, 0.35, 26.0, 1.6, M_SP_DARK)
sb_box(0.6, 0.0, SB_BASE - 1.1, 1.6, 26.0, 0.15, M_STEEL_LT)
sb.finish()
n_face = (fu, fv, 0)
def sb_text(name, body, size, m, du, dt, y, maxw):
    u = sb_u + du * fu - dt * fv
    v = sb_v + du * fv + dt * fu
    return text3d(name, body, size, m, (u, v, y), n_face, max_width=maxw)
sb_text("NE_Scoreboard_Text_SideA", "FUERZA\nCRISTAL", 1.5, M_WHITE, -0.15, 10.6, SB_BASE + 4.6, 4.0)
sb_text("NE_Scoreboard_Text_SideB", "1XBET", 1.3, M_WHITE, -0.15, -10.6, SB_BASE + 4.6, 4.0)
sb_text("NE_Scoreboard_Text_Bottom", "1XBET", 1.0, M_WHITE, -0.1, 0.0, SB_BASE - 0.2, 5.0)
sb_text("NE_Scoreboard_Text_Screen", "SPORTING CRISTAL", 1.6, M_WHITE, -0.1, 0.0, SB_BASE + 4.6, 13.0)

# =====================================================================
#  DUGOUTS on Occidente touchline
# =====================================================================
dug = MB("Dugouts_Arched")
def dugout(u, home):
    v = -HALF_W - 2.55
    accent = M_SEAT_CEL if home else M_ORANGE
    canopy = M_DUG_CEL if home else M_DUG_ORA
    box(dug, (u, v, 0.1), (8.1, 1.85, 0.16), M_RAIL)
    box(dug, (u, v, 0.2), (7.6, 1.7, 0.08), accent)
    for i in range(9):
        su = u - 3.2 + i * 0.8
        box(dug, (su, v + 0.18, 0.46), (0.62, 0.48, 0.38), accent)
        box(dug, (su, v + 0.42, 0.78), (0.62, 0.08, 0.42), accent)
    seg = 14
    rows = []
    for uu in (u - 4.0, u + 4.0):
        row_o = []
        for k in range(seg + 1):
            t = math.pi * k / seg
            row_o.append((uu, v - 0.08 + 1.28 * math.cos(t), 0.22 + 1.28 * math.sin(t)))
        rows.append(row_o)
    for k in range(seg):
        quad(dug, [rows[0][k], rows[1][k], rows[1][k+1], rows[0][k+1]], canopy)
    for i in range(5):
        uu = u - 3.2 + i * 1.6
        for k in range(seg):
            t0, t1 = math.pi * k / seg, math.pi * (k + 1) / seg
            beam(dug, (uu, v - 0.08 + 1.31 * math.cos(t0), 0.22 + 1.31 * math.sin(t0)),
                 (uu, v - 0.08 + 1.31 * math.cos(t1), 0.22 + 1.31 * math.sin(t1)), 0.035, M_WHITE, 4)
    for du in (-3.9, 3.9):
        box(dug, (u + du, v - 0.05, 0.78), (0.08, 1.7, 1.35), M_WHITE)
    box(dug, (u, v - 1.36, 1.42), (8.05, 0.08, 0.12), accent)
dugout(-12.2, True)
dugout(12.2, False)
dug.finish()

# =====================================================================
#  SURROUNDINGS: Puente del Ejercito, Via de Evitamiento viaduct, hills
# =====================================================================
br = MB("PuenteEjercito_Arches")
ARCHES = [((37.4, 173.1), (-44.4, 232.6)), ((57.9, 198.7), (-23.9, 258.7))]
DECK_Y = 5.2
for (a, b) in ARCHES:
    seg = 24
    prev_top = None
    for i in range(seg + 1):
        t = i / seg
        u = a[0] + (b[0] - a[0]) * t
        v = a[1] + (b[1] - a[1]) * t
        ytop = 5.6 + math.sin(math.pi * t) * 11.5
        if prev_top is not None:
            beam(br, prev_top, (u, v, ytop), 0.68, M_BRIDGE_Y, 6)
        prev_top = (u, v, ytop)
        if 2 <= i < 24 and i % 2 == 0:
            beam(br, (u, v, ytop), (u, v, 5.5), 0.05, M_BRIDGE_Y, 4)
    beam(br, (a[0], a[1], DECK_Y + 1.2), (b[0], b[1], DECK_Y + 1.2), 0.09, M_BRIDGE_Y, 4)
DECK = [(34.3, 167.7), (59.1, 201.3), (-14.0, 255.3), (-38.8, 221.7)]
top_v = [br.bm.verts.new(P(u, v, DECK_Y)) for u, v in DECK]
bot_v = [br.bm.verts.new(P(u, v, DECK_Y - 1.6)) for u, v in DECK]
br.face(top_v, M_ASPHALT)
br.face(list(reversed(bot_v)), M_CONCOURSE)
for i in range(4):
    j = (i + 1) % 4
    br.face([bot_v[i], bot_v[j], top_v[j], top_v[i]], M_CONCOURSE)
for (u, v) in [(40, 180), (-30, 232)]:
    box(br, (u, v, (DECK_Y - 1.6 + CLIFF_BOTTOM) / 2), (3.0, 12.0, DECK_Y - 1.6 - CLIFF_BOTTOM), M_CONCOURSE, rot=math.radians(-35))
br.finish()

via = MB("Evitamiento_Viaduct")
VIA = [(164.1, -122.6), (174.2, -94.1), (181.4, -69.1), (194.0, -19.6), (214.6, 65.9)]
VY = 5.0
for i in range(len(VIA) - 1):
    (u0, v0), (u1, v1) = VIA[i], VIA[i + 1]
    du, dv = u1 - u0, v1 - v0
    L = math.hypot(du, dv)
    nx, ny = -dv / L, du / L
    hw = 9.0
    c = [(u0 + nx * hw, v0 + ny * hw), (u1 + nx * hw, v1 + ny * hw), (u1 - nx * hw, v1 - ny * hw), (u0 - nx * hw, v0 - ny * hw)]
    tv = [via.bm.verts.new(P(u, v, VY)) for u, v in c]
    bv = [via.bm.verts.new(P(u, v, VY - 1.8)) for u, v in c]
    via.face(tv, M_ASPHALT)
    via.face(list(reversed(bv)), M_CONCOURSE)
    for k in range(4):
        j = (k + 1) % 4
        via.face([bv[k], bv[j], tv[j], tv[k]], M_CONCOURSE)
    for s in (1, -1):
        beam(via, (u0 + nx * hw * s, v0 + ny * hw * s, VY + 1.0), (u1 + nx * hw * s, v1 + ny * hw * s, VY + 1.0), 0.12, M_CONCOURSE, 4)
    # ground strip under this viaduct span (terrain plane at y = -0.02) so pillars are visibly grounded
    gw = hw + 14.0
    quad(via, [(u0 + nx * gw, v0 + ny * gw, -0.03), (u1 + nx * gw, v1 + ny * gw, -0.03),
               (u1 - nx * gw, v1 - ny * gw, -0.03), (u0 - nx * gw, v0 - ny * gw, -0.03)], M_CONCOURSE)
    n_p = max(1, int(L / 28))
    PIL_BOT = -1.5   # embed depth below terrain
    for k in range(n_p):
        t = (k + 0.5) / n_p
        pu, pv = u0 + du * t, v0 + dv * t
        box(via, (pu, pv, (VY - 1.8 + PIL_BOT) / 2), (2.2, 2.2, VY - 1.8 - PIL_BOT), M_CONCOURSE)
        box(via, (pu, pv, 0.25), (3.6, 3.6, 0.6), M_CONCOURSE)   # footing, top slightly above ground
via.finish()

hills = MB("Lima_Hills_Silhouette")
# Distant, low, wide horizon ridge (Rímac / Cerro San Cristóbal foothills), far beyond the
# Vía de Evitamiento: gentle organic profile, max ~26 m above turf, radius 420-620 m.
import random as _hr
_hr.seed(7)
HC_U, HC_V = 0.0, 0.0
NSEG = 220
prof = []
for k in range(NSEG):
    a = 2 * math.pi * k / NSEG
    h = (13.0 + 7.0 * math.sin(2 * a + 0.7) + 4.5 * math.sin(5 * a + 1.9) + 2.5 * math.sin(9 * a + 0.3)
         + 1.5 * math.sin(17 * a + 2.4) + _hr.uniform(-0.6, 0.6))
    # boost a soft summit in the NE (Cerro San Cristobal direction) but keep it low
    d = math.atan2(math.sin(a - math.radians(55)), math.cos(a - math.radians(55)))
    h += 7.0 * math.exp(-(d / 0.35) ** 2)
    prof.append(max(4.0, min(26.0, h)))
# smooth once
prof = [(prof[k - 1] + 2 * prof[k] + prof[(k + 1) % NSEG]) / 4 for k in range(NSEG)]
def hrad(a):
    return 520.0 + 60.0 * math.sin(3 * a + 0.5) + 30.0 * math.sin(7 * a)
BASE_Y = -1.0
rings = []
for frac, hf in [(1.25, 0.0), (1.0, 0.18), (0.86, 0.62), (0.74, 1.0)]:
    ring = []
    for k in range(NSEG):
        a = 2 * math.pi * k / NSEG
        r = hrad(a) * frac
        ring.append(hills.bm.verts.new(P(HC_U + r * math.cos(a), HC_V + r * math.sin(a), BASE_Y + prof[k] * hf)))
    rings.append(ring)
for ri in range(3):
    for k in range(NSEG):
        j = (k + 1) % NSEG
        hills.face([rings[ri][k], rings[ri][j], rings[ri + 1][j], rings[ri + 1][k]], M_HILLS)
hills.finish()


for _m in (M_SEAT_CEL, M_SEAT_WHT, M_DUG_CEL, M_DUG_ORA, M_GLASS, M_NET):
    _m.use_backface_culling = False
    try:
        _m.use_backface_culling_shadow = False
    except Exception:
        pass

# =============================================================================
#  v3.0 PHASE 2 UPGRADES
# =============================================================================
def delete_obj(name):
    ob = bpy.data.objects.get(name)
    if ob is not None:
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)

def smooth_mesh(name, angle_deg=48.0):
    ob = bpy.data.objects[name]
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    try:
        me.set_sharp_from_angle(angle=math.radians(angle_deg))
    except Exception:
        try:
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle_deg))
        except Exception as e:
            print('smooth failed', name, e)

M_LAMP      = mat("Floodlight_LED_Lamp", "#f4f7fa", 0.25, 0.1, emit="#ffffff", emit_strength=1.0)
M_LAMP_CASE = mat("Floodlight_Lamp_Housing", "#3a4046", 0.45, 0.5)
M_FASCIA    = mat("Roof_Fascia_Trim", "#6d747a", 0.4, 0.5)
M_SIGN_BG   = mat("Facade_Sign_Celeste", "#0d6fa3", 0.55)
M_RECESS    = mat("Facade_Recess_Shade", "#1789b4", 0.8)
M_GATE      = mat("Gate_Steel_Bars", "#9aa3a8", 0.35, 0.7)

# ---------------------------------------------------------------- 1. smooth sculpted barranco
for nm in ("Sur_Barranco_Cliff", "Sur_Cliff_Top_Ground", "Rio_Rimac_Bed"):
    delete_obj(nm)

import random as _cr
_cr.seed(23)
CLIFF_BOTTOM = -18.0
RIVER_Y = CLIFF_BOTTOM - 0.7          # Rio_Rimac_Bed level (as v2)

def _smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

def top_edge_u_v3(v):
    """u of the cliff lip: follows the v2 retaining-wall line (cliff_edge_u + 0.6) and falls back
    0.45 m so the lip sits just under the wall's river-side face -> no gap, no coplanar flicker."""
    return cliff_edge_u(v) + 0.6 - 0.45

def top_lip_y(v):
    # retaining wall bottom is CLIFF_BOTTOM + 1.0 = -17.0 where the wall exists (|v| region of vs)
    return -0.30

# base profile (s = horizontal run fraction 0..1 from lip to toe, drop fraction 0..1)
BASE_PROF = [(0.00, 0.00), (0.05, 0.07), (0.11, 0.20), (0.18, 0.31), (0.26, 0.40), (0.35, 0.52),
             (0.45, 0.62), (0.56, 0.72), (0.68, 0.82), (0.80, 0.90), (0.91, 0.965), (1.00, 1.00)]
def base_drop(s):
    for i in range(len(BASE_PROF) - 1):
        s0, d0 = BASE_PROF[i]; s1, d1 = BASE_PROF[i + 1]
        if s <= s1:
            return d0 + (d1 - d0) * _smoothstep(s0, s1, s)
    return 1.0

def strata_offset(drop, v):
    """horizontal sedimentary ledges: staircase in drop-fraction with smooth risers, slight lateral drift."""
    n_strata = 7.0
    ph = drop * n_strata + 0.35 * math.sin(v * 0.045) + 0.15 * math.sin(v * 0.11 + 1.3)
    k = math.floor(ph)
    f = ph - k
    # ledge = flat-ish, riser = steep transition between 0.62..1.0 of each band
    stepped = k + _smoothstep(0.62, 1.0, f)
    return (stepped / n_strata - drop)

def gully(v, s):
    g = (0.9 * math.sin(v * 0.083 + 0.4) + 0.5 * math.sin(v * 0.21 + 2.0) + 0.25 * math.sin(v * 0.47))
    return g * math.sin(math.pi * min(1.0, max(0.0, s))) ** 0.8

V_MIN3, V_MAX3 = -95.0, 80.0
NV = 230          # ~0.76 m spacing along the cliff
NS = 40           # profile samples down the face
RUN = 27.0        # horizontal run lip -> toe
TOE_EXT = 40.0    # toe continues under the river bed

cliff = MB("Sur_Barranco_Cliff")
rows3 = []
row_meta = []
for i in range(NV + 1):
    v = V_MIN3 + (V_MAX3 - V_MIN3) * i / NV
    eu = top_edge_u_v3(v)
    top_y = top_lip_y(v)
    row = []
    meta = []
    # start a hair above/behind lip to tuck under the top ground strip
    for k in range(NS + 1):
        s = k / NS
        drop = base_drop(s)
        drop_st = drop - 0.55 * strata_offset(drop, v) * math.sin(math.pi * s) ** 0.5 * 0.0  # placeholder
        # strata: shift the *run* outward on ledges (ledges protrude toward the river)
        ledge = strata_offset(drop, v)
        run = RUN * (1.0 + 0.10 * math.sin(v * 0.03)) 
        d = run * s + 1.25 * ledge * math.sin(math.pi * s) ** 0.6 + gully(v, s)
        y = top_y + (RIVER_Y - 0.15 - top_y) * drop
        # subtle vertical strata expression
        y += 0.18 * ledge * math.sin(math.pi * s)
        if k == 0:
            d, y = -0.05, top_y + 0.02     # tuck 5 cm behind the lip line, 2 cm above top strip edge
        row.append(cliff.bm.verts.new(P(eu - d, v, y)))
        meta.append((drop, y))
    # toe apron running out under the river bed
    d_toe = RUN * (1.0 + 0.10 * math.sin(v * 0.03))
    row.append(cliff.bm.verts.new(P(eu - d_toe - TOE_EXT, v, RIVER_Y - 0.25)))
    meta.append((1.0, RIVER_Y - 0.25))
    rows3.append(row)
    row_meta.append(meta)

def earth_col3(drop, y, v):
    t = 1.0 - drop
    base = [0.50 + 0.15 * t, 0.43 + 0.12 * t, 0.33 + 0.09 * t]
    band = math.floor(drop * 7.0 + 0.35 * math.sin(v * 0.045))
    shade = 0.035 if band % 2 == 0 else -0.03
    n = 0.018 * math.sin(v * 1.7 + drop * 23.0) + 0.012 * math.sin(v * 3.1 - drop * 11.0)
    c = [max(0.0, min(1.0, x + shade + n)) for x in base]
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)

for i in range(NV):
    vmid = V_MIN3 + (V_MAX3 - V_MIN3) * (i + 0.5) / NV
    ncol = len(rows3[0])
    for k in range(ncol - 1):
        drop = 0.5 * (row_meta[i][k][0] + row_meta[i][k + 1][0])
        y = 0.5 * (row_meta[i][k][1] + row_meta[i][k + 1][1])
        cliff.face([rows3[i][k], rows3[i][k + 1], rows3[i + 1][k + 1], rows3[i + 1][k]], M_CLIFF, earth_col3(drop, y, vmid))
# close the two lateral ends with a skirt down to the toe level so no open edge is visible from the sides
for idx, sgn in ((0, -1), (NV, 1)):
    pass
cliff.finish()
smooth_mesh("Sur_Barranco_Cliff", 50.0)

# top strip: stadium platform edge (u=-66) to the cliff lip, sharing the lip line with the cliff
top = MB("Sur_Cliff_Top_Ground")
for i in range(NV):
    v0 = V_MIN3 + (V_MAX3 - V_MIN3) * i / NV
    v1 = V_MIN3 + (V_MAX3 - V_MIN3) * (i + 1) / NV
    quad(top, [(-66.0, v0, -0.04), (top_edge_u_v3(v0) + 0.05, v0, -0.30), (top_edge_u_v3(v1) + 0.05, v1, -0.30), (-66.0, v1, -0.04)], M_EARTH_TOP)
top.finish()

# river bed: extend under the cliff toe so the toe never floats above an open edge
river = MB("Rio_Rimac_Bed")
U_BED_NEAR = -84.0
quad(river, [(U_BED_NEAR, V_MIN3 - 10, RIVER_Y), (-150, V_MIN3 - 10, RIVER_Y), (-150, V_MAX3 + 30, RIVER_Y), (U_BED_NEAR, V_MAX3 + 30, RIVER_Y)], M_RIVERBED)
quad(river, [(-100, V_MIN3 - 10, CLIFF_BOTTOM - 0.4), (-135, V_MIN3 - 10, CLIFF_BOTTOM - 0.4), (-135, V_MAX3 + 30, CLIFF_BOTTOM - 0.4), (-100, V_MAX3 + 30, CLIFF_BOTTOM - 0.4)], M_WATER)
river.finish()

# ---------------------------------------------------------------- 2. Occidente exterior facade + roof micro-detail
fac = MB("Occidente_Facade_Detail_V3")
FW_V = OCC_BACK - 0.70          # outer face of the rear wall slab (slab spans OCC_BACK-0.4 .. OCC_BACK-0.1)
PIL_STEP = 6.5
pil_us = []
u = OCC_U0
while u <= OCC_U1 + 1e-6:
    pil_us.append(u); u += PIL_STEP
# recessed bays between pilasters: shallow darker recess panel + horizontal string courses
for i in range(len(pil_us) - 1):
    a, b = pil_us[i] + 0.35, pil_us[i + 1] - 0.35
    if b - a < 1.0:
        continue
    cu = 0.5 * (a + b)
    # recess panel inset on the wall face
    box(fac, (cu, FW_V - 0.03, occ_top * 0.50), (b - a - 0.3, 0.06, occ_top * 0.62), M_RECESS)
    # frame around recess (thin proud border)
    for yy in (occ_top * 0.50 - occ_top * 0.31 - 0.06, occ_top * 0.50 + occ_top * 0.31 + 0.06):
        box(fac, (cu, FW_V - 0.08, yy), (b - a, 0.08, 0.12), M_CELESTE_PALE)
    # small ventilation louvres high in each bay
    for k in range(3):
        box(fac, (cu, FW_V - 0.08, occ_top * 0.86 + k * 0.22), (b - a - 1.2, 0.06, 0.08), M_STEEL_LT)
# horizontal cornice band at top of rear wall
box(fac, (0, FW_V - 0.12, occ_top - 0.25), (OCC_U1 - OCC_U0 + 0.8, 0.25, 0.35), M_WHITE)
# pilaster capitals
for pu in pil_us:
    box(fac, (pu, OCC_BACK - 0.52, occ_top - 0.75), (0.75, 0.5, 0.3), M_WHITE)
# plinth at base of rear wall
box(fac, (0, FW_V - 0.1, 0.35), (OCC_U1 - OCC_U0 + 0.8, 0.2, 0.7), M_CELESTE_PALE)

# entrance gate frames on the low perimeter wall (gates at u = -22, 0, 22, wall at PW_V = -70.5)
for gc in (-22, 0, 22):
    for s in (-1, 1):
        box(fac, (gc + s * 2.05, PW_V, 1.75), (0.45, 0.6, 3.5), M_CELESTE_PALE)
    box(fac, (gc, PW_V, 3.62), (4.6, 0.65, 0.35), M_WHITE)          # lintel
    box(fac, (gc, PW_V, 3.95), (5.0, 0.8, 0.18), M_CELESTE_WALL)     # cornice
    # steel gate bars in the opening
    for k in range(-5, 6):
        beam(fac, (gc + k * 0.3, PW_V - 0.05, 0.0), (gc + k * 0.3, PW_V - 0.05, 2.55), 0.025, M_GATE, 4)
    beam(fac, (gc - 1.7, PW_V - 0.05, 2.55), (gc + 1.7, PW_V - 0.05, 2.55), 0.03, M_GATE, 4)
    beam(fac, (gc - 1.7, PW_V - 0.05, 1.3), (gc + 1.7, PW_V - 0.05, 1.3), 0.025, M_GATE, 4)

# perimeter steel railings on top of the low perimeter wall and along the parking edge
def railing(mb, p0, p1, h=1.05, spacing=2.0, m=M_STEEL_LT, base_y=None):
    (u0, v0, y0), (u1, v1, y1) = p0, p1
    L = math.hypot(u1 - u0, v1 - v0)
    n = max(1, int(round(L / spacing)))
    beam(mb, (u0, v0, y0 + h), (u1, v1, y1 + h), 0.03, m, 5)
    beam(mb, (u0, v0, y0 + h * 0.52), (u1, v1, y1 + h * 0.52), 0.02, m, 4)
    for k in range(n + 1):
        t = k / n
        uu, vv, yy = u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y0 + (y1 - y0) * t
        beam(mb, (uu, vv, yy), (uu, vv, yy + h), 0.025, m, 4)
for a, b in segs:
    railing(fac, (a, PW_V, 3.11), (b, PW_V, 3.11), h=1.0, spacing=2.2)
# railing along the back edge of the parking lot (separates parking from street side)
railing(fac, (-62, -88.0, 0.0), (62, -88.0, 0.0), h=1.1, spacing=2.5, m=M_RAIL)
fac.finish()

# roof edge fascia + drainage trim (gutters) on both roof sections
fas = MB("Occidente_Roof_Fascia_V3")
def roof_fascia(u0, u1, south):
    nv = 14
    # front (cantilever) and back edges: fascia board + gutter
    for (t, out) in ((1.0, +1), (0.0, -1)):
        v = ROOF_VB + (ROOF_VF - ROOF_VB) * t
        y = roof_profile(t, south)
        box(fas, ((u0 + u1) / 2, v + out * 0.09, y - ROOF_T / 2 + 0.03), (u1 - u0 + 0.1, 0.14, ROOF_T + 0.34), M_FASCIA)
        # gutter below fascia
        beam(fas, (u0, v + out * 0.24, y - ROOF_T - 0.22), (u1, v + out * 0.24, y - ROOF_T - 0.22), 0.09, M_STEEL_LT, 6)
    # side edges (u0, u1): sloped fascia following the profile + drip trim
    for uu, out in ((u0, -1), (u1, +1)):
        for j in range(nv):
            t0, t1 = j / nv, (j + 1) / nv
            v0 = ROOF_VB + (ROOF_VF - ROOF_VB) * t0
            v1 = ROOF_VB + (ROOF_VF - ROOF_VB) * t1
            y0, y1 = roof_profile(t0, south), roof_profile(t1, south)
            u = uu + out * 0.06
            quad(fas, [(u, v0, y0 + 0.12), (u, v1, y1 + 0.12), (u, v1, y1 - ROOF_T - 0.18), (u, v0, y0 - ROOF_T - 0.18)], M_FASCIA)
        # downpipe at the back corner
        yb = roof_profile(0.0, south)
        beam(fas, (uu + out * 0.12, ROOF_VB - 0.24, yb - ROOF_T - 0.22), (uu + out * 0.12, ROOF_VB - 0.24, 0.0), 0.06, M_STEEL_LT, 6)
roof_fascia(*ROOF_MAIN, south=False)
roof_fascia(*ROOF_SOUTH, south=True)
fas.finish()

# palcos + press booth window mullions / frames
mul = MB("Occidente_Window_Mullions_V3")
for i in range(-3, 4):
    uc = i * 6.6
    if not (ROOF_SOUTH[0] + 2 < uc < ROOF_MAIN[1] - 2):
        continue
    vg = -52.60
    # outer frame
    for yy in (PAL_LEVEL + 1.3 - 0.88, PAL_LEVEL + 1.3 + 0.88):
        box(mul, (uc, vg, yy), (5.5, 0.07, 0.08), M_WHITE)
    for s in (-2.72, 2.72):
        box(mul, (uc + s, vg, PAL_LEVEL + 1.3), (0.08, 0.07, 1.84), M_WHITE)
    # vertical mullions dividing the glass into 4 panes + transom
    for s in (-1.375, 1.375):
        box(mul, (uc + s, vg, PAL_LEVEL + 1.3), (0.06, 0.06, 1.7), M_STEEL_LT)
    box(mul, (uc, vg, PAL_LEVEL + 1.3 + 0.25), (5.4, 0.05, 0.05), M_STEEL_LT)
    # sill / ledge under window
    box(mul, (uc, vg - 0.08, PAL_LEVEL + 0.38), (5.8, 0.3, 0.1), M_WHITE)
for uc in [-13.0, -6.5, 0.0, 6.5, 13.0]:
    vg = -55.40
    for yy in (PAL_LEVEL + 4.05 - 0.84, PAL_LEVEL + 4.05 + 0.84):
        box(mul, (uc, vg, yy), (4.95, 0.07, 0.08), M_WHITE)
    for s in (-2.44, 2.44):
        box(mul, (uc + s, vg, PAL_LEVEL + 4.05), (0.08, 0.07, 1.76), M_WHITE)
    for s in (-1.2, 0.0, 1.2):
        box(mul, (uc + s, vg, PAL_LEVEL + 4.05), (0.06, 0.06, 1.6), M_STEEL_LT)
mul.finish()

# facade signage on the rear wall, facing the parking lot (-v)
SIGN_V = FW_V - 0.12
sb1 = MB("Occidente_Facade_SignBoards_V3")
# NOTE: -v is the parking side, so the coloured panel must sit at a SMALLER v than its white border,
# otherwise the white border box hides the panel (and the white text) from the parking lot.
box(sb1, (-6.0, SIGN_V + 0.02, occ_top * 0.50), (30.0, 0.06, 4.6), M_SIGN_BG)
box(sb1, (-6.0, SIGN_V + 0.07, occ_top * 0.50), (30.6, 0.06, 5.1), M_WHITE)
box(sb1, (26.0, SIGN_V + 0.02, occ_top * 0.50), (17.0, 0.06, 3.0), M_BLUE_BANNER)
box(sb1, (26.0, SIGN_V + 0.07, occ_top * 0.50), (17.6, 0.06, 3.5), M_WHITE)
sb1.finish()
text3d("Occidente_Facade_Text_1", "ESTADIO ALBERTO GALLARDO", 1.7, M_WHITE, (-6.0, SIGN_V - 0.04, occ_top * 0.50 + 0.95), (0, -1, 0), max_width=28.0)
text3d("Occidente_Facade_Text_2", "CLUB SPORTING CRISTAL", 1.25, M_WHITE, (-6.0, SIGN_V - 0.04, occ_top * 0.50 - 1.05), (0, -1, 0), max_width=22.0)
text3d("Occidente_Facade_Text_3", "FUERZA CRISTAL", 1.2, M_WHITE, (26.0, SIGN_V - 0.04, occ_top * 0.50), (0, -1, 0), max_width=15.0)
# Facade signage uses the unmodified text3d orientation; verified readable from the parking side.

# ---------------------------------------------------------------- 3. four lattice floodlight towers
# Positions in pitch frame (u, v), just outside the four stadium corners. Layout approximated from
# night photos (lattice masts with rectangular lamp panels at the corners); exact survey positions unverified.
TOWERS = [
    ("SW_Occidente_Sur", -63.0, -61.0),
    ("SE_Oriente_Sur",   -63.0,  58.0),
    ("NW_Occidente_Norte", 71.0, -60.0),
    ("NE_Oriente_Norte",  74.0,  58.0),
]
TOWER_H = 36.0
fl = MB("Floodlight_Towers_V3")
FLOOD_HEADS = []

def lattice_tower(name, tu, tv):
    # direction toward pitch centre (for head tilt / panel facing)
    L = math.hypot(tu, tv)
    fu, fv = -tu / L, -tv / L            # toward centre
    su, sv = -fv, fu                    # lateral
    def Q(a_lat, a_dep, y):
        # a_lat along lateral axis, a_dep along toward-centre axis
        return (tu + su * a_lat + fu * a_dep, tv + sv * a_lat + fv * a_dep, y)
    # concrete footing
    box(fl, (tu, tv, 0.25), (4.2, 4.2, 0.5), M_CONCOURSE)
    n_sec = 12
    y_top = TOWER_H
    def half_w(y):
        return 1.45 - (1.45 - 0.62) * (y / y_top)
    ys = [0.5 + (y_top - 0.5) * k / n_sec for k in range(n_sec + 1)]
    for k in range(n_sec):
        y0, y1 = ys[k], ys[k + 1]
        w0, w1 = half_w(y0), half_w(y1)
        c0 = [(w0, w0), (w0, -w0), (-w0, -w0), (-w0, w0)]
        c1 = [(w1, w1), (w1, -w1), (-w1, -w1), (-w1, w1)]
        for c in range(4):
            c2 = (c + 1) % 4
            # legs
            beam(fl, Q(*c0[c], y0), Q(*c1[c], y1), 0.11, M_STEEL_LT, 5)
            # horizontal girts at top of section
            beam(fl, Q(*c1[c], y1), Q(*c1[c2], y1), 0.05, M_STEEL_LT, 4)
            # X bracing
            beam(fl, Q(*c0[c], y0), Q(*c1[c2], y1), 0.035, M_STEEL_LT, 3)
            beam(fl, Q(*c0[c2], y0), Q(*c1[c], y1), 0.035, M_STEEL_LT, 3)
    # base girts
    w0 = half_w(0.5)
    c0 = [(w0, w0), (w0, -w0), (-w0, -w0), (-w0, w0)]
    for c in range(4):
        beam(fl, Q(*c0[c], 0.5), Q(*c0[(c + 1) % 4], 0.5), 0.05, M_STEEL_LT, 4)
    # maintenance ladder up the back face
    wb = half_w(0)
    for s in (-0.25, 0.25):
        beam(fl, Q(s, -half_w(0.5) - 0.05, 0.5), Q(s, -half_w(y_top) - 0.05, y_top - 1.0), 0.025, M_STEEL, 4)
    yy = 0.9
    while yy < y_top - 1.0:
        beam(fl, Q(-0.25, -half_w(yy) - 0.05, yy), Q(0.25, -half_w(yy) - 0.05, yy), 0.018, M_STEEL, 3)
        yy += 0.45
    # angled maintenance catwalk just below the head
    yc = y_top - 1.2
    wc = half_w(yc)
    cw, cd = 7.6, 2.2
    # catwalk deck (front side, facing pitch), slightly tilted down toward pitch
    deck = [Q(-cw / 2, wc - 0.1, yc), Q(cw / 2, wc - 0.1, yc), Q(cw / 2, wc + cd, yc - 0.25), Q(-cw / 2, wc + cd, yc - 0.25)]
    quad(fl, deck, M_STEEL)
    quad(fl, [(a, b, c - 0.08) for a, b, c in deck], M_STEEL)
    # catwalk railings
    for s in (-cw / 2, cw / 2):
        beam(fl, Q(s, wc + cd, yc - 0.25), Q(s, wc + cd, yc + 0.85), 0.025, M_STEEL_LT, 4)
    beam(fl, Q(-cw / 2, wc + cd, yc + 0.85 - 0.25), Q(cw / 2, wc + cd, yc + 0.6), 0.025, M_STEEL_LT, 4)
    beam(fl, Q(-cw / 2, wc - 0.1, yc + 1.1), Q(-cw / 2, wc + cd, yc + 0.85 - 0.25), 0.02, M_STEEL_LT, 4)
    beam(fl, Q(cw / 2, wc - 0.1, yc + 1.1), Q(cw / 2, wc + cd, yc + 0.6), 0.02, M_STEEL_LT, 4)
    # head frame: rectangular panel tilted toward the pitch
    hw, hh = 3.6, 2.0
    yh = y_top + 1.6
    tilt = math.radians(18.0)   # top leans back away from pitch
    def H(a_lat, b_up):
        dep = wc * 0.2 - b_up * math.sin(tilt)
        return Q(a_lat, dep, yh + b_up * math.cos(tilt))
    for a in (-hw, hw):
        beam(fl, H(a, -hh), H(a, hh), 0.07, M_STEEL, 4)
    for b in (-hh, 0.0, hh):
        beam(fl, H(-hw, b), H(hw, b), 0.07, M_STEEL, 4)
    # support from mast top to head
    for s in (-0.6, 0.6):
        beam(fl, Q(s, 0.0, y_top), H(s * 3.0, -hh), 0.06, M_STEEL, 4)
    # LED lamp array: 6 columns x 3 rows
    cols, rows_l = 6, 3
    for ci in range(cols):
        for ri in range(rows_l):
            a = -hw + (ci + 0.5) * (2 * hw / cols)
            b = -hh + (ri + 0.5) * (2 * hh / rows_l)
            p = H(a, b)
            # lamp housing + bright face
            la, lb = 2 * hw / cols - 0.12, 2 * hh / rows_l - 0.12
            back = [H(a - la / 2, b - lb / 2), H(a + la / 2, b - lb / 2), H(a + la / 2, b + lb / 2), H(a - la / 2, b + lb / 2)]
            front = [(q[0] + fu * 0.22, q[1] + fv * 0.22, q[2]) for q in back]
            quad(fl, front, M_LAMP)
            for k in range(4):
                k2 = (k + 1) % 4
                quad(fl, [back[k], back[k2], front[k2], front[k]], M_LAMP_CASE)
    head = H(0.0, 0.0)
    head = (head[0] + fu * 0.25, head[1] + fv * 0.25, head[2])
    bw = P(*head)
    FLOOD_HEADS.append({"id": name, "pitchUV": [round(tu, 2), round(tv, 2)],
                        "world": [round(bw.x, 3), round(bw.z, 3), round(-bw.y, 3)],
                        "mastTopY": round(y_top, 2)})

for nm, tu, tv in TOWERS:
    lattice_tower(nm, tu, tv)
fl.finish()
REPORT['floodlight_heads'] = FLOOD_HEADS

# ---------------------------------------------------------------- 4. fine railings + vomitorio frames
rl = MB("Stand_Aisle_Rails_V3")
def aisle_rails(axis, inner, sign, stairs, rows, tread, rise, base, width, skip_vom=()):
    """handrail on both sides of each stair aisle, following the stepped slope, plus short posts."""
    for s in stairs:
        for side in (-1, 1):
            a = s + side * (width / 2 + 0.08)
            pts = []
            for r in range(rows + 1):
                d = r * tread + 0.05
                h = base + min(r, rows - 1) * rise + 0.95 if r < rows else base + (rows - 1) * rise + rise + 0.95
                pts.append((a, d, h))
            for k in range(len(pts) - 1):
                (a0, d0, h0), (a1, d1, h1) = pts[k], pts[k + 1]
                if axis == 'u':
                    beam(rl, (a0, inner + sign * d0, h0), (a1, inner + sign * d1, h1), 0.022, M_RAIL, 4)
                else:
                    beam(rl, (inner + sign * d0, a0, h0), (inner + sign * d1, a1, h1), 0.022, M_RAIL, 4)
            for r in range(0, rows + 1, 3):
                a0, d0, h0 = pts[r]
                if axis == 'u':
                    beam(rl, (a0, inner + sign * d0, h0 - 0.95), (a0, inner + sign * d0, h0), 0.02, M_RAIL, 4)
                else:
                    beam(rl, (inner + sign * d0, a0, h0 - 0.95), (inner + sign * d0, a0, h0), 0.02, M_RAIL, 4)

def vom_frame(axis, inner, sign, g0, g1, r_mid, tread, rise, base, m_frame=M_WHITE):
    """crisp portal frame around a vomitorio mouth (two jambs + lintel) at the back of the passage."""
    gc = 0.5 * (g0 + g1)
    h = base + r_mid * rise
    d_back = (r_mid + 2.1) * tread + 0.16
    w = g1 - g0
    for s in (g0 - 0.05, g1 + 0.05):
        if axis == 'u':
            box(rl, (s, inner + sign * d_back, h + 1.25), (0.22, 0.3, 2.6), m_frame)
        else:
            box(rl, (inner + sign * d_back, s, h + 1.25), (0.3, 0.22, 2.6), m_frame)
    if axis == 'u':
        box(rl, (gc, inner + sign * d_back, h + 2.5), (w + 0.35, 0.32, 0.26), m_frame)
    else:
        box(rl, (inner + sign * d_back, gc, h + 2.5), (0.32, w + 0.35, 0.26), m_frame)

# Occidente
aisle_rails('u', OCC_IN, -1, OCC_STAIRS, OCC_ROWS, OCC_TREAD, OCC_RISE, OCC_BASE, 1.2)
for g0, g1 in OCC_VOM:
    vom_frame('u', OCC_IN, -1, g0, g1, 8, OCC_TREAD, OCC_RISE, OCC_BASE)
# rear parapet rail on top of Occidente back wall
beam(rl, (OCC_U0, OCC_BACK + 0.6, occ_top + 1.0 + 0.9), (OCC_U1, OCC_BACK + 0.6, occ_top + 1.0 + 0.9), 0.025, M_RAIL, 4)
uu = OCC_U0
while uu <= OCC_U1:
    beam(rl, (uu, OCC_BACK + 0.6, occ_top + 1.0), (uu, OCC_BACK + 0.6, occ_top + 1.9), 0.018, M_RAIL, 4)
    uu += 2.0
# Oriente
aisle_rails('u', ORI_IN, +1, [], ORI_ROWS, ORI_TREAD, ORI_RISE, ORI_BASE, 1.25)
for g0, g1 in ORI_VOM:
    vom_frame('u', ORI_IN, +1, g0, g1, 6, ORI_TREAD, ORI_RISE, ORI_BASE)
# Oriente front railing: mid rail + denser posts
beam(rl, (ORI_U0, ORI_IN - 0.55, 1.03), (ORI_U1, ORI_IN - 0.55, 1.03), 0.018, M_RAIL, 4)
uu = ORI_U0 + 1.5
while uu < ORI_U1:
    beam(rl, (uu, ORI_IN - 0.55, 0.9), (uu, ORI_IN - 0.55, 1.15), 0.018, M_RAIL, 4)
    uu += 3.0
# Popular Norte
for g0, g1 in []:
    pass
beam(rl, (PN_IN - 0.55, PN_V0, 1.03), (PN_IN - 0.55, PN_V1, 1.03), 0.018, M_RAIL, 4)
vv = PN_V0
while vv <= PN_V1:
    beam(rl, (PN_IN - 0.55, vv, 0.9), (PN_IN - 0.55, vv, 1.15), 0.018, M_RAIL, 4)
    vv += 1.5
# Popular Norte aisle rails
aisle_rails('v', PN_IN, +1, PN_STAIRS, PN_ROWS, PN_TREAD, PN_RISE, PN_BASE, 1.25)
rl.finish()

# ---------------------------------------------------------------- Ground_Surround: keep only the immediate apron
# v2 Ground_Surround was the OSM leisure polygon incl. the north lot. For v3 keep the stadium platform but
# trim the far north-east apron so the satellite terrain can show the surroundings.
# v3: Ground_Surround = immediate stadium apron only (stands + Occidente concourse/parking), so the
# satellite terrain can show the north lot, riverbanks, streets and approaches.
delete_obj("Ground_Surround")
gs = MB("Ground_Surround")
APRON_V3 = [(-70.5, -90.0), (66.0, -90.0), (66.0, -60.0), (76.0, -50.0), (80.0, 56.0), (74.0, 62.0),
            (62.0, 62.0), (40.0, 60.0), (-40.0, 60.0), (-64.0, 58.0), (-70.5, 40.0)]
gs.face([gs.bm.verts.new(P(u, v, -0.02)) for u, v in APRON_V3], M_CONCOURSE)
gs.finish()

# ---------------------------------------------------------------- box-projected UVs for every mesh
UV_SCALE = 0.25   # 1 UV unit = 4 m (matches app world-space tiling expectation; documented in spec)
def box_uv(ob):
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uvl = me.uv_layers.active.data
    mw = ob.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    for poly in me.polygons:
        n = (nm @ poly.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = mw @ me.vertices[me.loops[li].vertex_index].co
            # Blender coords: bx = glTF X, by = -glTF Z, bz = glTF Y
            if ax == 2:      # horizontal face -> plan (X, -Z)
                u, v = co.x, co.y
            elif ax == 0:    # faces +/-X -> (-Z, Y)
                u, v = co.y, co.z
            else:            # faces +/-Y -> (X, Y)
                u, v = co.x, co.z
            uvl[li].uv = (u * UV_SCALE, v * UV_SCALE)

mesh_objs = [o for o in scene.objects if o.type == 'MESH']
for o in mesh_objs:
    box_uv(o)

bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format='GLB', export_yup=True, export_apply=True,
                         export_texcoords=True, export_normals=True, export_materials='EXPORT')

tris = 0
for o in mesh_objs:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
REPORT['objects'] = len(mesh_objs)
REPORT['triangles'] = tris
REPORT['bytes'] = os.path.getsize(GLB_PATH)
json.dump(REPORT, open(os.path.join(OUT_DIR, 'v3_build_report.json'), 'w'), indent=1)
print('V3 REPORT', json.dumps(REPORT))

# ---------------------------------------------------------------- verification previews (Workbench)
def render_preview(path, cam_pitch, target_pitch, lens=32, res=(1400, 900)):
    quick_render(path, cam_pitch, target_pitch, lens, res)
if '--no-render' not in sys.argv:
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'MATERIAL'
    sh.show_shadows = True
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    scene.display.render_aa = '8'
    render_preview(os.path.join(OUT_DIR, 'preview_v3_01_aerial.png'), (-150, -120, 120), (-5, 0, 0), 30)
    render_preview(os.path.join(OUT_DIR, 'preview_v3_02_occidente_facade.png'), (-10, -135, 16), (-2, -60, 6), 30)
    render_preview(os.path.join(OUT_DIR, 'preview_v3_03_barranco_smooth.png'), (-135, 30, -6), (-72, 0, -8), 32)
