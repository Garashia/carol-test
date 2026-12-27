// 灯台めぐりの進行。灯台は world.json の「beacon + 数字」というIDで探すので、
// 位置、大きさ、数を変えても、ここを直す必要はない。
import * as T from 'three';
import {look} from './look.js';

const REACH = 2.6;     // 灯台の壁からこの距離まで近づくと、火がともり始める
const IGNITE = 1.1;    // ともり切るまでの秒数
const BOUND = 62;      // 歩ける範囲の半径

const mix = (a, b, t) => a + (b - a) * t;
const night = new T.Color(), dawn = new T.Color();
const blend = (target, a, b, t) => target.copy(night.set(a)).lerp(dawn.set(b), t);
const ui = id => document.querySelector(`[data-id="${id}"]`);
const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

let game;

function begin(self) {
  game.beacons.forEach((b, i) => {
    b.fire = b.lit = 0;
    b.beam.rotation.y = i * 2.1;
  });
  Object.assign(game, {count: 0, elapsed: 0, sky: 0, dawn: 0, done: false});
  self.actor.position.set(...(self.pilot.position ?? [0, 0, 0]));
  game.last.copy(self.actor.position);
  self.actor.rotation.y = 0;
  self.input.reset();
  self.input.yaw = self.input.pitch = 0;
}

export function setup(self) {
  const {scene, actor, world} = self;
  const beacons = Object.keys(world).filter(id => /^beacon\d+$/.test(id)).map((id, i) => {
    const node = scene.getObjectByName(id), lamp = node.getObjectByName('Lamp');
    node.updateWorldMatrix(true, true);
    const at = lamp.getWorldPosition(new T.Vector3());
    // 同じモデルを共有しているので、光る材質だけは灯台ごとに分ける。
    const glass = lamp.material = new T.MeshStandardMaterial({color: '#20242f', emissive: look.lamp.color, roughness: .4});
    const light = new T.PointLight(look.lamp.color, 0, look.lamp.range);
    light.position.copy(at);
    const {length, spread, color} = look.beam;
    const cone = new T.ConeGeometry(spread, length, 20, 12, true);
    cone.translate(0, -length / 2, 0).rotateZ(Math.PI / 2);
    // 先へ行くほど光を弱くする。加算合成なので、黒は透明と同じ。
    const fade = [], tip = cone.attributes.position;
    for (let k = 0; k < tip.count; k++) { const f = (1 - Math.min(1, Math.abs(tip.getX(k)) / length)) ** 2; fade.push(f, f, f); }
    cone.setAttribute('color', new T.Float32BufferAttribute(fade, 3));
    const beam = new T.Mesh(cone, new T.MeshBasicMaterial({color, vertexColors: true, transparent: true, opacity: 0, fog: false,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide}));
    beam.position.copy(at);
    beam.rotation.y = i * 2.1;
    scene.add(light, beam);
    const box = new T.Box3().setFromObject(node);
    const mark = new T.Mesh(new T.CircleGeometry(3.4, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({color: '#6f8fd0', fog: false}));
    mark.position.set(at.x, 40, at.z);
    scene.add(mark);
    return {id, at, glass, light, beam, box, mark, phase: i * 1.7, fire: 0, lit: 0};
  });
  // 標準の箱の代わりに、world.json の keeper を自機にする。
  const keeper = scene.getObjectByName('keeper');
  if (keeper) {
    actor.clear();
    keeper.position.set(0, 0, 0);
    actor.add(keeper);
  }
  const lantern = new T.PointLight(look.lantern.color, look.lantern.intensity, look.lantern.range);
  lantern.position.set(.55, 1.1, -.5);
  actor.add(lantern);

  // 星と月。配置は毎回同じになるよう、決まった式で散らす。
  const {count, radius, size, color} = look.stars, points = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996, y = .04 + .96 * ((i * .754878) % 1), r = Math.sqrt(1 - y * y);
    points.push(Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius);
  }
  const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3)),
    new T.PointsMaterial({color, size, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false}));
  const moon = new T.Mesh(new T.SphereGeometry(look.moonDisc.radius, 24, 16),
    new T.MeshBasicMaterial({color: look.moonDisc.color, fog: false, transparent: true}));
  moon.position.set(...look.moonDisc.position);
  const sun = new T.DirectionalLight('#ffd2a0', 0);
  sun.position.set(...look.sunrise);
  scene.add(stars, moon, sun);

  // 地図にだけ映る目印。向きの分かる矢じりが自分。
  const arrow = new T.Mesh(new T.ConeGeometry(2.4, 7, 3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({color: '#f2f7ff', fog: false}));
  arrow.position.y = 40;
  actor.add(arrow);

  game = {beacons, stars, moon, sun, arrow, last: new T.Vector3()};
  begin(self);
  fitMap(self);
  // ボタンにフォーカスが残ると、次のスペースキーがボタンを押してしまう。
  for (const b of document.querySelectorAll('#hud button')) b.addEventListener('click', () => b.blur());
  ui('again').addEventListener('click', () => begin(self));
  addEventListener('keydown', e => { if (e.code === 'Enter' && game.done) begin(self); });
  paint(self);
}

// 地図は画面の縦横によらず正方形にする。
function fitMap({world, renderer}) {
  if (!world.map) return;
  const {width: w, height: h} = renderer.domElement;
  if (window.__CAROL_DEV__ && window.__SHOT__) { world.map.view = [0, 0, 1e-4, 1e-4]; return; }
  const side = Math.min(w, h) * .3;
  world.map.view = [1 - side / w - 12 / w, 12 / h, side / w, side / h];
}

