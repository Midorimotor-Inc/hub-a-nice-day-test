// 代車管理：左右スクロールのバーを、いつも見える所に固定して出す（v3.159.0・2026-12-11 ユーザー指示）
//   「代車管理の左右スクロールバーを、固定で前面に出す」＝下取り管理の見本と同じ考え方。
//   ここで見ること：
//     ① 部品と決まり（ファイルの中身）
//     ② 開いた時：代車の表の下の端が画面に入っていなくても、バーが画面の下の端に出ている（表の前）
//     ③ バーを動かすと表が同じだけ動く／表が動くとバーが合わせる／バーの上のホイールで左右に動く
//     ④ 下までスクロール：代車のバーは表のすぐ下に落ち着き、レンタカーのバーが出る（2本は重ならない）
//     ⑤ 表の幅・行の高さは変えていない／月送りの後も合っている
//   ★お名前・車はすべて架空。Firestore にはつながない。日付は今日から数える。
//   実行: node loaner_hbar_test.js     （SHOT=<保存先.png>：開いた時／SHOT2=<保存先.png>：下までスクロールした時）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8602, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML_PC = process.env.HTML_PC || 'index_dev.html';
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
  try { sessionStorage.setItem('hub_currentUser', JSON.stringify({ uid: me.uid, name: me.name, store: { id: me.store }, role: me.role, email: me.email })); } catch (e) {}
};
const N0 = new Date(); N0.setHours(0, 0, 0, 0);
const D = plus => { const x = new Date(N0); x.setDate(x.getDate() + plus); return x; };
const dk = x => x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate();
const res = (id, user, a, b) => ({ id, user, fy: D(a).getFullYear(), fm: D(a).getMonth(), fd: D(a).getDate(), ty: D(b).getFullYear(), tm: D(b).getMonth(), td: D(b).getDate(), color: '#2563eb' });
// 車を多くして、表の下の端が画面に入らないようにする（本番の本店は代車 約30台）
const CARS = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: '代車' + (i + 1) + '号', num: String(1000 + i) }));
const RENTALS = Array.from({ length: 9 }, (_, i) => ({ id: 'r' + (i + 1), name: 'レンタ' + (i + 1) + '号', num: String(3000 + i) }));
const SEED = {
  [STOR + 'insp']: { [dk(D(0))]: [{ name: '予約 四郎', carType: 'ミラ', no: '4444', course: 2, time: '09:00', store: 'honten', seq: 1, bookingStatus: 'confirmed' }] },
  [STOR + 'insp-arch']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {}, [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: CARS, [STOR + 'sanda-cars']: [{ id: 9, name: 'ラパン', num: '999' }], [STOR + 'rentalcars']: RENTALS,
  [STOR + 'honten-lres']: { '1': { a: res(101, '架空 一郎', 1, 3) }, '29': { b: res(102, '架空 二郎', 2, 5) } },
  [STOR + 'sanda-lres']: { '9': {} }, [STOR + 'rres']: { r8: { c: res(201, '架空 三郎', 1, 4) } },
  [STOR + 'carban']: {}, [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [], [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'cf-index']: [],
};

(async () => {
  head('① 部品と決まり（ファイルの中身）');
  const SRC = fs.readFileSync(path.join(DIR, HTML_PC), 'utf8');
  // ★v3.175.0 から、鈑金の入金・粗利の管理表（ダッシュボード）にも1本（kind="bpn"）＝全部で3か所
  t('★バーの部品（HubHBar）があり、代車とレンタカーの2か所に置いてある（ほかは鈑金の管理表の1か所だけ）', /const HubHBar=/.test(SRC) && SRC.split('<HubHBar ').length - 1 === 3 && /<HubHBar targetRef=\{boxRef\} kind="bpn"/.test(SRC)
    && /<HubHBar targetRef=\{gridRef\} kind="loaner"/.test(SRC) && /<HubHBar targetRef=\{rentalScrollRef\} kind="rental"/.test(SRC));
  t('★表の入れ物は、もともとの横のバーを出さない（fix-hscroll）', /ref=\{gridRef\} className="fix-hscroll"/.test(SRC) && /ref=\{rentalScrollRef\} className="fix-hscroll"/.test(SRC)
    && /\.fix-hscroll::-webkit-scrollbar\{height:0/.test(SRC));
  t('★バーは position:sticky（画面の下の端に張り付く）', /\.hub-hbar\{position:sticky;bottom:4px;z-index:30/.test(SRC));
  t('★部品は保存にさわらない（読むだけ）', (() => { const a = SRC.indexOf('const HubHBar='); const b = SRC.indexOf('//  代車管理グリッド', a); const m = SRC.slice(a, b); return a > 0 && b > a && !/sSet|fbSet|fbTxn|writeVerified|persist|setSched|setLoaner/.test(m); })());

  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  // ★検査用のブラウザは、ふつうはスクロールバーを隠して動く（--hide-scrollbars）。隠したままだと「もともとのバーが出ていない」が
  //   いつも通ってしまい、つまみをマウスで引くこともできない。ここでは隠さずに動かす。
  const browser = await chromium.launch({ headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 820 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  const see = async (s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = s => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
  await page.goto('http://localhost:' + PORT + '/' + HTML_PC, { waitUntil: 'domcontentloaded' });
  await see(ME.name); await click(ME.name); await click('でログイン');
  await see('スケジュール'); await page.waitForTimeout(1500);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button,a')].find(e => e.innerText.indexOf('代車管理') >= 0 && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(2000);

  // 画面の中の位置をまとめて読む
  const look = () => page.evaluate(() => {
    const q = s => document.querySelector(s);
    const rc = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
    const one = k => {
      const w = q('[data-lhwrap="' + k + '"]'), b = q('[data-lhbar="' + k + '"]');
      if (!w || !b) return null;
      const br = b.getBoundingClientRect(), mid = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
      return { wrap: rc(w), bar: rc(b), shown: getComputedStyle(b).display !== 'none', float: b.classList.contains('float'),
        wSL: Math.round(w.scrollLeft), bSL: Math.round(b.scrollLeft), wMax: w.scrollWidth - w.clientWidth, bMax: b.scrollWidth - b.clientWidth,
        nativeBar: w.offsetHeight - w.clientHeight, front: !!mid && (mid === b || b.contains(mid)), sibling: !w.contains(b) && b.previousElementSibling === w };
    };
    let p = q('[data-lhwrap="loaner"]'); while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    return { vh: window.innerHeight, panel: p ? { ...rc(p), st: Math.round(p.scrollTop), max: p.scrollHeight - p.clientHeight } : null, L: one('loaner'), R: one('rental') };
  });
  const panelScroll = v => page.evaluate(val => { let p = document.querySelector('[data-lhwrap="loaner"]'); while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop = (val === 'end' ? p.scrollHeight : val); }, v);

  head('② 開いた時：表の下の端が見えていなくても、バーが画面の下の端に出ている');
  let s = await look();
  t('代車管理が開き、バーが2本ある（代車・レンタカー）', !!s.L && !!s.R, s);
  if (!s.L || !s.R) { console.log(NL + '結果: ' + pass + ' 合格 / ' + fail + ' 不合格'); await browser.close(); server.close(); process.exit(1); }
  t('（前提）代車の表の下の端は、画面に入っていない', s.L.wrap.bottom > s.vh, s.L.wrap);
  t('★★代車のバーが出ていて、画面の中（下の端）にある', s.L.shown && s.L.bar.bottom <= s.vh && s.L.bar.top > s.vh - 60, s.L.bar);
  t('★★バーは表の前に出ている（その場所のいちばん手前がバー）', s.L.front);
  t('★張り付いている印（影）が付いている', s.L.float);
  t('★バーの幅は表の入れ物と同じ', Math.abs(s.L.bar.w - s.L.wrap.w) <= 2 && Math.abs(s.L.bar.left - s.L.wrap.left) <= 2, [s.L.bar, s.L.wrap]);
  t('★バーは表の入れ物の【外】（すぐ後ろの兄弟）にある', s.L.sibling && s.R.sibling);
  t('★表の中のもともとの横のバーは出ていない（1本にまとめた）', s.L.nativeBar === 0 && s.R.nativeBar === 0, [s.L.nativeBar, s.R.nativeBar]);
  t('★開いた時の位置合わせ（本日が左から4列目）に、バーも合っている', s.L.wSL > 0 && Math.abs(s.L.wSL - s.L.bSL) <= 2, [s.L.wSL, s.L.bSL]);
  t('★バーの端から端までが、表の端から端までと同じ', Math.abs(s.L.wMax - s.L.bMax) <= 2 && s.L.wMax > 500, [s.L.wMax, s.L.bMax]);
  t('（レンタカーの表はまだ下＝レンタカーのバーは画面に出ていない）', s.R.bar.top >= s.vh - 4 || !s.R.shown, s.R.bar);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  head('③ バーを動かすと表が動く／表が動くとバーが合わせる');
  const before = s.L.wSL;
  await page.evaluate(() => { const b = document.querySelector('[data-lhbar="loaner"]'); b.scrollLeft = b.scrollLeft + 440; });
  await page.waitForTimeout(250); s = await look();
  t('★★バーを右へ 440 動かす → 代車の表が同じだけ動く', Math.abs(s.L.wSL - (before + 440)) <= 2, [before, s.L.wSL]);
  t('★レンタカーの表は動かない（表ごとに別のバー）', s.R.wSL === s.R.bSL || Math.abs(s.R.wSL - s.R.bSL) <= 2);
  await page.evaluate(() => { const w = document.querySelector('[data-lhwrap="loaner"]'); w.scrollLeft = 88; });
  await page.waitForTimeout(250); s = await look();
  t('★★表の側が動く → バーが合わせる', s.L.wSL === 88 && Math.abs(s.L.bSL - 88) <= 2, [s.L.wSL, s.L.bSL]);
  // 本物のマウス：バーのつまみを横に引く
  const b0 = s.L.bar, st0 = s.panel ? s.panel.st : 0;
  const thumbX = b0.left + 6 + (s.L.bSL / Math.max(1, s.L.bMax)) * (b0.w - 12) + 12;
  await page.mouse.move(thumbX, b0.top + b0.h / 2); await page.mouse.down(); await page.mouse.move(thumbX + 120, b0.top + b0.h / 2, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300); s = await look();
  t('★★本物のマウスでつまみを右へ引く → 表が右へ動く', s.L.wSL > 88 + 100, [s.L.wSL, s.L.bSL, Math.round(thumbX), b0]);
  const w1 = s.L.wSL;
  await page.mouse.move(b0.left + b0.w / 2, b0.top + b0.h / 2); await page.mouse.wheel(0, 300);
  await page.waitForTimeout(300); s = await look();
  t('★バーの上でホイールを回す → 表が左右に動く（画面は上下に動かない）', s.L.wSL > w1 + 100 && (s.panel ? s.panel.st : 0) === st0, [w1, s.L.wSL, st0, s.panel && s.panel.st]);
  t('★動かした後も、バーと表は同じ位置', Math.abs(s.L.wSL - s.L.bSL) <= 2, [s.L.wSL, s.L.bSL]);

  head('④ 下までスクロール：代車のバーは表のすぐ下／レンタカーのバーが出る');
  t('（前提）代車管理の画面は上下にスクロールできる', !!s.panel && s.panel.max > 100, s.panel);
  // レンタカーの表の頭だけが見える所
  await page.evaluate(() => { const r = document.querySelector('[data-lhwrap="rental"]'); let p = r; while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop += r.getBoundingClientRect().top - (window.innerHeight - 190); });
  await page.waitForTimeout(400); s = await look();
  t('★レンタカーの表の頭が見えた所：代車のバーは表のすぐ下に落ち着く（影なし）', s.L.shown && Math.abs(s.L.bar.top - s.L.wrap.bottom) <= 2 && !s.L.float, [s.L.bar, s.L.wrap, s.L.float]);
  t('★★同じ所：レンタカーのバーが画面の下の端に出ている（表の前・影つき）', s.R.shown && s.R.bar.bottom <= s.vh && s.R.wrap.bottom > s.vh && s.R.front && s.R.float, [s.R.bar, s.R.wrap, s.R.float, s.R.front]);
  t('★2本のバーは重ならない', s.L.bar.bottom <= s.R.bar.top, [s.L.bar, s.R.bar]);
  const r0 = s.R.wSL;
  await page.evaluate(() => { const b = document.querySelector('[data-lhbar="rental"]'); b.scrollLeft = b.scrollLeft + 220; });
  await page.waitForTimeout(250); s = await look();
  t('★★レンタカーのバーを右へ 220 → レンタカーの表が同じだけ動く（代車の表は動かない）', Math.abs(s.R.wSL - (r0 + 220)) <= 2 && Math.abs(s.L.wSL - s.L.bSL) <= 2, [r0, s.R.wSL]);
  await panelScroll('end'); await page.waitForTimeout(400); s = await look();
  t('★いちばん下：レンタカーのバーは表のすぐ下（影なし）', s.R.shown && Math.abs(s.R.bar.top - s.R.wrap.bottom) <= 2 && !s.R.float && s.R.bar.bottom <= s.vh, [s.R.bar, s.R.wrap, s.R.float]);
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });

  head('⑤ 表の形は変えていない／月送りの後も合っている');
  await panelScroll(0); await page.waitForTimeout(300);
  const shape = await page.evaluate(() => {
    const th = document.querySelector('[data-lhwrap="loaner"] thead th[data-ldaynum]'), nm = document.querySelector('[data-lhwrap="loaner"] tbody tr td'), rn = document.querySelector('[data-lhwrap="rental"] tbody tr td');
    return { day: th ? Math.round(th.getBoundingClientRect().width) : 0, name: nm ? Math.round(nm.getBoundingClientRect().width) : 0, rowH: nm ? Math.round(nm.parentElement.getBoundingClientRect().height) : 0, rname: rn ? Math.round(rn.getBoundingClientRect().width) : 0 };
  });
  t('★車名の列（代車100px／レンタカー120px）・1日44px・行の高さ40px のまま', shape.name === 100 && shape.rname === 120 && shape.day === 44 && shape.rowH === 40, shape);
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="loaner:next"]'); if (b) b.click(); });
  await page.waitForTimeout(900); s = await look();
  t('★月を送った後も、バーが出ていて表と同じ位置・同じ幅', s.L.shown && Math.abs(s.L.wSL - s.L.bSL) <= 2 && Math.abs(s.L.wMax - s.L.bMax) <= 2, [s.L.wSL, s.L.bSL, s.L.wMax, s.L.bMax]);
  await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(500); s = await look();
  t('★画面の大きさを変えても、幅と端から端までが合う', Math.abs(s.L.bar.w - s.L.wrap.w) <= 2 && Math.abs(s.L.wMax - s.L.bMax) <= 2 && s.L.bar.bottom <= s.vh, [s.L.bar, s.L.wrap, s.L.wMax, s.L.bMax]);
  t('★JSエラーなし', errs.length === 0, errs.slice(0, 3));

  console.log(NL + '結果: ' + pass + ' 合格 / ' + fail + ' 不合格');
  await browser.close(); server.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
