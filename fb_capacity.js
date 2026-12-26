// fb_capacity.js ── Hub の「容量」がどこまで来ているかを測る（2026-12-02 ユーザー依頼）
//
//   「容量をオーバーするとか、そういう懸念がある場合は、前もって知らせてください。
//    どんどん開発していって、データは蓄積されると思うので。データとかコードが」
//
//   使い方：
//     node fb_capacity.js            … 本番（いちばん新しい毎朝の控えを読む）
//     node fb_capacity.js --dev      … テスト版の控えを読む
//     node fb_capacity.js --line     … 1行だけ出す（fb_backup.js が記録に書く用）
//     node fb_capacity.js --src <場所> … 控えの置き場所を変える
//
//   ★Firestore には一切つながらない（毎朝の控えのファイルと、手元のファイルを測るだけ）。鍵も要らない。
//     ＝何度動かしても、読み出しの回数を1回も使わない（2026-11-17 に保守の読み出しで上限に達した反省）。
//   ★お名前・中身は出さない。出すのは「どの入れ物が何バイトか」だけ。
//
//   見るもの（上限の決まり）：
//     ① Firestore の【1つの入れ物（ドキュメント）は 1MiB＝1,048,576 バイトまで】。★プランを上げても変わらない上限。
//        Hub は kv の1キー＝1ドキュメント。予約が増え続けるキー（insp・{店}-sched・{店}-lres …）がここに当たる。
//        超えると、そのキーへの保存が【全部】失敗する＝いちばん怖い。
//     ② Firestore に置いている全体の量（無料で置けるのは 1GiB まで。超えた分は使った分だけ課金）。
//        時点保存（snaps）と操作履歴（oplog）は控えに入れていないので、ここでは【見積もり】を出す。
//     ③ 画面のファイルの大きさ（index_dev.html など）。ブラウザの中で毎回組み立てるので、大きいほど開くのが遅くなる。
//     ④ リポジトリの大きさ（GitHub の目安は 1GB まで・1ファイル 100MB まで）。
//     ⑤ 控えを置いている所（PC のディスク）。
//   段階：🟢 余裕（〜50%）／🟡 そろそろ（50%〜）／🟠 注意（70%〜）／🔴 危ない（85%〜）
const fs = require('fs'), path = require('path');
const arg = (name, def) => { const i = process.argv.indexOf(name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const DEV = process.argv.indexOf('--dev') >= 0, LINE = process.argv.indexOf('--line') >= 0;
const SRC_DIR = arg('--src', 'C:/Users/A/Documents/Hub重要書類/hub-backup');
const REPO = __dirname, MAIN = path.join(__dirname, '..', 'hub-a-nice-day');
const DOC_MAX = 1048576, GIB = 1073741824, MB = 1048576;
const LV = p => p >= 85 ? '🔴' : p >= 70 ? '🟠' : p >= 50 ? '🟡' : '🟢';
const LVN = p => p >= 85 ? 3 : p >= 70 ? 2 : p >= 50 ? 1 : 0;
const kb = n => (n / 1024).toFixed(0) + 'KB', mb = n => (n / MB).toFixed(n >= 10 * MB ? 0 : 1) + 'MB';
const pct = (n, max) => Math.round(n / max * 1000) / 10;
const out = [], say = s => { if (!LINE) console.log(s); out.push(s); };

// ── 控えを読む ──
const re = new RegExp('^hub-backup-' + (DEV ? 'dev' : 'prod') + '-.*\\.json$');
const files = fs.existsSync(SRC_DIR) ? fs.readdirSync(SRC_DIR).filter(x => re.test(x)).sort() : [];
if (!files.length) { console.log('控えが見つかりません：' + SRC_DIR); process.exit(LINE ? 0 : 1); }
const load = f => { const j = JSON.parse(fs.readFileSync(path.join(SRC_DIR, f), 'utf8')); return { f, at: new Date(j.作成日時 || 0).getTime(), pre: j.接頭辞 || '', data: j.data || j.kv || {} }; };
const sizeOf = (k, v) => Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v), 'utf8') + Buffer.byteLength(k, 'utf8') + 48;   // 中身＋キー名＋時刻などの見積もり
const now = load(files[files.length - 1]);
// 見比べる相手：7日以上前でいちばん古い控え（30日ぶん残っているので、だいたい1か月前）
let old = null;
for (const f of files) { try { const o = load(f); if (now.at - o.at >= 7 * 86400000) { old = o; break; } } catch (e) {} }
const days = old ? Math.max(1, (now.at - old.at) / 86400000) : 0;