export function update(self) {
  fitMap(self);
  const {actor, dt, time, input} = self, p = actor.position;
  const far = Math.hypot(p.x, p.z);
  if (far > BOUND) {
    p.x *= BOUND / far;
    p.z *= BOUND / far;
    // 円周へ戻すときに外周の岩の角を越えたら、直前の安全な位置で止める。
    const [w, h, d] = self.pilot.size;
    if (self.obstacles.some(({min, max}) =>
      p.y < max.y && p.y + h > min.y &&
      p.x + w / 2 > min.x + 1e-6 && p.x - w / 2 < max.x - 1e-6 &&
      p.z + d / 2 > min.z + 1e-6 && p.z - d / 2 < max.z - 1e-6)) p.copy(game.last);
  }
  game.last.copy(p);
  if (input.keys.has('KeyR') && !game.held) {
    begin(self);
    // reset が消したキーを、keyup まで押し続けているものとして扱う。
    input.keys.add('KeyR');
  }
  game.held = input.keys.has('KeyR');
  if (!game.done) game.elapsed += dt;

  // 撮影用。tests/lighthouse-look.cjs が、ともす数を渡す。
  if (window.__CAROL_DEV__ && window.__LIT__ !== undefined) game.beacons.forEach((b, i) => {
    b.fire = b.lit = i < window.__LIT__ ? 1 : 0;
    game.count = Math.min(window.__LIT__, game.beacons.length);
  });

  let near = null;
  for (const b of game.beacons) {
    const dx = Math.max(b.box.min.x - p.x, 0, p.x - b.box.max.x), dz = Math.max(b.box.min.z - p.z, 0, p.z - b.box.max.z);
    const close = Math.hypot(dx, dz) < REACH;
    if (b.fire < 1) {
      b.fire = Math.min(1, Math.max(0, b.fire + (close ? dt / IGNITE : -dt / 2)));
      if (b.fire === 1) game.count++;
      else if (close) near = b;
    }
    b.lit += ((b.fire === 1 ? 1 : 0) - b.lit) * Math.min(1, dt * 1.6);
    b.beam.rotation.y += look.beam.turn * dt;
  }
  game.done = game.count === game.beacons.length;
  if (game.done) game.dawn = Math.min(1, game.dawn + dt / look.dawnSeconds);
  const goal = game.done ? mix(look.perLamp * game.count, 1, game.dawn * game.dawn * (3 - 2 * game.dawn)) : look.perLamp * game.count;
  game.sky += (goal - game.sky) * Math.min(1, dt * 2);
  game.near = near;
  for (const b of game.beacons) {
    const ember = look.ember * (.6 + .4 * Math.sin(time * 1.1 + b.phase));
    b.glow = Math.max(ember, b.fire * .55, b.lit);
  }
  paint(self);
}

function paint({scene}) {
  const {night: n, dawn: d} = look, t = game.sky;
  blend(scene.background, n.sky, d.sky, t);
  blend(scene.fog.color, n.fog, d.fog, t);
  game.density = mix(n.density, d.density, t);
  const moonlight = scene.getObjectByName('moonlight'), ambient = scene.getObjectByName('ambient');
  if (moonlight) moonlight.intensity = mix(n.moon, d.moon, t);
  if (ambient) ambient.intensity = mix(n.ambient, d.ambient, t);
  game.sun.intensity = mix(n.sun, d.sun, t);
  game.stars.material.opacity = mix(n.stars, d.stars, t);
  game.moon.material.opacity = 1 - .75 * t;
  for (const b of game.beacons) {
    b.glass.emissiveIntensity = (b.glow ?? look.ember) * look.lamp.glow * 1.6;
    b.light.intensity = look.lamp.intensity * (b.fire < 1 ? b.fire * .25 : b.lit) * (1 - .5 * t);
    b.mark.material.color.set(b.fire === 1 ? look.lamp.color : '#6f8fd0');
    b.beam.material.opacity = look.beam.opacity * b.lit * (1 - .8 * t);
  }
  const set = (id, text) => { const el = ui(id); if (el && el.textContent !== text) el.textContent = text; };
  set('count', `灯 ${game.count} / ${game.beacons.length}`);
  set('hint', game.done ? `夜が明けました  ${clock(game.elapsed)}` : game.near ? '火をともしています…'
    : game.elapsed < 12 && !game.count ? '暗い灯台に近づくと、明かりがともります' : '');
  ui('hint').style.visibility = ui('hint').textContent ? 'visible' : 'hidden';
  ui('again').style.display = game.done ? '' : 'none';
}

export function pose(self, id, camera) {
  // 見下ろしの小さな地図だけは、霧で隠れないようにする。
  const map = id === 'map';
  self.scene.fog.density = map ? .002 : game.density;
  for (const m of [game.arrow, ...game.beacons.map(b => b.mark)]) m.visible = map;
  for (const b of game.beacons) b.beam.visible = !map;
  if (map) {
    const p = self.actor.position;
    camera.position.set(p.x, 130, p.z + .01);
    camera.up.set(0, 0, -1);
    camera.lookAt(p.x, 0, p.z);
  }
  // 構図の確認用。tests/look.cjs が、撮りたい位置と向きを渡す。
  const shot = window.__CAROL_DEV__ && window.__SHOT__;
  if (shot && id === self.active) {
    camera.position.set(...shot.from);
    camera.lookAt(...shot.to);
    if (shot.hide) self.actor.visible = false;
  }
}
