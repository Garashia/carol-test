// 万華鏡シューティングの色と形。見た目を変えるときに触るのは、このファイルだけ。
// 敵の動き、当たり判定、スコアは systems.js、レイマーチングの本体は render.js にある。
//
// 確認のしかた: ページのURLに ?act=0、?act=1、?act=2 を付けると、その場面で固定して遊べる。
//               ?act=0.5 のように書けば、移り変わりの途中も見られる。

// 場面。撃破が進むと、上から順に数値がなめらかに移り変わる。
//   fold    折りたたみの角度2つ (ラジアン)、1回ごとの拡大率、最後に残る箱の大きさ
//   offset  折り目の位置。3つの数を変えるほど、対称がくずれる
//   drift   中心のずれ x, y、奥へ進むほどのねじれ、うねりの強さ (0 で角ばり、1 で有機的)
//   ink     暗い面、  body 光の当たる面、  glow 縁と隙間の光。1場面の色相は3つまで
//   foe     敵の色。背景の glow と似せないこと
export const acts = [
  {name: '序  静かな大伽藍', fold: [0.36, 0.16, 1.24, 1.48], offset: [3.3, 2.6, 2.2], drift: [0.45, -0.28, 0.016, 0.0],
    ink: '#020510', body: '#0f2252', glow: '#38bcff', foe: '#ffab42'},
  {name: '破  ほどける格子', fold: [0.74, 0.41, 1.28, 1.24], offset: [3.1, 2.35, 1.75], drift: [-0.55, 0.42, -0.024, 0.45],
    ink: '#05030f', body: '#2c134a', glow: '#ff5e9e', foe: '#4ff7c4'},
  {name: '急  うねる花弁', fold: [1.18, 0.58, 1.24, 1.28], offset: [2.5, 2.05, 2.75], drift: [0.68, 0.18, 0.036, 1.0],
    ink: '#02090a', body: '#0a3a3a', glow: '#f2c362', foe: '#d280ff'}
];

// 自機と自機の弾。どの場面でも白に近い色にして、見失わないようにする。
export const craft = {color: '#f2f8ff', bolt: '#dff2ff', orb: '#ff5c72'};

// 撃破したときに、折りたたみの角度がどれだけ動くか。大きいほど景色が激しく組み変わる。
export const kick = 0.075;

// 画質。scale は描く解像度の倍率、steps はレイを進める回数の上限、folds は折りたたむ回数。
export const quality = {
  low: {label: '画質 低', scale: 0.38, steps: 38, folds: 3},
  mid: {label: '画質 中', scale: 0.6, steps: 56, folds: 4},
  high: {label: '画質 高', scale: 1.0, steps: 84, folds: 5}
};

