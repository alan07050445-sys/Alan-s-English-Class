/* exam-sprint.js — v840 🎯 期末單字總複習（Alan 2026-12-30：「一登入按進入課程，就直接開始做外師的總複習，做完再做中師」）
 *
 * 流程（v841，Alan：「每一個單字都要背到，但是考試只考 20 題，比較像真正的考試」）：
 *   外師「全部」用平常的單字卡背過一遍→ 開始考：隨機 20 題填空＋兩篇文章填空（v847，各 6 格）→ 80 分以上過關 → 錯的再出，練到對 → 中師一樣。
 *   不到 80 分 → 再考 20 題，或先回去背單字。
 *   · 只有填空（Alan：不用配對）。範圍＝期中考之後的單字（2026F W11 起）。
 *     ⚠ 只放 Alan 指定的課：G4 中師＝Echidna 8 字＋Platypus 8 字，「中師額外單字」不考（v845，也不當選項）；G3 中師＝Wolves 16 字；G6（v848）＝Week 17 整合好的外師 30 字、中師 20 字（W14「額外單字」不考）。字單鎖在 tests/t-exam-sprint-v840.mjs。
 *   · 題目一題一題寫好放在這裡，不是 AI 現場出的：每題都有明確線索（方括號那段，答完會標出來），另外三個選項放進去一定不通。
 *   · 每個字兩句；上次錯的字先，再來是沒出過的字；同一回合不會出現同一句，重練時優先換另一句。
 *   · v846（學生說一進來就被帶去考試很麻煩）：不自動跳出來，「選練習」那頁直接放期末單字、期末文法兩張大卡。每一邊過關一次就算完成；想再考可以再進去，每天各拿一次星星（挑戰題的規則：80 分以上 3 顆）。
 * 要改日期就改 FROM／TO。過期後整個不出現，紀錄和星星不受影響。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExamSprint = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FROM = Date.parse('2026-12-30T00:00:00+08:00');
  const TO = Date.parse('2027-01-07T00:00:00+08:00');   // 1/6（三）整天都還在
  const N = 20, PASS = 80;
  /* 12/31 Alan：「全部都不要給學生用，我要全部測試一遍，只有我的老師帳號可以用」→ false＝只有老師看得到（信、單字、文法都是）。
     2027-01-02 Alan 說「開放給學生」→ true（v856）。 */
  const OPEN = true;
  const WEEK = { g3: '2026F-W18', g4: 'g4-2026F-W18', g6: 'g6-2026F-W18' };
  const SIDES = [{ id: 'it', zh: '外師' }, { id: 'lt', zh: '中師' }];
  /* 單字|中文|句子（___＝空格，[ ]＝線索）|三個錯的選項 */
  const RAW = {
    g3: { it: String.raw`
nature|大自然|We went outside to enjoy ___: [the trees, the river, and the wild birds].|numbers, danger, homework
nature|大自然|Mountains, rivers, and forests are parts of ___. [People did not make them].|homework, numbers, a classroom
arrange|排列|Please ___ the books on the shelf [from the shortest to the tallest].|warn, share, hunt
arrange|排列|Mom will ___ the flowers in the vase [so that each one is in the right place].|hunt, warn, detect
patterns|規律；圖案|Red, blue, red, blue, red, blue... [Colors that repeat like this] make ___.|islands, dangers, rafts
patterns|規律；圖案|The [stripes on a zebra] and the [spots on a leopard] are ___ on their bodies.|seasons, numbers, parasites
order|順序|The letters A, B, C, D are [in the right ___, from first to last].|garden, danger, shore
order|順序|The children lined up in ___ [from the youngest to the oldest].|danger, bark, protection
sequence|順序（先後）|[First, next, then, last]: these words help you tell the ___ of a story.|island, garden, bark
sequence|順序（先後）|The numbers [2, 4, 6, 8] are in a ___. [The next one is 10].|snowflake, garden, raft
repeat|重複|I did not hear you. Please ___ the question [one more time].|hunt, share, arrange
repeat|重複|Day and night ___ [again and again], every single day.|hunt, warn, recover
garden|花園|Grandma [grows roses and tomatoes] in her ___.|raft, rainbow, colony
garden|花園|I [watered the flowers] in the ___ behind our house.|snowflake, rainbow, raft
objects|物品|[A pencil, a cup, and a chair] are all ___.|animals, seasons, colors
objects|物品|There are many ___ on my desk, such as [a ruler, a lamp, and a box].|wolves, seasons, islands
numbers|數字|[One, two, and three] are ___.|colors, seasons, animals
numbers|數字|In math class, we add ___ [like 5 and 7].|colors, wolves, seasons
colors|顏色|[Red, yellow, and blue] are my favorite ___.|numbers, seasons, wolves
colors|顏色|The artist mixed two ___, [blue and yellow, to make green].|islands, numbers, seasons
rainbow|彩虹|[After the rain], we saw a ___ with [seven colors in the sky].|garden, butterfly, raft
rainbow|彩虹|[Red, orange, yellow, green, blue, indigo, and violet] are the colors of a ___.|snowflake, wolf, shore
seasons|季節|[Spring, summer, fall, and winter] are the four ___.|colors, numbers, objects
seasons|季節|The ___ change [from hot summer to cool fall].|objects, numbers, wolves
symmetry|對稱|If you fold a heart shape in the middle, [both sides are the same]. It has ___.|danger, bark, protection
symmetry|對稱|A butterfly's wings show ___ because [the left side matches the right side].|shortage, population, danger
butterfly|蝴蝶|A caterpillar [grows wings and becomes] a beautiful ___.|wolf, snowflake, garden
butterfly|蝴蝶|The ___ [opened its colorful wings and flew] to a flower.|wolf, raft, island
snowflake|雪花|On a [cold winter day], a tiny white ___ [fell from the sky and melted on my hand].|butterfly, rainbow, island
snowflake|雪花|Every ___ is [made of ice] and [has six sides].|garden, butterfly, island
beautiful|美麗的|The sunset was so ___ that [everyone took photos of it].|hungry, blind, weakened
beautiful|美麗的|Everyone [loved looking at] the ___ painting on the wall.|hungry, blind, dangerous
world|世界|There are [more than 190 countries] in the ___.|garden, raft, burrow
world|世界|She wants to travel around the ___ and [visit every country].|burrow, snowflake, garden
predators|掠食者|Lions are ___. They [hunt and eat other animals].|parasites, gardens, objects
predators|掠食者|The rabbit hid from ___ because [they wanted to catch it and eat it].|gardens, seasons, numbers
protection|保護|The turtle's hard shell gives it ___, so [other animals cannot hurt it].|danger, shortage, sequence
protection|保護|Wear a helmet when you ride a bike. It gives your head ___ [if you fall].|hunger, symmetry, danger
survival|生存|Animals need food and water for ___. [Without them, they will die].|symmetry, danger, shortage
survival|生存|Finding water in the hot desert is important for ___, because [no one can live without it].|symmetry, shortage, sequence
immune to|免疫的|The snake's poison [cannot hurt] this animal. It is ___ the poison.|hungry for, afraid of, made of
immune to|免疫的|Clownfish are ___ the anemone's sting, so [the sting does not hurt them].|hungry for, hurt by, afraid of
danger|危險|The sign says "Stop!" There is ___ ahead because [the bridge is broken].|symmetry, nature, survival
danger|危險|The little fish was in ___ when [a hungry shark swam near it].|order, balance, symmetry
species|物種|The panda is a ___ of bear. [There are eight kinds] of bears in the world.|sequence, shortage, raft
species|物種|There are many ___ of birds, [such as owls, eagles, and penguins].|shores, seasons, rafts
guide|引導|I don't know the way. Can you ___ me [to the library]?|hunt, repeat, weaken
guide|引導|The mother duck will ___ her babies [to the pond, and they will follow her].|repeat, compete, arrange
warn|警告|The bird makes a loud sound to ___ the others that [a snake is coming].|share, feed, arrange
warn|警告|The signs ___ people [not to swim here because there are sharks].|feed, share, arrange
parasites|寄生蟲|Fleas are ___. They [live on a dog's skin and drink its blood].|wolves, allies, objects
parasites|寄生蟲|Small ___ [live on the big fish and feed on its body], and this makes the fish sick.|islands, allies, seasons
blind|失明的|The old dog is ___. It [cannot see], so it uses its nose to find things.|beautiful, hungry, available
blind|失明的|Some fish live in dark caves and [have no eyes]. They are ___.|beautiful, available, hungry
burrow|洞穴|The rabbit [dug a hole in the ground]. Now it sleeps in its ___.|raft, rainbow, colony
burrow|洞穴|The shrimp digs a ___ [under the sand] and hides inside it.|raft, rainbow, snowflake
colony|群體|[Thousands of ants live and work together] in a ___.|raft, rainbow, snowflake
colony|群體|This ___ has [one queen bee and many worker bees].|shore, raft, snowflake
approaches|接近|The cat ___ the mouse. It [gets closer and closer].|repeats, shares, arranges
approaches|接近|When the bus ___ the bus stop, it [slows down and comes near us].|shares, eats, repeats
detect|偵測|Dogs can ___ [smells that people cannot smell].|share, arrange, warn
detect|偵測|This machine can ___ smoke and [ring a bell when it finds some].|share, hunt, warn
emerges|出現|The bear sleeps in its cave all winter. In spring, it ___ [from the cave].|repeats, competes, shares
emerges|出現|The turtle hides in its shell. When it is safe, its head ___ [from the shell again].|competes, repeats, hunts
allies|盟友|The two animals are ___. They [help each other stay safe].|predators, parasites, enemies
allies|盟友|Our two teams became ___ and [worked together to win the game].|predators, parasites, objects
island|島|There is [water all around] the ___, so we went there [by boat].|garden, burrow, rainbow
island|島|Taiwan is an ___ because [the sea is on every side of it].|ecosystem, animal, object
depended on|依賴|The baby wolf could not find food by itself, so it ___ [its mother for food].|hid from, ran from, warned about
depended on|依賴|Before there were cars, people [needed horses to travel]. They ___ horses.|competed with, ran from, hid from
well-being|身心健康|Good food, enough sleep, and exercise are good for your ___. They [keep you healthy and happy].|raft, bark, shortage
well-being|身心健康|The doctor cares about our ___ and [wants us to feel well].|bark, raft, sequence
wolves|狼（複數）|___ look like [big wild dogs], and they [howl at night].|Butterflies, Snowflakes, Numbers
wolves|狼（複數）|A [pack] of ___ [howled] at the moon and hunted deer.|butterflies, snowflakes, gardens
raft|木筏|The boy tied some logs together to make a ___. Then he [floated down the river on it].|garden, burrow, colony
raft|木筏|They had no boat, so they [built a ___ from wood to cross the river].|rainbow, burrow, garden
drifted|漂流|No one was rowing the boat. It ___ slowly [on the water with the waves].|hunted, repeated, warned
drifted|漂流|The leaf fell into the river and ___ away [with the water].|hunted, repeated, warned
mainland|大陸|We left the small island and took a boat back to the ___, [the big land across the sea].|raft, burrow, garden
mainland|大陸|The people on the small island [go by boat to the ___], where there are [big cities].|burrow, raft, snowflake
shore|岸邊|We walked along the ___ and [picked up shells next to the sea].|population, burrow, ecosystem
shore|岸邊|The swimmer was tired. She [got out of the water] and rested on the ___.|population, sequence, season
population|人口；族群數量|The ___ of our town is [5,000 people].|rainbow, bark, raft
population|人口；族群數量|Many baby wolves were born, so the wolf ___ [grew from 20 to 50].|bark, shore, raft
available|可取得的|The library book is ___ now, so [you can borrow it today].|hungry, blind, weakened
available|可取得的|No seats are ___ on this bus. [All of them are taken].|blind, hungry, beautiful
hungry|飢餓的|I [did not eat breakfast or lunch], so I am very ___ now.|available, beautiful, blind
hungry|飢餓的|The baby was ___, so Mom [gave her some milk].|available, blind, dangerous
hunt|捕獵|Wolves ___ [deer for food].|share, guide, repeat
hunt|捕獵|Owls ___ [at night]. They [catch mice and eat them].|repeat, arrange, share
share|分享|I have two cookies. I will ___ them with my friend, so [we can each eat one].|hunt, warn, compete
share|分享|The brothers ___ one bedroom. [Both of them sleep there].|hunt, warn, approach
bark|樹皮|The rough, brown ___ [covers the outside of the tree].|shore, raft, island
bark|樹皮|The deer ate the ___ [off the trunk of the tree] because there were no leaves.|shore, burrow, rainbow
returned|返回|He went to Japan for a week and ___ [home] on Sunday.|hunted, repeated, shared
returned|返回|I finished the book and ___ it [to the library].|hunted, warned, approached
balance|平衡|She stood on one foot and tried to keep her ___, so she [would not fall].|bark, shore, colony
balance|平衡|An island needs a ___ between wolves and moose: [not too many and not too few of each].|raft, shore, bark
shortage|短缺|There was [no rain for a long time], so there was a ___ of water.|garden, rainbow, raft
shortage|短缺|There was a food ___ on the island. [There was not enough food for all the animals].|symmetry, rainbow, sequence
compete|競爭|Ten runners will ___ in the race, but [only one can win].|recover, repeat, emerge
compete|競爭|The two teams will ___ [for the gold medal].|recover, arrange, emerge
weakened|變虛弱的|The wolf was ___ after [it was sick and did not eat for many days]. It [could not stand up].|beautiful, available, colorful
weakened|變虛弱的|The ___ bridge [is not strong anymore], so cars cannot cross it.|hungry, blind, available
recover|恢復健康|She was sick last week. She [rested in bed to ___ and feels better now].|compete, hunt, warn
recover|恢復健康|After you break your arm, it takes weeks to ___. [Then you can use it again].|approach, hunt, compete
ecosystem|生態系統|In a forest ___, [plants, animals, soil, and water all need one another].|raft, number, snowflake
ecosystem|生態系統|A pond is a small ___ because [plants, fish, bugs, and water work together there].|raft, sequence, season`, lt: String.raw`
habitat|棲息地|The forest is the wolf's ___. It [lives there and finds its food there].|prey, decision, rancher
habitat|棲息地|A polar bear's ___ is [cold and full of ice and snow].|prey, decision, rancher
threaten|威脅|Fires ___ the forest animals because [they can burn their homes].|admit, reduce, reintroduce
threaten|威脅|Farmers worry when wolves ___ their sheep, because [the sheep may get killed].|admit, multiply, belong
livestock|農場動物|[Cows, sheep, and pigs on a farm] are called ___.|ranchers, decisions, habitats
livestock|農場動物|The rancher feeds his ___, [the cows and sheep], every morning.|habitat, decision, wolves
solitary|獨自的|A ___ wolf [lives alone, away from the pack].|friendly, crowded, hungry
solitary|獨自的|Tigers are ___ animals. They [like to live and hunt by themselves].|farm, tiny, crowded
control|控制|The driver could not ___ the car on the ice, and [it hit a tree].|admit, suffer, belong
control|控制|You can ___ the robot [with these buttons to make it go left or right].|admit, suffer, multiply
multiply|增加；快速成長|Rabbits ___ very fast. [Two rabbits can soon become fifty].|admit, belong, suffer
multiply|增加；快速成長|With no wolves to eat them, the elk began to ___. Soon [there were too many elk].|belong, admit, disappear
important|重要的|It is ___ to wear a seat belt because [it can save your life].|solitary, silly, useless
important|重要的|This is an ___ test, so [everyone must study hard for it].|easy, empty, ugly
belong|屬於|These shoes ___ to me. [My name is on them].|suffer, reduce, eliminate
belong|屬於|Whales ___ [in the sea], not in a swimming pool.|admit, multiply, control
eliminate|消除；根除|The town wants to ___ all the rats, so that [not even one is left].|admit, reintroduce, multiply
eliminate|消除；根除|People killed the wolves to ___ them from the park. In the end, [there were no wolves left].|reintroduce, multiply, admit
decision|決定；抉擇|She had to choose between two schools. It was a hard ___ [to make].|habitat, prey, rancher
decision|決定；抉擇|Should we stay or go? We need to [make a ___ now].|habitat, rancher, prey
rancher|牧場主人|The ___ [raises cows and sheep on his land].|prey, habitat, decision
rancher|牧場主人|A wolf killed two of the ___'s cows, so [he was angry].|decision, habitat, park
admit|承認；准許進入|I will ___ that I [broke the cup. It was my mistake].|reduce, multiply, eliminate
admit|承認；准許進入|He did not want to ___ that he [told a lie].|reduce, control, suffer
prey|獵物|The deer is the wolf's ___. The wolf [hunts it and eats it].|rancher, decision, habitat
prey|獵物|The eagle flew down and [caught its ___], a small mouse.|habitat, decision, rancher
reduce|減少；降低|Turn off the lights to ___ the power we use, so that we [use less].|multiply, admit, threaten
reduce|減少；降低|Cars must ___ their speed near a school and [go slower].|multiply, admit, threaten
reintroduce|重新引進|The wolves were gone for 70 years. Then people decided to ___ them [and bring them back] to the park.|eliminate, admit, reduce
reintroduce|重新引進|The bird [lived here long ago but disappeared]. Scientists will ___ it to this forest [so it can live here again].|eliminate, admit, reduce
suffer|受苦|Animals ___ when [they have no food and no water].|multiply, admit, belong
suffer|受苦|Without medicine, sick people may ___ [from a lot of pain].|reduce, belong, admit` },
    g4: { it: String.raw`
mimicry|模仿；擬態|The insect [looks just like a leaf], so birds do not see it. This is called ___.|hibernation, drought, perfume
mimicry|模仿；擬態|A harmless fly [looks like a bee to fool its enemies]. The fly uses ___.|hibernation, ultraviolet, flooding
predators|掠食者；天敵|Hawks and snakes are ___. They [catch and eat mice].|nutrients, bubbles, vessels
predators|掠食者；天敵|The small fish hides from ___ that [want to eat it].|bubbles, nutrients, markings
species|物種；種類|Lions and tigers are two different ___ of [big cats].|rapids, floods, vessels
species|物種；種類|Scientists found a new ___ of frog. [No one had seen this kind of frog before].|drought, spout, flood
features|特徵；特色|[Big ears and a long trunk] are two ___ of an elephant.|floods, droughts, habitats
features|特徵；特色|A camel has special ___, such as [long eyelashes and a hump].|floods, rapids, droughts
models|模仿對象；被模仿者|Harmless flies [copy the way bees look]. The bees are the ___ [that the flies copy].|vessels, floods, bubbles
models|模仿對象；被模仿者|In mimicry, the animals [that others copy] are called ___.|nutrients, rapids, marshes
Batesian|貝氏擬態的（弱的模仿強的）|A [harmless] fly looks like a [dangerous] bee. [Only one of them is dangerous], so this is ___ mimicry.|Müllerian, ultraviolet, shallow
Batesian|貝氏擬態的（弱的模仿強的）|In ___ mimicry, a [weak, safe animal copies a strong, dangerous one].|Müllerian, shallow, tender
environment|環境|Fish cannot live in a [hot, dry] desert ___.|spout, boulder, bubble
environment|環境|Throwing trash into rivers is bad for the ___. [It makes the water and land dirty].|spout, boulder, ambush
defenses|防禦方式|A porcupine's sharp quills are ___. They [keep it safe from animals that want to eat it].|floods, bubbles, nutrients
defenses|防禦方式|Hard shells and bad smells are ___ that animals use to [protect themselves].|rapids, droughts, bubbles
arranged|安排；排列|The teacher ___ the chairs [in a circle].|deserted, excreted, burrowed
arranged|安排；排列|He ___ the books [from the shortest to the tallest].|excreted, swirled, burrowed
poisonous|有毒的|Do not eat that mushroom! It is ___, and [it can make you very sick].|shallow, shimmering, tender
poisonous|有毒的|The bright frog is ___. An animal [that eats it may die].|shallow, deserted, upholstered
markings|斑紋；身上的標記|The ladybug has [black spots] on its back. These ___ make it easy to see.|floods, vessels, nutrients
markings|斑紋；身上的標記|A tiger's [black stripes] are ___ on its fur.|rapids, bubbles, boulders
Müllerian|穆氏擬態的（互相模仿）|Bees and wasps are [both dangerous], and they [look like each other]. This is ___ mimicry.|Batesian, ultraviolet, shallow
Müllerian|穆氏擬態的（互相模仿）|In ___ mimicry, [two dangerous animals look alike, and both of them are really harmful].|Batesian, tender, shallow
toxin|毒素|The snake's bite puts a ___ into the mouse, and [the mouse dies].|perfume, boulder, marsh
toxin|毒素|The frog's skin has a dangerous ___ that [makes other animals sick].|boulder, drought, spout
self-mimicry|自我擬態|The snake's [tail looks like its own head]. This is called ___.|hibernation, drought, perfume
self-mimicry|自我擬態|When [one part of an animal's body looks like another part of its own body], it is ___.|hibernation, drought, desire
eyespots|眼狀斑點|The butterfly has two big ___ on its wings. They [look like the eyes of an owl].|cicadas, boulders, rapids
eyespots|眼狀斑點|Some fish have ___ near their tails, [round marks that look like real eyes].|crawfish, boulders, spouts
habitat|棲息地|The desert is the camel's ___. It [lives there].|ambush, toxin, spout
habitat|棲息地|When people cut down the forest, many birds [lose their ___ and have no place to live].|perfume, froth, spout
rapids|急流|The boat shook up and down in the ___, where [the river runs very fast over rocks].|perfume, vessels, eyespots
rapids|急流|It is not safe to swim in the ___ because [the water moves too fast].|vessels, nutrients, cicadas
boulder|巨石|A huge ___ rolled down the hill. The [rock was bigger than a car].|bubble, cicada, crawfish
boulder|巨石|We climbed on top of a ___, [a very big, heavy rock].|bubble, toxin, drought
marsh|沼澤|Frogs and ducks live in the ___, where [the land is wet and covered with tall grass].|spout, vessel, perfume
marsh|沼澤|Our boots got muddy as we walked through the ___, because [the ground there is soft and full of water].|drought, spout, perfume
crawfish|小龍蝦|A ___ looks like [a small lobster] and [lives in rivers].|cicada, butterfly, boulder
crawfish|小龍蝦|The ___ in the stream [pinched my finger with its claw].|cicada, boulder, butterfly
swirled|旋轉|The leaves ___ [around and around in circles] in the wind.|deserted, excreted, upholstered
swirled|旋轉|The water [went round and round] as it ___ down the drain.|deserted, upholstered, arranged
shimmering|閃閃發光的|The lake was ___ [in the sunlight, like thousands of tiny lights].|poisonous, flocking, cawing
shimmering|閃閃發光的|She wore a ___ dress that [sparkled when the light hit it].|cawing, flocking, shallow
cawing|呱呱叫|The [crows] were ___ so [loudly] that they woke me up.|shimmering, blooming, melting
cawing|呱呱叫|I heard a [black crow] ___ in the tree. [Its voice was loud].|shimmering, blooming, melting
flocking|群聚|Hundreds of birds were ___ [together in one big group].|shimmering, melting, blooming
flocking|群聚|The geese are ___ now. [They come from everywhere to be with one another].|shimmering, melting, blooming
desire|渴望|She has a strong ___ to be a singer. She [wants it more than anything].|flood, marsh, vessel
desire|渴望|His ___ [to win was so strong that he practiced every day].|drought, foam, boulder
burrowed|鑽入|The turtle ___ [into the mud and hid under it].|arranged, upholstered, cawed
burrowed|鑽入|The rabbit ___ [under the ground to make a hole].|arranged, cawed, upholstered
hibernation|冬眠|The bear goes into ___ and [sleeps all winter].|mimicry, drought, ambush
hibernation|冬眠|During ___, animals [do not eat, and they sleep until spring].|mimicry, perfume, ultraviolet
floods|洪水|It rained for ten days, and the ___ [covered the streets with water].|droughts, cicadas, eyespots
floods|洪水|After the heavy rain, the ___ [filled people's houses with river water].|droughts, eyespots, vessels
ambush|埋伏|The tiger hid in the tall grass and waited. It [jumped out at the deer]. It was an ___.|environment, eyespot, ultraviolet
ambush|埋伏|The soldiers [hid behind the rocks and waited to attack]. They were planning an ___.|environment, eyespot, adaptation
upholstered|完全覆蓋|The old chair is now ___ in blue cloth. [Cloth covers all of the seat and back].|burrowed, excreted, deserted
upholstered|完全覆蓋|The sofa was ___ [with soft leather from top to bottom].|cawed, excreted, burrowed
shallow|淺的|The water is ___ here. It [only comes up to my knees].|poisonous, steeped, deep
shallow|淺的|Little children swim in the ___ pool because [the water is not deep].|poisonous, toxic, deep
deserted|拋棄|The puppy was ___ by its owner. [No one came back for it].|arranged, excreted, upholstered
deserted|拋棄|The mother bird ___ the nest and [never came back to it].|excreted, cawed, swirled
tender|柔嫩的|The baby leaves are soft and ___, so [they break easily when you touch them].|ultraviolet, shallow, deserted
tender|柔嫩的|Mom cooked the meat for a long time. Now it is ___ and [very easy to chew].|shallow, deserted, tough
bubbles|泡泡|The boy blew soap ___. [The round balls floated in the air and popped].|boulders, vessels, cicadas
bubbles|泡泡|When a fish breathes out under water, [little round balls of air] called ___ go up.|cicadas, boulders, vessels
clustery|一團一團的|The tiny flowers grow [close together in small groups]. They look ___.|deserted, shallow, ultraviolet
clustery|一團一團的|The butterflies sat in a ___ group, [all very close to each other].|deserted, shallow, steeped
swirl|旋轉|If you stir the milk with a spoon, it will ___ [around in a circle].|caw, hatch, desert
swirl|旋轉|The strong wind made the snow ___ [around and around].|excrete, caw, hatch
spout|噴口|The hot tea came out of the ___ [of the teapot].|marsh, cicada, drought
spout|噴口|This watering can has a long ___. [The water comes out of it].|drought, cicada, marsh
drought|乾旱|It [did not rain for a year]. During the ___, the river became dry.|flood, perfume, froth
drought|乾旱|The plants died in the ___ because [there was no water].|flood, perfume, froth
foam|大泡沫|The big waves hit the rocks and made thick white ___ [full of bubbles].|boulder, perfume, drought
foam|大泡沫|Dad put [white, bubbly] shaving ___ on his face before he shaved.|drought, boulder, nutrients
froth|細泡沫|The hot chocolate has a layer of ___ on top. It is [made of tiny bubbles].|vessels, boulder, marsh
froth|細泡沫|If you shake the milk hard, [lots of tiny bubbles] make ___ on top of it.|drought, perfume, vessels
excreted|排出體外|The caterpillar ate leaves, and then its body ___ [the waste it did not need].|arranged, deserted, upholstered
excreted|排出體外|Extra salt is ___ [from the body when we sweat].|arranged, upholstered, deserted
vessels|血管|[Blood moves through] tiny ___ in your body.|markings, cicadas, boulders
vessels|血管|The heart pushes [blood into the ___, which carry it to every part of the body].|eyespots, rapids, cicadas
nutrients|養分|Vegetables have many ___ that [help your body grow strong].|toxins, boulders, floods
nutrients|養分|Plants take in water and ___ from the soil. [They need these to grow].|toxins, cicadas, rapids
steeped|浸泡的|The tea bag was ___ [in hot water for five minutes].|cawed, deserted, burrowed
steeped|浸泡的|The leaves were ___ [in water all night until the water turned brown].|cawed, deserted, arranged
cicadas|蟬|On summer days, ___ [make loud buzzing sounds in the trees].|crawfish, boulders, vessels
cicadas|蟬|___ are [insects] that [live under the ground for years and then sing in the trees].|Crawfish, Boulders, Vessels
perfume|香氣|The roses have a sweet ___. I love [the way they smell].|toxin, flood, boulder
perfume|香氣|Bees find the flower because of its ___, [the nice smell in the air].|drought, boulder, spout
ultraviolet|紫外線（的）|[Sunscreen protects your skin] from the sun's ___ light.|shallow, tender, clustery
ultraviolet|紫外線（的）|Bees can see ___ light, but [people's eyes cannot see it].|tender, shallow, clustery
toxic|有毒的|The smoke from the fire was ___. [People who breathed it got very sick].|shallow, clustery, tender
toxic|有毒的|Keep this cleaner away from babies. It is ___ and [will hurt them if they drink it].|shallow, clustery, flocking`, lt: String.raw`
unique|獨特的|[No other animal in the world is like it]. It is ___.|similar, broken, common
unique|獨特的|Every person's fingerprint is ___. [No two are the same].|broken, similar, common
monotreme|單孔目動物（會下蛋的哺乳類）|An echidna is a ___, [a mammal that lays eggs].|sensor, burrow, specimen
monotreme|單孔目動物（會下蛋的哺乳類）|The platypus is a ___ because it [feeds its babies milk but also lays eggs].|sensor, burrow, collection
adaptation|適應|A camel's hump is an ___ that [helps it live in the dry desert].|egg, insect, echidna
adaptation|適應|Thick white fur is an ___. It [helps the polar bear live in the cold].|insect, egg, echidna
sensor|感應器|The door has a ___. It [knows when someone is near and opens by itself].|burrow, creature, monotreme
sensor|感應器|This light has a ___ that [feels movement, so the light turns on when you walk by].|creature, burrow, mammal
creature|生物|What is that strange ___? It [has eight legs, and it is eating a bug]!|sensor, burrow, collection
creature|生物|Every living ___, [from a tiny ant to a big whale], needs food.|burrow, sensor, collection
mammal|哺乳動物|A dog is a ___. It [has fur and feeds its babies milk].|sensor, burrow, reptile
mammal|哺乳動物|A whale lives in the sea, but it is a ___ because [it feeds its babies milk].|fish, burrow, sensor
rare|稀有的|This stamp is very ___. [There are only three of them in the world].|common, similar, empty
rare|稀有的|Snow is ___ in this hot city. [It has snowed only once in 50 years].|common, similar, angry
burrow|洞穴|The platypus [digs a ___ in the ground and sleeps inside it].|sensor, creature, specimen
burrow|洞穴|The rabbit ran [into its ___ under the ground] to hide from the fox.|specimen, sensor, collection
specimen|標本|The scientist looked at a dead butterfly ___ [in a glass box at the museum].|sense, burrow, survival
specimen|標本|The museum keeps [a dead platypus in a case so that people can study it]. It is a ___.|sense, burrow, sensor
collection|收藏品|My brother [has 200 toy cars]. He is proud of his ___.|burrow, survival, sense
collection|收藏品|She [has been saving stamps for years]. Now there are 500 stamps in her ___.|survival, burrow, sensor
forage|找尋食物|At night, the platypus likes to ___ in the river. It [looks for worms and shrimp to eat].|hatch, melt, bloom
forage|找尋食物|Squirrels ___ [for nuts] in the forest [because they are hungry].|hatch, melt, bloom
notable|值得注意的|The most ___ thing about the platypus is its bill. [Everyone notices it first].|common, similar, boring
notable|值得注意的|She is a ___ scientist. [Her work is in many books, and people know her name].|boring, lazy, similar
hatch|孵化|The eggs will ___ soon, and [baby birds will come out].|forage, melt, bloom
hatch|孵化|The mother bird sat on her eggs [until they were ready to ___, and then the chicks broke the shells].|forage, melt, bloom
similar|相似的|The twins look very ___. [I can't tell who is who].|different, rare, empty
similar|相似的|These two bags are ___. [They have the same color and almost the same shape].|different, empty, unique
survival|生存|Water is important for ___. [Without it, animals will die].|collection, specimen, burrow
survival|生存|The hikers were lost in the snow. Finding food and a warm place was important for their ___, [or they could die].|burrow, collection, specimen
sense|感官|Dogs have a great ___ [of smell].|burrow, specimen, collection
sense|感官|People who cannot see use their ___ [of touch to read with their fingers].|burrow, specimen, collection` },
    g6: { it: String.raw`
vanished|消失；不見|The magician waved his hand, and the rabbit ___. [No one could see it anymore].|shouted, multiplied, arrived
vanished|消失；不見|My keys were on the table a minute ago, but now they have ___. [I cannot find them anywhere].|spoken, grown, laughed
miserable|悲慘的；痛苦的|It rained all day, his tent broke, and he was cold and hungry. He felt ___ [and wanted to cry].|beneficial, therapeutic, cheerful
miserable|悲慘的；痛苦的|The lost puppy looked so ___ that [everyone felt sorry for it].|equestrian, beneficial, cheerful
irritable|易怒的；煩躁的|When my brother does not sleep enough, he is ___ [and gets angry at small things].|cheerful, patient, generous
irritable|易怒的；煩躁的|Dad was hungry and tired, so he was ___. [Even a small noise made him shout].|calm, delighted, patient
threateningly|威脅地|The dog [showed its teeth and growled] ___ at the stranger.|kindly, happily, gently
threateningly|威脅地|["Give me your money, or you will be sorry,"] the thief said ___.|politely, joyfully, gratefully
impetuous|衝動的；魯莽的|Leo is ___. He [jumps into things quickly without thinking first].|careful, patient, wise
impetuous|衝動的；魯莽的|It was the most ___ decision of her life: she [bought the car in two minutes without asking anyone].|careful, hesitant, thoughtful
dominate|支配；控制|The biggest male chimpanzee wants to ___ the group and [control all the others].|obey, thank, forget
dominate|支配；控制|One strong team can ___ the game when [it controls the ball the whole time].|lose, ignore, forget
ravine|峽谷；深谷|The river cut deep into the land and made a ___ [with steep walls on both sides].|meadow, desert, beach
ravine|峽谷；深谷|The hikers needed a rope bridge to cross the ___, because [it was very deep and narrow].|meadow, foliage, classroom
foliage|葉子；枝葉|In fall, the ___ turns [red and yellow, and then the leaves drop to the ground].|ravine, frost, clamor
foliage|葉子；枝葉|The monkey hid in the thick ___. We could only see [leaves and branches].|frost, clamor, motivation
retreated|撤退；退縮|The soldiers saw that they were losing, so they ___ [and went back to their camp].|attacked, celebrated, advanced
retreated|撤退；退縮|When the fire got too hot, the firefighters ___ [to a safer place behind the wall].|melted, slept, exploded
community|群體；社群|The people in this ___ [live in the same area and help one another].|ravine, foliage, frost
community|群體；社群|Everyone in our ___ [came together to clean the park near our homes].|motivation, clamor, foliage
therapeutic|有療效的|Riding horses is ___ for sick children. [It helps them heal and feel better].|miserable, impetuous, harmful
therapeutic|有療效的|After her injury, she took ___ baths in warm water [to make her leg heal faster].|miserable, impetuous, dangerous
strength|力量|She lifts weights every day to build her ___. [Now she can carry very heavy boxes].|frost, foliage, vexation
strength|力量|An elephant has the ___ [to pull down a whole tree].|foliage, frost, vexation
beneficial|有益的|Vegetables are ___ to your body. [They help you stay healthy].|harmful, miserable, hesitant
beneficial|有益的|The new playground was ___ to everyone: [children got exercise, and parents made new friends].|harmful, impetuous, irritable
motivation|動力|His ___ for practicing every day is [that he really wants to win the race].|foliage, ravine, frost
motivation|動力|When I feel like giving up, my coach's kind words give me the ___ [to keep trying].|vexation, clamor, frost
hesitant|猶豫的|She was ___ to jump into the pool. [She was not sure, so she stood at the edge for a long time].|beneficial, therapeutic, equestrian
hesitant|猶豫的|The new student gave a ___ answer. [He spoke slowly because he was not sure].|confident, therapeutic, paralyzed
paralyzed|癱瘓的|After the accident, his legs were ___. [He could not move them at all], so he used a wheelchair.|beneficial, hesitant, engrossed
paralyzed|癱瘓的|The spider's poison left the insect ___. [It was alive, but it could not move at all].|energetic, impetuous, generous
dressage|馬術盛裝舞步|In ___, [the horse and rider perform graceful steps, almost like dancing].|archery, swimming, soccer
dressage|馬術盛裝舞步|The judges gave the horse a high score in ___ because [every careful step matched the music].|archery, chess, swimming
equestrian|馬術的|Horse jumping is an Olympic ___ sport, because [the athletes ride horses].|water, winter, ball
equestrian|馬術的|She wears a helmet and boots to her ___ lessons, where [she learns to ride a horse].|piano, cooking, swimming
independence|獨立|Grandpa wants to keep his ___. [He cooks, shops, and does everything by himself without help].|vexation, clamor, foliage
independence|獨立|The country won its ___ [and was no longer ruled by another country].|foliage, vexation, dressage
stability|穩定性|A chair with four strong legs has good ___. [It does not shake or fall over].|motivation, clamor, independence
stability|穩定性|The rider tried to keep her ___ on the horse [so that she would not fall off].|foliage, frost, clamor
stray|流浪的|The ___ cat [has no home and no owner], so it sleeps in the street.|wealthy, equestrian, therapeutic
stray|流浪的|We took the ___ dog to the shelter because [nobody owned it].|wooden, beneficial, equestrian
trespass|擅自闖入|The sign says "Private Land." Do not ___. [You cannot go in without permission].|intercede, vanish, sneeze
trespass|擅自闖入|The farmer was angry because people often ___ [on his field without asking him].|intercede, dominate, forgive
disappear|消失|When the sun comes out, the snow will slowly ___ [until there is nothing left].|trespass, intercede, dominate
disappear|消失|The plane flew into the clouds, and we watched it ___. [Then we could not see it anymore].|trespass, intercede, whisper
mongrel|雜種狗|My dog is a ___. [Its mother is a poodle, and its father is a mix of many different kinds of dogs].|goldfish, ravine, parrot
mongrel|雜種狗|It was not an expensive dog. It was just a ___, [a mix of many kinds of dogs].|ravine, kitten, parrot
frost|霜|On the cold winter morning, [a thin layer of white ice covered the grass]. It was ___.|foliage, clamor, sunshine
frost|霜|The ___ on the window [was white and icy, and it melted] when the sun came up.|foliage, ravine, clamor
engrossed|全神貫注的|He was so ___ in his book that [he did not hear the phone ring].|paralyzed, hesitant, beneficial
engrossed|全神貫注的|The children were ___ in the movie. [They did not look away even once].|uninterested, therapeutic, hesitant
intercede|替人求情|Two boys were in trouble, so their friend tried to ___ for them. [He asked the teacher not to punish them].|trespass, vanish, retreat
intercede|替人求情|Please ___ for me! [Talk to the king and ask him to let me go].|trespass, disappear, compete
waifs|流浪兒|The ___ [had no homes and no parents], so they slept in the street.|ravines, teachers, judges
waifs|流浪兒|The kind woman gave food and beds to the ___, [poor children who lived alone on the street].|ravines, kings, riders
vexation|惱怒|Mom sighed in ___ when [we broke the same window for the third time].|delight, independence, foliage
vexation|惱怒|His face showed his ___. [He was annoyed because the bus was late again].|joy, independence, dressage
clamor|喧鬧聲|There was a great ___ in the hall. [Everyone was shouting at the same time].|silence, frost, foliage
clamor|喧鬧聲|The ___ of [car horns, loud music, and shouting people] kept me awake all night.|silence, foliage, stability
`, lt: String.raw`
companion|夥伴；同伴|Grandma's dog is her best ___. [It goes everywhere with her and keeps her from feeling lonely].|hurdle, enemy, ravine
companion|夥伴；同伴|I do not like to travel alone, so I always take a ___ [to go with me].|hurdle, bluff, corral
anxiety|焦慮；不安|Before the big test, she was full of ___. [Her hands were shaking, and she could not stop worrying].|joy, confidence, pride
anxiety|焦慮；不安|Speaking in front of the class gives him ___. [He feels worried and scared].|confidence, pleasure, relief
illustrate|說明；舉例解釋|The teacher drew a picture to ___ her idea, [so everyone could understand it].|exclude, forget, hide
illustrate|說明；舉例解釋|Let me ___ my point [with an example].|exclude, forget, ignore
hurdle|障礙；困難|Learning to read was a big ___ for Tim. [It was very difficult, but he worked hard and got past it].|benefit, companion, gift
hurdle|障礙；困難|Not having enough money was the biggest ___ [that stopped them from finishing the new school].|benefit, reward, companion
handler|動物訓練員|The dog's ___ [trains it and gives it commands].|whinny, corral, hurdle
handler|動物訓練員|At the zoo, the elephant's ___ [feeds it and teaches it what to do].|hurdle, bluff, ravine
exclude|排除；不包括|It is not kind to ___ someone from the game. [Everyone should be able to play].|benefit, illustrate, praise
exclude|排除；不包括|Please ___ the broken toys. [Do not put them in the box with the good ones].|include, illustrate, benefit
objective|目標；目的|Our ___ is [to collect 500 books by June]. We will work hard to reach it.|anxiety, companion, corral
objective|目標；目的|The main ___ of the game is [to get the ball into the net].|companion, handler, stallion
benefit|好處；使受益|One ___ of reading with a dog is [that children feel calm and read better].|hurdle, danger, corral
benefit|好處；使受益|Exercise can ___ your health. [It makes your heart stronger].|harm, exclude, corral
elaborate|詳細說明；精心設計的|Your answer is too short. Can you ___ [and give us more details]?|whinny, exclude, skitter
elaborate|詳細說明；精心設計的|The queen's dress was very ___, [with hundreds of tiny flowers, beads, and gold lines].|plain, empty, hungry
volunteer|志工；自願做|She works at the animal shelter as a ___. [She helps for free because she wants to].|hurdle, stallion, customer
volunteer|志工；自願做|Who will ___ to clean the classroom? [Raise your hand if you want to help].|refuse, forget, skitter
mill|原地打轉|The cows had no place to go, so they began to ___ around, [walking in circles in the same place].|fly, elaborate, illustrate
mill|原地打轉|Before the gate opened, the horses could only ___ around in the pen. [They moved in circles and went nowhere].|swim, illustrate, volunteer
skitter|輕快地跑動|We turned on the light and saw the little mice ___ [quickly across the floor on their tiny feet].|whinny, elaborate, volunteer
skitter|輕快地跑動|Small lizards ___ [over the rocks with quick, light steps].|elaborate, whinny, illustrate
quivering|顫抖|The horse's ___ showed that she was afraid. [Her whole body was shaking].|sleeping, laughing, singing
quivering|顫抖|I felt the ___ of the little bird in my hand. [It could not stop shaking] because it was cold.|singing, corral, bluff
bluff|懸崖|He stood at the edge of the ___ and looked down. [The ground was far, far below him].|corral, hurdle, puddle
bluff|懸崖|The horses could not go any further. They were on top of a ___, [a high, steep cliff].|stallion, corral, companion
corral|畜欄|The cowboy led the horses into the ___ [and closed the gate so that they could not run away].|bluff, whinny, hurdle
corral|畜欄|They built a ___ [with a wooden fence all around it to keep the horses inside].|bluff, stallion, mustang
mustang|野馬|The ___ is [a wild horse that lives free on the plains]. No one owns it.|corral, handler, companion
mustang|野馬|It took many weeks for the cowboy to tame the ___, because [the wild horse had never had a rider].|bluff, corral, ravine
stallion|公馬|The ___ is [a male horse, and he protects the mares in his herd].|corral, handler, bluff
stallion|公馬|The foal's mother is a mare, and its father is a big black ___. [He is the male horse that leads the herd].|corral, bluff, ravine
ravine|峽谷|The horses ran down into the ___, [a deep, narrow valley with steep sides].|corral, stallion, hurdle
ravine|峽谷|Long ago, a river cut through the rock and left a deep ___ [between the two hills].|companion, stallion, mustang
whinny|嘶鳴|Horses ___ [to call to each other]. It is [a loud, high sound].|elaborate, illustrate, volunteer
whinny|嘶鳴|I heard the mare ___ [in a high voice when she saw her baby].|elaborate, volunteer, illustrate
triumphantly|得意洋洋地|"We won! We won!" the players shouted ___ [and held up the gold cup].|sadly, nervously, silently
triumphantly|得意洋洋地|After he finally caught the wild horses, the cowboy rode home ___, [proud that he had won].|angrily, sadly, fearfully
` }
  };
  const memo = {};
  function bank(g, side) {
    const k = g + side; if (memo[k]) return memo[k];
    const raw = RAW[g] && RAW[g][side]; if (!raw) return [];
    return (memo[k] = raw.trim().split('\n').map((l, i) => {
      const [w, zh, s, d] = l.split('|');
      const cap = /^\[?___/.test(s);   // 空格在句首 → 答案也要大寫，不然大小寫就洩漏答案
      return { id: k + i, w, zh, s, ans: cap ? w[0].toUpperCase() + w.slice(1) : w, bad: d.split(', ') };
    }));
  }
  /* used＝這一輪要考的題目 id：單字卡的例句挑「不會考」的那一句，不然等於先看到答案 */
  const words = (g, side, used) => {
    const m = new Map(), u = new Set(used || []);
    bank(g, side).forEach(q => { const h = m.get(q.w); if (!h || (h.hot && !u.has(q.id))) m.set(q.w, { w: q.w, zh: q.zh, hot: u.has(q.id), ex: q.s.replace(/[\[\]]/g, '').replace('___', q.ans) }); });
    return Array.from(m.values());
  };
  const isOn = (g, at) => { const t = at === undefined ? Date.now() : at; return !!RAW[g] && t >= FROM && t < TO; };
  const p2 = (n) => String(n).padStart(2, '0');
  const day = (at) => { const d = new Date(at === undefined ? Date.now() : at); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };
  const keyOf = (g, side, at) => `${WEEK[g]}_chal-fe${side}-${day(at)}`;
  /* 這段期間任何一天過關都算 */
  const passed = (prog, g, side) => { const pre = `${WEEK[g]}_chal-fe${side}-`; return Object.keys(prog || {}).some(k => k.startsWith(pre) && prog[k] && prog[k].done); };
  /* v858 老師後台「今日概況」：一位學生每張總複習卡的每一關最高幾分、過了沒。items 的 score 已經是百分比；EG＝ExamGrammar */
  function summary(items, g, EG) {
    const all = items || {}, set = (k) => EG && EG.forGrade && EG.forGrade(k);
    const part = (n, key) => { const pre = key.replace(/-\d{8}$/, '-'), got = Object.keys(all).filter(k => k.startsWith(pre) && all[k]).map(k => all[k]), sc = got.map(x => x.score).filter(x => x != null);
      return { n, tried: got.length > 0, done: got.some(x => x.done), pct: sc.length ? Math.max(...sc) : null }; };
    const card = (name, parts) => ({ name, parts, did: parts.filter(x => x.done).length, total: parts.length });
    const gr = set(g), ws = set(g + 'ws'), st = (S) => S.STAGES.map((s, i) => part(s.tab || s.zh, S.keyOf(i)));
    return [WEEK[g] && card('單字', SIDES.map(s => part(s.zh, keyOf(g, s.id)))), gr && gr.OPEN && card('文法', st(gr)), ws && ws.OPEN && card('Word Study', st(ws))].filter(Boolean);
  }
  /* 錯題再練：錯的字各一題，優先換另一句 */
  function redo(g, side, wrongQs, rnd) {
    const R = rnd || Math.random;
    return shuffle(Array.from(new Map(wrongQs.map(q => [q.w, q])).values()), R).map(q => {
      const o = bank(g, side).find(x => x.w === q.w && x.id !== q.id) || q;
      return { ...o, opts: shuffle([o.ans].concat(o.bad), R) };
    });
  }
  const shuffle = (a, rnd) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  /* 選 20 題。mem＝{ q: { 題id: 出過幾次 }, w: { 字: 出過幾次 }, x: { 字: 還沒答對的錯 } } */
  function pick(g, side, mem, rnd) {
    const R = rnd || Math.random, m = mem || {}, qn = m.q || {}, wn = m.w || {}, wx = m.x || {};
    const by = new Map();
    shuffle(bank(g, side), R).sort((a, b) => (qn[a.id] || 0) - (qn[b.id] || 0)).forEach(q => { if (!by.has(q.w)) by.set(q.w, []); by.get(q.w).push(q); });
    const rank = (w) => (wx[w] ? 0 : !wn[w] ? 1 : 1 + wn[w]);
    const ws = shuffle(Array.from(by.keys()), R).sort((a, b) => rank(a) - rank(b));
    const out = [];
    for (let k = 0; out.length < N && k < 9; k++) for (const w of ws) { if (out.length < N && by.get(w)[k]) out.push(by.get(w)[k]); }
    /* 同一個字的兩句不要連著出 */
    const mix = shuffle(out, R);
    for (let i = 1; i < mix.length; i++) if (mix[i].w === mix[i - 1].w) { const j = mix.findIndex((x, n) => x.w !== mix[i].w && (!mix[n - 1] || mix[n - 1].w !== mix[i].w) && (!mix[n + 1] || mix[n + 1].w !== mix[i].w)); if (j >= 0) [mix[i], mix[j]] = [mix[j], mix[i]]; }
    return mix.map(q => ({ ...q, opts: shuffle([q.ans].concat(q.bad), R) }));
  }
  function remember(mem, qs, wrongIds, cz, czWrong) {
    const m = { c: { ...((mem || {}).c) }, q: { ...((mem || {}).q) }, w: { ...((mem || {}).w) }, x: { ...((mem || {}).x) } }, bad = new Set(wrongIds);
    qs.forEach(q => { m.q[q.id] = (m.q[q.id] || 0) + 1; m.w[q.w] = (m.w[q.w] || 0) + 1; delete m.x[q.w]; });
    qs.forEach(q => { if (bad.has(q.id)) m.x[q.w] = 1; });
    (cz || []).forEach(c => { m.c[c.id] = (m.c[c.id] || 0) + 1; }); (czWrong || []).forEach(w => { m.x[w] = 1; });
    return m;
  }
  /* v847 文章填空（Alan：20 題後面再兩篇；word bank 10 個字、填 6 個、4 個用不到；每一格只能有一個字說得通）
     {字}＝空格，[ ]＝線索（對完答案會標黃線），x＝用不到的 4 個字。改文章一定要重新檢查「其他 9 個字放進去都不通」。 */
  const CLOZE = {
    g6it: [
      { t: 'In the Forest', x: 'dressage, frost, hesitant, motivation', s: 'Anna went into the forest to study chimpanzees. The {foliage} was so thick that [she could see only green leaves above her]. She walked along a deep {ravine} [with steep walls of rock on both sides]. Suddenly, a big male chimpanzee stared at her. He [shook a branch and showed his teeth] {threateningly}. Anna slowly {retreated} [and went back to a safe place behind a tree]. This male wanted to {dominate} the group. [All the others were afraid of him and did what he wanted]. Anna watched them every day. The chimpanzees [shared food, cleaned each other, and took care of the babies together]. They lived in a close {community}.' },
      { t: 'Riding Again', x: 'mongrel, clamor, trespass, foliage', s: 'After a car accident, the legs of a girl named Emma were {paralyzed}. [She could not move them], so she had to use a wheelchair. It was the most {miserable} time of her life. [She cried every night, and nothing made her happy]. Then a doctor told her about {therapeutic} riding, which [uses horses to help sick people get better]. At first, Emma was {hesitant} to get on the horse. [She was not sure that it was safe, so she waited a long time]. But she kept trying. She slowly built {strength} in her arms, [and soon she could pull her whole body up]. Today Emma [goes to school, cooks, and gets dressed all by herself]. She is proud of her {independence}.' },
      { t: 'The Dog and Mr. Lee', x: 'dressage, ravine, engrossed, waifs', s: 'It was a cold morning, and [thin white ice covered the grass]. Ben stepped on the {frost} and saw a {stray} dog. [It had no home and no owner]. Ben took it home, but the dog loved to run. It often ran into the garden of Mr. Lee, [even though the sign said "Do Not Enter"]. "Your dog must not {trespass} [on my land]!" said Mr. Lee. His {vexation} grew [every time he saw his broken flowers, and he shouted angrily]. He wanted to send the dog away. So Ben asked his sister to {intercede} for the dog. [She asked Mr. Lee to give it one more chance]. He said yes. Ben fixed the fence, and the dog stayed home. Soon the anger of Mr. Lee began to {disappear}, [and one day it was all gone].' },
      { t: 'A Day at the Horse Show', x: 'waifs, frost, foliage, ravine', s: 'Lily went to the {equestrian} show in the city. [All the athletes there ride horses]. First, she watched the {dressage}. [The horses moved with slow, beautiful steps, as if they were dancing]. Lily was so {engrossed} in the show that [she forgot to eat her lunch]. Next, a new rider came out. He was young and {impetuous}. [He started before the bell rang and rode too fast without thinking]. His horse jumped, and he lost his {stability} [and almost fell off]. There was a great {clamor}. [Everyone in the crowd shouted at the same time]. Luckily, no one was hurt.' }],
    g6lt: [
      { t: 'Reading to Rusty', x: 'corral, stallion, whinny, bluff', s: 'Reading was a big {hurdle} for Max. [It was very hard for him, and he made many mistakes]. When he had to read aloud in class, he was full of {anxiety}. [His hands shook, and he worried all day]. Then he heard about Rusty, a dog that listens to children read. Many people {volunteer} at the library with their dogs. [They help for free because they want to]. "We do not {exclude} anyone," they say. ["Every child can join us."] Their {objective} is [to help every child finish one book a month]. Rusty never laughs at mistakes. He [sits next to Max every time, like a good friend], so Max calls him his best {companion}.' },
      { t: 'The Cowboy and the Wild Horses', x: 'objective, hurdle, anxiety, elaborate', s: 'A cowboy followed a group of wild horses. Their leader was a big black {stallion}, [the strongest male horse in the group]. The horses ran down into a deep {ravine}, [a narrow valley with steep walls]. Then a storm came. The horses were afraid, and the cowboy could hear them {whinny}. [They cried out in high, loud voices]. After the rain, he rode behind them and led them into the {corral}. [It had a strong wooden fence, so they could not get out]. The horses had nowhere to go, so they began to {mill} around, [walking in circles in the same place]. The cowboy raised his hat {triumphantly} [and shouted, "I did it!"]' },
      { t: 'The Animal Talk', x: 'corral, bluff, ravine, triumphantly', s: 'Mei gave a talk about animals. She was scared, and everyone could hear the {quivering} in her voice. [It would not stop shaking]. First, she [drew a picture on the board] to {illustrate} [what a lizard looks like]. "Small lizards {skitter} [over the hot sand with quick, light steps]," she said. Her teacher asked her to {elaborate} on this. ["Please tell us more details,"] he said. Next, Mei talked about the {mustang}, [a wild horse that lives free and has no owner]. At the end, she explained one {benefit} of learning about animals: [it helps us take better care of them].' }],
    g3it: [
      { t: 'The Lake Trip', x: 'seasons, symmetry, blind, numbers', s: 'Sam and his sister wanted to cross the lake. They [tied six logs together] to make a {raft}, and it floated on the water. They sailed to a small {island}. It had trees, white sand, and [water on every side]. Soon they were very {hungry} because [they had not eaten any lunch]. Sam had only one sandwich, so he [cut it in half] to {share} it [with his sister]. Then dark clouds came. A bird cried loudly to {warn} them [that a storm was coming]. They quickly went home. The next morning, the rain stopped, and they saw a {rainbow} with [seven colors across the sky].' },
      { t: 'Helping Grandma', x: 'hunt, danger, colony, blind', s: 'Grandma [grows tomatoes and roses] in her {garden}. I love to help her [water the plants]. One morning, a {butterfly} [opened its wings and flew] onto a red rose. Its wings had orange and black stripes. "Look!" said Grandma. "The stripes {repeat} [again and again]: orange, black, orange, black." The [left wing looked exactly the same as the right wing], so the wings had {symmetry}. Grandma told me that her plants change in all four {seasons}, [from spring to winter]. A few months later, it was very cold. I stood outside, and a tiny white {snowflake} [fell from the sky and melted on my hand].' },
      { t: 'The Quiet Forest', x: 'garden, snowflake, blind, order', s: 'Long ago, many {wolves} lived in this forest. They were [gray animals that howled at the moon]. At night, they went out in a group to {hunt} deer [because they needed meat to eat]. Then people killed all of them. Now the deer had nothing to fear, and the {population} of deer grew [from 100 to 2,000]. They ate and ate. Soon there was a food {shortage}. [There was not enough grass for all the deer]. Every deer wanted the last bits of grass, so they had to {compete} [against each other]. Many deer became sick. At last, people brought the gray animals back. The grass grew again. The sick deer [had food and rest], so they began to {recover} [and get strong again].' },
      { t: 'Two Friends under the Sea', x: 'seasons, snowflake, raft, arrange', s: 'A goby is a fish, but a shrimp is not. They are [two different kinds of animals], or two different {species}. They live together at the bottom of the sea. The shrimp is almost {blind}. [It cannot see well], so it needs help. But it is very good at digging. It [digs a deep hole in the sand], and they both sleep inside this {burrow}. The goby has very good eyes, so it can {detect} [a shark that is still far away]. Sharks are {predators}. They [hunt and eat small fish]. When a shark comes near, the goby moves its tail, and they both hide. The goby and the shrimp are good {allies} because [they help each other stay safe].' }],
    g3lt: [
      { t: 'Trouble on the Farm', x: 'multiply, reintroduce, admit, habitat', s: 'Mr. Hill is a {rancher}. [His job is to raise animals on his big farm]. Every day, he feeds his {livestock}: [200 cows, 50 sheep, and 10 pigs]. One winter, hungry wolves came near the farm. [Wolves hunt and eat other animals], and his slow sheep were easy {prey} for them. Mr. Hill could build a fence, or he could buy two big dogs. [He thought about it all night, and in the morning he chose the dogs]. It was a hard {decision}, but it worked. Now only one wolf still comes near. It is a {solitary} wolf. It [lives alone and has no family]. The sheep are safe. They do not {suffer} from [fear and pain] anymore.' },
      { t: 'The Foxes Come Back', x: 'rancher, livestock, decision, solitary', s: 'This forest is the {habitat} of many animals. [They find their food, water, and homes here]. Some years ago, there were too many rabbits. Rabbits {multiply} very fast. [Two rabbits can become forty in one year]! They ate all the young trees. People wanted to {reduce} the number of rabbits [from 900 to 300]. They remembered that foxes had lived there long ago. So they made a plan to {reintroduce} foxes to the forest and [bring them back again]. At first, some people were angry. "This forest does not {belong} to foxes!" they said. ["It is ours!"] But one year later, the young trees were growing again. Now everyone knows that foxes are very {important} to the forest. [Without them, the young trees would die].' }],
    g4it: [
      { t: 'Butterfly Tricks', x: 'drought, foam, boulder, perfume', s: 'There are more than 17,000 {species} of butterflies in the world, [such as the monarch and the blue morpho]. Many birds are dangerous {predators} that [hunt and eat butterflies]. How do butterflies stay safe? Some have two big {eyespots} on their wings. [These round spots look like the eyes of an owl], so birds are scared. The monarch does not need to hide because it is {poisonous}. [If a bird eats it, the bird gets very sick]. The viceroy [copies the way the monarch looks], so birds leave it alone, too. This kind of [copying] is called {mimicry}. Butterflies are small and weak, so they need {defenses} like these [to protect themselves].' },
      { t: 'A Turtle in the River', x: 'perfume, ultraviolet, models, nutrients', s: 'A young turtle lived in a river. One day, she swam into the {rapids}, where [the water ran very fast over the rocks]. She was tired, so she climbed onto a {boulder}, [a rock as big as a car], and rested in the sun. Then she caught a {crawfish} [with two claws and a hard shell] and ate it for lunch. When winter came, the turtle {burrowed} [deep down into the soft mud]. There she began her long {hibernation}. [She slept until spring]. The next summer was hard. [It did not rain for four months, and the river almost dried up]. The {drought} made life difficult for every animal.' },
      { t: 'In the Summer Garden', x: 'floods, ambush, boulder, mimicry', s: 'On hot summer days, you can hear {cicadas} in the trees. These [insects sing very loudly]. Other insects are quiet because they are busy eating. They love new leaves, because new leaves are soft and {tender}, and [easy to chew]. The leaves are also full of {nutrients}, such as [vitamins that help the insects grow]. Flowers cannot walk, so they need bees to visit them. [They smell sweet], and their {perfume} brings the bees. Bees can also see {ultraviolet} light. It is [a kind of light that people cannot see]. This garden is a good {habitat} for all these insects because [they can find food, water, and a home here].' },
      { t: 'The Hungry Fox', x: 'mimicry, toxin, cicadas, hibernation', s: 'Early in the morning, the {marsh} was quiet. [Tall grass grew in this wet, muddy land]. Then the sun came up, and the water was {shimmering} [like gold and silver lights]. Hundreds of birds were {flocking} together [to make one big group]. But a fox was hiding in the grass. It [waited quietly to jump out and catch a bird]. The birds did not know about this {ambush}. Suddenly, a crow saw the fox and screamed! All the birds flew away. They {deserted} their nests and [never came back to them]. The fox caught nothing, so it still had a strong {desire} for food. [It wanted to eat so much]!' }],
    g4lt: [
      { t: 'The Platypus', x: 'specimen, collection, similar, rare', s: 'The platypus has fur and [feeds its babies milk], so it is a {mammal}, [just like a dog or a cat]. It [digs a long hole next to the river] and sleeps inside this {burrow}. The mother lays two eggs there. The eggs {hatch} after ten days, and [the tiny babies come out]. At night, the platypus goes into the river to {forage}. [It looks for worms and shrimp to eat]. It closes its eyes under the water, but its bill works like a {sensor}. [It can feel where the food is]. The bill is very important for the animal\'s {survival}. [Without it, the platypus could not find food and would die].' },
      { t: 'A Day at the Museum', x: 'burrow, mammal, hatch, forage', s: 'Mia and her dad went to a museum. It had a big {collection} of [more than 500 insects]. A scientist showed them one {specimen}, [a dead beetle in a glass box that people use to study]. "This beetle is very {rare}," she said. ["There are only ten of them in the whole world."] The next beetle was {similar} to the first one. [It had almost the same color and the same shape]. Then Mia saw an insect that looked just like a stick. [Over a very long time, its body changed to help it hide from birds]. Scientists call this kind of change {adaptation}. Dad told Mia about ants, too. Ants cannot see well, but they have a strong {sense} of smell. [They use it to find food].' }] };
  const clozes = (g, side) => (CLOZE[g + side] || []).map((c, i) => { const a = c.s.match(/\{[^}]+\}/g).map(w => w.slice(1, -1)); return { id: `${g}${side}-c${i}`, t: c.t, s: c.s, ans: a, extra: c.x.split(', ') }; });
  /* 抽兩篇：沒做過的先。word bank 每次重新排 */
  const pickCloze = (g, side, mem, rnd) => { const R = rnd || Math.random, n = (mem || {}).c || {};
    return shuffle(clozes(g, side), R).sort((a, b) => (n[a.id] || 0) - (n[b.id] || 0)).slice(0, 2).map(c => ({ ...c, bank: shuffle(c.ans.concat(c.extra), R) })); };
  /* v846 考前那兩週（W18、W19）大廳的信。G3、G4、G6 都有；過了 TO 就自動變回平常的信 */
  const EXAM_WEEK = Date.parse('2027-01-04T00:00:00+08:00');
  const letter = (weekId, at) => { const t = at === undefined ? Date.now() : at;
    if (!/^(g4-|g6-)?2026F-W1[89]$/.test(weekId || '') || t >= TO) return null;
    return [(t < EXAM_WEEK ? '下個禮拜' : '這個禮拜') + '就要考期末考了！', /^g4/.test(weekId) ? '要準備的有外師的單字、中師的單字、文法，還有 Word Study。' : '要準備的有外師的單字、中師的單字，還有文法題練習。']; };
  /* v856：這一週就算沒放單元，也有總複習可以做 → 學生端不能把它當空的藏起來。W19 等考試那週開始才算 */
  const weekOpen = (weekId, at) => { const t = at === undefined ? Date.now() : at; return OPEN && !!letter(weekId, t) && (/W18$/.test(weekId) || t >= EXAM_WEEK); };
  return { OPEN, clozes, pickCloze, letter, weekOpen, summary, FROM, TO, N, PASS, SIDES, WEEK, bank, words, isOn, day, keyOf, passed, pick, redo, remember };
});
