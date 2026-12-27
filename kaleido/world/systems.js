// 万華鏡シューティングの進行。色と形は look.js、描画は render.js。
// 自機の移動はエンジンの標準操作を使う。標準では床の上を x と z に動くので、z を画面の上下に読み替える。
import * as T from 'three';
import {acts, craft, kick, quality} from './look.js';
import {createRenderer, FOES, SHOTS} from './render.js';
import {Sound} from '../modules/engine.js';

const PLANE = -6;                 // 自機のいる奥行き
const START = -58;                // 敵の出てくる奥行き
const KILLS_PER_ACT = 14;         // この数を倒すごとに次の場面へ
const REST = 3.2;                 // 場面が変わる前の、敵の出ない時間
const LIVES = 3;
const KINDS = [{r: .8, hp: 1, score: 100}, {r: .8, hp: 1, score: 150}, {r: 1.05, hp: 3, score: 300}];

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ui = id => document.querySelector(`[data-id="${id}"]`);
const params = new URLSearchParams(location.search);
const fixedAct = params.has('act') ? clamp(Number(params.get('act')) || 0, 0, acts.length - 1) : null;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const colors = acts.map(a => Object.fromEntries(['ink', 'body', 'glow', 'foe'].map(k => [k, new T.Color(a[k])])));
const sound = new Sound();
let g, view, level;

// 毎回同じ展開になるよう、種を決めた乱数を使う。
function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function begin(self) {
  g = {pending: 0, t: 0, score: 0, best: g?.best ?? 0, lives: LIVES, kills: 0, combo: 1, comboTime: 0, foes: [], shots: [], wait: 1.2, rest: 0,
    reload: 0, safe: 1.5, over: false, act: 0, stage: fixedAct ?? 0, travel: 0, turned: 0, turnGoal: 0, pulse: 0, hurt: 0,
    roll: 0, x: 0, y: 0, rng: random(20261227), notice: 2.6};
  self.input.reset();
  self.input.yaw = self.input.pitch = 0;
  self.actor.position.set(0, 0, 0);
}

export function setup(self) {
  view = createRenderer(self.scene);
  self.scene.background = null;
  const u = view.uniforms;
  u.craftColor.value.set(craft.color); u.boltColor.value.set(craft.bolt); u.orbColor.value.set(craft.orb);
  level = quality[params.get('q')] ? params.get('q') : matchMedia('(pointer: coarse)').matches ? 'low' : 'mid';
  begin(self);
  // ボタンにフォーカスが残ると、次のスペースキー (射撃) がボタンを押してしまう。
  for (const b of document.querySelectorAll('#hud button')) b.addEventListener('click', () => b.blur());
  const names = Object.keys(quality);
  ui('quality').addEventListener('click', () => { level = names[(names.indexOf(level) + 1) % names.length]; self.tuned = true; label(self); });
  ui('sound').addEventListener('click', () => { sound.muted = !sound.muted; if (!sound.muted) sound.unlock(); label(self); });
  ui('again').addEventListener('click', () => begin(self));
  for (const type of ['keydown', 'pointerdown']) addEventListener(type, () => { if (!sound.muted) sound.unlock(); });
  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if ((e.code === 'Enter' && g.over) || (e.code === 'KeyR' && !e.repeat)) begin(self);
  });
  if (window.__CAROL_DEV__) window.kaleido = () => ({score: g.score, lives: g.lives, kills: g.kills, over: g.over, stage: g.stage, time: g.t,
    ship: [g.x, g.y], foes: g.foes.filter(f => !f.gone).map(f => [f.x, f.y, f.z, f.kind]),
    orbs: g.shots.filter(s => s.kind === 2).map(s => [s.x, s.y, s.z]), limits: limits(self), level});
  label(self);
  feed(self);
}

// 縦長の画面では画角を広げ、動ける範囲を画面に合わせる。
function lens({renderer}) {
  const {width, height} = renderer.domElement;
  return width >= height ? .60 : lerp(.95, .60, clamp((width / height - .45) / .55, 0, 1));
}
function limits(self) {
  const {width, height} = self.renderer.domElement, half = lens(self) * -PLANE;
  return [Math.min(3.3, half * width / height * .84), Math.min(2.6, half * .74)];
}

