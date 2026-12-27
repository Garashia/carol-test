// レイマーチングの本体。エンジンのカメラより前に、縮小した画面へ描き、それを全画面の板に貼る。
// 色と形は look.js、動きは systems.js が受け持つ。
import * as T from 'three';
import {shapes} from './look.js';

export const FOES = 9, SHOTS = 18;

const fragment = /* glsl */`
precision highp float;
uniform vec2 size;
uniform float lens, time, travel, pulse, hurt;
uniform int steps, folds;
uniform vec4 fold, drift;
uniform vec3 offset, ink, body, glow, foeColor, craftColor, boltColor, orbColor;
uniform vec4 craft;                       // 位置 xyz、傾き
uniform float craftOn;
uniform vec4 foes[${FOES}];               // 位置 xyz、半径 (0 なら無し)
uniform vec4 marks[${FOES}];              // 種類、位相、消えかけ 0..1、被弾の光
uniform vec4 shots[${SHOTS}];             // 位置 xyz、種類 (0 無し、1 自機の弾、2 敵の弾)
varying vec2 v;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
${shapes}
const float FAR = 46.;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float world(vec3 p, out float trap) { p.z -= travel; return scenery(p, trap); }
vec3 slope(vec3 p, float e) {
  float k; vec2 h = vec2(1., -1.) * e;
  return normalize(h.xyy * world(p + h.xyy, k) + h.yyx * world(p + h.yyx, k) + h.yxy * world(p + h.yxy, k) + h.xxx * world(p + h.xxx, k));
}
vec3 foeSlope(vec3 p, vec4 m) {
  vec2 h = vec2(1., -1.) * .01;
  return normalize(h.xyy * foeShape(p + h.xyy, m.x, m.y) + h.yyx * foeShape(p + h.yyx, m.x, m.y)
    + h.yxy * foeShape(p + h.yxy, m.x, m.y) + h.xxx * foeShape(p + h.xxx, m.x, m.y));
}
vec3 craftSlope(vec3 p) {
  vec2 h = vec2(1., -1.) * .01;
  return normalize(h.xyy * craftShape(p + h.xyy) + h.yyx * craftShape(p + h.yyx) + h.yxy * craftShape(p + h.yxy) + h.xxx * craftShape(p + h.xxx));
}
// 光線と点の、最も近い距離。
float miss(vec3 d, vec3 c, out float along) { along = dot(c, d); return length(c - d * along); }

void main() {
  vec2 uv = (v * 2. - 1.) * vec2(size.x / size.y, 1.);
  vec3 dir = normalize(vec3(uv * lens, -1.));
  float grain = hash(gl_FragCoord.xy + fract(time) * 61.);

  // 背景
  float t = 1.5 + grain * .25, trap = 9., halo = 0.;
  bool hit = false;
  for (int i = 0; i < 84; i++) {
    if (i >= steps) break;
    float near, d = world(dir * t, near);
    halo += exp(-d * 9.) * .05 * exp(-near * 5.);
    if (d < .0016 * t) { hit = true; trap = near; break; }
    t += d * .78;
    if (t > FAR) break;
  }
  vec3 air = ink * (.55 + .5 * exp(-3. * length(uv)));
  vec3 color = air;
  if (hit) {
    vec3 p = dir * t, n = slope(p, .0012 * t + .002);
    float face = max(dot(n, -dir), 0.);
    float key = max(dot(n, normalize(vec3(-.6, .75, .35))), 0.);
    float edge = pow(1. - face, 3.);
    float line = exp(-trap * 26.);
    color = ink * .6 + body * (.10 + .55 * key + .18 * face) + glow * (edge * .28 + line * (.55 + .5 * pulse));
    color = mix(air, color, exp(-t * t * .0017));
  } else t = FAR;
  color += glow * min(halo, .9) * (.30 + .35 * pulse);

  // 敵。光線が包む球を通るときだけ、その中を細かく進む。
  for (int i = 0; i < ${FOES}; i++) {
    vec4 f = foes[i], m = marks[i];
    if (f.w <= 0.) continue;
    float along, off = miss(dir, f.xyz, along), size = f.w * (1. + m.z * 1.8);
    if (along <= 0. || along - size > t) continue;
    float live = 1. - m.z;
    // 背景に埋もれないよう、輪郭の外に淡い光を付ける。
    color += foeColor * exp(-max(off - size * .82, 0.) * 5. / f.w) * (.10 + .22 * m.w) * live;
    if (off >= size) continue;
    float h = sqrt(size * size - off * off), s = along - h, end = along + h, d = 1.;
    for (int k = 0; k < 26; k++) {
      d = foeShape((dir * s - f.xyz) / size, m.x, m.y) * size;
      if (d < .006 || s > end) break;
      s += d * .85;
    }
    if (d < .006 && s < t) {
      vec3 q = (dir * s - f.xyz) / size, n = foeSlope(q, m);
      float edge = pow(1. - max(dot(n, -dir), 0.), 2.), core = exp(-dot(q, q) * 5.);
      vec3 skin = foeColor * (.16 + .5 * max(dot(n, normalize(vec3(-.4, .8, .5))), 0.) + .9 * edge + 1.3 * core) + vec3(m.w) * .7;
      // 倒した敵は、背景の光の色へ溶けていく。
      skin = mix(skin, glow * (.3 + edge), m.z);
      color = mix(color, skin, live * live);
      if (m.z < .4) t = s;
    }
  }

  // 自機
  if (craftOn > 0.) {
    float along, off = miss(dir, craft.xyz, along);
    if (off < .95) {
      float s = along - 1., d = 1.;
      mat2 roll = turn(craft.w);
      vec3 q;
      for (int k = 0; k < 30; k++) {
        q = dir * s - craft.xyz;
        q.xy = roll * q.xy;
        d = craftShape(q);
        if (d < .003 || s > along + 1.) break;
        s += d * .9;
      }
      if (d < .003) {
        vec3 n = craftSlope(q);
        float edge = pow(1. - abs(n.z), 1.5);
        color = mix(color, craftColor * (.22 + .5 * max(n.y, 0.) + .55 * edge) + glow * .10, craftOn);
        t = min(t, s);
      }
    }
    // 噴射と、弾の行き先を示す2つの輪
    float a, o = miss(dir, craft.xyz + vec3(0., 0., .75), a);
    color += craftColor * craftOn * .016 / (.02 + o * o * 6.) * .5;
    for (int k = 0; k < 2; k++) {
      vec3 c = vec3(craft.xy, k == 0 ? -20. : -36.);
      o = miss(dir, c, a);
      color += craftColor * craftOn * .40 * smoothstep(.05, .0, abs(o - (k == 0 ? .42 : .55)) - .012);
    }
  }

  // 弾
  for (int i = 0; i < ${SHOTS}; i++) {
    vec4 b = shots[i];
    if (b.w <= 0.) continue;
    float a, o = miss(dir, b.xyz, a);
    if (a <= 0. || a > t + .6) continue;
    if (b.w < 1.5) color += boltColor * min(.014 / (o * o + .004), 1.6);
    else {
      // 敵の弾は、明るい芯と暗い縁で、色が分かりにくくても見分けられるようにする。
      color = mix(color, vec3(.02), smoothstep(.36, .28, o) * .75);
      color = mix(color, orbColor, smoothstep(.27, .20, o));
      color = mix(color, vec3(1.), smoothstep(.13, .06, o));
    }
  }
  // 被弾は、点滅ではなく周辺をゆっくり暗くして伝える。
  color *= 1. - hurt * .55 * smoothstep(.3, 1.3, length(v * 2. - 1.));
  gl_FragColor = vec4(max(color + (grain - .5) * .004, 0.), 1.);
}`;

