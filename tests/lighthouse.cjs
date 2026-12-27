// 灯台めぐりを最後まで遊ぶ。 node tests/lighthouse.cjs [pc|phone]
// 確認すること: 壁で止まる、全灯台がともる、夜が明ける、視点の切り替え、一時停止、やり直し。
const assert = require('node:assert/strict'), {open} = require('./browser.cjs');
(async () => {
  const profile = process.argv[2] ?? 'pc', g = await open('lighthouse', {profile}), {page} = g;
  const text = async id => (await g.inspect('ui')).find(u => u.id === id).text;
  // 目標へ向きを合わせて歩く。止まったら少し横へずれて回り込む。
  const walk = (target, until) => page.evaluate(([[x, z], until]) => {
    const d = window.carolDev, say = () => d.inspect('ui').find(u => u.id === 'count').text;
    let frames = 0, side = 0, last = [0, 0], turn = 1;
    d.input({type: 'key', code: 'KeyW', down: true}); d.input({type: 'key', code: 'ShiftLeft', down: true});
    while (frames < 3600 && say() !== until) {
      const {position: p, yaw} = d.inspect('player');
      if (side <= 0 && Math.hypot(p[0] - last[0], p[2] - last[1]) < .3 && frames) { side = 6; turn = -turn; }
      last = [p[0], p[2]];
      const e = Math.atan2(-(x - p[0]), -(z - p[2])) + (side-- > 0 ? 1.2 * turn : 0) - yaw;
      d.input({type: 'look', dx: -Math.atan2(Math.sin(e), Math.cos(e)) / .005, dy: 0});
      d.step(10); frames += 10;
    }
    d.input({type: 'reset'});
    return {frames, count: say()};
  }, [target, until]);
  try {
    const world = await g.inspect('scene');
    const beacons = Object.entries(world).filter(([id]) => /^beacon\d+$/.test(id)).map(([id, s]) => ({id, at: [s.position[0], s.position[2]]}));
    assert.ok(beacons.length > 0);
    let here = [world.pilot.position[0], world.pilot.position[2]], total = 0;
    const rest = [...beacons];
    while (rest.length) {
      rest.sort((a, b) => Math.hypot(a.at[0] - here[0], a.at[1] - here[1]) - Math.hypot(b.at[0] - here[0], b.at[1] - here[1]));
      const next = rest.shift(), want = `灯 ${beacons.length - rest.length} / ${beacons.length}`;
      const r = await walk(next.at, want);
      total += r.frames;
      console.log(next.id, r.count, (r.frames / 60).toFixed(1) + '秒');
      assert.equal(r.count, want, next.id + ' にたどり着けない');
      const c = await g.inspect('collisions');
      const solid = c.solids.find(s => s.id === next.id), inside = [0, 2].every(i => c.player.max[i] > solid.min[i] + .01 && c.player.min[i] < solid.max[i] - .01);
      assert.ok(!inside, next.id + ' の壁にめり込んでいる');
      here = next.at;
    }
    await g.step(60 * 14);
    assert.match(await text('hint'), /夜が明けました/);
    if (process.argv[3]) await page.screenshot({path: process.argv[3]});
    await g.input({type: 'click', id: 'cam1'}); await g.step(1);
    assert.equal((await g.inspect('camera')).active, 'eyes');
    await g.input({type: 'click', id: 'cam3'}); await g.step(1);
    assert.equal((await g.inspect('camera')).active, 'main');
    await g.input({type: 'click', id: 'again'}); await g.step(1);
    assert.equal(await text('count'), `灯 0 / ${beacons.length}`);
    assert.deepEqual((await g.inspect('player')).position, world.pilot.position);
    await g.input({type: 'click', id: 'pause'});
    await g.input({type: 'key', code: 'KeyW', down: true}); await g.step(30);
    assert.deepEqual((await g.inspect('player')).position, world.pilot.position, '一時停止中に動いた');
    // 一時停止ボタンを押したあとのスペースキーで、勝手に再開しないこと
    await page.click('[data-id=pause]'); await page.click('[data-id=pause]'); await page.keyboard.press('Space');
    assert.equal((await g.inspect('player')).paused, true);
    assert.deepEqual(g.errors, []);
    console.log('PASS', profile, '走り通しで約' + Math.round(total / 60) + '秒');
  } catch (e) { console.error('FAIL', e.message, g.errors); process.exitCode = 1; } finally { await g.close(); }
})();
