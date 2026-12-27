// 灯台めぐりの雰囲気。色と光はここ、配置は ../world.json。
// ゲームの進行は systems.js にあり、このファイルを変えても遊び方は変わらない。
export const look = {
  // 夜と夜明け。灯台がともるたびに少しずつ、全部ともると一気に dawn へ移る。
  night: {sky: '#06112b', fog: '#0e1f44', density: 0.0112, moon: 1.05, ambient: 0.48, sun: 0, stars: 1},
  dawn: {sky: '#e8a684', fog: '#c89292', density: 0.0076, moon: 0.18, ambient: 1.05, sun: 2.5, stars: 0},
  perLamp: 0.0025,     // 1基ごとに夜明けへ近づく割合（夜の青を濁らせない控えめな変化）
  dawnSeconds: 9,
  // 灯台の明かり。暖かい色は灯台だけに使う。
  lamp: {color: '#ffab4c', intensity: 120, range: 44, glow: 1.15},
  ember: 0.13,         // まだともっていない灯台の、目印の弱い光
  beam: {color: '#ffc67d', length: 44, spread: 2.9, opacity: 0.14, turn: 0.22},
  // 持ち歩くランタン
  lantern: {color: '#9fd0ff', intensity: 5.5, range: 14},
  stars: {count: 950, radius: 420, size: 1.5, color: '#d4e4ff'},
  moonDisc: {position: [-210, 96, -290], radius: 19, color: '#edf2ff'},
  sunrise: [175, 42, -200]
};
