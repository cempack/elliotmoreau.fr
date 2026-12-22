"""Downloads the room's CC0 materials and props from Poly Haven into cache/ (not committed)."""
import concurrent.futures as cf, json, os, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache")
MATERIALS = ["herringbone_parquet", "medieval_red_brick", "large_red_bricks", "painted_plaster_wall", "oak_veneer_01", "rosewood_veneer1", "rough_linen", "velour_velvet", "ribbed_corduroy"]
PROPS = ["mid_century_lounge_chair", "desk_lamp_arm_01", "Camera_01", "potted_plant_02", "potted_plant_04", "throw_pillows_01", "croissant", "wicker_basket_01", "ceramic_vase_01", "portable_cassette_player", "vintage_video_camera", "rubber_duck_toy"]


def get(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(["curl", "-sf", "-m", "100", "-A", "asset-fetch/1.0", "-o", path, url], check=True)


def listing(name):
    return json.loads(subprocess.run(["curl", "-sf", "-m", "30", "-A", "asset-fetch/1.0", f"https://api.polyhaven.com/files/{name}"], check=True, capture_output=True).stdout)


jobs = []
for m in MATERIALS:
    f = listing(m)
    for kind in ("Diffuse", "nor_gl", "arm"):
        if kind in f:
            jobs.append((f[kind]["2k"]["jpg"]["url"], f"{ROOT}/{m}/{kind.lower()}.jpg"))
        else:
            print(m, "has no", kind, file=sys.stderr)
for p in PROPS:
    g = listing(p)["gltf"]["1k"]["gltf"]
    jobs.append((g["url"], f"{ROOT}/{p}/{p}.gltf"))
    for rel, inc in g["include"].items():
        jobs.append((inc["url"], f"{ROOT}/{p}/{rel}"))
with cf.ThreadPoolExecutor(10) as ex:
    list(ex.map(lambda j: get(*j), jobs))
print(len(jobs), "files")
