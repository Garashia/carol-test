// テスト用の共通部品。リポジトリを公開時と同じ /carol-test/ の下で配信し、ゲームを開く。
// 必要なもの: playwright。three@0.160.0 が入っていればそれを使い、なければ jsDelivr から読む。
'use strict';
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg'};
const profiles = {pc: {viewport: {width: 1024, height: 640}}, phone: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}};

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, url.replace(/^\/carol-test\//, ''));
    if (url.endsWith('/')) file = path.join(file, 'index.html');
    const ok = url.startsWith('/carol-test/') && file.startsWith(root + path.sep) && !url.includes('/.') &&
      fs.existsSync(file) && fs.statSync(file).isFile();
    if (!ok) return res.writeHead(404).end();
    res.writeHead(200, {'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done(server)));
}
function localThree() {
  try { return path.dirname(path.dirname(require.resolve('three'))); } catch { return null; }
}
async function open(game, {profile = 'pc', manual = true, query = '', scale = 1} = {}) {
  const server = await serve(), three = localThree();
  const browser = await require('playwright').chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const page = await browser.newPage({...profiles[profile], deviceScaleFactor: scale});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', route => {
    const file = three && path.join(three, new URL(route.request().url()).pathname.replace('/npm/three@0.160.0/', ''));
    return file && fs.existsSync(file) ? route.fulfill({path: file, headers: {'access-control-allow-origin': '*'}}) : route.continue();
  });
  await page.route('**/favicon.ico', route => route.fulfill({status: 204}));
  if (manual !== null) await page.addInitScript(manual => { window.__CAROL_DEV__ = {manual}; }, manual);
  await page.goto(`http://127.0.0.1:${server.address().port}/carol-test/${game ? game + '/' : ''}${query}`);
  // 3Dのページは読み込みが終わると #status を隠す。2Dとトップページにはない。
  await page.waitForFunction(() => { const s = document.querySelector('#status'); return !s || s.hidden || s.textContent.includes('Carol 3D •'); }, null, {timeout: 40000});
  const failure = await page.evaluate(() => { const s = document.querySelector('#status'); return !s || s.hidden ? '' : s.textContent; });
  if (failure) errors.push(failure);
  const close = async () => { await browser.close(); server.close(); };
  return {page, errors, close,
    step: (n, each = false) => page.evaluate(([n, each]) => void window.carolDev.step(n, 1 / 60, each), [n, each]),
    input: event => page.evaluate(e => void window.carolDev.input(e), event),
    inspect: part => page.evaluate(p => window.carolDev.inspect(p), part)};
}
// 複数の画像を1枚に並べて保存する。
async function sheet(page, shots, columns, out) {
  const cells = shots.map(({label, data}) => `<figure><img src="data:image/jpeg;base64,${data.toString('base64')}"><figcaption>${label}</figcaption></figure>`).join('');
  const board = await page.context().browser().newPage();
  await board.setViewportSize({width: 2000, height: 100});
  await board.setContent(`<style>body{margin:0;background:#05070d;display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px;font:12px system-ui;color:#cdd8ee}figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 4px}</style>${cells}`);
  await board.screenshot({path: out, fullPage: true, type: out.endsWith('.png') ? 'png' : 'jpeg', ...(out.endsWith('.png') ? {} : {quality: 82})});
  await board.close();
}
module.exports = {open, sheet};