const vec = n => Array.from({length: n}, () => new T.Vector4());
export function createRenderer(scene) {
  const uniform = value => ({value});
  const uniforms = {
    size: uniform(new T.Vector2(1, 1)), lens: uniform(.6), time: uniform(0), travel: uniform(0), pulse: uniform(0), hurt: uniform(0),
    steps: uniform(56), folds: uniform(5), fold: uniform(new T.Vector4()), drift: uniform(new T.Vector4()), offset: uniform(new T.Vector3()),
    ink: uniform(new T.Color()), body: uniform(new T.Color()), glow: uniform(new T.Color()), foeColor: uniform(new T.Color()),
    craftColor: uniform(new T.Color()), boltColor: uniform(new T.Color()), orbColor: uniform(new T.Color()),
    craft: uniform(new T.Vector4()), craftOn: uniform(1), foes: uniform(vec(FOES)), marks: uniform(vec(FOES)), shots: uniform(vec(SHOTS))
  };
  const flat = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const plane = new T.PlaneGeometry(2, 2), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), stage = new T.Scene();
  const rays = new T.Mesh(plane, new T.ShaderMaterial({uniforms, vertexShader: flat, fragmentShader: fragment, depthTest: false, depthWrite: false}));
  rays.frustumCulled = false;
  stage.add(rays);
  const target = new T.WebGLRenderTarget(1, 1, {type: T.HalfFloatType, depthBuffer: false});
  const screen = new T.Mesh(plane, new T.ShaderMaterial({uniforms: {map: uniform(target.texture)}, vertexShader: flat,
    fragmentShader: 'varying vec2 v; uniform sampler2D map; void main() { gl_FragColor = texture2D(map, v); }', depthTest: false, depthWrite: false}));
  screen.frustumCulled = false;
  scene.add(screen);
  return {uniforms, draw(renderer, scale) {
    const {width, height} = renderer.domElement, w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    uniforms.size.value.set(w, h);
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  }};
}
