/* exam-grammar-g6.js — v855 ✏️ G6 期末文法總複習（Alan 2027-01-02 給的「Phrases & Clauses」考卷）
 *
 * 兩大塊五關：Phrase ① Adjective & Adverb Phrase ② Appositive Phrase；Clause ③ Adjective Clause ④ Adverb Clause ⑤ Compound-Complex。
 *   · 題型照考卷 Part A～G，句子都是重寫的，沒有照抄考卷原句
 *   · 連接詞只考考卷上的 10 個（while since because in order that before unless although until so that if）
 *   · while 中文教「當…的時候」、後面用進行式（跟 G4 一樣）；so that／in order that 意思一樣，不放在同一題
 *   · who／which／whose 選一個；that 另外在合併句子裡考（that 前面不加逗號）
 * 選題、批改、存紀錄都用 exam-grammar.js 那一套。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./exam-grammar.js')); else factory(root.ExamGrammar);
})(typeof self !== 'undefined' ? self : this, function (EG) {
  const CONJ = { while: '當…的時候', since: '自從', because: '因為', 'in order that': '為了讓', 'so that': '這樣才能', before: '在…之前', unless: '除非（＝如果不…）', although: '雖然', until: '直到…為止', if: '如果' };
  const lines = (s) => s.trim().split('\n').map(l => l.split('|'));
  const cap = (w) => w[0].toUpperCase() + w.slice(1);

  /* ═ ① Adjective & Adverb Phrase ═ 句子|phrase|錯|錯 */
  const PP = `
The lamp on the desk is broken.|on the desk|The lamp on|is broken
The students walked quietly across the bridge.|across the bridge|walked quietly|quietly across
During the storm, the lights went out.|During the storm|the lights|went out
The girl in the yellow raincoat smiled.|in the yellow raincoat|the yellow raincoat|The girl in
My uncle fixed the fence with a hammer.|with a hammer|fixed the fence|a hammer
Despite the rain, the match continued.|Despite the rain|the rain|the match continued
The shop beside the bakery sells toys.|beside the bakery|sells toys|The shop beside
A small bird landed on the windowsill.|on the windowsill|landed on|A small bird
The story about the lost prince was exciting.|about the lost prince|the lost prince|was exciting
Without a flashlight, we could not see the path.|Without a flashlight|could not see|the path`;
  /* 種類|句子|它描述的字|（adv.）它在說什麼 */
  const AA = `
adj|The cup *on the top shelf* is very old.|cup
adj|The boy *with the blue backpack* is my cousin.|boy
adj|The road *along the river* is narrow.|road
adj|The concert *after lunch* was fantastic.|concert
adj|The cover *of this book* is torn.|cover
adj|The picture *above the sofa* looks new.|picture
adv|The cat slept *under the table*.|slept|在哪裡睡
adv|The farmer dug the hole *with a shovel*.|dug|怎麼挖
adv|*After school*, the boys played soccer.|played|什麼時候踢
adv|The frog jumped *into the pond*.|jumped|跳到哪裡
adv|The baby cried *during the movie*.|cried|什麼時候哭
adv|*Without a key*, Jason could not open the box.|open|在什麼情況下打不開
adv|The detective studied the footprint *with a magnifying glass*.|studied|怎麼研究
adj|The detective *with a magnifying glass* looked serious.|detective
adj|The snacks *before the game* were delicious.|snacks
adv|The players stretched *before the game*.|stretched|什麼時候伸展
adj|The bench *beneath the oak tree* was wet.|bench
adv|The campers rested *beneath the oak tree*.|rested|在哪裡休息
adj|The bicycle *behind the garage* has a flat tire.|bicycle
adv|The puppy hid *behind the garage*.|hid|躲在哪裡
adj|The flowers *beside the gate* smell sweet.|flowers
adv|The guard stood *beside the gate*.|stood|站在哪裡`;
  const MO = `
adj|The house *with the red roof* is empty.|house
adj|The teacher *from Canada* tells funny stories.|teacher
adj|The key *to the front door* is missing.|key
adj|The noise *outside the window* woke everyone.|noise
adj|The children *in the front row* laughed loudly.|children
adj|The quiz *on Friday* will be short.|quiz
adj|The letter *from my grandfather* arrived yesterday.|letter
adj|The fish *in the glass tank* are hungry.|fish
adv|The hikers climbed *over the fence*.|climbed|爬過哪裡
adv|The chef cut the bread *with a sharp knife*.|cut|怎麼切
adv|*Before breakfast*, my father walks the dog.|walks|什麼時候遛狗
adv|The kite flew *above the trees*.|flew|飛在哪裡
adv|The ducks swam *across the lake*.|swam|游過哪裡
adv|*Despite the cold*, Maria finished the race.|finished|在什麼情況下跑完
adv|The old man sat *near the fireplace*.|sat|坐在哪裡
adv|The thief escaped *through the back door*.|escaped|從哪裡逃走
adv|The actors practiced *on the stage*.|practiced|在哪裡練習`;
  /* phrase|要當哪一種|對|錯|錯 */
  const SM = `
after the ceremony|adj|The party after the ceremony was fun.|We took photos after the ceremony.|After the ceremony, the guests went home.
after the ceremony|adv|The guests went home after the ceremony.|The dinner after the ceremony was delicious.|The speech after the ceremony was too long.
near the harbor|adj|The restaurant near the harbor serves fresh fish.|The sailors live near the harbor.|Near the harbor, we saw three dolphins.
near the harbor|adv|My uncle works near the harbor.|The hotel near the harbor is expensive.|The street near the harbor was noisy.
with a red pencil|adj|The student with a red pencil sat down.|The teacher marked the mistakes with a red pencil.|I underlined the answer with a red pencil.
with a red pencil|adv|Amy drew the map with a red pencil.|The boy with a red pencil is my partner.|The girl with a red pencil raised her hand.
on the roof|adj|The cat on the roof is gray.|The workers stood on the roof.|On the roof, we watched the stars.
on the roof|adv|A heavy branch fell on the roof.|The snow on the roof is melting.|The birds on the roof are noisy.`;

  /* ═ ② Appositive Phrase ═ */
  const AF = `
Mount Fuji, the highest mountain in Japan, is covered with snow.|the highest mountain in Japan|is covered with snow|in Japan
My neighbor, a kind dentist, gave me a toothbrush.|a kind dentist|gave me a toothbrush|My neighbor
We visited Tainan, the oldest city in Taiwan.|the oldest city in Taiwan|We visited Tainan|in Taiwan
Our dog, a playful beagle, chased the mail carrier.|a playful beagle|chased the mail carrier|Our dog
The winner of the contest was Nina, a sixth-grade student.|a sixth-grade student|was Nina|of the contest
Soccer, a popular sport around the world, needs only a ball.|a popular sport around the world|around the world|needs only a ball
I finally met Mr. Lee, the new music teacher.|the new music teacher|I finally met|Mr. Lee
The cheetah, the fastest land animal, hunts during the day.|the fastest land animal|hunts during the day|during the day`;
  const AR = `
Sushi, *a famous Japanese dish*, tastes fresh.|Sushi
My brother, *a careful driver*, never speeds.|brother
The girls thanked Lily, *the captain of their team*.|Lily
The violin, *a string instrument*, is hard to play.|violin
On Sunday, we climbed Yushan, *the tallest mountain in Taiwan*.|Yushan
The museum bought a crown, *a gift from the king*.|crown
Our guide, *an expert on birds*, pointed at the nest.|guide
Grandma baked baklava, *a sweet Turkish dessert*.|baklava
Saturn, *a planet with bright rings*, is huge.|Saturn
The children fed Coco, *a friendly old horse*.|Coco`;
  /* noun|appositive|後面（沒有＝放句尾） */
  const AP = `
The Nile|a very long river|flows through Egypt.
Mrs. Chen|our school nurse|checked my temperature.
Basketball|an exciting team sport|is popular at our school.
My cat|a lazy orange tabby|sleeps all day.
Paris|the capital of France|has many museums.
The final speaker|a famous author|signed our books.
I wrote a letter to Kevin|my best friend
We had dinner at Blue Moon|a small Italian restaurant
The class read about Jupiter|the largest planet
Everyone cheered for Hannah|the youngest player`;
  /* 兩句|對|錯|錯 */
  const AB = `
The Amazon flows across South America. It is a powerful river.|The Amazon, a powerful river, flows across South America.|The Amazon, a powerful river flows across South America.|The Amazon, is a powerful river, flows across South America.
Kimchi is a spicy Korean side dish. My aunt made kimchi for dinner.|My aunt made kimchi, a spicy Korean side dish, for dinner.|My aunt made kimchi a spicy Korean side dish for dinner.|My aunt made kimchi, is a spicy Korean side dish, for dinner.
Ms. Wang is our art teacher. She designed the poster.|Ms. Wang, our art teacher, designed the poster.|Ms. Wang, our art teacher, she designed the poster.|Ms. Wang our art teacher designed the poster.
The crowd cheered for the last runner. The last runner was a brave ten-year-old girl.|The crowd cheered for the last runner, a brave ten-year-old girl.|The crowd cheered for the last runner a brave ten-year-old girl.|The crowd cheered for the last runner, was a brave ten-year-old girl.
Dr. Patel is a famous scientist. Our school invited her to give a speech.|Our school invited Dr. Patel, a famous scientist, to give a speech.|Our school invited Dr. Patel, a famous scientist, her to give a speech.|Our school invited Dr. Patel a famous scientist to give a speech.
The smallest planet in our solar system is Mercury. Mercury is very close to the sun.|Mercury, the smallest planet in our solar system, is very close to the sun.|Mercury, the smallest planet in our solar system is very close to the sun.|Mercury is the smallest planet in our solar system, is very close to the sun.
The box contains an old compass. A tool used to find directions is called a compass.|The box contains an old compass, a tool used to find directions.|The box contains an old compass a tool used to find directions.|The box contains an old compass, is a tool used to find directions.
Last summer, we visited Jiufen. It is a beautiful mountain town.|Last summer, we visited Jiufen, a beautiful mountain town.|Last summer, we visited Jiufen, it is a beautiful mountain town.|Last summer, we visited Jiufen a beautiful mountain town.
Taipei 101 is a very tall skyscraper. It attracts many tourists.|Taipei 101, a very tall skyscraper, attracts many tourists.|Taipei 101, a very tall skyscraper, it attracts many tourists.|Taipei 101, a very tall skyscraper attracts many tourists.
Leo borrowed a ukulele. A ukulele is a small guitar with four strings.|Leo borrowed a ukulele, a small guitar with four strings.|Leo borrowed a ukulele, is a small guitar with four strings.|Leo borrowed a ukulele a small guitar with four strings.`;

  /* ═ ③ Adjective Clause ═ 句子|答案|前面的 noun|後面接的字（whose 才有） */
  const RP = `
The girl ___ sits next to me is from Japan.|who|girl
The doctor ___ helped my grandfather was very patient.|who|doctor
My uncle, ___ lives in Tokyo, calls us every week.|who|uncle
I thanked the driver ___ found my wallet.|who|driver
The man ___ we met at the airport is a pilot.|who|man
This is the bus ___ goes to the zoo.|which|bus
The library, ___ opened in 1998, has a new roof.|which|library
The cake ___ my sister baked was delicious.|which|cake
Our classroom, ___ is on the third floor, gets very hot.|which|classroom
I lost the umbrella ___ my aunt gave me.|which|umbrella
The boy ___ bike was stolen called the police.|whose|boy|bike
The singer ___ voice is beautiful won the prize.|whose|singer|voice
I know a girl ___ father is a firefighter.|whose|girl|father
Mr. Hill, ___ son is in my class, coaches the team.|whose|Mr. Hill|son
The dog ___ leg was hurt is getting better.|whose|dog|leg`;
  const F3 = `
The boy who lost his dog cried.|who lost his dog|The boy who|his dog cried
The soup that Mom made is too salty.|that Mom made|The soup that|is too salty
Our coach, whose voice is loud, never needs a microphone.|whose voice is loud|never needs a microphone|Our coach
I still have the letter that you wrote.|that you wrote|I still have the letter|the letter that
The tent, which has a hole, is useless.|which has a hole|is useless|The tent
The woman whose car broke down waited for help.|whose car broke down|The woman whose car|waited for help
Ms. Reed, who speaks four languages, travels often.|who speaks four languages|travels often|four languages`;
  const DN = `
The book *that I borrowed* is about sharks.|book
The woman *who teaches piano* lives upstairs.|woman
The phone *that my dad bought* is broken.|phone
I miss the friend *who moved to Canada*.|friend
The student *whose poem won* looked shy.|student
We ate at a restaurant *that serves noodles*.|restaurant
My bike, *which is ten years old*, still works.|bike
The boy *whose shoes are wet* slipped.|boy
The movie *that we watched* made us cry.|movie
She hugged the nurse *who had helped her*.|nurse`;
  const CC = `
Y|My mother who is a nurse works at night.|媽媽只有一個，不看後面那段也知道是誰 → 要加逗號
Y|Taipei which is the capital of Taiwan is a busy city.|Taipei 是名字，已經知道是哪裡 → 要加逗號
Y|Mr. Davis who teaches math wears glasses.|Mr. Davis 是名字，已經知道是誰 → 要加逗號
Y|The Eiffel Tower which is in Paris attracts many visitors.|The Eiffel Tower 是名字，已經知道是哪一個 → 要加逗號
Y|Emma whose brother is in my class plays the drums.|Emma 是名字，已經知道是誰 → 要加逗號
N|The boy who broke the window said sorry.|不說後面那段，就不知道是哪個 boy → 不加逗號
N|The shoes that I bought yesterday are too small.|看到 that → 不加逗號
N|The girl whose bag is pink is my cousin.|不說後面那段，就不知道是哪個 girl → 不加逗號
N|I like stories that have happy endings.|看到 that → 不加逗號
N|The man who lives next door has three cats.|不說後面那段，就不知道是哪個 man → 不加逗號
N|The song that we learned today is easy.|看到 that → 不加逗號`;
  const CW = `
The store sells cheap toys. The store is near my house. (that)|The store that is near my house sells cheap toys.|The store, that is near my house, sells cheap toys.|The store that it is near my house sells cheap toys.
The old bridge was built in 1930. It now needs repairs. (which)|The old bridge, which was built in 1930, now needs repairs.|The old bridge, which it was built in 1930, now needs repairs.|The old bridge, which was built in 1930 now needs repairs.
A girl's painting won first prize. The girl smiled proudly. (whose)|The girl whose painting won first prize smiled proudly.|The girl who painting won first prize smiled proudly.|The girl whose her painting won first prize smiled proudly.
The video taught us about volcanoes. We watched the video on Friday. (that)|The video that we watched on Friday taught us about volcanoes.|The video that we watched it on Friday taught us about volcanoes.|The video, that we watched on Friday, taught us about volcanoes.
A young nurse had found the missing boy. The mother thanked the nurse. (who)|The mother thanked the young nurse who had found the missing boy.|The mother thanked the young nurse who she had found the missing boy.|The mother thanked the young nurse which had found the missing boy.
The judge praised a young dancer. Her costume was handmade. (whose)|The judge praised a young dancer whose costume was handmade.|The judge praised a young dancer who costume was handmade.|The judge praised a young dancer whose her costume was handmade.
The man fixed my computer. I had called him on Monday. (who)|The man who I had called on Monday fixed my computer.|The man who I had called him on Monday fixed my computer.|The man which I had called on Monday fixed my computer.
My aunt bought her piano ten years ago. She sold the piano last month. (which)|Last month, my aunt sold her piano, which she had bought ten years ago.|Last month, my aunt sold her piano, which she had bought it ten years ago.|Last month, my aunt sold her piano, who she had bought ten years ago.
The cookies disappeared quickly. Grandpa made the cookies. (that)|The cookies that Grandpa made disappeared quickly.|The cookies that Grandpa made them disappeared quickly.|The cookies, that Grandpa made, disappeared quickly.
A boy lost his ticket. The guard helped the boy. (who)|The guard helped the boy who lost his ticket.|The guard helped the boy who he lost his ticket.|The guard helped the boy whose lost his ticket.`;

  /* ═ ④ Adverb Clause ═ */
  const F4 = `
We left early because the road was icy.|because the road was icy|We left early|the road was icy
Although Ben was tired, he kept running.|Although Ben was tired|he kept running|Ben was tired
Do not open the oven until the bell rings.|until the bell rings|Do not open the oven|the bell rings
If you need help, raise your hand.|If you need help|raise your hand|you need help
She whispered so that nobody would wake up.|so that nobody would wake up|She whispered|nobody would wake up
Tom has lived here since he was born.|since he was born|Tom has lived here|he was born
Unless we hurry, the shop will close.|Unless we hurry|the shop will close|we hurry`;
  const CJ = `
___ Mom was washing the dishes, I was drying them.|while|until, unless
The thief came in ___ everyone was sleeping.|while|unless, so that
We have been friends ___ we were five.|since|until, so that
My sister has played the violin ___ she started school.|since|unless, so that
The flight was late ___ there was heavy fog.|because|so that, unless
Dad put on a coat ___ he felt cold.|because|so that, unless
The guide used a microphone ___ nobody would miss a word.|in order that|because, if
The city built a bridge ___ people could cross the river safely.|in order that|because, while
Leave your shoes outside ___ the floor stays clean.|so that|although, unless
I set two alarms ___ I would not be late.|so that|because, if
Check your spelling ___ you hand in your essay.|before|although, since
Knock on the door ___ you go in.|before|although, since
You cannot enter the lab ___ you wear goggles. Everyone must wear them.|unless|because, if
The plants will die ___ someone waters them. They need water every day.|unless|because, if
___ the test was hard, every student passed.|although|because, so that
___ Leo was sick, he still came to school.|although|because, unless
Keep stirring the sauce ___ it gets thick. Then turn off the stove.|until|although, since
We stayed in the cave ___ the storm passed. Then we walked home.|until|since, unless
___ you finish early, you may read quietly.|if|until, so that
Call me ___ you get lost. I will come and find you.|if|although, until`;
  const CM = `
Although the hill was steep/ the riders reached the top.
If the bus is late/ we will take a taxi.
Because the museum was closed/ we went to the park.
While the cake was baking/ Dad cleaned the kitchen.
Unless you water the flowers/ they will dry up.
Until the teacher comes back/ please read your book.
Before the guests arrive/ we must clean the house.
Since our team got a new coach/ we have won every game.
The students laughed because the story was funny.
I will not go unless you come with me.
She saved money so that she could buy a guitar.
He kept trying until he solved the puzzle.
They ate the cookies while I was answering the phone.
We have known him since he moved here.
The mayor closed the road in order that workers could fix it.`;
  const CB = `
Grandma knitted a scarf. Grandpa was reading the newspaper. (while)|Grandma knitted a scarf while Grandpa was reading the newspaper.|Grandma knitted a scarf. While Grandpa was reading the newspaper.|While Grandpa was reading the newspaper Grandma knitted a scarf.
The school has grown quickly. It opened five years ago. (since)|The school has grown quickly since it opened five years ago.|Since the school has grown quickly, it opened five years ago.|The school has grown quickly. Since it opened five years ago.
The picnic was canceled. A storm was coming. (because)|The picnic was canceled because a storm was coming.|Because the picnic was canceled, a storm was coming.|The picnic was canceled. Because a storm was coming.
The librarian moved the shelves. Everyone could walk around easily. (in order that)|The librarian moved the shelves in order that everyone could walk around easily.|In order that the librarian moved the shelves, everyone could walk around easily.|The librarian moved the shelves. In order that everyone could walk around easily.
The nurse washed her hands. Then she touched the baby. (before)|Before she touched the baby, the nurse washed her hands.|Before she washed her hands, the nurse touched the baby.|Before she touched the baby the nurse washed her hands.
You cannot ride the roller coaster. You are tall enough. (unless)|You cannot ride the roller coaster unless you are tall enough.|Unless you cannot ride the roller coaster, you are tall enough.|You cannot ride the roller coaster. Unless you are tall enough.
The soup was too salty. We finished all of it. (although)|Although the soup was too salty, we finished all of it.|Although the soup was too salty, but we finished all of it.|Although the soup was too salty we finished all of it.
The passengers waited on the platform. The train arrived. (until)|The passengers waited on the platform until the train arrived.|The train arrived until the passengers waited on the platform.|The passengers waited on the platform. Until the train arrived.
Mia practiced her speech. She would feel confident. (so that)|Mia practiced her speech so that she would feel confident.|So that Mia practiced her speech, she would feel confident.|Mia practiced her speech. So that she would feel confident.
You invite Jack. He will be very happy. (if)|If you invite Jack, he will be very happy.|If he will be very happy, you invite Jack.|If you invite Jack he will be very happy.`;

  /* ═ ⑤ Compound-Complex ═ */
  const IC = `
I|*The wind was strong*, so the kite flew high.
S|*When the wind stopped*, the kite fell.
S|The man *who sells balloons* waved at us.
I|Although it was late, *nobody wanted to leave*.
S|I brought a sandwich *because I was hungry*.
I|We can walk, or *we can take the bus*.
S|The cake *that you made* looks amazing, and everyone wants a slice.
I|If it rains, *the game will be canceled*, but we can watch a movie.
S|Amy opened the window, and Jack cleaned the desk *before the teacher came*.
I|*The bell rang*, but the students stayed in their seats.`;
  /* 種類|句子|subordinate clause（或 compound 的連接詞）|補充 */
  const TY = `
compound|The store was closed, so we went home.|so
compound|I like noodles, but my brother likes rice.|but
compound|The sky turned dark, and the rain began to fall.|and
compound|You can call me tonight, or you can send me an email.|or
compound|The box was small, yet it was very heavy.|yet
compound|Our team played well, but the other team scored first.|but
complex|We waited inside until the rain stopped.|until the rain stopped
complex|The boy who sits behind me sings all day.|who sits behind me
complex|Because the road was blocked, we turned around.|Because the road was blocked
complex|The shoes that I want are too expensive.|that I want
complex|If Anna calls, I will tell her the news.|If Anna calls
complex|My aunt, who lives in Hualien, grows coffee.|who lives in Hualien
complex|The puppy barked and jumped when we came home.|when we came home|barked and jumped 是同一個主詞做兩件事，不算兩句
compound-complex|When the lights went out, Mom found a candle, and Dad checked the door.|When the lights went out
compound-complex|The movie that we watched was long, but nobody fell asleep.|that we watched
compound-complex|Although the shop was small, it sold many books, and the prices were low.|Although the shop was small
compound-complex|I wanted to play outside, but Mom said no because it was raining.|because it was raining
compound-complex|The teacher who coaches our team was sick, so Mr. Lin took her place.|who coaches our team
compound-complex|Ryan washed the car, and Ella swept the floor before the guests arrived.|before the guests arrived
compound-complex|If it snows tonight, the school will close, and we can build a snowman.|If it snows tonight
compound-complex|The cat, which was hungry, cried loudly, and my sister fed it.|which was hungry`;
  /* 原句|對|錯（只有多加 phrase，還是 compound）|錯（變成 complex）|對的那句多了什麼 */
  const AD = `
The band needed more time, so the singer told a joke.|Because the guitar broke, the band needed more time, so the singer told a joke.|After the first song, the band needed more time, so the singer told a joke.|Because the band needed more time, the singer told a joke.|Because the guitar broke
We can cook at home, or we can order a pizza.|If you are hungry, we can cook at home, or we can order a pizza.|We can cook at home tonight, or we can order a large pizza.|If we cannot cook at home, we can order a pizza.|If you are hungry
The dog barked, but Nick kept sleeping.|The dog barked when the doorbell rang, but Nick kept sleeping.|The dog barked loudly at the door, but Nick kept sleeping.|Although the dog barked, Nick kept sleeping.|when the doorbell rang
The divers found the ship, yet they could not find the gold.|The divers who came from Spain found the ship, yet they could not find the gold.|The divers from Spain found the ship, yet they could not find the gold.|Although the divers found the ship, they could not find the gold.|who came from Spain
Zoe opened the box, and a butterfly flew out.|While we were watching, Zoe opened the box, and a butterfly flew out.|Zoe opened the big box, and a butterfly flew out of the window.|When Zoe opened the box, a butterfly flew out.|While we were watching
I ordered soup, and my sister chose a salad.|I ordered soup because I felt cold, and my sister chose a salad.|I ordered hot soup, and my sister chose a salad with nuts.|I ordered soup while my sister was choosing a salad.|because I felt cold
The bus was late, so we walked to school.|The bus that we usually take was late, so we walked to school.|The bus was late this morning, so we walked to school.|We walked to school because the bus was late.|that we usually take
The sun came out, and the snow melted.|The sun came out before we woke up, and the snow melted.|The sun came out after breakfast, and the snow melted quickly.|When the sun came out, the snow melted.|before we woke up`;

  const mark = (s) => s.match(/\*(.+)\*/)[1];
  const whyPh = (t, w, q) => (t === 'adj' ? `它在說是「哪一個」${w}，描述 noun → adj. phrase` : `它在說「${q}」，描述 verb ${w} → adv. phrase`);
  let memo = null;
  function banks() {
    if (memo) return memo;
    const b = [[], [], [], [], []], add = (n, g, rows, f) => rows.forEach((r, i) => b[n].push({ id: 'p' + n + g + i, g, kind: 'mc', ...f(r, i) }));
    add(0, 'pp', lines(PP), ([s, a, ...x]) => ({ ask: '哪一段是 prepositional phrase？', s, opts: [a].concat(x), ans: a, why: `從 preposition「${a.split(' ')[0]}」開始，到後面的 noun 結束，整段都是` }));
    add(0, 'aa', lines(AA), ([t, s, w, q]) => ({ c: t, ask: '畫線的 phrase 是 adj. 還是 adv.？', s, opts: ['adj. phrase', 'adv. phrase'], keep: true, ans: t + '. phrase', why: whyPh(t, w, q) }));
    add(0, 'mo', lines(MO), ([t, s, w, q]) => ({ c: t, kind: 'tap', ask: '畫線的 phrase 在描述哪個字？點那個字', s, ans: w, why: whyPh(t, w, q) }));
    add(0, 'sm', lines(SM), ([p, t, r, ...x]) => ({ c: t, long: true, ask: `哪一句把它當 ${t === 'adj' ? 'adjective' : 'adverb'} phrase 用？`, s: p, opts: [r].concat(x), ans: r, why: t === 'adj' ? '緊跟在 noun 後面，說是「哪一個」→ adjective phrase' : '描述 verb，說在哪裡、什麼時候或怎麼做 → adverb phrase' }));

    add(1, 'af', lines(AF), ([s, a, ...x]) => ({ ask: '哪一段是 appositive phrase？', s, opts: [a].concat(x), ans: a, why: '它緊跟在 noun 後面，換一個說法再介紹一次，裡面沒有動詞' }));
    add(1, 'ar', lines(AR), ([s, w]) => ({ kind: 'tap', ask: '畫線的 appositive phrase 在介紹哪個 noun？點那個字', s, ans: w, why: `${w}＝${mark(s)}，兩個是同一個` }));
    add(1, 'ap', lines(AP), ([f, a, r]) => { const w = f.split(' '), t = w.pop(), early = w.length ? w.join(' ') + ', ' + t : t;
      const good = r ? `${f}, ${a}, ${r}` : `${f}, ${a}.`, bad = r ? [`${f}, ${a} ${r}`, `${f} ${a}, ${r}`] : [`${f} ${a}.`, `${early} ${a}.`];
      return { c: r ? 'mid' : 'end', long: true, ask: '加上逗號，哪一句對？', s: r ? `${f} ${a} ${r}` : `${f} ${a}.`, opts: [good].concat(bad), ans: good, why: r ? 'appositive phrase 在句子中間 → 前後都要逗號' : 'appositive phrase 在句尾 → 前面一個逗號，後面句點' }; });
    add(1, 'ab', lines(AB), ([s, r, ...x]) => ({ long: true, ask: '用 appositive phrase 合併成一句，哪一句對？', s, opts: [r].concat(x), ans: r, why: '留下 noun，拿掉 is／was，把介紹它的那段放在 noun 後面，用逗號隔開' }));

    const RW = { who: (n) => `前面的 ${n} 是人 → who`, which: (n) => `前面的 ${n} 是東西或地方 → which`, whose: (n, o) => `後面直接接 noun：${n} 的 ${o} → whose` };
    add(2, 'rp', lines(RP), ([s, a, n, o]) => ({ c: a, ask: '選 who、which 還是 whose？', s, opts: ['who', 'which', 'whose'], keep: true, ans: a, why: RW[a](n, o) }));
    add(2, 'f3', lines(F3), ([s, a, ...x]) => ({ ask: '哪一段是 adjective clause？', s, opts: [a].concat(x), ans: a, why: `從 ${a.split(' ')[0]} 開始，裡面有自己的動詞，在描述前面的 noun` }));
    add(2, 'dn', lines(DN), ([s, w]) => ({ kind: 'tap', ask: '畫線的 adjective clause 在描述哪個 noun？點那個字', s, ans: w, why: `adjective clause 描述它前面的 noun：${w}` }));
    add(2, 'cc', lines(CC), ([a, s, why]) => ({ c: a, ask: '這句的 adjective clause 要用逗號隔開嗎？', s, opts: ['要加逗號', '不用加逗號'], keep: true, ans: a === 'Y' ? '要加逗號' : '不用加逗號', why }));
    add(2, 'cw', lines(CW), ([s, r, ...x]) => { const c = s.match(/\((\w+)\)$/)[1]; return { c, long: true, ask: '合併成一句，哪一句對？', s, opts: [r].concat(x), ans: r,
      why: { that: 'that 代替那個 noun，所以不用再寫 it／them；that 前面不加逗號', which: 'which 代替那個東西，所以不用再寫 it；用逗號隔開', who: 'who 代替那個人，所以不用再寫 he／she／him', whose: 'whose 代替 his／her／girl\'s，後面直接接 noun' }[c] }; });

    add(3, 'f4', lines(F4), ([s, a, ...x]) => ({ ask: '哪一段是 adverb clause？', s, opts: [a].concat(x), ans: a, why: `連接詞 ${a.match(/^(so that|\w+)/i)[0].toLowerCase()} 也要算進去，整段都是` }));
    add(3, 'cj', lines(CJ), ([s, a, d]) => { const f = s.startsWith('___') ? cap : (x) => x; return { c: a, ask: '選對的連接詞', s, opts: [a].concat(d.split(', ')).map(f), ans: f(a), why: `${a}＝${CONJ[a]}` }; });
    const re = /\b(in order that|so that|while|since|because|before|unless|although|until|if)\b/;
    add(3, 'cm', lines(CM), ([l]) => { const c = l.toLowerCase().match(re)[1], front = l.includes('/'), full = l.replace('/', ','), s = l.replace('/', ''), w = s.split(' ');
      const at = front ? l.split('/')[0].split(' ').length - 1 : -1, put = (k) => w.map((x, j) => (j === k ? x + ',' : x)).join(' '), mid = w.findIndex(x => x.toLowerCase() === c.split(' ')[0]);
      return { c: front ? 'front' : 'mid', kind: 'comma', ask: '這句要加逗號嗎？要加的話，點逗號前面的那個字', s, at, ans: full, opts: front ? [full, s, put(0)] : [full, put(mid - 1), put(mid)],
        why: front ? `${w[0]} 放第一個字 → 後面那句「${w.slice(at + 1, at + 3).join(' ')}…」前面要加逗號` : `${c} 放在中間 → 不用加逗號` }; });
    add(3, 'cb', lines(CB), ([s, r, ...x]) => { const c = s.match(/\(([\w ]+)\)$/)[1]; return { c, long: true, ask: '合併成一句，哪一個意思和標點都對？', s, opts: [r].concat(x), ans: r,
      why: r.toLowerCase().startsWith(c) ? `${c}＝${CONJ[c]}。連接詞放句首，兩句中間加一個逗號就好` : `${c}＝${CONJ[c]}。連接詞放中間，不用逗號，也不能用句點切開` }; });

    add(4, 'ic', lines(IC), ([a, s]) => ({ c: a, ask: '畫線的是哪一種 clause？', s, opts: ['Independent', 'Subordinate'], keep: true, ans: a === 'I' ? 'Independent' : 'Subordinate', why: a === 'I' ? '自己就是完整的一句 → Independent clause' : `開頭是 ${mark(s).split(' ')[0].toLowerCase()}，不能自己當一句 → Subordinate clause` }));
    add(4, 'ty', lines(TY), ([t, s, p, x]) => ({ c: t, ask: '這是哪一種句子？', s, opts: ['compound', 'complex', 'compound-complex'], keep: true, ans: t,
      why: (t === 'compound' ? `兩個 independent clause 用 ${p} 接起來，沒有 subordinate clause` : t === 'complex' ? `一個 independent clause，加上 subordinate clause「${p}」` : `兩個 independent clause，再加上 subordinate clause「${p}」`) + (x ? `。${x}` : '') }));
    add(4, 'ad', lines(AD), ([s, r, x, y, p]) => ({ long: true, ask: '哪一句把它變成 compound-complex？（原本的兩句都要留著）', s, opts: [r, x, y], ans: r, why: `原本的兩句都還在，又多了 subordinate clause「${p}」` }));
    return (memo = b);
  }
  const STAGES = [
    { id: 'gf61', grp: 'Phrase', tab: 'Adj. & Adv.', name: 'Adjective & Adverb Phrases', zh: 'Adjective & Adverb Phrase', want: { pp: 3, aa: 8, mo: 6, sm: 3 } },
    { id: 'gf62', grp: 'Phrase', tab: 'Appositive', name: 'Appositive Phrases', zh: 'Appositive Phrase', want: { af: 4, ar: 5, ap: 5, ab: 6 } },
    { id: 'gf63', grp: 'Clause', tab: 'Adjective', name: 'Adjective Clauses', zh: 'Adjective Clause', want: { rp: 6, f3: 3, dn: 3, cc: 3, cw: 5 } },
    { id: 'gf64', grp: 'Clause', tab: 'Adverb', name: 'Adverb Clauses', zh: 'Adverb Clause', want: { f4: 2, cj: 10, cm: 4, cb: 4 } },
    { id: 'gf65', grp: 'Clause', tab: 'Compound-Complex', name: 'Compound-Complex Sentences', zh: 'Compound-Complex', want: { ic: 5, ty: 9, ad: 6 } },
  ];
  const NOTES = [
    [{ t: '先找 Prepositional Phrase', show: [
        { w: [['The lamp'], ['on', 'preposition', 'a'], ['the desk', 'noun', 'b'], ['is broken.']], arrows: [[1, 2]], say: '從 preposition 開始，到後面的 noun 結束。on the desk 整段就是 prepositional phrase。' }] },
      { t: '再看它描述誰（最重要！）', star: true, show: [
        { head: 'Adjective Phrase', zh: '描述 noun：哪一個？', w: [['The bench', 'noun', 'b'], ['beneath the tree', 'adj. phrase', 'a'], ['was wet.']], arrows: [[1, 0]], say: '哪一張 bench？樹下的那一張。' },
        { head: 'Adverb Phrase', zh: '描述 verb：在哪裡、什麼時候、怎麼做？', w: [['We'], ['rested', 'verb', 'c'], ['beneath the tree.', 'adv. phrase', 'a']], arrows: [[2, 1]], say: '在哪裡 rested？在樹下。同一個 phrase，描述的字不一樣，答案就不一樣。' }] },
      { t: 'Phrase 放在最前面', show: [
        { w: [['Before sunrise,', 'adv. phrase', 'a'], ['the men'], ['checked', 'verb', 'c'], ['their nets.']], arrows: [[0, 2]], say: '什麼時候 checked？日出之前。放在句子最前面、後面有逗號的，是 adverb phrase。' }] }],
    [{ t: 'Appositive Phrase：換一個說法再介紹一次', show: [
        { w: [['Ms. Wang,', 'noun', 'b'], ['our art teacher,', 'appositive phrase', 'a'], ['made the poster.']], arrows: [[1, 0]], say: 'Ms. Wang ＝ our art teacher，兩個是同一個人。Appositive phrase 裡面沒有動詞。' }] },
      { t: '逗號怎麼放', star: true, show: [
        { head: '放中間', zh: '前後都要逗號', w: [['Paris'], [',', '逗號', 'b'], ['the capital of France', 'appositive', 'a'], [',', '逗號', 'b'], ['has many museums.']] },
        { head: '放句尾', zh: '前面一個逗號，後面句點', w: [['We visited Tainan'], [',', '逗號', 'b'], ['the oldest city in Taiwan.', 'appositive', 'a']] }] },
      { t: '兩句怎麼合併', show: [
        { w: [['The Amazon', '留下', 'b'], ['is', '拿掉', 'c'], ['a powerful river.', '留下', 'a']], say: '第一步：把 is／was 拿掉，只留下介紹它的那一段。' },
        { w: [['The Amazon,', 'noun', 'b'], ['a powerful river,', '放在 noun 後面', 'a'], ['flows across South America.']], arrows: [[1, 0]], say: '第二步：放到那個 noun 後面，用逗號隔開，再接另一句。' }] }],
    [{ t: 'Adjective Clause 描述前面的 noun', show: [
        { w: [['The soup', 'noun', 'b'], ['that Mom made', 'adjective clause', 'a'], ['is salty.']], arrows: [[1, 0]], say: '哪一碗 soup？媽媽煮的那一碗。Clause 裡面有自己的主詞和動詞。' }] },
      { t: '選哪一個字開頭', grid: true, show: [
        { head: 'who', zh: '前面是人', w: [['the girl', '人', 'b'], ['who', '', 'a'], ['sits here']], arrows: [[1, 0]] },
        { head: 'which', zh: '前面是東西、地方', w: [['the bus', '東西', 'b'], ['which', '', 'a'], ['goes to the zoo']], arrows: [[1, 0]] },
        { head: 'that', zh: '人、東西都可以', w: [['the cake', '東西', 'b'], ['that', '', 'a'], ['I made']], arrows: [[1, 0]] },
        { head: 'whose', zh: '他的…，後面直接接 noun', w: [['the boy', '人', 'b'], ['whose', '他的', 'a'], ['bike', 'noun', 'c'], ['was stolen']], arrows: [[1, 2]] }] },
      { t: '逗號', star: true, show: [
        { head: '要加', zh: '已經知道是誰、是哪一個（像是名字）', w: [['Mr. Davis,', '名字', 'b'], ['who teaches math,', '只是補充', 'a'], ['wears glasses.']], arrows: [[1, 0]] },
        { head: '不加', zh: '要靠這一段才知道是哪一個', w: [['The man', '哪個 man？', 'b'], ['who lives next door', '一定要說', 'a'], ['has three cats.']], arrows: [[1, 0]], say: '看到 that 一定不加逗號。' }] },
      { t: '合併時，代替的字不要再寫一次', show: [
        { w: [['The video', '', 'b'], ['that', '代替 the video', 'a'], ['we watched'], ['it', '拿掉！', 'c'], ['was long.']], arrows: [[1, 0]], say: 'that 已經代替 the video，所以後面不可以再寫 it。正確：The video that we watched was long.' }] }],
    [{ t: 'Adverb Clause：連接詞＋一個句子', show: [
        { w: [['We left early'], ['because', '連接詞', 'a'], ['the road was icy.', '主詞＋動詞', 'b']], arrows: [[1, 2]], say: 'because the road was icy 整段是 adverb clause。畫線的時候，連接詞也要畫進去。' }] },
      { t: '考卷上的 10 個連接詞', rows: [['while', '當…的時候', 'I cooked *while* Dad was cleaning.'], ['before', '在…之前', 'Knock *before* you go in.'], ['until', '直到…為止', 'Wait *until* the bell rings.'], ['since', '自從', 'I have known him *since* I was five.'], ['because', '因為', 'We left *because* it was late.'], ['so that', '這樣才能', 'I ran *so that* I would not be late.'], ['in order that', '為了讓（＝so that）', 'He spoke loudly *in order that* all could hear.'], ['if', '如果', 'Call me *if* you get lost.'], ['unless', '除非（＝如果不…）', 'You will be late *unless* you hurry.'], ['although', '雖然', '*Although* he was tired, he kept going.']] },
      { t: 'Although 不可以跟 but 一起用', show: [
        { w: [['Although', '雖然', 'a'], ['it was cold,'], ['but', '拿掉！', 'c'], ['we went out.']], arrows: [[0, 2]], say: '中文說「雖然…但是…」，英文有 although 就不可以再寫 but。' }] },
      { t: '逗號', star: true, show: [
        { w: [['If', '第一個字', 'a'], ['it rains'], [',', '加逗號', 'b'], ['we will stay home.']], arrows: [[0, 2]], say: '連接詞放第一個字 → 後面那句前面，要加逗號。' },
        { w: [['We will stay home'], ['if', '放中間', 'a'], ['it rains.']], say: '連接詞放中間 → 不用加逗號，也不可以用句點切成兩句。' }] }],
    [{ t: '先分兩種 Clause', show: [
        { head: 'Independent', zh: '自己就是完整的一句', w: [['The rain stopped.', '意思完整', 'b']] },
        { head: 'Subordinate', zh: '不能自己當一句', w: [['when', '連接詞', 'a'], ['the rain stopped', '話還沒說完', 'c']], arrows: [[0, 1]], say: '開頭是 because, when, if, although… 或 who, which, that, whose 的，就是 subordinate clause。' }] },
      { t: '三種句子，用數的', star: true, show: [
        { head: 'Compound', zh: '2 個 independent', w: [['I like noodles,', 'independent', 'b'], ['but', '', 'a'], ['he likes rice.', 'independent', 'b']], say: '中間用 and, but, or, so, yet 接起來。' },
        { head: 'Complex', zh: '1 個 independent ＋ subordinate', w: [['We waited', 'independent', 'b'], ['until the rain stopped.', 'subordinate', 'c']] },
        { head: 'Compound-Complex', zh: '2 個 independent ＋ subordinate', w: [['When the bell rang,', 'subordinate', 'c'], ['I sat down,', 'independent', 'b'], ['and', '', 'a'], ['Amy stood up.', 'independent', 'b']] }] },
      { t: '怎麼把 compound 變成 compound-complex', show: [
        { w: [['The dog barked', '留著', 'b'], ['when the doorbell rang,', '多加這一段', 'c'], ['but', '', 'a'], ['Nick kept sleeping.', '留著', 'b']], arrows: [[1, 0]], say: '原本的兩句都要留著，再加一個 subordinate clause。只加 at the door 這種 phrase 不算，因為裡面沒有主詞和動詞。' }] }],
  ];
  EG.add('g6', { WEEK: 'g6-2026F-W18', STAGES, NOTES, banks, CONJ });
  if (typeof module === 'object' && module.exports) module.exports = EG.forGrade('g6');
});
