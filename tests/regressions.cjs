// node tests/regressions.cjs
// テスト用のページだけで内部状態を読み書きし、発生しにくい同時衝突も再現する。
const assert = require('node:assert/strict');
const {open} = require('./browser.cjs');

async function check(name, exports, test) {
  const g = await open(name, {scale: .25, query: '?q=low'});
  try {
    await g.page.route('**/world/systems.js', async route => {
      const response = await route.fetch();
      await route.fulfill({response, body: await response.text() + '\nexport {' + exports + '};'});
    });
    await g.page.reload();
    await g.page.waitForFunction(() => window.carolDev !== undefined);
    await test(g);
    assert.deepEqual(g.errors, []);
    console.log('PASS', name);
  } finally { await g.close(); }
}

(async () => {
  await check('lighthouse', 'game', async ({page, input, step, inspect}) => {
    await page.evaluate(() => { window.__LIT__ = 5; });
    await step(840);
    await page.evaluate(() => { delete window.__LIT__; });
    await input({type: 'click', id: 'again'});
    await step(1);
    assert.equal(await page.evaluate(async () => (await import('./world/systems.js')).game.sky), 0);

    await input({type: 'look', dx: 120, dy: 50});
    await input({type: 'key', code: 'KeyR', down: true});
    await step(1);
    assert.equal((await inspect('player')).yaw, 0);
    await input({type: 'key', code: 'KeyW', down: true});
    await step(2);
    await input({type: 'key', code: 'KeyR', down: true});
    await step(1);
    assert.ok((await inspect('player')).position[2] < 8, 'Rのリピートで再度初期化された');

    // rock42 の南面に沿って東に走り、円周に達したときの押し戻しを調べる。
    const world = await inspect('scene');
    world.pilot.position = [56, 0, 25.84];
    await page.route('**/world.json', route => route.fulfill({json: world}));
    await page.reload();
    await page.waitForFunction(() => window.carolDev !== undefined);
    await input({type: 'key', code: 'KeyD', down: true});
    await input({type: 'key', code: 'ShiftLeft', down: true});
    await page.evaluate(() => window.carolDev.step(1, .1));
    const {player, solids} = await inspect('collisions');
    const rock = solids.find(s => s.id === 'rock42');
    assert.ok(player.min[2] >= rock.max[2] - 1e-6, '外周で岩に入った');
    await input({type: 'reset'});
    await input({type: 'key', code: 'KeyA', down: true});
    await step(10);
    assert.ok((await inspect('player')).position[0] < 56, '岩から離れられない');
  });

  await check('kaleido', 'g, sweep, view', async ({page}) => {
    // 画面の更新間隔が判定の60Hzとずれても、描かれる物は毎コマ同じ速さで動く。
    const uneven = await page.evaluate(async () => {
      const m = await import('./world/systems.js'), d = window.carolDev, bad = [];
      for (const [hz, jitter] of [[60, .1], [60, 1], [90, .1], [120, .1], [144, .1], [40, .1]]) {
        d.input({type: 'click', id: 'again'});
        d.step(1);
        const base = {kind: 0, hp: 1, r: .8, vx: 0, vy: 0, phase: 0, sway: 0, gone: 0, flash: 0, age: 1};
        m.g.foes.push({...base, bx: 2, by: 2, x: 2, y: 2, z: -50, v: 11});
        m.g.shots.push({...base, kind: 1, x: -2, y: -2, z: -5, vz: -62});
        d.input({type: 'key', code: 'KeyD', down: true});
        const u = m.view.uniforms, speed = {自機: 6.4, 背景: 5.4, 時間: 1, 敵: 11, 弾: -62};
        const read = () => ({自機: u.craft.value.x, 背景: u.travel.value, 時間: u.time.value, 敵: u.foes.value[0].z, 弾: u.shots.value[0].z});
        let before, last = 0, shake = 1;
        for (let i = 1; i <= Math.ceil(hz * .4); i++) {
          const now = i / hz + (shake = -shake) * (i % 3) * jitter / 2000, dt = now - last;
          last = now;
          d.step(1, dt);
          const after = read();
          if (i > 5) for (const k in speed) {
            const ratio = (after[k] - before[k]) / dt / speed[k];
            if (Math.abs(ratio - 1) > .02) { bad.push(`${hz}Hz 揺れ${jitter}ms ${k} ${ratio.toFixed(2)}倍`); delete speed[k]; }
          }
          before = after;
        }
        d.input({type: 'reset'});
      }
      return bad;
    });
    assert.deepEqual(uneven, [], '描かれる動きが均等でない');

    const result = await page.evaluate(async () => {
      const m = await import('./world/systems.js'), d = window.carolDev;
      const restart = () => d.input({type: 'click', id: 'again'});
      const shots = [10, 30, 60, 120].map(hz => {
        restart();
        d.input({type: 'key', code: 'Space', down: true});
        d.step(.8 * hz, 1 / hz);
        return m.g.shots.length;
      });
      restart();
      d.input({type: 'look', dx: 314, dy: 0});
      d.input({type: 'key', code: 'KeyD', down: true});
      d.step(1);
      const ship = window.kaleido().ship;
      restart();
      // 最後の被弾と14体目への着弾が同じコマになるようにする。
      Object.assign(m.g, {lives: 1, safe: 0, kills: 13});
      for (const z of [-6, -8]) m.g.foes.push({kind: 0, hp: 1, r: .8, bx: 0, by: 0,
        x: 0, y: 0, z, v: 11, phase: 0, sway: 0, gone: 0, flash: 0, age: 1});
      m.g.shots.push({kind: 1, x: 0, y: 0, z: -6.6, vx: 0, vy: 0, vz: -62});
      d.step(2);
      const {over, lives, kills, score, best} = m.g;
      // 同速で並走する2点は、軌跡が重なっても接触しない。
      const a = {x: 1, y: 0, z: 0, dx: 1, dy: 0, dz: 0};
      return {shots, ship, over, lives, kills, score, best,
        parallel: m.sweep(a, {...a, x: 0}), crossing: m.sweep(a, {...a, x: 0, dx: -1})};
    });
    const {ship, ...rest} = result;
    assert.ok(ship[0] > 0 && Math.abs(ship[1]) < 1e-9);
    assert.deepEqual(rest, {shots: [6, 6, 6, 6], over: true, lives: 0, kills: 13,
      score: 0, best: 0, parallel: 1, crossing: 0});
  });
})();
