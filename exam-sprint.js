/* exam-sprint.js — v840 🎯 期末單字總複習（Alan 2026-12-30：「一登入按進入課程，就直接開始做外師的總複習，做完再做中師」）
 *
 * 流程（v841，Alan：「每一個單字都要背到，但是考試只考 20 題，比較像真正的考試」）：
 *   進入課程 → 外師「全部」單字卡背過（還不熟的會再出現）→ 開始考：隨機 20 題填空 → 80 分以上過關 → 錯的再出，練到對 → 中師一樣。
 *   不到 80 分 → 再考 20 題，或先回去背單字。
 *   · 只有填空（Alan：不用配對）。範圍＝期中考之後的單字（2026F W11 起）。
 *   · 題目一題一題寫好放在這裡，不是 AI 現場出的：每題都有明確線索（方括號那段，答完會標出來），另外三個選項放進去一定不通。
 *   · 每個字兩句；上次錯的字先，再來是沒出過的字；同一回合不會出現同一句，重練時優先換另一句。
 *   · 每一邊過關一次就算完成，之後不再自動跳出來；想再考從教室最上面進去，每天各拿一次星星（挑戰題的規則：80 分以上 3 顆）。
 * 要改日期就改 FROM／TO。過期後整個不出現，紀錄和星星不受影響。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExamSprint = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FROM = Date.parse('2026-12-30T00:00:00+08:00');
  const TO = Date.parse('2027-01-07T00:00:00+08:00');   // 1/6（三）整天都還在
  const N = 20, PASS = 80;
  const WEEK = { g3: '2026F-W18', g4: 'g4-2026F-W18' };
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
unique|獨特的|[No other animal in the world is like it]. It is ___.|similar, rotten, common
unique|獨特的|Every person's fingerprint is ___. [No two are the same].|rotten, similar, common
monotreme|單孔目動物（會下蛋的哺乳類）|An echidna is a ___, [a mammal that lays eggs].|sensor, burrow, specimen
monotreme|單孔目動物（會下蛋的哺乳類）|The platypus is a ___ because it [feeds its babies milk but also lays eggs].|sensor, burrow, collection
adaptation|適應|A camel's hump is an ___ that [helps it live in the dry desert].|egg, insect, echidna
adaptation|適應|Thick white fur is an ___. It [helps the polar bear live in the cold].|insect, egg, electrical signal
sensor|感應器|The door has a ___. It [knows when someone is near and opens by itself].|burrow, creature, monotreme
sensor|感應器|This light has a ___ that [feels movement, so the light turns on when you walk by].|creature, burrow, mammal
creature|生物|What is that strange ___? It [has eight legs, and it is eating a bug]!|sensor, burrow, collection
creature|生物|Every living ___, [from a tiny ant to a big whale], needs food.|burrow, sensor, collection
mammal|哺乳動物|A dog is a ___. It [has fur and feeds its babies milk].|sensor, burrow, reptile
mammal|哺乳動物|A whale lives in the sea, but it is a ___ because [it feeds its babies milk].|fish, burrow, sensor
rare|稀有的|This stamp is very ___. [There are only three of them in the world].|common, similar, flexible
rare|稀有的|Snow is ___ in this hot city. [It has snowed only once in 50 years].|common, rotten, flexible
burrow|洞穴|The platypus [digs a ___ in the ground and sleeps inside it].|sensor, creature, specimen
burrow|洞穴|The rabbit ran [into its ___ under the ground] to hide from the fox.|specimen, sensor, collection
fabulously|極其地|The king was ___ rich. [He had a hundred houses and tons of gold].|barely, exclusively, slightly
fabulously|極其地|The show was ___ good. [Everyone stood up and clapped for ten minutes].|slightly, barely, not
poke|戳|Don't ___ your brother [with your finger]! It hurts him.|hatch, classify, forage
poke|戳|The bird can ___ [its sharp beak into the soil] to look for worms.|classify, hatch, melt
rotten|腐爛的|The apple was [brown, soft, and smelly]. It was ___.|flexible, notable, unique
rotten|腐爛的|Throw away the ___ eggs. They [smell very bad].|fresh, flexible, notable
detect|偵測|The machine can ___ [metal under the sand. It beeps when it finds some].|hatch, poke, classify
detect|偵測|Sharks can ___ [a tiny drop of blood in the water from far away].|hatch, classify, grow
electrical signal|電訊號|The echidna's beak can feel an ___ [from an insect's body, like a tiny bit of electricity].|adaptation, egg, echidna
electrical signal|電訊號|An ___ [travels through the wire] and makes the bell ring.|egg, insect, echidna
locate|定位；找出位置|The map helped us ___ [the hotel. We found out where it was].|hatch, classify, poke
locate|定位；找出位置|Bats use sound to ___ [insects in the dark and find out where they are].|classify, hatch, imitate
classify|分類|We ___ books [into two groups: stories and science books].|poke, hatch, forage
classify|分類|Scientists ___ animals [into groups, such as birds, fish, and mammals].|poke, hatch, melt
exclusively|專門地；只有|This pool is ___ for children. [No adults may use it].|fabulously, slightly, rarely
exclusively|專門地；只有|Pandas eat almost ___ bamboo. [They eat nearly nothing else].|fabulously, never, loudly
flexible|靈活的；可彎曲的|The dancer is so ___ that [she can bend and touch her head with her feet].|rotten, rare, solid
flexible|靈活的；可彎曲的|A rubber hose is ___, so [you can bend it easily].|rotten, notable, stiff
hibernation|冬眠|During ___, the bear [sleeps in its cave all winter].|collection, keratin, adaptation
hibernation|冬眠|The animal ate a lot in fall because it [would sleep until spring]. It was ready for ___.|keratin, electricity, collection
keratin|角蛋白|Your [hair and fingernails are made of] ___.|hibernation, survival, sense
keratin|角蛋白|The echidna's spines are made of ___, [the same thing as your fingernails].|survival, hibernation, collection
specimen|標本|The scientist looked at a dead butterfly ___ [in a glass box at the museum].|sense, burrow, survival
specimen|標本|The museum keeps [a dead platypus in a case so that people can study it]. It is a ___.|sense, burrow, sensor
collection|收藏品|My brother [has 200 toy cars]. He is proud of his ___.|hibernation, survival, sense
collection|收藏品|She [has been saving stamps for years]. Now there are 500 stamps in her ___.|hibernation, burrow, sensor
forage|找尋食物|At night, the platypus likes to ___ in the river. It [looks for worms and shrimp to eat].|hatch, classify, hibernate
forage|找尋食物|Squirrels ___ [for nuts] in the forest [because they are hungry].|hatch, classify, detect
notable|值得注意的|The most ___ thing about the platypus is its bill. [Everyone notices it first].|common, rotten, boring
notable|值得注意的|She is a ___ scientist. [Her work is in many books, and people know her name].|rotten, boring, flexible
hatch|孵化|The eggs will ___ soon, and [baby birds will come out].|classify, forage, poke
hatch|孵化|The mother bird sat on her eggs [until they were ready to ___, and then the chicks broke the shells].|forage, classify, locate
similar|相似的|The twins look very ___. [I can't tell who is who].|different, rotten, flexible
similar|相似的|These two bags are ___. [They have the same color and almost the same shape].|different, rotten, unique
survival|生存|Water is important for ___. [Without it, animals will die].|collection, keratin, hibernation
survival|生存|The hikers were lost in the snow. Finding food and a warm place was important for their ___, [or they could die].|keratin, collection, specimen
sense|感官|Dogs have a great ___ [of smell].|burrow, specimen, keratin
sense|感官|People who cannot see use their ___ [of touch to read with their fingers].|burrow, specimen, collection` },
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
  /* 輪到哪一邊；兩邊都過了＝null */
  const nextSide = (prog, g) => { const s = SIDES.find(x => !passed(prog, g, x.id)); return s ? s.id : null; };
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
  function remember(mem, qs, wrongIds) {
    const m = { q: { ...((mem || {}).q) }, w: { ...((mem || {}).w) }, x: { ...((mem || {}).x) } }, bad = new Set(wrongIds);
    qs.forEach(q => { m.q[q.id] = (m.q[q.id] || 0) + 1; m.w[q.w] = (m.w[q.w] || 0) + 1; delete m.x[q.w]; });
    qs.forEach(q => { if (bad.has(q.id)) m.x[q.w] = 1; });
    return m;
  }
  return { FROM, TO, N, PASS, SIDES, WEEK, bank, words, isOn, day, keyOf, passed, nextSide, pick, redo, remember };
});
