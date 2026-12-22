"""Pictures the room needs: the neon's letters, the rug, the screen, the airmail paper. All on a pixel grid."""
import os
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
    W, H = 92, 116
    im = Image.new("RGB", (W, H), "#fbf3df")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 11)
    for i, line in enumerate(["Dear Elliot,", "", "I like your", "room."]):
        d.text((9, 8 + i * 12), line, "#33203a", font=f)
    p = f"{OUT}/letter.png"
    im.resize((W * 6, H * 6), Image.NEAREST).save(p)
    return p


def sleeve():
    W = 48
    im = Image.new("RGB", (W, W), "#1f3d5c")
    d = ImageDraw.Draw(im)
    for i, c in enumerate(["#2b4a72", "#6a4a80", "#b4567a", "#ef7a5a", "#ffb26a"]):
        d.rectangle((0, i * 6, W, i * 6 + 6), fill=c)
    d.ellipse((14, 13, 34, 33), fill="#ffe6a8")
    d.rectangle((0, 30, W, W), fill="#1d2440")
    for y, w in ((32, 14), (35, 10), (38, 12), (41, 6)):
        d.line((24 - w // 2, y, 24 + w // 2, y), fill="#ffb26a")
    p = f"{OUT}/sleeve.png"
    im.resize((W * 10, W * 10), Image.NEAREST).save(p)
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
