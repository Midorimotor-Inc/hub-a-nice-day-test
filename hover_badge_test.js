// 吹き出しの中身の検査（v3.145.0・2026-12-02 ユーザー決定：代車管理＝イ案／週間カレンダー＝A案）
//   「代車管理で、代車・レンタカー、貸し出しているものの内容を、吹き出しに加えてください。整備なら整備、板金なら板金。バッジを入れてください。
//     また、週間スケジュールの吹き出しポップには、車種も入れてください」
//   ここで見ること：
//     ① 代車管理：帯をなぞった吹き出しに、つながっている予約の用件（バッジ＋言葉＋入庫の日）が出る
//        車検＝コースの色と字／整備＝作業のバッジ／つながっていない貸出はその旨
//     ② 週間カレンダー：整備のお名前・整備の内容・車検のバッジの吹き出しに「お名前　車種　ナンバー」が出る
//        車検のバッジも白い吹き出しにそろえた（ブラウザの素の title は使わない）
//   ★お名前・車はすべて架空。Firestore にはつながない。日付は今日から数える（決め打ちにしない）。
//   実行: node hover_badge_test.js     （SHOT=<保存先.png> で代車管理、SHOT2=<保存先.png> で週間カレンダーを撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8557, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 520)); } };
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
const md = x => (x.getMonth() + 1) + '/' + x.getDate();
const res = (id, user, a, b, more) => Object.assign({ id, user, fy: D(a).getFullYear(), fm: D(a).getMonth(), fd: D(a).getDate(), ty: D(b).getFullYear(), tm: D(b).getMonth(), td: D(b).getDate(), color: '#2563eb' }, more || {});
// ★休業日（第2火曜・祝日）に当たると週間カレンダーに予約が描かれないので、3日ぶん同じ形で入れて、描かれた日を使う。
const TAG = ['A', 'B', 'C'];
const insp = {}, sched = {};
[1, 2, 3].forEach((n, i) => {
  insp[dk(D(n))] = [{ name: '見本' + TAG[i] + ' 一郎', carType: 'スペーシア ギア', no: '4321', course: 2, time: '10:00', store: 'honten', seq: 1, bookingStatus: 'confirmed',
    loaner: i === 0 ? 'ハスラー (7074)' : '', loanerId: i === 0 ? 1 : null, rcvAt: Date.now() - 86400000, rcvBy: '受付 花子' }];
  sched[dk(D(n))] = {
    '13:00': { name: '整備' + TAG[i] + ' 二郎', carType: 'ハスラー', no: '7074', work: 'B', content: '右リアドア交換・リアバンパー塗装。部品の入荷待ち', store: 'honten', id: 100 + n, at: 1, rcvAt: Date.now() - 3600000, rcvBy: '受付 花子',
      loaner: i === 0 ? 'アルト (1234)' : '', loanerId: i === 0 ? 2 : null, rentalLabel: i === 1 ? '🔑 スペカス (8971)' : '', rentalCarId: i === 1 ? 'r1' : null },
    '16:00': { name: '車種なし' + TAG[i] + ' 六郎', carType: '', work: 'Q', content: '相談のみ', store: 'honten', id: 200 + n, at: 1 },
  };
});
const SEED = {
  [STOR + 'insp']: insp, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: sched, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'アルト', num: '1234' }, { id: 3, name: 'ワゴンR', num: '5521' }],
  [STOR + 'sanda-cars']: [{ id: 9, name: 'ラパン', num: '999' }], [STOR + 'rentalcars']: [{ id: 'r1', name: 'スペカス', num: '8971' }],
  [STOR + 'honten-lres']: {
    '1': { a: res(501, '見本A 一郎', 1, 2, { bookingKey: 'insp-' + dk(D(1)) + '-0', carName: 'ハスラー', carNum: '7074' }) },   // 車検（クイック）
    '2': { b: res(502, '整備A 二郎', 1, 1, { bookingKey: 'sched-' + dk(D(1)) + '-13:00', carName: 'アルト', carNum: '1234' }) }, // 整備（鈑金塗装）
    '3': { c: res(503, '手入力 四郎', 4, 5, { carName: 'ワゴンR', carNum: '5521' }),                                              // 予約とつながっていない
           d: res(504, '迷子 五郎', 7, 7, { bookingKey: 'insp-' + dk(D(3)) + '-5', carName: 'ワゴンR', carNum: '5521' }) },      // もとの予約が見つからない
  },
  [STOR + 'sanda-lres']: { '9': {} },
  [STOR + 'rres']: { 'r1': { x: res(601, '整備B 二郎', 2, 6, { carId: 'r1', bookingKey: 'sched-' + dk(D(2)) + '-13:00' }) } },
  [STOR + 'carban']: {}, [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
  [STOR + 'cf-index']: [],
};

