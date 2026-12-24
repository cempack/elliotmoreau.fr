import { CanvasTexture, LinearMipmapLinearFilter, ClampToEdgeWrapping, MirroredRepeatWrapping, NearestFilter, SRGBColorSpace } from "three";
import type { City } from "../os/wallpaper/city";
import { city } from "./load";
import { lampsAt, relight } from "../os/wallpaper/light";

/** The view from the window: the pixel Garonne, painted for the real hour, in pixels big enough to be meant. */
const W = 432;
const H = 270;

export class Outside {
  private readonly canvas = document.createElement("canvas");
  private readonly img = new ImageData(W, H);
  private readonly out = new Uint32Array(this.img.data.buffer);
  readonly texture: CanvasTexture;
  private constructor(private readonly city: City) {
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
  static async make() {
    return new Outside(await city(W, H));
  }
  paint(ms: number) {
    relight(this.city, { ms, lamps: lampsAt(ms, this.city) }, this.out);
    this.canvas.getContext("2d")!.putImageData(this.img, 0, 0);
    this.texture.needsUpdate = true;
  }
}
