import { AddEquation, CustomBlending, Mesh, OneFactor, PlaneGeometry, ShaderMaterial, ZeroFactor } from "three";

/** the middle of the desk lamp's opening, in the room (scripts/room: desk_lamp_arm_01) */
const RIM = [1.69, 1.312, 0.07] as const;
const SIZE = 0.72;

/**
 * What one sees of the desk lamp being on: its bulb is up inside the shade,
 * so it's the light coming out from under it. The shade itself, in front,
 * covers the upper half. Not a light: the desk's own is in the pictures.
 */
export function spill() {
  const m = new Mesh(
    new PlaneGeometry(SIZE, SIZE),
    new ShaderMaterial({
      uniforms: { uOn: { value: 0 } },
      transparent: true,
      depthWrite: false,
      // (what the picture's alpha says is the Terminal's business)
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
      vertexShader: "varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 vAt; uniform float uOn;
        void main(){
          float d = length(vAt);
          float down = max(-vAt.y, 0.);
          // a cone as wide as the shade, softer the further it goes
          float cone = smoothstep(.02, -.01, vAt.y)*(1. - smoothstep(.045 + down*.35, .085 + down*1.15, abs(vAt.x)));
          float edge = smoothstep(${(SIZE / 2).toFixed(2)}, ${(SIZE / 4).toFixed(2)}, d);
          vec3 c = vec3(1., .56, .24)*cone*exp(-d*7.5)*.62 + vec3(1., .7, .4)*exp(-d*d*900.)*1.9 + vec3(1., .45, .16)*exp(-d*13.)*.2;
          gl_FragColor = vec4(c*edge*uOn, 0.);
        }`,
    })
  );
  m.position.set(...RIM);
  m.renderOrder = 4;
  m.name = "spill";
  return m;
}
