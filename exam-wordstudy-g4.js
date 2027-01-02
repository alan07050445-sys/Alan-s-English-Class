/* exam-wordstudy-g4.js — v857 🔤 G4 期末 Word Study 總複習（Alan 2027-01-02 給的考卷＋口頭說明）
 *
 * 五關：① Vowel Diphthongs（oi/oy、ou/ow）② Plurals ③ Irregular Plurals ④ Latin Roots ⑤ Greek Roots
 *   · 單字只用考卷上有的（Alan：「沒有講到的就不用放進去」）；Greek 另外加他口頭說的 speedometer、centimeter、kilometer
 *   · 複數一律自己打字，單數→複數、複數→單數都考；不規則特別多考 us→i、a→ae、不變的字
 *   · Roots 的意思照 Alan：aqua water、terr land、dict speak／words、rupt break、tract pull／draw
 *   · 「What does … mean?」的錯誤選項，用的都是別的 root 的意思
 * 選題、批改、存紀錄都用 exam-grammar.js 那一套。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./exam-grammar.js')); else factory(root.ExamGrammar);
})(typeof self !== 'undefined' ? self : this, function (EG) {
  const lines = (s) => s.trim().split('\n').map(l => l.split('|'));

  /* ═ ① 唸起來一樣嗎 ═ 畫線字放在句子裡；正解從同一種音裡拿，錯的是「拼字像、唸起來不一樣」 */
  const OW = `
The *coward* ran away from the small dog.
Our train was *crowded* this morning.
The workers built the *foundation* of the school.
A yellow *flower* grew next to the wall.
The coach will *announce* the new team today.
The *clown* made the children laugh.
This river is the *boundary* of the park.
Please do not *shout* in the library.
This orange is too *sour* for me.
The king lived in a tall *tower*.
"*Ouch*! I hit my knee!" said Ben.
My parents *allow* me to stay up late on Fridays.
Write an *outline* before you write the story.
Snow covered the top of the *mountain*.`;
  const OI = `
Bad people *exploit* the kindness of others.
The pencil has a sharp *point*.
The classroom was very *noisy*.
The workers will *boycott* the shop.
The water will *boil* in five minutes.
The ship went on a long *voyage*.
The *royal* family lives in a palace.
The bottle had *poison* in it.
The farmers *toil* under the hot sun.
A dog is a *loyal* friend.
The hunter used a *decoy* to trick the ducks.
You made a good *choice*.
I *enjoy* playing the piano.`;
  /* 長得像、唸起來不一樣的字 → 它的音 */
  const ODD = { shoulder: 'oh', though: 'oh', lower: 'oh', snow: 'oh', yellow: 'oh', young: 'uh', enough: 'uh', cousin: 'uh', touch: 'uh', couple: 'uh', soup: 'oo', through: 'oo', youth: 'oo', pour: 'or',
    doing: 'oo-ing', clown: 'ow', shout: 'ow', tower: 'ow', crowded: 'ow', mountain: 'ow' };   // v858 Alan：pilot、quiet、pint 跟 oi/oy/ou/ow 沒關係，刪掉
  const BADOW = ['shoulder', 'young', 'soup', 'through', 'though', 'enough', 'youth', 'yellow', 'touch', 'pour', 'cousin', 'lower', 'couple', 'snow'], BADOI = ['clown', 'soup', 'doing', 'shout', 'snow', 'young', 'tower', 'though', 'crowded', 'youth', 'mountain', 'yellow'];

  /* ═ ② 一般複數 ═ 單數|複數|規則|錯的寫法（錯題本用）|句子（空格＝這個字）|句子要單數 s 還是複數 p */
  const PL = `
service|services|s|servicees, servicies|The hotel has many ___ for its guests.|p
customer|customers|s|customeres, customeries|Ten ___ waited in line at the bakery.|p
donkey|donkeys|vy|donkies, donkeyes|Two ___ were eating grass.|p
journey|journeys|vy|journies, journeyes|The old man told us about his three long ___.|p
city|cities|y|citys, cityes|Taipei is a big ___.|s
galaxy|galaxies|y|galaxys, galaxyes|There are billions of ___ in space.|p
activity|activities|y|activitys, activityes|We did many fun ___ at camp.|p
family|families|y|familys, familyes|Four ___ live in this building.|p
berry|berries|y|berrys, berryes|The bird ate one red ___.|s
colony|colonies|y|colonys, colonyes|The scientist studied two ___ of ants.|p
sky|skies|y|skys, skyes|There was not one cloud in the ___.|s
victory|victories|y|victorys, victoryes|The team was proud of its five ___.|p
sandwich|sandwiches|es|sandwichs, sandwichies|Mom made six ___ for our trip.|p
speech|speeches|es|speechs, speechies|Both students gave good ___.|p
class|classes|es|classs, classies|I have three ___ this afternoon.|p
virus|viruses|es|viruss, virusies|A ___ made the whole class sick.|s
gas|gases|es|gass, gaies|Air is made of many ___.|p
lens|lenses|es|lenss, lensies|One ___ of my glasses is broken.|s
fox|foxes|es|foxs, foxies|A family of ___ lives in the woods.|p
tax|taxes|es|taxs, taxies|People pay ___ to help build roads.|p`;
  const PLW = { s: '直接加 s', vy: 'y 前面是母音（ey）→ 不變 ies，直接加 s', y: 'y 前面是子音 → 把 y 變成 ies', es: '結尾是 s、x、ch → 加 es' };
  /* ═ ③ 不規則 ═ 單數|複數|種類|錯的寫法 */
  const IR = `
cactus|cacti|us|cactis, cactae
fungus|fungi|us|fungis, fungae
nucleus|nuclei|us|nucleis, nucleae
antenna|antennae|ae|antenni, antennaes
larva|larvae|ae|larvi, larvaes
salmon|salmon|same|salmons, salmones
fish|fish|same|fishs, fishies
moose|moose|same|mooses, meese
bison|bison|same|bisons, bisones
elk|elk|same|elks, elkes
deer|deer|same|deers, deeres
sheep|sheep|same|sheeps, sheepes
species|species|same|specieses, specie
shelf|shelves|ves|shelfs, shelfes
half|halves|ves|halfs, halfes
life|lives|ves|lifes, lifves
calf|calves|ves|calfs, calfes
loaf|loaves|ves|loafs, loafes
wolf|wolves|ves|wolfs, wolfes
leaf|leaves|ves|leafs, leafes
tooth|teeth|new|tooths, teeths
foot|feet|new|foots, feets
goose|geese|new|gooses, geeses
mouse|mice|new|mouses, mices
man|men|new|mans, mens
woman|women|new|womans, womens
child|children|new|childs, childrens
ox|oxen|new|oxes, oxens
person|people|new|persones, peoples
veto|vetoes|oes|vetos, vetoies
echo|echoes|oes|echos, echoies`;
  const IRW = { us: 'us 結尾 → 變成 i', ae: 'a 結尾 → 變成 ae', same: '單數、複數長得一樣，不用變', ves: 'f／fe 結尾 → 變成 ves', new: '整個字會變，要背起來', oes: '這個字的 o 結尾 → 加 es' };

  /* ═ ④⑤ Roots ═ 單字|詞性|root|意思|中文 */
  const LATIN = { R: { terr: ['land', '土地'], rupt: ['break', '打破'], tract: ['pull or draw', '拉'], aqua: ['water', '水'], dict: ['speak or words', '說、話語'] },
    W: `
terrain|n|terr|the features of an area of land|地形，土地長什麼樣子
territory|n|terr|an area of land under someone's control|領土，有人管的一塊土地
territorial|adj|terr|wanting to protect one's own land|有地盤觀念的，要保護自己的土地
rupture|n|rupt|a break or tear in something|破裂
erupt|v|rupt|to break out or burst out suddenly|爆發，一下子破開衝出來
interrupt|v|rupt|to break into someone's talk and stop it|打斷別人說話
abrupt|adj|rupt|sudden, like something breaking off|突然的，像突然斷掉
extract|v|tract|to pull something out of a place|拔出來、取出來
distract|v|tract|to pull someone's attention away|讓人分心，把注意力拉走
detract|v|tract|to pull down the value of something|減損，把價值往下拉
distraction|n|tract|a thing that pulls your attention away|讓人分心的東西
dictate|v|dict|to speak words for someone to write|聽寫，唸出來讓別人寫
dictionary|n|dict|a book that tells the meanings of words|字典
verdict|n|dict|a decision spoken in a court|判決，在法庭上說出來的決定
edict|n|dict|an official order spoken by a ruler|命令，國王說出來的規定
aquatic|adj|aqua|living or growing in water|水生的，住在水裡的
aquarium|n|aqua|a tank of water for keeping animals|水族箱、水族館
aquanaut|n|aqua|a person who works deep under the water|在水底下工作的人
aquamarine|n|aqua|a blue-green color like sea water|海水藍，像海水的顏色`,
    X: [['v', 'aqua', 'to cover something with water'], ['v', 'terr', 'to travel across a piece of land'], ['adj', 'tract', 'able to pull heavy things'], ['adj', 'dict', 'using clear words to speak']] };
  const GREEK = { R: { bio: ['life', '生命'], phon: ['sound', '聲音'], scope: ['see', '看'], graph: ['write', '寫'], meter: ['measure', '測量'], tele: ['far', '遠'] },
    W: `
biography|n|bio graph|a written story of a person's life|傳記，把一個人的一生寫下來
symbiotic|adj|bio|describing living things living together|共生的，兩種生物住在一起
amphibious|adj|bio|able to live on land and in water|水陸兩棲的
telephone|n|tele phon|a machine that sends sounds far away|電話，把聲音傳到很遠
megaphone|n|phon|a tool that makes a voice sound louder|大聲公，讓聲音變大
saxophone|n|phon|an instrument with a deep, smooth sound|薩克斯風，一種樂器
symphony|n|phon|a long piece of music with many sounds together|交響曲，很多聲音合在一起
telescope|n|tele scope|a tool for seeing things far away|望遠鏡，看很遠的東西
microscope|n|scope|a tool for seeing very small things|顯微鏡，看很小的東西
kaleidoscope|n|scope|a tube for seeing colorful patterns that change|萬花筒，看彩色的圖案
calligraphy|n|graph|the art of writing beautiful letters|書法，把字寫得很美
autograph|n|graph|a famous person's name that he or she writes for you|親筆簽名
telegraph|n|tele graph|a system for sending written messages far away|電報，把寫的訊息傳到很遠
television|n|tele|a machine that shows pictures sent from far away|電視，畫面從很遠的地方傳來
telemarketing|n|tele|selling things by calling people who are far away|電話行銷，打電話賣東西給遠方的人
thermometer|n|meter|a tool for measuring temperature|溫度計，測量溫度
diameter|n|meter|a measurement across the center of a circle|直徑，量圓的中間有多寬
speedometer|n|meter|a tool in a car for measuring speed|時速表，測量速度
centimeter|n|meter|a small unit for measuring length|公分，量長度的小單位
kilometer|n|meter|a unit for measuring long roads|公里，量長路的單位`,
    X: [['adj', 'phon', 'able to make many different sounds'], ['adj', 'scope', 'able to see in the dark'], ['adj', 'meter', 'easy to measure'], ['adj', 'graph', 'written in beautiful letters'], ['adj', 'tele', 'coming from a place far away']] };

  const QA = { meaning: '這個 root 是什麼意思？', which: '哪一個 root 是這個意思？', word: '哪一個字跟這個意思有關？' };
  /* 從別的 root 各拿一個，固定輪流（不是亂數，題目每次一樣） */
  const take = (list, i, n) => { const out = []; for (let k = 0; out.length < n && k < list.length; k++) { const x = list[(i * 3 + k) % list.length]; if (!out.includes(x)) out.push(x); } return out; };
  const NEAR = { scope: ['television'], tele: ['kilometer', 'telemarketing'], phon: ['television', 'telemarketing'] };   // 沒有這個 root、可是意思也沾得上邊 → 不拿來當錯的選項
  function rootBank(n, S) {
    const R = Object.keys(S.R), W = lines(S.W).map(([w, pos, r, def, zh]) => ({ w, pos, r: r.split(' '), def, zh })), out = [], add = (g, i, o) => out.push({ id: 'w' + n + g + i, g, kind: 'mc', ...o });
    R.forEach((r, i) => { const o = R.filter(x => x !== r);
      add('rm', i, { c: r, ask: QA.meaning, s: '*' + r + '*', opts: [S.R[r][0]].concat(take(o, i, 3).map(x => S.R[x][0])), ans: S.R[r][0], why: `${r}＝${S.R[r][0]}（${S.R[r][1]}）` });
      add('rm', i + 'b', { c: r, ask: QA.which, s: S.R[r][0], opts: [r].concat(take(o, i + 1, 3)), ans: r, why: `${r}＝${S.R[r][0]}（${S.R[r][1]}）` });
      W.filter(x => x.r.includes(r)).slice(0, 3).forEach((x, j) => { const bad = take(o.filter(y => !x.r.includes(y)), i + j, 3).map((y, k) => { const ws = W.filter(z => z.r.includes(y) && !z.r.includes(r) && !(NEAR[r] || []).includes(z.w)); return ws[(i + j + k) % ws.length].w; });
        if (new Set(bad).size === 3) add('rw', i + '-' + j, { c: r, ask: QA.word, s: S.R[r][0], opts: [x.w].concat(bad), ans: x.w, why: `${x.w} 裡面有 ${r}＝${S.R[r][0]}（${S.R[r][1]}）` }); }); });
    W.forEach((x, i) => { const o = R.filter(y => !x.r.includes(y)), pool = (y) => W.filter(z => z.pos === x.pos && z.r.includes(y) && !z.r.some(q => x.r.includes(q))).map(z => z.def).concat(S.X.filter(z => z[0] === x.pos && z[1] === y).map(z => z[2]));
      const bad = []; take(o.filter(y => pool(y).length), i, 9).forEach((y, k) => { const p = pool(y).filter(d => !bad.includes(d)); if (bad.length < 3 && p.length) bad.push(p[(i + k) % p.length]); });
      add('rd', i, { c: x.r[x.r.length - 1], long: true, ask: `What does “${x.w}” mean?`, s: '*' + x.w + '*', opts: [x.def].concat(bad), ans: x.def, why: `${x.r.map(r => `${r}＝${S.R[r][0]}`).join('，')} → ${x.w}：${x.zh}` }); });
    return out;
  }
  let memo = null;
  function banks() {
    if (memo) return memo;
    const b0 = [], word = (s) => s.match(/\*(.+)\*/)[1], low = (s) => s.toLowerCase();
    [['ow', OW, BADOW, 'cow'], ['oi', OI, BADOI, 'boy']].forEach(([c, T, odd, like]) => { const L = T.trim().split('\n'), W = L.map(s => low(word(s)));
      L.forEach((s, i) => { const t = W[i], a = W[(i + 4) % W.length], bad = take(odd, i, 3);
        b0.push({ id: 'w0' + c + i, g: 'dv', c, w: t, kind: 'mc', ask: '畫線的字，跟哪一個字的母音唸起來一樣？', s, opts: [a].concat(bad), ans: a, hear: t,
          why: `${t}、${a} 都唸 ${c}（像 ${like}）；${bad.map(x => `${x} 唸 ${ODD[x]}`).join('，')}` }); }); });
    const b1 = [], b2 = [];
    lines(PL).forEach(([s, p, r, x, sen, f], i) => { const bad = x.split(', ');
      b1.push({ id: 'w1a' + i, g: 'sp', c: r, w: s, kind: 'type', ask: 'Singular → Plural　寫出複數', s: '*' + s + '*', ans: p, ok: [p], opts: [p].concat(bad), why: PLW[r] });
      b1.push({ id: 'w1b' + i, g: 'ps', c: r, w: s, kind: 'type', ask: 'Plural → Singular　寫出單數', s: '*' + p + '*', ans: s, ok: [s], opts: [s, r === 's' || r === 'vy' ? p.slice(0, -1) + 'e' : p.slice(0, -1), p], why: `${s} → ${p}：${PLW[r]}` });
      b1.push({ id: 'w1c' + i, g: 'se', c: f, w: s, kind: 'type', ask: '看句子，填單數還是複數？', s: `${sen} (${s})`, ans: f === 'p' ? p : s, ok: [f === 'p' ? p : s], opts: [s, p, bad[0]], why: f === 'p' ? `這裡不只一個 → 用複數 ${p}（${PLW[r]}）` : `這裡只有一個 → 用單數 ${s}` }); });
    lines(IR).forEach(([s, p, r, x], i) => { const key = ['us', 'ae', 'same'].includes(r), bad = x.split(', ');
      b2.push({ id: 'w2a' + i, g: key ? 'ik' : 'io', c: r, w: s, kind: 'type', ask: 'Singular → Plural　寫出複數', s: '*' + s + '*', ans: p, ok: [p], opts: [p].concat(bad), why: IRW[r] });
      b2.push({ id: 'w2b' + i, g: key ? 'ik' : 'io', c: r, w: s, kind: 'type', ask: 'Plural → Singular　寫出單數', s: '*' + p + '*', ans: s, ok: [s], opts: r === 'same' ? [s].concat(bad) : [s, p, bad[0]], why: `${s} → ${p}：${IRW[r]}` }); });
    return (memo = [b0, b1, b2, rootBank(3, LATIN), rootBank(4, GREEK)]);
  }
  const STAGES = [
    { id: 'gw1', tab: 'oi / ow', name: 'Vowel Diphthongs (oi, oy, ou, ow)', zh: 'Vowel Diphthongs', want: { dv: 20 } },
    { id: 'gw2', tab: 'Plurals', name: 'Plurals', zh: 'Plurals', want: { sp: 7, ps: 7, se: 6 } },
    { id: 'gw3', tab: 'Irregular', name: 'Irregular Plurals', zh: 'Irregular Plurals', want: { ik: 10, io: 10 } },
    { id: 'gw4', tab: 'Latin Roots', name: 'Latin Roots', zh: 'Latin Roots', want: { rm: 5, rw: 4, rd: 11 } },
    { id: 'gw5', tab: 'Greek Roots', name: 'Greek Roots', zh: 'Greek Roots', want: { rm: 5, rw: 4, rd: 11 } },
  ];
  const rows = (S) => Object.keys(S.R).map(r => [r, `*${S.R[r][0]}* ${S.R[r][1]}`, lines(S.W).filter(x => x[2].split(' ').includes(r)).map(x => x[0]).slice(0, 4).join(', ')]);
  const irr = (k) => lines(IR).filter(x => x[2] === k);
  const NOTES = [
    [{ t: '兩種音，各有兩種拼法', grid: true, show: [
        { head: 'ow', zh: '像 cow', w: [['clown', 'ow', 'a'], ['shout', 'ou', 'b']], say: 'ou 和 ow 都可以唸這個音。' },
        { head: 'oi', zh: '像 boy', w: [['boil', 'oi', 'a'], ['royal', 'oy', 'b']], say: 'oi 和 oy 唸起來一樣。' }] },
      { t: '不要只看拼字，要唸出來！', star: true, show: [
        { w: [['shout', '唸 ow', 'a'], ['soup', '唸 oo', 'c'], ['young', '唸 uh', 'c']], say: '三個字都有 ou，可是只有 shout 唸 ow。考試就是考這個。' }],
        rows: [['ow（像 cow）', '*coward, tower, allow, sour, ouch, mountain*'], ['oi（像 boy）', '*point, noisy, choice, enjoy, loyal, voyage*'], ['唸 oh', 'snow, lower, yellow, though, shoulder'], ['唸 oo', 'soup, youth, through'], ['唸 uh', 'young, touch, cousin, couple, enough']] }],
    [{ t: '單數 → 複數', grid: true, show: [
        { head: '直接加 s', zh: '大部分的字', w: [['service', '', 'b'], ['services', '＋s', 'a']], arrows: [[0, 1]] },
        { head: '加 es', zh: '結尾是 s、x、ch', w: [['fox', '', 'b'], ['foxes', '＋es', 'a']], arrows: [[0, 1]], say: 'classes, sandwiches, viruses, gases, lenses' },
        { head: 'y 變 ies', zh: 'y 前面是子音', w: [['city', 't＋y', 'b'], ['cities', 'y → ies', 'a']], arrows: [[0, 1]], say: 'galaxies, families, berries, skies' },
        { head: 'y 不變，加 s', zh: 'y 前面是母音', w: [['donkey', 'e＋y', 'b'], ['donkeys', '＋s', 'a']], arrows: [[0, 1]], say: 'journeys' }] },
      { t: '複數 → 單數，要小心', star: true, show: [
        { w: [['lenses', '複數', 'b'], ['lens', '拿掉 es', 'a']], arrows: [[0, 1]], say: 'lens、gas、virus 本來就有 s，不可以連 s 也拿掉。' },
        { w: [['colonies', '複數', 'b'], ['colony', 'ies → y', 'a']], arrows: [[0, 1]], say: '看到 ies，要變回 y。' }] }],
    [{ t: '最常考的三種', star: true, show: [
        { head: 'us → i', w: [['cactus', '單數', 'b'], ['cacti', '複數', 'a']], arrows: [[0, 1]], say: irr('us').map(x => `${x[0]} → ${x[1]}`).join('、') },
        { head: 'a → ae', w: [['antenna', '單數', 'b'], ['antennae', '複數', 'a']], arrows: [[0, 1]], say: irr('ae').map(x => `${x[0]} → ${x[1]}`).join('、') },
        { head: '不用變', w: [['one deer', '單數', 'b'], ['ten deer', '複數', 'a']], arrows: [[0, 1]], say: irr('same').map(x => x[0]).join(', ') }] },
      { t: '其他要背的', show: [{ w: [['wolf', '單數', 'b'], ['wolves', 'f → ves', 'a']], arrows: [[0, 1]] }],
        rows: [['f → ves', irr('ves').map(x => `${x[0]} → *${x[1]}*`).join('、')], ['整個字變', irr('new').map(x => `${x[0]} → *${x[1]}*`).join('、')], ['o → oes', irr('oes').map(x => `${x[0]} → *${x[1]}*`).join('、')]] }],
    [{ t: '五個 Latin roots 的意思', star: true, rows: rows(LATIN) },
      { t: '看到 root，就猜得到意思', show: [
        { w: [['dict', 'speak 說', 'a'], ['dictate', '說出來，讓別人寫', 'b']], arrows: [[0, 1]] },
        { w: [['tract', 'pull 拉', 'a'], ['extract', '拉出來', 'b']], arrows: [[0, 1]], say: 'ex 是「出來」，所以 extract ＝ pull out。' },
        { w: [['rupt', 'break 破', 'a'], ['erupt', '破開、衝出來', 'b']], arrows: [[0, 1]] },
        { w: [['terr', 'land 土地', 'a'], ['territory', '有人管的土地', 'b']], arrows: [[0, 1]] },
        { w: [['aqua', 'water 水', 'a'], ['aquarium', '裝水養魚的地方', 'b']], arrows: [[0, 1]] }] }],
    [{ t: '六個 Greek roots 的意思', star: true, rows: rows(GREEK) },
      { t: '兩個 root 接起來，就是新的字', show: [
        { w: [['bio', 'life 人生', 'a'], ['graph', 'write 寫', 'b'], ['biography', '寫一個人的人生 → 傳記', 'c']], arrows: [[1, 2]] },
        { w: [['tele', 'far 遠', 'a'], ['scope', 'see 看', 'b'], ['telescope', '看很遠 → 望遠鏡', 'c']], arrows: [[1, 2]] },
        { w: [['tele', 'far 遠', 'a'], ['phon', 'sound 聲音', 'b'], ['telephone', '聲音傳很遠 → 電話', 'c']], arrows: [[1, 2]] }] },
      { t: '看到 meter，就是在測量', show: [
        { w: [['thermometer', '量溫度', 'a'], ['speedometer', '量速度', 'b'], ['kilometer', '量距離', 'c']], say: 'meter ＝ measure（測量）。centimeter 也是。' }] }],
  ];
  EG.add('g4ws', { WEEK: 'g4-2026F-W18', STAGES, NOTES, banks, CONJ: {}, label: 'Word Study', OPEN: false });   // OPEN false＝只有老師看得到；Alan 看過說開放才改 true（exam-sprint.js 的信也要加 Word Study）
  if (typeof module === 'object' && module.exports) module.exports = EG.forGrade('g4ws');
});
