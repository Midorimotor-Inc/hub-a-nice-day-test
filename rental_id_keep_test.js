// レンタカーを入れ替えた／「直す」を押した後に予約カードを保存しても、カードのレンタカー欄が空にならない（v3.159.1・2026-12-15）
//   本番の現場報告（2026-12-15）：「12/20。また、予約カードの中が空っぽになってました。代車管理でズレをチェックして直してますが、原因を…」
//   操作履歴で追うと：① 代車管理でレンタカーの帯を別の車へ入れ替え → 予約カードに rentalCarId:null が書かれる
//                    ② 翌朝、その予約カードに一言足して保存 → カードのレンタカー名が空になる（帯は残る＝ズレ）
//                    ③ ズレの一覧の「直す」→ レンタカー名は戻るが rentalCarId はまた null ＝ 次に保存するとまた空になる
//   原因：レンタカーの番号は 'r1790151443452' のような【文字】なのに、Number() で数に直して書いていた（NaN → 保存すると null）。
//   ★それまでの検査は、レンタカーの番号を 101 のような【数】で入れていたので見つけられなかった。
//     ここでは本番と同じ形（'r' で始まる文字）で入れる。検査の種データは本物と同じ形にすること。
//   ここで見ること：
//     ⓪ 決まり（ファイルの中身）
//     ① 整備：入れ替え → カードに番号が文字のまま入る → カードを保存してもレンタカー名・帯が残る・ズレ0件
//     ② 車検：同じ
//     ③ 「直す」→ 番号が入る → カードを保存しても残る
//     ④ すでに番号が空で書かれている予約（いまの本番の1件と同じ形）：開いて保存すると、消えずに番号が入り直る
//     ⑤ レンタカーを本当に外した時（カードの削除）は、今までどおり空になる
//   ★お名前・車はすべて架空。日付は決め打ちにしない（来月の休業日でない日）。
//   実行: node rental_id_keep_test.js      （HTML=<別のファイル> で対象を差し替えられる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const NL = String.fromCharCode(10);
const DIR = __dirname, PORT = 8603, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || 'index_dev.html';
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
// ★レンタカーの番号は本番と同じ形（'r' ＋ 数字の【文字】）
const R1 = 'r1790000000001', R2 = 'r1790000000002', R3 = 'r1790000000003';
const RCARS = [{ id: R1, name: 'ノマド', num: '3101' }, { id: R2, name: 'ルーミー', num: '3300' }, { id: R3, name: 'ライズ', num: '3928' }];
const LBL = { [R1]: 'ノマド (3101)', [R2]: 'ルーミー (3300)', [R3]: 'ライズ (3928)' };
const CARS_H = [{ id: 1, name: 'ハスラー', num: '7074' }];
const dk = o => `${o.y}-${o.m + 1}-${o.d}`;
const inp = o => o.y + '-' + String(o.m + 1).padStart(2, '0') + '-' + String(o.d).padStart(2, '0');
const next = o => { const d = new Date(o.y, o.m, o.d + 1); return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() }; };
const T0 = Date.now() - 600000;
const band = (id, cid, user, o, bk) => ({ id, carId: cid, user, fy: o.y, fm: o.m, fd: o.d, ty: next(o).y, tm: next(o).m, td: next(o).d, color: '#c2410c', bookingKey: bk, carName: LBL[cid].split(' (')[0], carNum: LBL[cid].replace(/^.*\((.*)\)$/, '$1') });
const sch = (name, o) => Object.assign({ name, staff: '江川京志', carType: 'タント', no: '', phone: '', work: 'B', qkind: [], wkmon: '', loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null,
  shimi: '', content: '鈑金', entryDate: '', deliveryDate: '', deliveryTime: '', deliveryNote: '', noteToDelivery: false, store: 'honten', at: T0, id: T0 }, o || {});
const ins = (name, o) => Object.assign({ name, staff: '江川京志', carType: 'アルト', no: '', course: 2, time: '09:00', store: 'honten', tokuten: '-', note: '',
  bookingStatus: 'confirmed', loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, entryDate: '', deliveryDate: '', deliveryTime: '' }, o || {});
const N = { a: '入替　一郎', b: '車検　二郎', c: '直す　三郎', d: '地雷　四郎', e: '外す　五郎' };