function spawn(self) {
  const [mx, my] = limits(self), r = g.rng, hard = Math.min(1, g.kills / 40);
  const kind = g.kills < 5 ? 0 : r() < .42 ? 0 : r() < .62 ? 1 : 2, {r: size, hp} = KINDS[kind];
  // 半分は自機のいるあたりを狙い、残りはばらける。
  const aim = r() < .5, at = (m, now) => clamp(aim ? now + (r() - .5) * 1.6 : (r() * 2 - 1) * m, -m, m);
  g.foes.push({kind, hp, r: size, bx: at(mx, g.x), by: at(my, g.y), x: 0, y: 0, z: START, v: lerp(11, 18, hard) * (kind === 2 ? .7 : 1),
    phase: r() * 6.28, sway: kind === 1 ? .9 + r() * .7 : .15, fire: 1 + r(), gone: 0, flash: 0, age: 0});
}

// 両者の移動を相対運動に直し、同じ時刻での最短距離を求める。
// 現在の位置から1コマ分さかのぼるので、速い弾もすり抜けない。
function sweep(a, b) {
  const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z;
  const dx = a.dx - b.dx, dy = a.dy - b.dy, dz = a.dz - b.dz;
  const n = dx * dx + dy * dy + dz * dz;
  const t = n ? clamp((x * dx + y * dy + z * dz) / n, 0, 1) : 0;
  return Math.hypot(x - dx * t, y - dy * t, z - dz * t);
}

function damage() {
  if (g.safe > 0 || g.over) return;
  g.lives--; g.safe = 2.2; g.hurt = 1; g.combo = 1;
  sound.tone(190, .5, 'triangle', 60);
  if (g.lives <= 0) { g.over = true; g.best = Math.max(g.best, g.score); }
}

export function update(self) {
  const {dt, actor, input} = self, [mx, my] = limits(self);
  input.yaw = input.pitch = 0;
  // 起動直後の1コマは dt が 0 になる。速さを求める割り算で NaN が出るので、何も進めない。
  if (!dt) return;
  // 描画間隔にかかわらず、連射・出現・衝突を従来の60Hzで判定する。
  // エンジンが先に動かした自機は、各判定時刻の位置に補間する。
  const tick = 1 / 60, p = actor.position;
  p.x = clamp(p.x, -mx, mx);
  p.z = clamp(p.z, -my, my);
  g.pending += dt;
  while (g.pending >= tick - 1e-10) {
    const fraction = Math.min(1, tick / g.pending);
    advance(self, tick, mx, my, lerp(g.x, p.x, fraction), lerp(g.y, -p.z, fraction));
    g.pending = Math.max(0, g.pending - tick);
    if (g.over) p.set(g.x, 0, -g.y);
  }
  tune(self);
  label(self);
  feed(self);
}

