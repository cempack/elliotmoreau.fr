"""python pack.py: turns the bake into what the page downloads, in public/room/.

room.bin  one gzip: a JSON head, then every mesh as small whole numbers, difference-coded so they squeeze well
l-*.webp  the light layers, square-rooted, in two sizes
t-*.webp  colour, relief and roughness of the materials that have a texture
"""
import gzip, json, os, sys
import numpy as np
from PIL import Image
import kit

BAKE, OUT = os.path.join(kit.CACHE, "bake"), os.path.join(kit.REPO, "public", "room")
os.makedirs(OUT, exist_ok=True)
D = json.load(open(f"{BAKE}/room.json"))
G = D["groups"]
# what belongs to others stays: the photos (stills.mjs), the opening, the clouds, the projector, and the two pictures of Atlas
for f in os.listdir(OUT):
    if f.startswith(("l-", "t-", "room")) and f not in ("t-ground.webp", "t-world.webp"):
        os.remove(os.path.join(OUT, f))


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ── light ──
peak = {}
for g in G:
    p = f"{BAKE}/{g}.clean.npy"
    a = np.nan_to_num(np.load(p).astype(np.float32))
    peak[g] = float(np.percentile(a[a > 0], 99.7)) if (a > 0).any() else 1.0
    # what is brighter than the picture can hold keeps its colour
    a = a / np.maximum(a.max(2, keepdims=True) / peak[g], 1)
    im = Image.fromarray((np.clip(a / peak[g], 0, 1) ** 0.5 * 255 + 0.5).astype(np.uint8))
    im.save(f"{OUT}/l-{g}.webp", quality=84, method=5)
    im.resize((im.width // 2,) * 2, Image.BOX).save(f"{OUT}/l-{g}-s.webp", quality=82, method=5)

# ── textures ──
SIZES = {"parquet": 1536, "brick": 1536, "potted_plant_02_leaves": 1024, "mid_century_lounge_chair": 1024, "oak": 1024, "plaster": 1024, "rug": 1024}
SMALL = {"Camera_01_body": 512, "Camera_01_lens_body": 256, "Camera_01_strap": 256, "croissant": 512, "desk_lamp_arm_01": 512, "potted_plant_04": 256, "potted_plant_02_pot": 512, "throw_pillows_01": 512, "tag": 256}
SIZES.update(SMALL)
done, materials = {}, {}
used = {m for x in D["meshes"] for m in x["materials"]}


def write(name, im, q):
    if name not in done:
        im.save(f"{OUT}/t-{name}.webp", **({"lossless": True, "method": 6} if q is None else {"quality": q, "method": 5}))
        done[name] = 1
    return f"t-{name}"


for name, m in D["materials"].items():
    if name not in used:
        continue
    out = {"color": [round(float(c), 4) for c in m["color"]], "rough": round(m["rough"], 3), "metal": round(m["metal"], 2)}
    t = m["tex"]
    n = SIZES.get(name, 768)
    if "map" in t:
        im = Image.open(t["map"]).convert("RGB")
        if m["kit"]:
            colour, rough, metal, tex, size, show = kit.MATERIALS[name]
            a = to_linear(np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255)
            a = a * (2.1 if show >= 0.9 else 1.6)
            v = a.max(2, keepdims=True)
            a = v + (a - v) * {"brick": 0.62, "parquet": 0.72}.get(name, 1.0)
            a = np.array(kit.srgb(colour)[:3], np.float32) * (1 - show + show * a)
            top = float(np.percentile(a, 99.8))
            out["color"] = [round(top, 4)] * 3
            im = Image.fromarray((to_srgb(a / top) * 255 + 0.5).astype(np.uint8))
            out["map"], out["wrap"] = write(name, im, 80), 1
        elif name in ("earthmap", "relief"):
            out["color"], out["pixel"] = [1, 1, 1], 1
            out["map"] = write("earth", im, None)
        elif "/art/" in t["map"] or "scene-" in t["map"]:
            out["color"] = [1, 1, 1]
            out["map"] = write(name, im, None if im.width * im.height < 700000 else 88)
            out["pixel"] = 1
        elif name != "view":
            out["color"] = [1, 1, 1]
            base = os.path.basename(t["map"]).split("_diff")[0]
            out["map"] = write(base, im.resize((n, n), Image.LANCZOS), 82)
            if "normal" in t:
                out["normal"] = write(base + "-n", Image.open(t["normal"]).convert("RGB").resize((n, n), Image.LANCZOS), 84)
            if "rough" in t:
                r = Image.open(t["rough"]).convert("RGB")
                g = r.getchannel("G" if "arm" in t["rough"] else "R")
                blue = r.getchannel("B") if "arm" in t["rough"] else Image.new("L", r.size)
                out["orm"] = write(base + "-r", Image.merge("RGB", (g, g, blue)).resize((n // 2, n // 2), Image.LANCZOS), 80)
                out["metal"] = 1 if "arm" in t["rough"] else 0
                out["rough"] = 1
        if m["kit"]:
            tex = kit.MATERIALS[name][3]
            k = min(n, 1024)
            out["normal"] = write(tex + "-n", Image.open(t["normal"]).convert("RGB").resize((k, k), Image.LANCZOS), 84)
            if "rough" in t:
                g = Image.open(t["rough"]).convert("RGB").getchannel("G").resize((k, k), Image.LANCZOS)
                out["orm"], out["rough"], out["metal"] = write(tex + "-r", Image.merge("RGB", (g, g, Image.new("L", (k, k)))), 78), 1, 0
    if name in kit.GLOW:
        out["glow"] = kit.GLOW[name][0]
    materials[name] = out

# ── meshes: plain colours go in one draw, textured materials in one each ──
buf, head = bytearray(), []
vpeak = {g: 1e-6 for g in G}
def calm(z):
    """
    Light kept at the corners has the grain of its few rays, and nothing cleans it like the maps. Each corner
    takes a little from those within a few centimetres that face the same way: more of their colour than of
    their brightness, since a shadow has an edge and a tint has none.
    """
    e = np.concatenate([z["vi"][z["tl"][:, [a, b]]] for a, b in ((0, 1), (1, 2), (2, 0))])
    e = np.unique(np.sort(e, 1), axis=0)
    # (corners that share a place but not a face still touch)
    n = np.zeros_like(z["co"])
    np.add.at(n, z["vi"], z["no"])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    a, b = e.T
    w = np.exp(-((np.linalg.norm(z["co"][a] - z["co"][b], axis=1) / 0.045) ** 2)) * np.clip((n[a] * n[b]).sum(1), 0, 1) ** 3
    total = np.bincount(a, w, len(n)) + np.bincount(b, w, len(n))

    def spread(v, times):
        for _ in range(times):
            s = np.stack([np.bincount(a, w * v[b, k], len(n)) + np.bincount(b, w * v[a, k], len(n)) for k in range(v.shape[1])], 1)
            v = (v + 1.5 * s) / (1 + 1.5 * total[:, None])
        return v

    for g in G:
        if f"vl_{g}" in z:
            v = np.clip(np.nan_to_num(z[f"vl_{g}"]), 0, None)
            # (a ray that found a lamp by chance)
            y = v @ np.array((0.2126, 0.7152, 0.0722))
            tint, light = spread(v, 14), spread(y[:, None], 3)[:, 0]
            z[f"vl_{g}"] = (tint * (light / np.maximum(tint @ np.array((0.2126, 0.7152, 0.0722)), 1e-7))[:, None]).astype(np.float32)


raw = []
for x in D["meshes"]:
    z = dict(np.load(f"{BAKE}/{x['key']}.npz"))
    if x["node"] == "earth":
        # the ball is smooth and so is the light on it: keep only its slow part, no speckle
        d = z["co"] - (z["co"].min(0) + z["co"].max(0)) / 2
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        a, b, c = d.T
        Y = np.stack([a * 0 + 1, a, b, c, a * b, b * c, a * c, a * a - b * b, 3 * c * c - 1], 1)
        for k in [k for k in z if k.startswith("vl_") and k != "vl_paint"]:
            v = np.nan_to_num(z[k])
            fit = np.linalg.lstsq(Y, np.minimum(v, np.percentile(v, 98)), rcond=None)[0]
            z[k] = np.maximum(Y @ fit, v.mean(0) * 0.12).astype(np.float32)
    if not x["big"]:
        calm(z)
    raw.append((x, z))
    if not x["big"] and not x["glass"]:
        for g in G:
            if f"vl_{g}" in z:
                vpeak[g] = max(vpeak[g], float(np.percentile(np.nan_to_num(z[f"vl_{g}"]), 99.8)))


def put(a):
    """difference-coded down each column, low bytes then high bytes"""
    a = np.asarray(a)
    global buf
    if a.dtype == np.uint32:
        a = np.diff(a.astype(np.int64), prepend=0)
        a = ((a << 1) ^ (a >> 63)).astype(np.uint32)
        parts = [(a >> s & 255).astype(np.uint8) for s in (0, 8, 16)]
        kind = "i"
    else:
        a = a.reshape(len(a), -1).T
        w = a.dtype.itemsize
        d = np.diff(a.astype(np.int32), prepend=0, axis=1).ravel()
        d = d & (0xFF if w == 1 else 0xFFFF)
        parts = [(d >> s & 255).astype(np.uint8) for s in ((0,) if w == 1 else (0, 8))]
        kind = "b" if w == 1 else "h"
    at = len(buf)
    for p in parts:
        buf += p.tobytes()
    return at


def even(z, vi):
    """a flat sheet lit by its corners shows every grain of the light left in the bake: each takes the middle of its neighbours, then their mean"""
    at = np.unique(vi)
    far = np.linalg.norm(z["co"][at][:, None] - z["co"][at][None], axis=2)
    near = far.copy()
    np.fill_diagonal(near, np.inf)
    near = far < 1.6 * np.median(np.where(near > 1e-5, near, np.inf).min(1))
    for g in G:
        if f"vl_{g}" not in z:
            continue
        v = np.nan_to_num(z[f"vl_{g}"][at])
        v = np.stack([np.median(v[n], 0) for n in near])
        z[f"vl_{g}"][at] = np.stack([v[n].mean(0) for n in near])


FANCY = {"fur", "glass", "dots", "tube", "lantern", "lampglow", "eye", "vinyl", "label", "wallpaint", "floorpaint"}
groups = {}
for x, z in raw:
    for i, m in enumerate(x["materials"]):
        tri = z["tl"][z["tm"] == i]
        if not len(tri):
            continue
        plain = "map" not in materials[m] and m not in FANCY and not x["glass"]
        name = "view" if x["node"] == "view" else "glass" if x["glass"] else "plain" if plain else m
        groups.setdefault((x["node"], x["big"] and not x["glass"], name), []).append((x, z, m, tri))
total = 0
for (node, big, name), items in groups.items():
    cols = {k: [] for k in ("p", "n", "t", "l", "c", "v")}
    index, base = [], 0
    for x, z, m, tri in items:
        loops = tri.ravel()
        vi = z["vi"][loops]
        mt = materials[m]
        if name == "dots":
            even(z, vi)
        cols["p"].append(z["co"][vi])
        cols["n"].append(z["no"][loops])
        cols["t"].append(z["uv"][loops])
        cols["l"].append(z["lu"][loops])
        paint = z["vl_paint"][vi] if "vl_paint" in z else np.ones((len(vi), 3), np.float32)
        colour = paint * (mt["color"] if name == "plain" else (1, 1, 1))
        cols["c"].append(np.concatenate([np.clip(colour, 0, 1) ** 0.5, np.full((len(vi), 1), mt["rough"]), np.full((len(vi), 1), mt["metal"])], 1))
        if not big:
            cols["v"].append(np.concatenate([np.clip(np.nan_to_num(z[f"vl_{g}"][vi]) / vpeak[g], 0, 1) ** 0.5 if f"vl_{g}" in z else np.zeros((len(vi), 3)) for g in G], 1))
    P = np.concatenate(cols["p"])[:, [0, 2, 1]] * (1, 1, -1)  # y up
    N = np.concatenate(cols["n"])[:, [0, 2, 1]] * (1, 1, -1)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    lo, hi = P.min(0), P.max(0)
    span = np.maximum(hi - lo, 1e-4)
    textured = name not in ("plain", "glass", "dots", "tube", "lantern", "lampglow", "eye", "wallpaint", "floorpaint")
    T = np.concatenate(cols["t"])
    tlo, tspan = T.min(0), np.maximum(T.max(0) - T.min(0), 1e-5)
    columns = [((P - lo) / span * 65535 + 0.5).astype(np.uint16), np.round(N * 127).astype(np.int8).view(np.uint8).astype(np.uint16)]
    names = ["p", "n"]
    if textured:
        columns.append(((T - tlo) / tspan * 65535 + 0.5).astype(np.uint16)); names.append("t")
    if big:
        columns.append((np.clip(np.concatenate(cols["l"]), 0, 1) * 65535 + 0.5).astype(np.uint16)); names.append("l")
    if name in ("plain", "fur", "dots", "tube"):
        columns.append((np.clip(np.concatenate(cols["c"]), 0, 1) * 255 + 0.5).astype(np.uint16)); names.append("c")
    if not big and name not in ("view", "glass"):
        columns.append((np.concatenate(cols["v"]) * 255 + 0.5).astype(np.uint16)); names.append("v")
    whole = np.ascontiguousarray(np.concatenate(columns, 1))
    key = whole.view(np.dtype((np.void, whole.dtype.itemsize * whole.shape[1]))).ravel()
    _, first, inv = np.unique(key, return_index=True, return_inverse=True)
    order = np.argsort(first)
    rank = np.empty(len(order), np.int64)
    rank[order] = np.arange(len(order))
    keep, idx = first[order], rank[inv.ravel()].reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    h = {"node": node, "mat": name, "map": int(big), "verts": len(keep), "tris": len(idx), "lo": lo.round(5).tolist(), "span": span.round(5).tolist(), "at": {}}
    if textured:
        h["tlo"], h["tspan"] = tlo.round(5).tolist(), tspan.round(5).tolist()
    for n, c in zip(names, columns):
        c = c[keep]
        h["at"][n] = put(c.astype(np.uint8) if n in "ncv" else c)
    h["at"]["i"] = put(idx.astype(np.uint32).ravel())
    head.append(h)
    total += len(idx)

pivots = {}
flip = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
for n, m in D["pivots"].items():
    pivots[n] = (flip @ np.array(m) @ np.linalg.inv(flip)).T.ravel().round(6).tolist()
J = json.dumps({"groups": G, "peak": peak, "vpeak": vpeak, "materials": materials, "meshes": head, "pivots": pivots}, separators=(",", ":")).encode()
J += b" " * (-len(J) % 4)
blob = len(J).to_bytes(4, "little") + J + bytes(buf)
with open(f"{OUT}/room.bin", "wb") as f:
    f.write(gzip.compress(blob, 9, mtime=0))
size = {}
for f in sorted(os.listdir(OUT)):
    k = "room" if f.startswith("room") else "light" if f.startswith("l-") and "-s." not in f else "light small" if f.startswith("l-") else "textures"
    size[k] = size.get(k, 0) + os.path.getsize(f"{OUT}/{f}")
print(total, "triangles in", len(head), "draws;", {k: f"{v / 1e6:.2f} MB" for k, v in size.items()})
print(sorted(((os.path.getsize(f"{OUT}/{f}") // 1000, f) for f in os.listdir(OUT)), reverse=True)[:16])

import halve

halve.run()

import lighten

print(lighten.run())