(async () => {
  head('⓪ 決まり（ファイルの中身）');
  const SRC = fs.readFileSync(path.isAbsolute(HTML) ? HTML : path.join(DIR, HTML), 'utf8');
  const cutFn = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i); return (i < 0 || j < 0) ? '' : SRC.slice(i, j); };
  const mv = cutFn('const moveRentalResCar=useCallback', 'const fixLoanerSync=useCallback');
  const fx = cutFn('const fixLoanerSync=useCallback', 'const dropLoanerSync');
  t('★レンタカーの入れ替え：車の番号を Number() に通していない', mv.length > 300 && !/rentalCarId:Number\(/.test(mv) && /rentalCarId:/.test(mv), mv.length);
  t('★「直す」：レンタカーの番号を Number() に通していない', fx.length > 200 && !/rentalCarId:cid\b/.test(fx) && /rentalCarId:/.test(fx), fx.length);
  t('★番号を決める部品（rentalIdOf）と、開いた時に帯から拾い直す部品（rentalHeal）がある', /const rentalIdOf *=/.test(SRC) && /const rentalHeal *=/.test(SRC));

  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) {
      const f = p === 'index_dev.html' ? HTML : p;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.isAbsolute(f) ? f : path.join(DIR, f), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return;
    }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });

  const boot = async (seed) => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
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
    await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
    await seeText(page, '江川京志', 25000); await clickText(page, '江川京志'); await clickText(page, 'でログイン'); await seeText(page, 'スケジュール', 25000);
    await page.waitForTimeout(1200);
    const get = k => page.evaluate(x => JSON.parse(JSON.stringify(window.__fakeFb.get(x) || null)), STOR + k);
    const toSched = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.trim().indexOf('スケジュール') >= 0 && e.innerText.indexOf('週間') < 0 && e.innerText.indexOf('戻る') < 0 && e.offsetParent !== null); if (b) b.click(); }); await page.waitForTimeout(800); };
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
    const save = async (ms) => {
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|内容を保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
      await page.waitForTimeout(ms || 3500);
    };
    const toLoaner = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('button,a')].find(e => e.innerText.indexOf('代車管理') >= 0 && e.offsetParent !== null); if (b) b.click(); }); await page.waitForTimeout(1800); };
    const badge = () => page.evaluate(() => { const m = document.body.innerText.match(/(⚠ スケジュールとズレ \d+件|✓ スケジュールと一致)/); return m ? m[1] : ''; });
    // レンタカーの帯を、別の車の行へ引く（本物のマウス）
    const dragBand = async (user, toCarName) => {
      const from = await page.evaluate(u => {
        const w = document.querySelector('[data-lhwrap="rental"]'); if (!w) return null;
        const td = [...w.querySelectorAll('td')].find(x => (x.innerText || '').indexOf(u) >= 0); if (!td) return null;
        td.scrollIntoView({ block: 'center', inline: 'center' });
        const r = td.getBoundingClientRect(); return { x: Math.round(r.x + Math.min(20, r.width / 2)), y: Math.round(r.y + r.height / 2) };
      }, user);
      if (!from) return false;
      await page.waitForTimeout(300);
      const f2 = await page.evaluate(u => { const w = document.querySelector('[data-lhwrap="rental"]'); const td = [...w.querySelectorAll('td')].find(x => (x.innerText || '').indexOf(u) >= 0); const r = td.getBoundingClientRect(); return { x: Math.round(r.x + Math.min(20, r.width / 2)), y: Math.round(r.y + r.height / 2) }; }, user);
      const toY = await page.evaluate(n => { const w = document.querySelector('[data-lhwrap="rental"]'); const tr = [...w.querySelectorAll('tbody tr')].find(x => x.firstElementChild && (x.firstElementChild.innerText || '').indexOf(n) >= 0); if (!tr) return null; const r = tr.getBoundingClientRect(); return Math.round(r.y + r.height / 2); }, toCarName);
      if (toY == null) return false;
      await page.mouse.move(f2.x, f2.y); await page.mouse.down();
      await page.mouse.move(f2.x, f2.y + (toY > f2.y ? 12 : -12), { steps: 3 }); await page.mouse.move(f2.x, toY, { steps: 8 }); await page.mouse.up();
      await page.waitForTimeout(2600); return true;
    };
    const bandsOf = async () => { const l = (await get('rres')) || {}; const out = []; Object.keys(l).forEach(c => Object.values(l[c] || {}).forEach(r => { if (r) out.push({ car: c, ...r }); })); return out; };
    return { ctx, page, errs, alerts, get, toSched, goDay, openRow, save, toLoaner, badge, dragBand, bandsOf };
  };

  const base0 = () => ({
    [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
    [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
    [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
    [STOR + 'honten-cars']: CARS_H, [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: RCARS,
    [STOR + 'honten-lres']: { '1': {} }, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'carban']: {},
    [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
  });
  // ── 検査に使う日（来月の、休業日でない日。貸出は2日ぶんなので、あいだを空けて選ぶ）
  const now = new Date(); const NY = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear(), NM = (now.getMonth() + 1) % 12;
  let DAYS = [];
  {
    const s = await boot(base0());
    for (const d of [8, 11, 14, 17, 20, 23, 26]) {
      const o = { y: NY, m: NM, d };
      if (!(await s.goDay(inp(o)))) continue;
      if (await s.page.evaluate(() => /店休日（全員休み）|休業日/.test(document.body.innerText))) continue;
      DAYS.push(o); if (DAYS.length >= 2) break;
    }
    await s.ctx.close();
  }
  t('休業日でない日を2つ選べた', DAYS.length === 2, DAYS.map(dk));
  if (DAYS.length < 2) { await browser.close(); server.close(); process.exit(1); }
  const [D1, D2] = DAYS;
  const rowS = async (s, d, slot) => (((await s.get('honten-sched')) || {})[dk(d)] || {})[slot] || {};
  const rowI = async (s, d, i) => (((await s.get('insp')) || {})[dk(d)] || [])[i] || {};
  // カードを開いて、そのまま保存する（本番では「一言足して保存」。レンタカーには触らない）
  const reopenSave = async (s, d, who) => { await s.toSched(); const g = await s.goDay(inp(d)); const o = g && await s.openRow(who); await s.save(4000); return !!(g && o); };

  // ── ① 整備：入れ替え → 保存 ─────────────────────────────────────
  head('① 整備：レンタカーを入れ替えた後、予約カードを保存しても空にならない（本番で起きた形）');
  {
    const seed = base0();
    seed[STOR + 'honten-sched'] = { [dk(D1)]: { '16:00': sch(N.a, { rentalLabel: '🔑 ' + LBL[R1], rentalCarId: R1, deliveryDate: inp(next(D1)) }) } };
    seed[STOR + 'rres'] = { [R1]: { rrA: band('rrA', R1, N.a, D1, 'sched-' + dk(D1) + '-16:00') }, [R2]: {}, [R3]: {} };
    const s = await boot(seed);
    await s.toLoaner();
    t('はじめは「スケジュールと一致」', (await s.badge()) === '✓ スケジュールと一致', await s.badge());
    t('帯を ルーミー の行へ引けた', await s.dragBand(N.a, 'ルーミー'));
    let b = await s.bandsOf(), r = await rowS(s, D1, '16:00');
    t('★帯が ルーミー へ移った', b.length === 1 && b[0].car === R2 && b[0].carName === 'ルーミー', b.map(x => [x.car, x.carName]));
    t('★★予約カードに、車の番号が【文字のまま】入る（null にならない）', r.rentalCarId === R2, { id: r.rentalCarId, label: r.rentalLabel });
    t('★予約カードのレンタカー名は 🔑 つき（カードで選んだ時と同じ形）', r.rentalLabel === '🔑 ' + LBL[R2], r.rentalLabel);
    t('入れ替えた後も「一致」', (await s.badge()) === '✓ スケジュールと一致', await s.badge());
    t('予約カードを開いて、そのまま保存できた', await reopenSave(s, D1, N.a));
    b = await s.bandsOf(); r = await rowS(s, D1, '16:00');
    t('★★保存した後も、予約カードのレンタカー名が残っている（空にならない）', r.rentalLabel === '🔑 ' + LBL[R2] && r.rentalCarId === R2, { id: r.rentalCarId, label: r.rentalLabel });
    t('★帯もそのまま（同じ車・同じ期間・1本）', b.length === 1 && b[0].car === R2 && b[0].fd === D1.d && b[0].td === next(D1).d && b[0].user === N.a, b);
    await s.toLoaner();
    t('★★代車管理は「スケジュールと一致」のまま', (await s.badge()) === '✓ スケジュールと一致', await s.badge());
    t('JSエラーなし', s.errs.length === 0, s.errs.slice(0, 2));
    await s.ctx.close();
  }

  // ── ② 車検：入れ替え → 保存 ─────────────────────────────────────
  head('② 車検：同じ');
  {
    const seed = base0();
    seed[STOR + 'insp'] = { [dk(D1)]: [ins(N.b, { seq: 11, id: 11, rentalLabel: '🔑 ' + LBL[R3], rentalCarId: R3, deliveryDate: inp(next(D1)) })] };
    seed[STOR + 'rres'] = { [R1]: {}, [R2]: {}, [R3]: { rrB: band('rrB', R3, N.b, D1, 'insp-' + dk(D1) + '-0') } };
    const s = await boot(seed);
    await s.toLoaner();
    t('帯を ノマド の行へ引けた', await s.dragBand(N.b, 'ノマド'));
    let r = await rowI(s, D1, 0);
    t('★★予約カードに、車の番号が文字のまま入る', r.rentalCarId === R1 && r.rentalLabel === '🔑 ' + LBL[R1], { id: r.rentalCarId, label: r.rentalLabel });
    t('予約カードを開いて、そのまま保存できた', await reopenSave(s, D1, N.b));
    r = await rowI(s, D1, 0); const b = await s.bandsOf();
    t('★★保存した後も、レンタカー名が残っている', r.rentalLabel === '🔑 ' + LBL[R1] && r.rentalCarId === R1, { id: r.rentalCarId, label: r.rentalLabel });
    t('★帯もそのまま', b.length === 1 && b[0].car === R1 && b[0].user === N.b, b);
    await s.toLoaner();
    t('★代車管理は「一致」のまま', (await s.badge()) === '✓ スケジュールと一致', await s.badge());
    await s.ctx.close();
  }

  // ── ③ 「直す」→ 保存 ─────────────────────────────────────────
  head('③ ズレの一覧の「直す」：番号が入る → カードを保存しても残る');
  {
    const seed = base0();
    // カードは ノマド と書いてあるが、帯は ライズ にある（車名ちがい）
    seed[STOR + 'honten-sched'] = { [dk(D2)]: { '13:00': sch(N.c, { rentalLabel: '🔑 ' + LBL[R1], rentalCarId: R1, deliveryDate: inp(next(D2)) }) } };
    seed[STOR + 'rres'] = { [R1]: {}, [R2]: {}, [R3]: { rrC: band('rrC', R3, N.c, D2, 'sched-' + dk(D2) + '-13:00') } };
    const s = await boot(seed);
    await s.toLoaner();
    t('ズレが1件出ている', /ズレ 1件/.test(await s.badge()), await s.badge());
    await clickText(s.page, 'スケジュールとズレ'); await s.page.waitForTimeout(700);
    await s.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.indexOf('直す') >= 0 && e.offsetParent !== null); if (b) b.click(); });
    await s.page.waitForTimeout(2500);
    let r = await rowS(s, D2, '13:00');
    t('★★「直す」で、レンタカー名と番号（文字のまま）が入る', r.rentalCarId === R3 && r.rentalLabel === '🔑 ' + LBL[R3], { id: r.rentalCarId, label: r.rentalLabel });
    await s.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.trim() === '閉じる' && e.offsetParent !== null); if (b) b.click(); });
    await s.page.waitForTimeout(800);
    t('予約カードを開いて、そのまま保存できた', await reopenSave(s, D2, N.c));
    r = await rowS(s, D2, '13:00'); const b = await s.bandsOf();
    t('★★保存した後も、レンタカー名が残っている', r.rentalLabel === '🔑 ' + LBL[R3] && r.rentalCarId === R3, { id: r.rentalCarId, label: r.rentalLabel });
    t('★帯もそのまま', b.length === 1 && b[0].car === R3 && b[0].user === N.c && b[0].td === next(D2).d, b);
    await s.toLoaner();
    t('★代車管理は「一致」', (await s.badge()) === '✓ スケジュールと一致', await s.badge());
    await s.ctx.close();
  }

  // ── ④ すでに番号が空の予約（地雷）────────────────────────────────
  head('④ すでに番号が空で書かれている予約：開いて保存すると、消えずに番号が入り直る');
  {
    const seed = base0();
    seed[STOR + 'honten-sched'] = { [dk(D2)]: {
      '10:00': sch(N.d, { rentalLabel: LBL[R2], rentalCarId: null, deliveryDate: inp(next(D2)) }),          // 本番の1件と同じ形（🔑 なし・番号 null・帯あり）
      '15:00': sch('帯なし　六郎', { rentalLabel: LBL[R3], rentalCarId: null }),                               // 名前だけあって帯が無い（帯を勝手に作らない）
    } };
    seed[STOR + 'rres'] = { [R1]: {}, [R2]: { rrD: band('rrD', R2, N.d, D2, 'sched-' + dk(D2) + '-10:00') }, [R3]: {} };
    const s = await boot(seed);
    t('予約カードを開いて、そのまま保存できた', await reopenSave(s, D2, N.d));
    let r = await rowS(s, D2, '10:00'), b = await s.bandsOf();
    t('★★レンタカー名が消えない・番号が入り直る', r.rentalLabel === '🔑 ' + LBL[R2] && r.rentalCarId === R2, { id: r.rentalCarId, label: r.rentalLabel });
    t('★帯は本物のまま（期間つき・同じ id・1本）', b.length === 1 && b[0].car === R2 && b[0].id === 'rrD' && b[0].fd === D2.d && b[0].td === next(D2).d, b);
    t('帯の無い方も開いて保存できた', await reopenSave(s, D2, '帯なし　六郎'));
    r = await rowS(s, D2, '15:00'); b = await s.bandsOf();
    t('★帯の無い予約：レンタカー名は消えない（番号が入る）', r.rentalLabel === '🔑 ' + LBL[R3] && r.rentalCarId === R3, { id: r.rentalCarId, label: r.rentalLabel });
    t('★帯の無い予約：期間の無い帯を勝手に作らない', b.length === 1 && b[0].id === 'rrD', b.map(x => [x.car, x.id]));
    t('JSエラーなし', s.errs.length === 0, s.errs.slice(0, 2));
    await s.ctx.close();
  }

  // ── ⑤ 本当に外した時は空になる ─────────────────────────────────
  head('⑤ 予約カードでレンタカーを削除して保存 → 今までどおり、名前も帯も消える');
  {
    const seed = base0();
    seed[STOR + 'honten-sched'] = { [dk(D1)]: { '11:00': sch(N.e, { rentalLabel: LBL[R1], rentalCarId: null, deliveryDate: inp(next(D1)) }) } };   // 番号が空の形から始める
    seed[STOR + 'rres'] = { [R1]: { rrE: band('rrE', R1, N.e, D1, 'sched-' + dk(D1) + '-11:00') }, [R2]: {}, [R3]: {} };
    const s = await boot(seed);
    await s.toSched(); await s.goDay(inp(D1));
    t('予約カードが開く', await s.openRow(N.e));
    t('★カードに、レンタカー（ノマド）が出ている', await s.page.evaluate(() => { const m = document.querySelector('[data-bmoverlay]'); return !!m && [...m.querySelectorAll('input')].some(i => /ノマド/.test(i.value || '')); }));
    const del = await s.page.evaluate(() => { const m = document.querySelector('[data-bmoverlay]'); if (!m) return false; const b = [...m.querySelectorAll('button')].find(e => e.innerText.trim() === '削除' || e.innerText.trim() === '🗑 削除' || /^削除$/.test(e.innerText.replace(/[🗑\s]/g, ''))); if (b) { b.click(); return true; } return false; });
    await s.page.waitForTimeout(600);
    t('カードのレンタカーの「削除」を押せた', del);
    await s.save(4500);
    const r = await rowS(s, D1, '11:00'), b = await s.bandsOf();
    t('★レンタカー名が空になる', !r.rentalLabel && r.rentalCarId == null && r.name === N.e, { id: r.rentalCarId, label: r.rentalLabel, name: r.name });
    t('★帯も外れる', b.length === 0, b.map(x => [x.car, x.id]));
    await s.ctx.close();
  }

  console.log(NL + '結果: ' + pass + ' 合格 / ' + fail + ' 不合格');
  await browser.close(); server.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
