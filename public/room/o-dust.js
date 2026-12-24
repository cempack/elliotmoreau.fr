(()=>{let e={w:2064,h:960,lens:[1.3508,2.90421,0,-.1],view:[.99995,-.00112,.01006,0,0,.99385,.1107,0,-.01013,-.1107,.9938,0,-.02,-.83481,-8.04246,1]},t={w:760,h:1810,lens:[5.83333,2.44936,0,-.06],view:[.95741,.01446,-.28838,0,0,.99874,.05009,0,.28874,-.04795,.95621,0,-1.86694,-1.19673,-6.08481,1]},i=`#version 300 es
precision highp float;
precision highp int;
uniform vec4 uLens;      // the home camera's projection
uniform mat4 uView;      // and where it stands
uniform vec3 uOff;       // how far the eye is from it, in its own directions
uniform vec4 uFit;       // photo to canvas: scale, offset (in clip space)
uniform vec3 uSun, uWarm;
uniform float uT, uQ, uPx, uIn;
uniform vec2 uSize;      // the photo, in canvas pixels
uniform sampler2D uMap, uPhoto;
uniform bool uKnown;
const vec4 WIN = vec4(-.98, .315, .2, 2.41);
float ss(float a, float b, float v){ v = clamp((v - a)/(b - a), 0., 1.); return v*v*(3. - 2.*v); }
/** is this place in the beam: back along the light to the window */
float beam(vec3 p){
  vec2 q = p.xy - uSun.xy*(p.z/uSun.z);
  float s = .035 + p.z*.02;
  vec2 a = smoothstep(WIN.xz - s, WIN.xz + s, q)*(1. - smoothstep(WIN.yw - s, WIN.yw + s, q));
  float bar = 1. - .6*exp(-pow((q.x + .33)/(.035 + p.z*.012), 2.)) - .4*exp(-pow((q.y - .98)/(.03 + p.z*.012), 2.));
  return a.x*a.y*max(bar, 0.)*step(0., p.z);
}
vec4 place(vec3 v){ vec4 c = vec4(uLens.x*v.x + uLens.z*v.z, uLens.y*v.y + uLens.w*v.z, 0., -v.z); c.xy = c.xy*uFit.xy + uFit.zw*c.w; c.z = c.w*(1. - 1.2/c.w); return c; }
vec3 world(vec3 v){ return transpose(mat3(uView))*(v - uView[3].xyz); }
`,o=`${i}
uniform ivec2 uGrid;
uniform bool uAir;       // the grains in the air, or those that have settled
uniform float uShare;    // of the grains that only float: how many are drawn
uniform vec4 uRoom;      // where they float: x from, x to, z to, how many of them in the beam
out vec3 vCol; out vec2 vUv; out vec3 vLook;
uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 drift(vec3 p, float t){ return vec3(sin(1.7*p.y + t*.5) + .6*sin(3.9*p.z - t*.37), .7*sin(2.*p.z + t*.31 + 2.) + .5*sin(3.6*p.x + t*.44), sin(1.7*p.x + t*.41 + 4.) + .6*sin(3.2*p.y - t*.29)); }
void main(){
  gl_Position = vec4(9., 9., 9., 1.); gl_PointSize = 1.; vCol = vec3(0.); vUv = vec2(0.); vLook = vec3(0.);
  ivec2 at = ivec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x);
  vec3 h = vec3(pcg(uvec3(gl_VertexID, 7, 31)))/4294967295., k = vec3(pcg(uvec3(gl_VertexID, 91, 3)))/4294967295.;
  vec2 uv = (vec2(at) + .5)/vec2(uGrid);
  vec4 m = uKnown ? texelFetch(uMap, at, 0) : vec4(0.);
  bool has = m.r > 0.;
  // called when its object is, a few grains late
  float e = has ? ss(0., .06, uQ*1.1 - m.g*.96 - min(-log(h.x + 1e-4)*.007, .035)) : 0.;
  if (uAir ? (e > .97 || (e <= 0. && k.z > uShare)) : e < .5) return;
  float d = 1./(.1 + (m.r*255. - 1.)/254.*(1./1.2 - .1));
  vec2 n = vec2(uv.x*2. - 1., 1. - uv.y*2.);
  vec3 home = has ? world(vec3((n.x + uLens.z)*d/uLens.x, (n.y + uLens.w)*d/uLens.y, -d)) : vec3(0.);
  vec3 p = home;
  if (e < 1.) {
    vec3 free;
    if (k.x < uRoom.w) { vec2 w = mix(WIN.xz, WIN.yw, h.yz); float far = pow(k.y, .8)*w.y/uSun.y; free = vec3(w, 0.) - uSun*far; }
    else free = vec3(mix(uRoom.x, uRoom.y, h.y), 2.9*h.z, uRoom.z*k.y);
    free += drift(free, uT)*.13;
    free.y -= mod(uT*.012*(1. + k.z), .3);
    p = mix(free, home, e) + drift(home*1.6 + h, uT*1.5)*sin(e*3.1416)*.1;
  }
  vec3 v = (uView*vec4(p, 1.)).xyz - uOff;
  if (v.z > -.4) return;
  gl_Position = place(v);
  vUv = uv;
  vec3 photo = has ? textureLod(uPhoto, uv, 0.).rgb : vec3(0.);
  if (uAir) {
    float big = pow(k.y, 14.);
    float lit = beam(p), tw = .6 + .4*sin(uT*(1.5 + 4.*h.y) + h.z*40.);
    float s = (1. + big*7./max(-v.z, .8))*uPx;
    float on = (lit*(e > 0. ? .7 : 1.) + .035 + .3*sin(e*3.1416))*(1. - ss(.6, .97, e))*tw*pow(2.6/-v.z, .8);
    vCol = mix(uWarm, photo*1.5 + .08, ss(.12, .6, e))*on*(.34 + big*.35)*uIn;
    gl_PointSize = max(s, 1.);
    vLook = vec3(0., 1., 0.);
  } else {
    // a settled grain is a piece of the photo; it grows until it touches the next
    vec2 cell = uSize/vec2(uGrid);
    float s = max(cell.x, cell.y)*mix(.35, 1.45, ss(.5, 1., e))*(1. + min(length(uOff)*1.1, .8)*ss(.8, 1., e));
    gl_PointSize = s;
    vLook = vec3(s/uSize.x, e, s/uSize.y);
  }
}`,a=`${i}
uniform bool uAir;
in vec3 vCol; in vec2 vUv; in vec3 vLook; out vec4 o;
void main(){
  vec2 c = gl_PointCoord - .5;
  if (uAir) { float r = length(c); o = vec4(vCol*(1. - smoothstep(.2, .5, r)), 0.); return; }
  if (vLook.y < .99 && dot(c, c) > .25) discard;
  o = vec4(texture(uPhoto, vUv + c*vLook.xz).rgb*mix(.72, 1., ss(.5, 1., vLook.y)), 1.);
}`,r=`#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), .9999, 1.); }`,s=`${i}
uniform vec2 uRes; uniform bool uFog; uniform vec3 uDark, uSky, uLow; uniform float uHas;
out vec4 o;
float noise(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec2 n = (gl_FragCoord.xy/uRes*2. - 1. - uFit.zw)/uFit.xy;
  vec3 dir = transpose(mat3(uView))*normalize(vec3((n.x + uLens.z)/uLens.x, (n.y + uLens.w)/uLens.y, -1.));
  vec3 eye = world(uOff);
  // the box of the room: back, floor, ceiling, sides
  vec3 to = (mix(vec3(-3., 0., 0.), vec3(3., 3.1, 9.), step(0., dir)) - eye)/dir;
  float far = min(min(to.x, to.y), to.z);
  vec3 hit = eye + dir*far;
  float left = 1. - ss(.55, .95, uQ);
  if (uFog) {
    float sum = 0., st = far/20., j = noise(gl_FragCoord.xy);
    for (int i = 0; i < 20; i++) { vec3 p = eye + dir*(float(i) + j)*st; sum += beam(p)*exp(-p.z*.16)*(.75 + .25*sin(p.x*3. + p.y*2.3 - uT*.35 + sin(p.z*2.1 + uT*.2))); }
    o = vec4(uWarm*sum*st*.115*uIn*left, 0.);
    return;
  }
  bool back = to.z <= to.x && to.z <= to.y;
  vec2 mid = vec2((WIN.x + WIN.y)*.5, (WIN.z + WIN.w)*.5), size = vec2(WIN.y - WIN.x, WIN.w - WIN.z)*.5;
  vec2 q = abs(hit.xy - mid) - size;
  float away = length(vec3(max(q, 0.), hit.z*.75));
  // a dark that has a shape: the walls near the window catch a little, the floor a little more
  float facing = back ? .5 : to.y < to.x ? (dir.y < 0. ? 1.25 : .55) : .8;
  vec3 c = uDark*(.45 + .5*exp(-away*.55)) + uSky*facing*exp(-away*1.15)*.13*uIn;
  if (dir.y < 0. && !back && to.y < to.x) c += uWarm*beam(vec3(hit.x, .001, hit.z))*.36*exp(-hit.z*.1)*uIn;
  if (back) {
    float in_ = 1. - smoothstep(-.012, .012, max(q.x, q.y));
    if (in_ > 0.) {
      vec4 h = uView*vec4(hit, 1.);
      vec2 uv = vec2(uLens.x*h.x + uLens.z*h.z, uLens.y*h.y + uLens.w*h.z)/-h.z*.5 + .5; uv.y = 1. - uv.y;
      vec3 sky = mix(uLow, uSky, ss(.9, 2.3, hit.y));
      float rail = max(smoothstep(.02, .0, abs(hit.y - .98)), 0.);
      sky *= 1. - .85*rail;
      vec3 ph = texture(uPhoto, uv).rgb*(uKnown && texture(uMap, uv).r > .002 ? .10 : 1.);
      sky = mix(sky, ph, uHas);
      float burn = 1.45 - .45*ss(.1, .8, uQ);
      sky = 1. - pow(max(1. - sky, 0.), vec3(burn));
      c = mix(c, sky, in_*uIn);
    } else c += uSky*exp(-length(max(q, 0.))*5.)*.16*uIn*left;
  }
  c += (noise(gl_FragCoord.xy) - .5)/160.;
  o = vec4(c, 1.);
}`,n=`#version 300 es
precision highp float; uniform sampler2D uSoft; uniform vec2 uRes; out vec4 o; void main(){ o = vec4(texture(uSoft, gl_FragCoord.xy/uRes).rgb, 0.); }`,h=`#version 300 es
precision highp float; uniform float uK; out vec4 o; void main(){ o = vec4(0., 0., 0., uK); }`,u={day:{warm:[1,.8,.54],dark:[.052,.066,.108],sky:[.5,.74,.93],low:[.98,.9,.78],sun:[.37,.345,-.878]},dusk:{warm:[1,.55,.3],dark:[.075,.05,.09],sky:[.55,.42,.62],low:[1,.62,.4],sun:[.44,.25,-.86]},night:{warm:[.5,.64,1],dark:[.03,.036,.085],sky:[.05,.08,.22],low:[.12,.17,.36],sun:[.28,.4,-.87]}},f=e=>(e=Math.min(1,Math.max(0,e)))*e*(3-2*e);class l{constructor(i,f){let l=this.gl=i.getContext("webgl2",{alpha:!0,antialias:!1,depth:!0,premultipliedAlpha:!0,powerPreference:"high-performance"});if(!l)throw Error("no webgl2");this.canvas=i,this.quick=!!f.quick,this.look=u["dawn"===f.sky?"dusk":f.sky]??u.day,this.load=0,this.ready=!1,this.q=0,this.pace=0,this.t=0,this.has=0,this.end=-1,this.sharp=1,this.slow=0,this.half=!1,this.shape=f.w/f.h<1.15?t:e,this.points=this.program(o,a),this.air=this.program(r,s),this.spread=this.program(r,n),this.last=this.program(r,h),this.fine=!!l.getExtension("EXT_color_buffer_float")||!!l.getExtension("EXT_color_buffer_half_float"),l.getExtension("OES_texture_half_float_linear"),l.bindVertexArray(l.createVertexArray()),this.size(f.w,f.h,f.ratio)}program(e,t){let{gl:i}=this,o=i.createProgram();for(let[a,r]of[[i.VERTEX_SHADER,e],[i.FRAGMENT_SHADER,t]]){let e=i.createShader(a);i.shaderSource(e,r),i.compileShader(e),i.attachShader(o,e)}if(i.linkProgram(o),!i.getProgramParameter(o,i.LINK_STATUS))throw Error(i.getProgramInfoLog(o)||i.getAttachedShaders(o).map(e=>i.getShaderInfoLog(e)).join());let a={};for(let e=i.getProgramParameter(o,i.ACTIVE_UNIFORMS);e--;){let{name:t}=i.getActiveUniform(o,e);a[t]=i.getUniformLocation(o,t)}return{p:o,at:a}}texture(e,t,i){let{gl:o}=this;for(let i of(o.activeTexture(o.TEXTURE0+e),o.bindTexture(o.TEXTURE_2D,o.createTexture()),o.texImage2D(o.TEXTURE_2D,0,o.RGBA,o.RGBA,o.UNSIGNED_BYTE,t),[o.TEXTURE_WRAP_S,o.TEXTURE_WRAP_T]))o.texParameteri(o.TEXTURE_2D,i,o.CLAMP_TO_EDGE);o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,i?o.NEAREST:o.LINEAR),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,i?o.NEAREST:o.LINEAR)}give(e,t){this.texture(0,e,!0),this.texture(1,t,!1),this.grid=[e.width,e.height],e.close?.(),t.close?.()}size(e,i,o){[this.w,this.h,this.ratio]=[e,i,o];let a=Math.min(o,Math.sqrt(17e5/(e*i)))*this.sharp;this.canvas.width=Math.round(e*a),this.canvas.height=Math.round(i*a),this.px=a,this.soften();let r=this.shape,s=r===t&&e/i<.514?e/r.w:Math.max(e/r.w,i/r.h);this.fit=[r.w*s/e,r.h*s/i,0,0],this.photo=[r.w*s*a,r.h*s*a]}soften(){let{gl:e}=this,[t,i]=this.soft=[Math.ceil(this.canvas.width/4),Math.ceil(this.canvas.height/4)];for(let o of(this.haze??=e.createTexture(),this.into??=e.createFramebuffer(),e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,this.haze),this.fine?e.texImage2D(e.TEXTURE_2D,0,e.RGBA16F,t,i,0,e.RGBA,e.HALF_FLOAT,null):e.texImage2D(e.TEXTURE_2D,0,e.RGBA,t,i,0,e.RGBA,e.UNSIGNED_BYTE,null),[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T]))e.texParameteri(e.TEXTURE_2D,o,e.CLAMP_TO_EDGE);for(let t of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_2D,t,e.LINEAR);e.bindFramebuffer(e.FRAMEBUFFER,this.into),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,this.haze,0),e.bindFramebuffer(e.FRAMEBUFFER,null)}get near(){return this.ready||this.load>=.999}follow(e){let t=!!this.grid,i=this.near?1:t?.97*this.load:0,o=Math.max(0,i-this.q),a=t?Math.min(this.quick?.62:.44,o*(this.near?4:1.6)+.1*!!this.near):0;this.pace+=(a-this.pace)*(1-Math.exp(-e*(a>this.pace?6:3)));let r=t&&!this.near?.006*Math.max(0,1-Math.max(0,this.q-i)/.03):0;this.q=Math.min(1,this.q+Math.max(this.pace,r)*e),t&&(this.has=Math.min(1,this.has+e/.5))}keepUp(e){this.slow+=(e-this.slow)*.12,this.t<.5||this.slow<.024||this.half||(this.sharp>.6?(this.sharp*=.75,this.size(this.w,this.h,this.ratio)):this.half=!0,this.slow=.012)}use({p:e,at:i}){let{gl:o,shape:a,look:r,q:s,t:n}=this;o.useProgram(e);let h=a===t,u=1-f(s/.96),l=(e,t,...a)=>i[e]&&o[t](i[e],...a);l("uLens","uniform4fv",a.lens),l("uView","uniformMatrix4fv",!1,a.view),l("uOff","uniform3f",u*((h?.02:.24)+(h?.03:.08)*Math.sin(.23*n)),u*(.08+.04*Math.sin(.31*n)),-u*(h?.4:.75)),l("uFit","uniform4fv",this.fit);let v=h?[-.62,.36,-.7]:r.sun,c=Math.hypot(...v);return l("uSun","uniform3f",...v.map(e=>e/c)),l("uWarm","uniform3fv",r.warm),l("uDark","uniform3fv",r.dark),l("uSky","uniform3fv",r.sky),l("uLow","uniform3fv",r.low),l("uT","uniform1f",n),l("uQ","uniform1f",s),l("uPx","uniform1f",this.px),l("uIn","uniform1f",f(n/.8)),l("uHas","uniform1f",this.has),l("uSize","uniform2fv",this.photo),l("uRes","uniform2f",this.canvas.width,this.canvas.height),l("uMap","uniform1i",0),l("uPhoto","uniform1i",1),l("uSoft","uniform1i",2),l("uKnown","uniform1i",+!!this.grid),l("uGrid","uniform2iv",this.grid??[700,500]),l("uShare","uniform1f",(h?.2:.3)*this.sharp),l("uRoom","uniform4fv",h?[-.6,3,5.2,.7]:[-3,3,6.4,.6]),l}frame(e){this.t+=e,this.follow(e),this.keepUp(e);let{gl:t}=this,i=this.grid?this.grid[0]*this.grid[1]:35e4;if(t.viewport(0,0,this.canvas.width,this.canvas.height),t.disable(t.BLEND),t.enable(t.DEPTH_TEST),t.depthFunc(t.LEQUAL),t.depthMask(!0),t.clear(t.DEPTH_BUFFER_BIT),this.use(this.air)("uFog","uniform1i",0),t.drawArrays(t.TRIANGLES,0,3),this.grid&&(this.use(this.points)("uAir","uniform1i",0),t.drawArrays(t.POINTS,0,i)),t.depthMask(!1),t.enable(t.BLEND),t.blendFunc(t.ONE,t.ONE),this.q<.999&&(this.use(this.points)("uAir","uniform1i",1),t.drawArrays(t.POINTS,0,i)),t.disable(t.DEPTH_TEST),this.q<.95){let e=this.use(this.air);e("uFog","uniform1i",1),e("uRes","uniform2f",...this.soft),t.disable(t.BLEND),t.bindFramebuffer(t.FRAMEBUFFER,this.into),t.viewport(0,0,...this.soft),t.drawArrays(t.TRIANGLES,0,3),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,this.canvas.width,this.canvas.height),t.enable(t.BLEND),this.use(this.spread),t.drawArrays(t.TRIANGLES,0,3)}if(this.ready&&this.end<0&&(this.q>.985||!this.grid)&&(this.end=this.t),this.end<0)return!0;let o=f((this.t-this.end)/.55);return t.blendFunc(t.ZERO,t.ONE_MINUS_SRC_ALPHA),this.use(this.last)("uK","uniform1f",o),t.drawArrays(t.TRIANGLES,0,3),o<1}}function v(e,t,i){let o;try{o=new l(e,t)}catch(e){return console.warn("No opening:",e),i("lost"),()=>{}}let a="function"==typeof requestAnimationFrame?requestAnimationFrame:e=>setTimeout(()=>e(performance.now()),16),r=0,s=!0,n=!1,h=!1,u=e=>{if(h)return;if(r&&e-r<(o.half?30:14))return void a(u);let t=r?Math.min(o.ready?.25:.12,(e-r)/1e3):0;r=e;let f=o.frame(t);if(s&&i("first"),s=!1,o.end>=0&&!n&&i("landing"),n=o.end>=0,!f)return i("done");a(u)};a(u);let f={premultiplyAlpha:"none",colorSpaceConversion:"none"},v=async e=>createImageBitmap(await (await fetch(e)).blob(),f);return Promise.all([v(t.map),v(t.photo)]).then(e=>h||o.give(...e),()=>{}),e=>{e.stop&&(h=!0),null!=e.load&&(o.load=Math.max(o.load,e.load)),e.ready&&(o.ready=!0),e.w&&o.size(e.w,e.h,e.ratio)}}if("u"<typeof document){let e=null;self.onmessage=t=>e?e(t.data):e=v(t.data.canvas,t.data,e=>self.postMessage(e))}else self.emOpening=v})();