// bp_add_test.js ── 管理表だけの行（スケジュールに予約の無い車を「＋ 追加」で足す）（v3.183.0・2026-12-27）
//   見ること：① 各店のいちばん下に「＋ 追加」・やめたら／お名前なしでは1文字も書かない
//             ② 足す → 月ごとの入れ物（bpx-YYYY-MM）と索引（bpx-index）にだけ入る・スケジュールには1文字も書かない
//             ③ 金額・案件・消す／戻す は予約の行と同じように使える
//             ④ 「✎ 直す」：お名前・店／入庫日を別の月へ（新しい月へ入り、古い月から外れる・金額は残る）
//             ⑤ ほかの人が足した行を巻き添えにしない／行が無くなっていたら書かずに知らせる／同じ番号が2つの月にある時は新しい方だけ
//             ⑥ 開き直しても出る・操作履歴に残る・時点保存のキーに入る
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_add_test.js      SHOT=<保存先.png>（入力の窓）・SHOT2=<保存先.png>（足した後の表）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8615, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 620)); } };
const head = s => console.log(NL + '■ ' + s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'k1', name: '検査　太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date(); now.setHours(0, 0, 0, 0);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const T0 = dk(now), TODAY = iso(now), YM = TODAY.slice(0, 7);
const PREV = new Date(now.getFullYear(), now.getMonth() - 1, 10), YMP = iso(PREV).slice(0, 7);
const B = (name, car, no, extra) => Object.assign({ name, carType: car, no, work: 'B', qkind: [], content: '鈑金の検査', staff: '検査　太郎', bookingStatus: 'new' }, extra || {});
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [T0]: { '09:00': B('鈑金　一郎', 'ハスラー', '1234', { store: 'honten', at: 1001, id: 1001, bp: { anken: 'taibutsu', hoken: 'みほん損害保険' }, bpn: { kyo: 100000 } }) } },
  [STOR + 'sanda-sched']: { [T0]: { '10:00': B('鈑金　三郎', 'ソリオ', '7777', { store: 'sanda', at: 1003, id: 1003 }) } },
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
  // 前の月に、前から入っている管理表だけの行（三田店・金額あり・入金まだ）
  [STOR + 'bpx-index']: { [YMP]: 1 },
  [STOR + 'bpx-' + YMP]: { x0seed0001: { st: 'sanda', inD: iso(PREV), name: '表だけ　零子', carType: 'ワゴンR', no: '5050', work: 'B', at: 1, u: 1, bpn: { kyo: 50000 }, loaner: 'アルト (2222)', rentalLabel: 'スペカス (1741)', zzz: '知らない項目' } },
};

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8'), mob = fs.readFileSync(path.join(DIR, 'mobile.html'), 'utf8'), kc = fs.readFileSync(path.join(DIR, 'fb_snap_keycheck.js'), 'utf8');
  const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), b0 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
  const blk = a0 >= 0 && b0 > a0 ? src.slice(a0, b0).split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL) : '';
  t('管理表の部品の中から、保存の関数（fbTxn／fbSet／sSet／sGet）をじかに呼んでいない', blk.length > 1000 && !/\b(fbTxn|fbSet|sSet|sGet)\(/.test(blk));
  t('書くのは fbTxn（サーバーの今の中身に当てる）・月の入れ物を丸ごと置き換えていない', /const bpxTxn=async\(ym,fn\)=>\{[^\n]*\n\s*const r=await fbTxn\(bpxKey\(ym\),/.test(src) && !/sSet\(bpxKey\(/.test(src) && !/fbSet\(bpxKey\(/.test(src));
  t('時点保存のキーに索引（bpx-index）と月の入れ物が入る（PC・スマホ・道具の3か所）', [src, mob, kc].every(s => s.indexOf("'bpven','bpx-index'];") >= 0 && s.indexOf("add(STOR + 'bpx-' + ym);") >= 0));
  t('入力の窓に PC で使わない部品が無い（select・type=number/date/tel・inputMode・confirm）', (() => { const a = src.indexOf('const BpnAddModal=memo('), b = src.indexOf('const BpnVenEdit=memo('); const p = a >= 0 && b > a ? src.slice(a, b) : ''; return p.length > 500 && !/<select|type="(number|date|tel)"|inputMode|window\.confirm/.test(p); })());
  // 形を整える決まり（部品をそのまま取り出して動かす）
  { const m = src.match(/const bpxYmOk=[\s\S]*?\nconst bpxPick=[\s\S]*?\n  return best; \};\n/);
    let f = null; try { f = m ? new Function('bpnIsoOf', 'bpClean', 'bpnClean', 'BP_WORK', 'bpnOutOf', m[0] + 'return {bpxClean,bpxPick,bpxIdOk,bpxYmOk,bpxNewId,bpxBase};')(s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s : '', v => (v && Object.keys(v).length) ? v : null, v => (v && Object.keys(v).length) ? v : null, 'B', () => '') : null; } catch (e) { f = null; }
    t('  決まり：お名前・入庫日の無い行は落とす／空の項目は持たない／番号の形', !!f && f.bpxClean({ st: 'x', inD: '2026-12-01', name: ' あ ', carType: '', no: '' }) && JSON.stringify(f.bpxClean({ st: 'x', inD: '2026-12-01', name: ' あ ', carType: '', no: '' })) === JSON.stringify({ st: 'honten', inD: '2026-12-01', name: 'あ', work: 'B' }) && f.bpxClean({ inD: '2026-12-01' }) === null && f.bpxClean({ name: 'あ' }) === null && f.bpxIdOk(f.bpxNewId()) && !f.bpxIdOk('09:00') && f.bpxYmOk('2026-12') && !f.bpxYmOk('2026-13'));
    const pk = f ? f.bpxPick({ '2026-11': { xaaaaaa1: { inD: '2026-11-05', name: '古', u: 5 } }, '2026-12': { xaaaaaa1: { inD: '2026-12-05', name: '新', u: 9 }, xbbbbbb2: { inD: '2026-12-06', name: '別', u: 1 } } }) : {};
    t('  決まり：同じ番号が2つの月にある時は、直した時刻の新しい方', !!f && pk.xaaaaaa1 && pk.xaaaaaa1.ym === '2026-12' && pk.xaaaaaa1.r.name === '新' && pk.xbbbbbb2 && pk.xbbbbbb2.ym === '2026-12', pk);
    const bs = f ? f.bpxBase({ st: 'sanda', inD: '2026-12-02', name: '直した', hoken: '' }, { st: 'honten', inD: '2026-12-01', name: '元', bp: { anken: 'sharyo', hoken: '前の会社' }, bpn: { kyo: 1 }, at: 7 }) : {};
    { const c = f ? f.bpxClean({ st: 'sanda', inD: '2026-12-01', name: 'あ', loaner: ' アルト (2222) ', rentalLabel: 'スペカス (1741)', zzz: 1 }) : null;
      const e = f ? f.bpxClean({ ...f.bpxBase({ st: 'honten', inD: '2026-12-03', name: '直した' }, { st: 'sanda', inD: '2026-12-01', name: '元', loaner: 'アルト (2222)', rentalLabel: 'スペカス (1741)' }), u: 9 }) : null;
      t('  決まり：工場代車・BPレンタカーの字は持ち続ける（直した後も）・知らない項目は落とす（v3.183.1）', !!c && c.loaner === 'アルト (2222)' && c.rentalLabel === 'スペカス (1741)' && !('zzz' in c) && !!e && e.name === '直した' && e.loaner === 'アルト (2222)' && e.rentalLabel === 'スペカス (1741)' && !('loaner' in f.bpxClean({ st: 'x', inD: '2026-12-01', name: 'あ' })), [c, e]); }
    t('  決まり：直す時、金額（bpn）と案件（bp）は残す・保険会社は窓の中身どおり', !!f && bs.name === '直した' && bs.st === 'sanda' && bs.bpn.kyo === 1 && bs.bp.anken === 'sharyo' && !('hoken' in bs.bp) && bs.at === 7, bs); }

  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(HTML, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); rs.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; Object.keys(s).forEach(k=>window.__fakeFb.set(k,s[k])); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const errs = []; let dialogs = 0;
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String((e.stack || e.message || e)).slice(0, 400))); page.on('dialog', d => { dialogs++; d.accept().catch(() => {}); });
  const W = ms => page.waitForTimeout(ms);
  const open = async () => {
    await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください') || !!document.querySelector('[data-dashtile="bpn"]'), null, { timeout: 60000 }).catch(() => {});
    if (!(await page.$('[data-dashtile="bpn"]'))) {
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); }); await W(300);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
      await page.waitForSelector('[data-dashtile="bpn"]', { timeout: 30000 });
    }
    await W(1500);
  };
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const put = (k, v) => page.evaluate(([k, v]) => window.__fakeFb.set(k, v), [STOR + k, v]);
  const J = v => JSON.stringify(v);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('tr[data-bpnrow]')].map(tr => { const id = tr.getAttribute('data-bpnrow'); const nm = tr.querySelector('[data-bpnname]'); let st = ''; let p = tr.previousElementSibling; while (p) { if (p.hasAttribute('data-bpnstore')) { st = p.getAttribute('data-bpnstore'); break; } p = p.previousElementSibling; }
    return { id, st, name: nm ? nm.getAttribute('data-bpnnameraw') : '', edit: !!tr.querySelector('[data-bpnxedit]'), go: !!tr.querySelector('[data-bpngo]') }; }));
  const fill = async (k, v) => { const e = await page.$('[data-bpnxf="' + k + '"]'); await e.click(); await e.fill(v); };
  const modal = () => page.evaluate(() => { const m = document.querySelector('[data-bpnxmodal]'); if (!m) return null; const o = { mode: m.getAttribute('data-bpnxmodal'), st: (m.querySelector('[data-bpnxst][data-on="1"]') || { getAttribute: () => '' }).getAttribute('data-bpnxst'), msg: (m.querySelector('[data-bpnxmsg]') || {}).innerText || '', day: (m.querySelector('[data-bpnxday]') || { getAttribute: () => '' }).getAttribute('data-bpnxday') };
    m.querySelectorAll('[data-bpnxf]').forEach(e => { o[e.getAttribute('data-bpnxf')] = e.value; }); return o; });
  const typeK = async (k, v) => { const e = await page.$('[data-bpnk="' + k + '"]'); await e.click(); await e.fill(''); await page.keyboard.type(v); await page.keyboard.press('Tab'); await W(900); };
  const ymNow = () => page.evaluate(() => document.querySelector('[data-bpnym]').getAttribute('data-bpnym'));

  head('① 各店のいちばん下に「＋ 追加」／やめた時・お名前なしでは書かない');
  await open();
  const tile0 = await page.evaluate(() => document.querySelector('[data-dashtile="bpn"]').innerText.replace(/\s+/g, ' '));
  await page.click('[data-dashtile="bpn"]'); await page.waitForSelector('[data-bpntable]', { timeout: 20000 }); await W(1200);
  const sched0 = J([await get('honten-sched'), await get('sanda-sched')]);
  const pos = await page.evaluate(() => ['honten', 'sanda'].map(st => { const r = document.querySelector('tr[data-bpnaddrow="' + st + '"]'); if (!r) return null; const p = r.previousElementSibling, n = r.nextElementSibling, b = r.querySelector('[data-bpnadd]').getBoundingClientRect(), bx = document.querySelector('[data-bpnbox]').getBoundingClientRect();
    return { prevIsRow: !!p && p.hasAttribute('data-bpnsub'), nextIsSum: !!n && n.getAttribute('data-bpnsum') === st, txt: r.innerText.trim(), left: Math.round(b.left - bx.left), w: Math.round(b.width) }; }));
  t('本店・三田店それぞれ、行のいちばん下（合計の上）に「＋ 追加」がある', pos.every(p => p && p.prevIsRow && p.nextIsSum && p.txt === '＋ 追加' && p.left >= 0 && p.left < 40), pos);
  await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); b.scrollLeft = 99999; }); await W(200);
  t('  表を右へ送っても「＋ 追加」は左に見えている', await page.evaluate(() => { const b = document.querySelector('[data-bpnadd="honten"]').getBoundingClientRect(), bx = document.querySelector('[data-bpnbox]').getBoundingClientRect(); return b.left >= bx.left && b.right <= bx.right; }));
  await page.evaluate(() => { document.querySelector('[data-bpnbox]').scrollLeft = 0; });
  await page.click('[data-bpnadd="honten"]'); await W(400);
  let m = await modal();
  t('押すと入力の窓が開く：店＝本店・入庫日＝きょう・受付担当者＝自分', !!m && m.mode === 'add' && m.st === 'honten' && m.day === TODAY && m.staff === '検査　太郎' && m.name === '', m);
  if (process.env.SHOT) { await fill('name', '表だけ　花子'); await fill('carType', 'タント'); await fill('plate', '神戸 580 か 4321'); await page.screenshot({ path: process.env.SHOT }); await fill('name', ''); await fill('carType', ''); await fill('plate', ''); }
  await page.click('[data-bpnxcancel]'); await W(400);
  t('「やめる」→ 窓が閉じて、1文字も書かれていない', !(await modal()) && (await get('bpx-' + YM)) === null && J(await get('bpx-index')) === J({ [YMP]: 1 }));
  await page.click('[data-bpnadd="honten"]'); await W(300);
  await fill('carType', 'タント'); await page.click('[data-bpnxsave]'); await W(500);
  m = await modal();
  t('お名前なしで保存 → 知らせが出て、書かない', !!m && /お名前/.test(m.msg) && (await get('bpx-' + YM)) === null, m);
  await fill('inD', 'あした'); await fill('name', '表だけ　花子'); await page.click('[data-bpnxsave]'); await W(500);
  m = await modal();
  t('入庫日が読めない時も、知らせが出て、書かない', !!m && /入庫日/.test(m.msg) && (await get('bpx-' + YM)) === null, m);

  head('② 足す → 月ごとの入れ物と索引にだけ入る（スケジュールには書かない）');
  await page.click('[data-bpnxtoday]'); await fill('plate', '神戸 580 か 4321');
  const insNm = await page.evaluate(() => { const b = document.querySelector('[data-bpnxins]'); if (!b) return ''; b.click(); return b.getAttribute('data-bpnxins'); }); await W(200);
  await page.click('[data-bpnxsave]'); await W(1500);
  t('窓が閉じる', !(await modal()));
  let box = await get('bpx-' + YM), ids = Object.keys(box || {}), XID = ids[0] || '', ID = 'x|' + YM + '|' + XID, r0 = (box || {})[XID] || {};
  t('月の入れ物（bpx-' + YM + '）に1件：店・入庫日・お名前・車名・ナンバー（4つに分けて）・担当者・保険会社', ids.length === 1 && /^x[0-9a-z]{6,24}$/.test(XID) && r0.st === 'honten' && r0.inD === TODAY && r0.name === '表だけ　花子' && r0.carType === 'タント' && r0.noChi === '神戸' && r0.noBun === '580' && r0.noKana === 'か' && r0.no === '4321' && r0.staff === '検査　太郎' && r0.work === 'B' && !!insNm && r0.bp && r0.bp.hoken === insNm && r0.by === '検査　太郎' && r0.at > 0 && r0.u === r0.at, r0);
  t('索引（bpx-index）に今月が足された（前の月はそのまま）', J(await get('bpx-index')) === J({ [YMP]: 1, [YM]: 1 }), await get('bpx-index'));
  t('★スケジュール（両店の整備）は1文字も変わっていない', J([await get('honten-sched'), await get('sanda-sched')]) === sched0);
  let rs = await rows(), mine = rs.find(x => x.id === ID);
  t('表の本店の所に出る・「✎ 直す」がある・「📅 予約へ」は無い（予約の行には「予約へ」がある）', !!mine && mine.st === 'honten' && mine.name === '表だけ　花子' && mine.edit && !mine.go && rs.filter(x => !x.edit && x.go).length === 2 && rs.length === 3, rs);
  t('  ナンバーは2行・店の件数に入る', await page.evaluate(id => { const p = document.querySelector('[data-bpnplate="' + id + '"]'); const s = document.querySelector('[data-bpnstorename="honten"]'); return !!p && p.getAttribute('data-bpnplaten') === '2' && /2 件/.test(s.innerText); }, ID));
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });

  head('③ 金額・案件・消す／戻す は、予約の行と同じように使える');
  await typeK(ID + ':kyo', '88000'); await typeK(ID + ':p:0:w', 'みほん部品'); await typeK(ID + ':p:0:a', '20000');
  box = await get('bpx-' + YM);
  t('協定額・部品外注を打つ → その行の bpn に入る', box[XID].bpn && box[XID].bpn.kyo === 88000 && J(box[XID].bpn.parts) === J([{ w: 'みほん部品', a: 20000 }]) && box[XID].name === '表だけ　花子', box[XID]);
  await page.click('[data-bpnankbtn="' + ID + '"]').catch(() => {}); await W(300);
  await page.click('[data-bpnankpick="' + ID + ':s5"]').catch(() => {}); await W(1200);
  box = await get('bpx-' + YM);
  t('案件のボタン（車両保険・免責5万）→ その行の bp に入る・保険会社は残る', box[XID].bp && box[XID].bp.anken === 'sharyo' && String(box[XID].bp.menseki) === '5' && box[XID].bp.hoken === insNm && box[XID].bpn.kyo === 88000, box[XID].bp);
  t('  支払者に保険会社が出る（見せるだけ＝書き込まない）・合計に入る', await page.evaluate(([id, nm]) => { const e = document.querySelector('[data-bpnk="' + id + ':l:0:p"]'), c = document.querySelector('[data-bpnpay="' + id + ':0"]'), sum = document.querySelector('tr[data-bpnsum="honten"]'); return !!e && e.value === nm && !!c && c.getAttribute('data-bpnpayauto') === '1' && /188,000/.test(sum.innerText); }, [ID, insNm]) && !((await get('bpx-' + YM))[XID].bpn.ln));
  await page.click('[data-bpndel="' + ID + '"]'); await W(300); await page.click('[data-bpndelyes="' + ID + '"]'); await W(1200);
  box = await get('bpx-' + YM); rs = await rows();
  t('🗑 →「消す」→ 表から外れる（行は消さない＝off の印だけ・金額は残る）', !rs.find(x => x.id === ID) && box[XID] && box[XID].bpn.off === 1 && box[XID].bpn.kyo === 88000, box[XID] && box[XID].bpn);
  await page.click('[data-bpnfilt="off"]'); await W(400); await page.click('[data-bpnundel="' + ID + '"]'); await W(1200);
  box = await get('bpx-' + YM); rs = await rows();
  t('「消した分」→「↩ 戻す」→ 表に戻る', !!rs.find(x => x.id === ID) && !box[XID].bpn.off, rs);
  t('★ここまで、スケジュールは1文字も変わっていない', J([await get('honten-sched'), await get('sanda-sched')]) === sched0);

  head('④ 「✎ 直す」：お名前・店／入庫日を別の月へ');
  await page.click('[data-bpnxedit="' + ID + '"]'); await W(400);
  m = await modal();
  t('窓に、いまの中身が入っている（ナンバーは1つの字に）', !!m && m.mode === 'edit' && m.st === 'honten' && m.name === '表だけ　花子' && m.carType === 'タント' && m.plate === '神戸580か4321' && m.hoken === insNm && m.day === TODAY, m);
  await fill('name', '表だけ　花代'); await page.click('[data-bpnxst="sanda"]'); await page.click('[data-bpnxsave]'); await W(1500);
  box = await get('bpx-' + YM); rs = await rows(); mine = rs.find(x => x.id === ID);
  t('お名前と店を直す → 三田店の所へ移る・金額と案件は残る・番号は同じ', !(await modal()) && !!mine && mine.st === 'sanda' && mine.name === '表だけ　花代' && box[XID].st === 'sanda' && box[XID].bpn.kyo === 88000 && box[XID].bp.anken === 'sharyo' && box[XID].noKana === 'か' && box[XID].u >= box[XID].at && Object.keys(box).length === 1, box[XID]);
  await page.click('[data-bpnxedit="' + ID + '"]'); await W(400);
  const PD = new Date(now.getFullYear(), now.getMonth() - 1, 20), PISO = iso(PD);
  await fill('inD', PD.getFullYear() + '/' + (PD.getMonth() + 1) + '/' + PD.getDate()); await W(200);
  t('  入庫日を打つと、読んだ日が横に出る', (await modal()).day === PISO, await modal());
  await page.click('[data-bpnxsave]'); await W(2000);
  const boxN = await get('bpx-' + YM), boxP = await get('bpx-' + YMP), ID2 = 'x|' + YMP + '|' + XID;
  t('入庫日を前の月へ → 前の月の入れ物へ入り、今月の入れ物から外れる（金額は残る・前からの行はそのまま）', boxP[XID] && boxP[XID].inD === PISO && boxP[XID].bpn.kyo === 88000 && boxP[XID].name === '表だけ　花代' && !!boxP.x0seed0001 && boxP.x0seed0001.name === '表だけ　零子' && !boxN[XID], [boxN, boxP]);
  rs = await rows();
  const mv = await page.evaluate(() => { const b = document.querySelector('[data-bpnmoved]'); return b ? b.innerText : ''; });
  t('今月の表から出て、「→ ◯月へ移りました」と知らせる', !rs.find(x => x.name === '表だけ　花代') && /移りました/.test(mv), [rs, mv]);
  await page.click('[data-bpnmoved]'); await W(900);
  rs = await rows();
  t('知らせを押すと前の月が開き、その行と、前からの行（零子）が出る', (await ymNow()) === YMP && !!rs.find(x => x.id === ID2 && x.st === 'sanda') && !!rs.find(x => x.name === '表だけ　零子' && x.edit), rs);
  { const car = await page.evaluate(id => { const tr = document.querySelector('tr[data-bpnrow="' + id + '"]'); const g = k => tr && tr.querySelector('[data-bpn' + k + ']') ? tr.querySelector('[data-bpn' + k + ']').textContent.trim() : null; return tr ? { dn: g('carname="dai"'), dno: g('carno="dai"'), rn: g('carname="ren"'), rno: g('carno="ren"'), k3: (document.querySelector('[data-bpnkindcell="' + id + ':3"]') || { getAttribute: () => null }).getAttribute('data-bpnkindauto') } : null; }, 'x|' + YMP + '|x0seed0001');
    t('管理表だけの行が持っている 工場代車・BPレンタカー の字が、表に出る（車名／ナンバーの2行）（v3.183.1）', !!car && car.dn === 'アルト' && car.dno === '2222' && car.rn === 'スペカス' && car.rno === '1741', car); }

  head('④-2 マスを押して直す／鈑金修理代・免責代も打てる（v3.186.0）');
  { const IDS = 'x|' + YMP + '|x0seed0001', bx = async () => (await get('bpx-' + YMP)).x0seed0001;
    const focK = () => page.evaluate(() => { const e = document.activeElement; return e ? e.getAttribute('data-bpnxf') : null; });
    const cellTxt = k => page.evaluate(([id, k]) => { const e = document.querySelector('[data-bpncarid="' + id + '"][data-bpncar="' + k + '"]'); return e ? e.textContent.trim() : null; }, [IDS, k]);
    const vk = k => page.evaluate(k => { const e = document.querySelector('[data-bpnk="' + k + '"]'); return e ? e.value : null; }, k);
    const bad = k => page.evaluate(k => { const e = document.querySelector('[data-bpnk="' + k + '"]'); return e ? e.getAttribute('data-bpnbad') : null; }, k);
    const b0 = J(await bx());
    await page.click('[data-bpnname="' + IDS + '"]'); await W(450); m = await modal();
    t('★お名前のマスを押す →「直す」の窓が、お名前の欄から開く・工場代車とBPレンタカーの字も入っている', !!m && m.mode === 'edit' && m.name === '表だけ　零子' && (await focK()) === 'name' && m.loaner === 'アルト (2222)' && m.rentalLabel === 'スペカス (1741)', [m, await focK()]);
    await page.click('[data-bpnxcancel]'); await W(300);
    const fk = [];
    for (const [sel, want] of [['[data-bpnplate="' + IDS + '"]', 'plate'], ['[data-bpnstaff="' + IDS + '"]', 'staff'], ['[data-bpncarid="' + IDS + '"][data-bpncar="ren"]', 'rentalLabel']]) {
      await page.click(sel); await W(450); fk.push((await focK()) === want && !!(await modal())); await page.click('[data-bpnxcancel]'); await W(300); }
    t('  ナンバー・受付担当者・BPレンタカーのマスも、その欄から開く', fk.length === 3 && fk.every(Boolean), fk);
    await page.click('[data-bpncarcell="' + IDS + '"]', { position: { x: 12, y: 8 } }); await W(350);
    const hasCarBtn = !!(await page.$('[data-bpnxcar="' + IDS + '"]')); if (hasCarBtn) { await page.click('[data-bpnxcar="' + IDS + '"]'); await W(450); }
    t('  車名のマスは今までどおりボディ色の札 → 札の中の「✎ 車名を直す」で、車名の欄から開く', hasCarBtn && (await focK()) === 'carType' && !(await page.$('[data-bpnbodypop]')), [hasCarBtn, await focK()]);
    await page.click('[data-bpnxcancel]'); await W(300);
    t('★やめた時は1文字も書かない', J(await bx()) === b0, await bx());
    await page.click('[data-bpncarid="' + IDS + '"][data-bpncar="dai"]'); await W(450);
    const f1 = await focK(); await fill('loaner', 'ハスラー (3333)'); await page.click('[data-bpnxsave]'); await W(1500);
    let r = await bx();
    t('★工場代車のマスを押して直す → その字だけ変わる（BPレンタカー・金額・お名前はそのまま）', f1 === 'loaner' && r.loaner === 'ハスラー (3333)' && r.rentalLabel === 'スペカス (1741)' && r.bpn.kyo === 50000 && r.name === '表だけ　零子' && /ハスラー/.test(await cellTxt('dai')) && /3333/.test(await cellTxt('dai')), [f1, r, await cellTxt('dai')]);
    await page.click('[data-bpncarid="' + IDS + '"][data-bpncar="ren"]'); await W(450); await fill('rentalLabel', ''); await page.click('[data-bpnxsave]'); await W(1500);
    r = await bx();
    t('  BPレンタカーを空にして保存 → その字が消える（工場代車は残る）', !('rentalLabel' in r) && r.loaner === 'ハスラー (3333)' && (await cellTxt('ren')) === '', [r, await cellTxt('ren')]);
    await page.click('[data-bpnxedit="' + IDS + '"]'); await W(450); await fill('staff', '検査　次郎'); await page.click('[data-bpnxsave]'); await W(1500);
    r = await bx();
    t('  「✎ 直す」から受付担当者だけ直しても、工場代車の字は消えない', r.staff === '検査　次郎' && r.name === '表だけ　零子' && r.loaner === 'ハスラー (3333)', r);
    await typeK(IDS + ':a0', '70000'); r = await bx();
    t('★鈑金修理代を打つ → 協定額がその額になる（免責なし）', r.bpn.kyo === 70000 && (await vk(IDS + ':kyo')) === '70,000' && (await vk(IDS + ':a0')) === '70,000', [r.bpn, await vk(IDS + ':kyo')]);
    await typeK(IDS + ':a1', '50000'); r = await bx();
    t('★免責代を打つ → 鈑金の詳細の免責（5万）に入る・協定額はそのまま＝鈑金修理代 20,000', r.bp && String(r.bp.menseki) === '5' && r.bpn.kyo === 70000 && (await vk(IDS + ':a0')) === '20,000' && (await vk(IDS + ':a1')) === '50,000', [r.bp, r.bpn, await vk(IDS + ':a0')]);
    await typeK(IDS + ':a0', '100000'); r = await bx();
    t('  免責がある時に鈑金修理代を打つ → 協定額＝打った額＋免責代（150,000）', r.bpn.kyo === 150000 && (await vk(IDS + ':kyo')) === '150,000' && (await vk(IDS + ':a0')) === '100,000' && String(r.bp.menseki) === '5', [r.bpn, r.bp]);
    await typeK(IDS + ':a1', '55000'); r = await bx();
    t('  免責代は1万円きざみ：55,000 は入らない（赤くなる・保存しない）', (await bad(IDS + ':a1')) === '1' && String(r.bp.menseki) === '5', [await bad(IDS + ':a1'), r.bp]);
    await typeK(IDS + ':a1', ''); r = await bx();
    t('  免責代を空にする → 免責が外れる・鈑金修理代＝協定額（150,000）', !(r.bp && r.bp.menseki) && r.bpn.kyo === 150000 && (await vk(IDS + ':a0')) === '150,000' && (await bad(IDS + ':a1')) === '0', [r.bp, r.bpn, await vk(IDS + ':a0')]);
    t('★ここまで、スケジュールは1文字も変わっていない', J([await get('honten-sched'), await get('sanda-sched')]) === sched0); }

  head('④-3 入庫日を表の上で直す（管理表だけの行）（v3.187.0）');
  { const IDS = 'x|' + YMP + '|x0seed0001', IDN = 'x|' + YM + '|x0seed0001', bx = async ym => ((await get('bpx-' + (ym || YMP))) || {}).x0seed0001;
    const vk = k => page.evaluate(k => { const e = document.querySelector('[data-bpnk="' + k + '"]'); return e ? e.value : null; }, k);
    const r0 = await bx(), p0 = r0.inD.split('-').map(Number), D1 = new Date(p0[0], p0[1] - 1, p0[2] === 12 ? 13 : 12), I1 = iso(D1), keep = r => J({ ...r, inD: 0, u: 0 });
    t('入庫のマスは打てる欄（いまの入庫日が入っている）・押しても「直す」の窓は開かない', (await vk(IDS + ':in')) === p0[1] + '/' + p0[2] && await page.evaluate(id => !document.querySelector('[data-bpnin="' + id + '"]').hasAttribute('data-bpnxcell'), IDS));
    await page.click('[data-bpnk="' + IDS + ':in"]'); await W(350);
    const cal = await page.evaluate(() => { const c = document.querySelector('[data-bpncal]'), m = c && c.querySelector('[data-bpncalmon]'); return c ? { mon: m && m.getAttribute('data-bpncalmon'), clr: !!c.querySelector('[data-bpncalclr]') } : null; });
    t('  押すとカレンダーが、入庫日の月で開く（窓は開かない・「空にする」は出ない）', !!cal && String(cal.mon || '').replace(/-0?/, '-') === p0[0] + '-' + p0[1] && !cal.clr && !(await page.$('[data-bpnxmodal]')), cal);
    await page.keyboard.press('Escape'); await W(200);
    await typeK(IDS + ':in', (D1.getMonth() + 1) + '/' + D1.getDate()); let r = await bx();
    t('★「月/日」と打つ → その行の入庫日が変わる（年は元の入庫日の年・ほかの項目はそのまま）', !!r && r.inD === I1 && keep(r) === keep(r0) && r.u > r0.u && (await vk(IDS + ':in')) === (D1.getMonth() + 1) + '/' + D1.getDate(), [r, I1]);
    await typeK(IDS + ':in', ''); r = await bx();
    t('  空にしても入庫日は消えない（元の日のまま）', !!r && r.inD === I1 && (await vk(IDS + ':in')) === (D1.getMonth() + 1) + '/' + D1.getDate(), r);
    await typeK(IDS + ':in', 'あした'); r = await bx();
    t('  読めない字は入らない（赤くなる・保存しない）', r.inD === I1 && await page.evaluate(k => document.querySelector('[data-bpnk="' + k + '"]').getAttribute('data-bpnbad') === '1', IDS + ':in'), r);
    await page.keyboard.press('Escape'); await page.click('[data-bpnk="' + IDS + ':in"]'); await page.keyboard.press('Escape'); await W(300);
    // 月をまたぐ：今月の5日へ → 今月の入れ物へ移る・前の月の入れ物から外れる・行き先の知らせ
    await typeK(IDS + ':in', now.getFullYear() + '/' + (now.getMonth() + 1) + '/5'); await W(900);
    const rn = await bx(YM), rp = await bx(YMP), mv = await page.evaluate(() => { const e = document.querySelector('[data-bpnmoved]'); return e ? e.innerText : null; });
    t('★別の月の日を打つ → その月の入れ物へ移り、前の月の入れ物から外れる（金額・代車の字は残る）', !!rn && rn.inD === YM + '-05' && keep(rn) === keep(r0) && !rp, [rn, rp]);
    t('  見ている月から出た時は、行き先の知らせが出る（押すとその月へ）', !!mv && /零子/.test(mv), mv);
    await page.click('[data-bpnmoved]'); await W(900);
    t('  知らせを押す → その月のその行が見えている', await ymNow() === YM && !!(await page.$('tr[data-bpnrow="' + IDN + '"]')), await ymNow());
    await typeK(IDN + ':in', p0[0] + '/' + p0[1] + '/' + p0[2]); await W(900);
    const rb = await bx(), rn2 = await bx(YM);
    t('  元の日へ打ち直す → 前の月の入れ物へ戻る（中身は最初と同じ）', !!rb && rb.inD === r0.inD && keep(rb) === keep(r0) && !rn2, [rb, rn2]);
    if (await page.$('[data-bpnmoved]')) { await page.click('[data-bpnmoved]'); await W(900); }
    for (let i = 0; i < 3 && (await ymNow()) !== YMP; i++) { await page.click('[data-bpnnav="' + ((await ymNow()) > YMP ? '-1' : '1') + '"]'); await W(700); }
    t('★ここまで、スケジュールは1文字も変わっていない（入庫日の直しも）', J([await get('honten-sched'), await get('sanda-sched')]) === sched0 && await ymNow() === YMP, await ymNow()); }
  await page.click('[data-bpnadd="sanda"]'); await W(400);
  m = await modal();
  t('ほかの月を見ている時の「＋ 追加」は、入庫日が空（その月の日を打つ）', !!m && m.st === 'sanda' && m.inD === '' && m.day === '', m);
  await fill('inD', (PD.getMonth() + 1) + '/25'); await fill('name', '表だけ　月子'); await page.click('[data-bpnxsave]'); await W(1500);
  const bP2 = await get('bpx-' + YMP), xM = Object.keys(bP2).find(k => bP2[k].name === '表だけ　月子');
  t('  「' + (PD.getMonth() + 1) + '/25」と打って足す → その月の入れ物に入る（3件）', !!xM && bP2[xM].inD === iso(new Date(PD.getFullYear(), PD.getMonth(), 25)) && bP2[xM].st === 'sanda' && Object.keys(bP2).length === 3 && !!(await rows()).find(x => x.name === '表だけ　月子'), bP2);

  head('⑤ ほかの人の行を巻き添えにしない／無くなった行には書かない／同じ番号が2つの月にある時');
  // ほかの画面が足した行（この画面はまだ知らない）
  { const cur = await get('bpx-' + YMP); cur.xother0001 = { st: 'honten', inD: PISO, name: 'ほかの人が足した', work: 'B', at: 5, u: 5 }; await put('bpx-' + YMP, cur); }
  await typeK(ID2 + ':biko', 'あとで電話');
  let bP3 = await get('bpx-' + YMP);
  t('この画面が知らない行があっても、自分の行に書いた時に消さない', !!bP3.xother0001 && bP3.xother0001.name === 'ほかの人が足した' && bP3[XID].bpn.biko === 'あとで電話' && bP3[XID].bpn.kyo === 88000 && Object.keys(bP3).length === 4, Object.keys(bP3));
  t('  書いた後は、その知らなかった行も表に出る', !!(await rows()).find(x => x.name === 'ほかの人が足した'));
  { const cur = await get('bpx-' + YMP); delete cur[xM]; await put('bpx-' + YMP, cur); }
  await typeK('x|' + YMP + '|' + xM + ':kyo', '1000');
  bP3 = await get('bpx-' + YMP);
  t('ほかの画面で無くなった行に打つ → 書かずに「保存できませんでした」と出る（行を作り直さない）', !bP3[xM] && await page.evaluate(() => !!document.querySelector('[data-bpnbusy="ng"]')), Object.keys(bP3));
  // 同じ番号が今月にも残っている（古い方）＝外しそこねた形
  await put('bpx-' + YM, { [XID]: { st: 'honten', inD: TODAY, name: '表だけ　花子（古い写し）', work: 'B', at: 2, u: 2 } });
  await open(); await page.click('[data-dashtile="bpn"]'); await page.waitForSelector('[data-bpntable]', { timeout: 20000 }); await W(2500);
  rs = await rows();
  t('同じ番号が2つの月にある時：今月の表に古い写しを出さない', !rs.find(x => /古い写し/.test(x.name)), rs);
  t('  古い方は、その月の入れ物から片づける（新しい方は残る）', !(await get('bpx-' + YM))[XID] && (await get('bpx-' + YMP))[XID].name === '表だけ　花代', [await get('bpx-' + YM), Object.keys(await get('bpx-' + YMP))]);

  head('⑥ 開き直しても出る・入口の数・操作履歴・時点保存のキー');
  await page.click('[data-bpntodo]'); await W(300);   // ★v3.184.0 から、帯でなく「⚠ 未処理分」のボタン → 一覧の窓
  t('開き直した後、前の月の行は「⚠ 未処理分」の一覧に出る（金額あり・入金まだ）', await page.evaluate(() => { const o = document.querySelector('[data-bpntodomodal]'); return !!o && /花代/.test(o.innerText) && /零子/.test(o.innerText); }), await page.evaluate(() => (document.querySelector('[data-bpntodomodal]') || {}).innerText));
  await page.click('[data-bpntodoclose]'); await W(200);
  await page.click('[data-bpnnav="-1"]'); await W(900);
  rs = await rows();
  t('前の月を開くと、足した行が出る（保存した金額つき）', !!rs.find(x => x.id === ID2) && await page.evaluate(id => { const e = document.querySelector('[data-bpnk="' + id + ':kyo"]'); return !!e && /88,000/.test(e.value); }, ID2), rs);
  // ★乗り換えの印（v3.190.0）：管理表だけの行にも付く・書くのはその行の bpn だけ
  { const xid2 = ID2.split('|')[2], boxB = await get('bpx-' + YMP), othB = J({ ...boxB, [xid2]: 0 });
    await page.evaluate(id => document.querySelector('[data-bpnnk="' + id + '"]').scrollIntoView({ block: 'center' }), ID2); await W(200);
    await page.click('[data-bpnnk="' + ID2 + '"]'); await W(1300);
    const b1 = await get('bpx-' + YMP), on1 = await page.getAttribute('[data-bpnnk="' + ID2 + '"]', 'data-on');
    t('★管理表だけの行で「乗り換え」を押す → その行の bpn に印が入る（金額はそのまま・ほかの行は変わらない）', ((b1[xid2] || {}).bpn || {}).nk === 1 && b1[xid2].bpn.kyo === boxB[xid2].bpn.kyo && on1 === '1' && J({ ...b1, [xid2]: 0 }) === othB, [(b1[xid2] || {}).bpn, on1]);
    await page.click('[data-bpnnk="' + ID2 + '"]'); await W(1300);
    const b2 = await get('bpx-' + YMP);
    t('  もう一度押す → 印が外れる', !('nk' in ((b2[xid2] || {}).bpn || {})) && b2[xid2].bpn.kyo === boxB[xid2].bpn.kyo && (await page.getAttribute('[data-bpnnk="' + ID2 + '"]', 'data-on')) === '0', (b2[xid2] || {}).bpn); }
  const ops = await page.evaluate(stor => window.__fakeFb.docs('kv').filter(d => d.id.indexOf(stor + 'oplog-') === 0).map(d => d.data.v).join('\n'), STOR);
  t('操作履歴に残っている（月の入れ物のキー・足した行のお名前）', ops.indexOf('"k":"bpx-' + YM + '"') >= 0 && ops.indexOf('"k":"bpx-' + YMP + '"') >= 0 && ops.indexOf('表だけ　花子') >= 0, ops.slice(0, 300));
  const keys = await page.evaluate(async () => { try { const h = window.__hubSchedArch || {}; const f = (h.snap && h.snap.keys) || null; return f ? await f() : null; } catch (e) { return 'err:' + e.message; } });
  if (Array.isArray(keys)) t('時点保存のキーに、索引と月の入れ物が入る', keys.indexOf(STOR + 'bpx-index') >= 0 && keys.indexOf(STOR + 'bpx-' + YM) >= 0 && keys.indexOf(STOR + 'bpx-' + YMP) >= 0, keys.filter(k => /bpx/.test(k)));
  else console.log('  （時点保存のキーの入口が無いので、ファイルの中身の検査だけ：' + String(keys) + '）');
  t('★最後まで、スケジュール（両店の整備）は1文字も変わっていない', J([await get('honten-sched'), await get('sanda-sched')]) === sched0);
  t('確認の窓（confirm／alert）を1回も出していない', dialogs === 0, dialogs);
  t('画面のエラーが出ていない', errs.length === 0, errs);
  console.log('  （入口のタイル：' + tile0.slice(0, 80) + '）');

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('検査が止まりました：', e); process.exit(1); });
