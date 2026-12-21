/* ============================================================
 * 刷题小站 · 交互与动画
 * 依赖：js/registry.js（题库注册表）、banks/*.js（科目）
 * 纯浏览器脚本，无构建、无外部依赖。
 * ============================================================ */
(function () {
  'use strict';

  var R = window.QuizRegistry;
  var KEYS = R ? R.KEYS : 'ABCDEFGH';
  var CFG_KEY = 'quizglass.cfg.v1';
  var STORE_KEY = 'quizglass.imported.v1';
  var TYPE_LABEL = { single: '单选题', multiple: '多选题', judge: '判断题' };
  var TYPE_ORDER = ['single', 'multiple', 'judge'];
  var DEFAULT_ALL_ACCENT = '#5b6cf6';

  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var reduceMotion = false;
  try { reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var state = {
    bankId: '',
    types: { single: true, multiple: true, judge: true },
    order: 'random',
    limit: 0,
    list: [],
    idx: 0,
    answers: {},
    checked: {}
  };

  function bankList() { return window.QUIZ_BANKS || []; }

  /* ============================================================
   * 颜色工具
   * ============================================================ */
  function hexToRgb(hex) {
    var h = String(hex).replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mixHex(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    var c = A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); });
    return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  /* ============================================================
   * 小动画工具（Web Animations API）
   * ============================================================ */
  function pulse(el) {
    if (!el || reduceMotion || !el.animate) return;
    el.animate(
      [{ transform: 'scale(0.93)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
      { duration: 340, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    );
  }
  function pop(el) {
    if (!el || reduceMotion) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  function nudge(el) {
    if (!el || reduceMotion || !el.animate) return;
    el.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
      { duration: 320, easing: 'ease-out' }
    );
  }
  function countUp(el, target, dur) {
    var start = null;
    function step(now) {
      if (start === null) start = now;
      var t = Math.min(1, (now - start) / dur);
      var e = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(target * e) + '%';
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ============================================================
   * Toast
   * ============================================================ */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* ============================================================
   * 本地存储：配置 & 导入的科目
   * ============================================================ */
  function saveCfg() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({
        bankId: state.bankId, types: state.types, order: state.order, limit: state.limit
      }));
    } catch (e) { /* 隐私模式下忽略 */ }
  }
  function loadCfg() {
    try {
      var o = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (!o || typeof o !== 'object') return;
      if (typeof o.bankId === 'string') state.bankId = o.bankId;
      if (o.types && typeof o.types === 'object') {
        TYPE_ORDER.forEach(function (k) { if (typeof o.types[k] === 'boolean') state.types[k] = o.types[k]; });
      }
      if (o.order === 'random' || o.order === 'order') state.order = o.order;
      if (typeof o.limit === 'number' && isFinite(o.limit) && o.limit >= 0) state.limit = Math.min(2000, Math.floor(o.limit));
    } catch (e) { /* 忽略损坏的配置 */ }
  }
  function loadImported() {
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) return;
    arr.forEach(function (def) {
      try {
        var bank = R.normalizeBank(Object.assign({}, def, { imported: true }));
        if (bankList().some(function (b) { return b.id === bank.id; })) bank.id = uniqueId(bank.id);
        bankList().push(bank);
      } catch (e) {
        if (window.console) console.warn('[已导入题库损坏，已跳过]', e.message);
      }
    });
  }
  function saveImported() {
    var data = bankList().filter(function (b) { return b.imported; }).map(function (b) {
      return { id: b.id, name: b.name, tag: b.tag, accent: b.accent, description: b.description, questions: b.questions };
    });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
    catch (e) { toast('浏览器存储不可用，导入的题库无法保存'); }
  }
  function uniqueId(base) {
    if (!bankList().some(function (b) { return b.id === base; })) return base;
    var n = 2;
    while (bankList().some(function (b) { return b.id === base + '-' + n; })) n++;
    return base + '-' + n;
  }

  /* ============================================================
   * 科目 / 题型选择
   * ============================================================ */
  function activeBanks() {
    if (state.bankId === 'all') return bankList();
    return bankList().filter(function (b) { return b.id === state.bankId; });
  }
  function activeAccent() {
    if (state.bankId === 'all') return DEFAULT_ALL_ACCENT;
    var b = bankList().filter(function (x) { return x.id === state.bankId; })[0];
    return b ? b.accent : DEFAULT_ALL_ACCENT;
  }
  function typeCounts(banks) {
    var c = { single: 0, multiple: 0, judge: 0 };
    banks.forEach(function (b) {
      b.questions.forEach(function (q) { c[q.type] = (c[q.type] || 0) + 1; });
    });
    return c;
  }
  function normalizeBankSel() {
    var banks = bankList();
    if (!banks.length) { state.bankId = ''; return; }
    if (state.bankId === 'all') {
      if (banks.length < 2) state.bankId = banks[0].id;
      return;
    }
    if (!banks.some(function (b) { return b.id === state.bankId; })) state.bankId = banks[0].id;
  }

  function bankChipEl(bank, on) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip bank-chip' + (bank.mix ? ' mix' : '') + (on ? ' on' : '');
    btn.style.setProperty('--dot', bank.accent || DEFAULT_ALL_ACCENT);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');

    var dot = document.createElement('span');
    dot.className = 'b-dot';
    dot.setAttribute('aria-hidden', 'true');
    var name = document.createElement('span');
    name.className = 'b-name';
    name.textContent = bank.name;
    var cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = bank.total + ' 题';

    btn.append(dot, name, cnt);
    btn.addEventListener('click', function () {
      selectBank(bank.id);
      if (on) pulse(btn);
    });
    return btn;
  }

  function renderBankChips() {
    var box = $('bankChips');
    box.innerHTML = '';
    var banks = bankList();
    normalizeBankSel();

    if (!banks.length) {
      $('bankHint').textContent = '';
      return;
    }
    $('bankHint').textContent = banks.length + ' 个科目 · 点右上角可继续添加';

    if (banks.length > 1) {
      var all = {
        id: 'all', mix: true, name: '全部混合', accent: DEFAULT_ALL_ACCENT,
        total: banks.reduce(function (s, b) { return s + b.questions.length; }, 0)
      };
      box.appendChild(bankChipEl(all, state.bankId === 'all'));
    }
    banks.forEach(function (b) {
      box.appendChild(bankChipEl({ id: b.id, name: b.name, accent: b.accent, total: b.questions.length }, state.bankId === b.id));
    });
  }

  function selectBank(id) {
    if (state.bankId === id) return;
    state.bankId = id;
    renderBankChips();
    applyBrand();
    refreshTypeChips();
    updateSetupUI();
    saveCfg();
  }

  function buildTypeChips() {
    var box = $('typeChips');
    box.innerHTML = '';
    TYPE_ORDER.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip type-chip';
      btn.dataset.type = t;
      btn.innerHTML =
        '<span class="tick" aria-hidden="true"><svg viewBox="0 0 12 10" fill="none"><path d="M1.6 5.2l3 3 5.8-6.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span>' + TYPE_LABEL[t] + '</span><span class="cnt">0</span>';
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        state.types[t] = !state.types[t];
        refreshTypeChips();
        updateSetupUI();
        saveCfg();
        pulse(btn);
      });
      box.appendChild(btn);
    });
  }

  function refreshTypeChips() {
    var counts = typeCounts(activeBanks());
    $$('#typeChips .type-chip').forEach(function (btn) {
      var t = btn.dataset.type;
      var c = counts[t] || 0;
      var on = c > 0 && !!state.types[t];
      btn.disabled = c === 0;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.querySelector('.cnt').textContent = c;
    });
  }

  function applyBrand() {
    var accent = activeAccent();
    document.documentElement.style.setProperty('--brand', accent);
    var sub = $('brandSub');
    var banks = bankList();

    if (!banks.length) {
      sub.textContent = '还没有题库，点右上角「添加科目」';
      document.title = '刷题小站';
      return;
    }
    var act = activeBanks();
    var totalQ = act.reduce(function (s, b) { return s + b.questions.length; }, 0);
    if (state.bankId === 'all') {
      sub.innerHTML = '<b>全部混合</b> · ' + act.length + ' 个科目 · 共 ' + totalQ + ' 题';
      document.title = '全部科目 · 刷题小站';
    } else if (act[0]) {
      sub.innerHTML = '<b>' + esc(act[0].name) + '</b> · 共 ' + act[0].questions.length + ' 题';
      document.title = act[0].name + ' · 刷题小站';
    }
  }

  /* ============================================================
   * 设置页
   * ============================================================ */
  function makeItem(q, bank) {
    return {
      uid: bank.id + '::' + q.id,
      id: q.id,
      type: q.type,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      note: q.note || '',
      bankId: bank.id,
      bankName: bank.name,
      bankAccent: bank.accent
    };
  }
  function buildPool() {
    var items = [];
    activeBanks().forEach(function (b) {
      b.questions.forEach(function (q) {
        if (state.types[q.type]) items.push(makeItem(q, b));
      });
    });
    return items;
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var lastAvailKey = '';
  function updateSetupUI() {
    var banks = bankList();
    var avail = $('availHint');
    var startBtn = $('startBtn');

    if (!banks.length) {
      avail.innerHTML = '<span class="micro">暂无题库：点右上角「添加科目」粘贴题目，或在 banks/ 目录放入题库文件。</span>';
      startBtn.disabled = true;
      lastAvailKey = '';
      return;
    }

    var counts = typeCounts(activeBanks());
    var n = buildPool().length;
    var lim = state.limit;
    var key = state.bankId + '|' + n + '|' + lim + '|' + TYPE_ORDER.map(function (t) { return state.types[t] ? 1 : 0; }).join('');
    startBtn.disabled = n === 0;

    if (key === lastAvailKey) return;
    lastAvailKey = key;

    var parts = [];
    parts.push('<span class="pulse-dot"></span>');
    if (n === 0) {
      parts.push('<span>当前没有符合条件的题目，请至少选择一种有题目的题型</span>');
    } else {
      parts.push('<span>当前可选 <b>' + n + '</b> 题</span>');
      parts.push('<span class="sep">·</span><span>单选 ' + (state.types.single ? counts.single : 0) + '</span>');
      parts.push('<span class="sep">·</span><span>多选 ' + (state.types.multiple ? counts.multiple : 0) + '</span>');
      parts.push('<span class="sep">·</span><span>判断 ' + (state.types.judge ? counts.judge : 0) + '</span>');
      if (lim > 0) parts.push('<span class="sep">·</span><span>本次抽取 <b>' + Math.min(lim, n) + '</b> 题</span>');
    }
    avail.innerHTML = parts.join('');
    pop(avail);
  }

  function syncLimitUI() {
    $$('#setup .limit-row .mini').forEach(function (b) {
      b.classList.toggle('on', parseInt(b.dataset.lim, 10) === state.limit);
    });
  }
  function syncSetupControls() {
    var seg = $('orderSeg');
    seg.dataset.v = state.order;
    $$('button', seg).forEach(function (b) { b.classList.toggle('on', b.dataset.v === state.order); });
    $('limit').value = String(state.limit);
    syncLimitUI();
  }

  /* ============================================================
   * 页面切换
   * ============================================================ */
  var currentView = 'setup';
  function show(view) {
    ['setup', 'quiz', 'resultPage'].forEach(function (x) {
      $(x).classList.toggle('hidden', x !== view);
    });
    currentView = view;
    var el = $(view);
    if (el && !reduceMotion && el.animate) {
      el.animate(
        [{ opacity: 0, transform: 'translateY(12px) scale(0.99)' }, { opacity: 1, transform: 'none' }],
        { duration: 360, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)' }
      );
    }
    if (view === 'setup') {
      refreshTypeChips();
      updateSetupUI();
      renderBankChips();
      applyBrand();
    }
    try { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ============================================================
   * 刷题流程
   * ============================================================ */
  function current() { return state.list[state.idx]; }

  function startQuiz(fixedItems) {
    var items;
    if (fixedItems) {
      items = fixedItems.slice();
    } else {
      items = buildPool();
      if (!items.length) { toast('没有符合条件的题目，请调整科目或题型'); return; }
      if (state.order === 'random') items = shuffle(items);
      var lim = parseInt($('limit').value, 10) || 0;
      if (lim > 0) items = items.slice(0, lim);
    }
    if (!items.length) { toast('没有可练习的题目'); return; }

    state.list = items;
    state.idx = 0;
    state.answers = {};
    state.checked = {};
    show('quiz');
    renderQuestion(1, false);
  }

  function updateProgress() {
    var p = (state.idx + 1) / state.list.length;
    $('bar').style.width = (p * 100).toFixed(2) + '%';
    $('counter').textContent = (state.idx + 1) + ' / ' + state.list.length;
    var pr = $('progress');
    pr.setAttribute('aria-valuenow', String(state.idx + 1));
    pr.setAttribute('aria-valuemax', String(state.list.length));
  }

  function updateFooter() {
    var answered = state.list.filter(function (i) { return state.checked[i.uid]; }).length;
    $('answeredCount').textContent = '已答 ' + answered + ' / ' + state.list.length;
  }

  function updatePrimary() {
    var item = current();
    if (!item) return;
    var btn = $('primaryBtn');
    var label = $('primaryLabel');
    var done = !!state.checked[item.uid];
    var last = state.idx === state.list.length - 1;
    var act, text;
    if (!done) { act = 'submit'; text = '提交答案'; }
    else if (!last) { act = 'next'; text = '下一题'; }
    else { act = 'finish'; text = '查看结果'; }
    btn.dataset.act = act;
    if (label.textContent !== text) {
      label.textContent = text;
      if (!reduceMotion && btn.animate) {
        btn.animate(
          [{ transform: 'scale(0.96)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }],
          { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
        );
      }
    }
    $('prevBtn').disabled = state.idx === 0;
    $('nextBtn').disabled = last;
    // 已提交后主按钮就是「下一题 / 查看结果」，隐藏副按钮避免出现两个「下一题」
    $('nextBtn').style.visibility = done ? 'hidden' : '';
  }

  function buildOptions(item) {
    var box = $('opts');
    box.innerHTML = '';
    box.dataset.type = item.type;
    box.classList.toggle('judge', item.type === 'judge');

    item.options.forEach(function (o, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt';
      btn.style.setProperty('--i', String(i));
      btn.dataset.key = o.key;

      var key = document.createElement('span');
      key.className = 'key';
      key.setAttribute('aria-hidden', 'true');
      if (item.type === 'judge') {
        key.textContent = o.key === '正确' ? '✓' : '✗';
      } else {
        key.textContent = o.key;
      }

      var txt = document.createElement('span');
      txt.className = 'txt';
      txt.textContent = o.text;

      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.setAttribute('aria-hidden', 'true');

      btn.append(key, txt, mark);
      btn.addEventListener('click', function () { pickOption(i); });
      box.appendChild(btn);
    });
  }

  function paintOptions() {
    var item = current();
    if (!item) return;
    var box = $('opts');
    var chosen = state.answers[item.uid] || [];
    var done = !!state.checked[item.uid];
    var ansArr = done ? (item.type === 'judge' ? [item.answer] : item.answer.split('')) : [];

    Array.prototype.forEach.call(box.children, function (el, i) {
      var key = item.options[i].key;
      var pick = chosen.indexOf(key) >= 0;
      var isAns = ansArr.indexOf(key) >= 0;
      var cls = 'opt';
      if (pick) cls += ' picked';
      if (done) {
        if (isAns) cls += ' correct';
        else if (pick) cls += ' wrong';
        el.disabled = true;
      } else {
        el.disabled = false;
      }
      el.className = cls;
      el.setAttribute('aria-pressed', pick ? 'true' : 'false');
      var mk = el.querySelector('.mark');
      mk.textContent = done ? (isAns ? '✓' : (pick ? '✗' : '')) : '';
    });
  }

  function pickOption(i) {
    var item = current();
    if (!item || state.checked[item.uid]) return;
    var opt = item.options[i];
    if (!opt) return;
    var arr = (state.answers[item.uid] || []).slice();
    if (item.type === 'multiple') {
      var p = arr.indexOf(opt.key);
      if (p >= 0) arr.splice(p, 1); else arr.push(opt.key);
    } else {
      arr = [opt.key];
    }
    state.answers[item.uid] = arr;
    paintOptions();

    var el = $('opts').children[i];
    if (el && !reduceMotion) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
    updatePrimary();
    updateFooter();
  }

  function isRight(item) {
    var a = state.answers[item.uid] || [];
    if (!a.length) return false;
    if (item.type === 'judge') return a[0] === item.answer;
    var sel = a.slice().sort().join('');
    var std = item.answer.split('').sort().join('');
    return sel === std;
  }

  function answerText(item, arr) {
    if (!arr || !arr.length) return '未作答';
    if (item.type === 'judge') return arr[0];
    return arr.slice().sort().join('');
  }
  function stdAnswerText(item) {
    return item.type === 'judge' ? item.answer : item.answer.split('').join('');
  }

  function renderResult(animate) {
    var item = current();
    var res = $('result');
    var right = isRight(item);
    var mine = state.answers[item.uid] || [];

    res.className = 'result ' + (right ? 'right' : 'wrong') + (animate ? '' : ' static');
    res.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'res-head';

    var ico = document.createElement('span');
    ico.className = 'res-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = right ? '✓' : '✕';

    var title = document.createElement('span');
    title.className = 'res-title';
    title.textContent = right ? '回答正确' : '回答错误';

    var ans = document.createElement('span');
    ans.className = 'res-ans';
    ans.textContent = right
      ? '正确答案：' + stdAnswerText(item)
      : '你的答案：' + answerText(item, mine) + ' · 正确答案：' + stdAnswerText(item);

    head.append(ico, title, ans);
    res.appendChild(head);

    if (item.note) {
      var note = document.createElement('div');
      note.className = 'note';
      note.textContent = '解析：' + item.note;
      res.appendChild(note);
    }

    res.classList.add('show');
  }

  function renderQuestion(dir, animate) {
    var item = current();
    if (!item) return;

    updateProgress();

    var tag = $('qTag');
    tag.textContent = TYPE_LABEL[item.type] || item.type;
    tag.className = 'tag ' + item.type;

    var bankTag = $('qBankTag');
    bankTag.textContent = item.bankName;
    bankTag.style.setProperty('--dot', item.bankAccent);
    bankTag.classList.toggle('hidden', state.bankId !== 'all');

    $('qId').textContent = '原题号 ' + item.id;
    $('stem').textContent = item.stem;

    buildOptions(item);
    paintOptions();

    var res = $('result');
    res.className = 'result';
    res.innerHTML = '';
    if (state.checked[item.uid]) renderResult(false);

    updatePrimary();
    updateFooter();

    if (animate !== false && !reduceMotion && $('qCard').animate) {
      $('qCard').animate(
        [
          { opacity: 0.25, transform: 'translateX(' + (dir < 0 ? -26 : 26) + 'px) scale(0.985)' },
          { opacity: 1, transform: 'translateX(0) scale(1)' }
        ],
        { duration: 360, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)' }
      );
      pop($('counter'));
    }
    if (state.idx > 0) {
      try { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    }
  }

  function submitAnswer() {
    var item = current();
    if (!item) return;
    if (!(state.answers[item.uid] || []).length) {
      toast('请先选择答案');
      nudge($('opts'));
      return;
    }
    state.checked[item.uid] = true;
    paintOptions();
    renderResult(true);
    updatePrimary();
    updateFooter();
  }

  function goPrev() {
    if (state.idx > 0) { state.idx--; renderQuestion(-1, true); }
  }
  function goNext() {
    if (state.idx < state.list.length - 1) { state.idx++; renderQuestion(1, true); }
  }
  function primaryAction() {
    var act = $('primaryBtn').dataset.act;
    if (act === 'submit') submitAnswer();
    else if (act === 'next') goNext();
    else showResult();
  }

  /* ============================================================
   * 结果页
   * ============================================================ */
  function showResult() {
    var list = state.list;
    var done = list.filter(function (i) { return state.checked[i.uid]; });
    var right = done.filter(isRight);
    var wrong = done.filter(function (i) { return !isRight(i); });
    var pct = done.length ? Math.round(right.length / done.length * 100) : 0;

    var accent = activeAccent();
    var ringColor = !done.length ? '#94a3b8' : (pct >= 85 ? '#12a150' : (pct >= 60 ? accent : (pct >= 40 ? '#e08a1e' : '#e5484d')));
    var page = $('resultPage');
    page.style.setProperty('--ring', ringColor);
    $('rs1').setAttribute('stop-color', mixHex(ringColor, '#ffffff', 0.34));
    $('rs2').setAttribute('stop-color', ringColor);

    show('resultPage');

    // —— 环形进度 + 数字滚动 ——
    var C = 2 * Math.PI * 52;
    var fg = $('ringFg');
    if (fg.getAnimations) fg.getAnimations().forEach(function (a) { a.cancel(); });
    fg.style.strokeDasharray = String(C);
    fg.style.strokeDashoffset = String(C * (1 - pct / 100));
    if (!reduceMotion) {
      if (fg.animate) {
        fg.animate(
          [{ strokeDashoffset: C }, { strokeDashoffset: C * (1 - pct / 100) }],
          { duration: 1000, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)' }
        );
      }
      countUp($('pct'), pct, 900);
    } else {
      $('pct').textContent = pct + '%';
    }

    // —— 概要 ——
    var sub = '共 ' + list.length + ' 题';
    if (!done.length) sub += ' · 还没有提交答案';
    else {
      sub += ' · 已作答 ' + done.length + ' 题';
      if (list.length - done.length > 0) sub += ' · 未作答 ' + (list.length - done.length) + ' 题';
    }
    $('scoreSub').textContent = sub;

    // —— 统计卡片（重建以重播入场动画） ——
    var sg = $('statgrid');
    sg.innerHTML = '';
    [
      { v: done.length, k: '已作答', c: '' },
      { v: right.length, k: '答对', c: 'ok' },
      { v: wrong.length, k: '答错', c: 'err' }
    ].forEach(function (s, i) {
      var d = document.createElement('div');
      d.className = 'stat';
      d.style.setProperty('--i', String(i));
      var v = document.createElement('div');
      v.className = 'v' + (s.c ? ' ' + s.c : '');
      v.textContent = String(s.v);
      var k = document.createElement('div');
      k.className = 'k';
      k.textContent = s.k;
      d.append(v, k);
      sg.appendChild(d);
    });

    // —— 重练错题 ——
    var rw = $('redoWrongBtn');
    rw.classList.toggle('hidden', wrong.length === 0);
    $('redoWrongLabel').textContent = '重练错题（' + wrong.length + '）';

    // —— 错题回顾 ——
    var box = $('mistakes');
    box.innerHTML = '';
    $('mistakeCnt').textContent = wrong.length ? wrong.length + ' 题' : '';

    if (!done.length) {
      var e1 = document.createElement('div');
      e1.className = 'empty';
      e1.textContent = '还没有已提交的题目，先去答几题吧。';
      box.appendChild(e1);
    } else if (!wrong.length) {
      var e2 = document.createElement('div');
      e2.className = 'empty ok';
      e2.innerHTML = '<span class="empty-ico" aria-hidden="true">✓</span><span>本次作答全部正确，漂亮！</span>';
      box.appendChild(e2);
    } else {
      wrong.forEach(function (item, i) {
        var d = document.createElement('div');
        d.className = 'mistake';
        d.style.setProperty('--i', String(Math.min(i, 10)));

        var q = document.createElement('div');
        q.className = 'q';
        if (state.bankId === 'all') {
          var bt = document.createElement('span');
          bt.className = 'm-bank';
          bt.style.setProperty('--dot', item.bankAccent);
          bt.textContent = item.bankName;
          q.appendChild(bt);
        }
        q.appendChild(document.createTextNode(item.id + '．' + item.stem));
        d.appendChild(q);

        var a = document.createElement('div');
        a.className = 'a';
        var s1 = document.createElement('span');
        s1.appendChild(document.createTextNode('你的答案 '));
        var b1 = document.createElement('b');
        b1.className = 'bad bad-wrong';
        b1.textContent = answerText(item, state.answers[item.uid] || []);
        s1.appendChild(b1);
        var s2 = document.createElement('span');
        s2.appendChild(document.createTextNode('正确答案 '));
        var b2 = document.createElement('b');
        b2.className = 'bad bad-ok';
        b2.textContent = stdAnswerText(item);
        s2.appendChild(b2);
        a.append(s1, s2);
        d.appendChild(a);

        if (item.note) {
          var n = document.createElement('div');
          n.className = 'note';
          n.textContent = '解析：' + item.note;
          d.appendChild(n);
        }
        box.appendChild(d);
      });
    }
  }

  /* ============================================================
   * 科目管理：添加 / 删除 / 导出
   * ============================================================ */
  function addImportedBank(bank) {
    bank.imported = true;
    var wanted = bank.id;
    bank.id = uniqueId(bank.id);
    var renamed = bank.id !== wanted;
    bankList().push(bank);
    saveImported();

    state.bankId = bank.id;
    saveCfg();
    show('setup');
    renderImportedList();
    toast('已添加「' + bank.name + '」共 ' + bank.questions.length + ' 题' + (renamed ? '（id 已改为 ' + bank.id + '）' : ''));
  }

  function deleteImported(id) {
    var list = bankList();
    var i = -1;
    for (var k = 0; k < list.length; k++) if (list[k].id === id) { i = k; break; }
    if (i < 0) return;
    var name = list[i].name;
    list.splice(i, 1);
    saveImported();
    normalizeBankSel();
    saveCfg();
    renderBankChips();
    applyBrand();
    refreshTypeChips();
    updateSetupUI();
    renderImportedList();
    toast('已删除「' + name + '」');
  }

  function bankToJs(bank) {
    var def = { id: bank.id, name: bank.name, tag: bank.tag, accent: bank.accent };
    if (bank.description) def.description = bank.description;
    def.questions = bank.questions.map(function (q) {
      var o = { id: q.id, type: q.type, stem: q.stem, options: q.options, answer: q.answer };
      if (q.note) o.note = q.note;
      return o;
    });
    var body = JSON.stringify(def, null, 2).split('\n').join('\n  ');
    return '/*!\n' +
      ' * ' + bank.name.replace(/\*\//g, '') + ' · 题库（由刷题小站导出）\n' +
      ' * 用法：把本文件放入 banks/ 目录，并在 index.html 的「内置科目」处加一行：\n' +
      ' *   <script src="banks/' + bank.id + '.js"><\/script>\n' +
      ' */\n' +
      'registerBank(\n  ' + body + '\n);\n';
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1600);
  }

  function parseBankSource(text) {
    var raw = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!raw) throw new Error('内容为空');
    try { return JSON.parse(raw); } catch (e) { /* 继续尝试其他形式 */ }
    var m = raw.match(/registerBank\s*\(\s*([\s\S]*?)\s*\)\s*;?\s*$/);
    if (m) {
      try { return JSON.parse(m[1]); } catch (e2) { /* 继续 */ }
    }
    var stripped = raw.split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
    try { return JSON.parse(stripped); } catch (e3) { /* 继续 */ }
    throw new Error('不是合法的 JSON，也没有找到 registerBank({...}) 结构');
  }

  function setMsg(id, type, text, items) {
    var el = $(id);
    el.className = 'msg';
    el.innerHTML = '';
    if (!text && !(items && items.length)) return;
    if (text) el.appendChild(document.createTextNode(text));
    if (items && items.length) {
      var ul = document.createElement('ul');
      items.forEach(function (it) {
        var li = document.createElement('li');
        li.textContent = (it.line ? '第 ' + it.line + ' 行：' : '') + it.msg;
        ul.appendChild(li);
      });
      el.appendChild(ul);
    }
    el.classList.add('show');
    if (type) el.classList.add(type);
  }

  /* ============================================================
   * 弹窗
   * ============================================================ */
  var lastFocus = null;
  var closingTimer = null;

  function switchTab(tab) {
    $$('#importTabs .tab').forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.tab-panel').forEach(function (p) { p.classList.toggle('hidden', p.dataset.panel !== tab); });
    if (tab === 'manage') renderImportedList();
    setMsg('textMsg', '', '');
    setMsg('jsonMsg', '', '');
  }

  function openModal(tab) {
    clearTimeout(closingTimer);
    lastFocus = document.activeElement;
    var mask = $('importModal');
    mask.classList.remove('hidden', 'closing');
    document.body.classList.add('no-scroll');
    renderImportedList();
    switchTab(tab || 'text');
  }

  function closeModal() {
    var mask = $('importModal');
    if (mask.classList.contains('hidden') || mask.classList.contains('closing')) return;
    mask.classList.add('closing');
    document.body.classList.remove('no-scroll');
    clearTimeout(closingTimer);
    closingTimer = setTimeout(function () {
      mask.classList.add('hidden');
      mask.classList.remove('closing');
    }, 190);
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function renderImportedList() {
    var list = bankList().filter(function (b) { return b.imported; });
    $('importedCnt').textContent = String(list.length);
    var box = $('importedList');
    box.innerHTML = '';

    if (!list.length) {
      var d = document.createElement('div');
      d.className = 'empty';
      d.textContent = '还没有导入的科目，去「粘贴文本」添加一个吧。';
      box.appendChild(d);
      return;
    }

    list.forEach(function (b) {
      var item = document.createElement('div');
      item.className = 'imported-item';
      item.style.setProperty('--dot', b.accent);
      item.innerHTML = '<span class="i-dot" aria-hidden="true"></span><div class="i-main"><div class="i-name"></div><div class="i-meta"></div></div>';
      item.querySelector('.i-name').textContent = b.name;
      item.querySelector('.i-meta').textContent = b.questions.length + ' 题 · id: ' + b.id;

      var exp = document.createElement('button');
      exp.type = 'button';
      exp.className = 'mini';
      exp.textContent = '导出 .js';
      exp.title = '下载后可放入 banks/ 目录，成为永久内置科目';
      exp.addEventListener('click', function () {
        download(b.id + '.js', bankToJs(b), 'text/javascript;charset=utf-8');
        toast('已导出 ' + b.id + '.js');
      });

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini danger';
      del.textContent = '删除';
      var armed = false, timer = null;
      del.addEventListener('click', function () {
        if (!armed) {
          armed = true;
          del.classList.add('armed');
          del.textContent = '确认删除？';
          clearTimeout(timer);
          timer = setTimeout(function () {
            armed = false;
            del.classList.remove('armed');
            del.textContent = '删除';
          }, 2800);
          return;
        }
        clearTimeout(timer);
        deleteImported(b.id);
      });

      item.append(exp, del);
      box.appendChild(item);
    });
  }

  function onTextAdd() {
    var text = $('pasteArea').value;
    if (!text.trim()) { setMsg('textMsg', 'err', '请先粘贴题目文本'); return; }
    var res = R.parseTextBank(text);
    if (!res.ok) {
      setMsg('textMsg', 'err', '还有以下问题需要修正：', res.errors);
      return;
    }
    $('pasteArea').value = '';
    setMsg('textMsg', '', '');
    var bank = res.bank;
    closeModal();
    addImportedBank(bank);
  }

  function onJsonAdd() {
    var raw = $('jsonArea').value;
    if (!raw.trim()) { setMsg('jsonMsg', 'err', '请先粘贴 JSON，或选择一个文件'); return; }
    var data;
    try { data = parseBankSource(raw); }
    catch (e) { setMsg('jsonMsg', 'err', '解析失败：' + e.message); return; }

    var typedName = $('jsonName').value.trim();
    var def;
    if (Array.isArray(data)) {
      def = { name: typedName || '导入科目', questions: data };
    } else if (data && typeof data === 'object') {
      def = Object.assign({}, data);
      if (!def.name && typedName) def.name = typedName;
    } else {
      setMsg('jsonMsg', 'err', 'JSON 顶层应为题库对象或题目数组');
      return;
    }

    var bank;
    try { bank = R.normalizeBank(def); }
    catch (e) { setMsg('jsonMsg', 'err', '题库校验失败：' + e.message); return; }

    $('jsonArea').value = '';
    $('jsonName').value = '';
    setMsg('jsonMsg', '', '');
    closeModal();
    addImportedBank(bank);
  }

  /* ============================================================
   * 示例文本
   * ============================================================ */
  var SAMPLE_TEXT = [
    '# 科目：初级会计实务（示例）',
    '',
    '1. [单选] 企业收到投资者投入的货币资金并存入银行，应贷记的会计科目是（ ）。',
    'A. 银行存款',
    'B. 实收资本',
    'C. 资本公积',
    'D. 主营业务收入',
    '答案：B',
    '解析：借记“银行存款”，贷记“实收资本”（股份有限公司贷记“股本”）。',
    '',
    '2. [多选] 下列各项中，属于会计基本假设的有（ ）。',
    'A. 会计主体',
    'B. 持续经营',
    'C. 会计分期',
    'D. 货币计量',
    '答案：ABCD',
    '',
    '3. [判断] 企业在资产负债表日应当对应收款项计提坏账准备。',
    '答案：正确',
    '解析：存在客观证据表明应收款项发生减值的，应当计提坏账准备。'
  ].join('\n');

  /* ============================================================
   * 指针高光（液态玻璃跟随效果）
   * ============================================================ */
  function bindSheen() {
    document.addEventListener('pointermove', function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest('.sheen') : null;
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      el.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
    }, { passive: true });
  }

  /* ============================================================
   * 键盘操作
   * 刷题页：A-D / 1-8 选择，Enter 提交 / 下一题，← → 切题，Esc 返回
   * ============================================================ */
  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;

    var mask = $('importModal');
    if (!mask.classList.contains('hidden')) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
      return;
    }

    var tgt = e.target;
    var tagName = tgt && tgt.tagName ? tgt.tagName.toLowerCase() : '';
    if (tagName === 'input' || tagName === 'textarea' || tagName === 'select' || (tgt && tgt.isContentEditable)) return;

    if (currentView === 'setup') {
      if (e.key === 'Enter' && tagName !== 'button' && !$('startBtn').disabled) {
        e.preventDefault();
        startQuiz(null);
      }
      return;
    }
    if (currentView !== 'quiz') return;

    var item = current();
    if (!item) return;

    if (e.key === 'Enter') {
      var isOpt = tgt && tgt.classList && tgt.classList.contains('opt');
      if (tagName === 'button' && !isOpt) return; // 其他按钮走原生点击
      e.preventDefault();
      primaryAction();
      return;
    }
    if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); return; }
    if (e.key === 'Escape') { e.preventDefault(); show('setup'); return; }

    var idx = -1;
    if (/^[1-9]$/.test(e.key)) {
      idx = parseInt(e.key, 10) - 1;
    } else if (/^[a-hA-H]$/.test(e.key)) {
      var k = e.key.toUpperCase();
      for (var i = 0; i < item.options.length; i++) {
        if (item.options[i].key === k) { idx = i; break; }
      }
    }
    if (idx >= 0 && idx < item.options.length) {
      e.preventDefault();
      pickOption(idx);
    }
  }

  /* ============================================================
   * 事件绑定 & 启动
   * ============================================================ */
  function bindEvents() {
    // 设置页：顺序
    var seg = $('orderSeg');
    $$('button', seg).forEach(function (b) {
      b.addEventListener('click', function () {
        state.order = b.dataset.v;
        syncSetupControls();
        saveCfg();
        pulse(b);
      });
    });

    // 设置页：题量
    var limitInput = $('limit');
    limitInput.addEventListener('input', function () {
      var v = parseInt(limitInput.value, 10);
      if (isNaN(v) || v < 0) v = 0;
      state.limit = v;
      syncLimitUI();
      updateSetupUI();
      saveCfg();
    });
    limitInput.addEventListener('change', function () {
      var v = parseInt(limitInput.value, 10);
      if (isNaN(v) || v < 0) v = 0;
      if (v > 2000) v = 2000;
      state.limit = v;
      limitInput.value = String(v);
      syncLimitUI();
      updateSetupUI();
      saveCfg();
    });
    $$('#setup .limit-row .mini').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = parseInt(b.dataset.lim, 10) || 0;
        state.limit = v;
        limitInput.value = String(v);
        syncLimitUI();
        updateSetupUI();
        saveCfg();
        pulse(b);
      });
    });

    // 设置页：开始
    $('startBtn').addEventListener('click', function () { startQuiz(null); });

    // 刷题页
    $('exitBtn').addEventListener('click', function () { show('setup'); });
    $('prevBtn').addEventListener('click', goPrev);
    $('nextBtn').addEventListener('click', goNext);
    $('primaryBtn').addEventListener('click', primaryAction);
    $('finishBtn').addEventListener('click', showResult);

    // 结果页
    $('againBtn').addEventListener('click', function () { startQuiz(null); });
    $('backBtn').addEventListener('click', function () { show('setup'); });
    $('redoWrongBtn').addEventListener('click', function () {
      var wrong = state.list.filter(function (i) { return state.checked[i.uid] && !isRight(i); });
      if (!wrong.length) { toast('没有需要重练的错题'); return; }
      startQuiz(wrong);
    });

    // 弹窗
    $('openImport').addEventListener('click', function () { openModal('text'); });
    $('closeModal').addEventListener('click', closeModal);
    $('cancelTextBtn').addEventListener('click', closeModal);
    $('cancelJsonBtn').addEventListener('click', closeModal);
    $('manageDoneBtn').addEventListener('click', closeModal);
    $('importModal').addEventListener('click', function (e) { if (e.target === $('importModal')) closeModal(); });
    $$('#importTabs .tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });

    $('fillSampleBtn').addEventListener('click', function () {
      $('pasteArea').value = SAMPLE_TEXT;
      setMsg('textMsg', '', '');
      try { $('pasteArea').focus(); $('pasteArea').scrollTop = 0; } catch (e) {}
      pulse($('fillSampleBtn'));
    });
    $('addTextBtn').addEventListener('click', onTextAdd);

    $('addJsonBtn').addEventListener('click', onJsonAdd);
    $('jsonFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var self = this;
      var reader = new FileReader();
      reader.onload = function () {
        $('jsonArea').value = String(reader.result || '');
        setMsg('jsonMsg', 'ok', '已读取文件：' + f.name + '，点击「解析并添加」完成导入');
      };
      reader.onerror = function () { setMsg('jsonMsg', 'err', '文件读取失败，请重试'); };
      reader.readAsText(f);
      self.value = '';
    });

    document.addEventListener('keydown', onKeyDown);
  }

  function init() {
    loadCfg();
    loadImported();
    buildTypeChips();
    renderBankChips();
    applyBrand();
    refreshTypeChips();
    syncSetupControls();
    updateSetupUI();
    renderImportedList();
    bindEvents();
    bindSheen();
    show('setup');

    if (window.QUIZ_BANK_ERRORS && window.QUIZ_BANK_ERRORS.length) {
      var e0 = window.QUIZ_BANK_ERRORS[0];
      setTimeout(function () { toast('有题库加载失败：' + e0.name + '（' + e0.message + '）'); }, 500);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
