/*!
 * Exercises · 题库注册表
 * ------------------------------------------------------------
 * 纯浏览器脚本（非 ES Module），无需构建，file:// 下也能运行。
 * 题库只能通过仓库里的 banks/*.js 添加（页面不提供在线编辑），
 * 每个题库文件末尾调用 registerBank({...}) 完成注册。
 *
 * 题库对象格式（详见 banks/_template.js）：
 *   registerBank({
 *     id: 'financial-management',   // 唯一标识：小写字母 / 数字 / - / _
 *     name: '财务管理',              // 科目名称（必填）
 *     tag: '财管',                   // 可选：简称
 *     chapters: [                    // 可选：章节列表（声明顺序即页面展示顺序）
 *       { id: 'ch1', name: '第一章 总论' }
 *     ],
 *     questions: [
 *       {
 *         id: 1,                   // 可选，缺省按顺序编号
 *         chapter: 'ch1',          // 可选：所属章节 id（需在上面的 chapters 中）
 *         type: 'single',          // single 单选 | multiple 多选 | judge 判断
 *         stem: '题干……',
 *         options: [               // 也可写成 ['选项一','选项二',...]
 *           { key: 'A', text: '选项一' }
 *         ],
 *         answer: 'A',             // 多选写 'AB'；判断写 '正确' / '错误'
 *         note: '解析（可选）'
 *       }
 *     ],
 *     calculations: [              // 可选：计算题 / 综合题（不参与刷题与统计，单独在「计算题」专区查看）
 *       {
 *         id: 1,                   // 可选，缺省按顺序编号
 *         chapter: 'ch1',          // 可选：所属章节 id
 *         kind: '计算题',           // 可选：计算题 / 综合题，缺省为「计算题」
 *         stem: '题干……',
 *         solution: '答案与解析（多为分步计算，支持换行）'
 *       }
 *     ]
 *   });
 */
