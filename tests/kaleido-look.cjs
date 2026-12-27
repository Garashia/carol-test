// 万華鏡シューティングの色と形を確かめる撮影。序盤、中盤、終盤、移り変わり、ゲームオーバーを1枚に並べる。
//   node tests/kaleido-look.cjs [--phone] [--q low|mid|high] [--out shots]
const fs = require('node:fs'), path = require('node:path'), {open, sheet} = require('./browser.cjs');
const arg = (name, value) => { const i = process.argv.indexOf('--' + name); return i < 0 ? value : process.argv[i + 1]; };
(async () => {
  const out = path.resolve(arg('out', 'shots')), phone = process.argv.includes('--phone'), q = arg('q', 'mid');
  fs.mkdirSync(out, {recursive: true});
  const shoot = async (label, act, frames, over) => {
    const g = await open('kaleido', {profile: phone ? 'phone' : 'pc', query: `?q=${q}${act === null ? '' : '&act=' + act}`});
    await g.input({type: 'key', code: 'Space', down: true});
    await g.step(frames);
    if (over) { await g.input({type: 'reset'}); for (let i = 0; i < 40 && !(await g.page.evaluate(() => window.kaleido().over)); i++) await g.step(120); await g.step(60); }
    const data = await g.page.screenshot({type: 'jpeg', quality: 90});
    if (g.errors.length) { console.error(label, g.errors); process.exitCode = 1; }
    await g.close();
    return {label, data};
  };
  const jobs = [['序盤', 0, 420], ['序盤から中盤へ', .5, 700], ['中盤', 1, 560], ['中盤から終盤へ', 1.5, 900], ['終盤', 2, 640], ['ゲームオーバー', null, 60, true]];
  const shots = [];
  for (let i = 0; i < jobs.length; i += 3) shots.push(...await Promise.all(jobs.slice(i, i + 3).map(j => shoot(...j))));
  const blank = await open('kaleido', {query: '?q=low'});
  const file = path.join(out, `kaleido-${phone ? 'phone' : 'pc'}-${q}.jpg`);
  await sheet(blank.page, shots, phone ? 6 : 3, file);
  await blank.close();
  console.log(file);
})();
