/* 画面の動きの確かめ（Chrome と Playwright がいる）。
   使い方：LANG=C.UTF-8 NODE_PATH=$(npm root -g) node e2e.js
   写真は shots/ に入る。 */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const APP = __dirname, SH = APP + '/shots', TMP = fs.mkdtempSync(require('os').tmpdir() + '/tango-');
const assert = require('assert');
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const log = [];
  async function open(file, vp, init) {
    const ctx = await br.newContext({ viewport: vp, acceptDownloads: true });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => log.push('ERR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') log.push('CONSOLE ' + m.text()); });
    pg.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) log.push('REQ ' + r.url()); });
    if (init) await pg.addInitScript(init);
    await pg.goto('file://' + file);
    return pg;
  }
  // 1. xlsx
  let pg = await open(APP + '/index.html', { width: 1440, height: 900 });
  await pg.setInputFiles('#file', APP + '/samples/sample_tango.xlsx');
  await pg.waitForSelector('#imp:not(.hide)');
  assert.strictEqual(await pg.isVisible('#impSheetBox'), true, 'シートが2つ');
  assert.strictEqual(await pg.isChecked('#impHead'), true);
  await pg.locator('#imp').scrollIntoViewIfNeeded();
  await pg.screenshot({ path: SH + '/tango_import_1440.png' });
  await pg.click('#impGo');
  let v = await pg.inputValue('#src');
  assert(v.startsWith('apple\tりんご\nget up\t起きる\nschool\t学校'), v);
  let msg = await pg.textContent('#impMsg');
  assert(/7語/.test(msg) && /7行目/.test(msg), msg);
  // sheet 2
  await pg.setInputFiles('#file', APP + '/samples/sample_tango.xlsx');
  await pg.selectOption('#impSheet', '1');
  await pg.click('#impGo');
  assert.strictEqual(await pg.inputValue('#labA'), '用語');
  assert(/^縄文時代\t/.test(await pg.inputValue('#src')));
  // Shift_JIS CSV, 列の入れかえ
  await pg.setInputFiles('#file', APP + '/samples/sample_tango_sjis.csv');
  await pg.selectOption('#impA', '1'); await pg.selectOption('#impB', '0');
  await pg.click('#impGo');
  v = await pg.inputValue('#src');
  assert(v.startsWith('りんご\tapple'), v);
  assert(/6行目/.test(await pg.textContent('#impMsg')));
  // .xls はことわる
  fs.writeFileSync(TMP + '/old.xls', 'x');
  await pg.setInputFiles('#file', TMP + '/old.xls');
  assert(/xls/.test(await pg.textContent('#impMsg')));
  // CSP
  const csp = await pg.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  assert(/connect-src 'none'/.test(csp) && /default-src 'none'/.test(csp), csp);
  const fetchBlocked = await pg.evaluate(() => fetch('https://example.com/').then(() => false, () => true));
  assert(fetchBlocked, 'fetch はとめられる');

  // 1b. A2・範囲をしぼる
  assert(await pg.$$eval('#level option', o => o.map(x => x.textContent).includes('CEFR-J A2（中学2〜3年程度）（下書き）')), 'A2 が選べる');
  await pg.selectOption('#level', 'cefrj-a2');
  await pg.click('#lall');
  assert(/100語/.test(await pg.textContent('#lmsg')));
  assert.strictEqual(await pg.getAttribute('#narrow', 'open'), null, 'ふだんは閉じている');
  assert.strictEqual(await pg.textContent('#nCount'), '100語中 100語');
  await pg.click('#narrow summary');
  assert(await pg.isVisible('#nPosBox'), 'レベルの一覧では品詞が出る');
  await pg.fill('#nFrom', '1'); await pg.fill('#nTo', '20');
  assert.strictEqual(await pg.textContent('#nCount'), '100語中 20語');
  assert.strictEqual(await pg.$$eval('#nList input', e => e.length), 20);
  await pg.click('#nList label:first-child input');
  assert.strictEqual(await pg.textContent('#nCount'), '100語中 19語');
  const allowed = await pg.$$eval('#nList label:not(.off) .na', e => e.map(x => x.textContent));
  assert.strictEqual(allowed.length, 19);
  const printed = await pg.$$eval('#printArea .sheet:not(.key) li .q', e => e.map(x => x.textContent));
  assert.strictEqual(printed.length, 19 * 2, '印刷：A・B で19問ずつ');
  assert(printed.every(w => allowed.includes(w)), '印刷にはしぼった語だけ');
  await pg.selectOption('#oType', 'quiz'); await pg.selectOption('#oCount', '20'); await pg.uncheck('#oFull');
  await pg.click('#openObi');
  const seen = [];
  for (let i = 0; i < 19; i++) { seen.push((await pg.textContent('#obCard .q')).trim()); await pg.keyboard.press('ArrowRight'); }
  assert(seen.every(w => allowed.includes(w)), 'クイズにはしぼった語だけ');
  assert.strictEqual(new Set(seen).size, 19);
  await pg.keyboard.press('Escape'); await pg.selectOption('#oType', 'card');
  // 品詞：名詞をはずす（1〜20番は全部名詞なので0語）
  await pg.uncheck('.npos[value="noun"]');
  assert.strictEqual(await pg.textContent('#nCount'), '100語中 0語');
  assert(await pg.isDisabled('#openObi'), '0語ではスタートできない');
  assert(/0語/.test(await pg.textContent('#msgObi')) && /0語/.test(await pg.textContent('#nMsg')), '理由を書く');
  await pg.check('.npos[value="noun"]');
  await pg.click('#nOff'); assert.strictEqual(await pg.textContent('#nCount'), '100語中 0語');
  await pg.click('#nOn'); assert.strictEqual(await pg.textContent('#nCount'), '100語中 20語');
  // 自分の一覧（品詞なし）では品詞を出さない
  await pg.click('#sample');
  assert(await pg.isHidden('#nPosBox'));
  assert.strictEqual(await pg.textContent('#nCount'), '24語中 24語');
  await pg.click('#narrow summary');
  {
    const ctx = await br.newContext({ viewport: { width: 375, height: 800 } });
    const np = await ctx.newPage();
    await np.goto('file://' + APP + '/index.html');
    await np.screenshot({ path: SH + '/tango_top_375.png' });
    await np.selectOption('#level', 'cefrj-a2'); await np.click('#lall');
    await np.click('#narrow summary');
    await np.fill('#nFrom', '1'); await np.fill('#nTo', '20');
    await np.click('#nList label:nth-child(3) input');
    const ow = await np.evaluate(() => document.documentElement.scrollWidth);
    assert(ow <= 375, 'はみ出し ' + ow);
    const hh = await np.$eval('#nList label', l => l.getBoundingClientRect().height);
    assert(hh >= 44, '1語の行は押しやすい高さ ' + hh);
    await np.$eval('#narrow', e => e.scrollIntoView({ block: 'start' }));
    await np.screenshot({ path: SH + '/tango_narrow_375.png', fullPage: false });
    await ctx.close();
  }

  // 2. 帯活動（答えだけ）
  await pg.click('#sample');
  await pg.selectOption('#oSec', '3'); await pg.selectOption('#oCount', '5');
  await pg.uncheck('#oFull');
  await pg.click('#openObi');
  await pg.waitForSelector('#obi:not(.hide)');
  assert.strictEqual(await pg.textContent('#obProg'), '1 / 5');
  assert.strictEqual((await pg.textContent('#obCard .a')).trim(), '');
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: SH + '/tango_obi_1440.png' });
  await pg.waitForTimeout(2500);
  assert.notStrictEqual((await pg.textContent('#obCard .a')).trim(), '', '時間で答えが出る');
  await pg.screenshot({ path: SH + '/tango_obi_ans_1440.png' });
  await pg.waitForTimeout(2200);
  assert.strictEqual(await pg.textContent('#obProg'), '2 / 5', '自動で次へ');
  await pg.keyboard.press('Space');
  assert(await pg.isVisible('#obCard .paused'));
  const p1 = await pg.textContent('#obCd'); await pg.waitForTimeout(1500);
  assert.strictEqual(await pg.textContent('#obCd'), p1, '止めると数字が止まる');
  await pg.keyboard.press('Space');
  await pg.keyboard.press('ArrowRight'); assert.strictEqual(await pg.textContent('#obProg'), '3 / 5');
  await pg.keyboard.press('ArrowLeft'); assert.strictEqual(await pg.textContent('#obProg'), '2 / 5');
  for (let i = 0; i < 4; i++) await pg.keyboard.press('ArrowRight');
  assert(/おわり/.test(await pg.textContent('#obCard')));
  assert.deepStrictEqual(await pg.$$eval('#obNav button', b => b.map(x => x.textContent)), ['もう一度（並びを変えて）']);
  await pg.click('#obNav button'); assert.strictEqual(await pg.textContent('#obProg'), '1 / 5');
  await pg.keyboard.press('Escape');
  assert(await pg.isHidden('#obi'));
  // 4択
  await pg.selectOption('#oType', 'quiz');
  await pg.click('#openObi');
  assert.strictEqual(await pg.$$eval('#obCard .opts div', d => d.length), 4);
  await pg.waitForTimeout(3300);
  assert.strictEqual(await pg.$$eval('#obCard .opts .right', d => d.length), 1, '正解が光る');
  await pg.screenshot({ path: SH + '/tango_obi_quiz_1440.png' });
  await pg.keyboard.press('Escape');
  // チーム対戦
  await pg.selectOption('#oType', 'team'); await pg.selectOption('#oTeams', '3');
  assert(await pg.isHidden('#tn3'));
  await pg.fill('#tn0', '1班');
  await pg.click('#openObi');
  await pg.waitForTimeout(3300);
  assert.strictEqual(await pg.$$eval('#obScore button', b => b.length), 4, '3チーム＋正解なし');
  await pg.keyboard.press('1'); await pg.keyboard.press('3');
  await pg.waitForTimeout(350);
  const pts = () => pg.$$eval('#obScore .pt', e => e.map(x => x.textContent).join(','));
  assert.strictEqual(await pts(), '1,0,1');
  await pg.screenshot({ path: SH + '/tango_team_1440.png' });
  await pg.keyboard.press('ArrowLeft'); /* 今の問題の点を取り消す */
  assert.strictEqual(await pts(), '0,0,0');
  await pg.keyboard.press('1');
  await pg.waitForTimeout(1900);
  assert.strictEqual(await pg.textContent('#obProg'), '2 / 5', '押してから少しして次へ');
  await pg.keyboard.press('2'); await pg.keyboard.press('0'); /* 2問目：Bを押してから正解なし（Bの点は残る） */
  assert.strictEqual(await pg.textContent('#obProg'), '3 / 5');
  await pg.keyboard.press('ArrowLeft'); /* 2問目にもどって点を取り消す */
  assert.strictEqual(await pg.textContent('#obProg'), '2 / 5');
  assert.strictEqual(await pts(), '1,0,0');
  await pg.click('#obScore button[data-team="1"]');
  await pg.click('#obScore button[data-team="-1"]');
  for (let i = 0; i < 3; i++) { await pg.keyboard.press('3'); await pg.keyboard.press('0'); }
  assert(/結果発表/.test(await pg.textContent('#obCard')));
  await pg.waitForTimeout(2300);
  const rank = await pg.textContent('#obCard .rank');
  assert(/1位\s*C\s*3点/.test(rank) && /2位\s*1班\s*1点/.test(rank) && /2位\s*B\s*1点/.test(rank), rank);
  await pg.screenshot({ path: SH + '/tango_team_end_1440.png' });
  await pg.keyboard.press('Escape');

  // 3. 生徒用のファイル
  await pg.click('#sample');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#makeStu')]);
  const stuPath = TMP + '/' + dl.suggestedFilename();
  await dl.saveAs(stuPath);
  assert.strictEqual(dl.suggestedFilename(), 'ワードラッシュ_生徒用.html');
  const stuHtml = fs.readFileSync(stuPath, 'utf8');
  assert(/<div id="preset" hidden data-p=/.test(stuHtml));
  await pg.screenshot({ path: SH + '/tango_1440.png', fullPage: true });
  await pg.context().close();

  for (const vp of [{ width: 375, height: 800 }, { width: 1024, height: 768 }]) {
    const sp = await open(stuPath, vp);
    assert(await sp.evaluate(() => document.body.classList.contains('student')));
    assert(await sp.isHidden('#s1')); assert(await sp.isHidden('#s2')); assert(await sp.isHidden('#s4'));
    assert(/24語/.test(await sp.textContent('#stuInfo')));
    const ow = await sp.evaluate(() => document.documentElement.scrollWidth);
    assert(ow <= vp.width, 'よこにはみ出さない ' + ow);
    await sp.screenshot({ path: SH + '/tango_student_' + vp.width + '.png', fullPage: true });
    
    await sp.click('#openQuiz');
    const pairs = await sp.evaluate(() => { const m = {}; document.getElementById('src').value.split('\n').forEach(l => { const [a, b] = l.split('\t'); m[a] = b; m[b] = a; }); return m; });
    for (let i = 0; i < 24; i++) {
      const q = (await sp.textContent('#stCard .big')).trim();
      const texts = await sp.$$eval('#stCard [data-pick]', b => b.map(x => x.textContent.replace(/^\d/, '')));
      let k = texts.indexOf(pairs[q]);
      if (i >= 20) k = (k + 1) % texts.length; /* 最後の4問は、わざとまちがえる */
      await sp.click('#stCard [data-pick="' + k + '"]');
      if (i === 4) {
        assert(/5連続/.test(await sp.textContent('#stCard .fb')), 'コンボが出る');
        await sp.waitForTimeout(450);
        await sp.screenshot({ path: SH + '/tango_student_combo_' + vp.width + '.png' });
      }
      await sp.click('#stNav [data-act="go"]');
    }
    assert(/24問中 20問 正解/.test(await sp.textContent('#stCard')));
    assert.strictEqual(await sp.$$eval('#stCard .stars span.on', s => s.length), 2, '★2つ');
    await sp.waitForTimeout(1300);
    assert(/24問中 \d+問 正解/.test(await sp.textContent('#stCard')));
    await sp.screenshot({ path: SH + '/tango_student_end_' + vp.width + '.png' });
    // レベルの一覧にかえる
    await sp.click('#stClose');
    await sp.selectOption('#stuList', 'cefrj-a1');
    assert(/20語/.test(await sp.textContent('#stuInfo')));
    assert(/CEFR-J/.test(await sp.textContent('#stuSrc')));
    await sp.context().close();
  }
  // 動きを減らす設定：紙ふぶきを出さない
  {
    const ctx = await br.newContext({ reducedMotion: 'reduce' });
    const rp = await ctx.newPage();
    await rp.goto('file://' + stuPath);
    await rp.click('#openQuiz');
    for (let k = 0; k < 4; k++) await rp.click('#stCard [data-pick="' + k + '"]').catch(() => {});
    assert.strictEqual(await rp.$$eval('#fx i', e => e.length), 0, '紙ふぶきなし');
    await ctx.close();
  }
  // 4. 古いブラウザ（DecompressionStream なし）
  pg = await open(APP + '/index.html', { width: 375, height: 800 }, () => { delete window.DecompressionStream; });
  await pg.setInputFiles('#file', APP + '/samples/sample_tango.xlsx');
  assert(/CSV/.test(await pg.textContent('#impMsg')));
  await pg.setInputFiles('#file', APP + '/samples/sample_tango_utf8.csv');
  await pg.click('#impGo');
  assert(/4語/.test(await pg.textContent('#impMsg')));
  let ow = await pg.evaluate(() => document.documentElement.scrollWidth);
  assert(ow <= 375, 'はみ出し ' + ow);
  await pg.screenshot({ path: SH + '/tango_375.png', fullPage: true });
  await pg.selectOption('#oType', 'team');
  await pg.uncheck('#oFull');
  await pg.click('#openObi'); await pg.waitForTimeout(3400);
  await pg.screenshot({ path: SH + '/tango_team_375.png' });
  await pg.context().close();

  console.log(log.length ? log.join('\n') : 'ログ：エラー・外への通信 なし');
  await br.close();
  console.log('E2E OK');
})().catch(e => { console.error(e); process.exit(1); });
