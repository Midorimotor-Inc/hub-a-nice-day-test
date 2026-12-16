// 顧客リストのファイル取り込みで、フルナンバー（地名・分類番号・かな・4桁）を読む（v3.155.0・2026-12-03）。
//   元ファイル（202703）は 地名＝見出し「事務局」／分類番号＝「種別」／かな＝「かな」／4桁＝「NO.」の4列に分かれている。
//   ・4桁（no）はこれまでどおり（custId は変わらない）
//   ・フルは noChi／noBun／noKana（予約カードと同じ名前）。形の合わないマスは入れない
//   ・列の無い古いファイルは今までと1文字も変わらない（項目を足さない）
//   ・リストの「No.」の欄はフル（無ければ4桁）
//   ・取り込みの確認の窓に「フルナンバー N件」が出る
//   架空のお客様だけを使う。Excel は検査の中で SheetJS（customers.html が CDN から読むもの）で組み立てる。にせの firebase。
//   実行: node cust_plate_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8564, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML_CU || 'customers.html';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', uid: 'uid_egawa', name: '江川京志', store: 'honten' };
const signedInInit = ([k, me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.uid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: 'h7', role: 'admin', active: true, kind: 'staff' } };
  st['devices/dev-test'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'shared', l: 'テストPC', ua: 'test', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev-test');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: 'h7', name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'shared');
};
const seed = {
  [STOR + 'cf-index']: [], [STOR + 'cust-updates']: [], [STOR + 'insp']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
};
// 元ファイルと同じ並び（見出しは4行目・ふりがなの付いた見出し）
const HEAD = ['', '点検満期日', '名称', '事務局ジムキョク', '種別シュベツ', 'かな', 'NO.', '車種名', '投函日①トウカンビ', '予約ヨヤク', '投函日②トウカンビ', '予約ヨヤク', '入庫日ニュウコビ', '特典トクテン', '種類シュルイ', '入庫店舗ニュウコテンポ', '担当タントウ', '備考ビコウ'];
const ROWS = [
  ['', '2099-12-20', '試験　太郎', '神戸', 580, 'あ', 1234, 'ハスラー'],
  ['', '2099-12-21', '試験　花子', '姫路', '50A', 'さ', 56, 'ジムニー'],         // 分類番号に英字・4桁が2桁
  ['', '2099-12-22', '試験　次郎', '', '', '', 77, 'アルト'],                    // ナンバーの頭が空＝4桁だけ
  ['', '2099-12-23', '試験　三郎', '神戸', 500, 'ふりがな', 9, 'ワゴンR'],          // かなの形が違う＝かなは入れない
  ['', '2099-12-24', '試験　四郎', ' 神戸 ', '５８０', ' わ ', 4321, 'スペーシア'],  // 空白・全角＝直して入れる
];
const OLD_HEAD = ['', '点検満期日', '名称', 'NO.', '車種名', '投函日①', '予約', '投函日②', '予約', '入庫日'];
const OLD_ROWS = [['', '2099-11-20', '試験　古田', 3310, 'タント']];
// ★車台番号の列（v3.161.0・これから取り込むファイルに入っていれば読む）
const VIN_HEAD = [...OLD_HEAD, '車台番号シャダイバンゴウ'];
const VIN_ROWS = [
  ['', '2099-10-20', '試験　車台', 3310, 'タント', '', '', '', '', '', ' mk53s－123456 '],   // 小文字・全角ハイフン・空白＝そろえて入れる
  ['', '2099-10-21', '試験　無台', 3311, 'アルト', '', '', '', '', '', ''],                  // 空＝項目を足さない
  ['', '2099-10-22', '試験　変台', 3312, 'ミラ', '', '', '', '', '', '不明'],                // 車台番号の形でない＝入れない
];
const mkXlsx = ([head, rows]) => {   // ページの中で動かす（SheetJS）
  const aoa = [['車検DM'], [''], [''], head, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
};
(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'customers.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(DIR, HTML), 'utf8')); return; }
    fs.readFile(path.join(DIR, p), (err, d) => { if (err) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(signedInInit, [0, ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const body = (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + '\n(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body });
  });
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && m.text().indexOf('[BABEL]') < 0 && m.text().indexOf('deoptimised') < 0) errs.push(m.text().slice(0, 200)); });
  const dialogs = []; page.on('dialog', async d => { dialogs.push(d.message()); await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/customers.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof XLSX !== 'undefined' && typeof parseExcelFile === 'function', null, { timeout: 30000 });

  console.log('\n■ 読み取り（parseExcelFile）');
  const parse = async (name, spec) => page.evaluate(async ([name, bytes]) => { const r = await parseExcelFile(new File([new Uint8Array(bytes)], name)); return { cols: r.cols, customers: r.customers }; }, [name, await page.evaluate(mkXlsx, spec)]);
  const P = await parse('209912.xlsx', [HEAD, ROWS]);
  const by = n => P.customers.find(c => c.name === n) || {};
  t('5人とも読める', P.customers.length === 5, P.customers.length);
  t('試験 太郎：神戸／580／あ／1234', by('試験　太郎').noChi === '神戸' && by('試験　太郎').noBun === '580' && by('試験　太郎').noKana === 'あ' && by('試験　太郎').no === 1234, by('試験　太郎'));
  t('★4桁（no）と custId は今までどおり', by('試験　太郎').custId === '209912__4__試験太郎__1234', by('試験　太郎').custId);
  t('試験 花子：分類番号の英字（50A）も読む・4桁が2桁でもよい', by('試験　花子').noBun === '50A' && by('試験　花子').noChi === '姫路' && by('試験　花子').no === 56, by('試験　花子'));
  t('試験 次郎：頭が空なら項目を足さない（4桁だけ）', !('noChi' in by('試験　次郎')) && !('noBun' in by('試験　次郎')) && !('noKana' in by('試験　次郎')) && by('試験　次郎').no === 77, by('試験　次郎'));
  t('試験 三郎：かなの形が違う（4文字）時は、半端に入れず4桁だけ（「神戸5009」にしない）', !('noKana' in by('試験　三郎')) && !('noChi' in by('試験　三郎')) && !('noBun' in by('試験　三郎')) && by('試験　三郎').no === 9, by('試験　三郎'));
  t('試験 四郎：空白を詰め、全角の数字を半角に', by('試験　四郎').noChi === '神戸' && by('試験　四郎').noBun === '580' && by('試験　四郎').noKana === 'わ', by('試験　四郎'));
  t('列の名前と件数が取り込み結果に入る（4つそろったフル＝太郎・花子・四郎の3件）', P.cols.plateCols === 3 && P.cols.plateCount === 3 && /事務局/.test(P.cols.plateHeader) && /種別/.test(P.cols.plateHeader), P.cols);
  const O = await parse('209911.xlsx', [OLD_HEAD, OLD_ROWS]);
  t('★列の無い古い形のファイルは、項目を1つも足さない', O.customers.length === 1 && !Object.keys(O.customers[0]).some(k => /^no(Chi|Bun|Kana)$/.test(k)) && O.customers[0].no === 3310 && O.cols.plateCols === 0, O.customers[0]);

  console.log('\n■ 車台番号の列（v3.161.0）');
  const V = await parse('209910.xlsx', [VIN_HEAD, VIN_ROWS]);
  const vby = n => V.customers.find(c => c.name === n) || {};
  t('★車台番号の列があれば読む（全角・小文字・空白をそろえる）', vby('試験　車台').vin === 'MK53S-123456', vby('試験　車台'));
  t('★空の行・車台番号の形でない字の行には項目を足さない', V.customers.length === 3 && !('vin' in vby('試験　無台')) && !('vin' in vby('試験　変台')), [vby('試験　無台'), vby('試験　変台')]);
  t('取り込みの結果に列の名前と件数が入る', /車台番号/.test(V.cols.vinHeader) && V.cols.vinCount === 1, V.cols);
  t('★4桁・custId は今までどおり', vby('試験　車台').no === 3310 && vby('試験　車台').custId === '209910__4__試験車台__3310', vby('試験　車台'));
  t('★列の無いファイルには vin を1つも足さない', !('vin' in O.customers[0]) && !O.cols.vinHeader && !O.cols.vinCount && !P.customers.some(c => 'vin' in c), O.cols);
  t('★索引の行：車台番号のある人だけ v を持つ', await page.evaluate(() => cfxRow({ name: 'a', no: 1, vin: 'MK53S-123456' }, 'f').v === 'MK53S-123456' && !('v' in cfxRow({ name: 'a', no: 1 }, 'f'))));

  console.log('\n■ 取り込み（画面から）');
  const bytes = await page.evaluate(mkXlsx, [HEAD, ROWS]);
  await page.setInputFiles('input[type="file"][accept*=".xlsx"]', { name: '209912.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes) });
  const saved = await page.waitForFunction(k => { const a = window.__fakeFb.get(k + 'cf-209912-chunk-0'); return Array.isArray(a) && a.length === 5; }, STOR, { timeout: 30000 }).then(() => true).catch(() => false);
  t('取り込みの確認の窓に「フルナンバー 3件」と列の名前が出る', dialogs.some(m => /フルナンバー 3件（列「事務局ジムキョク・種別シュベツ・かな」と4桁）/.test(m)), dialogs);
  t('保存した顧客ファイルにフルナンバーが入る', saved && await page.evaluate(k => { const r = (window.__fakeFb.get(k + 'cf-209912-chunk-0') || []).find(x => x.name === '試験　太郎'); return !!r && r.noChi === '神戸' && r.noBun === '580' && r.noKana === 'あ' && r.no === 1234; }, STOR));
  const cellOf = n => page.evaluate(n => { const tr = [...document.querySelectorAll('tr')].find(e => e.innerText.includes(n)); const td = tr && tr.querySelector('td[data-custplate]'); return td ? td.innerText.trim() : null; }, n);
  await page.waitForFunction(() => document.body.innerText.includes('試験　太郎'), null, { timeout: 20000 }).catch(() => {});
  t('リストの No. の欄はフルで出る（神戸580あ1234）', await cellOf('試験　太郎') === '神戸580あ1234', await cellOf('試験　太郎'));
  t('フルの無い人は4桁のまま（77）', await cellOf('試験　次郎') === '77', await cellOf('試験　次郎'));
  t('かなの形が違った人も4桁のまま（9）', await cellOf('試験　三郎') === '9', await cellOf('試験　三郎'));
  console.log('\n■ 全月から探す（索引）');
  const idxOk = await page.waitForFunction(k => { const a = window.__fakeFb.get(k + 'cf-search-chunk-0'); return Array.isArray(a) && a.some(r => r.n === '試験　太郎'); }, STOR, { timeout: 30000 }).then(() => true).catch(() => false);
  t('索引の行：フルのある人は h＝頭（神戸580あ）／無い人は h を持たない', idxOk && await page.evaluate(k => { const a = window.__fakeFb.get(k + 'cf-search-chunk-0') || []; const f = n => a.find(r => r.n === n) || {};
    return f('試験　太郎').h === '神戸580あ' && f('試験　太郎').no === 1234 && !('h' in f('試験　次郎')) && !('h' in f('試験　三郎')); }, STOR), await page.evaluate(k => window.__fakeFb.get(k + 'cf-search-chunk-0'), STOR));
  await page.fill('input[placeholder*="電話は下4桁"]', '神戸580あ');
  t('フルナンバーで探せて、結果もフルで出る（No.神戸580あ1234）', await page.waitForFunction(() => document.body.innerText.includes('No.神戸580あ1234'), null, { timeout: 8000 }).then(() => true).catch(() => false), await page.evaluate(() => document.body.innerText.slice(0, 600)));
  await page.fill('input[placeholder*="電話は下4桁"]', '77');
  t('フルの無い人は結果も4桁のまま（No.77）', await page.waitForFunction(() => /No\.77(?![0-9])/.test(document.body.innerText) && !/No\.[^0-9\s・]+77/.test(document.body.innerText), null, { timeout: 8000 }).then(() => true).catch(() => false));
  await page.fill('input[placeholder*="電話は下4桁"]', '');
  t('フルの欄は折り返さない', await page.evaluate(() => { const td = document.querySelector('td[data-custplate]'); return !!td && getComputedStyle(td).whiteSpace === 'nowrap'; }));

  console.log('\n■ 202703 からのファイルでフルナンバーの列が無い時は知らせる（それより前は何も出さない）');
  const importAs = async (name, spec) => { const n0 = dialogs.length; const b = await page.evaluate(mkXlsx, spec);
    await page.setInputFiles('input[type="file"][accept*=".xlsx"]', { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b) });
    for (let k = 0; k < 60 && dialogs.length <= n0; k++) await page.waitForTimeout(250);
    const m = dialogs[n0] || ''; await page.waitForFunction(([k, f]) => Array.isArray(window.__fakeFb.get(k + 'cf-' + f + '-chunk-0')), [STOR, name.replace(/\.xlsx$/, '')], { timeout: 30000 }).catch(() => {}); return m; };
  const mNew = await importAs('209911.xlsx', [OLD_HEAD, OLD_ROWS]);
  t('209911（202703 より後）で列が無い → ⚠ 4桁だけで取り込みます', /⚠ フルナンバーの列（事務局・種別・かな）が見つかりません/.test(mNew), mNew);
  const mOld = await importAs('202602.xlsx', [OLD_HEAD, OLD_ROWS]);
  t('202602（202703 より前）で列が無い → 何も出さない', !!mOld && !/フルナンバー/.test(mOld), mOld);
  t('209912（列あり）の確認には ⚠ が出ていない', dialogs.some(m => /「209912」/.test(m) && /フルナンバー 3件/.test(m) && !/⚠ フルナンバーの列/.test(m)));

  console.log('\n■ 車台番号つきのファイルを画面から取り込む（v3.161.0）');
  const mVin = await (async () => { const n0 = dialogs.length; const b = await page.evaluate(mkXlsx, [VIN_HEAD, VIN_ROWS]);
    await page.setInputFiles('input[type="file"][accept*=".xlsx"]', { name: '209910.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b) });
    for (let k = 0; k < 60 && dialogs.length <= n0; k++) await page.waitForTimeout(250);
    await page.waitForFunction(k => { const a = window.__fakeFb.get(k + 'cf-209910-chunk-0'); return Array.isArray(a) && a.length === 3; }, STOR, { timeout: 30000 }).catch(() => {}); return dialogs[n0] || ''; })();
  t('取り込みの確認の窓に「車台番号 1件」と列の名前が出る', /車台番号 1件（列「車台番号シャダイバンゴウ」）/.test(mVin), mVin);
  t('★保存した顧客ファイルと索引に車台番号が入る', await page.waitForFunction(k => { const r = (window.__fakeFb.get(k + 'cf-209910-chunk-0') || []).find(x => x.name === '試験　車台'); const ix = (window.__fakeFb.get(k + 'cf-search-chunk-0') || []).find(x => x.n === '試験　車台');
    return !!r && r.vin === 'MK53S-123456' && !!ix && ix.v === 'MK53S-123456'; }, STOR, { timeout: 30000 }).then(() => true).catch(() => false));
  console.log('\n■ 予約へ渡す（ファイルの中身で見張る）');
  const SRC = fs.readFileSync(path.join(DIR, HTML), 'utf8');
  t('リストからの予約（rowBase）にフルナンバーを渡す', /note,no:customer\.no,\s*\n\s*\.\.\.plateParts\(customer\)/.test(SRC));
  t('同期チェックの「スケジュールに追加する」でも渡す', SRC.indexOf("no:c.no||'',...plateParts(c),") >= 0);
  const MOB = fs.readFileSync(path.join(DIR, 'mobile.html'), 'utf8');
  t('スマホのリストからの予約でも渡す', MOB.indexOf("noChi:cust.noChi||'',noBun:cust.noBun||'',noKana:cust.noKana||''") >= 0);
  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('写真: ' + process.env.SHOT); }
  await browser.close(); server.close();
  console.log((fail ? '❌ FAIL' : '✅ PASS') + `  成功 ${pass} / 失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
