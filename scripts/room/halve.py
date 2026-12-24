"""Half-size copies of the room's big pictures, for phones (public/room/t-*-s.webp, and the view, g-*-s.webp).

Anything with lettering or pixels keeps its size. Also writes the list the
site goes by, src/components/room/halved.ts. pack.py runs this at the end.
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOM = os.path.join(HERE, "../../public/room")
SHARP = ("keys", "sign", "lp", "cover", "label", "letter", "screen", "scene", "framed", "fuji", "rug", "earth", "ground", "world")


def run():
    done = []
    for f in sorted(os.listdir(ROOM)):
        name = f[:-5]
        if not f.startswith(("t-", "g-")) or not f.endswith(".webp") or name.endswith("-s") or name[2:].startswith(SHARP):
            continue
        im = Image.open(os.path.join(ROOM, f))
        if max(im.size) < 768:
            continue
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") and "A" in im.getbands() else "RGB")
        im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(os.path.join(ROOM, f"{name}-s.webp"), quality=84, method=6)
        done.append(name)
    with open(os.path.join(HERE, "../../src/components/room/halved.ts"), "w") as out:
        out.write("/** the room's pictures that have a half-size copy; written by scripts/room/halve.py */\nexport const HALVED = new Set(" + str(done).replace("'", '"') + ");\n")
    return done


if __name__ == "__main__":
    print(len(run()), "halved")
