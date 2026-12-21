/*!
 * 刷题小站 · 题库注册表与解析工具
 * ------------------------------------------------------------
 * 纯浏览器脚本（非 ES Module），无需构建，file:// 下也能运行。
 *
 * 一、用 JS 文件新增科目（放在 banks/ 目录，并在 index.html 引入）
 *   registerBank({
 *     id: 'financial-management',   // 唯一标识：小写字母 / 数字 / - / _
 *     name: '财务管理',              // 科目名称（必填）
 *     tag: '财管',                   // 可选：简称
 *     accent: '#3b6cf6',            // 可选：主题色（#RRGGBB）
 *     description: '一句话简介',     // 可选
 *     questions: [
 *       {
 *         id: 1,                   // 可选，缺省按顺序编号
 *         type: 'single',          // single 单选 | multiple 多选 | judge 判断
 *         stem: '题干……',
 *         options: [               // 也可写成 ['选项一','选项二',...]
 *           { key: 'A', text: '选项一' }
 *         ],
 *         answer: 'A',             // 多选写 'AB'；判断写 '正确' / '错误'
 *         note: '解析（可选）'
 *       }
 *     ]
 *   });
 *
 * 二、在页面里「添加科目 → 粘贴文本」使用 parseTextBank(text) 解析的文本格式：
 *   # 科目：经济法基础
 *   # 标签：经济法
 *
 *   1. [单选] 题干……
 *   A. 选项一
 *   B. 选项二
 *   答案：A
 *   解析：可选
 */
