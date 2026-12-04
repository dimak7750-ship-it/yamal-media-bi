/* Core SPA shell, state/hash router, formatters, tooltips & drawer — window.YMApp */
(function () {
  'use strict';

  const TABS = ['overview', 'social', 'websites', 'citation', 'tv'];
  const MINUS = '\u2212';
  const INT_FMT = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const THEMES = ['auto', 'light', 'dark'];
  const THEME_LABELS = { auto: '◐ Авто', light: '☀ Светлая', dark: '☾ Тёмная' };
  const MONTH_NAMES_NOM = [
    '', 'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  const tabs = Object.create(null);
  let mountedTab = null;
  let bootstrapped = false;
  let selectedMonth = null;
  let selectedWeek = null;

  const state = {
    tab: 'overview',
    mode: 'month',
    theme: 'auto',
    card: null,
    params: new URLSearchParams()
  };

  const data = {
    months: null,
    weeks: null,
    citation: null,
    websites: null,
    tv: null
  };

  function isValidNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;'
    }[c]));
  }

  function na(v, formatter) {
    if (!isValidNum(v)) return 'н/д';
    return typeof formatter === 'function' ? formatter(v) : String(v);
  }

  function exactNum(v) {
    if (!isValidNum(v)) return 'н/д';
    const r = Math.round(v);
    if (r === 0) return '0';
    return INT_FMT.format(r).replace('-', MINUS);
  }

  function dec(v, digits) {
    if (!isValidNum(v)) return 'н/д';
    const d = digits == null ? 2 : digits;
    const eps = 0.5 * Math.pow(10, -d);
    const zeroed = Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0;
    const fixed = zeroed ? (0).toFixed(d) : v.toFixed(d);
    return fixed.replace('.', ',').replace('-', MINUS);
  }

  function shortNum(v, digits) {
    if (!isValidNum(v)) return 'н/д';
    const abs = Math.abs(v);
    const d = digits == null ? 1 : digits;
    if (abs >= 1e6) return dec(v / 1e6, d) + ' млн';
    if (abs >= 1e4) return dec(v / 1e3, 1) + ' тыс.';
    return exactNum(v);
  }

  function pct(v, digits) {
    if (!isValidNum(v)) return 'н/д';
    const d = digits == null ? 1 : digits;
    return dec(v, d) + '%';
  }

  function deltaPct(v, digits) {
    if (!isValidNum(v)) return 'н/д';
    const d = digits == null ? 1 : digits;
    const eps = 0.5 * Math.pow(10, -d);
    if (Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0) {
      return (0).toFixed(d).replace('.', ',') + '%';
    }
    const sign = v > 0 ? '+' : MINUS;
    return sign + Math.abs(v).toFixed(d).replace('.', ',') + '%';
  }

  function deltaPp(v, digits) {
    if (!isValidNum(v)) return 'н/д';
    const d = digits == null ? 2 : digits;
    const eps = 0.5 * Math.pow(10, -d);
    if (Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0) {
      return (0).toFixed(d).replace('.', ',') + ' п.п.';
    }
    const sign = v > 0 ? '+' : MINUS;
    return sign + Math.abs(v).toFixed(d).replace('.', ',') + ' п.п.';
  }

  function deltaCls(v, digits, invert) {
    if (!isValidNum(v)) return 'na';
    const d = digits == null ? 1 : digits;
    const eps = 0.5 * Math.pow(10, -d);
    if (Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0) return 'flat';
    return (invert ? v < 0 : v > 0) ? 'up' : 'down';
  }

  const fmt = {
    MINUS,
    esc,
    na,
    shortNum,
    exactNum,
    dec,
    pct,
    deltaPct,
    deltaPp,
    deltaCls
  };

  function normalizeName(name) {
    if (name == null) return '';
    const raw = String(name).trim();
    const maps = [data.weeks && data.weeks.aliases, data.months && data.months.aliases];
    for (const map of maps) {
      if (!map) continue;
      if (Object.prototype.hasOwnProperty.call(map, raw)) return map[raw];
      const low = raw.toLowerCase();
      for (const [k, v] of Object.entries(map)) {
        if (k.toLowerCase() === low) return v;
      }
    }
    return raw;
  }

  /* ---------- Tooltip & Toast ---------- */
  const tipEl = () => document.getElementById('tip');

  function showTip(a, b) {
    const tip = tipEl();
    if (!tip) return;
    let evt = a;
    let html = b;
    if (typeof a === 'string') {
      html = a;
      evt = b;
    }
    if (!html) {
      hideTip();
      return;
    }
    tip.innerHTML = html;
    tip.style.display = 'block';
    const cx = evt && typeof evt.clientX === 'number' ? evt.clientX : 24;
    const cy = evt && typeof evt.clientY === 'number' ? evt.clientY : 24;
    const w = tip.offsetWidth || 220;
    const h = tip.offsetHeight || 40;
    const left = Math.max(8, Math.min(cx + 12, window.innerWidth - w - 8));
    const top = Math.max(8, (cy + 14 + h > window.innerHeight - 8) ? cy - h - 10 : cy + 14);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function hideTip() {
    const tip = tipEl();
    if (tip) tip.style.display = 'none';
  }

  function bindTips(rootEl) {
    const root = rootEl || document;
    root.querySelectorAll('[data-tip]').forEach(el => {
      if (el.dataset.tipBound === '1') return;
      el.dataset.tipBound = '1';
      el.addEventListener('mousemove', evt => showTip(evt, el.dataset.tip));
      el.addEventListener('mouseenter', evt => showTip(evt, el.dataset.tip));
      el.addEventListener('mouseleave', hideTip);
    });
  }

  function toast(msg) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.innerHTML = '';
    root.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2400);
  }

  /* ---------- Drawer ---------- */
  function openDrawer(title, subtitle, bodyHtml, opts) {
    const root = document.getElementById('drawerRoot');
    if (!root) return;
    hideTip();
    root.innerHTML =
      '<div class="back" id="drawerBack"></div>' +
      '<aside class="drawer" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<div class="dh">' +
          '<div><h3>' + esc(title) + '</h3>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
          '<button type="button" class="dh-close" id="drawerClose" aria-label="Закрыть">×</button>' +
        '</div>' +
        '<div class="body">' + bodyHtml + '</div>' +
      '</aside>';
    const back = document.getElementById('drawerBack');
    const closeBtn = document.getElementById('drawerClose');
    if (back) back.addEventListener('click', () => closeDrawer());
    if (closeBtn) closeBtn.addEventListener('click', () => closeDrawer());
    bindTips(root);

    if (opts && opts.cardId && state.card !== opts.cardId) {
      state.card = opts.cardId;
      writeHash();
    }
    return root.querySelector('.drawer');
  }

  function closeDrawer(skipHash) {
    const root = document.getElementById('drawerRoot');
    if (root) root.innerHTML = '';
    hideTip();
    if (!skipHash && state.card !== null) {
      state.card = null;
      writeHash();
    }
  }

  /* ---------- Hash Routing ---------- */
  function parseHash(rawHash) {
    const h = (rawHash != null ? rawHash : window.location.hash).replace(/^#/, '').trim();
    const out = {
      tab: 'overview',
      mode: 'month',
      card: null,
      params: new URLSearchParams()
    };
    if (!h) return out;

    // Legacy Monthly Social: #2026-11 or #2026-11&card=...
    const firstAmp = h.indexOf('&');
    const firstPart = firstAmp >= 0 ? h.slice(0, firstAmp) : h;
    if (/^\d{4}-\d{2}$/.test(firstPart)) {
      out.tab = 'social';
      out.mode = 'month';
      out.params.set('m', firstPart);
      if (firstAmp >= 0) {
        const rest = new URLSearchParams(h.slice(firstAmp + 1));
        for (const [k, v] of rest.entries()) {
          if (k === 'card') out.card = v || null;
          else out.params.set(k, v);
        }
      }
      return out;
    }

    const p = new URLSearchParams(h);
    const hasLegacyWeekly = !p.has('tab') && (p.has('per') || p.has('w'));
    if (hasLegacyWeekly) {
      out.tab = 'social';
      out.mode = p.get('per') === 'week' ? 'week' : 'month';
    } else {
      const reqTab = p.get('tab');
      out.tab = TABS.includes(reqTab) ? reqTab : 'overview';
      const reqMode = p.get('mode');
      out.mode = reqMode === 'week' ? 'week' : 'month';
    }

    for (const [k, v] of p.entries()) {
      if (k === 'tab' || k === 'mode') continue;
      if (k === 'card') {
        out.card = v || null;
      } else if (v !== '') {
        out.params.set(k, v);
      }
    }
    return out;
  }

  function writeHash() {
    const p = new URLSearchParams();
    p.set('tab', state.tab);
    p.set('mode', state.mode);
    for (const [k, v] of state.params.entries()) {
      if (k === 'tab' || k === 'mode' || k === 'card' || v === '') continue;
      p.set(k, v);
    }
    if (state.card) p.set('card', state.card);
    const next = '#' + p.toString();
    if (window.location.hash !== next) {
      try {
        history.replaceState(null, '', next);
      } catch (e) {
        window.location.hash = next;
      }
    }
  }

  /* ---------- Theme ---------- */
  function loadTheme() {
    try {
      const t = localStorage.getItem('ym-theme');
      if (THEMES.includes(t)) state.theme = t;
    } catch (e) { /* ignore storage errors */ }
    applyTheme();
  }

  function applyTheme() {
    const root = document.documentElement;
    if (state.theme === 'light' || state.theme === 'dark') {
      root.setAttribute('data-theme', state.theme);
    } else {
      root.removeAttribute('data-theme');
    }
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = THEME_LABELS[state.theme] || THEME_LABELS.auto;
  }

  function cycleTheme() {
    const idx = THEMES.indexOf(state.theme);
    state.theme = THEMES[(idx + 1) % THEMES.length];
    try {
      localStorage.setItem('ym-theme', state.theme);
    } catch (e) { /* ignore */ }
    applyTheme();
  }

  function formatMonthKeyLabel(mk) {
    if (!mk || !/^\d{4}-\d{2}$/.test(mk)) return mk || 'н/д';
    const [y, m] = mk.split('-').map(Number);
    return (MONTH_NAMES_NOM[m] || mk) + ' ' + y;
  }

  function formatIsoRange(startIso, endIso, fallbackLbl) {
    if (startIso && endIso && /^\d{4}-\d{2}-\d{2}$/.test(startIso) && /^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
      const [sy, sm, sd] = startIso.split('-');
      const [ey, em, ed] = endIso.split('-');
      return sd + '.' + sm + '–' + ed + '.' + em + '.' + ey;
    }
    if (endIso && /^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
      const [ey, em, ed] = endIso.split('-');
      return fallbackLbl ? (fallbackLbl + ' (' + ey + ')') : (ed + '.' + em + '.' + ey);
    }
    return fallbackLbl || 'н/д';
  }

  function getMonthOptions() {
    const map = Object.create(null);
    const socMonths = (data.months && data.months.months) || [];
    for (const m of socMonths) {
      if (m && m.month) map[m.month] = m.label || formatMonthKeyLabel(m.month);
    }
    const webByM = (data.websites && data.websites.byMonth) || {};
    for (const mk of Object.keys(webByM)) {
      if (!map[mk]) map[mk] = (webByM[mk] && webByM[mk].label) || formatMonthKeyLabel(mk);
    }
    const citByM = (data.citation && data.citation.byMonth) || {};
    for (const mk of Object.keys(citByM)) {
      if (!map[mk]) map[mk] = (citByM[mk] && citByM[mk].label) || formatMonthKeyLabel(mk);
    }
    return Object.keys(map).sort().reverse().map(key => ({ key, label: map[key] }));
  }

  function getWeekOptions() {
    const map = Object.create(null);
    const socWeeks = (data.weeks && data.weeks.weeks) || [];
    for (const w of socWeeks) {
      if (w && w.end) {
        map[w.end] = formatIsoRange(w.start, w.end, w.sheet);
      }
    }
    const webByW = (data.websites && data.websites.byWeek) || {};
    for (const wk of Object.keys(webByW)) {
      if (!map[wk]) {
        const ws = webByW[wk] && webByW[wk].wordSlice;
        const es = webByW[wk] && webByW[wk].excelSlice;
        map[wk] = (es && es.label) || (ws && ws.label) || formatIsoRange(null, wk);
      }
    }
    const citByW = (data.citation && data.citation.byWeek) || {};
    for (const wk of Object.keys(citByW)) {
      if (!map[wk]) {
        const cw = citByW[wk];
        map[wk] = formatIsoRange(cw && cw.start, wk, cw && cw.label);
      }
    }
    return Object.keys(map).sort().reverse().map(key => ({ key, label: map[key] }));
  }

  function getSelectedMonth() {
    const opts = getMonthOptions();
    if (selectedMonth && opts.some(o => o.key === selectedMonth)) return selectedMonth;
    return opts.length ? opts[0].key : '2026-11';
  }

  function getSelectedWeek() {
    const opts = getWeekOptions();
    if (selectedWeek && opts.some(o => o.key === selectedWeek)) return selectedWeek;
    return opts.length ? opts[0].key : '2026-11-29';
  }

  function getSelectedMonthLabel() {
    const mk = getSelectedMonth();
    const opt = getMonthOptions().find(o => o.key === mk);
    return opt ? opt.label : formatMonthKeyLabel(mk);
  }

  function getSelectedWeekLabel() {
    const wk = getSelectedWeek();
    const opt = getWeekOptions().find(o => o.key === wk);
    return opt ? opt.label : formatIsoRange(null, wk);
  }

  /* ---------- Render & Tab Dispatch ---------- */
  function syncHeader() {
    const nav = document.getElementById('mainNav');
    if (nav) {
      nav.querySelectorAll('button[data-tab]').forEach(btn => {
        const active = btn.dataset.tab === state.tab;
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
    const modeEl = document.getElementById('globalMode');
    if (modeEl) {
      modeEl.querySelectorAll('button[data-mode]').forEach(btn => {
        const active = btn.dataset.mode === state.mode;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    const sel = document.getElementById('globalPeriodSelect');
    if (sel && bootstrapped) {
      const isWeek = state.mode === 'week';
      const opts = isWeek ? getWeekOptions() : getMonthOptions();
      const curVal = isWeek ? getSelectedWeek() : getSelectedMonth();
      const optsHtml = opts.map(o => '<option value="' + esc(o.key) + '">' + esc(o.label) + '</option>').join('');
      if (sel.innerHTML !== optsHtml) {
        sel.innerHTML = optsHtml;
      }
      if (opts.some(o => o.key === curVal)) {
        sel.value = curVal;
      }
      sel.disabled = !opts.length;
    }
  }

  function renderActiveTab() {
    const app = document.getElementById('app');
    if (!app || !bootstrapped) return;
    hideTip();
    syncHeader();

    const handler = tabs[state.tab];
    if (!handler) {
      closeDrawer(true);
      app.innerHTML = '<div class="card stub-panel"><h2>Раздел не найден</h2></div>';
      return;
    }

    if (mountedTab !== state.tab || typeof handler.openCard !== 'function') {
      closeDrawer(true);
    }

    if (mountedTab !== state.tab) {
      app.innerHTML = '';
      if (typeof handler.mount === 'function') {
        handler.mount(app, state, data);
      }
      mountedTab = state.tab;
    }
    if (typeof handler.render === 'function') {
      handler.render(state, data);
    }
    bindTips(app);

    if (window.YMBrief && typeof window.YMBrief.update === 'function') {
      window.YMBrief.update(state, data);
    }

    if (state.card && typeof handler.openCard === 'function') {
      handler.openCard(state.card, state, data);
    } else if (!state.card) {
      const root = document.getElementById('drawerRoot');
      if (root && root.innerHTML) closeDrawer(true);
    }
  }

  function setState(partial) {
    if (!partial || typeof partial !== 'object') return;
    const prevTab = state.tab;

    if (partial.tab && TABS.includes(partial.tab)) {
      state.tab = partial.tab;
    }
    if (partial.mode && (partial.mode === 'month' || partial.mode === 'week')) {
      state.mode = partial.mode;
    }
    if (partial.theme && THEMES.includes(partial.theme)) {
      state.theme = partial.theme;
      try { localStorage.setItem('ym-theme', state.theme); } catch (e) { /* ignore */ }
      applyTheme();
    }
    if (partial.params instanceof URLSearchParams) {
      state.params = new URLSearchParams(partial.params);
    } else if (partial.params && typeof partial.params === 'object') {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(partial.params)) {
        if (v != null && v !== '') p.set(k, String(v));
      }
      state.params = p;
    }
    if (partial.patchParams && typeof partial.patchParams === 'object') {
      for (const [k, v] of Object.entries(partial.patchParams)) {
        if (v == null || v === '') state.params.delete(k);
        else state.params.set(k, String(v));
      }
    }

    if (Object.prototype.hasOwnProperty.call(partial, 'card')) {
      state.card = partial.card || null;
    } else if (state.tab !== prevTab) {
      state.card = null;
      closeDrawer(true);
    }

    const pM = state.params.get('m');
    if (state.mode === 'month' && pM && /^\d{4}-\d{2}$/.test(pM)) {
      selectedMonth = pM;
    }
    const pW = state.params.get('w');
    if (state.mode === 'week' && pW && /^\d{4}-\d{2}-\d{2}$/.test(pW)) {
      selectedWeek = pW;
    }

    writeHash();
    renderActiveTab();
  }

  function registerTab(tabId, handlers) {
    tabs[tabId] = handlers;
    if (bootstrapped && state.tab === tabId) {
      mountedTab = null;
      renderActiveTab();
    }
  }

  function wireShell() {
    const nav = document.getElementById('mainNav');
    if (nav) {
      nav.addEventListener('click', evt => {
        const btn = evt.target.closest('button[data-tab]');
        if (!btn) return;
        const nextTab = btn.dataset.tab;
        if (nextTab && nextTab !== state.tab) {
          setState({ tab: nextTab, card: null });
        }
      });
    }

    const modeEl = document.getElementById('globalMode');
    if (modeEl) {
      modeEl.addEventListener('click', evt => {
        const btn = evt.target.closest('button[data-mode]');
        if (!btn) return;
        const nextMode = btn.dataset.mode;
        if (nextMode && nextMode !== state.mode) {
          if (nextMode === 'month') {
            setState({
              mode: 'month',
              patchParams: { w: null, c: null, per: null, m: getSelectedMonth() },
              card: null
            });
          } else {
            const curM = state.params.get('m') || '';
            setState({
              mode: 'week',
              patchParams: {
                w: getSelectedWeek(),
                m: /^\d{4}-\d{2}$/.test(curM) ? null : (curM || null)
              },
              card: null
            });
          }
        }
      });
    }

    const periodSel = document.getElementById('globalPeriodSelect');
    if (periodSel) {
      periodSel.addEventListener('change', () => {
        const val = periodSel.value;
        if (!val) return;
        if (state.mode === 'month') {
          selectedMonth = val;
          setState({ patchParams: { m: val, w: null, c: null, per: null }, card: null });
        } else {
          selectedWeek = val;
          setState({ patchParams: { w: val, c: null }, card: null });
        }
      });
    }

    const themeBtn = document.getElementById('themeBtn');
    if (themeBtn) themeBtn.addEventListener('click', cycleTheme);

    const linkBtn = document.getElementById('linkBtn');
    if (linkBtn) {
      linkBtn.addEventListener('click', () => {
        writeHash();
        const url = window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            toast('Ссылка скопирована в буфер');
          }).catch(() => {
            toast('Ссылка обновлена в адресной строке');
          });
        } else {
          toast('Ссылка обновлена в адресной строке');
        }
      });
    }

    document.addEventListener('keydown', evt => {
      if (evt.key === 'Escape') {
        if (state.card || document.querySelector('#drawerRoot .drawer')) {
          closeDrawer();
        } else if (window.YMBrief && typeof window.YMBrief.togglePanel === 'function') {
          window.YMBrief.togglePanel(false);
        }
      }
    });

    window.addEventListener('hashchange', () => {
      const parsed = parseHash();
      const tabChanged = parsed.tab !== state.tab;
      state.tab = parsed.tab;
      state.mode = parsed.mode;
      state.card = parsed.card;
      state.params = parsed.params;
      const hm = state.params.get('m');
      if (state.mode === 'month' && hm && /^\d{4}-\d{2}$/.test(hm)) selectedMonth = hm;
      const hw = state.params.get('w');
      if (state.mode === 'week' && hw && /^\d{4}-\d{2}-\d{2}$/.test(hw)) selectedWeek = hw;
      if (tabChanged) mountedTab = null;
      renderActiveTab();
    });
  }

  async function init() {
    loadTheme();
    const parsed = parseHash();
    state.tab = parsed.tab;
    state.mode = parsed.mode;
    state.card = parsed.card;
    state.params = parsed.params;
    wireShell();
    syncHeader();

    try {
      const urls = [
        './data/months.json',
        './data/weeks.json',
        './data/citation.json',
        './data/websites.json',
        './data/tv.json'
      ];
      const results = await Promise.all(urls.map(u =>
        fetch(u, { cache: 'no-cache' }).then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status + ' (' + u + ')');
          return res.json();
        })
      ));
      data.months = results[0];
      data.weeks = results[1];
      data.citation = results[2];
      data.websites = results[3];
      data.tv = results[4];
      bootstrapped = true;
      const hashM = state.params.get('m');
      if (state.mode === 'month' && hashM && /^\d{4}-\d{2}$/.test(hashM)) {
        selectedMonth = hashM;
      } else {
        const mOpts = getMonthOptions();
        selectedMonth = mOpts.length ? mOpts[0].key : '2026-11';
      }
      const hashW = state.params.get('w');
      if (state.mode === 'week' && hashW && /^\d{4}-\d{2}-\d{2}$/.test(hashW)) {
        selectedWeek = hashW;
      } else {
        const wOpts = getWeekOptions();
        selectedWeek = wOpts.length ? wOpts[0].key : '2026-11-29';
      }
      writeHash();
      renderActiveTab();
    } catch (err) {
      const app = document.getElementById('app');
      if (app) {
        app.innerHTML =
          '<div class="card stub-panel">' +
            '<h2>Ошибка загрузки данных</h2>' +
            '<p>' + esc(err && err.message ? err.message : String(err)) + '</p>' +
          '</div>';
      }
    }
  }

  window.YMApp = {
    TABS,
    state,
    data,
    registerTab,
    setState,
    openDrawer,
    closeDrawer,
    normalizeName,
    getSelectedMonth,
    getSelectedWeek,
    getSelectedMonthLabel,
    getSelectedWeekLabel,
    getMonthOptions,
    getWeekOptions,
    fmt,
    showTip,
    hideTip,
    bindTips,
    toast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
