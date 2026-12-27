// Excel の「鈑金入金管理表」（月ごとのシート・1件5行）を、Hub の「管理表だけの行」（kv の bpx-YYYY-MM）へ移す（2026-12-27）。
//   ユーザー指示「今年1年分のデータを移し替えてください。スケジュールの方には入らないですけども、管理表に、この内容を全部」。
//   ★スケジュール（整備の入れ物）には1文字も書かない。書くのは bpx-index と bpx-YYYY-MM だけ（月＝入庫日の月）。
//   ★既定は「下見」。--write を付けないかぎり1文字も書かない。本番へは --prod --write --prod-yes の3つがそろって初めて書く。
//   ★書く前に必ず控え（fb_backup.js）を取る。取れなければ書かない。書いた後は読み直して、件数と金額の合計を確かめる。
//   ★行の番号は Excel の場所から作る（xim＋年月＋店＋行）＝何度流しても同じ番号。すでにある番号は書き換えない（Hub で直した分を消さない）。
//     取り込みをやり直したい時だけ --replace（この道具が入れた番号の行を、Excel の中身で置き換える）。
//   ★お名前は画面に出さない（「1月 本店 №3」のように場所で言う）。
//
//   node fb_bpx_import.js "C:/…/2026 鈑金入金管理表.xlsx"              … テスト版の下見（Hub は読まない）
//   node fb_bpx_import.js <xlsx> --list                                … 形の合わなかった所を1件ずつ出す
//   node fb_bpx_import.js <xlsx> --dup                                 … 本番の毎朝の控えと見比べて、スケジュールの鈑金の予約と重なる分を数える（読むのは控えのファイル）
//   node fb_bpx_import.js <xlsx> --write                               … テスト版へ書く
//   node fb_bpx_import.js <xlsx> --prod --write --prod-yes             … 本番へ書く
//   --nodate-out   入金日が Excel に無い「済み」の行に、出庫日（無ければ入庫日）を入金日として入れる（備考にその旨を書く）
//   --json <保存先>  読み替えた結果を JSON で保存する（お名前が入る。検査用）
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const args = process.argv.slice(2);
const XL = args.find(a => !a.startsWith('--') && /\.xlsx$/i.test(a));
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const PROD = args.includes('--prod'), WRITE = args.includes('--write'), PROD_YES = args.includes('--prod-yes'), REPLACE = args.includes('--replace');
const LIST = args.includes('--list'), DUP = args.includes('--dup'), NODATE_OUT = args.includes('--nodate-out');
const STOR = PROD ? 'hub-v8-' : 'hub-v8-dev-';
if (!XL || !fs.existsSync(XL)) { console.error('Excel（.xlsx）のファイルを指定してください'); process.exit(1); }
if (PROD && WRITE && !PROD_YES) { console.error('本番へ書くには --prod-yes も付けてください（下見は --write なしで）'); process.exit(1); }