(function (global) {
  'use strict';

  var KEYS = 'ABCDEFGH';
  var DEFAULT_ACCENT = '#3b6cf6';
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

  function normAccent(v) {
    var s = String(v == null ? '' : v).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    }
    return '';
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

    // ——— 判断题（含省略题型与选项、答案直接写 正确/错误 的简写） ———
    if (rawType === 'judge' || (!rawType && (isJudgeOpts || !opts.length))) {
      if (!opts.length) opts = [{ key: '正确', text: '正确' }, { key: '错误', text: '错误' }];
      var canon = judgeCanon(raw.answer, opts);
      if (!canon) {
        throw new Error(opts.length === 0 && rawType !== 'judge'
          ? where + '缺少选项 options（如果这是判断题，答案请写 正确 / 错误）'
          : where + '的判断题答案无法识别（应为 正确 / 错误，或对应选项）');
      }
      return {
        id: normId(raw.id, index),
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
      type: type,
      stem: stem,
      options: opts,
      answer: letters.join(''),
      note: normNote(raw.note)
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

    // 题号去重
    var seen = {};
    var nextId = questions.reduce(function (m, q) { return Math.max(m, q.id); }, 0) + 1;
    questions.forEach(function (q) {
      if (seen[q.id]) q.id = nextId++;
      seen[q.id] = true;
    });

    var accent = normAccent(def.accent) || DEFAULT_ACCENT;
    return {
      id: id,
      name: name,
      tag: String(def.tag == null ? '' : def.tag).trim() || name.slice(0, 4),
      accent: accent,
      description: String(def.description == null ? '' : def.description).trim(),
      questions: questions,
      imported: !!def.imported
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

  // ———————————————————— 文本题库解析 ————————————————————
  /**
   * 解析「粘贴文本」格式的题库。
   * 返回 { ok:true, bank } 或 { ok:false, errors:[{line,msg}] }。
   */
  function parseTextBank(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var meta = { name: '', tag: '', accent: '' };
    var errors = [];
    var rawQs = [];
    var cur = null;
    var field = ''; // 'stem' | 'option' | 'note'

    function addError(line, msg) { errors.push({ line: line, msg: msg }); }

    for (var i = 0; i < lines.length; i++) {
      var lineNo = i + 1;
      var line = lines[i].replace(/\u3000/g, ' ').trim();

      if (!line) { field = ''; continue; }

      // # 元信息 / 注释
      if (line.charAt(0) === '#') {
        var mm = line.match(/^#\s*(?:科目名称|科目名|科目|名称|title|name)\s*[:：]\s*(.+)$/i);
        if (mm) { meta.name = mm[1].trim(); continue; }
        mm = line.match(/^#\s*(?:标签|简称|tag)\s*[:：]\s*(.+)$/i);
        if (mm) { meta.tag = mm[1].trim(); continue; }
        mm = line.match(/^#\s*(?:主题色|颜色|accent)\s*[:：]\s*(.+)$/i);
        if (mm) { meta.accent = mm[1].trim(); continue; }
        continue; // 其余 # 行视为注释，忽略
      }

      // 题号："1. " / "1、" / "1）" / "1．"
      var m = line.match(/^(\d{1,4})\s*[.、．)）]\s*(.*)$/);
      if (m) {
        cur = { no: parseInt(m[1], 10), line: lineNo, type: '', stem: '', options: [], answer: '', note: '' };
        rawQs.push(cur);
        line = m[2].trim();
        field = 'stem';
        if (!line) continue;
      }

      if (!cur) {
        addError(lineNo, '无法识别的行：' + line.slice(0, 22) + (line.length > 22 ? '…' : '') + '（题目需以 "1. " 这样的题号开头）');
        continue;
      }

      // 题型标记：[单选] 【多选】 (判断)
      m = line.match(/^[\[【(（]\s*(单项选择题?|多项选择题?|单选题?|多选题?|判断题?|单选|多选|判断)\s*[\]】)）]\s*(.*)$/);
      if (m) {
        cur.type = normType(m[1]);
        field = 'stem';
        line = m[2].trim();
        if (!line) continue;
      }

      // 答案行
      m = line.match(/^(?:正确答案|参考答案|答案|answer)\s*[:：]\s*(.+)$/i);
      if (m) { cur.answer = m[1].trim(); field = ''; continue; }

      // 解析行
      m = line.match(/^(?:解析|答案解析|说明|备注|note)\s*[:：]\s*(.*)$/i);
      if (m) { cur.note = m[1].trim(); field = 'note'; continue; }

      // 选项行：A. xxx / A、xxx / A）xxx / A：xxx（解析段落里的 "A、……" 不算选项）
      m = field === 'note' ? null : line.match(/^([A-Ha-h])\s*[.、．)）:：]\s*(.+)$/);
      if (m) {
        cur.options.push({ key: m[1].toUpperCase(), text: m[2].trim() });
        field = 'option';
        continue;
      }

      // 其余行：按当前字段续行
      if (field === 'option' && cur.options.length) {
        cur.options[cur.options.length - 1].text += '\n' + line;
      } else if (field === 'note') {
        cur.note += (cur.note ? '\n' : '') + line;
      } else {
        cur.stem += (cur.stem ? '\n' : '') + line;
        field = 'stem';
      }
    }

    if (!rawQs.length) {
      addError(1, '没有解析到题目：每题请以 "1. [单选] 题干" 这样的题号开头');
    }

    var JUDGE_ANS_RE = /^(正确|错误|对|错|是|否|√|×|✗|✓|✕|T|F|TRUE|FALSE|Y|N|YES|NO)$/i;

    rawQs.forEach(function (q) {
      var label = '第 ' + q.no + ' 题（第 ' + q.line + ' 行）';
      if (!q.stem) addError(q.line, label + '缺少题干');
      if (!q.answer) addError(q.line, label + '缺少「答案：」行');
      if (!q.options.length && q.type !== 'judge' && !(q.type === '' && JUDGE_ANS_RE.test(String(q.answer).trim()))) {
        addError(q.line, label + '缺少选项（如 "A. 选项内容"）。如果是判断题，可以不写选项，答案写 正确 / 错误');
      }
    });

    if (!meta.name) errors.push({ line: 0, msg: '缺少科目标题：请在文本开头加一行「# 科目：科目名称」' });

    if (errors.length) return { ok: false, errors: errors.slice(0, 8), meta: meta };

    var def = {
      name: meta.name,
      tag: meta.tag,
      accent: meta.accent || undefined,
      questions: rawQs.map(function (q) {
        var out = { id: q.no, type: q.type || undefined, stem: q.stem, options: q.options, answer: q.answer };
        if (q.note) out.note = q.note;
        return out;
      })
    };

    try {
      var bank = normalizeBank(def);
      return { ok: true, bank: bank, errors: [] };
    } catch (err) {
      return { ok: false, errors: [{ line: 0, msg: err.message }], meta: meta };
    }
  }

  global.QuizRegistry = {
    KEYS: KEYS,
    DEFAULT_ACCENT: DEFAULT_ACCENT,
    normType: normType,
    normAccent: normAccent,
    normalizeQuestion: normalizeQuestion,
    normalizeBank: normalizeBank,
    parseTextBank: parseTextBank
  };
})(typeof window !== 'undefined' ? window : this);