(async () => {
  const SRC = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  head('⓪ 決まり');
  const wb = SRC.slice(SRC.indexOf('data-wcb={dk+'), SRC.indexOf('data-wcb={dk+') + 1800);
  t('★車検のバッジに素の title を付けていない（白い吹き出しと二重に出さない）', wb.length > 500 && !/\btitle=\{/.test(wb.slice(0, wb.indexOf('onClick='))) && wb.indexOf('data-wctxt=') > 0);

  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 1000 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const see = async (page, s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await see(page, ME.name); await click(page, ME.name); await click(page, 'でログイン');
  await see(page, 'スケジュール'); await page.waitForTimeout(1500);
  const before = await page.evaluate(stor => JSON.stringify(['insp', 'honten-sched', 'honten-lres', 'rres'].map(k => window.__fakeFb.get(stor + k))), STOR);

  // ── ① 代車管理 ──────────────────────────────────────────────────
  head('① 代車管理：帯の吹き出しに「何の用件の貸出か」（イ案）');
  await page.evaluate(() => { const b = [...document.querySelectorAll('button,a')].find(e => e.innerText.indexOf('代車管理') >= 0 && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(1800);
  t('代車管理が開く', await see(page, 'ワゴンR', 10000));
  const bandAt = (who) => page.evaluate(w => { for (const tr of [...document.querySelectorAll('tr')]) { const hit = [...tr.querySelectorAll('td')].find(td => (td.innerText || '').indexOf(w) >= 0 && td.getBoundingClientRect().width > 0 && td.getBoundingClientRect().width < 60); if (hit) { hit.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = hit.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; } } return null; }, who);
  const tipOf = async (who) => {
    await page.mouse.move(700, 20); await page.waitForTimeout(250);
    const c = await bandAt(who); if (!c) return null;
    await page.mouse.move(c.x, c.y); await page.waitForTimeout(450);
    return page.evaluate(() => { const e = document.querySelector('[data-lhovertip]'); if (!e) return null; const u = e.querySelector('[data-lhoveruse]'), b = e.querySelector('[data-lhoverbadge]'); const r = e.getBoundingClientRect();
      return { kind: e.getAttribute('data-lhovertip'), txt: e.innerText.replace(/\s+/g, ' ').trim(), use: u ? u.getAttribute('data-lhoveruse') : '', useTxt: u ? u.innerText.replace(/\s+/g, ' ').trim() : '', badge: b ? b.innerText.trim() : '', bg: b ? getComputedStyle(b).backgroundColor : '',
        pe: getComputedStyle(e).pointerEvents, pos: getComputedStyle(e).position, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, w: Math.round(r.width), sw: e.scrollWidth,
        order: (() => { const a = [...e.children]; return a.indexOf(e.querySelector('[data-lhoveruser]')) < a.indexOf(u); })() }; });
  };
  let tp = await tipOf('見本A');
  t('★★車検の貸出：コースのバッジ「ク」（クイックの青）と「クイック車検」が出る', !!tp && tp.use === 'insp' && tp.badge === 'ク' && tp.bg === 'rgb(29, 78, 216)' && /クイック車検/.test(tp.useTxt), tp);
  t('★入庫の日と時間が出る（◯/◯（曜） 10:00 入庫）', !!tp && tp.useTxt.indexOf(md(D(1)) + '（') >= 0 && /10:00 入庫/.test(tp.useTxt), tp && tp.useTxt);
  t('★今までの中身（車・期間・日数・お名前）はそのまま／用件はお名前の下', !!tp && /ハスラー（7074）/.test(tp.txt) && /2日間/.test(tp.txt) && /見本A 一郎 様/.test(tp.txt) && /クリックで編集・削除/.test(tp.txt) && tp.order, tp);
  t('★吹き出しは今までどおり（画面に対して出る・マウスの邪魔をしない・はみ出さない）', !!tp && tp.pos === 'fixed' && tp.pe === 'none' && tp.in && tp.sw <= tp.w + 1, tp);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); }
  tp = await tipOf('整備A');
  t('★★整備（鈑金塗装）の貸出：作業のバッジ「B」（鈑金の紫）と「鈑金塗装」が出る', !!tp && tp.use === 'sched' && tp.badge === 'B' && tp.bg === 'rgb(147, 51, 234)' && /鈑金塗装/.test(tp.useTxt) && tp.useTxt.indexOf(md(D(1)) + '（') >= 0 && /13:00/.test(tp.useTxt), tp);
  tp = await tipOf('整備B');
  t('★★レンタカーの貸出でも同じ（鈑金塗装の「B」）', !!tp && tp.kind === 'rental' && tp.use === 'sched' && tp.badge === 'B' && /鈑金塗装/.test(tp.useTxt) && tp.useTxt.indexOf(md(D(2)) + '（') >= 0, tp);
  tp = await tipOf('手入力');
  t('★予約とつながっていない貸出は、その旨が出る（バッジは出さない）', !!tp && tp.use === 'none' && tp.badge === '' && /予約とつながっていない貸出です/.test(tp.useTxt), tp);
  tp = await tipOf('迷子');
  t('★つながる先の予約が無い時は「もとの予約が見つかりません」', !!tp && tp.use === 'none' && /もとの予約が見つかりません/.test(tp.useTxt), tp);
  await page.mouse.move(700, 20); await page.waitForTimeout(300);

  // ── ② 週間カレンダー ────────────────────────────────────────────
  head('② 週間カレンダー：吹き出しに「お名前　車種　ナンバー」（A案）');
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.indexOf('週間カレンダー') >= 0 && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(1800);
  const dayIx = await page.evaluate(dks => dks.findIndex(d => !!document.querySelector('[data-wcb^="' + d + '/"]')), [1, 2, 3].map(n => dk(D(n))));
  t('週間カレンダーが開いて、車検のバッジが出ている', dayIx >= 0, dayIx);
  const DK = dk(D(dayIx + 1)), TG = TAG[Math.max(0, dayIx)];
  const wtip = () => page.evaluate(() => { const e = document.querySelector('[data-wtip]'); if (!e) return null; const c = e.querySelector('[data-wtipcar]'), ct = e.querySelector('[data-wtipcartype]'), no = e.querySelector('[data-wtipno]'); const st = getComputedStyle(e), r = e.getBoundingClientRect();
    return { txt: e.innerText.replace(/\s+/g, ' ').trim(), carline: c ? c.innerText.replace(/\s+/g, ' ').trim() : '', car: ct ? ct.innerText.trim() : '', no: no ? no.innerText.trim() : '', first: c ? [...e.children].indexOf(c) : -1,
      r: st.borderRadius, bc: st.borderTopColor, pe: st.pointerEvents, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  // 車検のバッジ
  const cb = '[data-wcb^="' + DK + '/"]';
  const attr = await page.evaluate(s => { const b = document.querySelector(s); return b ? { title: b.getAttribute('title'), txt: b.getAttribute('data-wctxt') || '' } : null; }, cb);
  t('★車検のバッジに素の吹き出し（title）は無い／同じ文は data-wctxt に入っている', !!attr && attr.title === null && attr.txt.indexOf('見本' + TG + ' 一郎 様') >= 0 && /クイック/.test(attr.txt) && /スペーシア ギア/.test(attr.txt), attr);
  await page.hover(cb); await page.waitForTimeout(450);
  let w = await wtip();
  t('★★車検のバッジをなぞると、白い吹き出しが出る（見出し「車検の予約」）', !!w && /車検の予約/.test(w.txt) && parseFloat(w.r) >= 10 && /8, 145, 178/.test(w.bc) && w.pe === 'none' && w.in, w);
  t('★★いちばん上に「コースの字　お名前　車種　ナンバー」', !!w && w.first === 1 && /^ク 見本. 一郎 様/.test(w.carline) && w.car === '🚗 スペーシア ギア' && w.no === 'No.4321', w);
  t('★入庫時間・コース・受け付けの記録もそのまま出る', !!w && /10:00 入庫/.test(w.txt) && /クイック車検/.test(w.txt) && /受け付け/.test(w.txt) && /受付 花子/.test(w.txt), w && w.txt);
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); }
  // 整備のお名前
  await page.mouse.move(5, 5); await page.waitForTimeout(250);
  await page.locator('[data-went="' + DK + '/13:00"] [data-wentnm]').first().hover(); await page.waitForTimeout(450);
  w = await wtip();
  t('★★整備のお名前をなぞると、車種とナンバーが出る（見出し「この予約の受け付け」）', !!w && /この予約の受け付け/.test(w.txt) && /^整備. 二郎 様/.test(w.carline) && w.car === '🚗 ハスラー' && w.no === 'No.7074' && /受け付け/.test(w.txt), w);
  // 整備の内容
  await page.mouse.move(5, 5); await page.waitForTimeout(250);
  await page.locator('[data-went="' + DK + '/13:00"] [data-wct]').first().hover(); await page.waitForTimeout(450);
  w = await wtip();
  t('★★整備の内容をなぞると、全文の上に「お名前　車種　ナンバー」が出る', !!w && /内容（全文）/.test(w.txt) && /^整備. 二郎 様/.test(w.carline) && w.car === '🚗 ハスラー' && w.no === 'No.7074' && /右リアドア交換・リアバンパー塗装。部品の入荷待ち/.test(w.txt), w);
  // 車種が入っていない予約
  await page.mouse.move(5, 5); await page.waitForTimeout(250);
  await page.locator('[data-went="' + DK + '/16:00"] [data-wentnm]').first().hover(); await page.waitForTimeout(450);
  w = await wtip();
  t('★車種・ナンバーが入っていない予約は、その札を出さない（お名前だけ）', !!w && /^車種なし. 六郎 様$/.test(w.carline) && w.car === '' && w.no === '', w);
  await page.mouse.move(5, 5); await page.waitForTimeout(300);
  t('★離れると吹き出しは消える', await page.evaluate(() => !document.querySelector('[data-wtip]')));

  head('③ 読むだけ');
  const after = await page.evaluate(stor => JSON.stringify(['insp', 'honten-sched', 'honten-lres', 'rres'].map(k => window.__fakeFb.get(stor + k))), STOR);
  t('★なぞっても、予約・貸出の中身は1文字も変わらない', before === after);
  t('PC：JSエラーなし', errs.length === 0, errs.slice(0, 3));

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
