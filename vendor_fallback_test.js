// 部品の予備の検査（v3.147.0・2026-12-02 Kyoshi 承認）
//   Hub は React・Babel を jsdelivr、Firebase を gstatic から読んでいる。そこが止まると、白い画面のまま開かなかった
//   （Firebase だけ読めない時は、古い GAS のデータで動いてしまう）。
//   → 取れなかった時だけ、Hub のサイトに置いた写し（vendor/）を読む。
//   ここで見ること：
//     ① 写しの中身が、控えた印（vendor/SHA256.txt）と同じ／画面が指している写しが全部ある
//     ② ふだん（配信元から取れる時）は、写しを1つも読まない
//     ③ 配信元を全部止めても、PC・顧客リスト・スマホが開く（写しを読む）
//     ④ Firebase の部品がどちらからも読めない時は、古い保存先（GAS）へ行かずに「読み込めませんでした」で止まる（v3.147.1）
//   ★Firestore にはつながない（写しの Firebase も、検査ではにせの firebase に差し替える）。
//   実行: node vendor_fallback_test.js
const path = require('path'), fs = require('fs'), http = require('http'), crypto = require('crypto');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8559, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 420)); } };
const head = s => console.log(NL + '■ ' + s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const SEED = { [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {}, [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [], [STOR + 'cf-index']: [] };

(async () => {
  head('① 写しの中身');
  const V = path.join(DIR, 'vendor');
  const man = fs.readFileSync(path.join(V, 'SHA256.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => { const m = l.match(/^([0-9a-f]{64}) [ *](.+)$/); return m ? [m[2], m[1]] : null; }).filter(Boolean);
  t('写しは6つ（React・ReactDOM・Babel・Firebase 3つ）', man.length === 6, man.map(x => x[0]));
  t('★★写しの中身が、控えた印（SHA256）と同じ', man.every(([f, h]) => fs.existsSync(path.join(V, f)) && crypto.createHash('sha256').update(fs.readFileSync(path.join(V, f))).digest('hex') === h), man.filter(([f, h]) => !fs.existsSync(path.join(V, f)) || crypto.createHash('sha256').update(fs.readFileSync(path.join(V, f))).digest('hex') !== h).map(x => x[0]));
  const names = man.map(x => x[0]);
  for (const [f, n] of [['index_dev.html', 6], ['customers.html', 6], ['mobile.html', 6], ['admin.html', 3]]) {
    const s = fs.readFileSync(path.join(DIR, f), 'utf8'); const refs = [...new Set((s.match(/vendor\/[A-Za-z0-9.\-]+\.js/g) || []).map(x => x.slice(7)))];
    t('★' + f + '：指している写しは ' + n + ' つで、全部ある', refs.length === n && refs.every(r => names.indexOf(r) >= 0), refs);
    // 版がそろっているか：配信元の版と、写しの版
    const ok = [['react@18.3.1', 'react-18.3.1'], ['react-dom@18.3.1', 'react-dom-18.3.1'], ['standalone@7.25.9', 'babel-standalone-7.25.9'], ['firebasejs/11.10.0', 'compat-11.10.0']].every(([a, b]) => (s.indexOf(a) >= 0) === (s.indexOf(b) >= 0));
    t('  ' + f + '：配信元の版と写しの版が同じ', ok);
  }
  const port = fs.readFileSync(path.join(DIR, 'port_to_main.js'), 'utf8');
  t('★本番へ移す道具（port_to_main.js）が、写しも一緒に移す', /vendor/.test(port) && /SHA256\.txt/.test(port));

  const server = http.createServer((req, r2) => {
    let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const gas = p.indexOf('gas/') === 0; if (gas) p = p.slice(4);   // gas/ から開いた時だけ、保存先を GAS に書き換えた画面を配る（緊急用の道が生きているかを見る）
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); let h = fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;'); if (gas) h = h.replace(/const BACKEND = '[a-z]+';/, "const BACKEND = 'gas';"); r2.end(h); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const fakeBody = FAKE_FB + NL + '(function(){ const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
  const open = async (file, down) => {
    const ctx = await browser.newContext({ viewport: file === 'mobile.html' ? { width: 400, height: 850 } : { width: 1500, height: 950 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    const used = [], cdn = [];
    await ctx.route('**/*', route => {
      const u = route.request().url();
      if (u.indexOf('/vendor/') >= 0) { used.push(u.split('/vendor/')[1].split('?')[0]);
        if (u.indexOf('firebase-app-compat') >= 0) return route.fulfill({ status: 200, contentType: 'application/javascript', body: fakeBody });   // 写しの Firebase も、検査ではにせ物にする
        if (u.indexOf('firebase-') >= 0) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        return route.continue(); }
      if (/cdn\.jsdelivr\.net|www\.gstatic\.com|unpkg\.com|cdnjs\.cloudflare\.com|cdn\.sheetjs\.com/.test(u)) {
        if (down) return route.abort();
        cdn.push(u);
        if (u.indexOf('gstatic.com/firebasejs') >= 0) return route.fulfill({ status: 200, contentType: 'application/javascript', body: u.indexOf('firebase-app-compat') >= 0 ? fakeBody : '' });
        return route.continue(); }
      if (u.indexOf('script.google.com') >= 0) return route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' });
      return route.continue();
    });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 120))); page.on('dialog', d => d.accept().catch(() => {}));
    await page.goto('http://localhost:' + PORT + '/' + file, { waitUntil: 'domcontentloaded' });
    const shown = await page.waitForFunction(() => { const r = document.getElementById('root'); return !!r && r.innerText.length > 30; }, null, { timeout: 60000 }).then(() => true).catch(() => false);
    const txt = shown ? await page.evaluate(() => document.getElementById('root').innerText.replace(/\s+/g, ' ').slice(0, 160)) : '';
    const g = await page.evaluate(() => ({ react: !!window.React, dom: !!window.ReactDOM, fb: !!window.firebase }));
    await ctx.close();
    return { shown, txt, used: [...new Set(used)], cdn: cdn.length, errs, g };
  };

  head('② ふだん（配信元から取れる時）は、写しを読まない');
  for (const f of ['index_dev.html', 'customers.html', 'mobile.html']) {
    const r = await open(f, false);
    t(f + '：開く', r.shown && r.g.react && r.g.dom && r.g.fb, r);
    t('★' + f + '：写しは1つも読んでいない（今までどおり配信元から）', r.used.length === 0 && r.cdn >= 3, { used: r.used, cdn: r.cdn });
  }

  head('③ 配信元を全部止めても、開く');
  for (const [f, need] of [['index_dev.html', ['react-18.3.1.production.min.js', 'react-dom-18.3.1.production.min.js', 'babel-standalone-7.25.9.min.js', 'firebase-app-compat-11.10.0.js']],
    ['customers.html', ['react-18.3.1.production.min.js', 'react-dom-18.3.1.production.min.js', 'babel-standalone-7.25.9.min.js', 'firebase-app-compat-11.10.0.js']],
    ['mobile.html', ['react-18.3.1.production.min.js', 'react-dom-18.3.1.production.min.js', 'babel-standalone-7.25.9.min.js', 'firebase-app-compat-11.10.0.js']]]) {
    const r = await open(f, true);
    t('★★' + f + '：配信元が全部止まっていても、画面が出る', r.shown && r.g.react && r.g.dom && r.g.fb, { shown: r.shown, g: r.g, txt: r.txt, errs: r.errs.slice(0, 2) });
    t('★' + f + '：写し（React・ReactDOM・Babel・Firebase）を読んでいる', need.every(n => r.used.indexOf(n) >= 0), r.used);
    t('  ' + f + '：白い画面ではない（文字が出ている）', r.txt.length > 30, r.txt);
  }

  head('④ Firebase の部品がどちらからも読めない時は、古い保存先（GAS）へ行かずに止まる（v3.147.1）');
  {
    const HEAD = '// ★保存先が Firestore の設定なのに Firebase の部品が使えない時は、ここで止める', TAIL = '// ══ Firebase の部品が無い時に止める：ここまで';
    const cut = f => { const s = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, NL); const a = s.indexOf(HEAD), b = s.indexOf(TAIL); return (a >= 0 && b > a) ? s.slice(a, b + TAIL.length) : ''; };
    const blocks = ['index_dev.html', 'customers.html', 'mobile.html'].map(cut);
    t('★止める部品が3ファイルに入っていて、1文字も違わない', blocks[0].length > 500 && blocks[0] === blocks[1] && blocks[1] === blocks[2], blocks.map(b => b.length));
    t('★止めた後は、その先のプログラムを動かさない（throw している）', /if \(HUB_FB_MISSING\) \{ hubFbStopScreen\(\); throw new Error/.test(blocks[0]));
    t('  「GAS 版で動きます」の文が残っていない', ['index_dev.html', 'customers.html', 'mobile.html'].every(f => fs.readFileSync(path.join(DIR, f), 'utf8').indexOf('GAS 版で動きます') < 0));
    // mode：'nofb'＝Firebase の部品が配信元からも写しからも読めない／'nocfg'＝firebase_config.js が読めない／'gas'＝保存先を GAS に書き換えた画面で、Firebase の部品なし
    const openStop = async (file, mode, twice) => {
      const ctx = await browser.newContext({ viewport: file === 'mobile.html' ? { width: 400, height: 850 } : { width: 1500, height: 950 } });
      await ctx.addInitScript(signedInInit, [ME, STOR]);
      let gasGet = 0, gasPost = 0;
      await ctx.route('**/*', route => {
        const u = route.request().url();
        if (u.indexOf('script.google.com') >= 0) { if (route.request().method() === 'POST') gasPost++; else gasGet++; return route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }); }
        if (mode === 'nocfg' && u.indexOf('firebase_config.js') >= 0) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        if (u.indexOf('gstatic.com/firebasejs') >= 0) { if (mode === 'nocfg') return route.fulfill({ status: 200, contentType: 'application/javascript', body: u.indexOf('firebase-app-compat') >= 0 ? fakeBody : '' }); return route.abort(); }
        if (u.indexOf('/vendor/firebase-') >= 0) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });   // ★写しの方も空にする（本物の部品を読ませない）
        if (/cdn\.sheetjs\.com/.test(u)) return route.abort();
        return route.continue();
      });
      const page = await ctx.newPage(); const errs = []; let navs = 0;
      page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 90))); page.on('dialog', d => d.accept().catch(() => {}));
      page.on('framenavigated', fr => { if (fr === page.mainFrame()) navs++; });
      const url = 'http://localhost:' + PORT + '/' + (mode === 'gas' ? 'gas/' : '') + file;
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const wait = () => page.waitForFunction(() => !!document.querySelector('[data-fbstop]') || (document.getElementById('root') || {}).innerText && document.getElementById('root').innerText.length > 30, null, { timeout: 60000 }).then(() => true).catch(() => false);
      await wait();
      if (twice) {   // スマホ：2回目は「覚えていた変換結果」で動く。8秒後の「#root が空なら読み直す」保険が、止めた画面で空回りしないか
        await page.goto(url, { waitUntil: 'domcontentloaded' }); await wait(); navs = 0; await page.waitForTimeout(10000);
      } else await page.waitForTimeout(2500);
      const r = await page.evaluate(() => ({ stop: !!document.querySelector('[data-fbstop]'), btn: !!document.querySelector('[data-fbstopreload]'), backend: window.__hubBackend, txt: ((document.getElementById('root') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 120), kids: (document.getElementById('root') || { children: [] }).children.length }));
      let reloaded = false;
      if (r.btn && !twice) { const before = navs; await page.click('[data-fbstopreload]'); await page.waitForTimeout(1500); reloaded = navs > before; }
      await ctx.close();
      return Object.assign(r, { gasGet, gasPost, errs, navs, reloaded });
    };
    for (const f of ['index_dev.html', 'customers.html', 'mobile.html']) {
      const r = await openStop(f, 'nofb');
      t('★★' + f + '：Firebase の部品が読めない時は「読み込めませんでした」で止まる', r.stop && r.backend === 'stopped' && /読み込めませんでした/.test(r.txt), r);
      t('★★' + f + '：古い保存先（GAS）へ1回も読みに行かない・書きに行かない', r.gasGet === 0 && r.gasPost === 0, { get: r.gasGet, post: r.gasPost });
      t('  ' + f + '：ログイン画面も予約も出ていない（案内だけ）', r.kids === 1 && r.txt.indexOf('担当者を選択') < 0, r.txt);
      t('  ' + f + '：「もう一度読み込む」で読み直す', r.btn && r.reloaded, { btn: r.btn, reloaded: r.reloaded });
    }
    {
      const r = await openStop('index_dev.html', 'nocfg');
      t('★設定のファイル（firebase_config.js）が読めない時も、同じように止まる', r.stop && r.backend === 'stopped' && r.gasGet === 0 && r.gasPost === 0, r);
    }
    {
      const r = await openStop('mobile.html', 'nofb', true);
      t('★スマホ：覚えていた変換結果で開いた時も止まり、読み直しをくり返さない（10秒見て0回）', r.stop && r.navs === 0 && r.gasGet === 0, { stop: r.stop, navs: r.navs, gasGet: r.gasGet });
    }
    {
      const r = await openStop('index_dev.html', 'gas');
      t('  保存先を GAS に書き換えた画面（緊急用・検査用）は、今までどおり GAS 版として動く', !r.stop && r.backend === 'gas' && r.gasGet >= 1, { stop: r.stop, backend: r.backend, gasGet: r.gasGet });
    }
  }

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
