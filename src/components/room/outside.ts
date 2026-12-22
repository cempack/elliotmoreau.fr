import { CanvasTexture, LinearMipmapLinearFilter, ClampToEdgeWrapping, MirroredRepeatWrapping, NearestFilter, SRGBColorSpace } from "three";
import { buildCity } from "../os/wallpaper/city";
import { lampsAt, relight } from "../os/wallpaper/light";

/** The view from the window: the pixel Garonne, painted for the real hour, in pixels big enough to be meant. */
const W = 432;
const H = 270;

export class Outside {
  private readonly city = buildCity(W, H);
  private readonly canvas = document.createElement("canvas");
  private readonly img = new ImageData(W, H);
  private readonly out = new Uint32Array(this.img.data.buffer);
  readonly texture: CanvasTexture;
  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    const t = (this.texture = new CanvasTexture(this.canvas));
    t.colorSpace = SRGBColorSpace;
    // the room only shows a slice of the city: past its edges it carries on, mirrored
    t.wrapS = ClampToEdgeWrapping;
    t.wrapT = MirroredRepeatWrapping;
    t.magFilter = NearestFilter;
    t.minFilter = LinearMipmapLinearFilter;
  }
  paint(ms: number) {
    relight(this.city, { ms, lamps: lampsAt(ms, this.city) }, this.out);
    this.canvas.getContext("2d")!.putImageData(this.img, 0, 0);
    this.texture.needsUpdate = true;
  }
}
