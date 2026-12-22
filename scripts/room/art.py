"""Pictures the room needs: the neon's letters, the rug, the screen, the airmail paper. All on a pixel grid."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from kit import CACHE, REPO

FONT = os.path.join(REPO, "public/studio/pixel.ttf")
OUT = os.path.join(CACHE, "art")
os.makedirs(OUT, exist_ok=True)


def letters(text):
    """the pixels of a line in the site's font: EmPixel sits on a grid of 0.09 em"""
    em, cell = 200, 18
    f = ImageFont.truetype(FONT, em)
    im = Image.new("L", (int(f.getlength(text)) + 80, 340))
    ImageDraw.Draw(im).text((30, 40), text, 255, font=f)
    x0, y0, x1, y1 = im.point(lambda v: 255 if v > 127 else 0).getbbox()
    cols, rows = round((x1 - x0) / cell), round((y1 - y0) / cell)
    at = lambda c, r: im.getpixel((min(im.width - 1, int(x0 + 1 + (c + 0.5) * cell)), min(im.height - 1, int(y0 + 1 + (r + 0.5) * cell)))) > 127
    return [[at(c, r) for c in range(cols)] for r in range(rows)]


def strokes(text):
    """the same letters as single strokes: lists of cells a glass tube can follow, the width and the height"""
    em, cell = 200, 18
    f = ImageFont.truetype(FONT, em)
    out, x = [], 0
    top = None
    boxes = [f.getbbox(ch) for ch in text]
    y0 = min(b[1] for b, ch in zip(boxes, text) if ch != " ")
    rows = 0
    for ch, b in zip(text, boxes):
        if ch == " ":
            x += 4
            continue
        im = Image.new("L", (int(b[2]) + 40, 400))
        ImageDraw.Draw(im).text((0, 0), ch, 255, font=f)
        bx = im.point(lambda v: 255 if v > 127 else 0).getbbox()
        cols, high = round((bx[2] - bx[0]) / cell), round((bx[3] - bx[1]) / cell)
        off = round((bx[1] - y0) / cell)
        on = {(c, r) for c in range(cols) for r in range(high) if im.getpixel((int(bx[0] + (c + 0.5) * cell), int(bx[1] + (r + 0.5) * cell))) > 127}
        rows = max(rows, off + high)
        # neighbours: straight first, a diagonal only where nothing straight links the two
        near = {p: set() for p in on}
        for c, r in on:
            for dc, dr in ((1, 0), (0, 1)):
                if (c + dc, r + dr) in on:
                    near[(c, r)].add((c + dc, r + dr)); near[(c + dc, r + dr)].add((c, r))
        for c, r in on:
            for dc in (-1, 1):
                q = (c + dc, r + 1)
                if q in on and (c + dc, r) not in on and (c, r + 1) not in on:
                    near[(c, r)].add(q); near[q].add((c, r))
        edges = {frozenset((p, q)) for p in on for q in near[p]}
        lone = [p for p in on if not near[p]]
        while edges:
            left = lambda p: [q for q in sorted(near[p]) if frozenset((p, q)) in edges]
            ends = sorted(p for p in on if len(left(p)) % 2) or sorted(p for p in on if left(p))
            p = ends[0]
            path = [p]
            while left(p):
                # keep going straight while we can
                d = (p[0] - path[-2][0], p[1] - path[-2][1]) if len(path) > 1 else None
                q = min(left(p), key=lambda q: 0 if d == (q[0] - p[0], q[1] - p[1]) else 1)
                edges.discard(frozenset((p, q)))
                path.append(q)
                p = q
            out.append([(c + x, r + off) for c, r in path])
        out += [[(c + x, r + off)] for c, r in lone]
        x += cols + 1
    return out, x - 1, rows


CROSS = """
......##.##......
.....#######.....
......#####......
.......###.......
..#....###....#..
.###...###...###.
.################
####.#######.####
.################
.###...###...###.
..#....###....#..
.......###.......
......#####......
.....#######.....
......##.##......
""".strip().split("\n")