function advance(self, dt, mx, my, x, y) {
  const {input} = self, px = g.x, py = g.y;
  // 描くときに補間するため、進める前の状態を控える。
  g.last = {t: g.t, travel: g.travel, roll: g.roll, turned: g.turned, stage: g.stage, pulse: g.pulse, hurt: g.hurt};
  for (const o of [...g.foes, ...g.shots]) o.last = {x: o.x, y: o.y, z: o.z};
  g.t += dt;
  if (!g.over) { g.x = x; g.y = y; }
  const ship = {x: g.x, y: g.y, z: PLANE, dx: g.x - px, dy: g.y - py, dz: 0};
  g.roll += (clamp((g.x - px) / dt * -.085, -.7, .7) - g.roll) * Math.min(1, dt * 9);
  g.safe = Math.max(0, g.safe - dt); g.hurt = Math.max(0, g.hurt - dt / 1.4);
  g.pulse = Math.max(0, g.pulse - dt / .9); g.notice = Math.max(0, g.notice - dt);
  if ((g.comboTime -= dt) <= 0) g.combo = 1;
  g.travel += dt * (g.rest > 0 ? 3.2 : 5.4) * (calm ? .4 : 1);

  // 射撃。Space を押し続けるか、「撃つ」ボタン (エンジンの sprint) か Shift。
  const firing = !g.over && (input.keys.has('Space') || input.run || input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'));
  g.reload -= dt;
  if (firing && g.reload <= 0 && g.shots.filter(s => s.kind === 1).length < 9) {
    g.reload = .13;
    g.shots.push({kind: 1, x: g.x, y: g.y, z: PLANE - .6, vx: 0, vy: 0, vz: -62});
    sound.tone(760, .05, 'sine', 420);
  }

  // 敵の出現。場面が変わる節目では、しばらく間を空ける。
  if (g.rest > 0) g.rest -= dt;
  else if (!g.over && (g.wait -= dt) <= 0 && g.foes.length < FOES) {
    spawn(self);
    g.wait = lerp(1.25, .55, Math.min(1, g.kills / 45)) * (.75 + g.rng() * .5);
  }
  for (const f of g.foes) {
    f.flash = Math.max(0, f.flash - dt * 6);
    if (f.gone) { f.gone += dt / .85; f.z += dt * 3; continue; }
    const ox = f.x, oy = f.y, oz = f.z;
    f.age += dt;
    f.z += f.v * dt;
    f.x = clamp(f.bx + Math.sin(f.age * 1.9 + f.phase) * f.sway, -mx, mx);
    f.y = clamp(f.by + Math.cos(f.age * 1.5 + f.phase) * f.sway * .7, -my, my);
    // 出現直後の仮座標 (0, 0) から横切ったことにしない。
    f.dx = f.age === dt ? 0 : f.x - ox;
    f.dy = f.age === dt ? 0 : f.y - oy;
    f.dz = f.z - oz;
    if (f.kind === 2 && !g.over && f.z < -18 && f.z > -50 && (f.fire -= dt) <= 0 && g.shots.filter(s => s.kind === 2).length < 8) {
      f.fire = 1.9;
      const d = Math.hypot(g.x - f.x, g.y - f.y, PLANE - f.z), v = 15;
      g.shots.push({kind: 2, x: f.x, y: f.y, z: f.z, vx: (g.x - f.x) / d * v, vy: (g.y - f.y) / d * v, vz: (PLANE - f.z) / d * v});
    }
    if (sweep(f, ship) < f.r * .72 + .22) { damage(); f.gone = .01; }
  }
  for (const s of g.shots) {
    const ox = s.x, oy = s.y, oz = s.z;
    if (s.kind === 1) {
      // 近くを通る敵へ、少しだけ曲がる。
      let near = null, best = 1.5;
      for (const f of g.foes) if (!f.gone && f.z < s.z) { const d = Math.hypot(f.x - s.x, f.y - s.y); if (d < best) { best = d; near = f; } }
      if (near) { s.x += clamp(near.x - s.x, -6 * dt, 6 * dt); s.y += clamp(near.y - s.y, -6 * dt, 6 * dt); }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    s.dx = s.x - ox; s.dy = s.y - oy; s.dz = s.z - oz;
    s.last ??= {x: ox, y: oy, z: oz};     // 撃った直後の弾は、銃口から描き始める
    if (s.kind === 2) {
      if (sweep(s, ship) < .42) { damage(); s.dead = true; }
      continue;
    }
    if (g.over) continue;
    for (const f of g.foes) {
      if (f.gone || s.dead || sweep(s, f) > f.r + .15) continue;
      s.dead = true; f.flash = 1;
      if (--f.hp > 0) { sound.tone(300, .06, 'triangle', 240); continue; }
      f.gone = .01; g.kills++;
      g.score += KINDS[f.kind].score * g.combo;
      g.combo = Math.min(5, g.combo + 1); g.comboTime = 2.6; g.pulse = calm ? .3 : 1;
      g.turnGoal += (g.kills % 2 ? 1 : -.6) * kick * (calm ? .3 : 1);
      sound.tone(330 * 2 ** ([0, 3, 5, 7, 10, 12][g.kills % 6] / 12), .3, 'sine', 330 * 2 ** ([12, 15, 17, 19, 22, 24][g.kills % 6] / 12));
      const next = Math.min(acts.length - 1, Math.floor(g.kills / KILLS_PER_ACT));
      if (next > g.act) { g.act = next; g.rest = REST; g.notice = REST; g.lives = Math.min(LIVES, g.lives + 1); }
    }
  }
  g.foes = g.foes.filter(f => f.gone < 1 && f.z < 1);
  g.shots = g.shots.filter(s => !s.dead && s.z > -62 && s.z < 1);
  const goal = fixedAct ?? g.act;
  g.stage += clamp(goal - g.stage, -dt / 4, dt / 4);
  g.turned += (g.turnGoal - g.turned) * Math.min(1, dt * 2.2);
}

// 実際に遊んでいて重いときは、画質を一段ずつ下げる。手で選んだあとは変えない。
function tune(self) {
  if (self.tuned || window.__CAROL_DEV__?.manual || params.has('q')) return;
  const fps = window.carolWorld().fps;
  g.slow = fps && fps < 34 && document.visibilityState === 'visible' ? (g.slow ?? 0) + self.dt : 0;
  if (g.slow > 2.5 && level !== 'low') { level = level === 'high' ? 'mid' : 'low'; g.slow = -2; }
}

function label(self) {
  const set = (id, text, show = !!text) => {
    const el = ui(id);
    if (el.textContent !== text && text) el.textContent = text;
    el.style.display = show ? '' : 'none';
  };
  set('score', String(g.score).padStart(6, '0') + (g.combo > 1 ? `  x${g.combo}` : ''));
  set('lives', g.lives > 0 ? '◆'.repeat(g.lives) : '—');
  set('act', acts[Math.round(fixedAct ?? g.act)].name, g.notice > 0 && !g.over);
  set('hint', '動いて、撃って、折り目をほどく', g.t < 4.5 && !g.over);
  set('over', `おしまい\n${g.score} 点  /  最高 ${g.best} 点`, g.over);
  set('again', 'もう一度', g.over);
  set('quality', quality[level].label);
  set('sound', sound.muted ? '音 切' : '音 入');
}

// ゲームの状態をシェーダーへ渡す。
// 判定は60Hzでも画面の更新は90Hzや120Hzのことがあり、60Hzの画面でも間隔は少し揺れる。
// 最新の状態をそのまま描くと止まるコマが出るので、1つ前の状態との間を、余った時間の分だけ補間する。
function feed(self) {
  const ahead = clamp(g.pending * 60, 0, 1), between = (o, key) => o.last ? lerp(o.last[key], o[key], ahead) : o[key];
  const now = between(g, 't'), turned = between(g, 'turned'), stage = between(g, 'stage');
  const u = view.uniforms, i = Math.min(acts.length - 2, Math.floor(stage)), t = stage - i, s = t * t * (3 - 2 * t);
  const a = acts[i], b = acts[i + 1], mix = (key, n) => lerp(a[key][n], b[key][n], s);
  u.fold.value.set(mix('fold', 0) + turned + Math.sin(now * .11) * .05, mix('fold', 1) - turned * .7, mix('fold', 2), mix('fold', 3));
  u.offset.value.set(mix('offset', 0), mix('offset', 1), mix('offset', 2));
  u.drift.value.set(mix('drift', 0), mix('drift', 1), mix('drift', 2), mix('drift', 3));
  for (const [name, key] of [['ink', 'ink'], ['body', 'body'], ['glow', 'glow'], ['foeColor', 'foe']]) u[name].value.copy(colors[i][key]).lerp(colors[i + 1][key], s);
  u.time.value = now; u.travel.value = between(g, 'travel'); u.pulse.value = between(g, 'pulse'); u.hurt.value = between(g, 'hurt'); u.lens.value = lens(self);
  u.steps.value = quality[level].steps; u.folds.value = quality[level].folds;
  // 自機はエンジンが毎コマ動かした位置に描く。補間しないので、操作の遅れが出ない。
  u.craft.value.set(self.actor.position.x, -self.actor.position.z, PLANE, between(g, 'roll'));
  // 無敵の間は、点滅ではなく半透明で示す。
  u.craftOn.value = g.over ? 0 : g.safe > 0 && g.t > 1.5 ? .5 : 1;
  for (let k = 0; k < FOES; k++) {
    const f = g.foes[k];
    if (f) { u.foes.value[k].set(between(f, 'x'), between(f, 'y'), between(f, 'z'), f.r); u.marks.value[k].set(f.kind, f.phase, Math.min(1, f.gone), f.flash); }
    else u.foes.value[k].w = 0;
  }
  for (let k = 0; k < SHOTS; k++) { const b = g.shots[k]; if (b) u.shots.value[k].set(between(b, 'x'), between(b, 'y'), between(b, 'z'), b.kind); else u.shots.value[k].w = 0; }
}

export function pose(self) {
  self.actor.visible = false;     // 自機は箱ではなく、シェーダーで描く
  view.draw(self.renderer, quality[level].scale);
}
