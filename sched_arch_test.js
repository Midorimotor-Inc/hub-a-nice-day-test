// sched_arch_test.js ── 整備の保管箱の【中心の部品】の検査（架空のデータ・ブラウザも Firestore も使わない）
//   見ること：分ける／箱へ入れる／戻す／索引／書く前の確かめ／保管箱にある日へ書こうとした時の守り。
//   ★ここで見るのは sched_arch_core.js。画面（index_dev.html・mobile.html）に写した部品が同じ字かは、最後の ⑦ で見る。
//   実行: node sched_arch_test.js
const fs = require('fs'), path = require('path');
const C = require('./sched_arch_core.js');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log('\n■ ' + s);
const same = (a, b) => C.schedArchCanon(a) === C.schedArchCanon(b);
const cnt = o => Object.keys(o || {}).reduce((n, dk) => n + Object.keys(o[dk] || {}).length, 0);
const flat = parts => { const o = {}; Object.keys(parts).forEach(ym => parts[ym].forEach(p => Object.keys(p).forEach(dk => { o[dk] = C.schedArchMergeDay(o[dk], p[dk]); }))); return o; };
// きょう＝2026-12-20 とする（区切り＝12/6。それより前の日が移る）
const TODAY = new Date(2026, 11, 20), CUT = C.schedArchCutoff(TODAY);
const row = (name, extra) => Object.assign({ name, work: 'Q', content: name + ' の作業', staff: '担当 一郎', id: 1 }, extra || {});
const mkHot = () => ({
  '2026-10-28': { '09:00': row('古井 一'), '13:00': row('古井 二') },
  '2026-11-3': { '09:00': row('預かり 長', { deliveryDate: '2026-12-25' }), '10:00': row('霜月 三') },   // 納車日がこれから＝残す
  '2026-11-10': { '09:00': row('貸出 中'), '09:00__1': row('霜月 四') },                                    // 貸出が続いている＝残す
  '2026-11-20': { '11:00': row('霜月 五'), '午前': row('霜月 六') },
  '2026-12-1': { '09:00': row('師走 一') },
  '2026-12-5': { '14:00': row('師走 二') },
  '2026-12-6': { '09:00': row('境目 当日') },                                                                // 区切りの日そのもの＝残す
  '2026-12-19': { '09:00': row('最近 一') },
  '2026-12-25': { '09:00': row('これから 一') },
  'memo': { x: 1 },                                                                                           // 日付でないキー＝動かさない
});
const BANDS = [{ bookingKey: 'sched-2026-11-10-09:00', user: '貸出 中', fy: 2026, fm: 10, fd: 10, ty: 2026, tm: 11, td: 22 },   // 12/22 まで（月は0はじまり）
  { bookingKey: 'sched-2026-10-28-09:00', user: '古井 一', fy: 2026, fm: 9, fd: 28, ty: 2026, tm: 9, td: 30 },                   // 10/30 に返却済み
  { bookingKey: 'sched-2026-11-20-', user: '霜月 五', fy: 2026, fm: 10, fd: 20, ty: 2026, tm: 10, td: 21 }];

head('① 分ける');
{
  const hot = mkHot(), orig = JSON.stringify(hot);
  t('区切りの日は、きょうの14日前（12/6）', CUT === 20261206, CUT);
  const open = C.schedArchOpenDays(hot, BANDS, CUT);
  t('★まだ終わっていない日：納車日がこれから（11/3）と、貸出が続いている（11/10）', same(Object.keys(open).sort(), ['2026-11-10', '2026-11-3']), open);
  const sp = C.schedArchSplit(hot, CUT, open);
  t('移すのは 10/28・11/20・12/1・12/5 の4日・6枠', sp.days === 4 && sp.slots === 6 && same(Object.keys(sp.move).sort(), ['2026-10', '2026-11', '2026-12']), { days: sp.days, slots: sp.slots, ym: Object.keys(sp.move) });
  t('★残す：まだ終わっていない2日・区切りの日そのもの・それより後・日付でないキー', ['2026-11-3', '2026-11-10', '2026-12-6', '2026-12-19', '2026-12-25', 'memo'].every(k => k in sp.keep) && sp.held === 2 && Object.keys(sp.keep).length === 6, Object.keys(sp.keep));
  t('元の入れ物は書き換えていない', JSON.stringify(hot) === orig);
}

