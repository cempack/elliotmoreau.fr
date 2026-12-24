"""Makes what the room needs before it can open as light as it can be. pack.py runs this at the end.

- room.bin: the light on the corners of small things is rounded (green and the colour beside it, in
  steps of 3), which packs a quarter smaller and can't be told apart. Wide smooth things keep theirs: steps would show. Same format, same reader.
- dog.bin, nap.bin: Poupie up, and Poupie asleep. The hour's one comes with the room, the other after it.
- tiny.bin: every photographed texture at a quarter of its size, in one file. The room opens in these,
  and puts the real ones on afterwards (surface.ts).

Running it twice changes nothing.
"""
import gzip
import io
import json
import os

import numpy as np
from PIL import Image

ROOM = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/room")
UP = {"dog", "doghead", "collar", "tail", "eyeL", "eyeR", "earL", "earR", "lidL", "lidR"}
STEP, TINT = 3, 3
SMOOTH = {"earth", "curtain", "lantern"}


def write(path, head, body):
    j = json.dumps(head, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as f:
        f.write(gzip.compress(len(j).to_bytes(4, "little") + j + body, 9, mtime=0))
    return os.path.getsize(path) // 1000


def rounded(column, lanes, verts):
    a = np.cumsum(column.reshape(lanes, verts), 1, dtype=np.uint64).astype(np.uint8).astype(np.int32).reshape(-1, 3, verts)
    g = np.round(a[:, 1] / STEP) * STEP
    r = g + np.round((a[:, 0] - g) / TINT) * TINT
    b = g + np.round((a[:, 2] - g) / TINT) * TINT
    out = np.clip(np.stack([r, g, b], 1), 0, 255).astype(np.uint8).reshape(lanes, verts)
    return np.diff(out.astype(np.int16), axis=1, prepend=0).astype(np.uint8).tobytes()


def run():
    raw = gzip.open(f"{ROOM}/room.bin").read()
    n = int.from_bytes(raw[:4], "little")
    head, data = json.loads(raw[4 : 4 + n]), raw[4 + n :]
    lanes = len(head["groups"]) * 3
    wide = {"p": 3, "t": 2, "l": 2}
    files = {"room": ([], bytearray()), "dog": ([], bytearray()), "nap": ([], bytearray())}
    for m in head["meshes"]:
        meshes, body = files["dog" if m["node"] in UP else "nap" if m["node"] == "dogsleep" else "room"]
        at, v = {}, m["verts"]
        for k, o in m["at"].items():
            size = v * wide[k] * 2 if k in wide else v * {"n": 3, "c": 5, "v": lanes}[k] if k != "i" else m["tris"] * 9
            piece = data[o : o + size]
            if k == "v" and m["node"] not in SMOOTH:
                piece = rounded(np.frombuffer(piece, np.uint8), lanes, v)
            at[k] = len(body)
            body += piece
        meshes.append({**m, "at": at})
    sizes = {}
    for name, (meshes, body) in files.items():
        if not meshes:
            continue  # already on its own
        h = {**head, "meshes": meshes} if name == "room" else {**head, "meshes": meshes, "materials": {}, "pivots": {}}
        sizes[name] = write(f"{ROOM}/{name}.bin", h, bytes(body))

    index, body = {}, bytearray()
    names = {t for m in head["materials"].values() if not m.get("pixel") for t in (m.get("map"), m.get("normal"), m.get("orm")) if t}
    for t in sorted(names | {"t-ground", "g-paint", "g-light", "g-place"}):  # (and the relief on the globe, apps/atlas/world/print.ts; the view, river.ts)
        im = Image.open(f"{ROOM}/{t}.webp")
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        small = im.resize([max(64, s // 4) if s > 64 else s for s in im.size], Image.LANCZOS)
        buf = io.BytesIO()
        small.save(buf, "WEBP", quality=80, method=6)
        index[t] = [len(body), len(buf.getvalue())]
        body += buf.getvalue()
    j = json.dumps(index, separators=(",", ":")).encode()
    with open(f"{ROOM}/tiny.bin", "wb") as f:
        f.write(len(j).to_bytes(4, "little") + j + bytes(body))
    sizes["tiny"] = os.path.getsize(f"{ROOM}/tiny.bin") // 1000
    return sizes


if __name__ == "__main__":
    print(run())
