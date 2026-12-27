// 万華鏡シューティングを自動で遊ぶ。 node tests/kaleido.cjs [pc|phone]
// 確認すること: 移動の範囲、射撃と撃破、場面の移り変わり、何もしないと負けること、やり直し、一時停止、画質の切り替え。
const assert = require('node:assert/strict'), {open} = require('./browser.cjs');
(async () => {
  const profile = process.argv[2] ?? 'pc', g = await open('kaleido', {profile, query: '?q=low'}), {page} = g;
  const state = () => page.evaluate(() => window.kaleido());
  // 一番近い敵に合わせて動き、近い敵の弾はよける。
  const play = (seconds, kills) => page.evaluate(([limit, kills]) => {
    const d = window.carolDev;
    let s, n = 0;
    d.input({type: 'key', code: 'Space', down: true});
    for (; n < limit * 60; n += 4) {
      s = window.kaleido();
      if (s.over || s.kills >= kills) break;
      const foe = s.foes.filter(f => f[2] < -7).sort((a, b) => b[2] - a[2])[0], orb = s.orbs.find(o => o[2] > -20 && Math.hypot(o[0] - s.ship[0], o[1] - s.ship[1]) < 1.1);
      let x = 0, y = 0;
      if (foe) { x = (foe[0] - s.ship[0]) * 1.6; y = (foe[1] - s.ship[1]) * 1.6; if (foe[2] > -13) { x = -Math.sign(x || 1); y = -Math.sign(y || 1); } }
      if (orb) { x = s.ship[0] >= orb[0] ? 1 : -1; y = s.ship[1] >= orb[1] ? 1 : -1; if (Math.abs(s.ship[0]) > s.limits[0] - .1) x = -Math.sign(s.ship[0]); }
      const c = v => Math.max(-1, Math.min(1, v));
      d.input({type: 'stick', x: c(x), z: c(-y)});
      d.step(4);
    }
    d.input({type: 'reset'});
    return {...window.kaleido(), foes: undefined, orbs: undefined, seconds: n / 60};
  }, [seconds, kills]);
  // 進行の確認中は、縦横比を保ったまま画面を小さくして速く回す。
  const full = page.viewportSize(), resize = k => page.setViewportSize({width: Math.round(full.width * k), height: Math.round(full.height * k)});
  try {
    await resize(.25);
    // 画面の端まで動いても、はみ出さない
    await g.input({type: 'key', code: 'KeyD', down: true}); await g.input({type: 'key', code: 'KeyW', down: true}); await g.step(120);
    let s = await state();
    assert.ok(s.ship[0] > 0 && s.ship[0] <= s.limits[0] + 1e-9 && s.ship[1] > 0 && s.ship[1] <= s.limits[1] + 1e-9, '範囲の外に出た ' + s.ship);
    await g.input({type: 'reset'});
    // 何もしなければ、いずれ負ける
    let idle = 0;
    while (!(s = await state()).over && idle < 180) { await g.step(300); idle += 5; }
    assert.ok(s.over, '180秒放置しても終わらない');
    console.log('放置: 約' + Math.round(s.time) + '秒で終了');
    assert.equal((await g.inspect('ui')).find(u => u.id === 'over').text.startsWith('おしまい'), true);
    await g.input({type: 'click', id: 'again'}); await g.step(1);
    s = await state();
    assert.deepEqual([s.score, s.lives, s.kills, s.over, s.stage], [0, 3, 0, false, 0]);
    // 遊んで、最後の場面まで進める
    s = await play(150, 32);
    console.log('ボット:', JSON.stringify(s));
    assert.ok(s.kills >= 32 && !s.over, 'ボットが最後の場面まで進めない');
    await g.step(1);
    assert.ok((await state()).stage > 1, '場面が変わっていない');
    // 一時停止と、画質の切り替え
    await resize(1);
    await g.input({type: 'click', id: 'pause'});
    const t = (await state()).time; await g.step(60);
    assert.equal((await state()).time, t, '一時停止中に進んだ');
    await page.click('[data-id=pause]'); await page.click('[data-id=pause]'); await page.keyboard.press('Space');
    assert.equal((await g.inspect('player')).paused, true, 'スペースキーで一時停止が解けた');
    await page.click('[data-id=pause]');
    await g.input({type: 'click', id: 'quality'}); await g.step(1);
    assert.equal((await state()).level, 'mid');
    // 「撃つ」ボタンでも撃てる
    await g.input({type: 'reset'}); await page.keyboard.press('KeyR'); await g.step(1);
    assert.equal((await state()).score, 0);
    await g.input({type: 'click', id: 'fire', down: true});
    for (let i = 0; i < 20 && !(await state()).kills; i++) await g.step(60);
    assert.ok((await state()).kills > 0, '「撃つ」ボタンで倒せない');
    assert.deepEqual(g.errors, []);
    console.log('PASS', profile);
  } catch (e) { console.error('FAIL', e.message, g.errors); process.exitCode = 1; } finally { await g.close(); }
})();
