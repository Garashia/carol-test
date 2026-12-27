// 3本とトップページを、遊ぶ人と同じ普段どおりの方法で開き、エラーなく動くことを確かめる。
//   node tests/plain.cjs [保存先フォルダ]   保存先を渡すとスクリーンショットも残す
const assert = require('node:assert/strict'), path = require('node:path'), {open} = require('./browser.cjs');
const out = process.argv[2];
const games = {
  'moon-key': async p => { await p.keyboard.down('ArrowRight'); await p.waitForTimeout(900); await p.keyboard.up('ArrowRight'); },
  lighthouse: async p => { await p.keyboard.down('KeyW'); await p.waitForTimeout(3000); await p.keyboard.up('KeyW');
    assert.ok((await p.evaluate(() => window.carolWorld().position[2])) < 8, '前に進まない'); },
  kaleido: async p => { await p.keyboard.down('Space'); await p.waitForTimeout(9000); await p.keyboard.up('Space');
    // 自機は画面の中央にいて、明るい。計算が壊れて NaN になると、ここが黒く抜ける。
    const shot = (await p.screenshot()).toString('base64');
    const [bright, black] = await p.evaluate(async data => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d'); c.drawImage(image, 0, 0);
      const w = Math.round(image.height * .3), px = c.getImageData((image.width - w) / 2, (image.height - w) / 2, w, w).data;
      let bright = 0, black = 0;
      for (let i = 0; i < px.length; i += 4) { const v = px[i] + px[i + 1] + px[i + 2]; if (v > 420) bright++; if (!v) black++; }
      return [bright / (w * w), black / (w * w)];
    }, shot);
    assert.ok(bright > .02 && black < .3, `自機が描かれていない (明るい ${bright.toFixed(3)}、黒 ${black.toFixed(3)})`);
    // GPU のないテスト環境は遅いので、画質が自動で下がるはず
    console.log('  kaleido', await p.textContent('[data-id=quality]'), 'fps', await p.evaluate(() => window.carolWorld().fps)); },
  '': async p => { const links = await p.$$eval('main a', a => a.map(x => x.getAttribute('href'))); for (const n of ['moon-key/', 'lighthouse/', 'kaleido/']) assert.ok(links.includes(n)); }
};
Promise.all(Object.entries(games).map(async ([name, act]) => {
  const g = await open(name, {manual: null, scale: out ? 1 : .5});
  try {
    await act(g.page);
    assert.equal(await g.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '横にはみ出す');
    if (out) await g.page.screenshot({path: path.join(out, `plain-${name || 'top'}.png`)});
    assert.deepEqual(g.errors, []);
    console.log('PASS', name || 'トップ');
  } catch (e) { console.error('FAIL', name, e.message, g.errors); process.exitCode = 1; } finally { await g.close(); }
}));
