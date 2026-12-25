/* ワードラッシュ — しくみ（画面の中だけで動く。外には何も送らない。AIは使わない） */
(function (root) {
  'use strict';

  var JA = /[ぁ-んァ-ヶ一-龠々〆ー]/;

  /* 区切りの見分け。左から順に、行の中にあるものを使う */
  var SEPS = [
    { name: 'タブ', re: /\t+/ },
    { name: '⇔', re: /\s*[⇔↔]\s*/ },
    { name: '＝', re: /\s*[=＝]\s*/ },
    { name: '：', re: /\s*[:：]\s*/ },
    { name: 'カンマ', re: /\s*[,，]\s*/ },
    { name: '／', re: /\s*[\/／]\s*/ },
    { name: '-', re: /\s+[-–—]\s+/ }
  ];

  function splitLine(line) {
    for (var i = 0; i < SEPS.length; i++) {
      var m = SEPS[i].re.exec(line);
      if (m && m.index > 0 && m.index + m[0].length < line.length) {
        return { a: line.slice(0, m.index).trim(), b: line.slice(m.index + m[0].length).trim(), sep: SEPS[i].name };
      }
    }
    /* 区切りがないとき：「apple りんご」のように、英語のあとに日本語がくる形 */
    var m2 = /^([A-Za-z][A-Za-z0-9 '’.\-~〜()]*?)\s+([^A-Za-z0-9\s].*)$/.exec(line);
    if (m2 && JA.test(m2[2])) return { a: m2[1].trim(), b: m2[2].trim(), sep: '空白' };
    /* 逆：「りんご apple」 */
    var m3 = /^(\S*[ぁ-んァ-ヶ一-龠々〆ー]\S*)\s+([A-Za-z].*)$/.exec(line);
    if (m3) return { a: m3[1].trim(), b: m3[2].trim(), sep: '空白' };
    /* 2つ以上の空白 */
    var m4 = /^(.+?)\s{2,}(.+)$/.exec(line);
    if (m4) return { a: m4[1].trim(), b: m4[2].trim(), sep: '空白' };
    return null;
  }

  function parse(text) {
    var items = [], skipped = [], seps = {};
    String(text).replace(/\r\n?/g, '\n').split('\n').forEach(function (raw, i) {
      var line = raw.replace(/^[\s　]+|[\s　]+$/g, '').replace(/^\d+[.)．）]\s*/, '');
      if (!line || /^[#＃]/.test(line)) return;
      var r = splitLine(line);
      if (!r || !r.a || !r.b) { skipped.push(i + 1); return; }
      seps[r.sep] = (seps[r.sep] || 0) + 1;
      items.push({ a: r.a, b: r.b });
    });
    return { items: items, skipped: skipped, seps: seps };
  }

  /* くり返し同じ並びを作れる乱数（A・Bを作り直せるように） */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function sameOrder(x, y) {
    if (x.length !== y.length) return false;
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }

  /* 小テストを作る。dir：'ab'（見出し1→2）'ba'（2→1）'mix'（まぜる）
     返すもの：{ A: [...], B: [...] }。それぞれ { q, ans, dir, idx } */
  function makeTests(items, opt) {
    var r = rng(opt.seed || 1);
    var n = Math.min(opt.count || items.length, items.length);
    var chosen = shuffle(items.map(function (_, i) { return i; }), r).slice(0, n);
    var dirs = {};
    chosen.forEach(function (idx, k) {
      dirs[idx] = opt.dir === 'mix' ? (r() < 0.5 ? 'ab' : 'ba') : (opt.dir || 'ab');
    });
    var orderA = shuffle(chosen, r);
    var orderB = shuffle(chosen, r);
    var tries = 0;
    while (n > 1 && sameOrder(orderA, orderB) && tries++ < 20) orderB = shuffle(chosen, r);
    var build = function (order) {
      return order.map(function (idx) {
        var it = items[idx], d = dirs[idx];
        return { idx: idx, dir: d, q: d === 'ab' ? it.a : it.b, ans: d === 'ab' ? it.b : it.a };
      });
    };
    return { A: build(orderA), B: build(orderB) };
  }

  function norm(s) { return String(s).replace(/[\s　]+/g, ' ').trim().toLowerCase(); }

  /* 4択の選択肢。field は 'a' か 'b'。同じ答えが2つ出ないようにする */
  function choices(items, idx, field, r, k) {
    k = k || 4;
    var correct = items[idx][field];
    var seen = {}; seen[norm(correct)] = true;
    var pool = [];
    shuffle(items.map(function (_, i) { return i; }), r).forEach(function (i) {
      var v = items[i][field], key = norm(v);
      if (i === idx || seen[key]) return;
      seen[key] = true; pool.push(v);
    });
    var list = [correct].concat(pool.slice(0, k - 1));
    return shuffle(list, r);
  }

  function uniqueCount(items, field) {
    var s = {};
    items.forEach(function (it) { s[norm(it[field])] = true; });
    return Object.keys(s).length;
  }

  /* スペルのヒント。level：0 なし／1 文字数／2 文字数と最初の文字 */
  function hint(word, level) {
    if (!level) return '';
    var parts = String(word).trim().split(/\s+/);
    var shown = parts.map(function (w) {
      var out = [], first = true;
      for (var i = 0; i < w.length; i++) {
        var c = w.charAt(i);
        if (/[A-Za-z]/.test(c)) { out.push(level === 2 && first ? c : '_'); first = false; }
        else out.push(c);
      }
      return out.join(' ');
    });
    var counts = parts.map(function (w) { return w.replace(/[^A-Za-z]/g, '').length; }).filter(function (x) { return x; });
    return shown.join('　') + '（' + counts.join('・') + '文字）';
  }

  function isEnglish(s) {
    s = String(s);
    return !JA.test(s) && /[A-Za-z]/.test(s);
  }

  /* レベルの一覧から選ぶ。pos：しぼる品詞の配列（空ならすべて）、count：数、seed：乱数 */
  function pickWords(list, opt) {
    var pos = opt.pos || [];
    var pool = list.filter(function (it) { return !pos.length || pos.indexOf(it.pos) >= 0; });
    var r = rng(opt.seed || 1);
    var n = Math.min(opt.count || pool.length, pool.length);
    return shuffle(pool, r).slice(0, n);
  }


  /* ===== ファイルの読み込み（外のライブラリを使わない） ===== */

  /* 文字コード：まず UTF-8。だめなら Shift_JIS（Excel で保存した CSV） */
  function decodeText(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
    catch (e) { t = new TextDecoder('shift_jis').decode(u8); }
    return t.replace(/^\uFEFF/, '');
  }

  /* CSV・TSV を行と列に分ける（"..." でかこまれた中のカンマ・改行も読む） */
  function parseDelimited(text, delim) {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (!delim) {
      var head = text.split('\n').slice(0, 5).join('\n');
      delim = head.indexOf('\t') >= 0 ? '\t' : ',';
    }
    var rows = [], row = [], cell = '', q = false, line = 1, start = 1;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (q) {
        if (c === '"') { if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; }
        else { if (c === '\n') line++; cell += c; }
      } else if (c === '"' && cell === '') { q = true; }
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push({ n: start, cells: row }); row = []; cell = ''; line++; start = line; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push({ n: start, cells: row }); }
    return rows;
  }

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  function canReadXlsx() {
    if (typeof DecompressionStream === 'undefined') return false;
    try { new DecompressionStream('deflate-raw'); return true; } catch (e) { return false; }
  }

  function inflateRaw(u8) {
    var ds = new DecompressionStream('deflate-raw');
    return new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }

  /* zip の中のファイル名の一覧と、読むための関数 */
  function unzip(buf) {
    var b = new Uint8Array(buf);
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip ではありません');
    var count = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {};
    for (var k = 0; k < count; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error('zip がこわれています');
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), xlen = u16(b, off + 30), clen = u16(b, off + 32), lho = u32(b, off + 42);
      var name = new TextDecoder('utf-8').decode(b.subarray(off + 46, off + 46 + nlen));
      files[name] = { method: method, csize: csize, lho: lho };
      off += 46 + nlen + xlen + clen;
    }
    function read(name) {
      var f = files[name];
      if (!f) return Promise.resolve(null);
      var p = f.lho;
      var start = p + 30 + u16(b, p + 26) + u16(b, p + 28);
      var data = b.subarray(start, start + f.csize);
      var done = f.method === 0 ? Promise.resolve(data) : f.method === 8 ? inflateRaw(data) : Promise.reject(new Error('読めない圧縮の形です'));
      return done.then(function (u) { return new TextDecoder('utf-8').decode(u); });
    }
    return { names: Object.keys(files), read: read };
  }

  function xmlText(s) {
    return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, function (m, e) {
      if (e === 'lt') return '<'; if (e === 'gt') return '>'; if (e === 'amp') return '&'; if (e === 'quot') return '"'; if (e === 'apos') return "'";
      return String.fromCodePoint(e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    });
  }
  function attr(s, name) { var m = new RegExp('\\b' + name + '="([^"]*)"').exec(s); return m ? xmlText(m[1]) : ''; }
  function texts(s) {
    /* ふりがな（rPh）は読まない */
    s = s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    var out = '', re = /<t\b[^>]*>([\s\S]*?)<\/t>/g, m;
    while ((m = re.exec(s)) !== null) out += xmlText(m[1]);
    return out;
  }
  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1;
    var n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }

  /* .xlsx を読む。返すもの：[{ name, rows: [{ n: 行の番号, cells: [...] }] }] */
  function readXlsx(buf) {
    var z;
    try { z = unzip(buf); } catch (e) { return Promise.reject(e); }
    return Promise.all([z.read('xl/workbook.xml'), z.read('xl/_rels/workbook.xml.rels'), z.read('xl/sharedStrings.xml')]).then(function (r) {
      if (!r[0]) throw new Error('Excel のファイルではないようです');
      var rels = {}, m, re = /<Relationship\b([^>]*)\/?>/g;
      while ((m = re.exec(r[1] || '')) !== null) rels[attr(m[1], 'Id')] = attr(m[1], 'Target');
      var ss = [], re2 = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      while ((m = re2.exec(r[2] || '')) !== null) ss.push(texts(m[1]));
      var sheets = [], re3 = /<sheet\b([^>]*)\/?>/g;
      while ((m = re3.exec(r[0])) !== null) {
        var t = rels[attr(m[1], 'r:id')] || '';
        t = t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t;
        sheets.push({ name: attr(m[1], 'name'), path: t });
      }
      return Promise.all(sheets.map(function (sh) { return z.read(sh.path); })).then(function (xs) {
        return sheets.map(function (sh, i) {
          var rows = [], rr = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, rm, auto = 0;
          while ((rm = rr.exec(xs[i] || '')) !== null) {
            var n = Number(attr(rm[1], 'r')) || auto + 1; auto = n;
            var cells = [], cr = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm, ci = -1;
            while ((cm = cr.exec(rm[2] || '')) !== null) {
              var ref = attr(cm[1], 'r'), ty = attr(cm[1], 't'), inner = cm[2] || '';
              ci = ref ? colIndex(ref) : ci + 1;
              var v = /<v>([\s\S]*?)<\/v>/.exec(inner), val = '';
              if (ty === 's') val = v ? (ss[Number(v[1])] || '') : '';
              else if (ty === 'inlineStr') val = texts(inner);
              else val = v ? xmlText(v[1]) : '';
              cells[ci] = val;
            }
            for (var k = 0; k < cells.length; k++) if (cells[k] === undefined) cells[k] = '';
            rows.push({ n: n, cells: cells });
          }
          return { name: sh.name, rows: rows };
        });
      });
    });
  }

  var HEADER = /^(英語|日本語|英単語|単語|意味|訳|用語|説明|語|word|words|english|japanese|meaning|term|definition)$/i;
  function looksHeader(row, a, b) {
    if (!row) return false;
    return HEADER.test(String(row.cells[a] || '').trim()) || HEADER.test(String(row.cells[b] || '').trim());
  }

  /* 行と列から単語の組を作る。空の行はとばす。片方だけの行は skipped に行の番号を入れる */
  function rowsToItems(rows, a, b, skipHeader) {
    var items = [], skipped = [];
    rows.forEach(function (r, i) {
      if (i === 0 && skipHeader) return;
      var x = String(r.cells[a] == null ? '' : r.cells[a]).trim(), y = String(r.cells[b] == null ? '' : r.cells[b]).trim();
      var any = r.cells.some(function (c) { return String(c).trim() !== ''; });
      if (!any) return;
      if (!x || !y) { skipped.push(r.n); return; }
      items.push({ a: x.replace(/\s*\n\s*/g, ' '), b: y.replace(/\s*\n\s*/g, ' ') });
    });
    return { items: items, skipped: skipped };
  }

  function maxCols(rows) { return rows.reduce(function (m, r) { return Math.max(m, r.cells.length); }, 0); }


  /* ===== 帯活動 ===== */
  /* 出す問題を選ぶ。count が単語より多いときは、全部を1回ずつ */
  function obiDeck(items, o) {
    var r = rng(o.seed || 1);
    var idx = shuffle(items.map(function (_, i) { return i; }), r).slice(0, Math.min(o.count || items.length, items.length));
    return idx.map(function (i) { return { idx: i, dir: o.dir === 'mix' ? (r() < 0.5 ? 'ab' : 'ba') : (o.dir || 'ab') }; });
  }
  /* チームの順位。同じ点は同じ順位 */
  function rankTeams(teams) {
    var list = teams.map(function (t, i) { return { name: t.name, pt: t.pt, i: i }; });
    list.sort(function (x, y) { return y.pt - x.pt || x.i - y.i; });
    list.forEach(function (t, k) { t.place = k && t.pt === list[k - 1].pt ? list[k - 1].place : k + 1; });
    return list;
  }
  /* 答えを見せる時間（ミリ秒） */
  function showMs(sec) { return sec <= 3 ? 2000 : sec <= 5 ? 3000 : 4000; }


  /* ===== 範囲をしぼる ===== */
  function wordKey(it) { return it.a + '\t' + it.b; }
  /* all：一覧の全部（pos があってもなくてもよい）。o：{ from, to（1から数える。空なら端まで）, pos：品詞の配列（空ならしぼらない）, off：外した語の key の配列 }
     返すもの：{ items：使う語, shown：番号と品詞で残った語（1語ずつのチェックに出す）} */
  function narrow(all, o) {
    o = o || {};
    var from = Math.max(1, Number(o.from) || 1), to = Number(o.to) || all.length;
    var pos = o.pos && o.pos.length ? o.pos : null, off = {};
    (o.off || []).forEach(function (k) { off[k] = true; });
    var shown = [], items = [];
    all.forEach(function (it, i) {
      var n = i + 1;
      if (n < from || n > to) return;
      if (pos && it.pos && pos.indexOf(it.pos) < 0) return;
      var x = { no: n, a: it.a, b: it.b, pos: it.pos, key: wordKey(it), on: !off[wordKey(it)] };
      shown.push(x);
      if (x.on) items.push({ a: it.a, b: it.b });
    });
    return { items: items, shown: shown };
  }

  var api = { narrow: narrow, wordKey: wordKey, obiDeck: obiDeck, rankTeams: rankTeams, showMs: showMs, decodeText: decodeText, parseDelimited: parseDelimited, readXlsx: readXlsx, canReadXlsx: canReadXlsx, rowsToItems: rowsToItems, looksHeader: looksHeader, maxCols: maxCols, colIndex: colIndex, pickWords: pickWords, parse: parse, rng: rng, shuffle: shuffle, makeTests: makeTests, choices: choices, uniqueCount: uniqueCount, hint: hint, isEnglish: isEnglish, splitLine: splitLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tango = api;
})(this);