const rows = Object.keys(now.data).map(k => {
  const b = sizeOf(k, now.data[k]), ob = (old && old.data[k] !== undefined) ? sizeOf(k, old.data[k]) : null;
  const perDay = (ob !== null && days) ? (b - ob) / days : null;
  const left = (perDay && perDay > 0) ? Math.floor((DOC_MAX - b) / perDay) : null;          // このままの増え方で、あと何日で上限か
  const left80 = (perDay && perDay > 0) ? Math.floor((DOC_MAX * 0.8 - b) / perDay) : null;
  return { k: k.slice(now.pre.length), b, p: pct(b, DOC_MAX), perDay, left, left80 };
}).sort((a, b) => b.b - a.b);
const total = rows.reduce((n, r) => n + r.b, 0);
let worst = 0; const warn = [];
const mark = (p, text) => { const n = LVN(p); if (n > worst) worst = n; if (n >= 1) warn.push(LV(p) + ' ' + text); };

say('■ Hub の容量（' + (DEV ? 'テスト版' : '本番') + '）　控え：' + now.f + (old ? '／見比べ：' + Math.round(days) + '日前の控え' : '／見比べる古い控えが無い'));
say('');
say('① 1つの入れ物は 1MiB（1,048,576バイト）まで ── プランを上げても変わらない上限');
rows.slice(0, 12).forEach(r => {
  const grow = r.perDay === null ? '（新しい入れ物）' : (r.perDay > 50 ? '1日 +' + (r.perDay / 1024).toFixed(1) + 'KB' + (r.left !== null ? '　このままだと 上限まで あと約' + r.left + '日（80%まで ' + Math.max(0, r.left80) + '日）' : '') : (r.perDay < -50 ? '減っている' : 'ほぼ増えていない'));
  say('   ' + LV(r.p) + ' ' + String(r.p).padStart(5) + '%　' + kb(r.b).padStart(7) + '　' + r.k.padEnd(26) + grow);
  // 知らせる：いま50%以上、または「このままだと180日以内に80%」
  if (r.p >= 50) mark(r.p, r.k + ' が上限の ' + r.p + '%');
  // ★いまの割合が低くても、増え方が速ければ先に知らせる（手を打つのに日数が要るため）。
  //   80%まで 180日以内＝🟡／60日以内＝🟠（直す段取りを始める）／21日以内＝🔴
  else if (r.left80 !== null && r.left80 <= 180) { const n = r.left80 <= 21 ? 3 : r.left80 <= 60 ? 2 : 1; if (worst < n) worst = n;
    warn.push(['', '🟡', '🟠', '🔴'][n] + ' ' + r.k + ' は今 ' + r.p + '% だが、このままの増え方だと約' + Math.max(0, r.left80) + '日で80%・約' + r.left + '日で上限に届く'); }
});
say('');

// ② Firestore 全体（見積もり）。時点保存（snaps）は kv の写しをまるごと持つ＝全体の量のほとんどはこれ。
//   本数は 2026-12-02 に一覧（snapidx）で数えた実数を元にした式：
//     本番＝1日1回（90日で頭打ち。2026-10-04 から数えると 12/2 に 59本＝実数どおり）＋1時間ごと（48時間ぶん・実数 23本 → 24本とみる）
//     テスト版＝開いた日だけ作るので少ない（実数 35本 → 36本とみる）。テスト版の中身は本番と同じくらいとみる。
//   昔の写しほど小さい（中身が増え続けているため）ので、1本あたり「いまの中身の8割」とみる。操作履歴＝1日約50KB×90日×2。
// 鈑金の管理表の事故の写真（v3.181.0）は、控えの JSON にも時点保存にも入っていない＝別のフォルダ（photos-prod）の大きさを1回ぶんだけ足す
let phBytes = 0, phN = 0;
try { const pd = path.join(SRC_DIR, 'photos-' + (DEV ? 'dev' : 'prod')); if (fs.existsSync(pd)) fs.readdirSync(pd).forEach(f => { if (/\.json$/.test(f)) { phBytes += fs.statSync(path.join(pd, f)).size; phN++; } }); } catch (e) {}
const dailyN = Math.max(0, Math.min(90, Math.floor((now.at - new Date(2026, 9, 4).getTime()) / 86400000)));
const snapProd = dailyN + 24, snapDev = 36;
const fsEst = Math.round(total * (1 + 0.8 * snapProd) + total * (1 + 0.8 * snapDev) + 50 * 1024 * 90 * 2) + phBytes;
const fsFull = Math.round(total * (1 + 0.8 * (90 + 24)) + total * (1 + 0.8 * snapDev) + 50 * 1024 * 90 * 2) + phBytes;   // 1日1回の写しが90本そろった時
const pFs = pct(fsEst, GIB);
say('② Firestore に置いている全体の量（無料で置けるのは 1GiB まで。従量課金のプランなら、超えた分だけ料金がかかる＝止まりはしない）');
say('   いまの中身（kv）：' + mb(total) + '（' + rows.length + ' 個の入れ物）');
say('   ' + LV(pFs) + ' 見積もり ' + mb(fsEst) + '（1GiB の ' + pFs + '%）＝ いまの中身 ＋ 時点保存（本番 約' + snapProd + '本・テスト版 約' + snapDev + '本の写し）＋ 操作履歴');
if (phN) say('   事故の写真（鈑金の管理表）：' + phN + ' 枚・' + mb(phBytes) + '（時点保存には入らない＝1回ぶんだけ数える。いちばん増えるデータ＝月30台・4枚ずつで 年 約290MB の見積もり）');
say('   時点保存が90日ぶんそろうと 約' + mb(fsFull) + '（' + pct(fsFull, GIB) + '%）。中身が増えれば、そのぶん時点保存も大きくなる。');
say('   ※時点保存と操作履歴は控えに入れていないので、これは【見積もり】。正確な数字は Firebase コンソールの「使用量」で見る。');
mark(pFs, 'Firestore 全体（見積もり）が 1GiB の ' + pFs + '%');
say('');

