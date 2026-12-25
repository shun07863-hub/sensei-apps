const T=require('./engine.js'); const assert=require('assert');
// 1. 区切りの見分け
const txt=['apple\tりんご','book, 本','desk＝机','dog = 犬','cat：ねこ','school: 学校','river ⇔ 川','get up 起きる','やま mountain',
 '1. play, （スポーツを）する、遊ぶ','# メモの行','','これは区切りなし','光合成 - 植物が光で養分をつくること','every day,毎日'].join('\n');
const r=T.parse(txt);
console.log(r.items, r.skipped, r.seps);
assert.deepStrictEqual(r.items.map(x=>x.a),['apple','book','desk','dog','cat','school','river','get up','やま','play','光合成','every day']);
assert.deepStrictEqual(r.items.map(x=>x.b),['りんご','本','机','犬','ねこ','学校','川','起きる','mountain','（スポーツを）する、遊ぶ','植物が光で養分をつくること','毎日']);
assert.deepStrictEqual(r.skipped,[13]);
// 2. 並べ替え・A/B
const items=Array.from({length:24},(_,i)=>({a:'w'+i,b:'意味'+i}));
const t=T.makeTests(items,{dir:'ab',count:20,seed:42});
assert.strictEqual(t.A.length,20); assert.strictEqual(t.B.length,20);
const sa=t.A.map(x=>x.idx).sort().join(), sb=t.B.map(x=>x.idx).sort().join();
assert.strictEqual(sa,sb,'AとBは同じ単語');
assert.notStrictEqual(t.A.map(x=>x.idx).join(),t.B.map(x=>x.idx).join(),'AとBは並びがちがう');
assert.strictEqual(new Set(t.A.map(x=>x.idx)).size,20,'同じ単語が2回出ない');
const t2=T.makeTests(items,{dir:'ab',count:20,seed:42});
assert.strictEqual(t.A.map(x=>x.idx).join(),t2.A.map(x=>x.idx).join(),'同じseedなら同じ並び');
const t3=T.makeTests(items,{dir:'ab',count:20,seed:43});
assert.notStrictEqual(t.A.map(x=>x.idx).join(),t3.A.map(x=>x.idx).join(),'seedを変えると並びが変わる');
// 向き
assert(T.makeTests(items,{dir:'ba',seed:1}).A.every(x=>x.q.startsWith('意味')&&x.ans.startsWith('w')));
const mix=T.makeTests(items,{dir:'mix',seed:5}).A;
assert(mix.some(x=>x.dir==='ab')&&mix.some(x=>x.dir==='ba'),'まぜる');
const mixA=T.makeTests(items,{dir:'mix',seed:5});
mixA.A.forEach(x=>{const y=mixA.B.find(z=>z.idx===x.idx); assert.strictEqual(x.dir,y.dir,'A・Bで同じ単語は同じ向き');});
// 2語のとき A/B がちがう、1語のとき
const two=T.makeTests(items.slice(0,2),{dir:'ab',seed:9}); assert.notStrictEqual(two.A.map(x=>x.idx).join(),two.B.map(x=>x.idx).join());
assert.strictEqual(T.makeTests(items.slice(0,1),{dir:'ab',seed:9}).A.length,1);
// 3. 4択：同じ答えが2つ出ない（同じ意味の単語があっても）
const dup=[{a:'big',b:'大きい'},{a:'large',b:'大きい'},{a:'small',b:'小さい'},{a:'little',b:'小さい'},{a:'tall',b:'背が高い'},{a:'long',b:'長い'},{a:'short',b:'短い'}];
for(let s=1;s<300;s++){ const rr=T.rng(s); for(let i=0;i<dup.length;i++){ const c=T.choices(dup,i,'b',rr,4);
  assert.strictEqual(new Set(c).size,c.length,'選択肢に同じものがない'); assert(c.includes(dup[i].b),'正解が入っている'); assert.strictEqual(c.length,4);} }
