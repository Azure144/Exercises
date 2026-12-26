/* ============================================================
 * Exercises · 交互、外观与动画
 * 依赖：js/registry.js（题库注册表）、banks/*.js（内置科目）
 * 纯浏览器脚本，无构建、无外部依赖。
 *
 * 题库只能通过仓库里的 banks/*.js 添加，页面不提供在线题库编辑。
 * ============================================================ */
(function () {
  'use strict';

  var CFG_KEY = 'exercises.cfg.v1';
  var UI_KEY = 'exercises.ui.v1';
  var TYPE_LABEL = { single: '单选题', multiple: '多选题', judge: '判断题' };
  var TYPE_ORDER = ['single', 'multiple', 'judge'];
  var INK_DARK = '#0b0b0c';
  var INK_LIGHT = '#ffffff';
  var GLASS_DEFAULT = { level: 65, shine: true, flow: true };

  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  /* ============================================================
   * 颜色工具
   * ============================================================ */
  function hexToRgb(hex) {
    var h = String(hex).trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function luminance(hex) {
    var rgb = hexToRgb(hex);
    var lin = rgb.map(function (v) {
      var c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  /** 根据背景色亮度选择前景色：深色（蓝 / 紫 / 红等）用白字，明亮的黄 / 橙 / 绿等用深色字 */
  function inkFor(hex) {
    return luminance(hex) <= 0.3 ? INK_LIGHT : INK_DARK;
  }
  function mixHex(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    var c = A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); });
    return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  /* ============================================================
   * 外观：浅色 / 深色 + 自定义主题色
   * ============================================================ */
  var ui = {
    theme: 'light',
    accent: '',
    themeExplicit: false,
    glass: { level: GLASS_DEFAULT.level, shine: GLASS_DEFAULT.shine, flow: GLASS_DEFAULT.flow }
  };

  function loadUI() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null') || {}; } catch (e) { saved = {}; }
    var prefersDark = false;
    try { prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) {}
    if (saved.theme === 'dark' || saved.theme === 'light') {
      ui.theme = saved.theme;
      ui.themeExplicit = true;
    } else {
      ui.theme = prefersDark ? 'dark' : 'light';
      ui.themeExplicit = false;
    }
    ui.accent = (typeof saved.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.accent)) ? saved.accent.toLowerCase() : '';
    var g = (saved.glass && typeof saved.glass === 'object') ? saved.glass : {};
    ui.glass = {
      level: (typeof g.level === 'number' && isFinite(g.level))
        ? Math.max(0, Math.min(100, Math.round(g.level)))
        : GLASS_DEFAULT.level,
      shine: g.shine !== false,
      flow: g.flow !== false
    };
  }

  function saveUI() {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({
        theme: ui.theme,
        accent: ui.accent || null,
        glass: { level: ui.glass.level, shine: ui.glass.shine, flow: ui.glass.flow }
      }));
    } catch (e) { /* 忽略 */ }
  }

  function applyUI() {
    var root = document.documentElement;
    root.setAttribute('data-theme', ui.theme);

    if (ui.accent) {
      root.style.setProperty('--brand', ui.accent);
      root.style.setProperty('--brand-ink', inkFor(ui.accent));
      root.style.setProperty('--tint', ui.accent);
    } else {
      root.style.removeProperty('--brand');
      root.style.removeProperty('--brand-ink');
      root.style.removeProperty('--tint');
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', ui.theme === 'dark' ? '#09090b' : '#ececef');

    var toggle = $('themeToggle');
    if (toggle) {
      toggle.setAttribute('aria-checked', ui.theme === 'dark' ? 'true' : 'false');
      toggle.setAttribute('aria-label', ui.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    }
    syncColorUI();
  }

  function syncColorUI() {
    var dot = $('colorDot');
    if (dot) {
      dot.classList.toggle('mono', !ui.accent);
      dot.style.background = ui.accent ? ui.accent : '';
    }
    $$('#swatches .sw-btn').forEach(function (b) {
      var on = (b.dataset.color || '').toLowerCase() === (ui.accent || '');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var input = $('colorInput');
    var hex = $('colorHex');
    if (input && ui.accent) input.value = ui.accent;
    if (hex) hex.textContent = String(ui.accent || (input && input.value) || '#3b82f6').toUpperCase();
  }

  function toggleTheme() {
    var next = ui.theme === 'dark' ? 'light' : 'dark';
    var apply = function () {
      ui.theme = next;
      ui.themeExplicit = true;
      applyUI();
      saveUI();
    };
    var toggle = $('themeToggle');
    var canVT = !!(document.startViewTransition && !reduceMotion);
    if (!canVT) {
      apply();
      pulse(toggle);
      return;
    }
    // 从开关位置向外扩散的圆形揭示动画
    var root = document.documentElement;
    var rect = toggle ? toggle.getBoundingClientRect() : { left: window.innerWidth - 60, top: 30, width: 50, height: 40 };
    var x = rect.left + rect.width / 2;
    var y = rect.top + rect.height / 2;
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 28;
    root.style.setProperty('--tx', x.toFixed(1) + 'px');
    root.style.setProperty('--ty', y.toFixed(1) + 'px');
    root.style.setProperty('--tr', radius.toFixed(1) + 'px');
    root.classList.add('vt');
    try {
      var applied = false;
      var applyOnce = function () { if (applied) return; applied = true; apply(); };
      var vt = document.startViewTransition(applyOnce);
      var done = function () { root.classList.remove('vt'); };
      var noop = function () {};
      // 页面被切到后台等情况下过渡会被浏览器中止：吞掉 Promise 拒绝，并确保主题仍被应用
      if (vt && vt.ready && vt.ready.catch) vt.ready.catch(noop);
      if (vt && vt.updateCallbackDone && vt.updateCallbackDone.catch) vt.updateCallbackDone.catch(noop);
      if (vt && vt.finished && vt.finished.then) {
        vt.finished.then(done, function () { done(); applyOnce(); });
      } else {
        done();
      }
    } catch (e) {
      root.classList.remove('vt');
      apply();
    }
  }

  function setAccent(hex, silent) {
    if (hex && !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    ui.accent = hex ? hex.toLowerCase() : '';
    applyUI();
    saveUI();
    if (!silent) {
      var dot = $('colorDot');
      if (dot && !reduceMotion && dot.animate) {
        dot.animate(
          [{ transform: 'scale(0.6) rotate(-30deg)' }, { transform: 'scale(1.15) rotate(8deg)' }, { transform: 'scale(1) rotate(0)' }],
          { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
        );
      }
    }
  }

  /* —— 液态玻璃效果 ——
   * 强度 level(0-100) 同时驱动：背景模糊 / 饱和度、卡片指针高光、背景流体与颗粒强度；
   * 开关：流光高光（顶部流光 + 指针高光）、流体背景（背景色块漂移）。
   * 参数换算与 assets/theme-init.js 保持一致。 */
  function applyGlass() {
    var root = document.documentElement;
    var g = ui.glass;
    var level = Math.max(0, Math.min(100, Math.round(g.level)));
    root.style.setProperty('--glass-blur', (8 + level * 0.16).toFixed(1) + 'px');
    root.style.setProperty('--glass-sat', (110 + level * 0.7).toFixed(0) + '%');
    root.style.setProperty('--k', (0.35 + level * 0.0095).toFixed(2));
    root.style.setProperty('--blob-k', (0.55 + level * 0.0065).toFixed(2));
    root.style.setProperty('--rim-o', (0.4 + level * 0.006).toFixed(2));
    root.style.setProperty('--grain-k', (0.6 + level * 0.006).toFixed(2));
    root.classList.toggle('no-shine', !g.shine);
    root.classList.toggle('no-flow', !g.flow);
  }

  function syncFxUI() {
    var range = $('fxRange');
    if (!range) return;
    var level = ui.glass.level;
    range.value = String(level);
    range.style.setProperty('--fill', level + '%');
    var val = $('fxVal');
    if (val) val.textContent = String(level);
    $$('.fx-preset').forEach(function (b) {
      var on = parseInt(b.dataset.level, 10) === level;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var shine = $('fxShine'), flow = $('fxFlow');
    if (shine) shine.setAttribute('aria-checked', ui.glass.shine ? 'true' : 'false');
    if (flow) flow.setAttribute('aria-checked', ui.glass.flow ? 'true' : 'false');
  }

  function setGlassLevel(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) return;
    ui.glass.level = Math.max(0, Math.min(100, n));
    applyGlass();
    syncFxUI();
    saveUI();
  }
  function setGlassSwitch(key, value) {
    ui.glass[key] = !!value;
    applyGlass();
    syncFxUI();
    saveUI();
  }

  function closeFxPop() {
    var pop = $('fxPop'), btn = $('fxBtn');
    if (!pop || pop.classList.contains('hidden')) return;
    pop.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  }
  function openFxPop() {
    closeColorPop();
    var pop = $('fxPop'), btn = $('fxBtn');
    pop.classList.remove('hidden');
    syncFxUI();
    btn.setAttribute('aria-expanded', 'true');
    if (!reduceMotion && pop.animate) {
      pop.animate(
        [{ opacity: 0, transform: 'translateY(-8px) scale(0.92)' }, { opacity: 1, transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
      );
    }
  }
  function toggleFxPop() {
    if ($('fxPop').classList.contains('hidden')) openFxPop(); else closeFxPop();
  }

  function openColorPop() {
    closeFxPop();
    var pop = $('colorPop'), btn = $('colorBtn');
    pop.classList.remove('hidden');
    syncColorUI();
    btn.setAttribute('aria-expanded', 'true');
    var popIn = function () { if (!reduceMotion && pop.animate) pop.animate(
      [{ opacity: 0, transform: 'translateY(-8px) scale(0.92)' }, { opacity: 1, transform: 'none' }],
      { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    ); };
    popIn();
  }
  function closeColorPop() {
    var pop = $('colorPop'), btn = $('colorBtn');
    if (pop.classList.contains('hidden')) return;
    pop.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  }
  function toggleColorPop() {
    if ($('colorPop').classList.contains('hidden')) openColorPop(); else closeColorPop();
  }

  /* ============================================================
   * 小动画工具
   * ============================================================ */
  function pulse(el) {
    if (!el || reduceMotion || !el.animate) return;
    el.animate(
      [{ transform: 'scale(0.93)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
      { duration: 340, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    );
  }
  function pop(el) {
    if (!el || reduceMotion || !el.animate) return;
    el.animate(
      [{ transform: 'scale(0.92)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
      { duration: 340, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    );
  }
  /* 切换视图 / 入场动画期间暂停背景与流光动画，减少合成层重绘 */
  var busyTimer = null;
  function perfBusy(ms) {
    if (reduceMotion) return;
    var root = document.documentElement;
    root.classList.add('perf-busy');
    clearTimeout(busyTimer);
    busyTimer = setTimeout(function () { root.classList.remove('perf-busy'); }, ms || 420);
  }
  /* 滚动期间暂停背景色块 / 卡片流光等常驻动画：
     长题作答后卡片变高，玻璃模糊在静态背景下可复用缓存，避免滚动时逐帧重算模糊导致掉帧 */
  var scrollPerfTimer = 0;
  function wakeScrollPerf() {
    var root = document.documentElement;
    if (!scrollPerfTimer) root.classList.add('perf-scrolling');
    clearTimeout(scrollPerfTimer);
    scrollPerfTimer = setTimeout(function () {
      scrollPerfTimer = 0;
      root.classList.remove('perf-scrolling');
    }, 160);
  }
  function bindScrollPerf() {
    window.addEventListener('scroll', wakeScrollPerf, { passive: true });
    window.addEventListener('wheel', wakeScrollPerf, { passive: true });
    window.addEventListener('touchmove', wakeScrollPerf, { passive: true });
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
   * 刷题配置（localStorage，仅保存偏好，不保存题库）
   * ============================================================ */
  var state = {
    bankIds: [], // null = 全部混合（与 chapters 的「全部章节」同理）；否则为已选科目 id 数组
    types: { single: true, multiple: true, judge: true },
    chapters: null, // null = 全部章节；否则为非空的已选章节 key 数组（仅单科目生效）
    order: 'random',
    shuffleOptions: false,
    wrongLoop: false, // 设置页开关：答错的题随机插回后面未答题目中，直到答对
    limit: 0,
    list: [],       // 本次刷题时间线（错题循环下含重做实例，uid 唯一）
    idx: 0,
    answers: {},
    checked: {},
    loopActive: false, // 当前会话是否启用错题循环（开始时由 wrongLoop 决定，随会话保存）
    loopBase: [],      // 错题循环下的原始题目列表（结果页按首次作答统计）
    loopWrong: {},     // originUid -> 累计答错次数
    loopMastered: {},  // originUid -> 已至少答对一次
    loopSeq: 0         // 重做实例 uid 序号
  };

  function bankList() { return window.QUIZ_BANKS || []; }

  function saveCfg() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({
        bankIds: state.bankIds === null ? null : state.bankIds.slice(), types: state.types, chapters: state.chapters,
        order: state.order, shuffleOptions: state.shuffleOptions, wrongLoop: state.wrongLoop, limit: state.limit
      }));
    } catch (e) { /* 忽略 */ }
  }
  function loadCfg() {
    try {
      var o = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (!o || typeof o !== 'object') return;
      // bankIds === null 表示「全部混合」；数组表示具体所选科目；兼容旧配置 bankId: 'all' / 单科 id
      if (o.bankIds === null) {
        state.bankIds = null;
      } else if (Array.isArray(o.bankIds)) {
        state.bankIds = o.bankIds.filter(function (id, i, a) {
          return typeof id === 'string' && id && a.indexOf(id) === i;
        });
      } else if (typeof o.bankId === 'string' && o.bankId) {
        state.bankIds = o.bankId === 'all' ? null : [o.bankId];
      }
      if (o.types && typeof o.types === 'object') {
        TYPE_ORDER.forEach(function (k) { if (typeof o.types[k] === 'boolean') state.types[k] = o.types[k]; });
      }
      if (Array.isArray(o.chapters) && o.chapters.length) {
        var savedCh = o.chapters.filter(function (k, i, a) {
          return typeof k === 'string' && k && a.indexOf(k) === i;
        });
        state.chapters = savedCh.length ? savedCh : null;
      } else {
        state.chapters = null;
      }
      if (o.order === 'random' || o.order === 'order') state.order = o.order;
      if (o.shuffleOptions === true || o.shuffleOptions === false) state.shuffleOptions = o.shuffleOptions;
      if (o.wrongLoop === true || o.wrongLoop === false) state.wrongLoop = o.wrongLoop;
      if (typeof o.limit === 'number' && isFinite(o.limit) && o.limit >= 0) state.limit = Math.min(2000, Math.floor(o.limit));
    } catch (e) { /* 忽略损坏配置 */ }
  }

  /* ============================================================
   * 科目 / 题型选择
   * ============================================================ */
  function activeBanks() {
    var banks = bankList();
    if (state.bankIds === null) return banks.slice(); // 全部混合
    return banks.filter(function (b) { return state.bankIds.indexOf(b.id) >= 0; });
  }
  function singleBank() {
    var act = activeBanks();
    return act.length === 1 ? act[0] : null;
  }
  function multiBankMode() { return activeBanks().length > 1; }
  /* ============================================================
   * 章节
   * 题库可在 bank.chapters 声明章节（[{ id, name }]），每题用 q.chapter 指向章节 id；
   * 未声明章节或只有一章的题库不显示章节选择；「全部混合」不按章节筛选。
   * ============================================================ */
  var UNCAT = '__uncategorized__';
  function chapterKey(q) { return q.chapter || UNCAT; }
  function chapterList(bank) {
    if (!bank || !bank.chapters || !bank.chapters.length) return [];
    var list = bank.chapters.map(function (c) { return { key: c.id, name: c.name }; });
    // 有未标注章节的题目时补一个「其他」，避免这部分题无法被选中
    if (bank.questions.some(function (q) { return !q.chapter; })) {
      list.push({ key: UNCAT, name: '其他' });
    }
    return list;
  }
  function chapterChoosable(bank) { return chapterList(bank).length > 1; }
  /* 当前科目选中的章节 key：state.chapters 为 null 表示「全部章节」，
     否则是非空的已选 key 数组；旧配置失效时自动回到全部章节 */
  function selectedChapterKeys(bank) {
    var keys = chapterList(bank).map(function (c) { return c.key; });
    if (state.chapters === null) return keys;
    var picked = state.chapters.filter(function (k) { return keys.indexOf(k) >= 0; });
    return picked.length ? picked : keys;
  }
  function isAllChapters(bank) {
    return state.chapters === null || selectedChapterKeys(bank).length === chapterList(bank).length;
  }
  function chapterCounts(bank) {
    var counts = {};
    chapterList(bank).forEach(function (c) { counts[c.key] = 0; });
    bank.questions.forEach(function (q) {
      if (!state.types[q.type]) return;
      var k = chapterKey(q);
      if (counts[k] !== undefined) counts[k]++;
    });
    return counts;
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
    if (!banks.length) { state.bankIds = null; return; }
    if (state.bankIds === null) return; // 全部混合模式
    if (!Array.isArray(state.bankIds)) state.bankIds = [];
    var valid = state.bankIds.filter(function (id, i, a) {
      return banks.some(function (b) { return b.id === id; }) && a.indexOf(id) === i;
    });
    if (!valid.length) valid = [banks[0].id];
    // 选满全部科目时收敛为「全部混合」模式，与章节「全部章节」逻辑一致
    if (valid.length === banks.length) { state.bankIds = null; return; }
    // 按题库声明顺序保存，保证统计与展示顺序稳定
    state.bankIds = banks.map(function (b) { return b.id; }).filter(function (id) {
      return valid.indexOf(id) >= 0;
    });
  }

  function bankChipEl(bank, on, onPick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip bank-chip' + (bank.mix ? ' mix' : '') + (on ? ' on' : '');
    btn.dataset.bank = bank.id;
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
      if (onPick) onPick(bank.id); else selectBank(bank.id);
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
    var act = activeBanks();
    var allMode = state.bankIds === null;
    $('bankHint').textContent = banks.length > 1
      ? (allMode ? '全部 ' + banks.length + ' 个科目 · 可多选' : '已选 ' + act.length + ' / ' + banks.length + ' 个科目 · 可多选')
      : banks.length + ' 个科目';

    if (banks.length > 1) {
      var all = {
        id: 'all', mix: true, name: '全部混合',
        total: banks.reduce(function (s, b) { return s + b.questions.length; }, 0)
      };
      // 「全部混合」模式下只高亮该芯片，其它科目呈未选状态（与「全部章节」同理）
      box.appendChild(bankChipEl(all, allMode));
    }
    banks.forEach(function (b) {
      var on = banks.length === 1 ? true : (!allMode && state.bankIds.indexOf(b.id) >= 0);
      box.appendChild(bankChipEl({ id: b.id, name: b.name, total: b.questions.length }, on));
    });
  }

  /* 科目选择与章节范围同一套逻辑：
     - 全部混合模式（state.bankIds === null）下只高亮「全部混合」，点某科 = 只选该科；
     - 普通多选：点已选科目取消、点未选科目追加，至少保留 1 个；
       选满全部科目时自动回到「全部混合」，点「全部混合」直接进入全部混合 */
  function selectBank(id) {
    var banks = bankList();
    if (!banks.length) return;
    normalizeBankSel();
    var allIds = banks.map(function (b) { return b.id; });
    var allMode = state.bankIds === null;
    var cur = activeBanks().map(function (b) { return b.id; });
    if (id === 'all') {
      if (allMode) {
        pulse($('bankChips').querySelector('.bank-chip.mix'));
        return;
      }
      state.bankIds = null;
    } else if (allMode) {
      state.bankIds = [id];
    } else if (cur.length === 1 && cur[0] === id) {
      pulse($('bankChips').querySelector('.bank-chip.on'));
      return;
    } else {
      var next = cur.indexOf(id) >= 0
        ? cur.filter(function (x) { return x !== id; })
        : cur.concat([id]);
      if (!next.length) next = cur.slice();
      state.bankIds = next.length === allIds.length
        ? null
        : allIds.filter(function (x) { return next.indexOf(x) >= 0; });
    }
    state.chapters = null;
    renderBankChips();
    renderChapterChips();
    updateBrandText();
    refreshTypeChips();
    updateSetupUI();
    saveCfg();
    var pulseId = state.bankIds === null ? 'all' : id;
    var chip = $('bankChips').querySelector('.bank-chip[data-bank="' + pulseId + '"]');
    pulse(chip);
  }

  function findChapterChip(pred) {
    var found = null;
    $$('#chapterChips .chapter-chip').forEach(function (b) { if (!found && pred(b)) found = b; });
    return found;
  }

  function afterChapterChange() {
    syncChapterChips();
    updateSetupUI();
    saveCfg();
  }

  function toggleChapter(key) {
    var bank = singleBank();
    if (!chapterChoosable(bank)) return;
    var keys = chapterList(bank).map(function (c) { return c.key; });
    // 当前是「全部章节」时，点某一章 = 只选这一章；已按章选择时，再点其他章可叠加多选
    var picked = isAllChapters(bank) ? [] : selectedChapterKeys(bank).slice();
    var i = picked.indexOf(key);
    if (i >= 0) picked.splice(i, 1); else picked.push(key);
    picked = keys.filter(function (k) { return picked.indexOf(k) >= 0; });
    // 取消最后一个已选章节时回到「全部章节」，避免出现无法开考的零章节状态
    state.chapters = (!picked.length || picked.length === keys.length) ? null : picked;
    afterChapterChange();
    pulse(findChapterChip(function (b) { return b.dataset.chapter === key; }));
  }

  function chooseAllChapters() {
    var bank = singleBank();
    if (!chapterChoosable(bank)) return;
    var keys = chapterList(bank).map(function (c) { return c.key; });
    var allChip = findChapterChip(function (b) { return b.dataset.all === '1'; });
    if (isAllChapters(bank)) { pulse(allChip); return; }
    state.chapters = null;
    afterChapterChange();
    pulse(allChip);
  }

  function syncChapterChips() {
    var bank = singleBank();
    var box = $('chapterChips');
    if (!box || !chapterChoosable(bank)) return;
    var list = chapterList(bank);
    var allMode = isAllChapters(bank);
    var picked = selectedChapterKeys(bank);
    var counts = chapterCounts(bank);
    var total = 0;
    list.forEach(function (c) { total += counts[c.key] || 0; });
    $$('.chapter-chip', box).forEach(function (btn) {
      var isAll = btn.dataset.all === '1';
      // 「全部章节」模式下只高亮“全部章节”，各章呈未选状态，点某章即切换为只刷该章
      var on = isAll ? allMode : (!allMode && picked.indexOf(btn.dataset.chapter) >= 0);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.querySelector('.cnt').textContent = String(isAll ? total : (counts[btn.dataset.chapter] || 0));
    });
    var hint = $('chapterHint');
    if (hint) {
      hint.textContent = allMode
        ? '全部 ' + list.length + ' 章'
        : '已选 ' + picked.length + ' / ' + list.length + ' 章';
    }
  }

  function renderChapterChips() {
    var field = $('chapterField'), box = $('chapterChips');
    var bank = singleBank();
    if (!chapterChoosable(bank)) {
      field.classList.add('hidden');
      box.textContent = '';
      var hintEl = $('chapterHint');
      if (hintEl) hintEl.textContent = '';
      return;
    }
    field.classList.remove('hidden');
    box.textContent = '';

    function makeChip(label, key, all) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip chapter-chip' + (all ? ' all-chip' : '');
      btn.setAttribute('aria-pressed', 'false');
      if (all) btn.dataset.all = '1'; else btn.dataset.chapter = key;
      var nm = document.createElement('span');
      nm.className = 'ch-name';
      nm.textContent = label;
      var cnt = document.createElement('span');
      cnt.className = 'cnt';
      cnt.textContent = '0';
      btn.append(nm, cnt);
      btn.addEventListener('click', function () {
        if (all) chooseAllChapters(); else toggleChapter(key);
      });
      return btn;
    }

    box.appendChild(makeChip('全部章节', '', true));
    chapterList(bank).forEach(function (c) { box.appendChild(makeChip(c.name, c.key, false)); });
    syncChapterChips();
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
    syncChapterChips();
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

  function updateBrandText() {
    var sub = $('brandSub');
    var banks = bankList();
    if (!banks.length) {
      sub.textContent = '暂无题库，请在 banks/ 目录添加题库文件';
      document.title = 'Exercises';
      return;
    }
    var act = activeBanks();
    var totalQ = act.reduce(function (s, b) { return s + b.questions.length; }, 0);
    if (act.length > 1) {
      var allSel = state.bankIds === null;
      sub.innerHTML = '<b>' + (allSel ? '全部混合' : '多科目混合') + '</b> · ' + act.length + ' 个科目 · 共 ' + totalQ + ' 题';
      document.title = 'Exercises · ' + (allSel ? '全部科目' : act.map(function (b) { return b.name; }).join(' + '));
    } else if (act[0]) {
      sub.innerHTML = '<b>' + esc(act[0].name) + '</b> · 共 ' + act[0].questions.length + ' 题';
      document.title = 'Exercises · ' + act[0].name;
    }
  }

  /* ============================================================
   * 设置页
   * ============================================================ */
  function makeItem(q, bank) {
    var baseOpts = q.options.map(function (o) { return { key: o.key, text: o.text }; });
    return {
      uid: bank.id + '::' + q.id,
      id: q.id,
      chapter: q.chapter || '',
      type: q.type,
      stem: q.stem,
      options: baseOpts,
      baseOptions: baseOpts,
      answer: q.answer,
      baseAnswer: q.answer,
      note: q.note || '',
      bankId: bank.id,
      bankName: bank.name
    };
  }
  function buildPool() {
    var items = [];
    var mixed = multiBankMode();
    activeBanks().forEach(function (b) {
      // 单科目且声明了多个章节时按章节筛选；多科目混合时不筛选章节
      var filter = (!mixed && chapterChoosable(b)) ? selectedChapterKeys(b) : null;
      b.questions.forEach(function (q) {
        if (!state.types[q.type]) return;
        if (filter && filter.indexOf(chapterKey(q)) < 0) return;
        items.push(makeItem(q, b));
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

  /* 把打乱后的选项位置换算成新的正确答案字母 */
  function remapAnswer(order, letters, base, origKeys) {
    var out = [];
    origKeys.forEach(function (k) {
      for (var j = 0; j < base.length; j++) {
        if (base[j].key === k) {
          out.push(letters[order.indexOf(j)]);
          break;
        }
      }
    });
    return out.sort().join('');
  }

  /* 每次开始 / 重练时按「选项随机打乱」设置重新分配选项内容：
     选项始终按 A、B、C、D 顺序展示，开启后各选项文字在 A–D 之间随机换位，
     正确答案随之落到随机字母上，并同步更新 item.answer 用于判分与回顾。 */
  function prepareItemOptions(items) {
    items.forEach(function (item) {
      var base = item.baseOptions || item.options || [];
      var baseAnswer = item.baseAnswer != null ? item.baseAnswer : item.answer;
      var arr = base.map(function (o) { return { key: o.key, text: o.text }; });
      var answer = baseAnswer;
      var optOrder = null;

      if (state.shuffleOptions && item.type !== 'judge' && arr.length > 2) {
        var letters = base.map(function (o) { return o.key; });
        var texts = base.map(function (o) { return o.text; });
        var origKeys = baseAnswer.split('');
        var origSet = origKeys.slice().sort().join('');
        var order, next;
        // 尽量避开与原始排布完全相同（答案字母原位不动）的情况
        for (var tries = 0; tries < 16; tries++) {
          order = texts.map(function (_, i) { return i; });
          shuffle(order);
          next = remapAnswer(order, letters, base, origKeys);
          if (next !== origSet) break;
        }
        arr = order.map(function (src, i) { return { key: letters[i], text: texts[src] }; });
        answer = next;
        optOrder = order.slice();
      }
      item.options = arr;
      item.answer = answer;
      item.optOrder = optOrder;
    });
  }

  var lastAvailKey = '';
  function updateSetupUI() {
    var banks = bankList();
    var avail = $('availHint');
    var startBtn = $('startBtn');

    if (!banks.length) {
      avail.innerHTML = '<span class="micro">暂无题库：请在仓库的 banks/ 目录添加题库文件，并在 index.html 中引入。</span>';
      startBtn.disabled = true;
      lastAvailKey = '';
      return;
    }

    var single = singleBank();
    var chapterMode = !!(single && chapterChoosable(single));
    var chTotal = chapterMode ? chapterList(single).length : 0;
    var picked = chapterMode ? selectedChapterKeys(single) : null;
    var pool = buildPool();
    var n = pool.length;
    var counts = { single: 0, multiple: 0, judge: 0 };
    pool.forEach(function (item) { counts[item.type] = (counts[item.type] || 0) + 1; });
    var lim = state.limit;
    var key = (state.bankIds === null ? 'all' : state.bankIds.join(',')) + '|' + n + '|' + lim + '|' + TYPE_ORDER.map(function (t) { return state.types[t] ? 1 : 0; }).join('') +
      '|' + (chapterMode ? picked.join(',') : '');
    startBtn.disabled = n === 0;

    if (key === lastAvailKey) return;
    lastAvailKey = key;

    var parts = ['<span class="pulse-dot"></span>'];
    if (n === 0) {
      if (chapterMode) parts.push('<span>当前没有符合条件的题目，请至少选择一种有题目的题型或调整章节</span>');
      else parts.push('<span>当前没有符合条件的题目，请至少选择一种有题目的题型</span>');
    } else {
      parts.push('<span>当前可选 <b>' + n + '</b> 题</span>');
      parts.push('<span class="sep">·</span><span>单选 ' + counts.single + '</span>');
      parts.push('<span class="sep">·</span><span>多选 ' + counts.multiple + '</span>');
      parts.push('<span class="sep">·</span><span>判断 ' + counts.judge + '</span>');
      if (chapterMode && picked.length < chTotal) {
        parts.push('<span class="sep">·</span><span>已选 <b>' + picked.length + '</b> / ' + chTotal + ' 章</span>');
      }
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
    var shuffleSw = $('shuffleOpt');
    if (shuffleSw) shuffleSw.setAttribute('aria-checked', state.shuffleOptions ? 'true' : 'false');
    var loopSw = $('wrongLoop');
    if (loopSw) loopSw.setAttribute('aria-checked', state.wrongLoop ? 'true' : 'false');
  }

  /* ============================================================
   * 主观题专区（题库 calculations 字段：计算题 / 综合题 / 简答题 / 案例题；
   * 不参与刷题与正确率统计）
   * ============================================================ */
  function allCalcBanks() {
    return bankList().filter(function (b) { return b.calculations && b.calculations.length; });
  }

  function calcZoneTitle(list) {
    if (list.length === 1) {
      var b = list[0];
      if (b.id === 'tax-law') return '税法计算题';
      var onlyCalc = b.calculations.every(function (c) {
        return c.kind === '计算题' || c.kind === '综合题';
      });
      return b.name + (onlyCalc ? '计算题' : '主观题');
    }
    return '主观题专区';
  }

  function updateCalcEntry() {
    var btn = $('openCalcBtn');
    if (!btn) return;
    var list = allCalcBanks();
    if (!list.length) { btn.classList.add('hidden'); return; }
    var total = list.reduce(function (s, b) { return s + b.calculations.length; }, 0);
    $('calcBtnTitle').textContent = calcZoneTitle(list);
    $('calcBtnCnt').textContent = total + ' 题';
    btn.classList.remove('hidden');
  }

  function fillCalcParagraphs(box, text) {
    box.textContent = '';
    String(text == null ? '' : text).split(/\n+/).forEach(function (line) {
      var t = line.trim();
      if (!t) return;
      var p = document.createElement('p');
      p.textContent = t;
      box.appendChild(p);
    });
  }

  // 主观题专区内当前查看的科目；null 表示停在科目选择页
  var calcBankId = null;
  // 切换方向：1 从右滑入（进入科目 / 向后切换），-1 从左滑入（返回科目选择 / 向前切换），0 不播放
  var calcDir = 0;

  function calcKinds(bank) {
    var counts = {}, order = [];
    bank.calculations.forEach(function (c) {
      var k = c.kind || '计算题';
      if (!counts[k]) { counts[k] = 0; order.push(k); }
      counts[k]++;
    });
    return order.map(function (k) { return k + ' ' + counts[k]; }).join(' · ');
  }

  function calcChapterCount(bank) {
    var map = {};
    bank.calculations.forEach(function (c) { map[c.chapter || ''] = true; });
    return Object.keys(map).length;
  }

  function calcBankById(banks, id) {
    for (var i = 0; i < banks.length; i++) if (banks[i].id === id) return banks[i];
    return null;
  }

  function setCalcBank(id) {
    var banks = allCalcBanks();
    var prevIdx = -1, nextIdx = -1;
    banks.forEach(function (b, i) {
      if (b.id === calcBankId) prevIdx = i;
      if (b.id === id) nextIdx = i;
    });
    if (prevIdx >= 0 && nextIdx >= 0) calcDir = nextIdx >= prevIdx ? 1 : -1;
    else calcDir = 1;
    calcBankId = id;
    renderCalcPage();
    window.scrollTo(0, 0);
  }

  /* 进入 / 切换 / 返回科目时的滑入过渡（配合列表内条目的错峰浮现） */
  function playCalcEnter() {
    var dir = calcDir;
    calcDir = 0;
    if (reduceMotion || !dir) return;
    perfBusy(420);
    var dx = dir > 0 ? 26 : -26;
    var top = document.querySelector('#calcPage .calc-top-text');
    var list = $('calcList');
    [top, list].forEach(function (el, i) {
      if (!el || !el.animate) return;
      el.animate(
        [
          { opacity: 0, transform: 'translate3d(' + dx + 'px, 0, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: 300, delay: i * 45, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)', fill: 'backwards' }
      );
    });
  }

  /* 科目选择页：多科目时先选科目，避免所有科目的题目堆在一页 */
  function renderCalcChooser(box, banks) {
    var total = banks.reduce(function (s, b) { return s + b.calculations.length; }, 0);
    $('calcTitle').textContent = '主观题专区';
    $('calcSub').textContent = '共 ' + total + ' 题（' + banks.map(function (b) {
      return b.name + ' ' + b.calculations.length + ' 题';
    }).join(' · ') + '）· 请选择要查看的科目，不参与刷题与正确率统计';
    setCalcBackLabel('返回刷题设置');

    var grid = document.createElement('div');
    grid.className = 'calc-bank-grid';
    banks.forEach(function (bank, i) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'calc-bank-card sheen';
      card.dataset.bank = bank.id;
      card.style.setProperty('--i', String(i));

      var top = document.createElement('span');
      top.className = 'calc-bank-card-top';
      var name = document.createElement('span');
      name.className = 'calc-bank-name';
      name.textContent = bank.name;
      var arrow = document.createElement('span');
      arrow.className = 'calc-bank-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '→';
      top.append(name, arrow);

      var meta = document.createElement('span');
      meta.className = 'calc-bank-meta';
      meta.textContent = bank.calculations.length + ' 题 · ' + calcChapterCount(bank) + ' 个章节';

      var kinds = document.createElement('span');
      kinds.className = 'calc-bank-kinds';
      kinds.textContent = calcKinds(bank);

      card.append(top, meta, kinds);
      card.addEventListener('click', function () { setCalcBank(bank.id); });
      grid.appendChild(card);
    });
    box.appendChild(grid);
  }

  /* 单个科目的主观题列表：顶部可切换科目，下面按章节分组 */
  function renderCalcBankView(box, bank, banks) {
    var title = calcZoneTitle([bank]);
    $('calcTitle').textContent = title;
    $('calcSub').textContent = '共 ' + bank.calculations.length + ' 题 · ' + calcChapterCount(bank) +
      ' 个章节 · 不参与刷题与正确率统计，点击「查看答案与解析」展开';
    setCalcBackLabel(banks.length > 1 ? '返回科目选择' : '返回刷题设置');

    if (banks.length > 1) {
      var sw = document.createElement('div');
      sw.className = 'calc-switch';
      sw.setAttribute('role', 'group');
      sw.setAttribute('aria-label', '切换科目');
      banks.forEach(function (b) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip calc-switch-chip' + (b.id === bank.id ? ' on' : '');
        chip.dataset.bank = b.id;
        chip.setAttribute('aria-pressed', b.id === bank.id ? 'true' : 'false');
        var nm = document.createElement('span');
        nm.textContent = b.name;
        var cnt = document.createElement('span');
        cnt.className = 'cnt';
        cnt.textContent = String(b.calculations.length);
        chip.append(nm, cnt);
        chip.addEventListener('click', function () {
          if (b.id !== bank.id) setCalcBank(b.id);
        });
        sw.appendChild(chip);
      });
      box.appendChild(sw);
    }

    var chapters = (bank.chapters && bank.chapters.length) ? bank.chapters.slice() : [{ id: '', name: '主观题' }];
    var known = {};
    chapters.forEach(function (c) { known[c.id] = true; });
    bank.calculations.forEach(function (c) {
      if (!known[c.chapter]) {
        known[c.chapter] = true;
        chapters.push({ id: c.chapter, name: c.chapter || '其他' });
      }
    });

    var bankSec = document.createElement('section');
    bankSec.className = 'calc-bank';
    bankSec.dataset.bank = bank.id;

    var chapterIdx = 0;
    chapters.forEach(function (ch) {
      var items = bank.calculations.filter(function (c) { return (c.chapter || '') === ch.id; });
      if (!items.length) return;
      var order = chapterIdx++;

      var group = document.createElement('section');
      group.className = 'calc-group';
      group.style.setProperty('--i', String(Math.min(5, order)));
      var head = document.createElement('h3');
      head.className = 'calc-group-title';
      var hname = document.createElement('span');
      hname.textContent = ch.name;
      var hcnt = document.createElement('span');
      hcnt.className = 'micro';
      hcnt.textContent = items.length + ' 题';
      head.append(hname, hcnt);
      group.appendChild(head);

      items.forEach(function (c, idx) {
        var card = document.createElement('article');
        card.className = 'calc-card';

        var meta = document.createElement('div');
        meta.className = 'calc-meta';
        var kind = document.createElement('span');
        kind.className = 'tag calc-kind';
        kind.textContent = c.kind || '计算题';
        var no = document.createElement('span');
        no.className = 'calc-no';
        no.textContent = '第 ' + (idx + 1) + ' 题';
        meta.append(kind, no);
        card.appendChild(meta);

        var stem = document.createElement('div');
        stem.className = 'calc-stem';
        fillCalcParagraphs(stem, c.stem);
        card.appendChild(stem);

        var details = document.createElement('details');
        details.className = 'calc-ans';
        var summary = document.createElement('summary');
        var sc = document.createElement('span');
        sc.className = 'when-closed';
        sc.textContent = '查看答案与解析';
        var so = document.createElement('span');
        so.className = 'when-open';
        so.textContent = '收起答案与解析';
        summary.append(sc, so);
        details.appendChild(summary);

        var sol = document.createElement('div');
        sol.className = 'calc-solution';
        var st = document.createElement('div');
        st.className = 'calc-solution-title';
        st.textContent = '答案与解析';
        sol.appendChild(st);
        var body = document.createElement('div');
        body.className = 'calc-solution-body';
        fillCalcParagraphs(body, c.solution);
        sol.appendChild(body);
        details.appendChild(sol);
        card.appendChild(details);
        group.appendChild(card);
      });
      bankSec.appendChild(group);
    });
    if (bankSec.children.length) box.appendChild(bankSec);
  }

  function setCalcBackLabel(label) {
    var btn = $('calcBackBtn');
    if (!btn) return;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  }

  function renderCalcPage() {
    var banks = allCalcBanks();
    var box = $('calcList');
    box.textContent = '';

    if (!banks.length) {
      calcDir = 0;
      $('calcTitle').textContent = calcZoneTitle(banks);
      document.title = 'Exercises · 主观题专区';
      $('calcSub').textContent = '';
      var empty = document.createElement('div');
      empty.className = 'glass card empty';
      empty.textContent = '当前题库没有计算题。';
      box.appendChild(empty);
      return;
    }

    var current = banks.length > 1 ? calcBankById(banks, calcBankId) : banks[0];

    if (!current) {
      document.title = 'Exercises · 主观题专区';
      renderCalcChooser(box, banks);
      playCalcEnter();
      return;
    }
    document.title = 'Exercises · ' + calcZoneTitle([current]);
    renderCalcBankView(box, current, banks);
    playCalcEnter();
  }

  // 主观题区内的「返回」：在科目详情里先回到科目选择，再返回刷题设置
  function calcBack() {
    if (allCalcBanks().length > 1 && calcBankId) {
      calcBankId = null;
      calcDir = -1;
      renderCalcPage();
      window.scrollTo(0, 0);
      return;
    }
    calcDir = 0;
    show('setup');
  }

  /* ============================================================
   * 页面切换
   * ============================================================ */
  var currentView = 'setup';
  function show(view, animate) {
    ['setup', 'quiz', 'resultPage', 'calcPage', 'browse'].forEach(function (x) {
      $(x).classList.toggle('hidden', x !== view);
    });
    currentView = view;
    syncFooterHint();
    var el = $(view);
    if (el && animate !== false && !reduceMotion) {
      perfBusy(280);
      if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    if (view === 'calcPage') renderCalcPage();
    if (view === 'browse') renderBrowseView();
    if (view === 'setup') {
      renderBankChips();
      renderChapterChips();
      updateBrandText();
      refreshTypeChips();
      updateCalcEntry();
      updateSetupUI();
      syncResumeUI();
    }
    window.scrollTo(0, 0);
  }

  /* ============================================================
   * 刷题流程
   * ============================================================ */
  function current() { return state.list[state.idx]; }

  /* ============================================================
   * 错题循环
   * 开启后每次答错都会把本题的副本（uid 唯一）随机插入到当前位置之后
   * 仍未作答的题目之间，直到所有原始题目都至少答对一次；
   * 结果页只按每一道原始题目的首次作答统计，答案次数不影响正确率。
   * ============================================================ */
  function reportItems() {
    return (state.loopActive && state.loopBase && state.loopBase.length) ? state.loopBase : state.list;
  }

  function parseOccurrenceUid(uid) {
    var s = String(uid || '');
    var t = s.lastIndexOf('~');
    if (t > 0) {
      var sfx = s.slice(t + 1);
      if (/^\d+$/.test(sfx)) {
        var origin = s.slice(0, t);
        if (origin.indexOf('::') > 0) return { origin: origin, retry: parseInt(sfx, 10) };
      }
    }
    return { origin: s, retry: 0 };
  }

  function loopTotalWrong() {
    var n = 0;
    Object.keys(state.loopWrong).forEach(function (k) { n += state.loopWrong[k] || 0; });
    return n;
  }

  function updateLoopTag() {
    var el = $('qLoopTag');
    if (!el) return;
    var item = current();
    if (!state.loopActive || !item) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    var n = state.loopWrong[item.originUid || item.uid] || 0;
    if (n > 0) {
      el.textContent = '已错 ' + n + ' 次';
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
      el.textContent = '';
    }
  }

  function makeRetryOccurrence(item) {
    var originUid = item.originUid || item.uid;
    state.loopSeq = (state.loopSeq || 0) + 1;
    var clone = {};
    Object.keys(item).forEach(function (k) { clone[k] = item[k]; });
    clone.uid = originUid + '~' + state.loopSeq;
    clone.originUid = originUid;
    // 选项单独拷贝一份，避免与原题共享数组；排布保持上次作答时的映射
    clone.options = item.options.map(function (o) { return { key: o.key, text: o.text }; });
    if (item.baseOptions) {
      clone.baseOptions = item.baseOptions.map(function (o) { return { key: o.key, text: o.text }; });
    }
    if (item.optOrder) clone.optOrder = item.optOrder.slice();
    return clone;
  }

  /* 把错题副本随机插入到 index 之后仍未作答的题目中间；若后面已全部作答则追加到末尾 */
  function insertLoopRetry(item) {
    var clone = makeRetryOccurrence(item);
    var len = state.list.length;
    var spots = [];
    for (var j = state.idx + 1; j <= len; j++) {
      var prevChecked = j > state.idx + 1 ? !!state.checked[state.list[j - 1].uid] : false;
      var nextChecked = j < len ? !!state.checked[state.list[j].uid] : false;
      if (!prevChecked && !nextChecked) spots.push(j);
    }
    if (!spots.length) spots.push(len);
    var pos = spots[Math.floor(Math.random() * spots.length)];
    state.list.splice(pos, 0, clone);
    return pos;
  }

  /* ============================================================
   * 未结算进度暂存：「继续刷题」
   * 只存题目 uid、当前答案与选项排布，恢复时按题库重建题目对象，
   * 因此未结算时返回设置 / 刷新页面都能无缝回到原题、原作答状态。
   * 「开始刷题」「再刷一次」「重练错题」会覆盖为新会话；进入结果页即结算并清除。
   * ============================================================ */
  var SESSION_KEY = 'exercises.session.v1';
  var SESSION_VER = 1;
  var sessionTimer = 0;
  var savedSessionJSON = ''; // localStorage 不可用或被清理时的内存兜底

  function saveSession() {
    if (sessionTimer) { clearTimeout(sessionTimer); sessionTimer = 0; }
    if (currentView !== 'quiz' || !state.list.length) return;
    var entries = state.list.map(function (item) {
      var e = [item.uid, item.answer];
      if (item.optOrder && item.optOrder.length) e.push(item.optOrder.slice());
      return e;
    });
    var raw = {
      v: SESSION_VER,
      savedAt: Date.now(),
      idx: state.idx,
      list: entries,
      answers: state.answers,
      checked: state.checked,
      loop: state.loopActive ? {
        wrong: state.loopWrong,
        mastered: state.loopMastered,
        seq: state.loopSeq
      } : null
    };
    var str;
    try { str = JSON.stringify(raw); } catch (e) { return; }
    savedSessionJSON = str;
    try { localStorage.setItem(SESSION_KEY, str); } catch (e) { /* 忽略：本次会话仍可用内存兜底 */ }
  }

  function scheduleSaveSession() {
    if (currentView !== 'quiz') return;
    if (sessionTimer) clearTimeout(sessionTimer);
    sessionTimer = setTimeout(function () { sessionTimer = 0; saveSession(); }, 240);
  }

  function flushSessionSave() {
    if (sessionTimer) { clearTimeout(sessionTimer); sessionTimer = 0; }
    if (currentView === 'quiz') saveSession();
  }

  function clearSession() {
    if (sessionTimer) { clearTimeout(sessionTimer); sessionTimer = 0; }
    savedSessionJSON = '';
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* 忽略 */ }
  }

  function getResumeRaw() {
    var str = savedSessionJSON;
    if (!str) {
      try { str = localStorage.getItem(SESSION_KEY) || ''; } catch (e) { str = ''; }
    }
    if (!str) return null;
    try {
      var raw = JSON.parse(str);
      if (raw && raw.v === SESSION_VER && Array.isArray(raw.list) && raw.list.length) return raw;
    } catch (e) { /* 损坏则视为无进度 */ }
    return null;
  }

  function resumeSummary(raw) {
    var total = raw.list.length;
    var idx = parseInt(raw.idx, 10);
    if (isNaN(idx) || idx < 0) idx = 0;
    if (idx >= total) idx = total - 1;
    var done = 0;
    if (raw.checked && typeof raw.checked === 'object') {
      Object.keys(raw.checked).forEach(function (k) { if (raw.checked[k]) done++; });
    }
    var names = [];
    raw.list.forEach(function (e) {
      if (!Array.isArray(e) || typeof e[0] !== 'string') return;
      var sep = e[0].indexOf('::');
      if (sep <= 0) return;
      var bank = bankById(e[0].slice(0, sep));
      if (bank && names.indexOf(bank.name) < 0) names.push(bank.name);
    });
    return { total: total, idx: idx, done: done, names: names };
  }

  function restoreSession(raw) {
    if (!raw || raw.v !== SESSION_VER || !Array.isArray(raw.list) || !raw.list.length) return null;
    var list = [];
    for (var i = 0; i < raw.list.length; i++) {
      var e = raw.list[i];
      if (!Array.isArray(e) || typeof e[0] !== 'string' || typeof e[1] !== 'string') return null;
      var uid = e[0];
      var occ = parseOccurrenceUid(uid);
      var sep = occ.origin.indexOf('::');
      if (sep <= 0) return null;
      var bank = bankById(occ.origin.slice(0, sep));
      if (!bank) return null;
      var qid = occ.origin.slice(sep + 2);
      var q = null;
      for (var j = 0; j < bank.questions.length; j++) {
        if (String(bank.questions[j].id) === qid) { q = bank.questions[j]; break; }
      }
      if (!q) return null;

      var item = makeItem(q, bank);
      item.uid = uid;
      item.originUid = occ.origin;
      var order = e[2];
      if (Array.isArray(order) && order.length === item.options.length) {
        var baseOpts = item.baseOptions;
        var used = {};
        var valid = true;
        for (var k = 0; k < order.length; k++) {
          var src = order[k];
          if (typeof src !== 'number' || src < 0 || src >= baseOpts.length || Math.floor(src) !== src || used[src]) {
            valid = false;
            break;
          }
          used[src] = true;
        }
        if (valid) {
          item.options = order.map(function (src, idx) {
            return { key: baseOpts[idx].key, text: baseOpts[src].text };
          });
          item.optOrder = order.slice();
        }
      }

      item.answer = e[1];
      if (item.type === 'judge') {
        if (item.answer !== '正确' && item.answer !== '错误') return null;
      } else {
        var keysStr = item.options.map(function (o) { return o.key; }).join('');
        if (!item.answer || item.answer.split('').some(function (c) { return keysStr.indexOf(c) < 0; })) return null;
      }
      list.push(item);
    }

    var idx = parseInt(raw.idx, 10);
    if (isNaN(idx) || idx < 0) idx = 0;
    if (idx >= list.length) idx = list.length - 1;

    var allowed = {};
    list.forEach(function (it) {
      allowed[it.uid] = it.options.map(function (o) { return o.key; });
    });
    var answers = {};
    if (raw.answers && typeof raw.answers === 'object') {
      Object.keys(raw.answers).forEach(function (uid) {
        if (!allowed[uid] || !Array.isArray(raw.answers[uid])) return;
        var keys = raw.answers[uid].filter(function (k) {
          return typeof k === 'string' && allowed[uid].indexOf(k) >= 0;
        });
        if (keys.length) answers[uid] = keys;
      });
    }
    var checked = {};
    if (raw.checked && typeof raw.checked === 'object') {
      Object.keys(raw.checked).forEach(function (uid) {
        if (allowed[uid] && raw.checked[uid]) checked[uid] = true;
      });
    }

    // 错题循环会话：还原原始题目列表（首次出现且 uid 即 originUid 的实例）、答错次数与掌握状态
    var loopActive = !!(raw.loop && typeof raw.loop === 'object');
    var loopBase = [], loopWrong = {}, loopMastered = {}, loopSeq = 0;
    if (loopActive) {
      var seen = {};
      list.forEach(function (it) {
        var ou = it.originUid;
        if (!seen[ou] && it.uid === ou) { seen[ou] = true; loopBase.push(it); }
      });
      list.forEach(function (it) {
        var ou = it.originUid;
        if (!seen[ou]) { seen[ou] = true; loopBase.push(it); }
      });
      var baseSet = {};
      loopBase.forEach(function (it) { baseSet[it.uid] = true; });
      list.forEach(function (it) {
        var occ2 = parseOccurrenceUid(it.uid);
        if (occ2.retry > loopSeq) loopSeq = occ2.retry;
      });
      if (raw.loop.seq && typeof raw.loop.seq === 'number' && isFinite(raw.loop.seq) && raw.loop.seq > loopSeq) {
        loopSeq = Math.floor(raw.loop.seq);
      }
      if (raw.loop.wrong && typeof raw.loop.wrong === 'object') {
        Object.keys(raw.loop.wrong).forEach(function (oid) {
          var n = raw.loop.wrong[oid];
          if (baseSet[oid] && typeof n === 'number' && isFinite(n) && n > 0) loopWrong[oid] = Math.floor(n);
        });
      }
      if (raw.loop.mastered && typeof raw.loop.mastered === 'object') {
        Object.keys(raw.loop.mastered).forEach(function (oid) {
          if (baseSet[oid] && raw.loop.mastered[oid]) loopMastered[oid] = true;
        });
      }
    }
    return {
      list: list, idx: idx, answers: answers, checked: checked,
      loopActive: loopActive, loopBase: loopBase, loopWrong: loopWrong, loopMastered: loopMastered, loopSeq: loopSeq
    };
  }

  function syncResumeUI() {
    var btn = $('resumeBtn');
    if (!btn) return;
    var raw = getResumeRaw();
    var info = raw ? resumeSummary(raw) : null;
    if (!info) {
      btn.classList.add('hidden');
      $('resumeMeta').textContent = '';
      btn.removeAttribute('aria-label');
      btn.removeAttribute('title');
      return;
    }
    btn.classList.remove('hidden');
    var meta = '第 ' + (info.idx + 1) + ' / ' + info.total + ' 题';
    if (info.done > 0) meta += ' · 已答 ' + info.done + ' 题';
    $('resumeMeta').textContent = meta;
    var label = '继续刷题：' + (info.names.length ? info.names.join('、') + '，' : '') + meta;
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  function resumeQuiz() {
    var raw = getResumeRaw();
    if (!raw) {
      syncResumeUI();
      toast('没有可继续的刷题进度');
      return;
    }
    var restored = restoreSession(raw);
    if (!restored) {
      clearSession();
      syncResumeUI();
      toast('上次刷题进度已失效，已清除');
      return;
    }
    if (seekState) endSeek(false);
    state.list = restored.list;
    state.idx = restored.idx;
    state.answers = restored.answers;
    state.checked = restored.checked;
    state.loopActive = restored.loopActive;
    state.loopBase = restored.loopBase;
    state.loopWrong = restored.loopWrong;
    state.loopMastered = restored.loopMastered;
    state.loopSeq = restored.loopSeq;
    perfBusy(620);
    show('quiz', false);
    renderQuestion(0, true);
  }

  /* 从刷题页返回设置：先保存未结算进度，设置页会出现「继续刷题」入口 */
  function leaveQuiz() {
    flushSessionSave();
    show('setup');
  }

  /* ============================================================
   * 浏览题目（设置页「选择科目」旁入口；直接标注答案，不参与作答与统计）
   * 数据范围：当前所选科目的全部客观题（不受题型、章节、顺序与题量筛选影响）
   * 两种形式：刷题式（单题、进度条可拖动、直接标注正确项与解析）
   *           文档式（连续上下滑动、按科目与章节排版的讲义视图）
   * ============================================================ */
  var browse = {
    mode: 'quiz',
    idx: 0,
    items: [],
    groups: [],
    ordered: true,
    cfg: null, // 浏览页自己的筛选（进入时从刷题设置复制，浏览内改动不影响刷题设置）
    seek: null,
    tipTimer: 0
  };

  var DEFAULT_KBD_HINT = '快捷键：A–E 或 1–5 选择 · Enter 提交 / 下一题 · ← → 切题';
  function syncFooterHint() {
    var el = $('kbdHint');
    if (!el) return;
    if (currentView === 'browse') {
      el.textContent = browse.mode === 'doc'
        ? '上下滑动查看 · 右下角「顶部」快速回顶 · Esc 返回设置'
        : '← → 切换题目 · 进度条可拖动跳题 · Esc 返回设置';
    } else {
      el.textContent = DEFAULT_KBD_HINT;
    }
  }
  var topAnimRaf = 0;
  function setScrollY(y) {
    var top = Math.max(0, y);
    try {
      window.scrollTo({ top: top, left: 0, behavior: 'instant' });
    } catch (e) {
      window.scrollTo(0, top);
    }
  }
  function cancelTopScroll() {
    if (topAnimRaf) { cancelAnimationFrame(topAnimRaf); topAnimRaf = 0; }
  }
  function scrollInstant(y) {
    cancelTopScroll();
    setScrollY(y);
  }
  /* 平滑回顶：时长按滚动距离自适应，easeInOutCubic 缓入缓出；
     用户主动滚动 / 按键 / 切换视图会立即中止并交还滚动控制 */
  function scrollTopSmooth() {
    cancelTopScroll();
    var start = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (start <= 1) return;
    if (reduceMotion) { setScrollY(0); return; }
    var dur = Math.max(320, Math.min(680, 280 + start * 0.12));
    var t0 = 0;
    function step(now) {
      if (!t0) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      setScrollY(start * (1 - e));
      if (p < 1) topAnimRaf = requestAnimationFrame(step);
      else { topAnimRaf = 0; setScrollY(0); }
    }
    topAnimRaf = requestAnimationFrame(step);
  }

  /* ---------- 悬浮「顶部」按钮：文档末尾「回到顶部」进入视口时淡出，离开视口再淡入 ---------- */
  var docFootEl = null;
  var docFootObs = null;
  var docFootFallbackBound = false;
  function setDocTopOut(out) {
    var btn = $('docTopBtn');
    if (btn) btn.classList.toggle('is-out', !!out);
  }
  function syncDocTopByFoot() {
    if (!docFootEl) { setDocTopOut(false); return; }
    var r = docFootEl.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    setDocTopOut(r.top < vh && r.bottom > 0);
  }
  function watchDocFoot(foot) {
    if (docFootObs) { docFootObs.disconnect(); docFootObs = null; }
    docFootEl = foot || null;
    if (!docFootEl) { setDocTopOut(false); return; }
    if (typeof IntersectionObserver === 'function') {
      docFootObs = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].target === docFootEl) setDocTopOut(entries[i].isIntersecting);
        }
      }, { root: null, rootMargin: '0px', threshold: 0 });
      docFootObs.observe(docFootEl);
    } else if (!docFootFallbackBound) {
      docFootFallbackBound = true;
      window.addEventListener('scroll', function () { if (!docFootObs && docFootEl) syncDocTopByFoot(); }, { passive: true });
      window.addEventListener('resize', function () { if (!docFootObs && docFootEl) syncDocTopByFoot(); });
    }
    syncDocTopByFoot();
  }

  /* ---------- 浏览页筛选（与刷题设置同名选项、同一套交互，但状态独立） ---------- */
  function initBrowseCfgFromSetup() {
    browse.cfg = {
      bankIds: state.bankIds === null ? null : state.bankIds.slice(),
      chapters: state.chapters === null ? null : state.chapters.slice(),
      types: { single: !!state.types.single, multiple: !!state.types.multiple, judge: !!state.types.judge },
      order: state.order === 'order' ? 'order' : 'random'
    };
    bNormalizeBankSel();
    var sb = bSingleBank();
    if (!sb || !chapterChoosable(sb)) {
      browse.cfg.chapters = null;
    } else {
      var keys = chapterList(sb).map(function (c) { return c.key; });
      var picked = (browse.cfg.chapters || []).filter(function (k) { return keys.indexOf(k) >= 0; });
      browse.cfg.chapters = (!picked.length || picked.length === keys.length)
        ? null
        : keys.filter(function (k) { return picked.indexOf(k) >= 0; });
    }
  }

  function bActiveBanks() {
    var banks = bankList();
    if (!browse.cfg || browse.cfg.bankIds === null) return banks.slice();
    return banks.filter(function (b) { return browse.cfg.bankIds.indexOf(b.id) >= 0; });
  }
  function bSingleBank() {
    var act = bActiveBanks();
    return act.length === 1 ? act[0] : null;
  }
  function bNormalizeBankSel() {
    if (!browse.cfg) return;
    var banks = bankList();
    if (!banks.length) { browse.cfg.bankIds = null; return; }
    if (browse.cfg.bankIds === null) return;
    if (!Array.isArray(browse.cfg.bankIds)) browse.cfg.bankIds = [];
    var valid = browse.cfg.bankIds.filter(function (id, i, a) {
      return banks.some(function (b) { return b.id === id; }) && a.indexOf(id) === i;
    });
    if (!valid.length) valid = [banks[0].id];
    if (valid.length === banks.length) { browse.cfg.bankIds = null; return; }
    browse.cfg.bankIds = banks.map(function (b) { return b.id; }).filter(function (id) {
      return valid.indexOf(id) >= 0;
    });
  }
  function bSelectedChapterKeys(bank) {
    var keys = chapterList(bank).map(function (c) { return c.key; });
    if (!browse.cfg || browse.cfg.chapters === null) return keys;
    var picked = browse.cfg.chapters.filter(function (k) { return keys.indexOf(k) >= 0; });
    return picked.length ? picked : keys;
  }
  function bIsAllChapters(bank) {
    return !browse.cfg || browse.cfg.chapters === null || bSelectedChapterKeys(bank).length === chapterList(bank).length;
  }
  function bChapterCounts(bank) {
    var counts = {};
    chapterList(bank).forEach(function (c) { counts[c.key] = 0; });
    bank.questions.forEach(function (q) {
      if (!browse.cfg.types[q.type]) return;
      var k = chapterKey(q);
      if (counts[k] !== undefined) counts[k]++;
    });
    return counts;
  }

  function renderBBankChips() {
    var box = $('bBankChips');
    box.textContent = '';
    var banks = bankList();
    bNormalizeBankSel();
    if (!banks.length) {
      $('bBrowseHint').textContent = '';
      return;
    }
    var act = bActiveBanks();
    var allMode = browse.cfg.bankIds === null;
    $('bBrowseHint').textContent = banks.length > 1
      ? (allMode ? '全部 ' + banks.length + ' 个科目 · 可多选' : '已选 ' + act.length + ' / ' + banks.length + ' 个科目 · 可多选')
      : banks.length + ' 个科目';
    if (banks.length > 1) {
      var all = {
        id: 'all', mix: true, name: '全部混合',
        total: banks.reduce(function (n, b) { return n + b.questions.length; }, 0)
      };
      box.appendChild(bankChipEl(all, allMode, selectBBank));
    }
    banks.forEach(function (b) {
      var on = banks.length === 1 ? true : (!allMode && browse.cfg.bankIds.indexOf(b.id) >= 0);
      box.appendChild(bankChipEl({ id: b.id, name: b.name, total: b.questions.length }, on, selectBBank));
    });
  }

  function selectBBank(id) {
    var banks = bankList();
    if (!banks.length || !browse.cfg) return;
    bNormalizeBankSel();
    var allIds = banks.map(function (b) { return b.id; });
    var allMode = browse.cfg.bankIds === null;
    var cur = bActiveBanks().map(function (b) { return b.id; });
    if (id === 'all') {
      if (allMode) {
        pulse($('bBankChips').querySelector('.bank-chip.mix'));
        return;
      }
      browse.cfg.bankIds = null;
    } else if (allMode) {
      browse.cfg.bankIds = [id];
    } else if (cur.length === 1 && cur[0] === id) {
      pulse($('bBankChips').querySelector('.bank-chip.on'));
      return;
    } else {
      var next = cur.indexOf(id) >= 0
        ? cur.filter(function (x) { return x !== id; })
        : cur.concat([id]);
      if (!next.length) next = cur.slice();
      browse.cfg.bankIds = next.length === allIds.length
        ? null
        : allIds.filter(function (x) { return next.indexOf(x) >= 0; });
    }
    browse.cfg.chapters = null;
    bAfterFilterChange();
    var pulseId = browse.cfg.bankIds === null ? 'all' : id;
    pulse($('bBankChips').querySelector('.bank-chip[data-bank="' + pulseId + '"]'));
  }

  function syncBChapterChips() {
    if (!browse.cfg) return;
    var bank = bSingleBank();
    var box = $('bChapterChips');
    if (!box || !chapterChoosable(bank)) return;
    var list = chapterList(bank);
    var allMode = bIsAllChapters(bank);
    var picked = bSelectedChapterKeys(bank);
    var counts = bChapterCounts(bank);
    var total = 0;
    list.forEach(function (c) { total += counts[c.key] || 0; });
    $$('.chapter-chip', box).forEach(function (btn) {
      var isAll = btn.dataset.all === '1';
      var on = isAll ? allMode : (!allMode && picked.indexOf(btn.dataset.chapter) >= 0);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.querySelector('.cnt').textContent = String(isAll ? total : (counts[btn.dataset.chapter] || 0));
    });
    var hint = $('bChapterHint');
    if (hint) {
      hint.textContent = allMode
        ? '全部 ' + list.length + ' 章'
        : '已选 ' + picked.length + ' / ' + list.length + ' 章';
    }
  }

  function renderBChapterChips() {
    var field = $('bChapterField'), box = $('bChapterChips');
    var bank = bSingleBank();
    if (!chapterChoosable(bank)) {
      field.classList.add('hidden');
      box.textContent = '';
      $('bChapterHint').textContent = '';
      return;
    }
    field.classList.remove('hidden');
    box.textContent = '';
    function makeChip(label, key, all) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip chapter-chip' + (all ? ' all-chip' : '');
      btn.setAttribute('aria-pressed', 'false');
      if (all) btn.dataset.all = '1'; else btn.dataset.chapter = key;
      var nm = document.createElement('span');
      nm.className = 'ch-name';
      nm.textContent = label;
      var cnt = document.createElement('span');
      cnt.className = 'cnt';
      cnt.textContent = '0';
      btn.append(nm, cnt);
      btn.addEventListener('click', function () {
        if (all) bChooseAllChapters(); else bToggleChapter(key);
      });
      return btn;
    }
    box.appendChild(makeChip('全部章节', '', true));
    chapterList(bank).forEach(function (c) { box.appendChild(makeChip(c.name, c.key, false)); });
    syncBChapterChips();
  }

  function bToggleChapter(key) {
    var bank = bSingleBank();
    if (!chapterChoosable(bank)) return;
    var keys = chapterList(bank).map(function (c) { return c.key; });
    var picked = bIsAllChapters(bank) ? [] : bSelectedChapterKeys(bank).slice();
    var i = picked.indexOf(key);
    if (i >= 0) picked.splice(i, 1); else picked.push(key);
    picked = keys.filter(function (k) { return picked.indexOf(k) >= 0; });
    browse.cfg.chapters = (!picked.length || picked.length === keys.length) ? null : picked;
    bAfterFilterChange();
    pulse($('bChapterChips').querySelector('.chapter-chip[data-chapter="' + key + '"]'));
  }

  function bChooseAllChapters() {
    var bank = bSingleBank();
    if (!chapterChoosable(bank)) return;
    var allChip = $('bChapterChips').querySelector('.chapter-chip[data-all="1"]');
    if (bIsAllChapters(bank)) { pulse(allChip); return; }
    browse.cfg.chapters = null;
    bAfterFilterChange();
    pulse($('bChapterChips').querySelector('.chapter-chip[data-all="1"]'));
  }

  function buildBTypeChips() {
    var box = $('bTypeChips');
    box.textContent = '';
    TYPE_ORDER.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip type-chip';
      btn.dataset.type = t;
      btn.innerHTML =
        '<span class="tick" aria-hidden="true"><svg viewBox="0 0 12 10" fill="none"><path d="M1.6 5.2l3 3 5.8-6.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span>' + TYPE_LABEL[t] + '</span><span class="cnt">0</span>';
      btn.addEventListener('click', function () {
        if (btn.disabled || !browse.cfg) return;
        browse.cfg.types[t] = !browse.cfg.types[t];
        bAfterFilterChange();
        pulse(btn);
      });
      box.appendChild(btn);
    });
  }

  function refreshBTypeChips() {
    if (!browse.cfg) return;
    var counts = typeCounts(bActiveBanks());
    $$('#bTypeChips .type-chip').forEach(function (btn) {
      var t = btn.dataset.type;
      var c = counts[t] || 0;
      var on = c > 0 && !!browse.cfg.types[t];
      btn.disabled = c === 0;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.querySelector('.cnt').textContent = c;
    });
  }

  function syncBOrderUI() {
    if (!browse.cfg) return;
    var seg = $('bOrderSeg');
    seg.dataset.v = browse.cfg.order;
    $$('button', seg).forEach(function (b) {
      var on = b.dataset.v === browse.cfg.order;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function updateBAvail() {
    if (!browse.cfg) return;
    var avail = $('bAvailHint');
    if (!bankList().length) {
      avail.innerHTML = '<span class="micro">暂无题库：请在仓库的 banks/ 目录添加题库文件，并在 index.html 中引入。</span>';
      return;
    }
    var n = browse.items.length;
    var counts = { single: 0, multiple: 0, judge: 0 };
    browse.items.forEach(function (it) { counts[it.type]++; });
    var parts = ['<span class="pulse-dot"></span>'];
    if (!n) {
      parts.push('<span>当前没有符合条件的题目，请至少选择一种有题目的题型或调整科目 / 章节</span>');
    } else {
      parts.push('<span>当前可浏览 <b>' + n + '</b> 题</span>');
      parts.push('<span class="sep">·</span><span>单选 ' + counts.single + '</span>');
      parts.push('<span class="sep">·</span><span>多选 ' + counts.multiple + '</span>');
      parts.push('<span class="sep">·</span><span>判断 ' + counts.judge + '</span>');
      var bank = bSingleBank();
      if (bank && chapterChoosable(bank)) {
        var picked = bSelectedChapterKeys(bank);
        var chTotal = chapterList(bank).length;
        if (picked.length < chTotal) {
          parts.push('<span class="sep">·</span><span>已选 <b>' + picked.length + '</b> / ' + chTotal + ' 章</span>');
        }
      }
    }
    avail.innerHTML = parts.join('');
    pop(avail);
  }

  function buildBrowseData() {
    var flat = [], groups = [];
    var cfg = browse.cfg;
    if (!cfg) { browse.items = []; browse.groups = []; browse.ordered = true; return; }
    var sb = bSingleBank();
    bActiveBanks().forEach(function (bank) {
      var qs = bank.questions || [];
      if (!qs.length) return;
      var chFilter = (sb && sb.id === bank.id && chapterChoosable(bank)) ? bSelectedChapterKeys(bank) : null;
      var items = [];
      qs.forEach(function (q) {
        if (!cfg.types[q.type]) return;
        if (chFilter && chFilter.indexOf(chapterKey(q)) < 0) return;
        items.push(makeItem(q, bank));
      });
      if (!items.length) return;
      var group = { bank: bank, count: items.length, chapters: [], items: [] };
      var chs = chapterList(bank);
      if (chs.length) {
        var map = {}, order = [];
        chs.forEach(function (c) {
          map[c.key] = { id: c.key, name: c.name, items: [] };
          order.push(c.key);
        });
        items.forEach(function (it) {
          var key = chapterKey(it);
          if (!map[key]) {
            map[key] = { id: key, name: chapterNameOf(bank, key), items: [] };
            order.push(key);
          }
          map[key].items.push(it);
        });
        order.forEach(function (key) {
          if (map[key].items.length) group.chapters.push(map[key]);
        });
      } else {
        group.items = items;
      }
      groups.push(group);
      if (group.chapters.length) {
        group.chapters.forEach(function (ch) { flat = flat.concat(ch.items); });
      } else {
        flat = flat.concat(group.items);
      }
    });
    browse.ordered = cfg.order !== 'random';
    if (!browse.ordered) shuffle(flat);
    browse.items = flat;
    browse.groups = groups;
  }

  function renderBrowseFilters() {
    if (!browse.cfg) return;
    renderBBankChips();
    renderBChapterChips();
    refreshBTypeChips();
    syncBOrderUI();
    updateBAvail();
  }

  function updateBrowseHeader() {
    var banks = bActiveBanks();
    var total = browse.items.length;
    var names = banks.map(function (b) { return b.name; });
    var label = names.length > 2
      ? names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 个科目'
      : names.join('、');
    $('browseTitle').textContent = '浏览题目';
    $('browseSub').textContent = total
      ? (label ? label + ' · ' : '') + '当前筛选 ' + total + ' 题 · 答案直接标注'
      : (label ? label + ' · ' : '') + '当前筛选没有符合条件的题目';
    document.title = 'Exercises · 浏览题目';
  }

  function syncBrowseModeUI() {
    var seg = $('browseModeSeg');
    seg.dataset.v = browse.mode === 'doc' ? 'doc' : 'quiz';
    $$('button', seg).forEach(function (b) {
      var on = b.dataset.mode === browse.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  /* 筛选变化后：重建列表、重绘选项与内容，回到第 1 题与页面顶部 */
  function bAfterFilterChange() {
    if (!browse.cfg) return;
    bNormalizeBankSel();
    var sb = bSingleBank();
    if (!sb || !chapterChoosable(sb)) {
      browse.cfg.chapters = null;
    } else {
      var keys = chapterList(sb).map(function (c) { return c.key; });
      if (browse.cfg.chapters) {
        var picked = browse.cfg.chapters.filter(function (k) { return keys.indexOf(k) >= 0; });
        browse.cfg.chapters = (!picked.length || picked.length === keys.length)
          ? null
          : keys.filter(function (k) { return picked.indexOf(k) >= 0; });
      }
    }
    if (browse.seek) browseEndSeek(false);
    browseHideTip();
    buildBrowseData();
    browse.idx = 0;
    if (currentView !== 'browse') return;
    renderBBankChips();
    renderBChapterChips();
    refreshBTypeChips();
    syncBOrderUI();
    updateBAvail();
    updateBrowseHeader();
    renderBrowseStage();
    scrollInstant(0);
  }

  /* 打开浏览：每次进入时把当前刷题设置复制为浏览筛选（浏览内改动独立生效、不写回刷题设置） */
  function openBrowse() {
    initBrowseCfgFromSetup();
    buildBrowseData();
    browse.idx = 0;
    if (browse.seek) browseEndSeek(false);
    browseHideTip();
    show('browse');
  }

  function renderBrowseStage() {
    var empty = !browse.items.length;
    $('browseEmpty').classList.toggle('hidden', !empty);
    $('browseQuiz').classList.toggle('hidden', empty || browse.mode !== 'quiz');
    $('browseDoc').classList.toggle('hidden', empty || browse.mode !== 'doc');
    $('docTopBtn').classList.toggle('hidden', empty || browse.mode !== 'doc');
    if (empty) { watchDocFoot(null); return; }
    if (browse.mode === 'doc') renderBrowseDoc(browse.idx, false);
    else renderBrowseQuiz(0, false);
  }

  function renderBrowseView() {
    renderBrowseFilters();
    updateBrowseHeader();
    syncBrowseModeUI();
    renderBrowseStage();
  }

  function browseChapterName(bank, item) {
    var key = chapterKey(item);
    if (key === UNCAT) return '其他';
    return chapterNameOf(bank, item.chapter || '');
  }

  function buildBrowseOptions(item) {
    var box = $('bOpts');
    box.textContent = '';
    box.className = 'opts' + (item.type === 'judge' ? ' judge' : '');
    box.dataset.type = item.type;
    var ansKeys = item.type === 'judge' ? [item.answer] : item.answer.split('');
    var frag = document.createDocumentFragment();
    item.options.forEach(function (o, i) {
      var ok = ansKeys.indexOf(o.key) >= 0;
      var el = document.createElement('div');
      el.className = 'opt reveal' + (ok ? ' correct' : '');
      el.style.setProperty('--i', String(i));
      el.dataset.key = o.key;
      var key = document.createElement('span');
      key.className = 'key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = o.key;
      var txt = document.createElement('span');
      txt.className = 'txt';
      txt.textContent = o.text;
      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = ok ? '✓' : '';
      el.append(key, txt, mark);
      if (ok) el.setAttribute('aria-label', o.key + '. ' + o.text + '（正确答案）');
      frag.appendChild(el);
    });
    box.appendChild(frag);
  }

  function renderBrowseQuiz(dir, animate) {
    var items = browse.items;
    var len = items.length;
    if (!len) return;
    if (browse.idx < 0) browse.idx = 0;
    if (browse.idx >= len) browse.idx = len - 1;
    var idx = browse.idx;
    var item = items[idx];

    browseHideTip();
    browseSetAt(idx, len);
    $('bCounter').textContent = (idx + 1) + ' / ' + len;
    var pr = $('bProgress');
    pr.setAttribute('aria-valuenow', String(idx + 1));
    pr.setAttribute('aria-valuemax', String(len));
    pr.setAttribute('aria-valuetext', '第 ' + (idx + 1) + ' 题，共 ' + len + ' 题');

    var tag = $('bTag');
    tag.className = 'tag ' + item.type;
    tag.textContent = TYPE_LABEL[item.type] || item.type;

    var bank = bankById(item.bankId);
    var chTag = $('bChapterTag');
    if (bank && bank.chapters && bank.chapters.length) {
      chTag.textContent = browseChapterName(bank, item);
      chTag.classList.remove('hidden');
    } else {
      chTag.classList.add('hidden');
      chTag.textContent = '';
    }
    var bankTag = $('bBankTag');
    bankTag.textContent = item.bankName;
    bankTag.classList.toggle('hidden', bActiveBanks().length <= 1);
    $('bQid').textContent = '题号 ' + item.id;

    $('bStem').textContent = item.stem;
    buildBrowseOptions(item);

    var ans = $('bAns');
    ans.textContent = '';
    var head = document.createElement('div');
    head.className = 'res-head';
    var ico = document.createElement('span');
    ico.className = 'res-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = '✓';
    var title = document.createElement('span');
    title.className = 'res-title';
    title.textContent = '正确答案';
    var val = document.createElement('span');
    val.className = 'res-ans';
    val.textContent = stdAnswerText(item);
    head.append(ico, title, val);
    ans.appendChild(head);
    if (item.note) {
      var note = document.createElement('div');
      note.className = 'note';
      note.textContent = '解析：' + item.note;
      ans.appendChild(note);
    }

    $('bPrev').disabled = idx === 0;
    $('bNext').disabled = idx === len - 1;

    if (animate && !reduceMotion) {
      perfBusy(420);
      if ($('bCard').animate) {
        $('bCard').animate(
          [
            { opacity: 0.25, transform: 'translateX(' + (dir < 0 ? -26 : 26) + 'px)' },
            { opacity: 1, transform: 'translateX(0)' }
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)' }
        );
      }
      pop($('bCounter'));
    }
  }

  function makeDocQuestion(item, seq, idx, withCtx) {
    var art = document.createElement('article');
    art.className = 'doc-q';
    art.dataset.idx = String(idx);

    var meta = document.createElement('div');
    meta.className = 'doc-q-meta';
    var no = document.createElement('span');
    no.className = 'doc-no';
    no.textContent = '第 ' + (seq + 1) + ' 题';
    var tag = document.createElement('span');
    tag.className = 'tag ' + item.type;
    tag.textContent = TYPE_LABEL[item.type] || item.type;
    meta.append(no, tag);
    if (withCtx) {
      var b = bankById(item.bankId);
      var ctxt = item.bankName + (b && b.chapters && b.chapters.length ? ' · ' + browseChapterName(b, item) : '');
      var ctx = document.createElement('span');
      ctx.className = 'doc-ctx';
      ctx.textContent = ctxt;
      meta.appendChild(ctx);
    }
    var qid = document.createElement('span');
    qid.className = 'doc-qid';
    qid.textContent = '题号 ' + item.id;
    meta.appendChild(qid);
    art.appendChild(meta);

    var stem = document.createElement('p');
    stem.className = 'doc-stem';
    stem.textContent = item.stem;
    art.appendChild(stem);

    var ansKeys = item.type === 'judge' ? [item.answer] : item.answer.split('');
    var opts = document.createElement('div');
    opts.className = 'doc-opts' + (item.type === 'judge' ? ' judge' : '');
    item.options.forEach(function (o) {
      var ok = ansKeys.indexOf(o.key) >= 0;
      var row = document.createElement('div');
      row.className = 'doc-opt' + (ok ? ' correct' : '');
      if (item.type !== 'judge') {
        var k = document.createElement('span');
        k.className = 'k';
        k.textContent = o.key + '.';
        row.appendChild(k);
      }
      var t = document.createElement('span');
      t.className = 't';
      t.textContent = o.text;
      row.appendChild(t);
      var tick = document.createElement('span');
      tick.className = 'tick';
      tick.setAttribute('aria-hidden', 'true');
      tick.textContent = ok ? '✓' : '';
      row.appendChild(tick);
      opts.appendChild(row);
    });
    art.appendChild(opts);

    var ans = document.createElement('div');
    ans.className = 'doc-ans';
    var lab = document.createElement('span');
    lab.className = 'doc-ans-label';
    lab.textContent = '答案';
    var val = document.createElement('span');
    val.className = 'doc-ans-val';
    val.textContent = stdAnswerText(item);
    ans.append(lab, val);
    if (item.note) {
      var nt = document.createElement('span');
      nt.className = 'doc-ans-note';
      nt.textContent = '解析：' + item.note;
      ans.appendChild(nt);
    }
    art.appendChild(ans);
    return art;
  }

  function renderBrowseDoc(targetIdx, scrollToTarget) {
    var box = $('browseDoc');
    box.textContent = '';
    if (!browse.items.length) { watchDocFoot(null); return; }
    var frag = document.createDocumentFragment();
    var seq = 0;

    if (browse.ordered) {
      browse.groups.forEach(function (g) {
        var bankHead = document.createElement('h2');
        bankHead.className = 'doc-bank-title';
        var bn = document.createElement('span');
        bn.textContent = g.bank.name;
        var bc = document.createElement('span');
        bc.className = 'doc-bank-cnt';
        bc.textContent = g.count + ' 题';
        bankHead.append(bn, bc);
        frag.appendChild(bankHead);

        if (g.chapters.length) {
          g.chapters.forEach(function (ch) {
            var chHead = document.createElement('h3');
            chHead.className = 'doc-ch-title';
            var cn = document.createElement('span');
            cn.textContent = ch.name;
            var cc = document.createElement('span');
            cc.className = 'micro';
            cc.textContent = ch.items.length + ' 题';
            chHead.append(cn, cc);
            frag.appendChild(chHead);
            ch.items.forEach(function (it) {
              frag.appendChild(makeDocQuestion(it, seq, seq, false));
              seq++;
            });
          });
        } else {
          g.items.forEach(function (it) {
            frag.appendChild(makeDocQuestion(it, seq, seq, false));
            seq++;
          });
        }
      });
    } else {
      // 随机顺序：不再按章节分组，每题标注所属科目 / 章节
      var randHead = document.createElement('h2');
      randHead.className = 'doc-bank-title';
      var rn = document.createElement('span');
      rn.textContent = '随机顺序';
      var rc = document.createElement('span');
      rc.className = 'doc-bank-cnt';
      rc.textContent = browse.items.length + ' 题';
      randHead.append(rn, rc);
      frag.appendChild(randHead);
      browse.items.forEach(function (it) {
        frag.appendChild(makeDocQuestion(it, seq, seq, true));
        seq++;
      });
    }
    box.appendChild(frag);

    var foot = document.createElement('div');
    foot.className = 'doc-foot';
    var topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'btn btn-ghost';
    topBtn.textContent = '回到顶部';
    topBtn.addEventListener('click', function () { scrollTopSmooth(); });
    foot.appendChild(topBtn);
    box.appendChild(foot);

    if (scrollToTarget) {
      var targetEl = targetIdx > 0 ? box.querySelector('.doc-q[data-idx="' + targetIdx + '"]') : null;
      if (targetEl) {
        var top = targetEl.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
        scrollInstant(top - 16);
      } else {
        scrollInstant(0);
      }
    }
    watchDocFoot(foot);
  }

  function browseVisibleIndex() {
    var nodes = $('browseDoc').querySelectorAll('.doc-q');
    if (!nodes.length) return 0;
    var top = 12;
    var bottom = window.innerHeight || document.documentElement.clientHeight;
    // 当前正在阅读的题目：视口顶部以下仍有明显可见高度（≥24px）的第一道题
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.bottom > top + 24) {
        if (r.top >= bottom) break;
        return parseInt(nodes[i].dataset.idx, 10) || 0;
      }
    }
    return nodes.length - 1;
  }

  function setBrowseMode(mode) {
    if (mode !== 'quiz' && mode !== 'doc') return;
    if (mode === browse.mode) return;
    if (browse.mode === 'doc') browse.idx = browseVisibleIndex();
    if (browse.seek) browseEndSeek(false);
    browseHideTip();
    browse.mode = mode;
    syncBrowseModeUI();
    syncFooterHint();
    if (mode === 'doc') {
      $('browseQuiz').classList.add('hidden');
      if (browse.items.length) {
        $('browseDoc').classList.remove('hidden');
        $('docTopBtn').classList.remove('hidden');
        renderBrowseDoc(browse.idx, true);
      } else {
        $('browseDoc').classList.add('hidden');
        $('docTopBtn').classList.add('hidden');
        watchDocFoot(null);
      }
    } else {
      $('browseDoc').classList.add('hidden');
      $('docTopBtn').classList.add('hidden');
      watchDocFoot(null);
      if (browse.items.length) {
        $('browseQuiz').classList.remove('hidden');
        renderBrowseQuiz(0, false);
        scrollInstant(0);
      } else {
        $('browseQuiz').classList.add('hidden');
      }
    }
  }

  function browseGo(dir) {
    var len = browse.items.length;
    if (len < 2) return;
    var next = browse.idx + dir;
    if (next < 0 || next >= len) return;
    browse.idx = next;
    renderBrowseQuiz(dir, true);
  }

  function leaveBrowse() {
    if (browse.seek) browseEndSeek(false);
    browseHideTip();
    watchDocFoot(null);
    scrollInstant(0);
    show('setup');
  }

  /* 刷题式进度条：点击 / 拖动 / 键盘跳题（与刷题页进度条交互一致） */
  function browseSetAt(idx, len) {
    if (!len) return;
    var pct = ((idx + 1) / len * 100).toFixed(2) + '%';
    $('bBar').style.width = pct;
    $('bProgress').style.setProperty('--p', pct);
  }
  function browseHideTip() {
    if (browse.tipTimer) { clearTimeout(browse.tipTimer); browse.tipTimer = 0; }
    $('bProgress').classList.remove('tip-on');
  }
  function browsePlaceTip(idx, len) {
    var pr = $('bProgress');
    var tip = $('bBarTip');
    tip.textContent = '第 ' + (idx + 1) + ' / ' + len + ' 题';
    var w = pr.clientWidth;
    var half = tip.offsetWidth / 2;
    var x = Math.max(half + 2, Math.min(w - half - 2, w * (idx + 1) / len));
    tip.style.left = x.toFixed(1) + 'px';
  }
  function browseSeekAt(clientX) {
    var r = $('bProgress').getBoundingClientRect();
    var len = browse.items.length;
    var t = r.width > 0 ? (clientX - r.left) / r.width : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.max(0, Math.min(len - 1, Math.ceil(t * len) - 1));
  }
  function browseEndSeek(commit) {
    if (!browse.seek) return;
    var st = browse.seek;
    browse.seek = null;
    var pr = $('bProgress');
    try {
      if (pr.releasePointerCapture && pr.hasPointerCapture && pr.hasPointerCapture(st.pointerId)) pr.releasePointerCapture(st.pointerId);
    } catch (e) { /* 忽略捕获释放失败 */ }
    pr.classList.remove('seeking');
    if (commit && st.idx !== browse.idx) {
      var dir = st.idx > browse.idx ? 1 : -1;
      browse.idx = st.idx;
      renderBrowseQuiz(dir, true);
    } else {
      browseSetAt(browse.idx, browse.items.length);
    }
  }
  function browseFlashTip(idx) {
    browseHideTip();
    browsePlaceTip(idx, browse.items.length);
    $('bProgress').classList.add('tip-on');
    browse.tipTimer = setTimeout(function () {
      browse.tipTimer = 0;
      $('bProgress').classList.remove('tip-on');
    }, 900);
  }
  function bindBrowseSeek() {
    var pr = $('bProgress'), tip = $('bBarTip');

    pr.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (browse.items.length < 2) return;
      e.preventDefault();
      browseHideTip();
      browse.seek = { pointerId: e.pointerId, idx: browse.idx };
      try { pr.setPointerCapture(e.pointerId); } catch (err) { /* 旧浏览器忽略 */ }
      pr.classList.add('seeking');
      browse.seek.idx = browseSeekAt(e.clientX);
      browseSetAt(browse.seek.idx, browse.items.length);
      browsePlaceTip(browse.seek.idx, browse.items.length);
    });
    pr.addEventListener('pointermove', function (e) {
      if (!browse.seek || e.pointerId !== browse.seek.pointerId) return;
      e.preventDefault();
      var idx = browseSeekAt(e.clientX);
      if (idx === browse.seek.idx) return;
      browse.seek.idx = idx;
      browseSetAt(idx, browse.items.length);
      browsePlaceTip(idx, browse.items.length);
      if (!reduceMotion && tip.animate) tip.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    });
    pr.addEventListener('pointerup', function (e) {
      if (!browse.seek || e.pointerId !== browse.seek.pointerId) return;
      browse.seek.idx = browseSeekAt(e.clientX);
      browseEndSeek(true);
    });
    pr.addEventListener('pointercancel', function (e) {
      if (browse.seek && e.pointerId === browse.seek.pointerId) browseEndSeek(false);
    });
    pr.addEventListener('lostpointercapture', function (e) {
      if (browse.seek && e.pointerId === browse.seek.pointerId) browseEndSeek(false);
    });
    pr.addEventListener('keydown', function (e) {
      var len = browse.items.length;
      if (len < 2) return;
      var idx = browse.idx;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') idx -= 1;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') idx += 1;
      else if (e.key === 'Home') idx = 0;
      else if (e.key === 'End') idx = len - 1;
      else if (e.key === 'PageUp') idx -= 5;
      else if (e.key === 'PageDown') idx += 5;
      else return;
      e.preventDefault();
      e.stopPropagation();
      idx = Math.max(0, Math.min(len - 1, idx));
      if (idx !== browse.idx) {
        var dir = idx > browse.idx ? 1 : -1;
        browse.idx = idx;
        renderBrowseQuiz(dir, true);
      }
      browseFlashTip(browse.idx);
    });
  }

  function startQuiz(fixedItems) {
    var items;
    if (fixedItems) {
      items = fixedItems.slice();
    } else {
      items = buildPool();
      if (!items.length) { toast('没有符合条件的题目，请调整科目、章节或题型'); return; }
      if (state.order === 'random') items = shuffle(items);
      var lim = parseInt($('limit').value, 10) || 0;
      if (lim > 0) items = items.slice(0, lim);
    }
    if (!items.length) { toast('没有可练习的题目'); return; }

    if (seekState) endSeek(false);
    prepareItemOptions(items);
    state.list = items;
    state.idx = 0;
    state.answers = {};
    state.checked = {};
    state.loopActive = !!state.wrongLoop;
    state.loopBase = [];
    state.loopWrong = {};
    state.loopMastered = {};
    state.loopSeq = 0;
    if (state.loopActive) {
      items.forEach(function (it) { it.originUid = it.uid; });
      state.loopBase = items.slice();
    }
    perfBusy(620);
    show('quiz', false);
    renderQuestion(1, false);
    saveSession();
  }

  /* 进度条：显示并支持拖动 / 点击 / 方向键快速跳题。
     填充与滑块位置按第 (idx + 1) / 总题数 计算，拖动时先预览目标题号，松手再跳转。 */
  var seekState = null;
  var tipTimer = 0;

  function setProgressAt(idx, len) {
    var pct = ((idx + 1) / len * 100).toFixed(2) + '%';
    $('bar').style.width = pct;
    $('progress').style.setProperty('--p', pct);
  }

  function hideSeekTip() {
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = 0; }
    $('progress').classList.remove('tip-on');
  }

  function placeSeekTip(idx, len) {
    var pr = $('progress');
    var tip = $('barTip');
    tip.textContent = '第 ' + (idx + 1) + ' / ' + len + ' 题';
    var w = pr.clientWidth;
    var half = tip.offsetWidth / 2;
    var x = Math.max(half + 2, Math.min(w - half - 2, w * (idx + 1) / len));
    tip.style.left = x.toFixed(1) + 'px';
  }

  function updateProgress() {
    var len = state.list.length;
    var idx = state.idx;
    if (!seekState) hideSeekTip();
    setProgressAt(idx, len);
    $('counter').textContent = (idx + 1) + ' / ' + len;
    var pr = $('progress');
    pr.setAttribute('aria-valuenow', String(idx + 1));
    pr.setAttribute('aria-valuemax', String(len));
    pr.setAttribute('aria-valuetext', '第 ' + (idx + 1) + ' 题，共 ' + len + ' 题');
  }

  function seekIndexAt(clientX) {
    var r = $('progress').getBoundingClientRect();
    var len = state.list.length;
    var t = r.width > 0 ? (clientX - r.left) / r.width : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.max(0, Math.min(len - 1, Math.ceil(t * len) - 1));
  }

  function seekPreview(idx) {
    var len = state.list.length;
    setProgressAt(idx, len);
    placeSeekTip(idx, len);
  }

  function jumpToIndex(idx) {
    var len = state.list.length;
    if (!len) return;
    idx = Math.max(0, Math.min(len - 1, idx));
    if (idx === state.idx) { updateProgress(); return; }
    var dir = idx > state.idx ? 1 : -1;
    state.idx = idx;
    renderQuestion(dir, true);
  }

  function endSeek(commit) {
    if (!seekState) return;
    var st = seekState;
    seekState = null;
    var pr = $('progress');
    if (pr.releasePointerCapture) {
      try {
        if (pr.hasPointerCapture && pr.hasPointerCapture(st.pointerId)) pr.releasePointerCapture(st.pointerId);
      } catch (e) { /* 忽略捕获释放失败 */ }
    }
    pr.classList.remove('seeking');
    if (commit && st.idx !== state.idx) jumpToIndex(st.idx);
    else updateProgress();
  }

  function flashSeekTip(idx) {
    var pr = $('progress');
    var len = state.list.length;
    hideSeekTip();
    placeSeekTip(idx, len);
    pr.classList.add('tip-on');
    tipTimer = setTimeout(function () {
      tipTimer = 0;
      pr.classList.remove('tip-on');
    }, 900);
  }

  function onProgressKey(e) {
    var len = state.list.length;
    if (len < 2) return;
    var idx = state.idx;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') idx -= 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') idx += 1;
    else if (e.key === 'Home') idx = 0;
    else if (e.key === 'End') idx = len - 1;
    else if (e.key === 'PageUp') idx -= 5;
    else if (e.key === 'PageDown') idx += 5;
    else return;
    e.preventDefault();
    e.stopPropagation();
    idx = Math.max(0, Math.min(len - 1, idx));
    jumpToIndex(idx);
    flashSeekTip(state.idx);
  }

  function bindProgressSeek() {
    var pr = $('progress');
    var tip = $('barTip');

    pr.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (state.list.length < 2) return;
      e.preventDefault();
      hideSeekTip();
      seekState = { pointerId: e.pointerId, idx: state.idx };
      try { pr.setPointerCapture(e.pointerId); } catch (err) { /* 旧浏览器忽略 */ }
      pr.classList.add('seeking');
      seekState.idx = seekIndexAt(e.clientX);
      seekPreview(seekState.idx);
    });

    pr.addEventListener('pointermove', function (e) {
      if (!seekState || e.pointerId !== seekState.pointerId) return;
      e.preventDefault();
      var idx = seekIndexAt(e.clientX);
      if (idx === seekState.idx) return;
      seekState.idx = idx;
      seekPreview(idx);
      if (!reduceMotion && tip.animate) {
        tip.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      }
    });

    pr.addEventListener('pointerup', function (e) {
      if (!seekState || e.pointerId !== seekState.pointerId) return;
      seekState.idx = seekIndexAt(e.clientX);
      endSeek(true);
    });
    pr.addEventListener('pointercancel', function (e) {
      if (seekState && e.pointerId === seekState.pointerId) endSeek(false);
    });
    pr.addEventListener('lostpointercapture', function (e) {
      if (seekState && e.pointerId === seekState.pointerId) endSeek(false);
    });
    pr.addEventListener('keydown', onProgressKey);
  }

  function updateFooter() {
    if (state.loopActive) {
      var base = reportItems();
      var mastered = 0;
      base.forEach(function (it) { if (state.loopMastered[it.uid]) mastered++; });
      $('answeredCount').textContent = '已答对 ' + mastered + ' / ' + base.length + ' 题 · 累计答错 ' + loopTotalWrong() + ' 次';
      return;
    }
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
    // 已提交后主按钮即「下一题 / 查看结果」，隐藏副按钮避免出现两个「下一题」
    $('nextBtn').style.visibility = done ? 'hidden' : '';
  }

  function buildOptions(item) {
    var box = $('opts');
    box.textContent = '';
    box.dataset.type = item.type;
    box.classList.toggle('judge', item.type === 'judge');
    var frag = document.createDocumentFragment();

    item.options.forEach(function (o, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt';
      btn.style.setProperty('--i', String(i));
      btn.dataset.key = o.key;

      var key = document.createElement('span');
      key.className = 'key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = o.key;

      var txt = document.createElement('span');
      txt.className = 'txt';
      txt.textContent = o.text;

      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.setAttribute('aria-hidden', 'true');

      btn.append(key, txt, mark);
      btn.addEventListener('click', function () { pickOption(i); });
      frag.appendChild(btn);
    });
    box.appendChild(frag);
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
      if (el.className !== cls) el.className = cls;
      var pressed = pick ? 'true' : 'false';
      if (el.getAttribute('aria-pressed') !== pressed) el.setAttribute('aria-pressed', pressed);
      var mk = el.querySelector('.mark');
      var markTxt = done ? (isAns ? '✓' : (pick ? '✗' : '')) : '';
      if (mk.textContent !== markTxt) mk.textContent = markTxt;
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
    scheduleSaveSession();
    paintOptions();
    perfBusy(360);

    var el = $('opts').children[i];
    if (el && !reduceMotion && el.animate) {
      el.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.028)' }, { transform: 'scale(1)' }],
        { duration: 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
      );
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

    if (state.loopActive) {
      var loopN = state.loopWrong[item.originUid || item.uid] || 0;
      if (!right) {
        var lr = document.createElement('div');
        lr.className = 'loop-res err';
        lr.textContent = '本题已错 ' + loopN + ' 次 · 已加入错题循环，之后会随机插入后面未答的题目中';
        res.appendChild(lr);
      } else if (loopN > 0) {
        var lrOk = document.createElement('div');
        lrOk.className = 'loop-res ok';
        lrOk.textContent = '本题累计答错 ' + loopN + ' 次后答对';
        res.appendChild(lrOk);
      }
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
    bankTag.classList.toggle('hidden', !multiBankMode());

    $('qId').textContent = '题号 ' + item.id;
    $('stem').textContent = item.stem;
    updateLoopTag();

    buildOptions(item);
    paintOptions();

    var res = $('result');
    res.className = 'result';
    res.innerHTML = '';
    if (state.checked[item.uid]) renderResult(false);

    updatePrimary();
    updateFooter();

    if (animate !== false && !reduceMotion) {
      perfBusy(520);
      if ($('qCard').animate) {
        $('qCard').animate(
          [
            { opacity: 0.25, transform: 'translateX(' + (dir < 0 ? -26 : 26) + 'px)' },
            { opacity: 1, transform: 'translateX(0)' }
          ],
          { duration: 340, easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)' }
        );
      }
      pop($('counter'));
    }
    if (state.idx > 0) window.scrollTo(0, 0);
    scheduleSaveSession();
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
    if (state.loopActive) {
      var originUid = item.originUid || item.uid;
      if (isRight(item)) {
        state.loopMastered[originUid] = true;
      } else {
        state.loopWrong[originUid] = (state.loopWrong[originUid] || 0) + 1;
        insertLoopRetry(item);
        updateProgress(); // 时间线插入错题后总题数变化，进度条与题号计数同步更新
      }
    }
    scheduleSaveSession();
    perfBusy(950);
    paintOptions();
    renderResult(true);
    updateLoopTag();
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
  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  function showResult() {
    clearSession(); // 已结算：清除未完成进度，返回设置后不再出现「继续刷题」
    // 错题循环只影响练习过程：结算按原始题目（首次作答）统计，正确率与未开启时口径一致
    var list = reportItems();
    var done = list.filter(function (i) { return state.checked[i.uid]; });
    var right = done.filter(isRight);
    var wrong = done.filter(function (i) { return !isRight(i); });
    var pct = done.length ? Math.round(right.length / done.length * 100) : 0;

    // 取当前主题的语义色（随浅色 / 深色 / 自定义主题色变化）
    var brand = cssVar('--brand', '#111113');
    var okColor = cssVar('--ok', '#0f9d58');
    var warnColor = cssVar('--warn', '#c2740c');
    var errColor = cssVar('--err', '#dc3d43');
    var neutral = cssVar('--ink-3', '#73737d');
    var ringColor = !done.length ? neutral : (pct >= 85 ? okColor : (pct >= 60 ? brand : (pct >= 40 ? warnColor : errColor)));

    $('resultPage').style.setProperty('--ring', ringColor);
    $('rs1').setAttribute('stop-color', mixHex(ringColor, '#ffffff', 0.32));
    $('rs2').setAttribute('stop-color', ringColor);

    perfBusy(1050);
    show('resultPage', false);

    // 环形进度 + 正确率数字滚动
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

    var sub = '共 ' + list.length + ' 题';
    if (!done.length) sub += ' · 还没有提交答案';
    else {
      sub += ' · 已作答 ' + done.length + ' 题';
      if (list.length - done.length > 0) sub += ' · 未作答 ' + (list.length - done.length) + ' 题';
    }
    $('scoreSub').textContent = sub;

    // 统计卡片（重建以重播入场动画）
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

    // 重练错题
    $('redoWrongBtn').classList.toggle('hidden', wrong.length === 0);
    $('redoWrongLabel').textContent = '重练错题（' + wrong.length + '）';

    renderResultBreakdown(list, done, right);
    renderResultReview(done, right, wrong);
  }

  /* 结果页：按科目 / 章节汇总对错与未答数量 */
  function chapterNameOf(bank, key) {
    if (bank && bank.chapters) {
      for (var i = 0; i < bank.chapters.length; i++) {
        if (bank.chapters[i].id === key) return bank.chapters[i].name;
      }
    }
    if (!key) return (bank && bank.chapters && bank.chapters.length) ? '其他' : '未分章节';
    return key;
  }

  function groupItemsByBank(list) {
    var map = {};
    list.forEach(function (item) {
      if (!map[item.bankId]) map[item.bankId] = { bankId: item.bankId, bankName: item.bankName, items: [] };
      map[item.bankId].items.push(item);
    });
    var order = bankList().map(function (b) { return b.id; });
    return Object.keys(map).map(function (id) { return map[id]; }).sort(function (a, b) {
      var ia = order.indexOf(a.bankId), ib = order.indexOf(b.bankId);
      if (ia < 0) ia = 9999;
      if (ib < 0) ib = 9999;
      return ia - ib;
    });
  }

  function bankById(id) {
    var list = bankList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function renderResultBreakdown(list, done, right) {
    var card = $('breakdownCard');
    var box = $('breakdown');
    box.textContent = '';
    if (!done.length) {
      card.classList.add('hidden');
      $('breakdownCnt').textContent = '';
      return;
    }
    card.classList.remove('hidden');
    $('breakdownCnt').textContent = '已答 ' + done.length + ' / ' + list.length + ' 题';
    var doneMap = {}, rightMap = {};
    done.forEach(function (it) { doneMap[it.uid] = true; });
    right.forEach(function (it) { rightMap[it.uid] = true; });

    var groups = groupItemsByBank(list);
    groups.forEach(function (g, gi) {
      var bank = bankById(g.bankId);
      var chOrder = (bank && bank.chapters ? bank.chapters : []).map(function (c) { return c.id; });
      var chMap = {};
      var chKeys = [];
      var gDone = 0, gRight = 0, gWrong = 0;
      g.items.forEach(function (it) {
        var key = it.chapter || '';
        if (!chMap[key]) {
          chMap[key] = { key: key, total: 0, done: 0, right: 0, wrong: 0 };
          chKeys.push(key);
        }
        var c = chMap[key];
        c.total++;
        if (doneMap[it.uid]) {
          c.done++;
          gDone++;
          if (rightMap[it.uid]) { c.right++; gRight++; } else { c.wrong++; gWrong++; }
        }
      });
      chKeys.sort(function (a, b) {
        var ia = chOrder.indexOf(a), ib = chOrder.indexOf(b);
        if (ia < 0) ia = 9999;
        if (ib < 0) ib = 9999;
        return ia - ib;
      });

      var sub = document.createElement('section');
      sub.className = 'bk-subject';
      sub.dataset.bank = g.bankId;
      sub.style.setProperty('--i', String(Math.min(gi, 8)));

      var head = document.createElement('div');
      head.className = 'bk-head';
      var name = document.createElement('span');
      name.className = 'bk-name';
      name.textContent = g.bankName;
      var meta = document.createElement('span');
      meta.className = 'bk-meta';
      meta.innerHTML = '已答 ' + gDone + ' / ' + g.items.length +
        ' 题 · <b class="ok">对 ' + gRight + '</b> · <b class="err">错 ' + gWrong + '</b>';
      head.append(name, meta);

      var chWrap = document.createElement('div');
      chWrap.className = 'bk-chapters';
      chKeys.forEach(function (key) {
        var c = chMap[key];
        var row = document.createElement('div');
        row.className = 'bk-chapter';
        var cn = document.createElement('span');
        cn.className = 'bk-ch-name';
        cn.textContent = chapterNameOf(bank, key);
        var tags = document.createElement('span');
        tags.className = 'bk-ch-tags';
        var tErr = document.createElement('span');
        tErr.className = 'bk-tag ' + (c.wrong ? 'err' : 'muted');
        tErr.textContent = '错 ' + c.wrong + ' 题';
        var tOk = document.createElement('span');
        tOk.className = 'bk-tag ' + (c.right ? 'ok' : 'muted');
        tOk.textContent = '对 ' + c.right + ' 题';
        tags.append(tErr, tOk);
        var un = c.total - c.done;
        if (un > 0) {
          var tUn = document.createElement('span');
          tUn.className = 'bk-tag muted';
          tUn.textContent = '未答 ' + un + ' 题';
          tags.appendChild(tUn);
        }
        row.append(cn, tags);
        chWrap.appendChild(row);
      });

      sub.append(head, chWrap);
      box.appendChild(sub);
    });
  }

  function makeReviewItem(item, isWrong, idx) {
    var d = document.createElement('div');
    d.className = 'mistake';
    d.style.setProperty('--i', String(Math.min(idx, 10)));

    var q = document.createElement('div');
    q.className = 'q';
    q.appendChild(document.createTextNode(item.id + '．' + item.stem));
    d.appendChild(q);

    var a = document.createElement('div');
    a.className = 'a';
    if (isWrong) {
      var s1 = document.createElement('span');
      s1.appendChild(document.createTextNode('你的答案 '));
      var b1 = document.createElement('b');
      b1.className = 'bad bad-wrong';
      b1.textContent = answerText(item, state.answers[item.uid] || []);
      s1.appendChild(b1);
      a.appendChild(s1);
    }
    var s2 = document.createElement('span');
    s2.appendChild(document.createTextNode('正确答案 '));
    var b2 = document.createElement('b');
    b2.className = 'bad bad-ok';
    b2.textContent = stdAnswerText(item);
    s2.appendChild(b2);
    a.appendChild(s2);
    d.appendChild(a);

    if (item.note) {
      var n = document.createElement('div');
      n.className = 'note';
      n.textContent = '解析：' + item.note;
      d.appendChild(n);
    }
    return d;
  }

  function fillReviewList(listEl, items, isWrong) {
    var frag = document.createDocumentFragment();
    items.forEach(function (item, i) { frag.appendChild(makeReviewItem(item, isWrong, i)); });
    listEl.appendChild(frag);
  }

  function makeReviewGroup(label, cls, items, isWrong, open) {
    var det = document.createElement('details');
    det.className = 'rv-group ' + cls;
    if (open) det.open = true;
    var sum = document.createElement('summary');
    var tag = document.createElement('span');
    tag.className = 'rv-tag ' + (isWrong ? 'err' : 'ok');
    tag.textContent = label;
    var cnt = document.createElement('span');
    cnt.className = 'rv-count';
    cnt.textContent = items.length + ' 题';
    sum.append(tag, cnt);
    var listEl = document.createElement('div');
    listEl.className = 'rv-list';
    det.append(sum, listEl);
    // 折叠的正确题组展开时再渲染，避免一次插入大量节点
    var filled = false;
    var fill = function () {
      if (filled) return;
      filled = true;
      fillReviewList(listEl, items, isWrong);
    };
    if (open) fill();
    else det.addEventListener('toggle', function () { if (det.open) fill(); });
    return det;
  }

  function renderResultReview(done, right, wrong) {
    var box = $('review');
    box.textContent = '';
    $('reviewCnt').textContent = done.length ? '对 ' + right.length + ' · 错 ' + wrong.length : '';

    if (!done.length) {
      var e1 = document.createElement('div');
      e1.className = 'empty';
      e1.textContent = '还没有已提交的题目，先去答几题吧。';
      box.appendChild(e1);
      return;
    }

    var rightMap = {};
    right.forEach(function (it) { rightMap[it.uid] = true; });

    groupItemsByBank(done).forEach(function (g) {
      var gRight = g.items.filter(function (it) { return rightMap[it.uid]; });
      var gWrong = g.items.filter(function (it) { return !rightMap[it.uid]; });
      if (!gRight.length && !gWrong.length) return;

      var sec = document.createElement('section');
      sec.className = 'rv-subject';
      sec.dataset.bank = g.bankId;

      var head = document.createElement('div');
      head.className = 'rv-head';
      var name = document.createElement('span');
      name.className = 'rv-name';
      name.textContent = g.bankName;
      var meta = document.createElement('span');
      meta.className = 'rv-meta';
      meta.textContent = '答对 ' + gRight.length + ' · 答错 ' + gWrong.length;
      head.append(name, meta);
      sec.appendChild(head);

      if (gWrong.length) sec.appendChild(makeReviewGroup('错题', 'rv-wrong', gWrong, true, true));
      // 正确题在作答量不大（≤ 20 题）时默认展开，题量很大时折叠，点击即可查看
      if (gRight.length) sec.appendChild(makeReviewGroup('正确', 'rv-right', gRight, false, g.items.length <= 20));
      box.appendChild(sec);
    });
  }

  /* ============================================================
   * 指针高光（液态玻璃跟随效果）
   * ============================================================ */
  var sheenEl = null, sheenX = 0, sheenY = 0, sheenRaf = 0;
  function flushSheen() {
    sheenRaf = 0;
    if (!sheenEl) return;
    var r = sheenEl.getBoundingClientRect();
    sheenEl.style.setProperty('--sx', (sheenX - r.left).toFixed(1) + 'px');
    sheenEl.style.setProperty('--sy', (sheenY - r.top).toFixed(1) + 'px');
  }
  function bindSheen() {
    document.addEventListener('pointermove', function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest('.sheen') : null;
      if (!el) { sheenEl = null; return; }
      sheenEl = el;
      sheenX = e.clientX;
      sheenY = e.clientY;
      if (!sheenRaf) sheenRaf = requestAnimationFrame(flushSheen);
    }, { passive: true });
    window.addEventListener('blur', function () { sheenEl = null; }, { passive: true });
  }

  /* ============================================================
   * 外观控件事件
   * ============================================================ */
  function bindThemeUI() {
    $('themeToggle').addEventListener('click', toggleTheme);
    $('colorBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleColorPop();
    });
    // 点击弹层内部不关闭；点击外部关闭
    $('colorPop').addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { closeColorPop(); closeFxPop(); });

    // 液态玻璃效果面板
    $('fxBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleFxPop();
    });
    $('fxPop').addEventListener('click', function (e) { e.stopPropagation(); });
    $('fxRange').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      setGlassLevel(isNaN(v) ? GLASS_DEFAULT.level : v);
    });
    $$('.fx-preset').forEach(function (b) {
      b.addEventListener('click', function () {
        var lv = parseInt(b.dataset.level, 10);
        setGlassLevel(isNaN(lv) ? GLASS_DEFAULT.level : lv);
        pulse(b);
      });
    });
    $('fxShine').addEventListener('click', function () { setGlassSwitch('shine', !ui.glass.shine); });
    $('fxFlow').addEventListener('click', function () { setGlassSwitch('flow', !ui.glass.flow); });
    $('fxReset').addEventListener('click', function () {
      ui.glass = { level: GLASS_DEFAULT.level, shine: GLASS_DEFAULT.shine, flow: GLASS_DEFAULT.flow };
      applyGlass();
      syncFxUI();
      saveUI();
      toast('已恢复默认玻璃效果');
    });

    $$('#swatches .sw-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        setAccent(b.dataset.color || '');
        pulse(b);
      });
    });

    $('colorInput').addEventListener('input', function () {
      var v = this.value.toLowerCase();
      setAccent(v, true);
      var hex = $('colorHex');
      if (hex) hex.textContent = v.toUpperCase();
    });
    $('colorInput').addEventListener('change', function () {
      var v = this.value.toLowerCase();
      setAccent(v);
      toast('主题色已设为 ' + v.toUpperCase());
    });

    $('resetColor').addEventListener('click', function () {
      if (!ui.accent) { closeColorPop(); return; }
      setAccent('');
      toast('已恢复黑白配色');
    });

    // 首次未手动选择过主题时，跟随系统深浅色变化
    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onScheme = function (e) {
        if (ui.themeExplicit) return;
        ui.theme = e.matches ? 'dark' : 'light';
        applyUI();
      };
      if (mq.addEventListener) mq.addEventListener('change', onScheme);
      else if (mq.addListener) mq.addListener(onScheme);
    } catch (e) { /* ignore */ }
  }

  /* ============================================================
   * 键盘操作
   * 刷题页：A-D / 1-8 选择，Enter 提交 / 下一题，← → 切题，Esc 返回
   * ============================================================ */
  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (topAnimRaf) cancelTopScroll();

    if (e.key === 'Escape') {
      var cpop = $('colorPop'), fpop = $('fxPop');
      if (cpop && !cpop.classList.contains('hidden')) {
        e.preventDefault();
        closeColorPop();
        $('colorBtn').focus();
        return;
      }
      if (fpop && !fpop.classList.contains('hidden')) {
        e.preventDefault();
        closeFxPop();
        $('fxBtn').focus();
        return;
      }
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
    if (currentView === 'calcPage') {
      if (e.key === 'Escape') { e.preventDefault(); calcBack(); }
      return;
    }
    if (currentView === 'browse') {
      if (e.key === 'Escape') { e.preventDefault(); leaveBrowse(); return; }
      if (browse.mode === 'quiz') {
        if (e.key === 'ArrowRight') { e.preventDefault(); browseGo(1); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); browseGo(-1); return; }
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
    if (e.key === 'Escape') { e.preventDefault(); leaveQuiz(); return; }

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

    // 设置页：错题循环
    $('wrongLoop').addEventListener('click', function () {
      state.wrongLoop = !state.wrongLoop;
      syncSetupControls();
      saveCfg();
      pulse(this);
      toast(state.wrongLoop ? '已开启错题循环' : '已关闭错题循环');
    });

    // 设置页：选项随机打乱
    $('shuffleOpt').addEventListener('click', function () {
      state.shuffleOptions = !state.shuffleOptions;
      syncSetupControls();
      saveCfg();
      pulse(this);
      toast(state.shuffleOptions ? '已开启选项随机打乱' : '已关闭选项随机打乱');
    });

    // 设置页：浏览题目 / 开始 / 主观题专区
    $('browseBtn').addEventListener('click', openBrowse);
    $('browseBackBtn').addEventListener('click', leaveBrowse);
    $$('#browseModeSeg button').forEach(function (b) {
      b.addEventListener('click', function () { setBrowseMode(b.dataset.mode); });
    });
    $$('#bOrderSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!browse.cfg) return;
        if (browse.cfg.order === b.dataset.v) { pulse(b); return; }
        browse.cfg.order = b.dataset.v === 'order' ? 'order' : 'random';
        bAfterFilterChange();
        pulse(b);
      });
    });
    $('bPrev').addEventListener('click', function () { browseGo(-1); });
    $('bNext').addEventListener('click', function () { browseGo(1); });
    $('docTopBtn').addEventListener('click', function () { scrollTopSmooth(); });
    window.addEventListener('wheel', cancelTopScroll, { passive: true });
    window.addEventListener('touchstart', cancelTopScroll, { passive: true });
    window.addEventListener('mousedown', cancelTopScroll, { passive: true });
    bindBrowseSeek();
    $('startBtn').addEventListener('click', function () { startQuiz(null); });
    $('resumeBtn').addEventListener('click', resumeQuiz);
    $('openCalcBtn').addEventListener('click', function () { calcBankId = null; calcDir = 0; show('calcPage'); });

    // 刷题页
    $('exitBtn').addEventListener('click', leaveQuiz);
    $('prevBtn').addEventListener('click', goPrev);
    $('nextBtn').addEventListener('click', goNext);
    $('primaryBtn').addEventListener('click', primaryAction);
    $('finishBtn').addEventListener('click', showResult);
    bindProgressSeek();

    // 主观题专区
    $('calcBackBtn').addEventListener('click', calcBack);
    $('calcBackBottomBtn').addEventListener('click', function () { show('setup'); });

    // 结果页
    $('againBtn').addEventListener('click', function () { startQuiz(null); });
    $('backBtn').addEventListener('click', function () { show('setup'); });
    $('redoWrongBtn').addEventListener('click', function () {
      var wrong = reportItems().filter(function (i) { return state.checked[i.uid] && !isRight(i); });
      if (!wrong.length) { toast('没有需要重练的错题'); return; }
      startQuiz(wrong);
    });

    document.addEventListener('keydown', onKeyDown);
    bindScrollPerf();

    // 刷新 / 关闭 / 切到后台时保存未结算进度
    window.addEventListener('pagehide', flushSessionSave);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushSessionSave();
    });
  }

  function init() {
    loadUI();
    applyUI();
    applyGlass();
    syncFxUI();
    loadCfg();
    buildTypeChips();
    buildBTypeChips();
    renderBankChips();
    renderChapterChips();
    updateBrandText();
    refreshTypeChips();
    updateCalcEntry();
    syncSetupControls();
    updateSetupUI();
    bindEvents();
    bindThemeUI();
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
