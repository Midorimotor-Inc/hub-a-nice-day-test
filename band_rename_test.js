// 予約カードでお名前を直したら、その予約の代車・レンタカーの帯の利用者名も一緒に直る（v3.139.2・2026-11-29）
//
//   きっかけ（本番 2026-11-28）：入庫の日に、車検証を見て予約カードのお名前の漢字を直した。
//   予約も代車名もそのままなのに、代車管理の帯の利用者名だけが古い字で残り、
//   ズレの一覧に「スケジュールに予約が見つかりません」と出た（予約は消えていない）。
//   ズレの判定も書き込みの照合も【氏名】で行う決まりなので、お名前が1文字でも変わると帯が持ち主を見失う。
//
//   ここで見ること：
//     ① 車検（代車つき）のお名前を直す → 帯の利用者名も新しい字／ほかの項目はそのまま／別の方の帯は触らない
//     ② レンタカーの帯も直る／他店の代車表にある帯も直る（代車は店をまたいで貸す）
//     ③ 整備（代車つき）も直る／他店の【同じ鍵】を持つ別の方の帯は触らない
//     ④ 帯の鍵（行番号）がずれていても、同じ日・前のお名前が1本だけなら直る
//     ⑤ お名前を変えない保存では、代車の表に1文字も書かない
//     ⑥ 決まり（純関数）：2本あって決められない時は触らない／別の方・別の日は触らない
//     ⑦ 直したあと、代車管理は「スケジュールと一致」
//     ⑧ スマホでお名前を直しても同じ
//   ★お名前はすべて架空。日付は決め打ちにしない（来月の休業日でない日／スマホは本日）。
//   実行: node band_rename_test.js      （HTML=<別のファイル> で PC 側の対象を差し替えられる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const NL = String.fromCharCode(10);
const DIR = __dirname, PORT = 8550, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || 'index_dev.html';
const MHTML = process.env.MHTML || 'mobile.html';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(NL + '■ ' + s);
const seeText = async (page, s, ms = 12000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const CARS_H = [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'スペーシア', num: '8967' }];
const CARS_S = [{ id: 9, name: 'アルト', num: '123' }];
const RCARS = [{ id: 101, name: 'ノマド', num: '3101' }];
const dk = o => `${o.y}-${o.m + 1}-${o.d}`;
const inp = o => o.y + '-' + String(o.m + 1).padStart(2, '0') + '-' + String(o.d).padStart(2, '0');
const next = o => { const d = new Date(o.y, o.m, o.d + 1); return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() }; };
const band = (id, user, o, carName, carNum, bk, o2) => ({ id, user, fy: o.y, fm: o.m, fd: o.d, ty: (o2 || o).y, tm: (o2 || o).m, td: (o2 || o).d, color: '#059669', bookingKey: bk, carName, carNum });
const T0 = Date.now() - 600000;   // 「保存した直後」と見なされないよう、10分前に作ったことにする
const N = {
  old1: '旧字　一郎', new1: '新字　一郎', other: '別人　花子',
  old2: '借主　二郎', new2: '借主　次郎',
  old3: '他店車　三郎', new3: '他店車　参郎',
  old4: '整備　四郎', new4: '整備　史郎', coll: '他店　五郎',
  old5: 'ずれ　六郎', new5: 'ズレ　六郎',
  mold: 'スマホ　七郎', mnew: 'スマホ　七朗', moth: '同日　八郎',
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) {
      const f = p === 'index_dev.html' ? HTML : (p === 'mobile.html' ? MHTML : p);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.isAbsolute(f) ? f : path.join(DIR, f), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return;
    }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });

  const boot = async (seed, mobile) => {
    const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE + extra : '' });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    const alerts = []; page.on('dialog', async dd => { alerts.push(dd.message()); await dd.accept().catch(() => {}); });
    await page.goto('http://localhost:' + PORT + (mobile ? '/mobile.html' : '/index_dev.html'), { waitUntil: 'domcontentloaded' });
    await seeText(page, '江川京志', 25000); await clickText(page, '江川京志');
    if (!mobile) { await clickText(page, 'でログイン'); await seeText(page, 'スケジュール', 25000); } else { await seeText(page, 'カレンダー', 25000); }
    await page.waitForTimeout(1200);
    const get = k => page.evaluate(x => JSON.parse(JSON.stringify(window.__fakeFb.get(x) || null)), STOR + k);
    const goDay = async (v) => {
      const want = v.slice(0, 7);
      await page.evaluate(() => { const b = [...document.querySelectorAll('[data-datepick]')].find(e => e.offsetParent !== null); if (b) b.click(); });
      await page.waitForTimeout(250);
      for (let i = 0; i < 40; i++) {
        const cur = await page.evaluate(() => { const e = document.querySelector('[data-mon]'); return e ? e.getAttribute('data-mon') : null; });
        if (!cur || cur === want) break;
        await page.click(cur < want ? '[data-mnav="next"]' : '[data-mnav="prev"]'); await page.waitForTimeout(90);
      }
      const day = await page.$('[data-day="' + v + '"]'); if (!day) return false;
      await day.click(); await page.waitForTimeout(600); return true;
    };
    const openRow = async (who) => {
      await page.evaluate(x => { const tr = [...document.querySelectorAll('tr')].find(r => r.innerText.indexOf(x) >= 0); if (!tr) return; const td = [...tr.querySelectorAll('td')].find(c => c.innerText.indexOf(x) >= 0); (td || tr).click(); }, who);
      await page.waitForTimeout(1000);
      return seeText(page, '予約カード', 6000);
    };
    const setName = async (v) => { const i = page.locator('input[placeholder="お客様名"]').first(); await i.fill(v); await page.waitForTimeout(300); return (await i.inputValue()) === v; };
    const save = async (ms) => {
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|内容を保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
      await page.waitForTimeout(ms || 3500);
    };
    const badge = async () => {
      await clickText(page, '代車管理'); await page.waitForTimeout(1800);
      return page.evaluate(() => { const m = document.body.innerText.match(/(⚠ スケジュールとズレ \d+件|✓ スケジュールと一致)/); return m ? m[1] : ''; });
    };
    const bands = async (key) => { const l = (await get(key)) || {}; const out = []; Object.keys(l).forEach(c => Object.values(l[c] || {}).forEach(r => { if (r) out.push({ car: c, ...r }); })); return out; };
    const wr = async (key) => (await page.evaluate(() => window.__fakeFb.writes())).filter(w => w.id === STOR + key).length;
    return { ctx, page, errs, alerts, get, goDay, openRow, setName, save, badge, bands, wr };
  };
  const rename = async (s, day, from, to) => {
    const g = await s.goDay(inp(day)); const o = g && await s.openRow(from); const n = o && await s.setName(to);
    await s.save(4000);
    return g && o && n;
  };
  const same = (a, b, skip) => Object.keys({ ...a, ...b }).filter(k => k !== skip && k !== 'car').every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));

  // ── 検査に使う日（来月の、休業日でない日を3つ）
  const now = new Date(); const NY = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear(), NM = (now.getMonth() + 1) % 12;
  const base0 = () => ({
    [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
    [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
    [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
    [STOR + 'honten-cars']: CARS_H, [STOR + 'sanda-cars']: CARS_S, [STOR + 'rentalcars']: RCARS,
    [STOR + 'honten-lres']: { '1': {}, '2': {} }, [STOR + 'sanda-lres']: { '9': {} }, [STOR + 'rres']: {},
    [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
  });
  let DAYS = [];
  {
    const s = await boot(base0(), false);
    for (const d of [14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25]) {
      const o = { y: NY, m: NM, d };
      if (!(await s.goDay(inp(o)))) continue;
      if (await s.page.evaluate(() => /店休日（全員休み）|休業日/.test(document.body.innerText))) continue;
      DAYS.push(o); if (DAYS.length >= 3) break;
    }
    await s.ctx.close();
  }
  head('⓪ 検査に使う日');
  t('休業日でない日を3つ選べた', DAYS.length === 3, DAYS.map(dk));
  if (DAYS.length < 3) { await browser.close(); server.close(); process.exit(1); }
  const [D1, D2, D3] = DAYS;

  const ins = (name, o) => Object.assign({ name, staff: '江川京志', carType: 'アルト', no: '', course: 2, time: '09:00', store: 'honten', tokuten: '-', note: '',
    bookingStatus: 'confirmed', loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, entryDate: '', deliveryDate: '', deliveryTime: '' }, o || {});
  const seed = base0();
  seed[STOR + 'insp'] = {
    [dk(D1)]: [
      ins(N.other, { seq: 11, id: 11, loaner: 'スペーシア (8967)', loanerId: 2 }),
      ins(N.old1, { seq: 12, id: 12, time: '10:00', loaner: 'ハスラー (7074)', loanerId: 1 }),
    ],
    [dk(D2)]: [
      ins(N.old2, { seq: 21, id: 21, rentalLabel: '🔑 ノマド (3101)', rentalCarId: 101, deliveryDate: inp(next(D2)) }),
      ins(N.old3, { seq: 22, id: 22, time: '10:00', loaner: 'アルト (123)', loanerId: 9 }),
    ],
    [dk(D3)]: [
      ins(N.old5, { seq: 31, id: 31, loaner: 'ハスラー (7074)', loanerId: 1 }),
    ],
  };
  seed[STOR + 'honten-sched'] = { [dk(D3)]: { '10:00': { name: N.old4, staff: '江川京志', carType: 'キャリイ', no: '', work: 'B', qkind: [], content: '鈑金', store: 'honten', at: T0, id: T0, loaner: 'スペーシア (8967)', loanerId: 2, deliveryDate: inp(next(D3)) } } };
  seed[STOR + 'sanda-sched'] = { [dk(D3)]: { '10:00': { name: N.coll, staff: '', carType: 'ミラ', no: '', work: 'Q', qkind: [], content: '', store: 'sanda', at: T0, id: T0 + 1, loaner: 'アルト (123)', loanerId: 9 } } };
  seed[STOR + 'honten-lres'] = {
    '1': { a: band(T0 + 12, N.old1, D1, 'ハスラー', '7074', 'insp-' + dk(D1) + '-1'),
           e: band(T0 + 31, N.old5, D3, 'ハスラー', '7074', 'insp-' + dk(D3) + '-5') },     // ★鍵の行番号がずれている（本当は 0）
    '2': { b: band(T0 + 11, N.other, D1, 'スペーシア', '8967', 'insp-' + dk(D1) + '-0'),
           d: band(T0 + 41, N.old4, D3, 'スペーシア', '8967', 'sched-' + dk(D3) + '-10:00', next(D3)) },
  };
  seed[STOR + 'sanda-lres'] = {
    '9': { c: band(T0 + 22, N.old3, D2, 'アルト', '123', 'insp-' + dk(D2) + '-1'),
           f: band(T0 + 51, N.coll, D3, 'アルト', '123', 'sched-' + dk(D3) + '-10:00') },   // ★本店の整備と【同じ鍵】・別の方
  };
  seed[STOR + 'rres'] = { '101': { r: band(T0 + 21, N.old2, D2, 'ノマド', '3101', 'insp-' + dk(D2) + '-0', next(D2)) } };

  const s = await boot(seed, false);
  const before = { h: await s.bands('honten-lres'), sa: await s.bands('sanda-lres'), r: await s.bands('rres') };
  const find = (list, id) => list.find(b => b.id === id);

  // ────────────────────────────────────────────────────────
  head('① 車検（代車つき）のお名前を直す');
  t('カードを開いてお名前を直し、保存できた', await rename(s, D1, N.old1, N.new1));
  let insp = await s.get('insp');
  t('予約のお名前が新しい字になった', ((insp[dk(D1)] || [])[1] || {}).name === N.new1, (insp[dk(D1)] || [])[1]);
  t('予約の代車名はそのまま', ((insp[dk(D1)] || [])[1] || {}).loaner === 'ハスラー (7074)' && insp[dk(D1)][1].loanerId === 1);
  let h = await s.bands('honten-lres');
  let b = find(h, T0 + 12);
  t('★帯の利用者名も新しい字になった', !!b && b.user === N.new1, b && b.user);
  t('★帯のほかの項目（車・期間・鍵・色）はそのまま', !!b && same(b, find(before.h, T0 + 12), 'user'), b);
  t('★帯の本数は変わらない（作り直していない）', h.length === before.h.length, h.length);
  t('★別の方の帯は触らない', JSON.stringify(find(h, T0 + 11)) === JSON.stringify(find(before.h, T0 + 11)));

  head('② レンタカーの帯／他店の代車表にある帯');
  t('レンタカーつきの予約のお名前を直せた', await rename(s, D2, N.old2, N.new2));
  let r = await s.bands('rres');
  b = find(r, T0 + 21);
  t('★レンタカーの帯の利用者名も新しい字', !!b && b.user === N.new2, b && b.user);
  // ※レンタカーつきのカードは保存のたびに帯を置き直し、carId を書き足す（前からの動き）。期間と鍵と車で見る。
  { const b0 = find(before.r, T0 + 21);
    t('★期間・鍵・車はそのまま', !!b && ['fy', 'fm', 'fd', 'ty', 'tm', 'td', 'bookingKey', 'carName', 'carNum', 'id'].every(k => b[k] === b0[k]) && String(b.car) === '101', b);
    t('★レンタカーの帯は1本のまま（二重にしない）', r.length === before.r.length, r.length); }
  t('他店の代車を借りている予約のお名前を直せた', await rename(s, D2, N.old3, N.new3));
  let sa = await s.bands('sanda-lres');
  b = find(sa, T0 + 22);
  t('★他店（三田店）の代車表にある帯も新しい字', !!b && b.user === N.new3, b && b.user);

  head('③ 整備（代車つき）／他店の同じ鍵を持つ別の方');
  t('整備の予約のお名前を直せた', await rename(s, D3, N.old4, N.new4));
  const sch = await s.get('honten-sched');
  t('整備の予約のお名前が新しい字', (((sch[dk(D3)] || {})['10:00']) || {}).name === N.new4, (sch[dk(D3)] || {})['10:00']);
  h = await s.bands('honten-lres');
  b = find(h, T0 + 41);
  t('★帯の利用者名も新しい字', !!b && b.user === N.new4, b && b.user);
  t('★期間（2日貸し）・鍵はそのまま', !!b && same(b, find(before.h, T0 + 41), 'user'), b);
  sa = await s.bands('sanda-lres');
  t('★他店の【同じ鍵】を持つ別の方の帯は触らない', JSON.stringify(find(sa, T0 + 51)) === JSON.stringify(find(before.sa, T0 + 51)), find(sa, T0 + 51));

  head('④ 帯の鍵（行番号）がずれていても直る');
  t('その予約のお名前を直せた', await rename(s, D3, N.old5, N.new5));
  h = await s.bands('honten-lres');
  b = find(h, T0 + 31);
  t('★同じ日・前のお名前が1本だけなので、帯も新しい字', !!b && b.user === N.new5, b && b.user);
  t('鍵そのものは書き換えない', !!b && b.bookingKey === 'insp-' + dk(D3) + '-5', b && b.bookingKey);

  head('⑤ お名前を変えない保存では、代車の表に書かない');
  const w0 = [await s.wr('honten-lres'), await s.wr('sanda-lres'), await s.wr('rres')];
  await s.goDay(inp(D1));
  t('別の方のカードを開けた', await s.openRow(N.other));
  await s.save(4000);
  const w1 = [await s.wr('honten-lres'), await s.wr('sanda-lres'), await s.wr('rres')];
  t('★代車・レンタカーの表への書き込みは0回', JSON.stringify(w0) === JSON.stringify(w1), { w0, w1 });
  t('その方の帯はそのまま', JSON.stringify(find(await s.bands('honten-lres'), T0 + 11)) === JSON.stringify(find(before.h, T0 + 11)));

  head('⑥ 決まり（純関数）');
  const pure = await s.page.evaluate(() => {
    if (typeof renameResUser !== 'function') return null;
    const mk = (user, bk) => ({ id: Math.random(), user, bookingKey: bk, fy: 2027, fm: 0, fd: 5, ty: 2027, tm: 0, td: 5 });
    const two = { 1: { a: mk('山　太', 'insp-2027-1-5-7') }, 2: { b: mk('山　太', 'insp-2027-1-5-8') } };
    const oth = { 1: { a: mk('川　次', 'insp-2027-1-5-0') }, 2: { b: mk('山　太', 'insp-2027-1-9-0') } };
    const sp = { 1: { a: mk('山 太', 'insp-2027-1-5-0') } };
    const x = renameResUser(sp, ['insp-2027-1-5-0'], ['insp-2027-1-5-'], '山　太', '山　太郎');
    return {
      twoLoose: renameResUser(two, ['insp-2027-1-5-0'], ['insp-2027-1-5-'], '山　太', '山　大') === undefined,
      others: renameResUser(oth, ['insp-2027-1-5-0'], ['insp-2027-1-5-'], '山　太', '山　大') === undefined,
      sameName: renameResUser(sp, ['insp-2027-1-5-0'], ['insp-2027-1-5-'], '山　太', '山　太') === undefined,
      space: !!x && x[1].a.user === '山　太郎',
      noMut: sp[1].a.user === '山 太',
    };
  });
  t('renameResUser を呼べる', !!pure, pure);
  t('★鍵が合わず、同じ日に前のお名前の帯が2本ある時は触らない（決められない）', !!pure && pure.twoLoose, pure);
  t('★別の方の帯・別の日の帯は触らない', !!pure && pure.others, pure);
  t('お名前が同じなら何もしない', !!pure && pure.sameName, pure);
  t('空白の全角・半角の違いは同じ人として直す', !!pure && pure.space, pure);
  t('渡した表そのものは書き換えない', !!pure && pure.noMut, pure);

  head('⑦ 直したあとの代車管理');
  const bd = await s.badge();
  t('★「スケジュールと一致」', bd === '✓ スケジュールと一致', bd);
  t('警告は出ていない', s.alerts.length === 0, s.alerts);
  t('PC：JSエラーなし', s.errs.length === 0, s.errs.slice(0, 3));
  await s.ctx.close();

  // ────────────────────────────────────────────────────────
  head('⑧ スマホでお名前を直しても同じ');
  const today = { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  const ms = base0();
  ms[STOR + 'insp'] = { [dk(today)]: [
    ins(N.moth, { seq: 61, id: 61, loaner: 'スペーシア (8967)', loanerId: 2 }),
    ins(N.mold, { seq: 62, id: 62, time: '10:00', loaner: 'ハスラー (7074)', loanerId: 1 }),
  ] };
  ms[STOR + 'honten-lres'] = {
    '1': { a: band(T0 + 62, N.mold, today, 'ハスラー', '7074', 'insp-' + dk(today) + '-1') },
    '2': { b: band(T0 + 61, N.moth, today, 'スペーシア', '8967', 'insp-' + dk(today) + '-0') },
  };
  const m = await boot(ms, true);
  const mb0 = await m.bands('honten-lres');
  await m.page.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await m.page.waitForTimeout(1800);
  await m.page.getByText(N.mold, { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
  await m.page.waitForTimeout(1200);
  const typed = await m.page.evaluate(v => {
    const lab = [...document.querySelectorAll('label')].find(e => /^来店者氏名/.test(e.innerText.trim()) && e.offsetParent !== null);
    const i = lab && lab.parentElement.querySelector('input'); if (!i) return false;
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(i, v);
    i.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }, N.mnew);
  t('スマホのカードでお名前を直せた', typed);
  await m.page.waitForTimeout(400);
  await m.page.evaluate(() => { const b2 = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b2) b2.click(); });
  await m.page.waitForTimeout(4500);
  const mi = await m.get('insp');
  t('予約のお名前が新しい字', ((mi[dk(today)] || [])[1] || {}).name === N.mnew, (mi[dk(today)] || [])[1]);
  const mb = await m.bands('honten-lres');
  b = find(mb, T0 + 62);
  t('★帯の利用者名も新しい字', !!b && b.user === N.mnew, b && b.user);
  t('★帯のほかの項目はそのまま', !!b && same(b, find(mb0, T0 + 62), 'user'), b);
  t('★別の方の帯は触らない', JSON.stringify(find(mb, T0 + 61)) === JSON.stringify(find(mb0, T0 + 61)));
  t('スマホ：JSエラーなし', m.errs.length === 0, m.errs.slice(0, 3));
  await m.ctx.close();

  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  await browser.close(); server.close();
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
