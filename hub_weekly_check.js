// hub_weekly_check.js ── 週に1回の点検（2026-12-02 ユーザー依頼）
//
//   「週に1回、例えば月曜日にクロードコードを開いたときに、一度 Hub a Nice Day の中を点検し、
//    このまま使い続けると止まってしまうような懸念がないかを見て、報告してくれたら」
//   バグ探しではない。**「このまま使い続けると、いつか止まる」ものを、止まる前に見つける**ための点検。
//
//   使い方：
//     node hub_weekly_check.js          … ぜんぶ見る（3〜4分。画面を開く点検を含む）
//     node hub_weekly_check.js --quick  … 画面を開く点検（未来の日付）を飛ばす（30秒ほど）
//     node hub_weekly_check.js --nolive … Firestore を1回も読まない（時点保存の新しさは見ない）
//
//   見るもの：
//     ① 容量（1つの入れ物 1MiB／全体の量／画面のファイル／リポジトリ）… fb_capacity.js
//     ② 時点保存が1回で送る量（Firestore は1回の送信 10MiB まで）
//     ③ 毎日の控え（朝8時・夕方18時）が取れているか／写し・紙の控え／自動実行の結果
//     ④ Hub の中の時点保存が新しいか（★ここだけ Firestore を1件読む）
//     ⑤ 配信（テスト版・本番の版／GitHub の配信が失敗していないか）
//     ⑥ 外から読み込む部品（React・Babel・Firebase など）が今も取れるか
//     ⑦ 日付を先へ進めても画面が開くか（来月・年明け・1年後）… hub_future_check.js
//     ⑧ 期限のある表（祝日の表が何年まであるか）
//   ★本番のデータには書かない。読むのも ④ の1件だけ（保守で読みすぎて止めた 2026-11-17 の反省）。
//   ★お名前・中身は出さない。
//   結果は 画面と、C:/Users/A/Documents/Hub重要書類/hub-backup/hub-weekly-status.json・hub-weekly.log に残す。
const fs = require('fs'), path = require('path'), cp = require('child_process'), https = require('https');
const QUICK = process.argv.indexOf('--quick') >= 0, NOLIVE = process.argv.indexOf('--nolive') >= 0;
const DIR = __dirname, MAIN = path.join(__dirname, '..', 'hub-a-nice-day');
const BK = 'C:/Users/A/Documents/Hub重要書類/hub-backup';
const KEY_FILE = process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json';
const MARK = ['🟢', '🟡', '🟠', '🔴'], WORD = ['大丈夫', 'そろそろ気にする', '注意（手を打つ時期）', '危ない（すぐ手を打つ）'];
const rows = []; let worst = 0;
const put = (lv, title, text) => { rows.push({ lv, title, text }); if (lv > worst) worst = lv; console.log(MARK[lv] + ' ' + title + '：' + text); };
const head = s => console.log('\n■ ' + s);
const run = (file, args, ms) => { try { const r = cp.spawnSync(process.execPath, [path.join(DIR, file)].concat(args || []), { encoding: 'utf8', timeout: ms || 120000 }); return String(r.stdout || ''); } catch (e) { return ''; } };
const get = (url, ms) => new Promise(res => { try { const rq = https.get(url, { headers: { 'User-Agent': 'hub-weekly-check' }, timeout: ms || 15000 }, r => { let b = ''; r.on('data', c => { if (b.length < 4e6) b += c; }); r.on('end', () => res({ code: r.statusCode, body: b, loc: r.headers.location })); }); rq.on('error', () => res({ code: 0, body: '' })); rq.on('timeout', () => { rq.destroy(); res({ code: 0, body: '' }); }); } catch (e) { res({ code: 0, body: '' }); } });
const now = Date.now(), DAY = 86400000;

