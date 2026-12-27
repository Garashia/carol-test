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
  {name: '序  たたまれた箱', fold: [0.42, 0.20, 1.32, 1.35], offset: [2.6, 1.9, 2.1], drift: [0.5, -0.3, 0.020, 0.0],
    ink: '#070a1c', body: '#2c3f8c', glow: '#58c4ff', foe: '#ffb14a'},
  {name: '破  ほどける格子', fold: [0.78, 0.36, 1.30, 1.15], offset: [2.9, 2.2, 1.5], drift: [-0.6, 0.5, -0.026, 0.2],
    ink: '#0a0716', body: '#6a2f8f', glow: '#ff7ab8', foe: '#8dffd0'},
  {name: '急  うねる花', fold: [1.30, 0.62, 1.26, 1.20], offset: [2.2, 1.8, 2.6], drift: [0.8, 0.2, 0.042, 0.9],
    ink: '#04110f', body: '#1f7a6c', glow: '#ffd27a', foe: '#ff8f6b'}
];

// 自機と自機の弾。どの場面でも白に近い色にして、見失わないようにする。
export const craft = {color: '#eef6ff', bolt: '#dff1ff', orb: '#ff5a6e'};

// 撃破したときに、折りたたみの角度がどれだけ動くか。大きいほど景色が激しく組み変わる。
export const kick = 0.05;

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

  float scenery(vec3 p, out float trap) {
    float r = length(p.xy);
    p.xy = turn(p.z * drift.z) * p.xy + drift.xy;
    p += drift.w * .55 * sin(p.yzx * .9 + vec3(0., 1.7, 3.1) + time * .22);
    p.z = abs(mod(p.z, 14.) - 7.) - 3.5;
    trap = 9.;
    float s = 1.;
    for (int i = 0; i < 6; i++) {
      if (i >= folds) break;
      p = abs(p) - offset * (1. + .10 * float(i));
      p.xy = turn(fold.x) * p.xy;
      p.yz = turn(fold.y) * p.yz;
      p *= fold.z;
      s *= fold.z;
      trap = min(trap, abs(p.x + .35 * p.y) / s * 2.2);
    }
    float hard = box(p, vec3(fold.w * 2.2, fold.w * .7, fold.w * 1.3)), soft = length(p.xz) - fold.w * 1.2;
    float d = mix(hard, soft, drift.w * .7) / s;
    // 自機が飛ぶ通り道はくり抜く。
    return max(d, 4.3 + .5 * sin(p.z * .1) - r);
  }

  float foeShape(vec3 p, float kind, float phase) {
    float a = phase + time * .9;
    p.xz = turn(a) * p.xz;
    p.xy = turn(a * .6) * p.xy;
    vec3 q = abs(p);
    float octa = (q.x + q.y + q.z - .98) * .577;
    float cube = max(q.x, max(q.y, q.z)) - .56;
    float star = max(max(q.x + q.y, q.y + q.z), q.z + q.x) * .707 - .55;
    float m = .5 + .5 * sin(time * 1.3 + phase * 2.);
    float d = kind < .5 ? mix(octa, cube, m) : kind < 1.5 ? mix(star, octa, m) : mix(cube, star, m);
    // 中をくり抜いて、面に切れ目を入れる。
    float slit = min(abs(q.x - q.y), min(abs(q.y - q.z), abs(q.z - q.x))) - .05;
    return max(d, -max(slit, -(d + .16)));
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
