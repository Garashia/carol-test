// 灯台めぐりの構図を確かめる連続撮影。1か所につき、8方向 x 3つの高さを1枚に並べる。
//   node tests/lighthouse-look.cjs                       中央と外周の5か所
//   node tests/lighthouse-look.cjs --at 12,-8 --lit 3    好きな場所を、3基ともした状態で
//   --phone で縦画面、--out で保存先 (既定は shots/)。
const fs = require('node:fs'), path = require('node:path'), {open, sheet} = require('./browser.cjs');
const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
(async () => {
  const out = path.resolve(arg('out', 'shots')), lit = Number(arg('lit', 2)), phone = process.argv.includes('--phone');
  const places = arg('at') ? [arg('at').split(',').map(Number)] : [[0, 0], [38, -36], [-44, -12], [-6, 46], [48, 30]];
  fs.mkdirSync(out, {recursive: true});
  const g = await open('lighthouse', {profile: phone ? 'phone' : 'pc'});
  await g.page.setViewportSize(phone ? {width: 234, height: 506} : {width: 480, height: 300});
  await g.page.addStyleTag({content: '#hud,#home{display:none}'});
  await g.page.evaluate(n => { window.__LIT__ = n; window.__SHOT__ = {from: [0, 2, 0], to: [0, 2, -1], hide: true}; window.carolDev.step(240); }, lit);
  for (const [n, [x, z]] of places.entries()) {
    const shots = [];
    for (const [name, y, dip] of [['見下ろし', 15, -.38], ['目の高さ', 1.6, .06], ['低い位置', .45, .16]]) {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, from = [x, y, z], to = [x + Math.sin(a), y + dip, z - Math.cos(a)];
        await g.page.evaluate(s => { window.__SHOT__ = {...s, hide: true}; window.carolDev.step(0); }, {from, to});
        shots.push({label: `${name} ${['北', '北東', '東', '南東', '南', '南西', '西', '北西'][k]}`, data: await g.page.screenshot({type: 'jpeg', quality: 80})});
      }
    }
    const file = path.join(out, `lighthouse-${n + 1}.jpg`);
    await sheet(g.page, shots, 8, file);
    console.log(file, `(${x}, ${z})`);
  }
  if (g.errors.length) { console.error(g.errors); process.exitCode = 1; }
  await g.close();
})();
