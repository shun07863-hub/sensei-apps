/* 画面の動き。入れた単語は、どこにも送らない */
(function () {
  'use strict';
  /* 生徒用のファイルを作るため、開いたときのページをそのまま覚えておく（外には送らない） */
  var PRISTINE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  var T = window.Tango;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'tango.v1';
  var SAMPLE = [
    'apple, りんご', 'book, 本', 'desk, 机', 'dog, 犬', 'cat, ねこ', 'school, 学校',
    'teacher, 先生', 'friend, 友だち', 'family, 家族', 'morning, 朝', 'night, 夜', 'water, 水',
    'music, 音楽', 'river, 川', 'mountain, 山', 'library, 図書館', 'breakfast, 朝ごはん', 'every day, 毎日',
    'get up, 起きる', 'play, （スポーツを）する', 'like, 〜が好きだ', 'study, 勉強する', 'usually, ふだんは', 'beautiful, 美しい'
  ].join('\n');

  var PRE = null; /* 生徒用のファイルに入っている一覧 */
  try { var pe = document.getElementById('preset'); if (pe) PRE = JSON.parse(pe.getAttribute('data-p')); } catch (e) { PRE = null; }
  var items = [];
  var fromLevel = null; /* レベルの一覧から選んだときの出典 */
  var allItems = []; /* 一覧の全部。items は、そこから「範囲をしぼる」で残った語 */
  var nar = { from: '', to: '', pos: [], off: [] }; /* pos が空のときは品詞でしぼらない */
  var seed = (Date.now() % 100000) + 1;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function labA() { return $('labA').value.trim() || '左'; }
  function labB() { return $('labB').value.trim() || '右'; }

  /* 保存は「この端末に一覧を残す」を選んだときだけ */
  function save() {
    if (PRE) return;
    try {
      if ($('keep').checked) localStorage.setItem(KEY, JSON.stringify({ text: $('src').value, labA: $('labA').value, labB: $('labB').value, fromLevel: fromLevel, nar: nar }));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s) { $('src').value = s.text || ''; $('labA').value = s.labA || '英語'; $('labB').value = s.labB || '日本語'; $('keep').checked = true; fromLevel = s.fromLevel || null; if (s.nar) nar = s.nar; }
    } catch (e) {}
  }

  function updateLabels() {
    var a = esc(labA()), b = esc(labB());
    ['dir', 'sDir', 'oDir'].forEach(function (id) {
      var o = $(id).options; o[0].innerHTML = a + '→' + b; o[1].innerHTML = b + '→' + a;
    });
  }

  function update() {
    var r = T.parse($('src').value);
    allItems = r.items;
    if (fromLevel) allItems.forEach(function (it) { it.pos = POSMAP[it.a] || ''; });
    var nr = T.narrow(allItems, { from: nar.from, to: nar.to, pos: nar.pos, off: nar.off });
    items = nr.items;
    renderNarrow(nr.shown);
    var msg = allItems.length ? allItems.length + '語を読みこみました。' + (items.length < allItems.length ? 'そのうち ' + items.length + '語を使います（範囲をしぼっています）。' : '') : 'まだ単語がありません。';
    if (r.skipped.length) msg += '　読めなかった行：' + r.skipped.slice(0, 8).join('・') + '行目' + (r.skipped.length > 8 ? 'ほか' : '') + '（区切りを入れてください）';
    $('parsed').textContent = msg;
    var has = items.length > 0;
    ['print', 'reshuffle', 'openCards', 'openObi', 'makeStu'].forEach(function (id) { $(id).disabled = !has; });
    $('openQuiz').disabled = items.length < 2;
    $('msgStage').textContent = has && T.uniqueCount(items, 'a') < 4 ? '単語が4つより少ないので、4択クイズの選択肢は少なくなります。' : '';
    if (items.length === 1) $('msgStage').textContent = '4択クイズは、単語が2つ以上いります。';
    renderTests();
    var zero = allItems.length > 0 && !items.length;
    var why = '範囲をしぼった結果、0語になっています。「範囲をしぼる」で使う語を選んでください。';
    $('nMsg').textContent = zero ? why : '';
    $('msgObi').textContent = zero ? why : '';
    if (zero) { $('msgStage').textContent = why; $('msgTest').textContent = why; }
    save();
  }

  /* ===== 範囲をしぼる（選んだ範囲は外に送らない） ===== */
  var POSMAP = {};
  LEVELS.forEach(function (L) { L.items.forEach(function (it) { if (!POSMAP[it.w]) POSMAP[it.w] = it.pos; }); });
  function resetNarrow() {
    nar = { from: '', to: '', pos: [], off: [] };
    $('nFrom').value = ''; $('nTo').value = '';
    Array.prototype.forEach.call(document.querySelectorAll('.npos'), function (c) { c.checked = true; });
  }
  function renderNarrow(shown) {
    var hasPos = allItems.length > 0 && allItems.every(function (it) { return it.pos; });
    $('nPosBox').classList.toggle('hide', !hasPos);
    if ($('nFrom').value !== String(nar.from || '')) $('nFrom').value = nar.from || '';
    if ($('nTo').value !== String(nar.to || '')) $('nTo').value = nar.to || '';
    $('nFrom').max = $('nTo').max = Math.max(1, allItems.length);
    Array.prototype.forEach.call(document.querySelectorAll('.npos'), function (c) { c.checked = !nar.pos.length || nar.pos.indexOf(c.value) >= 0; });
    var c = $('nCount');
    c.textContent = allItems.length ? allItems.length + '語中 ' + items.length + '語' : 'まだ単語がありません';
    c.classList.toggle('zero', allItems.length > 0 && !items.length);
    var h = '';
    shown.forEach(function (x) {
      h += '<label class="' + (x.on ? '' : 'off') + '"><input type="checkbox" data-key="' + esc(x.key) + '"' + (x.on ? ' checked' : '') + '><span class="nn">' + x.no + '</span><span class="na">' + esc(x.a) + '</span><span class="nb">' + esc(x.b) + '</span></label>';
    });
    $('nList').innerHTML = h || '<p class="muted" style="padding:8px">番号・品詞の条件に合う語がありません。</p>';
  }
  function readNarrow() {
    var f = parseInt($('nFrom').value, 10), t = parseInt($('nTo').value, 10);
    nar.from = f > 0 ? f : ''; nar.to = t > 0 ? t : '';
    var pos = Array.prototype.filter.call(document.querySelectorAll('.npos'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    nar.pos = pos.length === 4 ? [] : (pos.length ? pos : ['none']);
    update();
  }
  function setVisible(on) {
    var keys = Array.prototype.map.call($('nList').querySelectorAll('input[data-key]'), function (i) { return i.getAttribute('data-key'); });
    var off = {}; nar.off.forEach(function (k) { off[k] = true; });
    keys.forEach(function (k) { if (on) delete off[k]; else off[k] = true; });
    nar.off = Object.keys(off);
    update();
  }

  /* 印刷用の紙 */
  function sheetHTML(list, tag, isKey, page, pages, total) {
    var o = opts();
    var h = '<div class="sheet' + (isKey ? ' key' : '') + '">';
    h += '<div class="top"><div class="ttl">' + esc(o.title) + (isKey ? '<small>答え</small>' : '') +
      (pages > 1 ? '<small>（' + page + '／' + pages + '）</small>' : '') + '</div>' + (tag ? '<div class="tag">' + tag + '</div>' : '') + '</div>';
    if (!isKey && (o.fName || o.fDate || o.fScore)) {
      h += '<div class="fields">' + (o.fDate ? '<span>日付　　月　　日</span>' : '') + (o.fName ? '<span class="name">名前</span>' : '') +
        (o.fScore ? '<span>点数　　　／' + total + '</span>' : '') + '</div>';
    }
    var rows = list.length > 12 ? Math.ceil(list.length / 2) : list.length;
    var avail = isKey || !(o.fName || o.fDate || o.fScore) ? 232 : 222;
    var rowh = Math.max(9.2, Math.min(16, avail / Math.max(rows, 1) - 2));
    h += '<ol class="' + (list.length > 12 ? 'cols' : '') + '" style="--rowh:' + rowh.toFixed(1) + 'mm">';
    list.forEach(function (it) {
      var hint = (!isKey && o.hint && T.isEnglish(it.ans)) ? '<span class="h">' + esc(T.hint(it.ans, o.hint)) + '</span>' : '';
      h += '<li><span class="n">' + it.no + '</span><span class="q">' + esc(it.q) + '</span><span class="a">' + (isKey ? esc(it.ans) : hint) + '</span></li>';
    });
    h += '</ol>';
    if (page === pages) h += '<div class="foot">作成：ワードラッシュ' + (fromLevel ? '<br>' + esc(fromLevel) : '') + '</div>';
    return h + '</div>';
  }

  function opts() {
    return {
      title: $('title').value.trim() || '単語テスト', dir: $('dir').value, count: Number($('count').value) || 0,
      hint: Number($('hint').value), ab2: $('ab2').checked, fName: $('fName').checked, fDate: $('fDate').checked,
      fScore: $('fScore').checked, key: $('key').checked
    };
  }

  function renderTests() {
    if (!items.length) { $('preview').innerHTML = ''; $('printArea').innerHTML = ''; return; }
    var o = opts();
    var t = T.makeTests(items, { dir: o.dir, count: o.count, seed: seed });
    var per = o.hint ? 36 : 50;
    var sets = o.ab2 ? [['A', t.A], ['B', t.B]] : [['', t.A]];
    var html = '';
    var pagesOf = function (list) {
      var out = [];
      for (var i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
      return out;
    };
    var numbered = sets.map(function (s) { return [s[0], s[1].map(function (it, i) { it.no = i + 1; return it; })]; });
    numbered.forEach(function (s) {
      var ps = pagesOf(s[1]);
      ps.forEach(function (p, i) { html += sheetHTML(p, s[0], false, i + 1, ps.length, s[1].length); });
    });
    if (o.key) numbered.forEach(function (s) {
      var ps = pagesOf(s[1]);
      ps.forEach(function (p, i) { html += sheetHTML(p, s[0], true, i + 1, ps.length, s[1].length); });
    });
    $('printArea').innerHTML = html;
    var pv = $('preview');
    pv.innerHTML = '';
    var tmp = document.createElement('div'); tmp.innerHTML = html;
    Array.prototype.slice.call(tmp.children).forEach(function (sh) {
      var box = document.createElement('div'); box.className = 'sheetbox'; box.appendChild(sh); pv.appendChild(box);
    });
    fit();
    $('msgTest').textContent = (o.ab2 ? 'A・Bの2種類' : '1種類') + '、' + t.A.length + '問のテストを作りました。' + (o.key ? '答えのページもつきます。' : '');
  }

  function fit() {
    var pv = $('preview'); if (!pv.firstChild) return;
    var w = pv.clientWidth - 20;
    if (w > 700) w = (w - 12) / 2; /* 広い画面では2枚ずつ並べる */
    Array.prototype.forEach.call(pv.querySelectorAll('.sheetbox'), function (box) {
      var sh = box.firstChild; sh.style.transform = '';
      var sw = sh.offsetWidth, shh = sh.offsetHeight;
      var s = Math.min(1, w / sw);
      sh.style.transform = 'scale(' + s + ')'; sh.style.transformOrigin = 'top left';
      box.style.width = (sw * s) + 'px'; box.style.height = (shh * s) + 'px';
    });
  }

  /* 授業で映す */
  var st = { mode: '', deck: [], pos: 0, shown: false, answered: false, score: 0, combo: 0, best: 0, opts: [], r: T.rng(seed), drawn: '' };

  /* ===== 動き（「動きを減らす」設定のときは出さない） ===== */
  var TEAMC = ['#e11d48', '#2563eb', '#15803d', '#f59e0b'];
  function calm() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function confetti(n, colors) {
    if (calm()) return;
    var fx = $('fx'), made = [], cs = colors || ['#a3e635', '#22d3ee', '#f472b6', '#fbbf24', '#a78bfa', '#ffffff'];
    for (var i = 0; i < n; i++) {
      var e = document.createElement('i');
      e.style.left = (Math.random() * 100) + 'vw';
      e.style.background = cs[i % cs.length];
      e.style.setProperty('--x', ((Math.random() - .5) * 40) + 'vw');
      e.style.setProperty('--r', ((Math.random() - .5) * 1440) + 'deg');
      e.style.setProperty('--t', (1.2 + Math.random() * 1.1) + 's');
      e.style.setProperty('--dl', (Math.random() * .35) + 's');
      if (i % 3 === 0) { e.style.width = '10px'; e.style.height = '10px'; e.style.borderRadius = '50%'; }
      fx.appendChild(e); made.push(e);
    }
    setTimeout(function () { made.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); }); }, 3200);
  }
  function stars(rate) { return rate >= 0.9 ? 3 : rate >= 0.7 ? 2 : rate >= 0.4 ? 1 : 0; }
  var PRAISE = ['もう1回やってみよう！', 'いい調子！', 'よくできた！', 'パーフェクト級！'];
  function starsHTML(k) { var h = '<div class="stars" role="img" aria-label="星 ' + k + ' / 3">'; for (var i = 0; i < 3; i++) h += '<span class="' + (i < k ? 'on' : '') + '">★</span>'; return h + '</div>'; }
  var voice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    var vs = window.speechSynthesis.getVoices() || [];
    /* 端末の中だけで動く声（localService）だけを使う。外に送る声は使わない */
    var en = vs.filter(function (v) { return v.localService && /^en/i.test(v.lang); });
    voice = en.filter(function (v) { return /en[-_]US/i.test(v.lang); })[0] || en[0] || null;
  }
  if ('speechSynthesis' in window) {
    pickVoice();
    if (window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', pickVoice);
  }

  function makeDeck() {
    var d = $('sDir').value;
    st.deck = T.shuffle(items.map(function (_, i) {
      return { idx: i, dir: d === 'mix' ? (st.r() < 0.5 ? 'ab' : 'ba') : d };
    }), st.r);
    st.pos = 0; st.shown = false; st.answered = false; st.score = 0; st.combo = 0; st.best = 0; st.drawn = '';
  }
  function cur() { var c = st.deck[st.pos]; var it = items[c.idx]; return { q: c.dir === 'ab' ? it.a : it.b, ans: c.dir === 'ab' ? it.b : it.a, field: c.dir === 'ab' ? 'b' : 'a', idx: c.idx }; }

  function openStage(mode) {
    st.mode = mode; st.r = T.rng(seed + 7);
    makeDeck();
    $('stage').classList.remove('hide');
    document.body.style.overflow = 'hidden';
    var el = $('stage');
    $('stFull').classList.toggle('hide', !(el.requestFullscreen || el.webkitRequestFullscreen));
    draw();
    el.focus();
  }
  function closeStage() {
    $('stage').classList.add('hide'); document.body.style.overflow = '';
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function speakText() {
    if (st.pos >= st.deck.length) return '';
    var c = cur();
    if (T.isEnglish(c.q)) return c.q;
    if ((st.shown || st.answered) && T.isEnglish(c.ans)) return c.ans;
    return '';
  }
  function updateSpeak() { var on = !!(voice && speakText()); $('stSpeak').classList.toggle('hide', !on); $('stVoiceHelp').classList.toggle('hide', !voice); }
  var stNoteTimer = 0;
  function stShowNote(on) {
    clearTimeout(stNoteTimer);
    $('stNote').classList.toggle('hide', !on);
    $('stVoiceHelp').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) stNoteTimer = setTimeout(function () { stShowNote(false); }, 8000);
  }
  function speak() {
    var t = speakText(); if (!voice || !t) return;
    ttsSay(t);
  }

  function draw() {
    var card = $('stCard'), nav = $('stNav');
    if (st.pos >= st.deck.length) {
      $('stProg').textContent = '';
      if (st.mode === 'quiz') {
        var k = stars(st.score / st.deck.length);
        card.innerHTML = starsHTML(k) + '<div class="praise reveal">' + PRAISE[k] + '</div>' +
          '<div class="score-line">' + st.deck.length + '問中 ' + st.score + '問 正解</div>' +
          (st.best >= 2 ? '<div class="tip">さいこう ' + st.best + '問 連続正解</div>' : '') + '<div class="tip">記録は残りません</div>';
        if (k >= 2) setTimeout(function () { confetti(k === 3 ? 140 : 70); }, 600);
      } else card.innerHTML = '<div class="big enter">おわり</div><div class="tip">' + st.deck.length + '枚 見ました。記録は残りません</div>';
      nav.innerHTML = '<button class="main" data-act="restart">もう一度</button><button data-act="close">閉じる</button>';
      st.drawn = 'end';
      updateSpeak(); return;
    }
    var c = cur(), key = st.mode + st.pos, fresh = st.drawn !== key, freshAns = st.drawn !== key + 'a';
    $('stProg').textContent = (st.pos + 1) + ' / ' + st.deck.length + (st.mode === 'quiz' ? '　正解 ' + st.score : '');
    if (st.mode === 'cards') {
      card.innerHTML = '<div class="big' + (fresh && !st.shown ? ' enter' : '') + '">' + esc(c.q) + '</div><div class="ans' + (st.shown && freshAns ? ' reveal' : '') + '">' + (st.shown ? esc(c.ans) : '') + '</div>' +
        '<div class="tip">' + (st.shown ? 'タップ・スペースで次へ' : 'タップ・スペースで答え') + '</div>';
      nav.innerHTML = '<button data-act="prev"' + (st.pos ? '' : ' disabled') + '>← 前へ</button>' +
        '<button class="main" data-act="go">' + (st.shown ? '次へ →' : '答えを見る') + '</button>';
      st.drawn = st.shown ? key + 'a' : key;
    } else {
      if (!st.answered) st.opts = T.choices(items, c.idx, c.field, st.r, 4);
      var h = '<div class="big' + (fresh ? ' enter' : '') + '">' + esc(c.q) + '</div><div class="opts" role="group" aria-label="選択肢">';
      st.opts.forEach(function (o, i) {
        var cls = '';
        if (st.answered) { if (o === c.ans) cls = 'right'; else if (i === st.picked) cls = 'wrong'; }
        h += '<button class="' + cls + '" data-pick="' + i + '"' + (st.answered ? ' disabled' : '') + '><span class="k">' + (cls === 'right' ? '⭕' : cls === 'wrong' ? '✕' : (i + 1)) + '</span>' + esc(o) + '</button>';
      });
      var ok = st.answered && st.opts[st.picked] === c.ans;
      h += '</div><div class="fb ' + (st.answered ? (ok ? 'good' : 'bad') : '') + '" aria-live="polite">' + (st.answered ? (ok ? '⭕ 正解！' + (st.combo >= 2 ? ' <span class="combo">' + st.combo + '連続！</span>' : '') : '✕ 正解は「' + esc(c.ans) + '」') : '') + '</div>';
      card.innerHTML = h;
      nav.innerHTML = st.answered ? '<button class="main" data-act="go">次へ →</button>' : '';
      st.drawn = key;
    }
    updateSpeak();
  }

  function go() {
    if (st.pos >= st.deck.length) return;
    if (st.mode === 'cards') {
      if (!st.shown) st.shown = true; else { st.pos++; st.shown = false; }
    } else {
      if (!st.answered) return;
      st.pos++; st.answered = false;
    }
    draw();
  }
  function pick(i) {
    if (st.mode !== 'quiz' || st.answered || st.pos >= st.deck.length || i >= st.opts.length) return;
    st.picked = i; st.answered = true;
    if (st.opts[i] === cur().ans) {
      st.score++; st.combo++; if (st.combo > st.best) st.best = st.combo;
      confetti(st.combo >= 5 ? 28 : 14);
    } else st.combo = 0;
    draw();
  }

  /* レベルで選ぶ */
  function levelById(id) { for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i]; return null; }
  function initLevels() {
    LEVELS.forEach(function (L) {
      var o = document.createElement('option'); o.value = L.id;
      o.textContent = L.label + (L.status === 'draft' ? '（下書き）' : '');
      $('level').appendChild(o);
    });
    $('srcNote').textContent = LEVELS.map(function (L) { return L.source; }).filter(function (x, i, arr) { return arr.indexOf(x) === i; }).join(' ');
  }
  function showLevel() {
    var L = levelById($('level').value);
    $('levelBox').classList.toggle('hide', !L);
    if (L) $('levelNote').textContent = L.items.length + '語から選びます。' + (L.status === 'draft' ? '日本語の意味は、まだ確かめている途中の下書きです。' : '');
  }
  function pickLevel() {
    var L = levelById($('level').value); if (!L) return;
    var pos = Array.prototype.filter.call(document.querySelectorAll('.lpos'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    if (!pos.length) { $('lmsg').textContent = '品詞を1つ以上選んでください。'; return; }
    var list = T.pickWords(L.items, { pos: pos, count: Number($('lcount').value), seed: Date.now() % 1000000 + 1 });
    $('src').value = list.map(function (it) { return it.w + ', ' + it.m; }).join('\n');
    $('labA').value = '英語'; $('labB').value = '日本語';
    fromLevel = L.source; resetNarrow();
    $('lmsg').textContent = list.length + '語を入れました。下の一覧は、自由に直せます。';
    updateLabels(); update();
  }

  function allLevel() {
    var L = levelById($('level').value); if (!L) return;
    var pos = Array.prototype.filter.call(document.querySelectorAll('.lpos'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    if (!pos.length) { $('lmsg').textContent = '品詞を1つ以上選んでください。'; return; }
    var list = L.items.filter(function (it) { return pos.indexOf(it.pos) >= 0; });
    $('src').value = list.map(function (it) { return it.w + ', ' + it.m; }).join('\n');
    $('labA').value = '英語'; $('labB').value = '日本語';
    fromLevel = L.source; resetNarrow();
    $('lmsg').textContent = list.length + '語を番号順に入れました。「範囲をしぼる」で、使う番号を選べます。';
    updateLabels(); update();
  }

  /* ===== ファイルの読み込み（ファイルは外に送らない） ===== */
  var imp = { sheets: [], si: 0 };
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function impRows() { return (imp.sheets[imp.si] || { rows: [] }).rows; }
  function impFill() {
    var rows = impRows(), n = Math.max(2, T.maxCols(rows));
    var first = rows.filter(function (r) { return r.cells.some(function (c) { return String(c).trim(); }); });
    var sample = first[$('impHead').checked ? 1 : 0] || first[0] || { cells: [] };
    ['impA', 'impB'].forEach(function (id, k) {
      var sel = $(id), keep = sel.value;
      sel.innerHTML = '';
      for (var i = 0; i < n; i++) {
        var o = document.createElement('option'); o.value = i;
        var v = String(sample.cells[i] || '').slice(0, 16);
        o.textContent = colName(i) + '列' + (v ? '（' + v + '）' : '');
        sel.appendChild(o);
      }
      sel.value = keep !== '' && Number(keep) < n ? keep : String(k);
    });
    impView();
  }
  function impView() {
    var rows = impRows().slice(0, 4), a = Number($('impA').value), b = Number($('impB').value);
    var h = '<table><tr><th style="width:4em">行</th><th>左（' + esc(colName(a)) + '列）</th><th>右（' + esc(colName(b)) + '列）</th></tr>';
    rows.forEach(function (r, k) {
      var skip = k === 0 && $('impHead').checked;
      h += '<tr' + (skip ? ' style="opacity:.5;text-decoration:line-through"' : '') + '><td>' + r.n + '</td><td>' + esc(r.cells[a] || '') + '</td><td>' + esc(r.cells[b] || '') + '</td></tr>';
    });
    $('impView').innerHTML = h + '</table>';
  }
  function impShow(sheets, name) {
    imp.sheets = sheets.filter(function (s) { return s.rows.length; });
    if (!imp.sheets.length) { $('impMsg').textContent = '「' + name + '」に、読める行がありませんでした。'; $('imp').classList.add('hide'); return; }
    imp.si = 0;
    var sel = $('impSheet'); sel.innerHTML = '';
    imp.sheets.forEach(function (s, i) { var o = document.createElement('option'); o.value = i; o.textContent = s.name; sel.appendChild(o); });
    $('impSheetBox').classList.toggle('hide', imp.sheets.length < 2);
    $('impA').value = ''; $('impB').value = '';
    $('impHead').checked = T.looksHeader(impRows()[0], 0, 1);
    impFill();
    $('imp').classList.remove('hide');
    $('impMsg').textContent = '「' + name + '」を開きました。列を選んで「一覧に入れる」を押してください。' + (imp.sheets.length > 1 ? 'シートが' + imp.sheets.length + 'つあります。' : '');
  }
  function impGo() {
    var a = Number($('impA').value), b = Number($('impB').value), rows = impRows();
    if (a === b) { $('impMsg').textContent = '左と右に、ちがう列を選んでください。'; return; }
    var r = T.rowsToItems(rows, a, b, $('impHead').checked);
    if (!r.items.length) { $('impMsg').textContent = 'この列には、単語の組がありませんでした。列を選びなおしてください。'; return; }
    if ($('impHead').checked && rows[0]) {
      var ha = String(rows[0].cells[a] || '').trim(), hb = String(rows[0].cells[b] || '').trim();
      if (ha && hb && ha.length <= 10 && hb.length <= 10) { $('labA').value = ha; $('labB').value = hb; }
    }
    $('src').value = r.items.map(function (it) { return it.a.replace(/\t/g, ' ') + '\t' + it.b.replace(/\t/g, ' '); }).join('\n');
    fromLevel = null; resetNarrow();
    $('imp').classList.add('hide');
    $('impMsg').textContent = r.items.length + '語を一覧に入れました。下の一覧で直せます。' +
      (r.skipped.length ? '読めなかった行（片方が空）：' + r.skipped.slice(0, 10).join('・') + '行目' + (r.skipped.length > 10 ? 'ほか' + (r.skipped.length - 10) + '行' : '') : '');
    updateLabels(); update();
  }
  function readFile(f) {
    if (!f) return;
    var name = f.name || 'ファイル', ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1];
    ext = ext ? ext.toLowerCase() : '';
    $('imp').classList.add('hide');
    if (f.size > 5 * 1024 * 1024) { $('impMsg').textContent = 'ファイルが大きすぎます（5MBまで）。'; return; }
    if (ext === 'xls') { $('impMsg').textContent = '古い形の Excel（.xls）は読めません。Excel で「.xlsx」か「CSV UTF-8」で保存しなおしてください。'; return; }
    if (['xlsx', 'csv', 'tsv', 'txt'].indexOf(ext) < 0) { $('impMsg').textContent = '読めるのは .xlsx・.csv・.tsv・.txt です。'; return; }
    if (ext === 'xlsx' && !T.canReadXlsx()) { $('impMsg').textContent = 'このブラウザでは Excel のファイルを直接読めません。Excel で「CSV」で保存して読み込んでください。'; return; }
    $('impMsg').textContent = '読んでいます…';
    var rd = new FileReader();
    rd.onerror = function () { $('impMsg').textContent = 'ファイルを開けませんでした。'; };
    rd.onload = function () {
      var buf = rd.result;
      if (ext === 'xlsx') {
        T.readXlsx(buf).then(function (sh) { impShow(sh, name); }, function () {
          $('impMsg').textContent = 'この Excel のファイルは読めませんでした。Excel で「CSV」で保存して読み込んでください。';
        });
        return;
      }
      var text = T.decodeText(buf);
      if (ext === 'txt' && text.indexOf('\t') < 0) { /* ふつうの文：そのまま一覧に入れる */
        $('src').value = text.replace(/\r\n?/g, '\n').trim(); fromLevel = null; resetNarrow();
        $('impMsg').textContent = '「' + name + '」を一覧に入れました。'; update(); return;
      }
      impShow([{ name: name, rows: T.parseDelimited(text, ext === 'csv' ? ',' : '\t') }], name);
    };
    rd.readAsArrayBuffer(f);
  }

  /* ===== 帯活動 ===== */
  var ob = { deck: [], pos: 0, phase: 'ask', left: 0, total: 0, paused: false, timer: 0, last: 0, type: 'card', sec: 5, teams: [], hist: [], opts: [], r: T.rng(seed + 11), bump: -1, drawn: '' };
  function obCur() { var c = ob.deck[ob.pos], it = items[c.idx]; return { q: c.dir === 'ab' ? it.a : it.b, ans: c.dir === 'ab' ? it.b : it.a, field: c.dir === 'ab' ? 'b' : 'a', idx: c.idx }; }
  /* 読み上げ（iPhone・iPad で止まりやすいところをまとめて守る） */
  var ttsKeep = [];
  function freshVoice() {
    var vs = window.speechSynthesis.getVoices() || [];
    for (var i = 0; i < vs.length; i++) if (voice && vs[i].name === voice.name && vs[i].lang === voice.lang) return vs[i];
    return null;
  }
  function makeUtter(t, vol) {
    var u = new SpeechSynthesisUtterance(t), v = freshVoice();
    if (v) u.voice = v;
    u.lang = (voice && voice.lang) || 'en-US'; u.rate = 0.9;
    if (vol != null) u.volume = vol;
    /* 話し終わるまで参照を持っておく（途中で消えて無音になるのを防ぐ） */
    ttsKeep.push(u); if (ttsKeep.length > 6) ttsKeep.shift();
    return u;
  }
  function ttsSay(t, vol) {
    try { var ss = window.speechSynthesis; ss.cancel(); ss.resume(); ss.speak(makeUtter(t, vol)); } catch (e) {}
  }
  function obSay(t) {
    if (!($('oSpeak').checked && voice && T.isEnglish(t))) return;
    var ss = window.speechSynthesis;
    if (ss.speaking || ss.pending) ss.cancel();
    var u = makeUtter(t);
    setTimeout(function () { try { ss.resume(); ss.speak(u); } catch (e) {} }, 60);
  }
  function obShowNote(on) {
    clearTimeout(ob.noteTimer);
    $('obNote').classList.toggle('hide', !on);
    $('obVoiceHelp').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) ob.noteTimer = setTimeout(function () { obShowNote(false); }, 8000);
  }
  /* スタートを押した時に、止まった読み上げを元に戻し、一度話させておく（iPhone・iPad 対策） */
  function obUnlockVoice() {
    if (!$('oSpeak').checked || !voice) return;
    ttsSay(' ', 0);
  }
  /* ほかのアプリや設定に切りかえて戻ってくると、読み上げが止まったままになる端末があるため、戻った時に元に戻す */
  document.addEventListener('visibilitychange', function () {
    if (!('speechSynthesis' in window)) return;
    try { if (document.hidden) window.speechSynthesis.cancel(); else window.speechSynthesis.resume(); } catch (e) {}
  });
  function obAsk() {
    ob.phase = 'ask'; ob.total = ob.left = ob.sec * 1000;
    if (ob.pos < ob.deck.length) {
      var c = obCur();
      if (ob.type === 'quiz') ob.opts = T.choices(items, c.idx, c.field, ob.r, 4);
      obDraw(); obSay(c.q);
    } else obEnd();
  }
  function obReveal() {
    var c = obCur();
    if (ob.type === 'team') { ob.phase = 'judge'; ob.left = 0; ob.total = 0; }
    else { ob.phase = 'show'; ob.total = ob.left = T.showMs(ob.sec); }
    obDraw(); obSay(c.ans);
  }
  function obNext() { ob.pos++; obAsk(); }
  function obEnd() { ob.phase = 'end'; ob.pos = ob.deck.length; obDraw(); }
  function obTick() {
    var now = performance.now(), dt = now - ob.last; ob.last = now;
    if (ob.paused || !ob.total || ob.phase === 'end') return;
    ob.left -= dt;
    if (ob.left <= 0) {
      if (ob.phase === 'ask') obReveal();
      else if (ob.phase === 'show' || ob.phase === 'judge') obNext();
      return;
    }
    var cd = $('obCd'), bar = $('obBar');
    if (cd && ob.phase === 'ask') {
      var nsec = String(Math.ceil(ob.left / 1000));
      if (cd.textContent !== nsec) {
        cd.textContent = nsec; cd.classList.toggle('hot', Number(nsec) <= 2);
        cd.classList.remove('tick'); void cd.offsetWidth; cd.classList.add('tick');
      }
    }
    if (bar) bar.style.width = (100 * ob.left / ob.total).toFixed(1) + '%';
  }
  function obScoreHTML(judge) {
    if (ob.type !== 'team') return '';
    var got = ob.hist[ob.pos] || [];
    var h = ob.teams.map(function (t, i) {
      var inner = '<span class="tn">' + esc(t.name) + '</span><span class="pt">' + t.pt + '</span>';
      var cls = (got.indexOf(i) >= 0 ? 'got' : '') + (ob.bump === i ? ' bump' : '');
      return judge ? '<button data-team="' + i + '" class="' + cls + '" aria-label="' + esc(t.name) + 'に1点（' + (i + 1) + 'キー）">' + inner + '</button>'
        : '<div class="' + cls + '">' + inner + '</div>';
    }).join('');
    if (judge) h += '<button class="none" data-team="-1">正解なし（0）</button>';
    return h;
  }
  function obDraw() {
    var card = $('obCard'), done = ob.phase === 'end';
    $('obProg').textContent = done ? '' : (ob.pos + 1) + ' / ' + ob.deck.length;
    if (done) {
      var h = '';
      if (ob.type === 'team') {
        var rk = T.rankTeams(ob.teams), n = rk.length;
        h += '<div class="praise reveal">結果発表</div><div class="rank">' + rk.map(function (t, k) {
          var d = 'style="--d:' + ((n - 1 - k) * 0.55 + 0.3).toFixed(2) + 's"';
          var chip = 'style="--d:' + ((n - 1 - k) * 0.55 + 0.3).toFixed(2) + 's;--c:' + TEAMC[t.i] + ';--fc:' + (t.i === 3 ? '#111' : '#fff') + '"';
          return '<div class="' + (t.place === 1 ? 'p1' : '') + '"><span ' + d + '>' + t.place + '位</span><span class="tchip" ' + chip + '>' + esc(t.name) + '</span><span ' + d + '>' + t.pt + '点</span></div>';
        }).join('') + '</div>';
        var top = rk.filter(function (t) { return t.place === 1; }).map(function (t) { return TEAMC[t.i]; });
        setTimeout(function () { if (ob.phase === 'end') confetti(160, top.concat(['#ffffff', '#fbbf24'])); }, ((n - 1) * 550 + 700));
      } else {
        h += '<div class="q enter">おわり</div><div class="praise reveal">' + ob.deck.length + '問 やりきった！</div>';
        setTimeout(function () { if (ob.phase === 'end') confetti(80); }, 300);
      }
      card.innerHTML = h + '<div class="tip">記録は残りません</div>';
      $('obScore').innerHTML = '';
      $('obNav').innerHTML = '<button class="main" data-ob="again">もう一度（並びを変えて）</button>';
      ob.drawn = 'end';
      return;
    }
    var c = obCur(), open = ob.phase !== 'ask', fresh = ob.drawn !== ob.pos + 'q' && ob.drawn !== ob.pos + 'a', freshAns = open && ob.drawn !== ob.pos + 'a';
    var h2 = '<div class="q' + (fresh ? ' enter' : '') + '">' + esc(c.q) + '</div>';
    if (ob.type === 'quiz') {
      h2 += '<div class="opts">' + ob.opts.map(function (o, i) {
        var cls = open ? (o === c.ans ? 'right' : 'dim') : (fresh ? 'enter' : '');
        return '<div class="' + cls + '"' + (fresh && !open ? ' style="animation-delay:' + (0.08 * i + 0.1).toFixed(2) + 's"' : '') + '><span class="k">' + (open && o === c.ans ? '⭕' : (i + 1)) + '</span>' + esc(o) + '</div>';
      }).join('') + '</div>';
    } else h2 += '<div class="a' + (freshAns ? ' reveal' : '') + '">' + (open ? esc(c.ans) : '') + '</div>';
    var sec = Math.ceil(ob.left / 1000);
    if (ob.phase === 'ask') h2 += '<div class="cd' + (sec <= 2 ? ' hot' : '') + '" id="obCd" aria-label="のこりの秒">' + sec + '</div>';
    if (ob.phase === 'judge') h2 += '<div class="tip">正解したチームを押してください（1〜' + ob.teams.length + 'キー・2チーム以上も押せます）</div>';
    h2 += ob.total ? '<div class="tbar"><i id="obBar" style="width:' + (100 * ob.left / ob.total).toFixed(1) + '%"></i></div>' : '';
    if (ob.paused) h2 += '<div class="paused">止めています（スペースで再開）</div>';
    card.innerHTML = h2;
    $('obScore').innerHTML = obScoreHTML(ob.phase === 'judge');
    ob.bump = -1;
    $('obNav').innerHTML = '<button data-ob="back"' + (ob.pos || (ob.hist[ob.pos] || []).length ? '' : ' disabled') + '>← 1つ戻る' + (ob.type === 'team' ? '（点を取り消す）' : '') + '</button>' +
      '<button class="main" data-ob="pause">' + (ob.paused ? '▶ 再開' : '止める') + '</button>' +
      '<button data-ob="skip">とばす →</button>';
    ob.drawn = ob.pos + (open ? 'a' : 'q');
  }
  function obAward(i) {
    if (ob.type !== 'team' || ob.phase === 'end') return;
    if (ob.phase !== 'judge') obReveal();
    if (i < 0) { obNext(); return; }
    if (i >= ob.teams.length) return;
    var got = ob.hist[ob.pos] = ob.hist[ob.pos] || [];
    var k = got.indexOf(i);
    if (k >= 0) { got.splice(k, 1); ob.teams[i].pt--; } else { got.push(i); ob.teams[i].pt++; ob.bump = i; confetti(40, [TEAMC[i], '#ffffff', '#fbbf24']); }
    /* 押してから少し待って次へ。そのあいだに、ほかのチームも押せる */
    ob.total = got.length ? 1600 : 0; ob.left = ob.total;
    obDraw();
  }
  function obUndo(pos) {
    (ob.hist[pos] || []).forEach(function (i) { ob.teams[i].pt--; });
    ob.hist[pos] = [];
  }
  function obBack() {
    if (ob.phase === 'end') return;
    if (ob.type === 'team') {
      if ((ob.hist[ob.pos] || []).length) { obUndo(ob.pos); ob.total = ob.left = 0; obDraw(); return; }
      if (!ob.pos) return;
      ob.pos--; obUndo(ob.pos); ob.phase = 'judge'; ob.total = ob.left = 0; obDraw(); return;
    }
    if (ob.pos) ob.pos--;
    obAsk();
  }
  function obSkip() { if (ob.phase !== 'end') obNext(); }
  function obPause() { if (ob.phase === 'end') return; ob.paused = !ob.paused; obDraw(); }
  function obStart() {
    ob.deck = T.obiDeck(items, { count: Number($('oCount').value), dir: $('oDir').value, seed: Date.now() % 1000000 + 1 });
    ob.pos = 0; ob.paused = false; ob.hist = []; ob.drawn = ''; $('fx').innerHTML = '';
    ob.teams.forEach(function (t) { t.pt = 0; });
    obAsk();
  }
  function openObi() {
    ob.type = $('oType').value; ob.sec = Number($('oSec').value);
    ob.teams = [];
    if (ob.type === 'team') for (var i = 0; i < Number($('oTeams').value); i++) ob.teams.push({ name: $('tn' + i).value.trim() || 'ABCD'.charAt(i), pt: 0 });
    obUnlockVoice();
    var speakOn = !!($('oSpeak').checked && voice);
    $('obVoiceHelp').classList.toggle('hide', !speakOn);
    obShowNote(speakOn);
    var el = $('obi');
    el.classList.remove('hide'); document.body.style.overflow = 'hidden';
    var canFull = !!(el.requestFullscreen || el.webkitRequestFullscreen);
    $('obFull').classList.toggle('hide', !canFull);
    if (canFull && $('oFull').checked) { try { var p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    obStart();
    ob.last = performance.now();
    clearInterval(ob.timer); ob.timer = setInterval(obTick, 100);
    el.focus();
  }
  function closeObi() {
    clearInterval(ob.timer); ob.timer = 0; $('fx').innerHTML = '';
    $('obi').classList.add('hide'); document.body.style.overflow = '';
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }
  function showTeamBox() {
    $('teamBox').classList.toggle('hide', $('oType').value !== 'team');
    var n = Number($('oTeams').value);
    Array.prototype.forEach.call(document.querySelectorAll('.teams > div'), function (d, i) { d.classList.toggle('hide', i >= n); });
  }

  /* ===== 生徒用のファイル ===== */
  function escAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function makeStudentFile() {
    if (!items.length) return;
    var data = { v: 1, text: items.map(function (it) { return it.a + '\t' + it.b; }).join('\n'), labA: labA(), labB: labB(), source: fromLevel || '' };
    /* 先生用のページ（いま開いているもの）に、一覧を1行足すだけ。スクリプトは変えない（CSP のハッシュが合うように） */
    var tag = '<div id="preset" hidden data-p="' + escAttr(JSON.stringify(data)) + '"></div>';
    var at = PRISTINE.indexOf('<body>') + 6;
    var html = PRISTINE.slice(0, at) + '\n' + tag + PRISTINE.slice(at);
    var name = ($('stuName').value.trim() || 'ワードラッシュ_生徒用').replace(/[\\/:*?"<>|]/g, '_') + '.html';
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    $('msgStu').textContent = '「' + name + '」を作りました（' + items.length + '語）。ダウンロードのフォルダを見てください。';
  }
  function stuChoose() {
    var v = $('stuList').value, L = levelById(v);
    resetNarrow();
    if (v === 'pre' && PRE) {
      $('src').value = PRE.text; $('labA').value = PRE.labA || '英語'; $('labB').value = PRE.labB || '日本語'; fromLevel = PRE.source || null;
    } else if (L) {
      var list = T.pickWords(L.items, { count: 20, seed: Date.now() % 1000000 + 1 });
      $('src').value = list.map(function (it) { return it.w + '\t' + it.m; }).join('\n');
      $('labA').value = '英語'; $('labB').value = '日本語'; fromLevel = L.source;
    }
    $('stuMore').classList.toggle('hide', !L);
    updateLabels(); update();
    $('stuInfo').textContent = items.length + '語で練習できます。';
    $('stuSrc').textContent = fromLevel || '';
  }
  function initStudent() {
    document.body.classList.add('student');
    document.title = 'ワードラッシュ（練習用）｜Shun先生';
    var sel = $('stuList');
    if (PRE) { var o = document.createElement('option'); o.value = 'pre'; o.textContent = '先生がくれた一覧'; sel.appendChild(o); }
    LEVELS.forEach(function (L) { var o2 = document.createElement('option'); o2.value = L.id; o2.textContent = L.label + '（20語をランダムに）'; sel.appendChild(o2); });
    sel.addEventListener('change', stuChoose);
    $('stuMore').addEventListener('click', stuChoose);
    stuChoose();
  }

  /* つなぐ */
  initLevels();
  if (!PRE) load();
  $('ver').textContent = VERSION;
  updateLabels();
  update();
  if (PRE) initStudent();

  $('src').addEventListener('input', update);
  $('level').addEventListener('change', showLevel);
  $('lpick').addEventListener('click', pickLevel);
  $('lall').addEventListener('click', allLevel);
  ['nFrom', 'nTo'].forEach(function (id) { $(id).addEventListener('input', readNarrow); });
  Array.prototype.forEach.call(document.querySelectorAll('.npos'), function (c) { c.addEventListener('change', readNarrow); });
  $('nRangeAll').addEventListener('click', function () { $('nFrom').value = ''; $('nTo').value = ''; readNarrow(); });
  $('nOn').addEventListener('click', function () { setVisible(true); });
  $('nOff').addEventListener('click', function () { setVisible(false); });
  $('nList').addEventListener('change', function (e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-key'); if (k == null) return;
    var i = nar.off.indexOf(k);
    if (e.target.checked) { if (i >= 0) nar.off.splice(i, 1); } else if (i < 0) nar.off.push(k);
    update();
  });
  ['labA', 'labB'].forEach(function (id) { $(id).addEventListener('input', function () { updateLabels(); renderTests(); save(); }); });
  ['title', 'dir', 'count', 'hint', 'ab2', 'fName', 'fDate', 'fScore', 'key'].forEach(function (id) {
    $(id).addEventListener(id === 'title' ? 'input' : 'change', renderTests);
  });
  $('keep').addEventListener('change', save);
  $('sample').addEventListener('click', function () { fromLevel = null; resetNarrow(); $('src').value = SAMPLE; $('labA').value = '英語'; $('labB').value = '日本語'; updateLabels(); update(); });
  $('clear').addEventListener('click', function () {
    $('src').value = ''; $('keep').checked = false; fromLevel = null; resetNarrow();
    try { localStorage.removeItem(KEY); } catch (e) {}
    update();
  });
  $('reshuffle').addEventListener('click', function () { seed = seed * 31 % 2147483647 + 1; renderTests(); });
  $('print').addEventListener('click', function () { renderTests(); window.print(); });
  window.addEventListener('resize', fit);

  /* ファイル */
  $('file').addEventListener('change', function () { readFile(this.files[0]); this.value = ''; });
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('on'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('on'); }); });
  drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) readFile(e.dataTransfer.files[0]); });
  /* ページのほかの場所に落としたとき、ブラウザがファイルを開いてしまわないように */
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });
  $('impSheet').addEventListener('change', function () { imp.si = Number(this.value); $('impHead').checked = T.looksHeader(impRows()[0], 0, 1); impFill(); });
  ['impA', 'impB'].forEach(function (id) { $(id).addEventListener('change', impView); });
  $('impHead').addEventListener('change', impFill);
  $('impGo').addEventListener('click', impGo);
  $('impCancel').addEventListener('click', function () { $('imp').classList.add('hide'); $('impMsg').textContent = ''; });

  /* 帯活動 */
  $('oType').addEventListener('change', showTeamBox);
  $('oTeams').addEventListener('change', showTeamBox);
  showTeamBox();
  $('openObi').addEventListener('click', openObi);
  $('obClose').addEventListener('click', closeObi);
  $('obFull').addEventListener('click', function () {
    var el = $('obi');
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (el.requestFullscreen) el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    el.focus();
  });
  $('obNav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ob]'); if (!b) return;
    var a = b.getAttribute('data-ob');
    if (a === 'back') obBack(); else if (a === 'pause') obPause(); else if (a === 'skip') obSkip(); else if (a === 'again') obStart();
    $('obi').focus();
  });
  $('obScore').addEventListener('click', function (e) {
    var b = e.target.closest('[data-team]'); if (!b) return;
    obAward(Number(b.getAttribute('data-team'))); $('obi').focus();
  });
  document.addEventListener('keydown', function (e) {
    if ($('obi').classList.contains('hide')) return;
    var k = e.key;
    if (k === 'Escape') { closeObi(); return; }
    if (e.target.tagName === 'BUTTON' && (k === 'Enter' || k === ' ')) return; /* ボタンそのものが動く */
    if (k === ' ') { e.preventDefault(); if (ob.phase === 'end') obStart(); else obPause(); }
    else if (k === 'ArrowRight') { e.preventDefault(); obSkip(); }
    else if (k === 'ArrowLeft' || k === 'Backspace') { e.preventDefault(); obBack(); }
    else if (ob.type === 'team' && /^[0-4]$/.test(k)) { e.preventDefault(); obAward(Number(k) - 1); }
  });
  if (voice) $('oSpeakBox').classList.remove('hide');
  function syncSpeakNote() { var on = $('oSpeak').checked; $('oSpeakNote').classList.toggle('hide', !on); $('oSpeakTestRow').classList.toggle('hide', !on); }
  $('oSpeak').addEventListener('change', syncSpeakNote);
  window.addEventListener('pageshow', syncSpeakNote);
  syncSpeakNote();
  if ('speechSynthesis' in window && window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', function () { $('oSpeakBox').classList.toggle('hide', !voice); });

  /* 生徒用 */
  $('makeStu').addEventListener('click', makeStudentFile);

  $('openCards').addEventListener('click', function () { openStage('cards'); });
  $('openQuiz').addEventListener('click', function () { openStage('quiz'); });
  $('stClose').addEventListener('click', closeStage);
  $('stShuffle').addEventListener('click', function () { st.r = T.rng(Date.now() % 100000 + 3); makeDeck(); draw(); });
  $('stRestart').addEventListener('click', function () { st.pos = 0; st.shown = false; st.answered = false; st.score = 0; st.combo = 0; st.best = 0; st.drawn = ''; draw(); });
  $('stSpeak').addEventListener('click', speak);
  $('stVoiceHelp').addEventListener('click', function () { var opening = $('stNote').classList.contains('hide'); stShowNote(opening); if (opening && voice) ttsSay('Hello'); });
  $('obVoiceHelp').addEventListener('click', function () { var opening = $('obNote').classList.contains('hide'); obShowNote(opening); if (opening && voice) ttsSay('Hello'); });
  $('oSpeakTest').addEventListener('click', function () { if (voice) ttsSay('Hello. Let\'s start.'); });
  Array.prototype.forEach.call(document.querySelectorAll('#stage .bar button'), function (b) {
    b.addEventListener('click', function () { if (b.id !== 'stClose') $('stage').focus(); });
  });
  $('stFull').addEventListener('click', function () {
    var el = $('stage');
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (el.requestFullscreen) el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  });
  $('stCard').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pick]');
    if (b) { pick(Number(b.getAttribute('data-pick'))); return; }
    if (st.mode === 'cards') go();
  });
  $('stNav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act');
    if (a === 'go') go();
    else if (a === 'prev' && st.pos > 0) { st.pos--; st.shown = false; draw(); }
    else if (a === 'restart') { makeDeck(); draw(); }
    else if (a === 'close') closeStage();
  });
  document.addEventListener('keydown', function (e) {
    if ($('stage').classList.contains('hide')) return;
    var k = e.key;
    if (k === 'Escape') { closeStage(); return; }
    if (e.target.tagName === 'BUTTON' && (k === 'Enter' || k === ' ')) {
      if (e.target.closest('#stCard') || e.target.closest('#stNav')) return; /* ボタンそのものが動く */
      e.preventDefault(); go(); return;
    }
    if (k === ' ' || k === 'Enter' || k === 'ArrowRight') { e.preventDefault(); go(); }
    else if (k === 'ArrowLeft' && st.mode === 'cards' && st.pos > 0) { st.pos--; st.shown = false; draw(); }
    else if (/^[1-4]$/.test(k)) pick(Number(k) - 1);
  });
})();