// ───────── Excel を読む（値・塗りの色）─────────
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hubbpx-'));
{ const wtar = 'C:/Windows/System32/tar.exe'; try { execFileSync(fs.existsSync(wtar) ? wtar : 'tar', ['-xf', XL, '-C', tmp], { stdio: 'ignore' }); } catch (e) { console.error('Excel を開けませんでした：' + e.message); process.exit(1); } }
const rd = p => fs.readFileSync(path.join(tmp, p), 'utf8');
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-fA-F]+);/g, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&');
const colN = c => { let n = 0; for (const ch of c) n = n * 26 + (ch.charCodeAt(0) - 64); return n; };
const SS = []; { const x = rd('xl/sharedStrings.xml'); const re = /<si>([\s\S]*?)<\/si>/g; let m; while ((m = re.exec(x))) { const body = m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ''); let t = ''; const r2 = /<t[^>]*>([\s\S]*?)<\/t>/g; let k; while ((k = r2.exec(body))) t += unesc(k[1]); SS.push(t); } }
// テーマの色（lt1, dk1, lt2, dk2, accent1〜6）
const THEME = (() => { try { const t = rd('xl/theme/theme1.xml'); const g = n => { const m = t.match(new RegExp('<a:' + n + '>\\s*<a:(?:srgbClr val|sysClr [^>]*lastClr)="([0-9A-Fa-f]{6})"')); return m ? m[1].toUpperCase() : '000000'; }; return ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(g); } catch (e) { return ['FFFFFF', '000000', 'E7E6E6', '44546A', '5B9BD5', 'ED7D31', 'A5A5A5', 'FFC000', '4472C4', '70AD47']; } })();
const rgbOf = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const hexOf = a => a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const tintOf = (hex, t) => { const [r, g, b] = rgbOf(hex); return hexOf(t < 0 ? [r * (1 + t), g * (1 + t), b * (1 + t)] : [r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t]); };
const STY = rd('xl/styles.xml');
const FILLS = []; { const a = STY.match(/<fills[^>]*>([\s\S]*?)<\/fills>/); const re = /<fill>([\s\S]*?)<\/fill>/g; let m; while ((m = re.exec(a[1]))) { const f = m[1]; const pt = (f.match(/patternType="([^"]+)"/) || [])[1] || ''; const fg = f.match(/<fgColor([^>]*)\/>/); let c = ''; if (fg && pt && pt !== 'none') { const r = fg[1].match(/rgb="([^"]+)"/), th = fg[1].match(/theme="(\d+)"/), ti = fg[1].match(/tint="([^"]+)"/); c = r ? r[1].slice(-6).toUpperCase() : th ? tintOf(THEME[+th[1]] || 'FFFFFF', ti ? +ti[1] : 0) : ''; } FILLS.push(c); } }
const XFS = []; { const a = STY.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/); const re = /<xf ([^>]*?)(\/>|>)/g; let m; while ((m = re.exec(a[1]))) XFS.push(FILLS[+((m[1].match(/fillId="(\d+)"/) || [])[1] || 0)] || ''); }
const WBX = rd('xl/workbook.xml'), RELS = rd('xl/_rels/workbook.xml.rels');
const DATE1904 = /date1904="(1|true)"/.test(WBX);
const SHEETS = []; { const re = /<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g; let m; while ((m = re.exec(WBX))) { const t = (RELS.match(new RegExp('Id="' + m[2] + '"[^>]*Target="([^"]*)"')) || RELS.match(new RegExp('Target="([^"]*)"[^>]*Id="' + m[2] + '"')))[1]; SHEETS.push({ name: unesc(m[1]), file: 'xl/' + t.replace(/^\/?xl\//, '') }); } }
const readSheet = sh => {
  const x = rd(sh.file), cells = {}; let maxR = 0; const re = /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m;
  while ((m = re.exec(x))) { const c = colN(m[1]), r = +m[2], at = m[3], body = m[4] || ''; const s = +((at.match(/ s="(\d+)"/) || [])[1] || 0), t = (at.match(/ t="([^"]+)"/) || [])[1] || '';
    let v = null; const vm = body.match(/<v>([\s\S]*?)<\/v>/);
    if (t === 's' && vm) v = SS[+vm[1]]; else if (t === 'inlineStr') { const im = body.match(/<t[^>]*>([\s\S]*?)<\/t>/); v = im ? unesc(im[1]) : ''; } else if (t === 'str' && vm) v = unesc(vm[1]); else if (vm && t !== 'e') v = +vm[1];
    cells[r + ',' + c] = { v, fill: XFS[s] || '' }; if (v != null && r > maxR) maxR = r; }
  return { maxR, get: (r, c) => cells[r + ',' + c] || { v: null, fill: '' } };
};
const toIso = n => { if (typeof n !== 'number' || !(n > 30000 && n < 70000)) return ''; const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000 + (DATE1904 ? 1462 * 86400000 : 0)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };

// ───────── 1件ずつの素の姿にする ─────────
const LBL = ['鈑金修理代', '免責代', '代車費用', 'レンタカー費用', 'レッカー代'];
const han = s => String(s == null ? '' : s).replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/　/g, ' ');
const blocks = [], totals = {};
for (const s of SHEETS) {
  const m = s.name.match(/(20\d\d)\.(\d\d)/); if (!m) continue; const ym = m[1] + '-' + m[2];
  const sh = readSheet(s); let st = '', cur = null; const list = [];
  const txt = (r, c) => { const v = sh.get(r, c).v; return v == null ? '' : String(v).trim(); };
  const num = (r, c) => { const v = sh.get(r, c).v; return typeof v === 'number' ? v : null; };
  for (let r = 2; r <= sh.maxR; r++) {
    const o = txt(r, 15);
    if (o === LBL[0]) { cur = { ym, st, r0: r, rows: [r] }; list.push(cur); continue; }
    if (o === '工場代車費用') { totals[ym + '|' + st] = { L: num(r, 12), M: num(r, 13), dai: num(r, 16), ren: num(r, 18), rek: num(r, 20) }; cur = null; continue; }
    const d = txt(r, 4), a1 = txt(r, 1);
    if (!o && !a1 && /^本店$/.test(d)) { st = 'honten'; cur = null; continue; }
    if (!o && !a1 && /^三田(店)?$/.test(d)) { st = 'sanda'; cur = null; continue; }
    if (cur && r - cur.r0 < 9) cur.rows.push(r);
  }
  for (const b of list) {
    const R = b.rows, r0 = b.r0; const day = (r, c) => { const v = sh.get(r, c).v; return typeof v === 'number' ? toIso(v) : ''; };
    b.no = txt(r0, 1); b.inD = day(r0, 2); b.inTxt = typeof sh.get(r0, 2).v === 'string' ? txt(r0, 2) : ''; b.outD = day(r0, 3);
    b.name = txt(r0, 4); b.car = txt(r0, 5); b.carFill = sh.get(r0, 5).fill; b.rowFill = sh.get(r0, 4).fill; b.plate = sh.get(r0, 6).v; b.staff = txt(r0, 7);
    b.loaner = R.map(r => txt(r, 8)).filter(Boolean); b.rental = R.map(r => txt(r, 9)).filter(Boolean); b.anken = R.map(r => txt(r, 10)).filter(Boolean).join(' ');
    b.parts = R.map((r, i) => ({ i, w: txt(r, 11), a: num(r, 12) })).filter(p => p.w || p.a != null);
    b.kyo = num(r0, 13);
    b.ln = LBL.map((lb, i) => { const r = R.find(x => txt(x, 15) === lb); if (r == null) return { i, miss: true };
      const dv = sh.get(r, 19).v; return { i, r, a: num(r, 16), aFill: sh.get(r, 16).fill, k: txt(r, 17), d: typeof dv === 'number' ? toIso(dv) : '', dTxt: typeof dv === 'string' ? String(dv).trim() : '', p: txt(r, 20) }; });
    b.biko = R.map(r => txt(r, 21)).filter(Boolean);
    b.aCol = R.map((r, i) => ({ r, f: sh.get(r, 1).fill, t: i === 0 ? '' : txt(r, 1) }));
    b.filled = !!(b.name || b.car || b.kyo || b.parts.some(p => p.a) || b.ln.some(l => l.a && l.i > 0));
    if (b.filled) blocks.push(b);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

// ───────── Hub の形（管理表だけの行）に読み替える ─────────
const yen = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// 伝票の段：№ の列の色（黄＝まだ・青＝仮伝票・薄い緑＝納品書・濃い緑＝経理へ）
const STAGE = { 'FFFF00': 0, '00B0F0': 1, '92D050': 2, '00B050': 3 };
// 入金種別
const kindOf = k => { const t = han(k).replace(/\s/g, '').toUpperCase(); if (!t) return ''; if (/ペイペイ銀行|PAYPAY銀行|^振込$/.test(t)) return 'PayPay銀行'; if (/三井住友|SMBC/.test(t)) return '三井住友銀行'; if (/但馬/.test(t)) return '但馬銀行'; if (/^現金$/.test(t)) return '現金'; if (/コイニー|COINEY/.test(t)) return 'コイニー'; if (/^(PAYPAY|ペイペイ)$/.test(t)) return 'PayPay'; return null; };
// ボディ色：車名のマスの塗り → Hub の16色のいちばん近い色
const BODY = [['w', 'ffffff'], ['s', 'cbd5e1'], ['g', '6b7280'], ['k', '1f2937'], ['r', 'dc2626'], ['e', '881337'], ['p', 'f9a8d4'], ['o', 'fb923c'], ['y', 'fde047'], ['be', 'e7d7b5'], ['br', '92400e'], ['gr', '16a34a'], ['lb', '7dd3fc'], ['b', '2563eb'], ['n', '1e3a8a'], ['v', '7e22ce']];
const lab = hex => { let [r, g, b] = rgbOf(hex).map(v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; }); let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883; const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; };
const bodyOf = (fill, rowFill) => { if (!fill || fill === rowFill) return ''; const L = lab(fill), ch = Math.hypot(L[1], L[2]);
  if (ch < 9) return L[0] > 93 ? 'w' : L[0] > 68 ? 's' : L[0] > 28 ? 'g' : 'k';
  if (fill === 'FFFFFF') return 'w';
  let best = '', bd = 1e9; for (const [id, hx] of BODY) { if ('wsgk'.indexOf(id) >= 0 && id.length === 1) continue; const M = lab(hx); const d = Math.hypot((L[0] - M[0]) * 0.7, L[1] - M[1], L[2] - M[2]); if (d < bd) { bd = d; best = id; } }
  if (L[0] < 12) return 'k'; return best; };
// 代車・レンタカーの名前：「スペカス1741」→「スペカス (1741)」（管理表は車名とナンバーの2行で出す）
const carLb = s => { const t = han(s).trim(); const m = t.match(/^(.*?[^\d\s])\s*(\d{2,4})$/); return (m ? m[1].trim() + ' (' + m[2] + ')' : t).slice(0, 40); };
const ORG = /保険|損保|海上|共済|日動|ジャパン|ｼﾞｬﾊﾟﾝ|ソニー|SBI|AIG|アクサ|ﾁｭｰﾘｯﾋ|チューリッヒ|あいおい|三井|東京|楽天|セゾン|全労済|こくみん|ダイレクト|コープ|JA/i;
const NOTE = {}; const note = (b, k, more) => { (NOTE[k] = NOTE[k] || []).push(b.ym.slice(5) * 1 + '月 ' + (b.st === 'sanda' ? '三田店' : '本店') + ' №' + (b.no || '?') + (more ? '（' + more + '）' : '')); };
const NOW = Date.now();
const conv = b => {
  const memo = [];
  // 入庫日
  let inD = b.inD;
  if (!inD) { const mm = han(b.inTxt).match(/(\d{1,2})月/);
    if (mm) { inD = b.ym.slice(0, 4) + '-' + String(+mm[1]).padStart(2, '0') + '-01'; memo.push('入庫日は Excel では「' + b.inTxt + '」'); note(b, '入庫日が字', b.inTxt + ' → ' + inD); }
    else if (b.outD) { inD = b.outD; memo.push('入庫日は Excel に無し（出庫日を入れた）'); note(b, '入庫日なし', '出庫日 ' + inD + ' を入れた'); }
    else { inD = b.ym + '-01'; memo.push('入庫日は Excel に無し（仮に ' + (+b.ym.slice(5)) + '/1）'); note(b, '入庫日なし', '仮に ' + inD); } }
  const row = { st: b.st === 'sanda' ? 'sanda' : 'honten', inD, name: b.name || '（お名前なし）', work: 'B' };
  if (!b.st) note(b, '店が読めない');
  if (!b.name) note(b, 'お名前なし');
  if (b.car) row.carType = b.car.slice(0, 40);
  if (b.plate != null && String(b.plate).trim()) { const p = han(b.plate).replace(/\s/g, ''); if (/^\d{1,4}$/.test(p)) row.no = p; else { row.no = p.slice(0, 8); note(b, 'ナンバーが数字でない'); } }
  if (b.staff) row.staff = b.staff.slice(0, 40);
  if (b.loaner.length) row.loaner = b.loaner.map(carLb).join('・').slice(0, 40);
  if (b.rental.length) row.rentalLabel = b.rental.map(carLb).join('・').slice(0, 40);
  row.at = NOW; row.u = NOW; row.by = 'Excel取り込み';

  // 金額
  const L = b.ln, amtX = i => (L[i] && !L[i].miss && typeof L[i].a === 'number') ? L[i].a : 0;
  const bpn = {}, bp = {};
  const parts = b.parts.filter(p => !(p.i === 0 && p.w === 'スズキ部品' && !p.a)).map(p => ({ w: (p.w || '').slice(0, 40), a: Math.round(p.a || 0) }));
  if (parts.some(p => p.a < 0)) note(b, '部品の金額がマイナス');
  if (parts.length) bpn.parts = parts.map(p => ({ w: p.w, a: Math.max(0, p.a) }));
  const kyo = Math.round(b.kyo || 0); if (kyo > 0) bpn.kyo = kyo; else if (kyo < 0) note(b, '協定額がマイナス');
  if (amtX(2) > 0) bpn.dai = Math.round(amtX(2)); if (amtX(3) > 0) bpn.ren = Math.round(amtX(3)); if (amtX(4) > 0) bpn.rek = Math.round(amtX(4));

  // 案件
  const J = han(b.anken).replace(/\s/g, ''); let exact = true;
  if (J) {
    const men = J.match(/免(?:責)?(\d+)/);
    if (/相手実費/.test(J)) { bp.anken = 'jippi'; exact = false; }
    else if (/車両/.test(J)) { bp.anken = 'sharyo'; if (!/^車両(保険)?(免(責)?\d+(万)?)?$/.test(J)) exact = false; }
    else if (/対物/.test(J)) { bp.anken = 'taibutsu'; if (/超過あり/.test(J)) bp.choka = '有'; else if (/超過なし/.test(J)) bp.choka = '無'; if (!/^対物100(超過(あり|なし))?$/.test(J)) exact = false; }
    else if (/実費/.test(J)) { bp.anken = 'jippi'; if (J !== '実費') exact = false; }
    else exact = false;
    if (men && bp.anken === 'sharyo' && +men[1] > 0) bp.menseki = String(+men[1]);
    if (!exact) { memo.push('案件は Excel では「' + b.anken + '」'); note(b, '案件の言葉をそのまま移せない', b.anken + ' → ' + (bp.anken === 'sharyo' ? '車両保険' : bp.anken === 'taibutsu' ? '対物' : bp.anken === 'jippi' ? '実費払い' : '（空）')); }
  }
  // 免責：免責代の行に金額があれば、その金額（万円）
  const menX = amtX(1);
  if (menX > 0) { if (menX % 10000) note(b, '免責代が1万円単位でない', yen(menX)); else if (bp.anken === 'jippi') note(b, '実費なのに免責代がある', yen(menX)); else bp.menseki = String(menX / 10000); }
  else if (bp.menseki) { delete bp.menseki; memo.push('免責は Excel では「' + b.anken + '」（免責代の行は空）'); note(b, '案件に免責と書いてあるが、免責代の行が空', b.anken); }
  const menH = bp.anken === 'jippi' ? 0 : (+bp.menseki || 0) * 10000;
  const amtH = [kyo > 0 ? Math.max(0, kyo - menH) : 0, menH, bpn.dai || 0, bpn.ren || 0, bpn.rek || 0];
  if (kyo > 0 && Math.round(amtX(0)) !== amtH[0]) { memo.push('鈑金修理代は Excel では ' + yen(amtX(0))); note(b, '鈑金修理代が「協定額−免責」と合わない', 'Excel ' + yen(amtX(0)) + '／Hub ' + yen(amtH[0])); }

  // 保険会社と支払者
  const ho = bp.anken === 'sharyo' || bp.anken === 'taibutsu';
  const payer = i => (L[i] && !L[i].miss && L[i].p) ? L[i].p.slice(0, 40) : '';
  if (ho) { const hk = [0, 3, 2, 4].map(payer).find(p => p && ORG.test(p) && p !== '本人'); if (hk) bp.hoken = hk; }

  // 伝票の段（№ の列の色）：ラベル（免・代・レ）の付いたマスから下は、その行の分。ラベルの無い所は上半分＝修理代・下半分＝代車から下
  const stg = {}; { const cells = b.aCol.slice(1).filter(a => STAGE[a.f] != null); const tagOf = t => /免/.test(t) ? 1 : /代/.test(t) ? 2 : /レ/.test(t) ? 3 : -1;
    const all = b.aCol.slice(1); let main = null; const tagged = {}; let curTag = -1;
    all.forEach((a, ix) => { const tg = tagOf(a.t); if (tg >= 0) curTag = tg; const s = STAGE[a.f]; if (s == null) return; if (curTag >= 0) { if (tagged[curTag] == null) tagged[curTag] = s; } else if (main == null) main = s; });
    if (main == null && STAGE[b.aCol[0].f] != null) main = STAGE[b.aCol[0].f];
    const hasTag = Object.keys(tagged).length > 0;
    let low = null; if (!hasTag && all.length >= 4) { const s = STAGE[all[all.length - 1].f]; if (s != null && s !== main) low = s; }
    for (let i = 0; i < 5; i++) stg[i] = tagged[i] != null ? tagged[i] : (low != null && i >= 2 ? low : main);
    if (!cells.length && STAGE[b.aCol[0].f] == null) note(b, '№ の列に色が無い（伝票の段は「まだ」にした）');
  }
  // 入金（行ごと）
  const ln = {}; const renOn = !!row.rentalLabel || amtH[3] > 0;
  // 入金日が別の行に入っている（金額のある行に日付が無く、金額の無い行に日付だけある）時は、その日付を金額の行のものと読む
  const dOf = L.map(l => (l && !l.miss) ? l.d : '');
  { const need = [0, 1, 2, 3, 4].filter(i => amtH[i] > 0 && !dOf[i]), spare = [0, 1, 2, 3, 4].filter(i => !amtH[i] && dOf[i]);
    if (need.length === 1 && spare.length === 1) { dOf[need[0]] = dOf[spare[0]]; dOf[spare[0]] = ''; memo.push('入金日は Excel では「' + LBL[spare[0]] + '」の行'); note(b, '入金日がとなりの行に入っていた', LBL[spare[0]] + ' → ' + LBL[need[0]]); } }
  for (let i = 0; i < 5; i++) { const l = L[i]; if (!l || l.miss) continue; const y = {}, has = amtH[i] > 0;
    let d = dOf[i];
    if (l.dTxt && !d) note(b, '入金日の欄が日付でない', l.dTxt);
    const white = l.aFill !== 'FFFF00';
    if (has && !d && white && stg[i] === 3) {
      if (NODATE_OUT) { d = b.outD || inD; if (memo.indexOf('入金日は Excel に無し（出庫日を入れた）') < 0) memo.push('入金日は Excel に無し（出庫日を入れた）'); note(b, '済みなのに入金日が無い → 出庫日を入れた', LBL[i]); }
      else note(b, '経理へ済み（濃い緑）なのに入金日が無い＝Hub では「入金待ち・納品書」になる', LBL[i] + ' ' + yen(amtH[i]));
    } else if (has && !d && white) note(b, '金額のマスが白（入金済み？）なのに入金日が無い＝Hub では「入金待ち」になる', LBL[i] + ' ' + yen(amtH[i]));
    else if (has && d && !white) note(b, '入金日があるのに金額のマスが黄色＝Hub では「入金済み」になる', LBL[i]);
    if (d) y.d = d;
    if (has || d) { const k = kindOf(l.k); if (k === null) { note(b, '入金種別を読めない', l.k); } else if (k && !(k === 'PayPay銀行' && ho && (i === 0 || (i === 3 && renOn)))) y.k = k; }
    const p = payer(i); if (p && !(bp.hoken && p === bp.hoken && i !== 1 && (i === 0 || has))) y.p = p;
    if (has) { const s = stg[i]; if (s === 1) y.s = 1; else if (s === 2) y.s = 2; else if (s === 3) { y.s = 2; if (d) y.e = d; } }
    if (Object.keys(y).length) ln[i] = y;
  }
  if (Object.keys(ln).length) bpn.ln = ln;
  if (b.outD) bpn.out = b.outD;
  const col = bodyOf(b.carFill, b.rowFill); if (col) bpn.col = col;
  const bk = b.biko.concat(memo).join(' ／ '); if (bk) { if (bk.length > 200) note(b, '備考が200字を超えた（後ろを切った）'); bpn.biko = bk.slice(0, 200); }
  if (Object.keys(bp).length) row.bp = bp;
  if (Object.keys(bpn).length) row.bpn = bpn;
  const id = 'xim' + b.ym.slice(2, 4) + b.ym.slice(5, 7) + (row.st === 'sanda' ? 's' : 'h') + String(b.r0).padStart(3, '0');
  return { id, ym: inD.slice(0, 7), row, src: b, amtH, amtX: [0, 1, 2, 3, 4].map(amtX) };
};
const ITEMS = blocks.map(conv);
{ const seen = {}; ITEMS.forEach(it => { if (seen[it.id]) { console.error('番号が重なりました：' + it.id); process.exit(1); } seen[it.id] = 1; if (!/^x[0-9a-z]{6,24}$/.test(it.id)) { console.error('番号の形が合いません：' + it.id); process.exit(1); } }); }

// ───────── 下見の報告 ─────────
const sumOf = (its, f) => its.reduce((a, it) => a + f(it), 0);
const partsSum = it => ((it.row.bpn && it.row.bpn.parts) || []).reduce((a, p) => a + p.a, 0);
console.log('Excel「' + path.basename(XL) + '」：' + ITEMS.length + ' 件（本店 ' + ITEMS.filter(i => i.row.st === 'honten').length + '・三田店 ' + ITEMS.filter(i => i.row.st === 'sanda').length + '）');
console.log('\n■ シートごと（Excel の合計の行と見比べる）');
let allOk = true;
for (const key of Object.keys(totals).sort()) { const [ym, st] = key.split('|'); const its = ITEMS.filter(i => i.src.ym === ym && i.src.st === st), T = totals[key];
  const got = { L: sumOf(its, partsSum), M: sumOf(its, i => (i.row.bpn && i.row.bpn.kyo) || 0), dai: sumOf(its, i => (i.row.bpn && i.row.bpn.dai) || 0), ren: sumOf(its, i => (i.row.bpn && i.row.bpn.ren) || 0), rek: sumOf(its, i => (i.row.bpn && i.row.bpn.rek) || 0) };
  const emp = ['L', 'M', 'dai', 'ren', 'rek'].filter(k => T[k] == null && Math.round(got[k]) !== 0); const ok = ['L', 'M', 'dai', 'ren', 'rek'].every(k => T[k] == null || Math.round(got[k]) === Math.round(T[k])); if (!ok) allOk = false;
  if (emp.length) (NOTE['Excel の合計のマスが空（式に値が入っていない）＝見比べていない'] = NOTE['Excel の合計のマスが空（式に値が入っていない）＝見比べていない'] || []).push((+ym.slice(5)) + '月 ' + (st === 'sanda' ? '三田店' : '本店') + '（' + emp.map(k => ({ L: '部品・外注', M: '協定額', dai: '代車', ren: 'レンタカー', rek: 'レッカー' })[k] + ' ' + yen(got[k])).join('・') + '）');
  if (its.length || !ok) console.log('  ' + ym + ' ' + (st === 'sanda' ? '三田店' : '本店　') + ' ' + String(its.length).padStart(2) + '件　部品・外注 ' + yen(got.L).padStart(10) + '　協定額 ' + yen(got.M).padStart(10) + '　代車 ' + yen(got.dai).padStart(8) + '　レンタカー ' + yen(got.ren).padStart(9) + '　レッカー ' + yen(got.rek).padStart(6) + (ok ? '　✔ Excel の合計と同じ' : '　✖ Excel の合計：' + JSON.stringify(T))); }
console.log(allOk ? '  ✔ どのシートも、部品・外注／協定額／代車／レンタカー／レッカー の合計が Excel と同じ' : '  ✖ 合計の合わないシートがあります');
{ const byYm = {}; ITEMS.forEach(i => { byYm[i.ym] = (byYm[i.ym] || 0) + 1; }); console.log('\n■ Hub の月の入れ物（入庫日の月）：' + Object.keys(byYm).sort().map(k => k + '＝' + byYm[k] + '件').join('・'));
  const mv = ITEMS.filter(i => i.ym !== i.src.ym).length; console.log('  （Excel のシートの月と、入庫日の月がちがう：' + mv + '件）'); }
{ const c = {}; ITEMS.forEach(i => { const b = i.row.bpn || {}; const ln = b.ln || {}; for (let k = 0; k < 5; k++) { if (!(i.amtH[k] > 0)) continue; const y = ln[k] || {}; const s = y.e ? '経理へ' : y.s === 2 ? '納品書' : y.s === 1 ? '仮伝票' : 'まだ'; c[s] = (c[s] || 0) + 1; c[y.d ? '入金済み' : '入金待ち'] = (c[y.d ? '入金済み' : '入金待ち'] || 0) + 1; } });
  console.log('■ 金額のある行：入金済み ' + (c['入金済み'] || 0) + '・入金待ち ' + (c['入金待ち'] || 0) + '／伝票の段：経理へ ' + (c['経理へ'] || 0) + '・納品書 ' + (c['納品書'] || 0) + '・仮伝票 ' + (c['仮伝票'] || 0) + '・まだ ' + (c['まだ'] || 0));
  const cc = {}; ITEMS.forEach(i => { const k = (i.row.bpn && i.row.bpn.col) || '（色なし）'; cc[k] = (cc[k] || 0) + 1; }); console.log('■ ボディ色：' + Object.keys(cc).sort((a, b) => cc[b] - cc[a]).map(k => k + '×' + cc[k]).join(' '));
  console.log('■ 工場代車あり ' + ITEMS.filter(i => i.row.loaner).length + '件・BPレンタカーあり ' + ITEMS.filter(i => i.row.rentalLabel).length + '件・保険会社あり ' + ITEMS.filter(i => i.row.bp && i.row.bp.hoken).length + '件'); }
console.log('\n■ そのまま移せなかった所・気をつける所');
Object.keys(NOTE).sort((a, b) => NOTE[b].length - NOTE[a].length).forEach(k => { console.log('  ・' + k + '：' + NOTE[k].length + '件'); if (LIST) NOTE[k].forEach(x => console.log('      ' + x)); });
if (!Object.keys(NOTE).length) console.log('  （ありません）');
if (opt('--json')) { fs.writeFileSync(opt('--json'), JSON.stringify(ITEMS.map(i => ({ id: i.id, ym: i.ym, row: i.row, amtH: i.amtH, amtX: i.amtX, at: i.src.ym + ' ' + i.src.st + ' №' + i.src.no })), null, 1)); console.log('\n（読み替えた結果を保存しました：' + opt('--json') + '）'); }

// ───────── スケジュールの鈑金の予約と重なる分（毎朝の控えのファイルを読む。Firestore は読まない）─────────
//   同じ車と見るのは：お名前（空白・敬称・(株) を外して同じ）＋ナンバー（両方にあれば同じ）＋予約の日が入庫日の前後14日。
//   --dup＝数えて出すだけ／--dup-off＝そのうち【スケジュールの行に、Hub でもう金額を入れてある】分は、「消した分」（bpn.off）として入れる
//   （二重に数えない・「🗑 消した分」から戻せる）。Hub に金額の無い分は、ふつうに入れる（スケジュールから来た行は「金額まだ」のまま並ぶ＝人が 🗑 で消す）。
const nm = s => han(s).replace(/[\s]/g, '').replace(/(様|さま|サマ|御中|殿)$/, '').replace(/株式会社|\(株\)|㈱|有限会社|\(有\)|㈲/g, '');
const DUP_OFF = args.includes('--dup-off');
if (DUP || DUP_OFF) {
  const dir = 'C:/Users/A/Documents/Hub重要書類/hub-backup'; const pre = PROD ? 'hub-backup-prod-' : 'hub-backup-dev-';
  const f = fs.readdirSync(dir).filter(x => x.startsWith(pre) && /\.json$/.test(x)).sort().pop();
  if (!f) { console.error('控えのファイルがありません'); if (DUP_OFF) process.exit(1); }
  else { const bk = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); const kv = bk.data || bk.kv || bk; const val = k => { let v = kv[k]; if (v && typeof v === 'object' && typeof v.v === 'string') v = v.v; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; };
    const sched = []; Object.keys(kv).forEach(k => { if (!k.startsWith(STOR)) return; const m = k.slice(STOR.length).match(/^(honten|sanda)-sched(?:-arch-(\d{4}-\d{2})(?:-p\d+)?)?$/); if (!m) return; const v = val(k); if (!v || typeof v !== 'object') return;
      Object.keys(v).forEach(dk => { const day = v[dk]; if (!day || typeof day !== 'object' || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(dk)) return; Object.keys(day).forEach(sl => { const r = day[sl]; if (!r || !r.name || r.work !== 'B' || r.bookingStatus === 'cancelled') return; const p = dk.split('-').map(Number), bn = r.bpn || {};
        sched.push({ st: m[1], dk, t: Date.UTC(p[0], p[1] - 1, p[2]), n: nm(r.name), no: String(r.no || '').trim(), off: !!bn.off, kyo: bn.kyo || 0, pa: (bn.parts || []).reduce((a, x) => a + (x.a || 0), 0), has: !!(bn.kyo || (bn.parts || []).length || bn.ln || bn.dai || bn.ren || bn.rek) }); }); }); });
    const hit = [];
    ITEMS.forEach(it => { const n = nm(it.row.name), no = it.row.no || '', p = it.row.inD.split('-').map(Number), t0 = Date.UTC(p[0], p[1] - 1, p[2]);
      let c = sched.filter(x => x.n === n && (!no || !x.no || x.no === no) && Math.abs(x.t - t0) <= 14 * 86400000); if (!c.length) return;
      c.sort((x, y) => (x.off - y.off) || ((y.st === it.row.st) - (x.st === it.row.st)) || (Math.abs(x.t - t0) - Math.abs(y.t - t0))); hit.push({ it, x: c[0], more: c.length - 1 }); });
    const live = hit.filter(h => !h.x.off), hasN = live.filter(h => h.x.has);
    console.log('\n■ スケジュールの鈑金の予約と重なる分（控え ' + f + '・鈑金の予約 ' + sched.length + '件＝うち管理表から消してある ' + sched.filter(x => x.off).length + '件）：' + hit.length + '件');
    console.log('  ・スケジュールの行に、Hub でもう金額を入れてある：' + hasN.length + '件' + (DUP_OFF ? '　→「消した分」として入れます' : ''));
    console.log('  ・スケジュールの行は「金額まだ」：' + (live.length - hasN.length) + '件（入れると、スケジュールから来た行と2行並ぶ）');
    console.log('  ・スケジュールの行は、管理表から消してある：' + (hit.length - live.length) + '件（二重には出ない）');
    hit.forEach(h => console.log('      ' + (+h.it.src.ym.slice(5)) + '月 ' + (h.it.row.st === 'sanda' ? '三田店' : '本店') + ' №' + h.it.src.no + '　→ スケジュール ' + h.x.dk + '（' + (h.x.st === 'sanda' ? '三田店' : '本店') + (h.x.off ? '・消してある' : '') + (h.x.has ? '・Hub に金額あり：協定額 ' + (h.x.kyo === ((h.it.row.bpn && h.it.row.bpn.kyo) || 0) ? '同じ' : 'Hub ' + yen(h.x.kyo) + '／Excel ' + yen((h.it.row.bpn && h.it.row.bpn.kyo) || 0)) + '・部品外注 ' + (h.x.pa === partsSum(h.it) ? '同じ' : 'Hub ' + yen(h.x.pa) + '／Excel ' + yen(partsSum(h.it))) : '') + '）' + (h.more ? ' ほか' + h.more + '件' : '')));
    if (DUP_OFF) hasN.forEach(h => { const b = h.it.row.bpn = h.it.row.bpn || {}; b.off = 1; const p = h.x.dk.split('-'); b.biko = ('スケジュールの予約（' + (+p[1]) + '/' + (+p[2]) + '）と同じ車＝Excel から移した控え' + (b.biko ? ' ／ ' + b.biko : '')).slice(0, 200); h.it.off = true; }); }
}
if (!WRITE) { console.log('\n（下見だけです。書くには --write' + (PROD ? ' --prod-yes' : '') + ' を付けてください）'); process.exit(0); }
if (!allOk) { console.error('\n合計が Excel と合わないので、書くのをやめました'); process.exit(1); }

// ───────── 書く ─────────
const cand = [path.join(__dirname, 'node_modules'), 'C:/Users/A/Documents/Hub重要書類/復旧道具/node_modules', path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify', 'node_modules')];
const admin = require(path.join(cand.find(c => fs.existsSync(path.join(c, 'firebase-admin'))), 'firebase-admin'));
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json', 'utf8'))) });
const db = admin.firestore();
const parseV = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };
const plain = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : null;
(async () => {
  const where = PROD ? '本番' : 'テスト版';
  console.log('\n── ' + where + ' へ書きます。先に、いまの中身の控えを取ります ──');
  try { execFileSync(process.execPath, [path.join(__dirname, 'fb_backup.js')].concat(PROD ? [] : ['--dev']), { stdio: 'inherit' }); }
  catch (e) { console.error('控えが取れなかったので、書くのをやめました'); process.exit(1); }
  const yms = [...new Set(ITEMS.map(i => i.ym))].sort();
  // ① 索引（月を足すだけ）
  const iref = db.collection('kv').doc(STOR + 'bpx-index');
  await db.runTransaction(async tx => { const s = await tx.get(iref); let v = s.exists ? parseV((s.data() || {}).v) : {}; if (s.exists && !plain(v)) throw new Error('bpx-index が読めません'); v = { ...(plain(v) || {}) }; let ch = false; yms.forEach(y => { if (!v[y]) { v[y] = 1; ch = true; } }); if (ch) tx.set(iref, { v: JSON.stringify(v), u: admin.firestore.FieldValue.serverTimestamp() }); });
  console.log('  ✔ 索引（bpx-index）：' + yms.join('・'));
  // ② 月の入れ物（1本ずつトランザクション＝その間に画面が保存しても、その保存を消さない）
  let added = 0, kept = 0, repl = 0;
  for (const ym of yms) { const ref = db.collection('kv').doc(STOR + 'bpx-' + ym), its = ITEMS.filter(i => i.ym === ym);
    const r = await db.runTransaction(async tx => { const s = await tx.get(ref); let v = s.exists ? parseV((s.data() || {}).v) : {}; if (s.exists && !plain(v)) throw new Error('bpx-' + ym + ' が読めません'); v = { ...(plain(v) || {}) }; const n = { add: 0, keep: 0, repl: 0 };
      its.forEach(it => { if (v[it.id]) { if (REPLACE) { v[it.id] = it.row; n.repl++; } else n.keep++; } else { v[it.id] = it.row; n.add++; } });
      const js = JSON.stringify(v); if (Buffer.byteLength(js, 'utf8') > 900000) throw new Error('bpx-' + ym + ' が大きすぎます');
      if (n.add || n.repl) tx.set(ref, { v: js, u: admin.firestore.FieldValue.serverTimestamp() }); return { ...n, bytes: Buffer.byteLength(js, 'utf8') }; });
    added += r.add; kept += r.keep; repl += r.repl; console.log('  ✔ bpx-' + ym + '：足した ' + r.add + '件' + (r.repl ? '・置き換えた ' + r.repl + '件' : '') + (r.keep ? '・前からあるので触らない ' + r.keep + '件' : '') + '（' + (r.bytes / 1024).toFixed(1) + 'KB）'); }
  // ③ 読み直して確かめる
  let ok = 0, sumM = 0, sumL = 0;
  for (const ym of yms) { const s = await db.collection('kv').doc(STOR + 'bpx-' + ym).get(); const v = plain(parseV((s.data() || {}).v)) || {}; ITEMS.filter(i => i.ym === ym).forEach(it => { const r = v[it.id]; if (!r) return; ok++; sumM += (r.bpn && r.bpn.kyo) || 0; sumL += ((r.bpn && r.bpn.parts) || []).reduce((a, p) => a + (p.a || 0), 0); }); }
  const wantM = sumOf(ITEMS, i => (i.row.bpn && i.row.bpn.kyo) || 0), wantL = sumOf(ITEMS, partsSum);
  console.log('\n  読み直し：' + ok + ' / ' + ITEMS.length + ' 件が入っている・協定額の合計 ' + yen(sumM) + '・部品外注の合計 ' + yen(sumL));
  if (ok !== ITEMS.length) { console.error('  ✖ 件数が合いません'); process.exit(1); }
  if (!kept && (sumM !== wantM || sumL !== wantL)) { console.error('  ✖ 合計が Excel と合いません（協定額 ' + yen(wantM) + '・部品外注 ' + yen(wantL) + '）'); process.exit(1); }
  console.log('  ✔ 確かめました' + (kept ? '（前からあった ' + kept + '件は Hub の中身のまま＝合計は見比べていません）' : '（合計も Excel と同じ）') + '。管理表は、開き直すと出ます。');
  process.exit(0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