(async () => {
  console.log('Hub a Nice Day　週に1回の点検　' + new Date().toLocaleString('ja-JP'));

  // ── ① 容量 ──
  head('① 容量');
  const capLine = (run('fb_capacity.js', ['--line']).split('\n').filter(x => x.indexOf('容量:') === 0)[0] || '').trim();
  let cap = null; try { cap = JSON.parse(fs.readFileSync(path.join(BK, 'hub-capacity-status-prod.json'), 'utf8')); } catch (e) {}
  if (!cap) put(2, '容量', '測れませんでした（fb_capacity.js が動かない）');
  else {
    put(Math.min(3, cap.段階 || 0), '容量', (cap.知らせ && cap.知らせ.length) ? cap.知らせ.map(x => x.replace(/^\S+\s/, '')).join('／') : '気になる入れ物はありません');
    (cap.入れ物の上位 || []).slice(0, 5).forEach(r => console.log('     ' + String(r.上限の何パーセント).padStart(5) + '%  ' + r.入れ物 + (r.上限まであと何日 ? '（上限まで 約' + r.上限まであと何日 + '日）' : '')));
  }

  // ── ② 時点保存が1回で送る量 ──
  head('② 時点保存が1回で送る量（上限 10MiB）');
  let totalKv = 0;
  try {
    const files = fs.readdirSync(BK).filter(x => /^hub-backup-prod-.*\.json$/.test(x)).sort();
    const j = JSON.parse(fs.readFileSync(path.join(BK, files[files.length - 1]), 'utf8')); const d = j.data || {};
    Object.keys(d).forEach(k => { totalKv += Buffer.byteLength(typeof d[k] === 'string' ? d[k] : JSON.stringify(d[k]), 'utf8'); });
    const p = Math.round(totalKv / 10485760 * 100);
    put(p >= 85 ? 3 : p >= 70 ? 2 : p >= 50 ? 1 : 0, '時点保存の1回の量', (totalKv / 1048576).toFixed(1) + 'MB（上限の ' + p + '%）' + (p >= 50 ? '。超えると時点保存が作れなくなる＝分けて送る直しが要る' : ''));
  } catch (e) { put(1, '時点保存の1回の量', '測れませんでした'); }

  // ── ②-2 整備の保管箱：毎朝の仕分けが動いているか（控えのファイルを読むだけ・2026-12-02）──
  //   箱ができている環境（索引がある）で、14日＋3日より前の日が「まだ終わっていない日」でもないのにふだんの入れ物に残っていたら、仕分けが止まっている。
  head('②-2 整備の保管箱（毎朝の仕分け）');
  try {
    const C = require('./sched_arch_core.js');
    for (const [env, label] of [['prod', '本番'], ['dev', 'テスト版']]) {
      const files = fs.readdirSync(BK).filter(x => new RegExp('^hub-backup-' + env + '-.*\\.json$').test(x)).sort();
      if (!files.length) { console.log('     ' + label + '：控えがありません'); continue; }
      const j = JSON.parse(fs.readFileSync(path.join(BK, files[files.length - 1]), 'utf8')), d = j.data || {}, pre = env === 'prod' ? 'hub-v8-' : 'hub-v8-dev-';
      const pj = k => { try { return JSON.parse(d[pre + k] || 'null') || {}; } catch (e) { return {}; } };
      const at = new Date(j.作成日時 || Date.now()), late = new Date(at.getTime() - 3 * DAY), cutoff = C.schedArchCutoff(late);
      const bands = []; ['honten-lres', 'sanda-lres', 'rres'].forEach(k => { const lr = pj(k); Object.keys(lr).forEach(c => { const b = lr[c]; if (b && typeof b === 'object' && !Array.isArray(b)) Object.values(b).forEach(r => { if (r && typeof r === 'object') bands.push(r); }); }); });
      let started = false, left = 0; const bits = [];
      for (const st of ['honten', 'sanda']) {
        const idx = C.schedArchIdx(pj(C.schedArchIndexName(st))), hot = pj(st + '-sched');
        if (Object.keys(idx.months).length) started = true;
        const sp = C.schedArchSplit(hot, cutoff, C.schedArchOpenDays(hot, bands, cutoff));
        const both = Object.keys(hot).filter(dk => idx.days[dk]).length;
        left += sp.days;
        bits.push((st === 'honten' ? '本店' : '三田店') + ' ふだん ' + (C.schedArchBytes(hot) / C.SCHED_ARCH_MAX * 100).toFixed(0) + '%・箱 ' + Object.keys(idx.days).length + '日' + (sp.days ? '・古い日が残り ' + sp.days + '日' : '') + (both ? '・★両方にある日 ' + both : ''));
      }
      if (!started) { console.log('     ' + label + '：まだ箱を作っていません（' + bits.join('／') + '）'); continue; }
      put(left ? 2 : 0, '整備の保管箱（' + label + '）', bits.join('／') + (left ? '　→ 毎朝の仕分けが止まっているかもしれません（node fb_sched_arch.js' + (env === 'prod' ? ' --prod' : '') + ' で下見できます）' : '　毎朝の仕分けは動いています'));
    }
  } catch (e) { put(1, '整備の保管箱', '確かめられませんでした（' + String((e && e.message) || e).slice(0, 80) + '）'); }

  // ── ③ 毎日の控え ──
  head('③ 毎日の控え（朝8時・夕方18時）');
  try {
    const st = JSON.parse(fs.readFileSync(path.join(BK, 'hub-backup-status-prod.json'), 'utf8'));
    const files = fs.readdirSync(BK).filter(x => /^hub-backup-prod-.*\.json$/.test(x)).sort();
    const last = fs.statSync(path.join(BK, files[files.length - 1])).mtimeMs, ageH = (now - last) / 3600000;
    const week = files.filter(f => now - fs.statSync(path.join(BK, f)).mtimeMs < 7 * DAY).length;
    put(ageH > 48 ? 3 : ageH > 26 ? 2 : 0, '最後の控え', Math.round(ageH) + '時間前（' + files[files.length - 1] + '）');
    put(week < 5 ? 2 : week < 9 ? 1 : 0, 'この7日間の控え', week + '本（朝夕で 14本前後が目安。パソコンの電源が入っていない日は取れない）');
    put(st.ok ? 0 : 3, '最後の控えの結果', st.ok ? 'OK' : ('失敗：' + (st.error || '')));
    put(st.mirror ? 0 : 1, 'Google ドライブへの写し', st.mirror ? 'OK' : ('置けていない：' + (st.mirrorError || '')));
    put(st.paper ? 0 : 2, '紙の控え', st.paper ? 'OK' : ('作れていない：' + (st.paperError || '')));
    const paperDir = 'C:/Users/A/Documents/Hub重要書類/Hub控え';
    const pf = fs.readdirSync(paperDir).filter(x => /^Hub控え-.*\.html$/.test(x)).sort().pop();
    if (pf) { const a = (now - fs.statSync(path.join(paperDir, pf)).mtimeMs) / 3600000; put(a > 48 ? 2 : 0, 'いちばん新しい紙の控え', pf + '（' + Math.round(a) + '時間前）'); }
  } catch (e) { put(3, '毎日の控え', '記録を読めません（' + String(e.message || e).slice(0, 80) + '）'); }
  try {
    const r = cp.spawnSync('powershell', ['-NoProfile', '-Command', "$i=Get-ScheduledTaskInfo -TaskName HubBackup; $t=Get-ScheduledTask -TaskName HubBackup; Write-Output ($i.LastTaskResult.ToString()+'|'+$i.LastRunTime.ToString('yyyy/MM/dd HH:mm')+'|'+$i.NextRunTime.ToString('yyyy/MM/dd HH:mm')+'|'+$t.Triggers.Count+'|'+$t.State)"], { encoding: 'utf8', timeout: 30000 });
    const a = String(r.stdout || '').trim().split('|');
    if (a.length >= 5) put((a[0] !== '0' || a[4] === 'Disabled') ? 2 : (Number(a[3]) < 2 ? 1 : 0), '自動実行（HubBackup）', '最後 ' + a[1] + '（結果 ' + a[0] + '）／次 ' + a[2] + '／1日 ' + a[3] + '回');
    else put(2, '自動実行（HubBackup）', '状態を読めません');
  } catch (e) { put(1, '自動実行（HubBackup）', '状態を読めません'); }

  // ── ④ Hub の中の時点保存（Firestore を1件だけ読む） ──
  head('④ Hub の中の時点保存');
  if (NOLIVE) console.log('   （--nolive：見ていません）');
  else {
    try {
      let admin = null;
      for (const b of [DIR, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify'), 'C:/Users/A/Documents/Hub重要書類/復旧道具']) { try { admin = require(path.join(b, 'node_modules', 'firebase-admin')); break; } catch (e) {} }
      if (!admin) throw new Error('firebase-admin が見つかりません');
      admin.initializeApp({ credential: admin.credential.cert(require(KEY_FILE)) });
      const d = await admin.firestore().collection('snapidx').doc('hub-v8-').get();
      const list = (d.exists && Array.isArray(d.data().list)) ? d.data().list : [];
      const latest = list.reduce((m, s) => Math.max(m, Number(s.ts) || 0), 0), ageH = latest ? (now - latest) / 3600000 : 9999;
      put(ageH > 72 ? 3 : ageH > 30 ? 2 : 0, '最後の時点保存', latest ? (Math.round(ageH) + '時間前（全部で ' + list.length + '本）') : '1本もありません');
    } catch (e) { put(1, 'Hub の中の時点保存', '読めませんでした（' + String(e.message || e).slice(0, 80) + '）'); }
  }

  // ── ⑤ 配信 ──
  head('⑤ 配信（GitHub Pages）');
  const verOf = async (url) => { const r = await get(url + '?t=' + now); const m = r.body.match(/APP_VERSION *= *'([0-9.]+)'/); return { code: r.code, v: m ? m[1] : '' }; };
  const localVer = f => { try { const m = fs.readFileSync(f, 'utf8').match(/APP_VERSION *= *'([0-9.]+)'/); return m ? m[1] : ''; } catch (e) { return ''; } };
  const dv = await verOf('https://midorimotor-inc.github.io/hub-a-nice-day-test/index_dev.html'), pv = await verOf('https://midorimotor-inc.github.io/hub-a-nice-day-main/index_main.html');
  const dl = localVer(path.join(DIR, 'index_dev.html')), pl = localVer(path.join(MAIN, 'index_main.html'));
  put(dv.code !== 200 ? 3 : (dv.v !== dl ? 1 : 0), 'テスト版サイト', dv.code === 200 ? ('v' + dv.v + (dv.v !== dl ? '（手元は v' + dl + '＝まだ送っていないか、配信が失敗している）' : '')) : ('開けません（' + dv.code + '）'));
  put(pv.code !== 200 ? 3 : (pv.v !== pl ? 2 : 0), '本番サイト', pv.code === 200 ? ('v' + pv.v + (pv.v !== pl ? '（手元は v' + pl + '＝配信が失敗している）' : '')) : ('開けません（' + pv.code + '）'));
  if (dv.v && pv.v && dv.v !== pv.v) console.log('     （テスト版 v' + dv.v + ' と 本番 v' + pv.v + ' が違います＝本番へ出していない分があります）');
  for (const [repo, nm] of [['hub-a-nice-day-test', 'テスト版'], ['hub-a-nice-day-main', '本番']]) {
    const r = await get('https://api.github.com/repos/Midorimotor-Inc/' + repo + '/commits/main/check-runs');
    let fail = 0, n = 0; try { (JSON.parse(r.body).check_runs || []).forEach(c => { n++; if (c.conclusion === 'failure') fail++; }); } catch (e) {}
    if (n) put(fail ? 2 : 0, nm + 'の配信の結果', fail ? '失敗が ' + fail + ' 件あります（もう一度送ると直ることが多い）' : '成功');
  }

  // ── ⑥ 外から読み込む部品 ──
  head('⑥ 外から読み込む部品（これが取れないと画面が開かない）');
  const urls = new Set();
  ['index_dev.html', 'customers.html', 'mobile.html'].forEach(f => { try { const s = fs.readFileSync(path.join(DIR, f), 'utf8'); (s.match(/https:\/\/(?:cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|www\.gstatic\.com|cdn\.sheetjs\.com)\/[^"'\s)]+\.js/g) || []).forEach(u => urls.add(u)); } catch (e) {} });
  const badUrl = [];
  for (const u of urls) { let r = await get(u, 20000); if (r.code >= 300 && r.code < 400 && r.loc) r = await get(r.loc.indexOf('http') === 0 ? r.loc : new URL(r.loc, u).href, 20000); if (r.code !== 200 || r.body.length < 500) badUrl.push(u.replace(/^https:\/\//, '') + '（' + r.code + '）'); }
  const core = badUrl.filter(u => /react|babel|firebasejs/.test(u));
  put(core.length ? 2 : badUrl.length ? 1 : 0, '部品 ' + urls.size + ' 個', badUrl.length ? ('取れないもの：' + badUrl.join('、') + (core.length ? '（予備の写しがあれば画面は開く）' : '')) : 'ぜんぶ取れます');
  // 予備の写し（vendor/）。配信元から取れない時に画面が読む。中身が控えた印と同じか／サイトに置いてあるか（v3.147.0）
  try {
    const crypto = require('crypto');
    const man = fs.readFileSync(path.join(DIR, 'vendor', 'SHA256.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.match(/^([0-9a-f]{64}) [ *](.+)$/)).filter(Boolean);
    const broken = man.filter(m => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, 'vendor', m[2]))).digest('hex') !== m[1]; } catch (e) { return true; } }).map(m => m[2]);
    put(broken.length ? 3 : 0, '予備の写し ' + man.length + ' 個（手元）', broken.length ? ('中身が違う・無い：' + broken.join('、')) : '控えた印と同じ');
    for (const [site, nm] of [['hub-a-nice-day-test', 'テスト版'], ['hub-a-nice-day-main', '本番']]) {
      const page = await get('https://midorimotor-inc.github.io/' + site + '/' + (site.indexOf('main') > 0 ? 'index_main.html' : 'index_dev.html') + '?t=' + now);
      if (page.body.indexOf('vendor/') < 0) { console.log('     （' + nm + 'サイトの画面には、まだ予備の読み込みが入っていません）'); continue; }
      const miss = [];
      for (const m of man) { const r = await get('https://midorimotor-inc.github.io/' + site + '/vendor/' + m[2] + '?t=' + now, 30000); if (r.code !== 200 || r.body.length < 500) miss.push(m[2]); }
      put(miss.length ? 3 : 0, '予備の写し（' + nm + 'サイト）', miss.length ? ('サイトに置かれていない：' + miss.join('、') + '＝配信元が止まると白い画面になる') : 'ぜんぶ置いてあります');
    }
  } catch (e) { put(1, '予備の写し', '確かめられませんでした（' + String(e.message || e).slice(0, 60) + '）'); }

  // ── ⑦ 日付を先へ進める ──
  head('⑦ 日付を先へ進めても画面が開くか');
  if (QUICK) console.log('   （--quick：見ていません）');
  else { const l = (run('hub_future_check.js', ['--line'], 600000).split('\n').filter(x => x.indexOf('未来の日付:') === 0)[0] || '未来の日付:測れない').trim(); put(/OK$/.test(l) ? 0 : /測れない/.test(l) ? 1 : 2, '来月・年明け・1年後', l.replace('未来の日付:', '')); }

  // ── ⑧ 期限のある表 ──
  head('⑧ 期限のある表');
  try {
    const s = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8'); const a = s.indexOf('const HOLIDAYS = new Set(['), b = s.indexOf(']);', a);
    const ys = (s.slice(a, b).match(/'(\d{4})-\d{1,2}-\d{1,2}'/g) || []).map(x => Number(x.slice(1, 5))); const lastY = Math.max.apply(null, ys);
    const left = Math.round((new Date(lastY, 11, 31).getTime() - now) / DAY);
    put(left < 30 ? 2 : left < 120 ? 1 : 0, '祝日の表', lastY + '年まで入っています（あと ' + left + '日）' + (left < 120 ? '。次の年を足す時期です（国立天文台の暦要項を見て足す）' : ''));
  } catch (e) { put(1, '祝日の表', '読めませんでした'); }

  // ── まとめ ──
  const warn = rows.filter(r => r.lv >= 1);
  console.log('\n■ まとめ：' + MARK[worst] + ' ' + WORD[worst]);
  warn.forEach(r => console.log('   ' + MARK[r.lv] + ' ' + r.title + '：' + r.text));
  if (!warn.length) console.log('   気になる所はありません。');
  console.log('\n（人が確かめること・月に1回）カードの有効期限／予算の知らせのメールが届く先／会社の Google アカウントに入れるか');
  try {
    fs.writeFileSync(path.join(BK, 'hub-weekly-status.json'), JSON.stringify({ 点検した時: new Date().toLocaleString('ja-JP'), 段階: worst, まとめ: WORD[worst], 項目: rows }, null, 1));
    const sanda = cap && (cap.入れ物の上位 || []).find(r => r.入れ物 === 'sanda-sched'), honten = cap && (cap.入れ物の上位 || []).find(r => r.入れ物 === 'honten-sched');
    fs.appendFileSync(path.join(BK, 'hub-weekly.log'), new Date().toLocaleString('ja-JP') + '\t' + WORD[worst] + '\t三田整備 ' + (sanda ? sanda.上限の何パーセント : '?') + '%\t本店整備 ' + (honten ? honten.上限の何パーセント : '?') + '%\t中身 ' + (totalKv / 1048576).toFixed(2) + 'MB\tPC画面 ' + (fs.statSync(path.join(DIR, 'index_dev.html')).size / 1048576).toFixed(2) + 'MB\t' + warn.map(r => r.title).join('、') + '\n');
  } catch (e) {}
  process.exit(0);
})().catch(e => { console.log('点検の途中で止まりました：' + String(e.message || e)); process.exit(0); });
