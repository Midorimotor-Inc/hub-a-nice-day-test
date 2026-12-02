// sched_arch_rehearsal.js ── 整備の保管箱の【予行演習】（2026-12-02）
//
//   本番の実データ（毎朝の控えのファイル）で、保管箱へ移す計算をしてみる。**ファイルを読むだけ**。Firestore にも本番にも触らない。
//   見ること：
//     ① 1件も失わずに移せるか（移す前と、移した後を重ね直したものが、まったく同じか）
//     ② 移した後、ふだんの入れ物と、月ごとの保管箱が、それぞれ上限の何％になるか
//     ③ 2回続けて動かしても、2回目は何も動かないか（同じ日に何度走っても壊れない）
//     ④ 古い日を1日ぶん戻して、もう一度移しても、元どおりか
//     ⑤ この先、毎日動かしていくと、ふだんの入れ物は何％あたりで落ち着くか（控え30本ぶんで、日ごとにやってみる）
//   使い方: node sched_arch_rehearsal.js [--dev]
//   ★お名前・中身は出さない（件数と大きさだけ）。
const fs = require('fs'), path = require('path');
const C = require('./sched_arch_core.js');
const DEV = process.argv.indexOf('--dev') >= 0;
const BK = 'C:/Users/A/Documents/Hub重要書類/hub-backup', PRE = DEV ? 'hub-v8-dev-' : 'hub-v8-';
const files = fs.readdirSync(BK).filter(x => new RegExp('^hub-backup-' + (DEV ? 'dev' : 'prod') + '-.*\\.json$').test(x)).sort();
if (!files.length) { console.log('控えが見つかりません'); process.exit(1); }
const load = f => { const j = JSON.parse(fs.readFileSync(path.join(BK, f), 'utf8')); return { at: new Date(j.作成日時), d: j.data || {} }; };
const parse = (o, k) => { try { return JSON.parse(o.d[PRE + k] || '{}') || {}; } catch (e) { return {}; } };
const canon = v => { if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'; return JSON.stringify(v === undefined ? null : v); };
const cnt = o => Object.keys(o).reduce((n, dk) => n + Object.keys(o[dk] || {}).length, 0);
const pct = v => (C.schedArchBytes(v) / C.SCHED_ARCH_MAX * 100).toFixed(1) + '%';
const kb = v => Math.round(C.schedArchBytes(v) / 1024) + 'KB';
let bad = 0; const ok = (label, cond, extra) => { console.log('   ' + (cond ? '✔' : '✖') + ' ' + label + (extra ? '　' + extra : '')); if (!cond) bad++; };
// 月ごとの保管箱の集まり（{ym: parts}）に、移す分を全部入れる
const putAll = (arch, move) => { const out = Object.assign({}, arch); Object.keys(move).forEach(ym => { out[ym] = C.schedArchPut(out[ym], move[ym]); }); return out; };
const flat = arch => { const o = {}; Object.keys(arch).forEach(ym => arch[ym].forEach(p => Object.keys(p).forEach(dk => { o[dk] = C.schedArchMergeDay(o[dk], p[dk]); }))); return o; };

// 両店の代車とレンタカーの貸出をぜんぶ並べる（まだ続いている貸出につながる日は、移さないため）
const bandsOf = o => { const out = []; ['honten-lres', 'sanda-lres', 'rres'].forEach(k => { const lr = parse(o, k); Object.keys(lr).forEach(c => { const b = lr[c]; if (b && typeof b === 'object') Object.values(b).forEach(r => { if (r && typeof r === 'object') out.push(r); }); }); }); return out; };
const now = load(files[files.length - 1]);
console.log('■ 整備の保管箱の予行演習（' + (DEV ? 'テスト版' : '本番') + '）　控え：' + files[files.length - 1]);
for (const store of ['sanda', 'honten']) {
  const hot = parse(now, store + '-sched'), cutoff = C.schedArchCutoff(now.at);
  console.log('\n【' + (store === 'sanda' ? '三田店' : '本店') + '】 いま：' + Object.keys(hot).length + '日ぶん・' + cnt(hot) + '件・' + kb(hot) + '（' + pct(hot) + '）　移すのは ' + cutoff + ' より前の日');
  const bands = bandsOf(now), open = C.schedArchOpenDays(hot, bands, cutoff);
  const sp = C.schedArchSplit(hot, cutoff, open), arch = putAll({}, sp.move);
  console.log('   移した後：ふだんの入れ物 ' + Object.keys(sp.keep).length + '日・' + cnt(sp.keep) + '件・' + kb(sp.keep) + '（' + pct(sp.keep) + '）　うち、古い日だが「まだ終わっていない」ので残した日 ' + sp.held + '日');
  {
    // ⓪ まだ終わっていない日（納車日がこれから／貸出が続いている）は、1日も移していない
    const moved = flat(arch); let badDeliv = 0, badBand = 0;
    Object.keys(moved).forEach(dk => { Object.values(moved[dk]).forEach(r => { if (r && C.schedArchDateNum(r.deliveryDate) >= cutoff) badDeliv++; }); });
    bands.forEach(b => { const m = String(b.bookingKey || '').match(/^sched-(\d+-\d+-\d+)-/); if (!m || !(m[1] in moved)) return; const end = b.ty * 10000 + (b.tm + 1) * 100 + b.td; if (end >= cutoff) badBand++; });
    const heldDeliv = Object.keys(sp.keep).filter(dk => C.schedArchNum(dk) < cutoff && Object.values(sp.keep[dk]).some(r => r && C.schedArchDateNum(r.deliveryDate) >= cutoff)).length;
    ok('⓪ 納車日がこれからの予定・貸出が続いている予定のある日は、1日も移していない', badDeliv === 0 && badBand === 0, '残した ' + sp.held + '日のうち、納車待ち ' + heldDeliv + '日');
  }
  Object.keys(arch).sort().forEach(ym => arch[ym].forEach((p, i) => console.log('             保管箱 ' + C.schedArchName(store, ym, i + 1).padEnd(30) + Object.keys(p).length + '日・' + cnt(p) + '件・' + kb(p) + '（' + pct(p) + '）')));
  // ① 1件も失わない
  const back = C.schedArchView(sp.keep, flat(arch));
  ok('① 移した後を重ね直すと、移す前とまったく同じ（' + cnt(hot) + '件）', canon(back) === canon(hot) && cnt(sp.keep) + cnt(flat(arch)) === cnt(hot), '残す ' + cnt(sp.keep) + '＋保管箱 ' + cnt(flat(arch)));
  ok('① 元の入れ物は書き換えていない', canon(hot) === canon(parse(now, store + '-sched')));
  ok('② どの入れ物も上限の6割より下', [sp.keep].concat(...Object.values(arch)).every(p => C.schedArchBytes(p) < C.SCHED_ARCH_MAX * 0.6));
  // ③ 2回目は何も動かない
  const sp2 = C.schedArchSplit(sp.keep, cutoff, C.schedArchOpenDays(sp.keep, bands, cutoff));
  ok('③ 続けてもう一度動かしても、何も動かない', sp2.days === 0 && canon(sp2.keep) === canon(sp.keep));
  const arch2 = putAll(arch, sp.move);
  ok('③ 同じ分をもう一度入れても、保管箱は変わらない（二重にならない）', canon(arch2) === canon(arch));
  // ④ 1日戻して、また移す
  const oldDk = Object.keys(flat(arch)).sort((a, b) => C.schedArchNum(a) - C.schedArchNum(b))[Math.floor(Object.keys(flat(arch)).length / 2)];
  if (oldDk) {
    const ym = C.schedArchYm(oldDk), pl = C.schedArchPull(sp.keep, arch[ym], oldDk);
    ok('④ 古い日（' + oldDk + '）を戻すと、その日の ' + pl.moved + '件がふだんの入れ物に入り、保管箱からは無くなる', pl.moved === Object.keys(hot[oldDk]).length && canon(pl.hot[oldDk]) === canon(hot[oldDk]) && !pl.parts.some(p => oldDk in p));
    const again = C.schedArchSplit(pl.hot, cutoff, open), arch3 = Object.assign({}, arch, { [ym]: C.schedArchPut(pl.parts, again.move[ym]) });
    ok('④ もう一度移すと、元どおり', canon(C.schedArchView(again.keep, flat(arch3))) === canon(hot) && canon(again.keep) === canon(sp.keep));
    // 戻している間に、その日の予定を1件直した・1件足した・ふだんの入れ物に半端な日が残っていた、の3つ
    const slots = Object.keys(hot[oldDk]); const edited = Object.assign({}, pl.hot, { [oldDk]: Object.assign({}, pl.hot[oldDk], { [slots[0]]: Object.assign({}, pl.hot[oldDk][slots[0]], { content: '直した内容' }), '23:59__9': { name: '足した 予定', content: '後から足した' } }) });
    const sp5 = C.schedArchSplit(edited, cutoff, open), arch5 = Object.assign({}, arch, { [ym]: C.schedArchPut(pl.parts, sp5.move[ym]) }), d5 = flat(arch5)[oldDk];
    ok('④ 戻した日を直して・1件足してから移すと、直した中身と足した1件が保管箱に入る（ほかの枠はそのまま）', d5[slots[0]].content === '直した内容' && !!d5['23:59__9'] && Object.keys(d5).length === slots.length + 1);
    const partial = Object.assign({}, sp.keep, { [oldDk]: { '23:59__9': { name: '半端 一件', content: '保管箱に日があるのに、ふだんの入れ物へ1件だけ入った' } } });
    const sp6 = C.schedArchSplit(partial, cutoff, open), d6 = flat(Object.assign({}, arch, { [ym]: C.schedArchPut(arch[ym], sp6.move[ym]) }))[oldDk];
    ok('④ ★半端な日（1件だけ）が来ても、保管箱のその日は消えない（' + slots.length + '件＋1件）', Object.keys(d6).length === slots.length + 1 && slots.every(s => canon(d6[s]) === canon(hot[oldDk][s])));
  }
}
// ⑤ 毎日動かしていくと、どのくらいで落ち着くか（控えを古い順に1本ずつ、その日の姿として使う）
console.log('\n■ ⑤ 毎日動かした時の、ふだんの入れ物の大きさ（控えの日ごと）');
for (const store of ['sanda', 'honten']) {
  const line = []; let max = 0; const seen = {};
  files.forEach(f => { const day = f.slice(16 + (DEV ? -1 : 0), 26 + (DEV ? -1 : 0)); if (seen[day]) return; seen[day] = 1; const o = load(f); const hot = parse(o, store + '-sched'); if (!Object.keys(hot).length) return;
    const co = C.schedArchCutoff(o.at), sp = C.schedArchSplit(hot, co, C.schedArchOpenDays(hot, bandsOf(o), co)); const p = C.schedArchBytes(sp.keep) / C.SCHED_ARCH_MAX * 100; max = Math.max(max, p); line.push(day.slice(5) + ' ' + p.toFixed(0) + '%'); });
  console.log('   ' + (store === 'sanda' ? '三田店' : '本店　') + '：' + line.filter((x, i) => i % 3 === 0 || i === line.length - 1).join('　') + '　（いちばん大きい日 ' + max.toFixed(1) + '%）');
}
console.log('\n' + (bad ? '✖ 合わない所が ' + bad + ' 件あります' : '✔ 予行演習は全部合いました（本番には何も書いていません）'));
process.exit(bad ? 1 : 0);
