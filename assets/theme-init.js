/*!
 * Exercises · 外观预加载
 * 在样式渲染前读取已保存的「浅色 / 深色」与自定义主题色，避免首屏闪烁。
 * 存储键：exercises.ui.v1  { theme: 'light' | 'dark', accent: '#rrggbb' | null }
 */
(function () {
  'use strict';
  var KEY = 'exercises.ui.v1';
  var WHITE = '#ffffff';
  var INK = '#0b0b0c';

  function lum(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16) / 255;
    var g = parseInt(h.slice(2, 4), 16) / 255;
    var b = parseInt(h.slice(4, 6), 16) / 255;
    function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }
  function inkFor(hex) {
    // 深色 / 高饱和色（蓝、紫、红等）用白字；明亮的黄、橙、绿等用深色字
    return lum(hex) <= 0.3 ? WHITE : INK;
  }

  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    var theme = (saved.theme === 'dark' || saved.theme === 'light')
      ? saved.theme
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (typeof saved.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.accent)) {
      var a = saved.accent.toLowerCase();
      root.style.setProperty('--brand', a);
      root.style.setProperty('--brand-ink', inkFor(a));
      root.style.setProperty('--tint', a);
    }
  } catch (e) { /* 隐私模式或存储损坏时使用默认外观 */ }
})();
