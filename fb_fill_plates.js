// すでに Hub に入っている顧客ファイルの行へ、Excel のフルナンバー（地名・分類番号・かな）だけを足す（v3.155.0・2026-12-03）。
//   ★なぜ「入れ直し」でなくこれか：顧客ファイルの取り込みは、その月をまるごと Excel の中身で置き換える。
//     取り込んだ後に Hub で入れた予約の状態（本予約・仮予約・キャンセル・入庫日）が Excel の姿に戻ってしまう。
//     この道具は【noChi／noBun／noKana の3つだけ】を足す。状態・入庫日・4桁（no）・custId には1文字も触らない。
//   ★既定は「下見」。--write を付けないかぎり1文字も書かない。本番へは --prod --write --prod-yes の3つがそろって初めて書く。
//   ★書く前に必ず控え（fb_backup.js）を取る。取れなければ書かない。書いた後は読み直して数を確かめる。
//   ★突き合わせは custId（ファイル名＋行の番号＋お名前＋4桁）が【そっくり同じ】行だけ。
//     すでにフルナンバーが入っている行は書き換えない（違っていれば数だけ出す）。
//   ★お名前・番号は画面に出さない（件数だけ）。
//
//   node fb_fill_plates.js C:/Users/A/Downloads/202703.xlsx            … テスト版の下見
//   node fb_fill_plates.js C:/Users/A/Downloads/202703.xlsx --prod     … 本番の下見（読むだけ）
//   node fb_fill_plates.js <xlsx> --prod --write --prod-yes            … 本番へ書く
//   --file <月>  Hub の月ファイル名（既定は Excel のファイル名＝202703）
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const args = process.argv.slice(2);
const XL = args.find(a => !a.startsWith('--') && /\.xlsx$/i.test(a));
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const PROD = args.includes('--prod'), WRITE = args.includes('--write'), PROD_YES = args.includes('--prod-yes');
const STOR = PROD ? 'hub-v8-' : 'hub-v8-dev-';
if (!XL || !fs.existsSync(XL)) { console.error('Excel（.xlsx）のファイルを指定してください'); process.exit(1); }
const NAME = opt('--file') || path.basename(XL).replace(/\.[^.]+$/, '');
if (PROD && WRITE && !PROD_YES) { console.error('本番へ書くには --prod-yes も付けてください（下見は --write なしで）'); process.exit(1); }