// 形。GLSL の関数で、戻り値は表面までの距離。
//   scenery  背景。trap に模様の情報を書くと、色の塗り分けに使われる
//   foeShape 敵。原点を中心に、半径 1 の球からはみ出さないこと (当たり判定がその球のため)
//   craftShape 自機。これも半径 1 の球に収める
// 使える値: fold, offset, drift (上の数値)、folds (折りたたむ回数)、time (秒)、turn() は2次元の回転
export const shapes = /* glsl */`
  float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }

  float frame(vec3 p, vec3 b, float e) {
    p = abs(p) - b;
    vec3 q = abs(p + e) - e;
    return min(min(
      length(max(vec3(p.x, q.y, q.z), 0.)) + min(max(p.x, max(q.y, q.z)), 0.),
      length(max(vec3(q.x, p.y, q.z), 0.)) + min(max(q.x, max(p.y, q.z)), 0.)),
      length(max(vec3(q.x, q.y, p.z), 0.)) + min(max(q.x, max(q.y, p.z)), 0.));
  }

  float smin(float a, float b, float k) {
    float h = clamp(.5 + .5 * (b - a) / k, 0., 1.);
    return mix(b, a, h) - k * h * (1. - h);
  }

  float scenery(vec3 p, out float trap) {
    float wGrid = smoothstep(.05, .45, drift.w);
    float wOrg  = smoothstep(.50, .98, drift.w);
    // 場面の切れ目（drift.w = 0.25, 0.75 付近）で空間を少しだけ広げ、静かな息継ぎを作る。
    float breath = sin(clamp(drift.w, 0., 1.) * 6.28318);
    float tunnel = 4.5 + .65 * breath * breath + .38 * sin(p.z * .13);

    float z0 = p.z;
    float r = length(p.xy);
    p.xy = turn(z0 * drift.z) * p.xy + drift.xy;
    // 終盤ほど有機的にうねる空間。穏やかな周期で酔いを避ける。
    p += wOrg * .40 * sin(p.yzx * .70 + vec3(0., 1.9, 3.3) + time * .19);
    // ずれた対称のため、z 方向の反復にもわずかな揺らぎを入れる。
    p.z = abs(mod(p.z + .35 * sin(p.x * .12), 15.) - 7.5) - 3.75;

    trap = 9.;
    float s = 1.;
    vec3 skewOff = vec3(.07, -.045, .035) * (1. - .25 * wOrg);
    for (int i = 0; i < 6; i++) {
      if (i >= folds) break;
      float fi = float(i);
      // 各段で折り目の位置と角度をわずかにずらし、完全な鏡写しを外す。
      vec3 stepOff = offset * vec3(1. + .08 * fi, .92 + .11 * fi, 1.04 + .05 * fi);
      p = abs(p + skewOff) - stepOff;
      float skew = .085 * fi - .09;
      p.xy = turn(fold.x + skew) * p.xy;
      p.yz = turn(fold.y - skew * .68) * p.yz;
      p *= fold.z;
      s *= fold.z;
      // 暗い面を広く残し、一部の稜線と隙間だけを光らせる。
      float rib = abs(abs(p.x - .22 * p.y) - fold.w * .78);
      float seam = abs(p.y + .28 * p.z);
      float line = mix(min(rib, seam + .18), min(rib * .9, abs(p.z) - fold.w * .35 + 1.2), wOrg);
      trap = min(trap, (abs(line) + .018) / s * (1.9 + .55 * fi * .25));
    }

    float w = fold.w;
    // 序盤: 大きく単純な立体（静かな面が広い）
    float solidBox = box(p, vec3(w * 2.15, w * .92, w * 1.45));
    // 中盤: 中の抜けた入り組んだ格子（向こうが透ける骨組み）
    float lattice = frame(p, vec3(w * 1.85, w * 1.38, w * 1.55), w * .26);
    // 終盤: うねる花弁と肋骨のような曲線構造
    float torus = length(vec2(length(p.xy) - w * 1.42, p.z - .18 * sin(p.x * 1.8 + time * .3))) - w * .38;
    float petal = length(p * vec3(.78, 1.26, .88)) - w * 1.16;
    float blossom = smin(torus, petal, w * .48);

    float d = mix(solidBox, lattice, wGrid);
    d = mix(d, blossom, wOrg);
    d = d / s * mix(.96, .84, wOrg);
    return max(d, tunnel - r);
  }

  float foeShape(vec3 p, float kind, float phase) {
    float a = phase + time * .82;
    p.xz = turn(a) * p.xz;
    p.xy = turn(a * .57) * p.xy;
    vec3 q = abs(p);
    // すべての立体は半径 1 の球に収まるように設計する。
    float octa = (q.x + q.y + q.z - .88) * .577;
    float crystal = max(max(q.x + q.y * .45, q.y + q.z * .45), q.z + q.x * .45) * .82 - .56;
    float cage = frame(p, vec3(.48), .085);
    float star = max(max(q.x + q.y, q.y + q.z), q.z + q.x) * .707 - .50;
    float m = .5 + .5 * sin(time * 1.1 + phase * 2.);
    float d;
    if (kind < .5) d = mix(octa, crystal, m);
    else if (kind < 1.5) d = mix(star, cage, m);
    else d = smin(cage, mix(octa, crystal, m) * .9, .08);
    // 切れ目を入れて、中から光る万華鏡の破片にする。
    float slit = min(abs(q.x - q.y), min(abs(q.y - q.z), abs(q.z - q.x))) - .042;
    return max(d, -max(slit, -(d + .15)));
  }

  float craftShape(vec3 p) {
    p.yz = turn(-.42) * p.yz;      // 上面が見えるよう、機首を少し下げる
    p.x = abs(p.x);
    float hull = max(dot(p, normalize(vec3(1., .0, -.42))) - .16, abs(p.y) - .10 + .10 * abs(p.z));
    hull = max(hull, abs(p.z + .1) - .72);
    vec3 w = p - vec3(.42, -.02, .34);
    w.xz = turn(.5) * w.xz;
    return min(hull, box(w, vec3(.36, .025, .15)));
  }
`;
