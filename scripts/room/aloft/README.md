# Lost in the clouds

The scene of a wrong address: `src/components/apps/notfound/aloft.ts`.

- `clouds.py out-dir`: two banks of evening clouds (`cloud-a.png`, `cloud-b.png`) that join up with themselves. Only numpy and Pillow, about a minute.
- `house.py out.png`: the house with one lit window. Needs Blender's Python package (`bpy`). It prints where the lit window is on the picture: `LIT` in `aloft.ts`.
- Both go to `public/room/` as webp: `aloft-a`, `aloft-b` (quality 78), `aloft-house` (quality 82).
- `node scripts/room/stills.mjs <site> 404` then photographs the whole scene for the first paint: `aloft-wide`, `aloft-tall`.

The rug is the room's picture (`t-rug.webp`) and Poupie the room's model (`dog.bin`).