// 4. 4つより少ないとき
const few=[{a:'cat',b:'ねこ'},{a:'dog',b:'犬'},{a:'pig',b:'ぶた'}];
assert.strictEqual(T.choices(few,0,'b',T.rng(1),4).length,3);
assert.strictEqual(T.choices(few.slice(0,2),0,'b',T.rng(1),4).length,2);
assert.strictEqual(T.choices(few.slice(0,1),0,'b',T.rng(1),4).length,1);
assert.strictEqual(T.uniqueCount(dup,'b'),5);
// 5. ヒント
assert.strictEqual(T.hint('apple',1),'_ _ _ _ _（5文字）');
assert.strictEqual(T.hint('get up',2),'g _ _　u _（3・2文字）');
assert.strictEqual(T.hint("don't",1),"_ _ _ ' _（4文字）");
assert.strictEqual(T.hint('apple',0),'');
assert(T.isEnglish('get up')&&!T.isEnglish('りんご'));
const fs0=require('fs');
// 6. レベルの一覧（CEFR-J A1）
const L=require('./wordlists/cefrj_a1.json');
assert.strictEqual(L.items.length,100);
assert.strictEqual(new Set(L.items.map(x=>x.w)).size,100,'同じ語がない');
assert(L.items.every(x=>['noun','verb','adjective','adverb'].includes(x.pos)&&x.w&&x.m));
assert(L.source.includes('CEFR-J Wordlist Version 1.6')&&L.source.includes('投野'));
const pr=T.parse(L.items.map(x=>x.w+', '+x.m).join('\n')); assert.strictEqual(pr.items.length,100); assert.deepStrictEqual(pr.skipped,[]);
const pk=T.pickWords(L.items,{pos:['verb'],count:10,seed:3});
assert.strictEqual(pk.length,10); assert(pk.every(x=>x.pos==='verb')); assert.strictEqual(new Set(pk.map(x=>x.w)).size,10);
assert.strictEqual(T.pickWords(L.items,{pos:['adverb'],count:50,seed:3}).length,9,'足りないときはあるだけ');
assert.strictEqual(T.pickWords(L.items,{pos:[],count:50,seed:3}).length,50);
assert.notStrictEqual(T.pickWords(L.items,{count:20,seed:1}).map(x=>x.w).join(),T.pickWords(L.items,{count:20,seed:2}).map(x=>x.w).join(),'ランダム');
// 6b. CEFR-J A2（下書き）
{
  const L2=require('./wordlists/cefrj_a2.json');
  assert.strictEqual(L2.id,'cefrj-a2'); assert.strictEqual(L2.label,'CEFR-J A2（中学2〜3年程度）'); assert.strictEqual(L2.status,'draft');
  assert.strictEqual(L2.items.length,100);
  assert.strictEqual(new Set(L2.items.map(x=>x.w)).size,100,'A2 に同じ語がない');
  assert(L2.items.every(x=>['noun','verb','adjective','adverb'].includes(x.pos)&&x.w&&x.m&&!x.w.includes('/')));
  const a1w=new Set(L.items.map(x=>x.w)); assert(L2.items.every(x=>!a1w.has(x.w)),'A1 と重ならない');
  const c={}; L2.items.forEach(x=>c[x.pos]=(c[x.pos]||0)+1);
  assert.deepStrictEqual(c,{noun:45,verb:28,adjective:18,adverb:9});
  assert.strictEqual(L2.source,L.source,'出典は A1 と同じ');
  assert.deepStrictEqual(L2.items.map(x=>x.no),Array.from({length:100},(_,i)=>i+1));
  const html=fs0.readFileSync('index.html','utf8');
  assert(html.includes('"cefrj-a2"'),'index.html に A2 が入っている');
}
// 6c. 範囲をしぼる
{
  const all=L.items.map(x=>({a:x.w,b:x.m,pos:x.pos}));
  let r=T.narrow(all,{from:1,to:20});
  assert.strictEqual(r.items.length,20); assert.strictEqual(r.items[0].a,'family'); assert.strictEqual(r.shown[19].no,20);
  r=T.narrow(all,{from:46,to:73,pos:['verb']}); assert.strictEqual(r.items.length,28,'46〜73番は動詞28語');
  r=T.narrow(all,{from:1,to:100,pos:['adverb']}); assert.strictEqual(r.items.length,9);
  r=T.narrow(all,{from:1,to:20,off:[T.wordKey(all[0]),T.wordKey(all[1])]});
  assert.strictEqual(r.items.length,18); assert.strictEqual(r.shown.length,20); assert(!r.shown[0].on);
  assert.strictEqual(T.narrow(all,{}).items.length,100,'しぼらないときは全部');
  assert.strictEqual(T.narrow(all,{from:30,to:10}).items.length,0,'0語');
  const own=[{a:'x',b:'1'},{a:'y',b:'2'}]; assert.strictEqual(T.narrow(own,{pos:['noun']}).items.length,2,'品詞のない一覧は品詞でしぼらない');
  // しぼった語だけが印刷テストとクイズに出る
  const ok=new Set(T.narrow(all,{from:1,to:20,off:[T.wordKey(all[0])]}).items.map(x=>x.a));
  const sub=T.narrow(all,{from:1,to:20,off:[T.wordKey(all[0])]}).items;
  const tt=T.makeTests(sub,{dir:'ab',seed:9}); assert(tt.A.concat(tt.B).every(q=>ok.has(q.q))); assert.strictEqual(tt.A.length,19);
  for(let i=0;i<sub.length;i++){ T.choices(sub,i,'b',T.rng(i+1),4).forEach(c=>assert(sub.some(s=>s.b===c),'選択肢もしぼった語から')); }
  assert(T.obiDeck(sub,{count:20,seed:4}).every(d=>ok.has(sub[d.idx].a)));
}
// 7. 検定の名前（商標）の文字がどこにもない（文字は \u コードで書く）
const fs=require('fs');
for (const f of fs.readdirSync('.').concat(fs.readdirSync('wordlists').map(f=>'wordlists/'+f))) {
  if (/\.(js|html|json|md|py)$/.test(f)) assert(!fs.readFileSync(f,'utf8').includes('\u82f1\u691c'), f+' に入っている');
}
// 9. 帯活動・チーム対戦
{
  const it = items;
  const d = T.obiDeck(it, { count: 10, dir: 'mix', seed: 5 });
  assert.strictEqual(d.length, 10);
  assert.strictEqual(new Set(d.map(x => x.idx)).size, 10, '同じ単語は出ない');
  assert(d.some(x => x.dir === 'ab') && d.some(x => x.dir === 'ba'));
  assert.strictEqual(T.obiDeck(it.slice(0, 3), { count: 20, dir: 'ab', seed: 1 }).length, 3, '単語が少ないときは全部');
  assert.notDeepStrictEqual(T.obiDeck(it, { count: 10, seed: 1 }), T.obiDeck(it, { count: 10, seed: 2 }), 'もう一度で並びが変わる');
  const r = T.rankTeams([{ name: 'A', pt: 2 }, { name: 'B', pt: 5 }, { name: 'C', pt: 2 }, { name: 'D', pt: 0 }]);
  assert.deepStrictEqual(r.map(t => t.name + t.place), ['B1', 'A2', 'C2', 'D4']);
  assert.deepStrictEqual([3, 5, 8].map(T.showMs), [2000, 3000, 4000]);
}
// 10. CSP：外に送らない・外から読まない
{
  const html = fs.readFileSync('index.html', 'utf8');
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "img-src data:"].forEach(k => assert(csp.includes(k), k));
  const scripts = html.match(/<script>([\s\S]*?)<\/script>/g);
  assert.strictEqual(scripts.length, 1, 'スクリプトは1つだけ');
  const body = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const h = require('crypto').createHash('sha256').update(body, 'utf8').digest('base64');
  assert(csp.includes("'sha256-" + h + "'"), 'ハッシュが合う');
  assert(!/(src|href)="https?:/.test(html), '外のファイルを読まない');
}
// 8. ファイルの読み込み
(async () => {
  const sj = fs.readFileSync('samples/sample_tango_sjis.csv'); const u8 = fs.readFileSync('samples/sample_tango_utf8.csv');
  assert.strictEqual(T.decodeText(sj), T.decodeText(u8).replace(/\n/g,'\r\n'), 'Shift_JIS と UTF-8 が同じ中身に読める');
  const rows = T.parseDelimited(T.decodeText(u8));
  assert(T.looksHeader(rows[0],0,1));
  const it = T.rowsToItems(rows,0,1,true);
  assert.deepStrictEqual(it.items.map(x=>x.a),['apple','get up','school','play']);
  assert.strictEqual(it.items[3].b,'（スポーツを）する, 遊ぶ','"..." の中のカンマ');
  assert.deepStrictEqual(it.skipped,[6],'意味がない行（6行目）を知らせる');
  const tsv = T.parseDelimited(fs.readFileSync('samples/sample_tango.tsv','utf8'));
  assert.deepStrictEqual(T.rowsToItems(tsv,0,1,false).items,[{a:'apple',b:'りんご'},{a:'book',b:'本'}]);
  // 列を入れかえる
  assert.strictEqual(T.rowsToItems(tsv,1,0,false).items[0].a,'りんご');
  assert(T.canReadXlsx(),'この Node では DecompressionStream が使える');
  const sh = await T.readXlsx(fs.readFileSync('samples/sample_tango.xlsx'));
  assert.deepStrictEqual(sh.map(s=>s.name),['英単語','社会']);
  const a = T.rowsToItems(sh[0].rows,0,1,T.looksHeader(sh[0].rows[0],0,1));
  assert.deepStrictEqual(a.items.map(x=>x.a+'='+x.b),['apple=りんご','get up=起きる','school=学校','library=図書館','music=音楽','bike & bus=自転車とバス','100=百']);
  assert.deepStrictEqual(a.skipped,[7],'Excel の7行目（意味なし）');
  const b = T.rowsToItems(sh[1].rows,0,1,true);
  assert.strictEqual(b.items[0].b,'土器を使い、狩りや漁でくらした時代');
  // openpyxl（ほかの道具）で作った .xlsx
  const op = '/tmp/claude-0/s/580197417720/scratchpad/tg/openpyxl.xlsx';
  if (fs.existsSync(op)) {
    const s2 = await T.readXlsx(fs.readFileSync(op));
    const r2 = T.rowsToItems(s2[0].rows,0,1,T.looksHeader(s2[0].rows[0],0,1));
    assert.deepStrictEqual(r2.items.map(x=>x.a),['dog','cat','A&B <x>']);
  }
  await assert.rejects(T.readXlsx(fs.readFileSync('samples/sample_tango.tsv')));
  assert.strictEqual(T.colIndex('AB12'),27);
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