head('② 箱へ入れる（書く前の確かめつき）');
let S = null;
{
  const hot = mkHot(), sp = C.schedArchSplit(hot, CUT, C.schedArchOpenDays(hot, BANDS, CUT));
  const pl = C.schedArchApplyMove(sp, null, {});
  t('確かめに通る', pl.ok && !pl.why, pl.why);
  t('書く箱は3つ（10月・11月・12月の1つめ）', pl.write.length === 3 && pl.write.every(w => w[1] === 1), pl.write.map(w => w[0] + '#' + w[1]));
  t('★索引：月ごとの箱の数と、日ごとの箱の番号', same(pl.idx.months, { '2026-10': 1, '2026-11': 1, '2026-12': 1 }) && same(pl.idx.days, { '2026-10-28': 1, '2026-11-20': 1, '2026-12-1': 1, '2026-12-5': 1 }), pl.idx);
  t('★★移した後を重ね直すと、移す前とまったく同じ（1件も失わない）', same(C.schedArchView(pl.keep, flat(pl.parts)), hot) && cnt(pl.keep) + cnt(flat(pl.parts)) === cnt(hot) - 1 + 1);
  t('箱の名前：sanda-sched-arch-2026-11／続きは -p2', C.schedArchName('sanda', '2026-11', 1) === 'sanda-sched-arch-2026-11' && C.schedArchName('sanda', '2026-11', 2) === 'sanda-sched-arch-2026-11-p2' && C.schedArchIndexName('honten') === 'honten-sched-arch-index');
  // 2回目：同じ日に何度走っても同じ
  const sp2 = C.schedArchSplit(pl.keep, CUT, C.schedArchOpenDays(pl.keep, BANDS, CUT));
  t('★続けてもう一度動かしても、移す日は0', sp2.days === 0);
  const again = C.schedArchApplyMove(sp, pl.idx, pl.parts);
  t('★同じ分をもう一度入れても、箱は変わらない（書く箱0・二重にならない）', again.ok && again.write.length === 0 && same(again.parts, pl.parts), again.write.length);
  S = { hot, keep: pl.keep, idx: pl.idx, parts: pl.parts };
  // 6割を超えたら続きの箱
  const big = {}; for (let d = 1; d <= 28; d++) { big['2026-9-' + d] = {}; for (let i = 0; i < 60; i++) big['2026-9-' + d]['09:00__' + i] = row('大量 ' + d + '-' + i, { content: 'あ'.repeat(150) }); }
  const spB = C.schedArchSplit(big, CUT, {}), plB = C.schedArchApplyMove(spB, null, {});
  t('★1か月が大きい時は、続きの箱（-p2…）に分かれる。どの箱も6割あたりまで', plB.ok && plB.parts['2026-09'].length >= 2 && plB.parts['2026-09'].every(p => C.schedArchBytes(p) < C.SCHED_ARCH_MAX * 0.7), plB.parts['2026-09'].map(p => Math.round(C.schedArchBytes(p) / 1024)));
  t('  同じ日が2つの箱に分かれていない／索引の番号が合っている', Object.keys(big).every(dk => plB.parts['2026-09'].filter(p => dk in p).length === 1 && (dk in plB.parts['2026-09'][plB.idx.days[dk] - 1])));
  t('  重ね直すと元と同じ', same(flat(plB.parts), big));
  // 確かめに落ちる例：1日が大きすぎる
  const huge = { '2026-9-1': {} }; for (let i = 0; i < 400; i++) huge['2026-9-1']['s' + i] = row('巨大 ' + i, { content: 'あ'.repeat(900) });
  const plH = C.schedArchApplyMove(C.schedArchSplit(huge, CUT, {}), null, {});
  t('★1つの箱が上限の9割を超える時は、確かめで止まる（書かない）', !plH.ok && /大きすぎ/.test(plH.why), plH.why);
}