(function (global) {
  'use strict';

  var KEYS = 'ABCDEFGH';
  var TYPE_ALIAS = {
    single: 'single', '单选': 'single', '单选题': 'single', '单项选择题': 'single', single_choice: 'single',
    multiple: 'multiple', '多选': 'multiple', '多选题': 'multiple', '多项选择题': 'multiple', multi: 'multiple',
    judge: 'judge', '判断': 'judge', '判断题': 'judge', '是非题': 'judge', tf: 'judge', true_false: 'judge'
  };
  var JUDGE_YES = ['正确', '对', '是', '√', '✓', 'TRUE', 'T', 'YES', 'Y', '1'];
  var JUDGE_NO = ['错误', '错', '否', '×', '✗', '✕', 'FALSE', 'F', 'NO', 'N', '0'];

  function normType(t) {
    if (t == null) return '';
    var raw = String(t).trim();
    return TYPE_ALIAS[raw.toLowerCase()] || TYPE_ALIAS[raw] || '';
  }

  function hashStr(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function normId(v, index) {
    var s = String(v == null ? '' : v).trim();
    var n = parseInt(s, 10);
    return (s !== '' && isFinite(n) && n > 0) ? n : index + 1;
  }

  function normNote(v) {
    return String(v == null ? '' : v).trim();
  }

  function normText(v) {
    return String(v == null ? '' : v).trim();
  }

  function judgeCanon(ansRaw, opts) {
    var a = String(ansRaw == null ? '' : ansRaw).trim();
    if (!a) return '';
    var up = a.toUpperCase();
    // 1) 先按选项 key 或选项文本匹配（例如选项是 A/B，文本是 正确/错误）
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].key.toUpperCase() === up || opts[i].text === a) {
        if (opts[i].text === '正确' || opts[i].text === '错误') return opts[i].text;
      }
    }
    // 2) 再按常见同义写法匹配
    if (JUDGE_YES.indexOf(up) >= 0 || JUDGE_YES.indexOf(a) >= 0) return '正确';
    if (JUDGE_NO.indexOf(up) >= 0 || JUDGE_NO.indexOf(a) >= 0) return '错误';
    return '';
  }

  function normalizeQuestion(raw, index) {
    var where = '第 ' + (index + 1) + ' 题';
    if (!raw || typeof raw !== 'object') throw new Error(where + '格式不正确');
    var stem = String(raw.stem == null ? '' : raw.stem).trim();
    if (!stem) throw new Error(where + '缺少题干 stem');

    var rawType = normType(raw.type);
    var opts = [];

    if (Array.isArray(raw.options) && raw.options.length) {
      opts = raw.options.map(function (o, i) {
        if (typeof o === 'string') return { key: KEYS[i] || ('K' + i), text: o.trim() };
        if (o && typeof o === 'object') {
          var k = (o.key == null || o.key === '') ? (KEYS[i] || ('K' + i)) : String(o.key).trim();
          return { key: k.toUpperCase(), text: String(o.text == null ? '' : o.text).trim() };
        }
        return { key: KEYS[i] || ('K' + i), text: String(o == null ? '' : o).trim() };
      }).filter(function (o) { return o.text !== ''; });
    }

    var isJudgeOpts = opts.length === 2 &&
      ((opts[0].text === '正确' && opts[1].text === '错误') ||
       (opts[0].text === '错误' && opts[1].text === '正确'));

    // ——— 判断题 ———
    if (rawType === 'judge' || (!rawType && isJudgeOpts)) {
      if (!opts.length) opts = [{ key: '正确', text: '正确' }, { key: '错误', text: '错误' }];
      var canon = judgeCanon(raw.answer, opts);
      if (!canon) throw new Error(where + '的判断题答案无法识别（应为 正确 / 错误，或对应选项）');
      return {
        id: normId(raw.id, index),
        chapter: normText(raw.chapter),
        type: 'judge',
        stem: stem,
        options: [{ key: '正确', text: '正确' }, { key: '错误', text: '错误' }],
        answer: canon,
        note: normNote(raw.note)
      };
    }

    // ——— 单选 / 多选 ———
    if (opts.length < 2) throw new Error(where + '至少需要 2 个选项 options（判断题可省略选项）');

    // 选项 key 统一为大写字母 A-H；重复或非法时顺延重排，并同步映射答案
    var remap = {};
    var usedKey = {};
    var next = 0;
    opts.forEach(function (o) {
      var k = /^[A-H]$/.test(o.key) ? o.key : '';
      if (!k || usedKey[k]) {
        while (usedKey[KEYS[next]]) next++;
        k = KEYS[next] || ('K' + next);
      }
      usedKey[k] = true;
      if (k !== o.key) remap[o.key] = k;
      o.key = k;
    });

    var ansRaw = Array.isArray(raw.answer) ? raw.answer.join('') : String(raw.answer == null ? '' : raw.answer);
    var tokens = ansRaw.toUpperCase().match(/[A-H]/g) || [];
    var letters = [];
    tokens.forEach(function (ch) {
      var k = remap[ch] || ch;
      if (letters.indexOf(k) < 0) letters.push(k);
    });
    if (!letters.length) throw new Error(where + '缺少答案 answer（如 "A" 或 "AB"）');

    var missing = letters.filter(function (l) {
      return !opts.some(function (o) { return o.key === l; });
    });
    if (missing.length) throw new Error(where + '的答案 ' + missing.join('') + ' 不在选项中');

    letters.sort();
    var type = rawType || (letters.length > 1 ? 'multiple' : 'single');
    if (type === 'single' && letters.length > 1) {
      throw new Error(where + '标为单选题，但答案包含多个选项（' + letters.join('') + '）');
    }

    return {
      id: normId(raw.id, index),
      chapter: normText(raw.chapter),
      type: type,
      stem: stem,
      options: opts,
      answer: letters.join(''),
      note: normNote(raw.note)
    };
  }

  function normalizeCalculation(raw, index) {
    var where = '计算题第 ' + (index + 1) + ' 题';
    if (!raw || typeof raw !== 'object') throw new Error(where + '格式不正确');
    var stem = String(raw.stem == null ? '' : raw.stem).trim();
    if (!stem) throw new Error(where + '缺少题干 stem');
    var solution = String(raw.solution == null ? '' : raw.solution).trim();
    if (!solution) throw new Error(where + '缺少答案与解析 solution');
    return {
      id: normId(raw.id, index),
      chapter: normText(raw.chapter),
      kind: normText(raw.kind) || '计算题',
      stem: stem,
      solution: solution
    };
  }

  /**
   * 校验并规范化一个题库对象；不合法时抛出带中文说明的 Error。
   * 返回值可直接放进 QUIZ_BANKS 使用。
   */
  function normalizeBank(def) {
    if (!def || typeof def !== 'object' || Array.isArray(def)) throw new Error('题库数据格式不正确');
    var name = String(def.name == null ? '' : def.name).trim();
    if (!name) throw new Error('缺少科目名称 name');

    var id = String(def.id == null ? '' : def.id).trim().toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!id) id = 'bank-' + hashStr(name);

    if (!Array.isArray(def.questions) || !def.questions.length) {
      throw new Error('题库没有任何题目（questions 为空）');
    }

    var questions = def.questions.map(function (q, i) { return normalizeQuestion(q, i); });

    // 章节：声明列表决定展示顺序；题目里引用了未声明的章节时自动补到末尾
    var chapters = [];
    var chapterSeen = {};
    function addChapter(id, name) {
      id = normText(id);
      if (!id || chapterSeen[id]) return;
      chapterSeen[id] = true;
      chapters.push({ id: id, name: normText(name) || id });
    }
    if (Array.isArray(def.chapters)) {
      def.chapters.forEach(function (c, i) {
        if (typeof c === 'string') { addChapter(c, c); return; }
        if (!c || typeof c !== 'object') return;
        var cid = normText(c.id), cname = normText(c.name);
        if (!cid) cid = cname || ('ch' + (i + 1));
        addChapter(cid, cname || cid);
      });
    }
    questions.forEach(function (q) {
      if (q.chapter) addChapter(q.chapter, q.chapter);
    });
    // 计算题（可选）：单独存放，不进入刷题题库
    var calculations = [];
    if (Array.isArray(def.calculations)) {
      calculations = def.calculations.map(function (c, i) { return normalizeCalculation(c, i); });
      calculations.forEach(function (c) {
        if (c.chapter) addChapter(c.chapter, c.chapter);
      });
      var calcSeen = {};
      var nextCalcId = calculations.reduce(function (m, c) { return Math.max(m, c.id); }, 0) + 1;
      calculations.forEach(function (c) {
        if (calcSeen[c.id]) c.id = nextCalcId++;
        calcSeen[c.id] = true;
      });
    }

    // 题号去重
    var seen = {};
    var nextId = questions.reduce(function (m, q) { return Math.max(m, q.id); }, 0) + 1;
    questions.forEach(function (q) {
      if (seen[q.id]) q.id = nextId++;
      seen[q.id] = true;
    });

    var counts = { single: 0, multiple: 0, judge: 0 };
    questions.forEach(function (q) { counts[q.type]++; });

    return {
      id: id,
      name: name,
      tag: String(def.tag == null ? '' : def.tag).trim() || name.slice(0, 4),
      description: String(def.description == null ? '' : def.description).trim(),
      chapters: chapters,
      counts: counts,
      questions: questions,
      calculations: calculations
    };
  }

  // ———————————————————— 注册表 ————————————————————
  global.QUIZ_BANKS = global.QUIZ_BANKS || [];
  global.QUIZ_BANK_ERRORS = global.QUIZ_BANK_ERRORS || [];

  global.registerBank = function (def) {
    var label = (def && (def.name || def.id)) ? (def.name || def.id) : '未知题库';
    try {
      var bank = normalizeBank(def);
      var dup = global.QUIZ_BANKS.some(function (b) { return b.id === bank.id; });
      if (dup) throw new Error('科目 id "' + bank.id + '" 已存在，请更换 id');
      global.QUIZ_BANKS.push(bank);
      return bank;
    } catch (err) {
      global.QUIZ_BANK_ERRORS.push({ name: label, message: err.message });
      if (global.console) global.console.error('[题库加载失败] ' + label + '：' + err.message);
      return null;
    }
  };

  global.QuizRegistry = {
    KEYS: KEYS,
    normType: normType,
    normalizeQuestion: normalizeQuestion,
    normalizeCalculation: normalizeCalculation,
    normalizeBank: normalizeBank
  };
})(typeof window !== 'undefined' ? window : this);
