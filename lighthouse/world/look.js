// 灯台めぐりの雰囲気。色と光はここ、配置は ../world.json。
// ゲームの進行は systems.js にあり、このファイルを変えても遊び方は変わらない。
export const look = {
  // 夜と夜明け。灯台がともるたびに少しずつ、全部ともると一気に dawn へ移る。
  night: {sky: '#0a1430', fog: '#101d3e', density: 0.017, moon: 0.75, ambient: 0.5, sun: 0, stars: 1},
  dawn: {sky: '#f0a884', fog: '#d99a8c', density: 0.011, moon: 0.2, ambient: 1.0, sun: 2.4, stars: 0},
  perLamp: 0.006,      // 1基ごとに夜明けへ近づく割合
  dawnSeconds: 9,
  // 灯台の明かり。暖かい色は灯台だけに使う。
  lamp: {color: '#ffb056', intensity: 90, range: 34, glow: 1.0},
  ember: 0.10,         // まだともっていない灯台の、目印の弱い光
  beam: {color: '#ffc884', length: 34, spread: 2.3, opacity: 0.15, turn: 0.28},
  // 持ち歩くランタン
  lantern: {color: '#a9d4ff', intensity: 5, range: 13},
  stars: {count: 700, radius: 420, size: 1.7, color: '#cfe0ff'},
  moonDisc: {position: [-150, 120, -330], radius: 17, color: '#e9efff'},
  sunrise: [160, 46, -210]
};
