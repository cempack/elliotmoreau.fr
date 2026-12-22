import type { Matrix4, Mesh, PerspectiveCamera, Quaternion, Scene, Texture, Vector3, WebGLRenderer } from "three";
import type { RoomFile } from "./load";
import type { Shared } from "./surface";

/**
 * Something in the room with a life of its own: built by the app it belongs
 * to, the first time that app opens (`room.fix`), and kept from then on.
 *
 * The room only draws when something moves. `frame` says whether this did;
 * after a change that comes from outside a frame, call `host.redraw()`.
 */
export type Fixture = { frame(now: number, dt: number): boolean; dispose(): void };

/** a part of the model that turns about its own pivot; call `apply` after a change */
export type Loose = { readonly pivot: Matrix4; readonly turn: Quaternion; readonly shift: Vector3; readonly scale: Vector3; apply(): void };

/** what the room lends to whoever builds something in it */
export type Host = {
  readonly scene: Scene;
  readonly gl: WebGLRenderer;
  readonly camera: PerspectiveCamera;
  readonly file: RoomFile;
  readonly shared: Shared;
  /** the light on the walls, floor and other big surfaces, for a `lightMap` */
  readonly light: Texture;
  /** the visitor asked for less movement: go straight to the end of every move */
  readonly calm: boolean;
  /** a phone: fewer triangles, smaller pictures */
  readonly small: boolean;
  part(node: string): Mesh[];
  joint(node: string): Loose | undefined;
  redraw(): void;
};
