/* skills.js — 觀念清單（固定選項）＋每次作答紀錄
 *
 * 單元上多一個欄位 skill（下面的 id）。固定清單、不讓人自由打字——
 * 不然同一個觀念會有好幾種寫法，之後算「哪裡弱」就合不起來。
 * ⚠ id 一旦用過就不要改名（舊紀錄靠它對）；要加新觀念就往清單後面加。
 */
(function () {
  const SKILLS = {
    grammar: [
      ['g_noun_common_proper', '普通名詞／專有名詞'], ['g_noun_plural', '單複數名詞（含不規則）'], ['g_noun_countable', '可數／不可數'],
      ['g_possessive', '所有格與所有代名詞'], ['g_pronoun', '代名詞'], ['g_verb', '動詞種類'],
      ['g_present_simple', '現在簡單式'], ['g_present_continuous', '現在進行式'], ['g_past', '過去式（含不規則）'], ['g_future', '未來式'],
      ['g_adjective_compare', '形容詞比較級／最高級'], ['g_adverb', '副詞（-ly 與特殊副詞）'], ['g_adverb_frequency', '時間與頻率副詞'],
      ['g_adverb_compare', '副詞比較級'], ['g_subject_predicate', '主詞與述語'], ['g_compound_sentence', '合句與連接詞'], ['g_other', '其他文法'],
    ],
    word: [
      ['w_prefix', '字首 Prefix'], ['w_suffix', '字尾 Suffix'], ['w_root', '字根 Root'],
      ['w_syllable', '切音節（VCV／VCCCV）'], ['w_final_stable', '字尾固定音節'], ['w_vowel_team', '母音組合 Vowel Teams'], ['w_vce', 'VCe 靜音 e'],
      ['w_other', '其他字詞'],
    ],
    vocab: [['v_meaning', '字義'], ['v_spelling', '拼字'], ['v_usage', '用在句子裡']],
    reading: [
      ['r_detail', '找細節'], ['r_main_idea', '主旨'], ['r_inference', '推論'], ['r_sequence', '順序'], ['r_cause_effect', '因果'],
      ['r_vocab_context', '從上下文猜字'], ['r_text_structure', '文章結構／閱讀技巧'], ['r_writing', '簡答與寫作'], ['r_general', '綜合閱讀理解'],
    ],
  };
  const NAMES = {};
  Object.values(SKILLS).forEach(list => list.forEach(([id, zh]) => { NAMES[id] = zh; }));

  // 分類 id → 下拉選單要列哪些（中師單字跟外師單字共用；綜合考卷全部列）
  function skillsFor(cat) {
    const key = cat === 'ltvocab' ? 'vocab' : cat;
    return SKILLS[key] || [].concat(...Object.values(SKILLS));
  }
  const skillName = (id) => NAMES[id] || '';

  /* v792 沒標觀念的單元，從分類＋標題＋題型猜一個（Alan：出新單元不用每次手選）。
     規則跟 12/12 幫舊單元補標的那張表一樣；猜不到就回空字串（寧可不標，也不要標錯）。
     綜合考卷（Formative）一張混很多觀念，不猜。 */
  const VOCAB_BY_TYPE = { flashcard: 'v_meaning', 'def-match': 'v_meaning', quiz: 'v_meaning', matching: 'v_meaning',
    spelling: 'v_spelling', fillblank: 'v_usage', cloze: 'v_usage', 'writing-practice': 'v_usage' };
  const TITLE_RULES = [
    [/formative|summative/i, ''],
    [/compound sentence|conjunction|合句|連接詞/i, 'g_compound_sentence'],
    [/comparative|superlative|比較級|最高級/i, 'g_adjective_compare'],
    [/時間頻率|frequency adverb|adverbs? of frequency/i, 'g_adverb_frequency'],
    [/adverb|副詞/i, 'g_adverb'],
    [/subject.?verb/i, 'g_other'],
    [/pronoun|代名詞/i, 'g_pronoun'],
    [/possessive|所有格/i, 'g_possessive'],
    [/plural|單複數/i, 'g_noun_plural'],
    [/countable|可數/i, 'g_noun_countable'],
    [/past tense|過去式/i, 'g_past'],
    [/present continuous|progressive|進行式/i, 'g_present_continuous'],
    [/future|未來式/i, 'g_future'],
    [/suffix|字尾/i, 'w_suffix'], [/prefix|字首/i, 'w_prefix'], [/\broots?\b|字根/i, 'w_root'],
    [/vowel team/i, 'w_vowel_team'], [/\bvce\b/i, 'w_vce'], [/vccc?v|syllable|音節/i, 'w_syllable'],
    [/unseen reading/i, 'r_general'],
    // v794：G6「Verbs」「Nouns」這種只寫詞性的單元（放在前面那些更細的規則之後，才不會蓋掉複數、所有格…）
    [/common.{0,6}proper|proper noun|專有名詞/i, 'g_noun_common_proper'],
    [/\bverbs?\b|動詞/i, 'g_verb'],
    [/\bnouns?\b|名詞/i, 'g_noun_common_proper'],
  ];
  const READING_BY_TYPE = { 'guided-reading': 'r_general', 'reading-skill': 'r_text_structure', 'short-answer': 'r_writing', essay: 'r_writing', 'story-mountain': 'r_sequence' };
  function suggestSkill(cat, item) {
    if (!item) return '';
    if (item.skill) return String(item.skill);
    const t = String(item.title || ''), ty = String(item.type || '');
    if ((cat === 'vocab' || cat === 'ltvocab') && VOCAB_BY_TYPE[ty]) return VOCAB_BY_TYPE[ty];   // v794：題型認不出來（例：G6 單字分類裡的 Nouns 教學）就往下看標題
    if (cat === 'reading') return READING_BY_TYPE[ty] || '';
    for (const [re, id] of TITLE_RULES) if (re.test(t)) return id;
    if (cat === 'word') return VOCAB_BY_TYPE[ty] || '';   // 字詞分類裡的單字練習（例：Feathers 那批）
    return '';
  }

  const cut = (v) => String(v).slice(0, 200);
  function slimWrong(list) {
    return (Array.isArray(list) ? list : []).slice(0, 40).map(w => {
      if (!w || typeof w !== 'object') return { q: cut(w) };
      const out = {};
      Object.keys(w).slice(0, 8).forEach(k => {
        const v = w[k];
        if (typeof v === 'string') out[k] = cut(v);
        else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
      });
      return out;
    });
  }

  /* 每交一次就記一筆（progress 裡只留最好的一次，看不出「又忘了」）。
     progress/{uid}/attempts/{自動ID}：只能新增，不能改、不能刪。
     記不進去（沒網路、規則還沒發布）就算了，絕不打擾作答。 */
  function recordAttempt(unitKey, item, { score = null, total = null, wrongQuestions = [] } = {}) {
    try {
      const u = window._currentUser;
      if (!u || !unitKey) return null;
      if (window.isAdminUser && window.isAdminUser(u)) return null;   // 老師試做不算
      const rec = {
        at: Date.now(),
        unitKey: String(unitKey),
        title: cut((item && item.title) || ''),
        type: String((item && item.type) || ''),
        skill: String((item && (item.skill || suggestSkill(item._cat, item))) || ''),   // v792：沒標的用猜的
        score: typeof score === 'number' && isFinite(score) ? score : null,   // 答對幾題
        total: typeof total === 'number' && isFinite(total) ? total : null,
        wrong: slimWrong(wrongQuestions),
      };
      return firebase.firestore().collection('progress').doc(u.uid).collection('attempts').add(rec)
        .catch(e => console.warn('recordAttempt:', e && e.code));
    } catch (e) { return null; }
  }

  Object.assign(window, { SKILLS, skillsFor, skillName, recordAttempt, suggestSkill });
})();
