// 担当の出し方：共有PCで受け付けた分を短く出す（v3.160.0・2026-12-15）
//   1日表示（車検の行・整備の行）で「山本 次郎（共PC 本店PC（受付））」→「本共PC 山本 次郎」。
//   あわせて、車種の下の「ナンバー ◯◯」は番号だけに（v3.160.1）。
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
    ins('石田　花子', { seq: 2, id: 2, time: '10:00', staff: KH }),
    ins('上野　三郎', { seq: 3, id: 3, time: '13:00', staff: KX }),
  ] },
  [STOR + 'honten-sched']: { [dk]: {
    '09:00': sch('加藤　四郎', { content: 'オイル交換・エレメント交換。左前のタイヤの空気が減るので見てほしいとのこと。', staff: KH, rcvBy: KH }),
    '10:00': sch('木村　五郎', { work: 'B', content: '左リアドアのへこみ。', staff: KS, rcvBy: KS }),
    '11:00': sch('工藤　七海', { content: '12か月点検。' }),
  } },
  [STOR + 'sanda-sched']: {}, [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'x7', name: '検査　太郎', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: { '1': {} }, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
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
  ok((src.match(/staffShort\(row\.staff\)/g) || []).length === 4, '当てているのは車検の行・整備の行の2か所だけ（字と title）', (src.match(/staffShort\(row\.staff\)/g) || []).length);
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
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  console.log('③ 保存されている字は変わらない');
  const kept = await page.evaluate(([k1, k2, dk]) => { const a = window.__fakeFb.get(k1), b = window.__fakeFb.get(k2); return { s: a[dk]['09:00'].staff, r: a[dk]['09:00'].rcvBy, i: b[dk][1].staff }; }, [STOR + 'honten-sched', STOR + 'insp', dk]);
  ok(kept.s === KH && kept.r === KH && kept.i === KH, '保存先の staff・rcvBy は元の字のまま', kept);
  await page.evaluate(() => { const e = [...document.querySelectorAll('[data-rowstaff="sched"]')].find(x => x.innerText === '本共PC 山本　次郎'); e.closest('tr').click(); });
  await page.waitForSelector('input[placeholder="担当者名 or 番号"]', { timeout: 8000 }).catch(() => {});
  const fld = await page.evaluate(() => { const i = [...document.querySelectorAll('input[placeholder="担当者名 or 番号"]')].find(e => e.offsetParent !== null); return i ? i.value : null; });
  ok(fld === KH, '予約カードの担当欄は元の字のまま（カードは変えていない）', fld);
  ok(errs.length === 0, 'JSエラーなし', errs);

  await browser.close(); server.close();
  console.log(`結果：PASS ${pass} / FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