head('③ 箱にすでにある日へ、ふだんの入れ物の「半端な日」が来た時');
{
  // 保管箱に 11/20 の2枠がある所へ、ふだんの入れ物に 11/20 の別の1枠と、同じ枠の直したものが入っていた
  const hot2 = Object.assign({}, S.keep, { '2026-11-20': { '15:00': row('後から 足した'), '11:00': row('霜月 五', { content: '直した' }) } });
  const sp = C.schedArchSplit(hot2, CUT, C.schedArchOpenDays(hot2, BANDS, CUT)), pl = C.schedArchApplyMove(sp, S.idx, S.parts);
  const day = flat(pl.parts)['2026-11-20'];
  t('★★箱のその日は消えない：前からの「午前」が残り、足した枠が入る。同じ枠で中身が違う分は【どちらも残る】（新しい方が元の枠・前からの方は続きの枠）', pl.ok && Object.keys(day).length === 4 && day['午前'].name === '霜月 六' && day['15:00'].name === '後から 足した' && day['11:00'].content === '直した' && day['11:00__1'].content === '霜月 五 の作業', day);
  const pl2x = C.schedArchApplyMove(sp, pl.idx, pl.parts);
  t('  同じ分をもう一度入れても、増えない（4枠のまま・書く箱0）', pl2x.ok && pl2x.write.length === 0 && Object.keys(flat(pl2x.parts)['2026-11-20']).length === 4);
  t('  書く箱は 11月の1つだけ', pl.write.length === 1 && pl.write[0][0] === '2026-11');
}

head('④ 戻す');
{
  const pl = C.schedArchApplyPull(S.keep, S.idx, S.parts, ['2026-11-20']);
  t('★1日戻す：その日の2枠がふだんの入れ物に入り、箱と索引からは無くなる', pl.ok && pl.moved === 2 && pl.days === 1 && same(pl.hot['2026-11-20'], S.hot['2026-11-20']) && !('2026-11-20' in pl.idx.days) && pl.write.length === 1 && !('2026-11-20' in pl.write[0][2]), { moved: pl.moved, idx: pl.idx.days });
  t('  ほかの日・ほかの月の箱には触らない', pl.write[0][0] === '2026-11' && pl.idx.days['2026-10-28'] === 1 && same(Object.keys(pl.hot).filter(k => k !== '2026-11-20').sort(), Object.keys(S.keep).sort()));
  t('元は書き換えていない', !('2026-11-20' in S.keep) && ('2026-11-20' in S.parts['2026-11'][0]) && S.idx.days['2026-11-20'] === 1);
  const pl2 = C.schedArchApplyPull(S.keep, S.idx, S.parts, ['2026-10-28', '2026-12-1', '2026-12-5']);
  t('★まとめて戻す（週間カレンダーの1週間ぶんなど）：3日・4枠・箱2つ', pl2.ok && pl2.days === 3 && pl2.moved === 4 && pl2.write.length === 2, { days: pl2.days, moved: pl2.moved, w: pl2.write.length });
  const pl3 = C.schedArchApplyPull(S.keep, S.idx, S.parts, ['2026-11-21', 'へん']);
  t('箱に無い日・読めない日を頼まれても、何も変えない', pl3.ok && pl3.moved === 0 && pl3.write.length === 0 && same(pl3.hot, S.keep));
  // ふだんの入れ物に同じ枠が先にある時は、そちらを残す
  const hot3 = Object.assign({}, S.keep, { '2026-11-20': { '11:00': row('霜月 五', { content: 'こちらが新しい' }) } });
  const pl4 = C.schedArchApplyPull(hot3, S.idx, S.parts, ['2026-11-20']);
  t('★★同じ枠がふだんの入れ物に先にあれば、そちらを残し、箱の分も捨てずに続きの枠へ（どちらも残る）', pl4.ok && pl4.hot['2026-11-20']['11:00'].content === 'こちらが新しい' && pl4.hot['2026-11-20']['11:00__1'].content === '霜月 五 の作業' && pl4.hot['2026-11-20']['午前'].name === '霜月 六' && Object.keys(pl4.hot['2026-11-20']).length === 3, pl4.hot['2026-11-20']);
  // 戻して → 直して・消して → また移す
  const edited = Object.assign({}, pl.hot, { '2026-11-20': { '11:00': row('霜月 五', { content: '戻してから直した' }) } });   // 「午前」を消した
  const sp = C.schedArchSplit(edited, CUT, C.schedArchOpenDays(edited, BANDS, CUT));
  const parts5 = Object.assign({}, S.parts, { '2026-11': [pl.write[0][2]] });
  const pl5 = C.schedArchApplyMove(sp, pl.idx, parts5), d5 = flat(pl5.parts)['2026-11-20'];
  t('★★戻した日で消した予約は、また移した後も消えたまま（保管箱に残って生き返らない）', pl5.ok && Object.keys(d5).length === 1 && d5['11:00'].content === '戻してから直した' && !('午前' in d5), d5);
}

