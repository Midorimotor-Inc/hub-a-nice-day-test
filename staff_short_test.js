// 担当の出し方：共有PCで受け付けた分を短く出す（v3.160.0・2026-12-15）
//   1日表示（車検の行・整備の行）で「山本 次郎（共PC 本店PC（受付））」→「本共PC 山本 次郎」。
//   あわせて、車種の下の「ナンバー ◯◯」は番号だけに（v3.160.1）。
//   代車・レンタカーの名前は、色の言葉を省いて「車名 (番号)」だけに（v3.160.2）。
//   ★出す時だけ。保存されている字（staff）は1文字も変えない。お名前はすべて架空。
//   node staff_short_test.js   （HTML=<ファイル> で画面を差し替え・SHOT=<保存先.png> で撮る）
const path = require('path'), fs = require('fs'), http = require('http');
const DIR = __dirname;
let chromium; for (const base of [DIR, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) { try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {} }
const NL = String.fromCharCode(10), PORT = 8604, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✔ ' + m); } else { fail++; console.log('  ✖ ' + m + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'x7', name: '検査　太郎', store: 'honten', role: 'admin' };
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
const n = new Date(); const dk = `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`;
const T0 = Date.now() - 3600000;
const KH = '山本　次郎（共PC 本店PC（受付））';        // 本店の共有PC（端末の名前の中にもかっこがある＝本番と同じ形）
const KS = '佐々木　六美（共PC 三田店PC）';            // 三田店の共有PC
const KX = '田中　七子（共PC 共有PC1）';               // 端末の名前から店が読めない
const ins = (name, o) => Object.assign({ name, staff: '検査　太郎', carType: 'アルト', no: '1234', course: 2, time: '09:00', store: 'honten', tokuten: '-', note: '', bookingStatus: 'confirmed', loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, entryDate: '', deliveryDate: '', deliveryTime: '' }, o || {});
const sch = (name, o) => Object.assign({ name, staff: '検査　太郎', carType: 'タント', no: '5678', phone: '', work: 'Q', qkind: [], loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, shimi: '', content: '', store: 'honten', at: T0, id: T0, rcvAt: T0, rcvBy: '検査　太郎' }, o || {});
const seed = {
  [STOR + 'insp']: { [dk]: [
    ins('青木　一郎', { seq: 1, id: 1 }),
    ins('石田　花子', { seq: 2, id: 2, time: '10:00', staff: KH, rentalLabel: '🔑 アルト・Sベージュ (9005)', rentalCarId: 'r1790000000002' }),
    ins('上野　三郎', { seq: 3, id: 3, time: '13:00', staff: KX }),
  ] },
  [STOR + 'honten-sched']: { [dk]: {
    '09:00': sch('加藤　四郎', { content: 'オイル交換・エレメント交換。左前のタイヤの空気が減るので見てほしいとのこと。', staff: KH, rcvBy: KH }),
    '10:00': sch('木村　五郎', { work: 'B', content: '左リアドアのへこみ。', staff: KS, rcvBy: KS, loaner: 'ハスラーオフブルー (8178)', loanerId: 1 }),
    '11:00': sch('工藤　七海', { content: '12か月点検。', rentalLabel: '🔑 スペカス・パール (1741)', rentalCarId: 'r1790000000001' }),
  } },
  [STOR + 'sanda-sched']: {}, [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'x7', name: '検査　太郎', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラーオフブルー', num: '8178' }], [STOR + 'sanda-cars']: [],
  [STOR + 'rentalcars']: [{ id: 'r1790000000001', name: 'スペカス・パール', num: '1741' }, { id: 'r1790000000002', name: 'アルト・Sベージュ', num: '9005' }],
  [STOR + 'honten-lres']: { '1': { b1: { fy: n.getFullYear(), fm: n.getMonth(), fd: n.getDate(), ty: n.getFullYear(), tm: n.getMonth(), td: n.getDate(), user: '木村　五郎', bookingKey: 'sched-' + dk + '-10:00', carName: 'ハスラーオフブルー', carNum: '8178' } } }, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
};

(async () => {
  const src = fs.readFileSync(HTML, 'utf8');
  console.log('① 部品 staffShort（ファイルから取り出して動かす）');
  const m = src.match(/const staffShort=\(v\)=>\{[\s\S]*?\n[^\n]*return k\+'共PC'[^\n]*\n/);
  ok(!!m, '部品 staffShort がある');
  if (m) {
    const f = new Function(m[0] + '; return staffShort;')();
    ok(f(KH) === '本共PC 山本　次郎', '本店の共有PC →「本共PC 氏名」', f(KH));
    ok(f(KS) === '三共PC 佐々木　六美', '三田店の共有PC →「三共PC 氏名」', f(KS));
    ok(f(KX) === '共PC 田中　七子', '端末の名前から店が読めない →「共PC 氏名」', f(KX));
    ok(f('検査　太郎') === '検査　太郎', '共PC の形でない担当は1文字も変えない');
    ok(f('') === '' && f(null) === '' && f(undefined) === '', '空・null は空の字');
    ok(f('山本(共PC 本店PC)') === '本共PC 山本', '半角のかっこでも読む', f('山本(共PC 本店PC)'));
    ok(f('（株）架空商事') === '（株）架空商事', 'かっこがあるだけの名前は変えない');
  }
  console.log('①-2 部品 carLabelNoColor（本番にある名前の形で）');
  const ca = src.indexOf('const CAR_COLOR_WORDS='), cb = src.indexOf('// ★タイムスケジュール（1日表示）の「指・見」', ca);
  ok(ca > 0 && cb > ca, '部品 carLabelNoColor がある');
  if (ca > 0 && cb > ca) {
    const g = new Function(src.slice(ca, cb) + '; return carLabelNoColor;')();
    const C = [['ハスラーオフブルー (8178)', 'ハスラー (8178)'], ['ハスラーベージュ2 (7177)', 'ハスラー (7177)'], ['アルトSベージュ (227)', 'アルト (227)'],
      ['スぺカス　XS　ブラック (8107)', 'スぺカス　XS (8107)'], ['スペーシア G イエロー (4750)', 'スペーシア G (4750)'], ['スペーシアカスタムブラック (1869)', 'スペーシアカスタム (1869)'],
      ['🔑 ハスラーTW・ブラック (8902)', '🔑 ハスラーTW (8902)'], ['🔑 スペカス・パール (1741)', '🔑 スペカス (1741)'], ['🔑 アルト・Sベージュ (9005)', '🔑 アルト (9005)'],
      ['🔑 RAIZE (3928)', '🔑 RAIZE (3928)'], ['ハスラー (123)', 'ハスラー (123)'], ['N-BOX (9012)', 'N-BOX (9012)'],
      ['ワゴンRスティングレー (1111)', 'ワゴンRスティングレー (1111)'], ['シルバー (5)', 'シルバー (5)'], ['', '']];
    const bad = C.filter(([a, b]) => g(a) !== b).map(([a]) => [a, g(a)]);
    ok(bad.length === 0, '色の言葉だけを外す（色の無い名前・スティングレー・色だけの名前は変えない）：' + C.length + '通り', bad);
  }
  ok(!/(loaner|rentalLabel|carName)\s*:\s*carLabelNoColor|carName\s*:\s*carNameNoColor/.test(src), '保存する所（loaner:・rentalLabel:・carName:）には使っていない');
  // ★鈑金の管理表（v3.173.0〜）も受付担当者を短く出している＝その部品の中の1つは数えない（この検査が見るのは1日表示の行）
  { const b0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), b1 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで'); const rest = b0 >= 0 && b1 > b0 ? src.slice(0, b0) + src.slice(b1) : src;
    const n = (rest.match(/staffShort\(row\.staff\)/g) || []).length;
    ok(n === 4, '当てているのは車検の行・整備の行の2か所だけ（字と title）', n); }
  ok(!/staff:\s*staffShort|rcvBy:\s*staffShort/.test(src), '保存する所（staff:・rcvBy:）には使っていない');

  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(src.replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => { const u = route.request().url(); const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();'; return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE + extra : '' }); });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(nm => document.body.innerText.includes(nm), ME.name, { timeout: 25000 });
  await page.evaluate(nm => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(nm) && e.offsetParent !== null); if (b) b.click(); }, ME.name);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン') && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForFunction(() => document.querySelectorAll('[data-rowstaff]').length >= 6, null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1500);

  console.log('② 1日表示（本物の画面）');
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-rowstaff]')].map(e => ({ k: e.getAttribute('data-rowstaff'), t: e.innerText, title: e.getAttribute('title'), w: Math.round(e.getBoundingClientRect().width) })));
  const S = got.filter(g => g.k === 'sched'), I = got.filter(g => g.k === 'insp');
  ok(S.some(g => g.t === '本共PC 山本　次郎'), '整備：本店の共有PCで受け付けた分が「本共PC 山本　次郎」', S.map(g => g.t));
  ok(S.some(g => g.t === '三共PC 佐々木　六美'), '整備：三田店の共有PCで受け付けた分が「三共PC 佐々木　六美」');
  ok(S.some(g => g.t === '検査　太郎'), '整備：自分の端末で受け付けた分はお名前だけ（今までどおり）');
  ok(I.some(g => g.t === '本共PC 山本　次郎'), '車検：同じ出し方', I.map(g => g.t));
  ok(I.some(g => g.t === '共PC 田中　七子'), '車検：店が読めない端末は「共PC 氏名」');
  ok(!got.some(g => /（共PC/.test(g.t)), '長い形（…（共PC …））は1つも出ていない');
  const one = S.find(g => g.t === '本共PC 山本　次郎');
  ok(one && one.title === '山本　次郎（共PC 本店PC（受付））', 'なぞると元の字（端末の名前まで）が読める', one && one.title);
  ok(S.find(g => g.t === '検査　太郎').title == null, '短くしていない担当には title を付けない');
  const wd = await page.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(e => e.innerText.indexOf('タイムスケジュール') >= 0); const tb = h.parentElement.parentElement.querySelector('table'); const th = [...tb.querySelectorAll('thead th')].find(t => t.innerText.trim() === '氏名'); return Math.round(th.getBoundingClientRect().width); });
  ok(wd <= 180, '整備の氏名の列が詰まっている（180px 以下。直す前は 240px ほど）', wd);
  // ★「ナンバー」の字は出さない（v3.160.1・2026-12-15 ユーザー指示）。番号だけを車種の下に出す
  const pl = await page.evaluate(() => [...document.querySelectorAll('[data-rowplate]')].map(e => ({ k: e.getAttribute('data-rowplate'), t: e.innerText.trim(), cell: e.closest('td').innerText })));
  ok(pl.filter(p => p.k === 'sched').length === 3 && pl.filter(p => p.k === 'sched').every(p => p.t === '5678'), '整備：車種の下は番号だけ（5678）', pl.filter(p => p.k === 'sched').map(p => p.t));
  ok(pl.filter(p => p.k === 'insp').length === 3 && pl.filter(p => p.k === 'insp').every(p => p.t === '1234'), '車検：車種の下は番号だけ（1234）', pl.filter(p => p.k === 'insp').map(p => p.t));
  ok(!pl.some(p => /ナンバー/.test(p.cell)), '車種のマスに「ナンバー」の字が無い');
  const wc = await page.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(e => e.innerText.indexOf('タイムスケジュール') >= 0); const tb = h.parentElement.parentElement.querySelector('table'); const th = [...tb.querySelectorAll('thead th')].find(t => t.innerText.trim() === '車種'); return Math.round(th.getBoundingClientRect().width); });
  ok(wc <= 75, '整備の車種の列が詰まっている（75px 以下。直す前は 92px ほど）', wc);
  // ★代車・レンタカーの欄は「車名 (番号)」だけ（v3.160.2）
  const cr = await page.evaluate(() => [...document.querySelectorAll('[data-rowcar]')].map(e => ({ t: e.innerText.trim(), title: e.getAttribute('title') })));
  ok(cr.some(c => c.t === 'ハスラー (8178)' && c.title === 'ハスラーオフブルー (8178)'), '整備：代車が「ハスラー (8178)」（なぞると元の名前）', cr);
  ok(cr.some(c => c.t === '🔑 スペカス (1741)'), '整備：レンタカーが「🔑 スペカス (1741)」', cr.map(c => c.t));
  ok(cr.some(c => c.t === '🔑 アルト (9005)'), '車検：レンタカーが「🔑 アルト (9005)」', cr.map(c => c.t));
  ok(!cr.some(c => /オフブルー|ベージュ|パール/.test(c.t)), '色の言葉は1つも出ていない');
  const sync = await page.evaluate(() => document.body.innerText.indexOf('オフブルー') < 0);
  ok(sync, '1日表示の画面に「オフブルー」の字が無い');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  console.log('③ 保存されている字は変わらない');
  const kept = await page.evaluate(([k1, k2, dk]) => { const a = window.__fakeFb.get(k1), b = window.__fakeFb.get(k2); return { s: a[dk]['09:00'].staff, r: a[dk]['09:00'].rcvBy, i: b[dk][1].staff }; }, [STOR + 'honten-sched', STOR + 'insp', dk]);
  ok(kept.s === KH && kept.r === KH && kept.i === KH, '保存先の staff・rcvBy は元の字のまま', kept);
  const keptCar = await page.evaluate(([k1, k2, k3, dk]) => { const a = window.__fakeFb.get(k1), b = window.__fakeFb.get(k2), c = window.__fakeFb.get(k3); return { l: a[dk]['10:00'].loaner, r: a[dk]['11:00'].rentalLabel, i: b[dk][1].rentalLabel, band: c['1'].b1.carName }; }, [STOR + 'honten-sched', STOR + 'insp', STOR + 'honten-lres', dk]);
  ok(keptCar.l === 'ハスラーオフブルー (8178)' && keptCar.r === '🔑 スペカス・パール (1741)' && keptCar.i === '🔑 アルト・Sベージュ (9005)' && keptCar.band === 'ハスラーオフブルー', '保存先の代車・レンタカーの名前は元の字のまま', keptCar);
  await page.evaluate(() => { const e = [...document.querySelectorAll('[data-rowstaff="sched"]')].find(x => x.innerText === '本共PC 山本　次郎'); e.closest('tr').click(); });
  await page.waitForSelector('input[placeholder="担当者名 or 番号"]', { timeout: 8000 }).catch(() => {});
  const fld = await page.evaluate(() => { const i = [...document.querySelectorAll('input[placeholder="担当者名 or 番号"]')].find(e => e.offsetParent !== null); return i ? i.value : null; });
  ok(fld === KH, '予約カードの担当欄は元の字のまま（カードは変えていない）', fld);
  ok(errs.length === 0, 'JSエラーなし', errs);

  await browser.close(); server.close();
  console.log(`結果：PASS ${pass} / FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
