// スマホ：保管箱（14日より前）の車検にも、40日以内なら印（入庫済み・部品注文）が付くかの検査（v3.156.0・2026-12-04）
//   現場の要望：「まとめてやるみたいで、40日前まで遡ってできるように」。
//   それまでのスマホは、保管箱の予約は hotInsp に無いので、丸を押しても【何も起きなかった】（PC は「印は付けられません」）。
//   ここで見ること：
//     ① 20日前（保管箱）の入庫済み・部品注文が付く／その日の車検は1件も減らない／保管箱からその日が外れる（両方に置かない）
//     ② 45日前は止めて「40日より前のため、印は付けられません」と伝える／何も書かない
//     ③ ふつうの日（きょう）は今までどおり（保管箱に触らない）
//   実行: node mobile_archmark_test.js   （HTML_SP=<ファイル> で古い版も試せる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8598, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 420)); } };
const head = s => console.log(NL + '■ ' + s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date();
const dAt = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const D20 = dk(dAt(-20)), D45 = dk(dAt(-45)), D0 = dk(dAt(0));
const mk = (nm, c, tm, sq) => ({ name: nm, carType: 'ハスラー', course: c, store: 'honten', no: '3310', time: tm, staff: '江川', bookingStatus: 'confirmed', seq: sq });
const seed = {
  [STOR + 'insp']: { [D0]: [mk('本日 花子', 2, '09:00', 1700000000101)] },
  [STOR + 'insp-arch']: {
    [D20]: [mk('二十 マッハ', 1, '10:00', 1700000000201), mk('二十 クイック', 2, '09:00', 1700000000202)],
    [D45]: [mk('四五 マッハ', 1, '10:00', 1700000000301)],
  },
  [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {}, [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [], [STOR + 'cf-index']: [],
};

(async () => {
  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync((p === 'mobile.html' && process.env.HTML_SP) ? process.env.HTML_SP : path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 850 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160)));
  page.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.innerText.includes('江川京志'), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('江川京志')); if (b) b.click(); });
  const hooked = await page.waitForFunction(() => !!window.__hubMobileMark, null, { timeout: 30000 }).then(() => true).catch(() => false);
  t('検査の入口がある（スマホが開いた）', hooked);
  await page.waitForTimeout(2500);
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const names = (rows, f) => (rows || []).filter(r => r && r.name).map(r => r.name + (r.arrived ? '/入' : '') + (r.parts ? '/部' : ''));

  head('① 20日前（保管箱）の印が付く');
  if (hooked) {
    await page.evaluate(d => window.__hubMobileMark.toggleArrived('insp', d, 1), D20);
    await page.waitForTimeout(4000);
    const h1 = await get('insp'), a1 = await get('insp-arch');
    t('止める文は出ない', !dialogs.some(d => d.indexOf('印は付けられません') >= 0), dialogs);
    t('★insp にその日が2件そろって移った', names(h1[D20]).length === 2, h1[D20]);
    t('★2件目（クイック）に入庫済みが付いた', names(h1[D20]).join(',') === '二十 マッハ,二十 クイック/入', names(h1[D20]));
    t('★保管箱からはその日が外れた（両方に置かない）', !(D20 in (a1 || {})) && (D45 in (a1 || {})), Object.keys(a1 || {}));
    await page.evaluate(d => window.__hubMobileMark.toggleParts(d, 0), D20);
    await page.waitForTimeout(3500);
    const h2 = await get('insp');
    t('★部品注文も付いた', names(h2[D20]).join(',') === '二十 マッハ/部,二十 クイック/入', names(h2[D20]));
    await page.evaluate(d => window.__hubMobileMark.toggleArrived('insp', d, 1), D20);
    await page.waitForTimeout(3500);
    const h3 = await get('insp');
    t('もう一度押すと入庫済みが外れる', names(h3[D20]).join(',') === '二十 マッハ/部,二十 クイック', names(h3[D20]));
  }

  head('② 45日前は止める');
  if (hooked) {
    dialogs.length = 0;
    await page.evaluate(d => window.__hubMobileMark.toggleArrived('insp', d, 0), D45);
    await page.waitForTimeout(2500);
    await page.evaluate(d => window.__hubMobileMark.toggleParts(d, 0), D45);
    await page.waitForTimeout(2500);
    const h4 = await get('insp'), a4 = await get('insp-arch');
    t('★「40日より前のため、印は付けられません」と伝える', dialogs.filter(d => d.indexOf('40日より前') >= 0 && d.indexOf('印は付けられません') >= 0).length === 2, dialogs);
    t('insp にその日を作らない', !(D45 in (h4 || {})), Object.keys(h4 || {}));
    t('保管箱のその日はそのまま', names((a4 || {})[D45]).join(',') === '四五 マッハ', (a4 || {})[D45]);
  }

  head('③ きょうは今までどおり');
  if (hooked) {
    dialogs.length = 0;
    await page.evaluate(d => window.__hubMobileMark.toggleArrived('insp', d, 0), D0);
    await page.waitForTimeout(3500);
    const h5 = await get('insp'), a5 = await get('insp-arch');
    t('きょうの入庫済みが付く', names(h5[D0]).join(',') === '本日 花子/入', h5[D0]);
    t('保管箱には触らない（45日前だけ残る）', JSON.stringify(Object.keys(a5 || {})) === JSON.stringify([D45]), Object.keys(a5 || {}));
    t('知らせは出ない', dialogs.length === 0, dialogs);
  }
  t('JSエラーが無い', errs.length === 0, errs.slice(0, 3));
  console.log(NL + '結果: ' + pass + '件 合格 / ' + fail + '件 不合格');
  await browser.close(); server.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