head('⑤ 保管箱にある日へ書こうとした時の守り');
{
  const prev = S.keep;
  t('ふつうの日を直すだけなら、何も引っかからない', C.schedArchTouched(prev, Object.assign({}, prev, { '2026-12-19': { '09:00': row('最近 一', { content: '直した' }) } }), S.idx).length === 0);
  t('★保管箱にある日（11/20）へ足そうとすると、その日が返る', same(C.schedArchTouched(prev, Object.assign({}, prev, { '2026-11-20': { '16:00': row('足す 人') } }), S.idx), ['2026-11-20']));
  t('  中身が同じなら（作り直しただけなら）引っかからない', C.schedArchTouched(prev, JSON.parse(JSON.stringify(prev)), S.idx).length === 0);
  t('  索引が無い（まだ1度も移していない）時は、何も引っかからない', C.schedArchTouched(prev, Object.assign({}, prev, { '2026-11-20': { a: 1 } }), null).length === 0);
}

head('⑥ こわれた値・空の値でも止まらない');
{
  t('空・null・配列・字を渡しても例外にならない', (() => { try { C.schedArchSplit(null, CUT); C.schedArchSplit([], CUT, 'x'); C.schedArchOpenDays('x', 'y', CUT); C.schedArchApplyMove(null, 'x', null); C.schedArchApplyPull(null, null, null, null); C.schedArchIdx([1]); C.schedArchTouched(null, null, null); C.schedArchPut(null, null); return true; } catch (e) { return String(e); } })() === true);
  t('日付キーの読み方：ゼロ詰めなし／読めないものは 0', C.schedArchNum('2026-1-5') === 20260105 && C.schedArchNum('2026-13-1') === 0 && C.schedArchNum('abc') === 0 && C.schedArchYm('2027-1-9') === '2027-01');
  t('★月は 0 はじまり：1月（0）に返す貸出も、正しく「まだ続いている」になる', '2026-12-28' in C.schedArchOpenDays({ '2026-12-28': { a: row('年越し 人') } }, [{ bookingKey: 'sched-2026-12-28-a', ty: 2027, tm: 0, td: 20 }], C.schedArchCutoff(new Date(2027, 0, 25))));
}

head('⑦ 画面に写した部品が、このファイルと同じ字か');
{
  const HEAD = '// ★整備の保管箱の部品：ここから', TAIL = '// ★整備の保管箱の部品：ここまで';
  const cut = f => { const s = fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'); const a = s.indexOf('\n' + HEAD + '\n'), b = a < 0 ? -1 : s.indexOf('\n' + TAIL, a); return (a >= 0 && b > a) ? s.slice(a + 1, b + 1 + TAIL.length) : ''; };   // 行の頭にある目印だけを見る（説明文の中の同じ字は数えない）
  const core = cut('sched_arch_core.js');
  t('sched_arch_core.js に部品がある', core.length > 3000, core.length);
  for (const f of ['index_dev.html', 'mobile.html']) { const b = cut(f); if (!b) { console.log('  － ' + f + '：まだ写していない（写したら、ここで同じ字かを見る）'); continue; } t('★' + f + '：部品が1文字も違わない', b === core, { core: core.length, file: b.length }); }
}

console.log('\n' + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
process.exit(fail ? 1 : 0);