// ③ 画面のファイル
say('③ 画面のファイルの大きさ（ブラウザの中で毎回組み立てるので、大きいほど開くのが遅くなる。目安 3MB）');
const HTML_MAX = 3 * MB;
[['index_dev.html', 'スケジュール（PC）'], ['customers.html', '顧客リスト'], ['mobile.html', 'スマホ']].forEach(([f, nm]) => {
  try { const b = fs.statSync(path.join(REPO, f)).size, p = pct(b, HTML_MAX); say('   ' + LV(p) + ' ' + String(p).padStart(5) + '%　' + mb(b).padStart(7) + '　' + nm + '（' + f + '）'); mark(p, nm + ' のファイルが ' + mb(b)); } catch (e) {}
});
say('');

// ④ リポジトリ（.git の中身を数える）
const dirSize = d => { let n = 0; const walk = p => { let st; try { st = fs.statSync(p); } catch (e) { return; } if (st.isDirectory()) { let a = []; try { a = fs.readdirSync(p); } catch (e) {} a.forEach(x => walk(path.join(p, x))); } else n += st.size; }; walk(d); return n; };
say('④ リポジトリの大きさ（GitHub の目安は 1GB まで・1ファイルは 100MB まで）');
[[REPO, 'テスト版のリポジトリ'], [MAIN, '本番のリポジトリ']].forEach(([d, nm]) => {
  if (!fs.existsSync(path.join(d, '.git'))) return;
  const b = dirSize(path.join(d, '.git')), p = pct(b, GIB); say('   ' + LV(p) + ' ' + String(p).padStart(5) + '%　' + mb(b).padStart(7) + '　' + nm + '（履歴ぶん）'); mark(p, nm + ' が ' + mb(b));
});
say('');

// ⑤ 控えの置き場所
say('⑤ 控えを置いている所');
try {
  const bk = fs.readdirSync(SRC_DIR).reduce((n, f) => { try { return n + fs.statSync(path.join(SRC_DIR, f)).size; } catch (e) { return n; } }, 0);
  let free = null; try { const s = fs.statfsSync(SRC_DIR); free = Number(s.bavail) * Number(s.bsize); } catch (e) {}
  say('   控えのフォルダ：' + mb(bk) + '（' + files.length + ' 本）' + (free !== null ? '／このドライブの空き：' + (free / GIB).toFixed(0) + 'GB' : ''));
  if (free !== null && free < 5 * GIB) { worst = Math.max(worst, free < 1 * GIB ? 3 : 2); warn.push((free < 1 * GIB ? '🔴' : '🟠') + ' 控えを置いているドライブの空きが ' + (free / GIB).toFixed(1) + 'GB'); }
} catch (e) { say('   （測れませんでした）'); }
say('');

const VERDICT = ['🟢 余裕があります', '🟡 そろそろ気にする所があります', '🟠 注意：手を打つ時期です', '🔴 危ない：すぐ手を打つ'][worst];
say('■ まとめ：' + VERDICT);
warn.forEach(w => say('   ' + w));
if (LINE) console.log('容量:' + ['OK', '気にする', '注意', '危ない'][worst] + (warn.length ? '（' + warn.map(w => w.replace(/^\S+\s/, '')).slice(0, 3).join('／') + '）' : ''));
// 結果を残す（毎朝の控えのとなり）。次に Hub の作業を始める時に、ここを読めば分かる。
try { fs.writeFileSync(path.join(SRC_DIR, 'hub-capacity-status-' + (DEV ? 'dev' : 'prod') + '.json'), JSON.stringify({ 測った時: new Date().toLocaleString('ja-JP'), 控え: now.f, 段階: worst, まとめ: VERDICT, 知らせ: warn,
  入れ物の上位: rows.slice(0, 8).map(r => ({ 入れ物: r.k, バイト: r.b, 上限の何パーセント: r.p, 一日の増え: r.perDay === null ? null : Math.round(r.perDay), 上限まであと何日: r.left })), 全体の見積もりバイト: fsEst }, null, 1)); } catch (e) {}