// ── Excel を読む（展開して1枚目を、画面の取り込み＝SheetJS の header:1 と同じ並びにする）──
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hubplate-'));
try { execFileSync('tar', ['-xf', XL, '-C', tmp], { stdio: 'ignore' }); } catch (e) { console.error('Excel を開けませんでした：' + e.message); process.exit(1); }
const rd = p => fs.readFileSync(path.join(tmp, p), 'utf8');
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const strs = fs.existsSync(path.join(tmp, 'xl', 'sharedStrings.xml'))
  ? [...rd('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unesc([...m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''))) : [];
// 1枚目のシート（workbook の並び順の最初）
const wbx = rd('xl/workbook.xml'), rels = rd('xl/_rels/workbook.xml.rels');
const rid = (wbx.match(/<sheet [^>]*r:id="([^"]+)"/) || [])[1];
const target = ((rels.match(new RegExp('<Relationship [^>]*Id="' + rid + '"[^>]*Target="([^"]+)"')) || rels.match(new RegExp('<Relationship [^>]*Target="([^"]+)"[^>]*Id="' + rid + '"')) || [])[1] || 'worksheets/sheet1.xml').replace(/^\/?xl\//, '');
const sh = rd(path.join('xl', target));
if (!/<dimension ref="A1[:"]/.test(sh)) { console.error('シートの使っている範囲が A1 から始まっていません（行の番号がずれるので止めます）'); process.exit(1); }
const colIdx = s => [...s].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const rows = [];
for (const rm of sh.matchAll(/<row [^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
  const arr = [];
  for (const cm of rm[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const a = cm[2] || '', inner = cm[3] || ''; const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; const is = (inner.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/) || [])[1];
    arr[colIdx(cm[1])] = (/t="s"/.test(a) && v != null) ? strs[Number(v)] : unesc(is != null ? is : (v != null ? v : ''));
  }
  rows[Number(rm[1]) - 1] = arr;
}
for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || [];
fs.rmSync(tmp, { recursive: true, force: true });

// ── 見出しと列（customers.html の parseExcelFile と同じ決まり）──
let hr = -1; for (let i = 0; i < Math.min(15, rows.length); i++) { const s = rows[i].join(''); if (['名称', 'NO', '車種', '点検', '満期'].filter(k => s.includes(k)).length >= 2) { hr = i; break; } }
if (hr < 0) { console.error('見出しの行が見つかりません'); process.exit(1); }
const norm = s => String(s || '').replace(/[\s　]/g, '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).toUpperCase();
const H = rows[hr].map(h => String(h == null ? '' : h).trim());
const fc = (...k) => { for (const x of k) { const i = H.findIndex(h => norm(h).includes(norm(x))); if (i >= 0) return i; } return -1; };
const cName = fc('名称', '氏名'), cNo = fc('NO', 'ナンバー'), cChi = fc('事務局', '地名', '陸運'), cBun = fc('種別', '分類番号');
const cKana = H.findIndex(h => /^(かな|カナ|ひらがな)/.test(norm(h)));
if (cChi < 0 || cBun < 0 || cKana < 0) { console.error('地名・分類番号・かな の列がそろっていません（' + [cChi, cBun, cKana].map(i => i >= 0 ? H[i] : '（なし）').join('・') + '）'); process.exit(1); }
const chi = v => { const s = String(v == null ? '' : v).replace(/[\s　]/g, ''); return (s && s.length <= 6 && !/[0-9０-９]/.test(s)) ? s : ''; };
const bun = v => { const s = String(v == null ? '' : v).replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\s　]/g, '').toUpperCase(); return /^[0-9A-Z]{1,3}$/.test(s) ? s : ''; };
const kana = v => { const s = String(v == null ? '' : v).replace(/[\s　]/g, '').replace(/[Ａ-Ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); return /^[ぁ-ゖァ-ヺA-Z]$/.test(s) ? s : ''; };
const mkId = (i, name, no) => `${NAME}__${i}__${String(name || '').replace(/[\s　]/g, '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))}__${String(no || '').trim()}`;
const xl = {}; let xn = 0;
for (let i = hr + 1; i < rows.length; i++) {
  const r = rows[i]; const name = String(r[cName] || '').trim(); if (!name || name.includes('合計') || name.includes('件数')) continue; xn++;
  const p = { noChi: chi(r[cChi]), noBun: bun(r[cBun]), noKana: kana(r[cKana]) };
  if (p.noChi && p.noBun && p.noKana) xl[mkId(i, name, String(r[cNo] || '').trim())] = p;   // 3つそろった行だけ（取り込みと同じ）
}
console.log(`Excel「${path.basename(XL)}」：お客様 ${xn}行・フルナンバーにできる ${Object.keys(xl).length}行（列：${H[cChi]}／${H[cBun]}／${H[cKana]}）`);

// ── Hub を読む ──
const cand = [path.join(__dirname, 'node_modules'), 'C:/Users/A/Documents/Hub重要書類/復旧道具/node_modules', path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify', 'node_modules')];
const admin = require(path.join(cand.find(c => fs.existsSync(path.join(c, 'firebase-admin'))), 'firebase-admin'));
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json', 'utf8'))) });
const db = admin.firestore();
const parseV = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };
const rowsOf = v => Array.isArray(v) ? v : (v && Array.isArray(v.customers) ? v.customers : null);
// 1本のチャンクに足す（中身の形＝配列か {customers} はそのまま）。数を返す
const fillChunk = v => {
  const arr = rowsOf(v); const n = { add: 0, same: 0, diff: 0, none: 0 }; if (!arr) return { v, n };
  const out = arr.map(r => {
    const p = r && xl[r.custId]; if (!p) { n.none++; return r; }
    if (r.noChi || r.noBun || r.noKana) { if (r.noChi === p.noChi && r.noBun === p.noBun && r.noKana === p.noKana) n.same++; else n.diff++; return r; }
    n.add++; return { ...r, noChi: p.noChi, noBun: p.noBun, noKana: p.noKana };
  });
  return { v: Array.isArray(v) ? out : { ...v, customers: out }, n };
};
(async () => {
  const where = PROD ? '本番' : 'テスト版';
  const fiS = await db.collection('kv').doc(STOR + 'cf-' + NAME + '-index').get();
  const fi = fiS.exists ? parseV((fiS.data() || {}).v) : null;
  const chunks = Number(fi && fi.chunks) || 0;
  if (!chunks) { console.log(`${where} に「${NAME}」の顧客ファイルがありません。何もしません。`); process.exit(0); }
  const plan = []; const tot = { add: 0, same: 0, diff: 0, none: 0, rows: 0 };
  for (let i = 0; i < chunks; i++) {
    const id = STOR + 'cf-' + NAME + '-chunk-' + i; const s = await db.collection('kv').doc(id).get();
    const v = s.exists ? parseV((s.data() || {}).v) : undefined;
    if (!rowsOf(v)) { console.error(`${id} が読めません。何もしません。`); process.exit(1); }
    const { n } = fillChunk(v); tot.rows += rowsOf(v).length; ['add', 'same', 'diff', 'none'].forEach(k => tot[k] += n[k]);
    if (n.add) plan.push({ id, i, add: n.add });
  }
  console.log(`${where}「${NAME}」：${tot.rows}行（${chunks}本）`);
  console.log(`  足す ${tot.add}行／もう同じフルが入っている ${tot.same}行／違うフルが入っている（触らない）${tot.diff}行／Excel に合う行が無い・フルにできない ${tot.none}行`);
  console.log('  ★足すのは 地名・分類番号・かな の3つだけ。状態・入庫日・4桁・custId には触りません。');
  if (!WRITE) { console.log('\n（下見だけです。書くには --write' + (PROD ? ' --prod-yes' : '') + ' を付けてください）'); process.exit(0); }
  if (!plan.length) { console.log('足す行がありません。'); process.exit(0); }
  console.log('\n── 念のため、いまの中身の控えを取ります ──');
  try { execFileSync(process.execPath, [path.join(__dirname, 'fb_backup.js')].concat(PROD ? [] : ['--dev']), { stdio: 'inherit' }); }
  catch (e) { console.error('控えが取れなかったので、書くのをやめました'); process.exit(1); }
  console.log('\n── 書きます（1本ずつトランザクション＝その間に画面が保存しても、その保存を消さない）──');
  let added = 0;
  for (const p of plan) {
    const ref = db.collection('kv').doc(p.id);
    const n = await db.runTransaction(async tx => {
      const s = await tx.get(ref); const v = s.exists ? parseV((s.data() || {}).v) : undefined;
      if (!rowsOf(v)) throw new Error(p.id + ' が読めません');
      const r = fillChunk(v); if (!r.n.add) return 0;
      tx.set(ref, { v: JSON.stringify(r.v), u: admin.firestore.FieldValue.serverTimestamp() });
      return r.n.add;
    });
    added += n; console.log(`  ✔ ${NAME} の ${p.i + 1}本目：${n}行`);
  }
  // 読み直して確かめる
  let ok = 0;
  for (let i = 0; i < chunks; i++) { const s = await db.collection('kv').doc(STOR + 'cf-' + NAME + '-chunk-' + i).get(); (rowsOf(parseV((s.data() || {}).v)) || []).forEach(r => { const p = r && xl[r.custId]; if (p && r.noChi === p.noChi && r.noBun === p.noBun && r.noKana === p.noKana) ok++; }); }
  console.log(`\n  書いた ${added}行／読み直して Excel と同じフルが入っている ${ok}行（足す前から同じだった ${tot.same}行を含む）`);
  if (ok < added + tot.same) { console.error('  ✖ 数が合いません'); process.exit(1); }
  console.log('  ✔ 確かめました。画面は開き直すとフルで出ます。');
  process.exit(0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
