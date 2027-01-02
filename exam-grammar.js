/* exam-grammar.js — v842 ✏️ G4 期末文法總複習（Alan 2026-12-30）
 *
 * 三關：① Complex Sentences ② Adverbs ③ Comparative & Superlative。每關先看重點，再考 20 題，80 分過關，錯的練到對。
 * 範圍是 Alan 指定的：
 *   · 連接詞只考 7 個：before after when while until（時間）、if unless（條件）
 *   · when 和 while 中文都教「當…的時候」（Alan 12/30）；while 後面一律用進行式，兩個不會放在同一題的選項裡
 *   · 逗號老師必考：連接詞放第一個字 → 後面那句前面要加逗號；放中間不用
 *   · 副詞：是不是副詞、在句子裡找出來、分 How／Where／When
 *   · 比較級：-ly 的用 more／the most；hard fast straight early wide late near far high 加 -er／-est；一定要有情境題
 * 題目一題一題寫好放在這裡，不是 AI 現場出的。要改日期就改 FROM／TO。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExamGrammar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FROM = Date.parse('2026-12-30T00:00:00+08:00'), TO = Date.parse('2027-01-07T00:00:00+08:00');   // 1/6（三）整天都還在
  const N = 20, PASS = 80, WEEK = 'g4-2026F-W18';
  const CONJ = { when: '當…的時候', while: '當…的時候', before: '在…之前', after: '在…之後', until: '直到…為止', if: '如果', unless: '除非' };

  /* ① 子句：D＝有連接詞、話還沒說完；I＝自己就是完整的句子。大小寫和句點都拿掉，不然看標點就知道答案 */
  const ID = `
D|when the lights went out
D|before the sun rises
D|unless you hurry
D|while the cat was sleeping
D|until the rain stops
D|if you feel sick
D|after we ate lunch
D|when my grandma calls
D|unless he says sorry
D|until the movie ends
I|the dog chased the ball
I|my brother is sleeping
I|we played outside after school
I|she waited for the bus
I|the rain stopped
I|it snows in winter
I|they will call us tomorrow
I|the teacher smiled at us
I|he brushed his teeth before bed
I|my sister made a cake`;
  /* 句子|答案|錯的（只放「放進去一定不通」的連接詞） */
  const CJ = `
___ I was five years old, I learned to swim.|when|until, unless
The baby always cries ___ she is hungry.|when|until, unless
Our dog barks ___ someone knocks on the door. The rest of the time, it is quiet.|when|until, unless
___ Dad was washing the car, I was cleaning the windows at the same time.|while|until, unless
Please be quiet ___ the baby is sleeping. You can talk when she wakes up.|while|until, unless
___ I was taking a shower, someone knocked on the door. I was still in the water.|while|until, after
Wash your dirty hands ___ you eat, so that your food stays clean.|before|after, unless
___ you cross the street, look left and right. Then walk.|before|after, until
First I put on my socks. Then I put on my shoes. I put on my socks ___ I put on my shoes.|before|after, until
First we ate dinner. Then we washed the plates. We washed the plates ___ we ate dinner.|after|before, unless
The ground was dry yesterday. It was wet ___ it rained last night.|after|before, until
First I brushed my teeth. Then I went to bed. I went to bed ___ I brushed my teeth.|after|before, until
Keep stirring the soup ___ it boils. When it boils, stop.|until|after, unless
We waited at the bus stop ___ the bus came. Then we got on.|until|unless, if
You can't watch TV ___ your homework is done. Finish it first.|until|after, if
___ it rains tomorrow, we will stay home. We need dry weather for the park.|if|unless, until
You will get wet ___ you forget your umbrella on a rainy day.|if|unless, until
___ you study hard, you will do well on the test.|if|unless, until
You will miss the bus ___ you run. Hurry!|unless|if, when
The plant will die ___ you water it. Plants need water.|unless|if, after
You cannot swim here ___ you wear a swimming cap. Everyone must wear one.|unless|if, while`;
  /* 逗號放哪裡：/ ＝要加逗號的地方；沒有 / ＝不用加 */
  const CM = `
When the phone rang/ I ran to the kitchen.
Before we eat dinner/ Dad washes his hands.
After the game ended/ the players shook hands.
While Mom was cooking/ I set the table.
Until the rain stops/ we will stay inside.
If you are hungry/ you can eat this apple.
Unless you wear a coat/ you will feel cold.
When my friends came over/ we played a board game.
After she fed the cat/ she went to school.
If it is sunny tomorrow/ we will go to the beach.
Before the movie started/ we bought some popcorn.
While the baby was sleeping/ everyone was quiet.
We ran inside when it started to rain.
Brush your teeth before you go to bed.
They cleaned the classroom after the party ended.
I read a book while my brother was taking a nap.
Wait here until the light turns green.
You can join us if you finish your work.
He will not come unless you call him.`;
  /* 兩句（連接詞）|對的|錯的|錯的 */
  const CB = `
I opened the door. The cat ran out. (when)|When I opened the door, the cat ran out.|When I opened the door the cat ran out.|When I opened the door. The cat ran out.
The bell rang. The students stood up. (when)|The students stood up when the bell rang.|The students stood up, when the bell rang.|The students stood up. When the bell rang.
Dad was driving the car. Mom read the map. (while)|While Dad was driving the car, Mom read the map.|While Dad was driving the car Mom read the map.|While Dad was driving the car. Mom read the map.
I set the table. My sister was making a salad. (while)|I set the table while my sister was making a salad.|I set the table, while, my sister was making a salad.|I set the table. While my sister was making a salad.
We put on our coats. We went outside. (before)|Before we went outside, we put on our coats.|Before we put on our coats, we went outside.|Before we went outside we put on our coats.
She knocked on the door. She went in. (before)|She knocked on the door before she went in.|She went in before she knocked on the door.|She knocked on the door. Before she went in.
The movie ended. We went home. (after)|After the movie ended, we went home.|After we went home, the movie ended.|After the movie ended we went home.
He finished his homework. He played games. (after)|He played games after he finished his homework.|He finished his homework after he played games.|He played games. After he finished his homework.
The snow stopped. We stayed inside. (until)|We stayed inside until the snow stopped.|The snow stopped until we stayed inside.|We stayed inside. Until the snow stopped.
The baby fell asleep. Mom sang to the baby. (until)|Mom sang to the baby until the baby fell asleep.|The baby fell asleep until Mom sang to the baby.|Mom sang to the baby, until, the baby fell asleep.
You finish your vegetables. You can have ice cream. (if)|If you finish your vegetables, you can have ice cream.|If you can have ice cream, you finish your vegetables.|If you finish your vegetables you can have ice cream.
You are tired. You should go to bed. (if)|You should go to bed if you are tired.|You are tired if you should go to bed.|You should go to bed. If you are tired.
You cannot borrow a book. You have a library card. (unless)|You cannot borrow a book unless you have a library card.|You have a library card unless you cannot borrow a book.|You cannot borrow a book. Unless you have a library card.
We will play outside. It rains. (unless)|Unless it rains, we will play outside.|Unless we will play outside, it rains.|Unless it rains we will play outside.`;

  /* ② *標起來的字* 是不是副詞 */
  const IS = `
Y|The students worked *hard* all day.|描述動詞 worked：怎麼工作？很努力
N|This chair is made of *hard* wood.|描述名詞 wood，是 adj.
Y|The horse ran *fast*.|描述動詞 ran：怎麼跑？很快
N|He drives a *fast* car.|描述名詞 car，是 adj.
Y|The guests arrived *early*.|描述動詞 arrived：什麼時候到？很早
N|We took the *early* train.|描述名詞 train，是 adj.
N|She has a *friendly* dog.|有 -ly 但描述名詞 dog，是 adj.
N|What a *lovely* garden!|有 -ly 但描述名詞 garden，是 adj.
N|My dad reads a *daily* newspaper.|有 -ly 但描述名詞 newspaper，是 adj.
N|The *silly* clown made us laugh.|有 -ly 但描述名詞 clown，是 adj.
N|The *lonely* boy sat by the window.|有 -ly 但描述名詞 boy，是 adj.
Y|The snail moved *slowly*.|描述動詞 moved：怎麼移動？慢慢地
Y|This box is *very* heavy.|描述 adj. heavy：多重？非常
Y|We *often* eat at home.|描述動詞 eat：多常？常常
Y|Walk *straight* and then turn left.|描述動詞 Walk：怎麼走？直直地
N|Draw a *straight* line on the paper.|描述名詞 line，是 adj.`;
  /* 句子|副詞（每句只有一個） */
  const FIND = `
The old man walked carefully on the ice.|carefully
The kitten is hiding upstairs.|upstairs
The happy children sang loudly.|loudly
We will visit the zoo tomorrow.|tomorrow
The friendly girl smiled warmly at me.|warmly
The soup is extremely hot.|extremely
My lazy cat never chases mice.|never
The late bus finally came.|finally
The brave man jumped high over the wall.|high
The lonely boy waited outside.|outside
The young singer performed well on the stage.|well
A strange noise suddenly woke the baby.|suddenly
The team practiced hard for the big game.|hard
The silly monkey climbed quickly up the tree.|quickly
We looked everywhere for the missing key.|everywhere
The tired runner could hardly breathe.|hardly
The mail usually comes in the morning.|usually
The tall tree fell down.|down
My big sister sometimes helps me.|sometimes`;
  /* 句子|副詞|它描述的字 */
  const MOD = `
The boy quietly closed the door.|quietly|closed
The water is very cold.|very|cold
Grandpa slowly climbed the stairs.|slowly|climbed
The test was very easy.|very|easy
The birds sang sweetly in the tree.|sweetly|sang
The little puppy ran away.|away|ran
The mountain is extremely tall.|extremely|tall
My mother always drinks tea.|always|drinks
The angry bear growled fiercely.|fiercely|growled
The movie was extremely long.|extremely|long`;
  /* 問題種類|*副詞* */
  const SORT = `
How|The nurse spoke *gently*.
How|The wind blew *fiercely*.
How|He painted the fence *badly*.
How|The team played *well*.
How|The rabbit ran *fast*.
How|She worked *hard* on her project.
How|The boy *carefully* carried the eggs.
How|The lion walked *silently* in the grass.
Where|The dog is sleeping *outside*.
Where|My bedroom is *upstairs*.
Where|The birds flew *away*.
Where|We looked *everywhere*.
Where|Please come *here*.
Where|A small shop stands *nearby*.
Where|The children are playing *inside*.
Where|The man looked *up*.
When|We went to the beach *yesterday*.
When|The show will start *soon*.
When|I will call you *later*.
When|The train arrived *early*.
When|Dad came home *late*.
When|We are having a party *tonight*.
When|Do your homework *now*.
When|Our class will plant trees *tomorrow*.
When|I *always* brush my teeth before bed.|多常
When|She *usually* walks to school.|多常
When|They *often* play basketball.|多常
When|We *sometimes* eat noodles for lunch.|多常
When|He *never* drinks coffee.|多常`;

  /* ③ 種類(字)|句子（括號＝給的形容詞）|答案；可接受的另一個寫法|另外三個錯的形式（錯題本重練用） */
  const FORM = `
hard|Ken studied for three hours. His brother studied for one hour. Ken studied ___ his brother. (hard)|harder than|more hard than, hardly than, the hardest
hard|Of all the workers, Ms. Lin works ___. She never takes a break. (hard)|the hardest|harder than, the most hard, the hardliest
fast|A cheetah runs ___ a dog. (fast)|faster than|more fast than, fastly than, the fastest
fast|Of all the swimmers, Leo swam ___ and won the gold medal. (fast)|the fastest|faster than, the most fast, the most fastly
straight|Now that the teacher is looking, Tom is sitting ___ before. (straight)|straighter than|more straight than, straightly than, the straightest
straight|Of all the soldiers, Jack stood ___. He did not bend at all. (straight)|the straightest|straighter than, the most straight, the most straightly
early|Dad gets up at 5:00. Mom gets up at 6:30. Dad gets up ___ Mom. (early)|earlier than|more early than, earlily than, the earliest
early|Of all the students, Amy came ___. The others came after her. (early)|the earliest|earlier than, the most early, the earlyest
wide|The dentist said, "That is not enough. Open your mouth ___ before." (wide)|wider than|more wide than, widelier than, the widest
wide|Of the three birds, the eagle opened its wings ___. (wide)|the widest|wider than, the most wide, the wideest
late|Ben went to bed at 11:00. Sue went to bed at 9:00. Ben went to bed ___ Sue. (late)|later than|more late than, lately than, the latest
late|Of all the guests, Mr. Wu arrived ___. Everyone else was already there. (late)|the latest|later than, the most late, the most lately
near|Amy is 1 meter from the door. Ben is 5 meters from it. Amy stands ___ Ben does. (near)|nearer than|more near than, nearly than, the nearest
near|Of all the children, Zoe sat ___ to the stage. She was in the first row. (near)|the nearest|nearer than, the most near, the most nearly
far|Leo threw the ball 20 meters. Max threw it 12 meters. Leo threw the ball ___ Max. (far)|farther than;further than|farer than, more far than, the farthest
far|Of the four frogs, the green one jumped ___. It jumped two meters. (far)|the farthest;the furthest|farther than, the farest, the most far
high|The red kite flew 25 meters above the ground. The blue kite flew 15 meters above it. The red kite flew ___ the blue kite. (high)|higher than|more high than, highly than, the highest
high|Of all the players, Ray jumped ___. No one else could touch the top of the wall. (high)|the highest|higher than, the most high, the most highly
ly|Nina made no mistakes. Tim made five. Nina wrote ___ Tim. (careful)|more carefully than|more careful than, carefullier than, the most carefully
ly|Of all the students, Eva checked her work ___. She read it three times. (careful)|the most carefully|more carefully than, the most careful, the carefullest
ly|In a library, we should talk ___ we do on the playground. (quiet)|more quietly than|more quiet than, quietlier than, the most quietly
ly|Of the five singers, Mia sang ___ and won first prize. (beautiful)|the most beautifully|more beautifully than, the most beautiful, the beautifullest
ly|Sam is tall. He can reach the top shelf ___ his little sister. (easy)|more easily than|more easy than, easilier than, the most easily
ly|Of all the knights, Sir Leo fought ___. He was not afraid of the dragon. (brave)|the most bravely|more bravely than, the most brave, the bravelyest
ly|Kate says "please" and "thank you," but Joe does not. Kate speaks ___ Joe. (polite)|more politely than|more polite than, politelier than, the most politely
ly|Of all the stars, that one shines ___. We can see it even in the city. (bright)|the most brightly;the brightest|more brightly than, the most bright, the brightlyest
ly|Bob finished in 13 seconds. Ann finished in 15 seconds. Bob ran ___ Ann. (quick)|more quickly than|more quick than, quicklier than, the most quickly
less|Max was sleepy, so he listened ___ usual and missed many words. (careful)|less carefully than|more carefully than, less careful than, the least carefully
less|Of the four speakers, Dan spoke ___. No one could understand him. (clear)|the least clearly|the most clearly, less clearly than, the least clear
less|Rita practiced only once. Amy practiced every day. Rita spoke ___ Amy. (confident)|less confidently than|more confidently than, less confident than, the least confidently
less|Of all the club members, Jay joined in ___. He came only one time. (active)|the least actively|the most actively, less actively than, the least active
irr|After a month of lessons, Ann swims ___ before. (good)|better than|gooder than, more good than, the best
irr|Of all the players, Kim played ___. She scored every point for her team. (good)|the best|better than, the goodest, the most good
irr|I had a bad cold, so I sang ___ usual. (bad)|worse than|badder than, more bad than, the worst
irr|Of all the teams, Team C played ___ and lost every game. (bad)|the worst|worse than, the baddest, the most bad`;
  /* 情境題：兩件事|對的句子|三個錯的（說反了／用了形容詞／比較級跟最高級混用） */
  const SCENE = `
Ann ran 100 meters in 15 seconds. Bob ran 100 meters in 13 seconds.|Bob ran more quickly than Ann.|Ann ran more quickly than Bob.|Bob ran more quick than Ann.|Bob ran the most quickly than Ann.
Sam got up at 6:00. Lucy got up at 7:30.|Sam got up earlier than Lucy.|Lucy got up earlier than Sam.|Sam got up more early than Lucy.|Sam got up the earliest than Lucy.
The red car stopped after 10 km. The blue car went 25 km.|The blue car went farther than the red car.|The red car went farther than the blue car.|The blue car went more far than the red car.|The blue car went the farthest than the red car.
Mei spelled every word right. Jon spelled six words wrong.|Mei spelled more carefully than Jon.|Jon spelled more carefully than Mei.|Mei spelled more careful than Jon.|Mei spelled the most carefully than Jon.
Tina trained six hours a day. Eric trained one hour a day.|Tina trained harder than Eric.|Eric trained harder than Tina.|Tina trained more hard than Eric.|Tina trained more hardly than Eric.
Ivy arrived at 8:00. Jack, Leo, and Nick all arrived before 7:30.|Ivy arrived the latest of all.|Ivy arrived the earliest of all.|Ivy arrived the most late of all.|Ivy arrived later of all.
Pam swam the pool in 20 seconds. Dora, Fay, and Gina each took more than 30 seconds.|Pam swam the fastest of all.|Dora swam the fastest of all.|Pam swam the most fast of all.|Pam swam faster of all.
Ryan said, "Could you help me, please?" Paul said, "Help me now!"|Ryan asked more politely than Paul.|Paul asked more politely than Ryan.|Ryan asked more polite than Paul.|Ryan asked the most politely than Paul.
Owen whispered. Kevin shouted across the room.|Owen spoke more quietly than Kevin.|Kevin spoke more quietly than Owen.|Owen spoke more quiet than Kevin.|Owen spoke the most quietly than Kevin.
Bella sat 2 meters from the teacher. Tom sat 9 meters from the teacher.|Bella sat nearer to the teacher than Tom.|Tom sat nearer to the teacher than Bella.|Bella sat more near to the teacher than Tom.|Bella sat the nearest to the teacher than Tom.
Grace finished the puzzle in 4 minutes. Three other children took 10 minutes each.|Grace finished the most quickly of all.|Grace finished the most slowly of all.|Grace finished the most quick of all.|Grace finished more quickly of all.
Hugo hit the ball 80 meters. Ben, Max, and Ian each hit it 50 meters.|Hugo hit the ball the farthest of all.|Ben hit the ball the farthest of all.|Hugo hit the ball the most far of all.|Hugo hit the ball farther of all.
Lena's sunflower opened to 30 cm. Mark's sunflower opened to 12 cm.|Lena's flower opened wider than Mark's.|Mark's flower opened wider than Lena's.|Lena's flower opened more wide than Mark's.|Lena's flower opened the widest than Mark's.
Nora kept her back up like a wall. Finn bent over his desk.|Nora sat straighter than Finn.|Finn sat straighter than Nora.|Nora sat more straight than Finn.|Nora sat the straightest than Finn.
Ada left the party at 10:00. Cody left the party at 8:00.|Ada left later than Cody.|Cody left later than Ada.|Ada left more late than Cody.|Ada left more lately than Cody.
The green balloon went up 50 meters. The pink balloon went up 20 meters.|The green balloon went higher than the pink one.|The pink balloon went higher than the green one.|The green balloon went more high than the pink one.|The green balloon went the highest than the pink one.
Judy got every note right on the piano. Alex played many wrong notes.|Judy played better than Alex.|Alex played better than Judy.|Judy played gooder than Alex.|Judy played more good than Alex.`;

  const lines = (s) => s.trim().split('\n').map(l => l.split('|'));
  const strip = (s) => s.replace(/\*/g, '');
  const cap = (w) => w[0].toUpperCase() + w.slice(1);
  const words = (s) => s.split(/\s+/).map(w => w.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '')).filter(Boolean);
  const ER = new Set(['hard', 'fast', 'straight', 'early', 'wide', 'late', 'near', 'far', 'high']);
  let memo = null;
  /* 一題＝{ id, g:組別, kind: mc|tap|type, ask:中文指示, s:句子, opts?, ans, ok?:[可接受], why } */
  function banks() {
    if (memo) return memo;
    const b1 = [], b2 = [], b3 = [];
    lines(ID).forEach(([a, s], i) => b1.push({ id: 'id' + i, g: 'id', kind: 'mc', ask: '這是哪一種子句？', s, opts: ['Independent', 'Dependent'], keep: true, ans: a === 'D' ? 'Dependent' : 'Independent',
      why: a === 'D' ? `開頭有連接詞 ${s.split(' ')[0]}，話還沒說完，不能自己當一句` : (/ (after|before) \w+$/.test(s) ? `「${s.match(/(after|before) \w+$/)[0]}」只是時間，後面沒有另一個句子 → 整句意思完整` : '有主詞、有動詞，意思完整，可以自己當一句') }));
    lines(CJ).forEach(([s, a, d], i) => { const f = s.startsWith('___') ? cap : (x) => x; b1.push({ id: 'cj' + i, g: 'cj', c: a, kind: 'mc', ask: '選對的連接詞', s, opts: [a].concat(d.split(', ')).map(f), ans: f(a), why: `${a}＝${CONJ[a]}` }); });
    CM.trim().split('\n').forEach((l, i) => { const c = l.toLowerCase().match(/\b(when|before|after|while|until|if|unless)\b/)[1], front = l.includes('/'), full = l.replace('/', ','), s = l.replace('/', ''), w = s.split(' ');
      const at = front ? l.split('/')[0].split(' ').length - 1 : -1, put = (k) => w.map((x, j) => (j === k ? x + ',' : x)).join(' '), mid = w.findIndex(x => x.toLowerCase() === c);
      b1.push({ id: 'cm' + i, g: 'cm', c: front ? 'front' : 'mid', kind: 'comma', ask: '這句要加逗號嗎？要加的話，點逗號前面的那個字', s, at, ans: full, opts: front ? [full, s, put(0)] : [full, put(mid - 1), put(mid)],
        why: front ? `${w[0]} 放第一個字 → 後面那句「${w.slice(at + 1, at + 3).join(' ')}…」前面要加逗號` : `${c} 放在中間 → 不用加逗號` }); });
    lines(CB).forEach(([s, r, x, y], i) => { const c = s.match(/\((\w+)\)$/)[1]; b1.push({ id: 'cb' + i, g: 'cb', c, kind: 'mc', long: true, ask: '合併成一句，哪一個意思和標點都對？', s, opts: [r, x, y], ans: r,
      why: r.toLowerCase().startsWith(c) ? `${c}＝${CONJ[c]}。連接詞放句首，兩句中間要加逗號` : `${c}＝${CONJ[c]}。連接詞放中間，不用加逗號，也不能用句點切開` }); });
    lines(IS).forEach(([a, s, why], i) => b2.push({ id: 'is' + i, g: 'is', kind: 'mc', ask: '畫線的字是 adv. 還是 adj.？', s, opts: ['adv.', 'adj.'], keep: true, ans: a === 'Y' ? 'adv.' : 'adj.', why }));
    lines(FIND).forEach(([s, a], i) => b2.push({ id: 'fi' + i, g: 'fi', kind: 'tap', ask: '點出句子裡的 adverb', s, ans: a, why: `${a} 是 adverb` }));
    lines(MOD).forEach(([s, a, m], i) => b2.push({ id: 'mo' + i, g: 'mo', kind: 'tap', ask: `「${a}」在描述哪個字？點那個字`, s: s.replace(new RegExp('\\b' + a + '\\b'), '*' + a + '*'), ans: m, why: `${a} 描述的是 ${m}` }));
    const Q = { How: '怎麼做？', Where: '在哪裡？', When: '什麼時候？' };
    lines(SORT).forEach(([a, s, f], i) => b2.push({ id: 'so' + i, g: 'so', c: f || a, kind: 'mc', ask: '畫線的 adverb 回答哪個問題？', s, opts: ['How', 'Where', 'When'], keep: true, ans: a, why: `${s.match(/\*(.+)\*/)[1]} 在說「${f ? '多常？」，跟時間有關 → When' : Q[a] + '」'}` }));
    lines(FORM).forEach(([g, s, a, d], i) => { const ok = a.split(';'); b3.push({ id: 'fo' + i, g: ER.has(g) ? 'er' : 'ly', c: g, kind: 'type', ask: '改成 adverb 的 comparative（比較級）或 superlative（最高級），記得加 than 或 the', s, ans: ok[0], ok, opts: [ok[0]].concat(d.split(', ')),
      why: ER.has(g) ? `${g} 的 adverb 還是 ${g}，不加 -ly，直接用 -er／-est` : g === 'less' ? '意思是「比較不…／最不…」→ 用 less／the least' : g === 'irr' ? (/\(good\)/.test(s) ? 'good → well → better → the best' : 'bad → badly → worse → the worst') : '先改成 -ly 的 adverb，再加 more／the most' }); });
    lines(SCENE).forEach(([s, r, ...x], i) => b3.push({ id: 'sc' + i, g: 'sc', kind: 'mc', long: true, ask: '哪一句完全正確？', s, opts: [r].concat(x), ans: r, why: / of all\./.test(r) ? '跟大家比（of all）→ 用最高級 the …est／the most …' : '兩個人比 → 用比較級＋than，還要看清楚誰贏' }));
    return (memo = [b1, b2, b3]);
  }
  const STAGES = [
    { id: 'gf1', name: 'Complex Sentences', zh: 'Complex Sentence', want: { id: 4, cj: 7, cm: 5, cb: 4 } },
    { id: 'gf2', name: 'Adverbs', zh: 'Adverb', want: { is: 5, fi: 5, mo: 3, so: 7 } },
    { id: 'gf3', name: 'Adverb: Comparative & Superlative', zh: 'Adverb Comparative', want: { er: 9, ly: 4, sc: 7 } },
  ];
  /* 每關的重點（考前先看）。Alan 12/31：每一條都要有螢光筆＋箭頭的小動畫。
     show＝會動的例句：w:[字, 下面的小標, 螢光筆顏色 a黃 b橘 c藍]；arrows:[[從第幾段, 指到第幾段]]；head/zh＝標題；say＝一句說明 */
  const NOTES = [
    [{ t: '兩種子句', show: [
        { w: [['The rain stopped.', '意思完整', 'b']], say: '可以自己當一句 → Independent clause' },
        { w: [['when', '連接詞', 'a'], ['the rain stopped', '然後呢？話還沒說完', 'b']], arrows: [[0, 1]], say: '前面多了連接詞，不能自己當一句 → Dependent clause' }] },
      { t: '時間的連接詞', show: [
        { head: 'before', zh: '在…之前', w: [['Wash your hands', '先', 'b'], ['before', '', 'a'], ['you eat.', '後', 'c']], arrows: [[0, 2]] },
        { head: 'after', zh: '在…之後', w: [['We went home', '後', 'c'], ['after', '', 'a'], ['the movie ended.', '先', 'b']], arrows: [[2, 0]] },
        { head: 'when', zh: '當…的時候', w: [['When', '', 'a'], ['the bell rang,', '當這個時候', 'b'], ['we stood up.', '做這件事', 'c']], arrows: [[1, 2]] },
        { head: 'while', zh: '當…的時候', w: [['Dad cooked', '做這件事', 'c'], ['while', '', 'a'], ['I was setting the table.', '當這個時候', 'b']], arrows: [[2, 0]] },
        { head: 'until', zh: '直到…為止', w: [['We waited', '一直等', 'b'], ['until', '', 'a'], ['the bus came.', '到這時候停', 'c']], arrows: [[0, 2]] }] },
      { t: '條件的連接詞', show: [
        { head: 'if', zh: '如果', w: [['If', '', 'a'], ['it rains,', '如果這樣', 'b'], ['we will stay home.', '就會這樣', 'c']], arrows: [[1, 2]] },
        { head: 'unless', zh: '除非（＝如果不…）', w: [['You will be late', '就會這樣', 'c'], ['unless', '', 'a'], ['you hurry.', '如果不這樣', 'b']], arrows: [[2, 0]] }] },
      { t: '逗號（老師必考！）', star: true, show: [
        { w: [['When', '第一個字', 'a'], ['I got home'], [',', '加逗號', 'b'], ['it was dark.']], arrows: [[0, 2]], say: '連接詞放第一個字 → 後面那句前面，要加逗號。' },
        { w: [['It was dark'], ['when', '放中間', 'a'], ['I got home.']], say: '連接詞放中間 → 不用加逗號。' }] }],
    /* Alan 的教法：先講 adverb 描述動詞 → 對比 She is beautiful → 三大類（考到的時間字列齊）→ 補充描述 adj.（very、extremely）→ adj.、adv. 長一樣的字 */
    [{ t: 'Adverb 主要描述動詞（verb）', star: true, show: [
        { w: [['She'], ['sings', '動詞 verb', 'b'], ['beautifully.', 'adverb', 'a']], arrows: [[2, 1]], say: 'beautifully 在描述 sings：她「怎麼唱」？唱得很美。所以 beautifully 是 adverb。' },
        { ask: '那這一句為什麼不用加 -ly？', w: [['She', '人', 'b'], ['is'], ['beautiful.', '形容詞 adjective', 'c']], arrows: [[2, 0]], say: '因為 beautiful 在描述 She（她這個人），不是在描述動作。所以 beautiful 是 adjective（形容詞），不加 -ly。' }] },
      { t: 'Adverb 分成三大類', grid: true, show: [
        { head: 'How', zh: '怎麼做？', w: [['The boy'], ['walked', '動詞', 'b'], ['slowly.', '怎麼走？', 'a']], arrows: [[2, 1]], say: 'slowly, carefully, hard, well' },
        { head: 'Where', zh: '在哪裡？', w: [['The dog'], ['sleeps', '動詞', 'b'], ['outside.', '在哪裡睡？', 'a']], arrows: [[2, 1]], say: 'here, outside, upstairs, away' },
        { head: 'When', zh: '什麼時候？', w: [['The bus'], ['came', '動詞', 'b'], ['early.', '什麼時候來？', 'a']], arrows: [[2, 1]], say: 'now, soon, later, early, late, yesterday, tonight, tomorrow' },
        { head: 'When', zh: '多常？', w: [['He'], ['never', '多常喝？', 'a'], ['drinks', '動詞', 'b'], ['coffee.']], arrows: [[1, 2]], say: 'always, usually, often, sometimes, never' }] },
      { t: '補充：Adverb 也可以描述形容詞（adj.）', show: [
        { w: [['The soup is'], ['very', 'adverb', 'a'], ['hot.', '形容詞 adjective', 'c']], arrows: [[1, 2]], say: 'very 在描述 hot：「多燙」？非常燙。說「程度」的 adverb 主要有 very 和 extremely。' }] },
      { t: '小心陷阱', show: [
        { w: [['He drives a'], ['fast', 'adj.', 'c'], ['car.', '名詞', 'b']], arrows: [[1, 2]] },
        { w: [['He'], ['drives', '動詞', 'b'], ['fast.', 'adv.', 'a']], arrows: [[2, 1]], say: '這 9 個字可以是 adj.，也可以是 adv.，兩個長得一樣，不用加 -ly：hard, fast, straight, early, wide, late, near, far, high' }] }],
    [{ t: '一般的 adverb（-ly）', show: [
        { head: '兩個比', zh: 'more ＋ adverb ＋ than', w: [['Bob', '', 'c'], ['ran'], ['more quickly', 'more ＋ adverb', 'a'], ['than', '不要忘記', 'b'], ['Ann.', '', 'c']], arrows: [[0, 4]] },
        { head: '跟大家比', zh: 'the most ＋ adverb', w: [['Eva wrote'], ['the most carefully', 'the most ＋ adverb', 'a'], ['of all.', '跟大家比', 'b']], arrows: [[2, 1]] },
        { head: '比較不…', zh: 'less ＋ adverb ＋ than', w: [['He', '現在', 'c'], ['spoke'], ['less clearly', 'less ＋ adverb', 'a'], ['than', '不要忘記', 'b'], ['before.', '以前', 'c']], arrows: [[0, 4]], say: '最不… → the least ＋ adverb' }] },
      { t: '這 9 個不加 -ly，直接加 -er、-est', show: [
        { w: [['hard', 'adverb', 'c'], ['harder than', '兩個比', 'a'], ['the hardest', '跟大家比', 'b']], arrows: [[0, 1], [1, 2]] }],
        rows: [['hard', 'hard*er* than', 'the hard*est*'], ['fast', 'fast*er* than', 'the fast*est*'], ['straight', 'straight*er* than', 'the straight*est*'], ['early', 'earl*ier* than', 'the earl*iest*'], ['wide', 'wid*er* than', 'the wid*est*'], ['late', 'lat*er* than', 'the lat*est*'], ['near', 'near*er* than', 'the near*est*'], ['far', 'fa*rther* than', 'the fa*rthest*'], ['high', 'high*er* than', 'the high*est*']] },
      { t: '特別的兩個', show: [
        { w: [['good', 'adj.', 'c'], ['well', 'adverb', 'b'], ['better than', '兩個比', 'a'], ['the best', '跟大家比', 'a']], arrows: [[0, 1], [1, 2], [2, 3]] },
        { w: [['bad', 'adj.', 'c'], ['badly', 'adverb', 'b'], ['worse than', '兩個比', 'a'], ['the worst', '跟大家比', 'a']], arrows: [[0, 1], [1, 2], [2, 3]] }] }],
  ];
  /* v855：同一套選題／批改給不同年級用。G4 在這個檔；G6 在 exam-grammar-g6.js（ExamGrammar.add） */
  const sets = {};
  function make(grade, { WEEK, STAGES, NOTES, banks, CONJ, label, OPEN }) {
  const isOn = (g, at) => { const t = at === undefined ? Date.now() : at; return g === grade && t >= FROM && t < TO; };
  const p2 = (n) => String(n).padStart(2, '0');
  const keyOf = (n, at) => { const d = new Date(at === undefined ? Date.now() : at); return `${WEEK}_chal-${STAGES[n].id}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };
  const passed = (prog, n) => { const pre = `${WEEK}_chal-${STAGES[n].id}-`; return Object.keys(prog || {}).some(k => k.startsWith(pre) && prog[k] && prog[k].done); };
  const nextStage = (prog) => { const i = STAGES.findIndex((_, n) => !passed(prog, n)); return i < 0 ? null : i; };
  const shuffle = (a, rnd) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const deal = (q, R) => ({ ...q, opts: q.opts ? (q.keep ? q.opts : shuffle(q.opts, R)) : null });
  /* 出 20 題：每種題型固定幾題；同一種裡先出沒看過的、上次錯的；7 個連接詞和 8 個不規則字輪流，不會一直考同一個。
     題型照順序放在一起（不要每一題換一種做法），由簡單到難。 */
  function pick(n, mem, rnd) {
    const R = rnd || Math.random, m = mem || {}, seen = m.q || {}, bad = m.x || {}, out = [], ws = new Set();   // ws：同一個字不在同一份考卷出兩次（q.w；單數→複數、複數→單數會互相洩答案）
    Object.entries(STAGES[n].want).forEach(([g, cnt]) => {
      const pool = shuffle(banks()[n].filter(q => q.g === g), R).sort((a, b) => (bad[b.id] || 0) - (bad[a.id] || 0) || (seen[a.id] || 0) - (seen[b.id] || 0));
      const got = [], used = {};
      for (let round = 0; got.length < cnt && round < 30; round++) for (const q of pool) if (got.length < cnt && !got.includes(q) && (used[q.c || q.id] || 0) <= round && !(q.w && ws.has(q.w))) { got.push(q); if (q.w) ws.add(q.w); used[q.c || q.id] = (used[q.c || q.id] || 0) + 1; }
      shuffle(got, R).forEach(q => out.push(deal(q, R)));
    });
    return out;
  }
  const redo = (n, wrong, rnd) => { const R = rnd || Math.random, ids = new Set(wrong.map(q => q.id)); return banks()[n].filter(q => ids.has(q.id)).map(q => deal(q, R)); };
  function remember(mem, qs, wrongIds) {
    const m = { q: { ...((mem || {}).q) }, x: { ...((mem || {}).x) } }, w = new Set(wrongIds);
    qs.forEach(q => { m.q[q.id] = (m.q[q.id] || 0) + 1; if (w.has(q.id)) m.x[q.id] = 1; else delete m.x[q.id]; });
    return m;
  }
  /* 打字的：大小寫、前後空白、句點不計較 */
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const right = (q, a) => (q.kind === 'type' ? q.ok.map(norm).includes(norm(a)) : a === q.ans);   // 逗號題：答案＝放好逗號的整句
  /* 打錯時多講一句：差在哪裡 */
  function hint(q, a) {
    if (q.kind !== 'type') return '';
    const x = norm(a), ok = q.ok.map(norm);
    if (ok.some(o => o === x + ' than')) return '就差一個 than！';
    if (ok.some(o => o === 'the ' + x)) return '就差一個 the！';
    if (/ than$/.test(ok[0]) && /^the /.test(x)) return '兩個在比 → 用比較級＋than';
    if (/^the /.test(ok[0]) && / than$/.test(x)) return '跟大家比 → 用最高級，前面加 the';
    return '';
  }
  /* 錯題本用的四個選項 */
  function choicesOf(q) {
    if (q.kind !== 'tap') return q.opts;   // 逗號題＝整句比較
    const others = Array.from(new Set(words(q.s.replace(/\*[^*]+\*/g, ' ')))).filter(w => w !== q.ans && !/^(the|a|an|is|was|are|at|in|on|of|for|to|we|my|me|up|over)$/i.test(w));
    return [q.ans].concat(others.slice(0, 3));
  }
  return { grade, label: label || '文法', OPEN: OPEN !== false, FROM, TO, N, PASS, WEEK, STAGES, NOTES, CONJ, banks, isOn, keyOf, passed, nextStage, pick, redo, remember, right, hint, words, strip, choicesOf };
  }
  sets.g4 = make('g4', { WEEK, STAGES, NOTES, banks, CONJ });
  return Object.assign({}, sets.g4, { add: (g, spec) => { sets[g] = make(g, spec); }, forGrade: (g) => sets[g] || null });
});