def rug():
    """Toulouse's own cross, knotted on a pixel grid"""
    W, H = 104, 72
    ink, rust, cream, gold, teal = "#3a2233", "#b34a34", "#f0dfbd", "#dc9f3d", "#2f5f58"
    im = Image.new("RGB", (W, H), rust)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), fill=ink)
    d.rectangle((3, 3, W - 4, H - 4), fill=cream)
    for x in range(5, W - 6, 6):
        for y in (5, H - 9):
            d.polygon([(x, y + 1), (x + 1, y), (x + 3, y), (x + 4, y + 1), (x + 4, y + 2), (x + 3, y + 3), (x + 1, y + 3), (x, y + 2)], fill=teal if (x // 6) % 2 else rust)
    for y in range(11, H - 13, 6):
        for x in (5, W - 9):
            d.polygon([(x, y + 1), (x + 1, y), (x + 3, y), (x + 4, y + 1), (x + 4, y + 2), (x + 3, y + 3), (x + 1, y + 3), (x, y + 2)], fill=teal if (y // 6) % 2 else rust)
    d.rectangle((11, 11, W - 12, H - 12), fill=ink)
    d.rectangle((13, 13, W - 14, H - 14), fill=rust)
    for x in range(15, W - 15, 4):
        for y in range(15, H - 15, 4):
            d.point((x, y), fill="#c65d42")
    # a stepped medallion either side of it
    for cx in (W // 2 - 29, W // 2 + 28):
        for size, c in ((9, ink), (8, teal), (5, cream), (4, rust), (2, gold)):
            for k in range(-size, size + 1):
                d.line((cx - (size - abs(k)), H // 2 + k, cx + (size - abs(k)), H // 2 + k), fill=c)
    s = 2
    ox, oy = W // 2 - len(CROSS[0]) * s // 2, H // 2 - len(CROSS) * s // 2
    for y, row in enumerate(CROSS):
        for x, c in enumerate(row):
            if c == "#":
                d.rectangle((ox + x * s, oy + y * s, ox + x * s + s - 1, oy + y * s + s - 1), fill=gold)
    p = f"{OUT}/rug.png"
    im.resize((W * 8, H * 8), Image.NEAREST).save(p)
    return p


def screen():
    """the computer at rest: a pixel desktop with code on it"""
    W, H = 160, 120
    im = Image.new("RGB", (W, H), "#10261f")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 11)
    d.rectangle((0, 0, W, 9), fill="#ffc46a")
    d.text((4, -2), "emOS", "#10261f", font=f)
    cols = ["#8fe0b4", "#ffc46a", "#ef8a6a", "#dff5e4", "#5fae8a"]
    import random

    r = random.Random(7)
    for i in range(15):
        x = 8 + r.choice([0, 6, 6, 12, 18])
        for _ in range(r.randint(1, 5)):
            w = r.randint(5, 24)
            if x + w > W - 8:
                break
            d.rectangle((x, 17 + i * 6.4, x + w, 19 + i * 6.4), fill=r.choice(cols))
            x += w + 4
    d.rectangle((8, 113, 11, 117), fill="#ffc46a")
    p = f"{OUT}/screen.png"
    im.resize((W * 6, H * 6), Image.NEAREST).save(p)
    return p


def letter():
    """a clean sheet of laid paper; the page types on it"""
    import numpy as np
    r = np.random.default_rng(4)
    W, H = 552, 480
    a = np.tile(np.array([251, 243, 223], np.float32), (H, W, 1))
    a += r.normal(0, 1.6, (H, W, 1))
    a[::12] -= 2.2
    p = f"{OUT}/letter.png"
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p)
    return p


def sleeve(i=0):
    """what stands in for the records' covers until the page knows them"""
    W = 48
    sky, sun, ground = [
        (["#2b4a72", "#6a4a80", "#b4567a", "#ef7a5a", "#ffb26a"], "#ffe6a8", "#1d2440"),
        (["#123c42", "#1b5f5e", "#3a8a78", "#8cc29a", "#e7dfa2"], "#fff3cf", "#0d2329"),
        (["#4a1c2c", "#7c2836", "#b9412f", "#e8783a", "#f7b653"], "#fff0c4", "#2a1119"),
        (["#1c2347", "#2f3a78", "#5a5aa8", "#9a86c8", "#e6b9cf"], "#fbeedd", "#141832"),
        (["#e9c46a", "#e9a84e", "#dd7f45", "#b7533f", "#74364a"], "#fff6d8", "#3b1e32"),
    ][i]
    im = Image.new("RGB", (W, W), ground)
    d = ImageDraw.Draw(im)
    for k, c in enumerate(sky):
        d.rectangle((0, k * 6, W, k * 6 + 6), fill=c)
    x = (24, 15, 31, 24, 34)[i]
    d.ellipse((x - 10, 13, x + 10, 33), fill=sun)
    d.rectangle((0, 30, W, W), fill=ground)
    for y, w in ((32, 14), (35, 10), (38, 12), (41, 6)):
        d.line((x - w // 2, y, x + w // 2, y), fill=sky[-1])
    p = f"{OUT}/sleeve{i}.png"
    im.resize((W * 10, W * 10), Image.NEAREST).save(p)
    return p


def label():
    W = 64
    im = Image.new("RGB", (W, W), "#d8553a")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 38, W, W), fill="#f3dcb0")
    d.rectangle((0, 36, W, 37), fill="#2e2130")
    for y, a, b in ((44, 18, 46), (48, 22, 42), (52, 26, 38)):
        d.line((a, y, b, y), fill="#2e2130")
    p = f"{OUT}/label.png"
    im.resize((256, 256), Image.NEAREST).save(p)
    return p


def framed(scene):
    """a print of ours in its mat"""
    art = Image.open(f"{REPO}/public/studio/scene-{scene}.png").convert("RGB")
    k = art.width / 0.4
    im = Image.new("RGB", (round(0.476 * k), round(0.336 * k)), "#f2e7cf")
    x, y = (im.width - art.width) // 2, round((im.height - art.height) * 0.46)
    d = ImageDraw.Draw(im)
    d.rectangle((x - 3, y - 3, x + art.width + 2, y + art.height + 2), fill="#fffaf0")
    d.line((x - 3, y - 3, x + art.width + 2, y - 3), fill="#cdbd9c")
    d.line((x - 3, y - 3, x - 3, y + art.height + 2), fill="#cdbd9c")
    im.paste(art, (x, y))
    p = f"{OUT}/framed-{scene}.png"
    im.save(p)
    return p


def book(i, cloth, title, scene):
    W, H = 60, 84
    im = Image.new("RGB", (W, H), cloth)
    art = Image.open(f"{REPO}/public/studio/scene-{scene}.png").convert("RGB").resize((78, 42), Image.NEAREST)
    im.paste(art.crop((9, 0, 69, 42)), (0, H - 42))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 11)
    d.rectangle((5, 5, W - 6, 5), fill="#e9b872")
    for k, line in enumerate(title):
        d.text((5, 7 + k * 10), line, "#fff2dc", font=f)
    p = f"{OUT}/book{i}.png"
    im.resize((W * 8, H * 8), Image.NEAREST).save(p)
    return p


def tag(name):
    """a round name tag, engraved"""
    im = Image.new("RGB", (256, 256), "#d99a7c")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 200 * 6 // 18)
    w = d.textlength(name, font=f)
    d.text((128 - w / 2 + 2, 100), name, "#f3c4ab", font=f)
    d.text((128 - w / 2, 98), name, "#5a2f22", font=f)
    p = f"{CACHE}/art/tag.png"
    im.save(p)
    return p


SIGNS = {
    "blog": """
................
................
.XXXXXX..XXXXXX.
.X....XXXX....X.
.X.oo..XX..oo.X.
.X.....XX.....X.
.X.ooo.XX.ooo.X.
.X.....XX.....X.
.X.oo..XX..oo.X.
.X.....XX.....X.
.X....XXXX....X.
.XXXXXXXXXXXXXX.
.......XX.......
................
................
................""",
    "work": """
................
....XX..........
....XXX.........
....XoXX........
....XooXX.......
....XoooXX......
....XooooXX.....
....XoooooXX....
....XooooooXX...
....XoooXXXXXX..
....XoXooX......
....XXXXooX.....
....XX..XooX....
.........XX.....
................
................""",
    "contact": """
................
................
................
.XXXXXXXXXXXXXX.
.XoX........XoX.
.X.oX......Xo.X.
.X..oX....Xo..X.
.X...oX..Xo...X.
.X....oXXo....X.
.X.....oo.....X.
.X............X.
.X............X.
.XXXXXXXXXXXXXX.
................
................
................""",
    "now": """
................
......XXXXXXXX..
......XXXXXXXX..
......X......X..
......X......X..
......X......X..
......X......X..
......X......X..
......X......X..
...XXXX...XXXX..
..XoooX..XoooX..
..XoooX..XoooX..
..XXXXX..XXXXX..
................
................
................""",
    "atlas": """
................
.....XXXXXX.....
...XXoo...oXX...
..Xooo....ooX...
..Xoooo..oooXX..
.X.ooo....ooo.X.
.X..o.....ooo.X.
.X..oo.....oo.X.
.X..ooo.......X.
.X..ooo...oo..X.
..X..oo...oo.X..
..X..o.......X..
...XX......XX...
.....XXXXXX.....
................
................""",
}


NAMES = {"blog": "Blog", "work": "Projects", "contact": "Mail", "now": "Now", "atlas": "Atlas"}


def sign(name):
    """a small pixel drawing for a luggage tag, the name under it; the page prints it again in the visitor's language"""
    im = Image.new("RGB", (160, 200), "#f6e7c6")
    for y, row in enumerate(SIGNS[name].strip().split("\n")):
        for x, c in enumerate(row[:16]):
            if c != ".":
                im.paste((43, 31, 45) if c == "X" else (239, 106, 76), (24 + x * 7, 14 + y * 7, 31 + x * 7, 21 + y * 7))
    d = ImageDraw.Draw(im)
    size = min(56, int(56 * 146 / ImageFont.truetype(FONT, 56).getlength(NAMES[name])))
    f = ImageFont.truetype(FONT, size)
    d.text((80 - d.textlength(NAMES[name], font=f) / 2, 162 - size / 2), NAMES[name], "#2b1f2d", font=f)
    p = f"{OUT}/sign{name}.png"
    im.save(p)
    return p


def keys():
    """the faces of the typewriter's keys, bottom row first in the texture's v"""
    C = 96
    im = Image.new("RGB", (11 * C, 4 * C), "#f4ead3")
    d = ImageDraw.Draw(im)
    # the face it types with, so Z, 2, S and 5 are told apart
    f = ImageFont.truetype(f"{REPO}/src/assets/fonts/type-bold.woff2", 76)
    for j, row in enumerate(("⇧WXCVBN,;:!", "QSDFGHJKLM%", "AZERTYUIOP^", "1234567890")):
        for i, ch in enumerate(row):
            x, y = i * C, (3 - j) * C
            if ch == "⇧":
                d.rectangle((x, y, x + C, y + C), fill="#e0a02f")
                d.polygon([(x + 48, y + 24), (x + 72, y + 52), (x + 24, y + 52)], fill="#2b1f2d")
                d.rectangle((x + 40, y + 52, x + 56, y + 70), fill="#2b1f2d")
                continue
            l, t, r, b = d.textbbox((0, 0), ch, font=f, stroke_width=1)
            d.text((x + C / 2 - (l + r) / 2, y + C / 2 - (t + b) / 2), ch, "#2b1f2d", font=f, stroke_width=1, stroke_fill="#2b1f2d")
    p = f"{OUT}/keys.png"
    im.save(p)
    return p


def globe():
    """the world in few colours on a coarse grid, so it stays crisp up close and belongs with the view, the rug and the dog"""
    W, H = 720, 360
    im = np.asarray(Image.open(f"{REPO}/public/studio/earth.webp").convert("RGB").resize((W, H), Image.BOX), np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    sea = (b > r * 1.18) & (b > g * 1.04)
    # drop specks of either kind
    k = sum(np.roll(np.roll(sea, y, 0), x, 1).astype(int) for x in (-1, 0, 1) for y in (-1, 0, 1))
    sea = np.where(k >= 7, True, np.where(k <= 2, False, sea))
    hexes = lambda *h: np.array([[int(c[i : i + 2], 16) for i in (0, 2, 4)] for c in h], np.float32)
    out = np.zeros_like(im)
    bayer = np.tile(np.array([[0, 2], [3, 1]]) / 4 - 0.375, (H // 2, W // 2))
    d = np.where(sea, 9, 0)
    for step in range(1, 9):
        land = d < step
        grow = land | np.roll(land, 1, 0) | np.roll(land, -1, 0) | np.roll(land, 1, 1) | np.roll(land, -1, 1)
        d = np.where(grow & (d > step), step, d)
    blues = hexes("9fd0d6", "6fb3c9", "4f97ba", "3f82ab")
    deep = np.clip((r + g + b) / 3, 90, 170)
    q = np.clip(np.where(d <= 1, 0, np.where(d <= 3, 1, 2 + (deep < 128 + bayer * 26))), 0, 3).astype(int)
    out[:] = blues[q]
    lands = hexes("7fa65a", "a9bd68", "d7c27a", "e3b87a", "c89a62", "f3ecdc")
    lum = (r + g + b) / 3 + bayer * 22
    green = (g - r) + bayer * 10
    pick = np.where(lum > 222, 5, np.where(green > 14, 0, np.where(green > 2, 1, np.where(r - b > 78, 3, np.where(lum < 150, 4, 2)))))
    out[~sea] = lands[pick[~sea]]
    # a darker line where the land meets the sea to the south, like relief printing
    edge = ~sea & np.roll(sea, -1, 0)
    out[edge] *= 0.72
    p = f"{OUT}/globe.png"
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(p)
    return p


def duck(folder):
    """the rubber duck's own texture is an old, dull one: back to the yellow of the shop"""
    from PIL import Image
    import numpy as np
    a = np.asarray(Image.open(f"{folder}/rubber_duck_toy_diff_1k.jpg").convert("RGB"), np.float32) / 255
    red, green = a[..., :1], a[..., 1:2]
    beak = np.clip((0.36 - green) / 0.12, 0, 1) * (red > 0.5)
    ink = np.clip((0.35 - red) / 0.15, 0, 1)
    out = np.array([1.0, 0.92, 0.10]) * (1 - beak) + np.array([1.0, 0.42, 0.05]) * beak
    out = out * (1 - ink) + a * ink
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f"{folder}/shop_diff.png")
    Image.new("RGB", (64, 64), (255, 46, 0)).save(f"{folder}/shop_arm.png")
    return f"{folder}/shop_diff.png", f"{folder}/shop_arm.png"
