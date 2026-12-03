/* Tab 2 «Соцсети» — Monthly Contour (87 pairs / 28 editorials) + Weekly Contour (90 accounts / 29 editorials)
   Includes 6-sheet Excel export (SheetJS), 12-PNG Canvas + JSZip export, client-side .xlsx preview, and drill-down drawers */
(function () {
  'use strict';

  const MINUS = '\u2212';
  const esc = s => YMApp.fmt.esc(s);
  const normName = s => YMApp.normalizeName(s);
  const pad = n => String(n).padStart(2, '0');

  let containerEl = null;
  let mountedMode = null;
  let lastRenderedMode = null;
  let globalListenersBound = false;
  let readyPromise = null;
  let logoImg = null;
  let ranksRO = null;
  let lastRanksBoxW = 0;

  const isZeroFmt = s => /^0(?:[.,]0+)?(?:%|п\.п\.)?$/.test(String(s).trim().replace(/[\s\u00a0]/g, ''));

  /* ============================================================================
     SHARED HELPERS
     ============================================================================ */
  function loadLogo() {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = (typeof window.YM_LOGO_B64 === 'string' && window.YM_LOGO_B64) ? window.YM_LOGO_B64 : './assets/logo.png';
    });
  }

  function ensureReady() {
    if (!readyPromise) {
      readyPromise = (async () => {
        logoImg = await loadLogo();
        try {
          await Promise.all([
            '800 46px Manrope',
            '700 19px Manrope',
            '600 20px Manrope',
            '500 17px Manrope',
            '600 24px Manrope'
          ].map(f => document.fonts.load(f, 'Ямал-Медиа Ab 0123')));
        } catch (e) { /* ignore font load error */ }
      })();
    }
    return readyPromise;
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ============================================================================
     CONTOUR 1: MONTHLY (87 pairs / 28 editorials, ported 1-to-1 from monthly/index.html)
     ============================================================================ */
  const M_PL = ['ВК', 'ОК', 'ТГ', 'МАКС'];
  const M_PCOL = {
    'ВК': 'var(--s-vk)',
    'ОК': 'var(--s-ok)',
    'ТГ': 'var(--s-tg)',
    'МАКС': 'var(--s-max)'
  };
  const M_BLOCKS = ['Муниципальные', 'Окружные', 'Тематические'];
  const M_SCOPES = ['Весь холдинг', ...M_BLOCKS];
  const M_METRICS = [
    { k: 'views', name: 'Просмотры' },
    { k: 'reach', name: 'Охваты (ВК, ОК)' },
    { k: 'subs', name: 'Подписчики' },
    { k: 'posts', name: 'Посты' },
    { k: 'yield', name: 'Отдача поста (просмотры ÷ посты)' },
    { k: 'er', name: 'ER, % (лайки ÷ подписчики ÷ дни)' }
  ];
  const M_BLOCK1 = { 'Муниципальные': 'муниципальная', 'Окружные': 'окружная', 'Тематические': 'тематическая' };
  const M_BLOCK_GEN = { 'Муниципальные': 'муниципальных', 'Окружные': 'окружных', 'Тематические': 'тематических' };
  const M_CARD_METRICS = [['views', 'Просмотры'], ['posts', 'Посты'], ['yield', 'Отдача'], ['er', 'ER'], ['subs', 'Подписчики']];
  const M_LABEL = { views: 'Просмотры', reach: 'Охваты', posts: 'Посты', yield: 'Отдача поста', er: 'ER', subs: 'Подписчики' };

  const M_ST = {
    mi: 0,
    scope: 'Весь холдинг',
    plat: 'all',
    metric: 'views',
    sortCol: 'cur',
    sortDir: -1,
    bw: 'Муниципальные',
    q: '',
    cardMetric: 'views'
  };

  const lastMonthState = {
    m: null,
    scope: 'Весь холдинг',
    plat: 'all',
    em: 'views',
    bw: 'Муниципальные',
    q: ''
  };

  const nfInt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const mInt = v => {
    if (v == null || !isFinite(v)) return 'н/д';
    const r = Math.round(v);
    return r === 0 ? '0' : nfInt.format(r).replace('-', MINUS);
  };
  const mIntCls = v => (v == null || !isFinite(v)) ? 'na' : (Math.round(v) === 0 ? 'flat' : YMApp.fmt.deltaCls(v, 0));
  const mDec = (v, d = 2) => (v == null || !isFinite(v)) ? 'н/д' : YMApp.fmt.dec(v, d);
  const mShort = v => (v == null || !isFinite(v)) ? 'н/д' : YMApp.fmt.shortNum(v, 1);
  const mSign = (v, fn) => {
    if (v == null || !isFinite(v)) return 'н/д';
    const r = Math.round(v);
    if (fn === mInt) {
      if (r === 0) return '0';
      return (r > 0 ? '+' : MINUS) + nfInt.format(Math.abs(r));
    }
    const s = fn(Math.abs(v));
    if (s === 'н/д') return 'н/д';
    if (isZeroFmt(s)) return s;
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + s;
  };
  const mPct = v => (v == null || !isFinite(v)) ? 'н/д' : YMApp.fmt.deltaPct(v, 1);
  const mCls = v => (v == null || !isFinite(v)) ? 'na' : YMApp.fmt.deltaCls(v, 1);
  const mPctCalc = (a, b) => (a == null || b == null || b === 0) ? null : (a / b - 1) * 100;
  const mMetricFmt = (k, v) => k === 'er' ? ((v == null || !isFinite(v)) ? 'н/д' : mDec(v, 2) + '%') : mInt(v);

  function mCell(m, ed, p) {
    return (m && m.cells) ? (m.cells[ed + '|' + p] || null) : null;
  }

  function mPrevOf(D, i) {
    if (!D || !D.months || i <= 0) return null;
    const [y, mo] = D.months[i].month.split('-').map(Number);
    const pm = mo === 1 ? `${y - 1}-12` : `${y}-${pad(mo - 1)}`;
    return D.months[i - 1].month === pm ? D.months[i - 1] : null;
  }

  function mEdsOf(D, scope) {
    return (D && D.editorials ? D.editorials : []).filter(e => scope === 'Весь холдинг' || e.block === scope);
  }

  function mPlatsOf(e, plat) {
    return (e && e.platforms ? e.platforms : []).filter(p => plat === 'all' || p === plat);
  }

  function mAgg(m, pairs, k) {
    if (!m) return null;
    let a = 0;
    let b = 0;
    let n = 0;
    for (const [ed, p] of pairs) {
      const c = mCell(m, ed, p);
      if (!c) continue;
      if (k === 'yield') {
        if (c.views != null && c.posts) { a += c.views; b += c.posts; n++; }
      } else if (k === 'er') {
        if (c.likes != null && c.subs) { a += c.likes; b += c.subs; n++; }
      } else if (c[k] != null) {
        a += c[k];
        n++;
      }
    }
    if (!n) return null;
    if (k === 'yield') return a / b;
    if (k === 'er') return a / b / m.days * 100;
    return a;
  }

  function mPairsOf(D, scope, plat) {
    const out = [];
    for (const e of mEdsOf(D, scope)) {
      for (const p of mPlatsOf(e, plat)) out.push([e.name, p]);
    }
    return out;
  }

  const M_NEED = k => k === 'yield' ? ['views', 'posts'] : k === 'er' ? ['likes', 'subs'] : [k];

  function mHas(m, ed, p, k) {
    const c = mCell(m, ed, p);
    return !!c && M_NEED(k).every(x => c[x] != null) && (k !== 'yield' || c.posts > 0) && (k !== 'er' || c.subs > 0);
  }

  function mCmp(m, pm, pairs, k) {
    const cur = mAgg(m, pairs, k);
    if (!pm) return { cur, prev: null, diff: null, pct: null, partial: false, note: '' };
    const now = pairs.filter(([ed, p]) => mHas(m, ed, p, k));
    const both = now.filter(([ed, p]) => mHas(pm, ed, p, k));
    const prevAll = pairs.filter(([ed, p]) => mHas(pm, ed, p, k));
    if (!both.length) {
      return { cur, prev: mAgg(pm, pairs, k), diff: null, pct: null, partial: false, note: '' };
    }
    const a = mAgg(m, both, k);
    const b = mAgg(pm, both, k);
    const partial = both.length < now.length || both.length < prevAll.length;
    return {
      cur,
      prev: b,
      curL: a,
      diff: (a != null && b != null) ? a - b : null,
      pct: k === 'er' ? null : mPctCalc(a, b),
      partial,
      note: partial ? `рост посчитан по ${both.length} из ${Math.max(now.length, prevAll.length)} площадок-ресурсов, где цифра есть в обоих месяцах` : ''
    };
  }

  function mCovered(m, pairs, k) {
    const need = M_NEED(k);
    const ps = new Set();
    for (const [ed, p] of pairs) {
      const c = mCell(m, ed, p);
      if (c && need.every(x => c[x] != null) && (k !== 'yield' || c.posts > 0) && (k !== 'er' || c.subs > 0)) ps.add(p);
    }
    return M_PL.filter(p => ps.has(p));
  }

  const mNameBtn = n => `<button type="button" class="soc-nmb" data-name="${esc(n)}">${esc(n)}</button>`;

  function mBindNames(root) {
    if (!root) return;
    root.querySelectorAll('.soc-nmb').forEach(b => {
      b.onclick = () => {
        YMApp.hideTip();
        openMonthlyCard(b.dataset.name);
      };
    });
  }

  function buildMonthShell(D) {
    if (ranksRO) {
      ranksRO.disconnect();
      ranksRO = null;
    }
    mountedMode = 'month';
    containerEl.innerHTML =
      '<div class="soc-root soc-month" data-mode="month">' +
        '<div class="soc-toolbar">' +
          '<button type="button" class="soc-btn step" id="socPrevM" title="Предыдущий месяц">‹</button>' +
          '<select id="socMonth" class="soc-select" aria-label="Месяц"></select>' +
          '<button type="button" class="soc-btn step" id="socNextM" title="Следующий месяц">›</button>' +
          '<input id="socQ" class="soc-search" type="search" placeholder="Найти редакцию" list="socEdNames" autocomplete="off" aria-label="Найти редакцию">' +
          '<datalist id="socEdNames"></datalist>' +
        '</div>' +
        '<div class="soc-meta" id="socMMeta"></div>' +
        '<section class="soc-card">' +
          '<div class="soc-controls" style="justify-content:space-between;margin-bottom:10px">' +
            '<h2 style="margin:0">1. Сводка</h2>' +
            '<div class="soc-seg" id="socScope"></div>' +
          '</div>' +
          '<div class="soc-tiles" id="socMTiles"></div>' +
          '<div class="soc-hint" id="socMTilesHint"></div>' +
        '</section>' +
        '<section class="soc-card">' +
          '<h2>2. Площадки</h2>' +
          '<div class="soc-row2">' +
            '<div>' +
              '<div class="soc-legend" id="socPLegend"></div>' +
              '<div id="socShares"></div>' +
            '</div>' +
            '<div>' +
              '<div class="soc-small" style="margin-bottom:4px">Просмотры по месяцам</div>' +
              '<div class="soc-svg-wrap" id="socTrend"></div>' +
            '</div>' +
          '</div>' +
          '<div class="soc-tbl-wrap"><table class="soc-table" id="socPTable"></table></div>' +
        '</section>' +
        '<section class="soc-card">' +
          '<div class="soc-controls" style="justify-content:space-between;margin-bottom:10px">' +
            '<h2 style="margin:0">3. Редакции</h2>' +
            '<div class="soc-controls">' +
              '<div class="soc-seg" id="socTPlat"></div>' +
              '<select id="socTMetric" class="soc-select" aria-label="Показатель таблицы редакций"></select>' +
            '</div>' +
          '</div>' +
          '<div class="soc-tbl-wrap"><table class="soc-table" id="socETable"></table></div>' +
          '<div class="soc-hint">Колонка прошлого месяца и рост — по площадкам, где цифра есть в обоих месяцах; ✱ — сравнение неполное (наведите, чтобы увидеть почему). Клик по заголовку — сортировка. Муниципальные ранжируются вместе (№), окружные и тематические — отдельными блоками.</div>' +
        '</section>' +
        '<section class="soc-card">' +
          '<div class="soc-controls" style="justify-content:space-between;margin-bottom:10px">' +
            '<h2 style="margin:0">4. Лучшие и худшие по просмотрам</h2>' +
            '<div class="soc-seg" id="socBwScope"></div>' +
          '</div>' +
          '<div class="soc-row2">' +
            '<div><div class="soc-small">Лучшие</div><ol class="soc-list" id="socBest"></ol></div>' +
            '<div><div class="soc-small">Худшие</div><ol class="soc-list" id="socWorst"></ol></div>' +
          '</div>' +
          '<div class="soc-tbl-wrap" style="margin-top:10px"><table class="soc-table" id="socBwTable"></table></div>' +
          '<div class="soc-hint" id="socBwHint"></div>' +
        '</section>' +
      '</div>';

    const sel = containerEl.querySelector('#socMonth');
    sel.innerHTML = D.months.map((m, i) => `<option value="${i}">${esc(m.label)}</option>`).join('');
    sel.onchange = () => {
      const m = D.months[+sel.value];
      if (m) YMApp.setState({ patchParams: { m: m.month } });
    };

    containerEl.querySelector('#socPrevM').onclick = () => {
      if (M_ST.mi > 0) {
        const m = D.months[M_ST.mi - 1];
        YMApp.setState({ patchParams: { m: m.month } });
      }
    };
    containerEl.querySelector('#socNextM').onclick = () => {
      if (M_ST.mi < D.months.length - 1) {
        const m = D.months[M_ST.mi + 1];
        YMApp.setState({ patchParams: { m: m.month } });
      }
    };

    const edList = containerEl.querySelector('#socEdNames');
    edList.innerHTML = D.editorials.map(e => e.name).sort((a, b) => a.localeCompare(b, 'ru'))
      .map(n => `<option value="${esc(n)}">`).join('');

    const qInput = containerEl.querySelector('#socQ');
    const findMonthlyMatch = raw => {
      const n = normName(raw).toLowerCase();
      if (!n) return null;
      return D.editorials.find(e => e.name.toLowerCase() === n) ||
        D.editorials.find(e => e.name.toLowerCase().includes(n)) || null;
    };

    qInput.addEventListener('input', () => {
      const val = qInput.value.trim();
      M_ST.q = val.toLowerCase();
      lastMonthState.q = val;
      YMApp.setState({ patchParams: { q: val || null } });
      const n = normName(val).toLowerCase();
      const ex = n ? D.editorials.find(e => e.name.toLowerCase() === n) : null;
      if (ex) openMonthlyCard(ex.name);
    });
    const openOnEnterOrChange = () => {
      const hit = findMonthlyMatch(qInput.value);
      if (hit && YMApp.state.card !== hit.name) openMonthlyCard(hit.name);
    };
    qInput.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        openOnEnterOrChange();
      }
    });
    qInput.addEventListener('change', openOnEnterOrChange);

    const buildSeg = (id, opts, getKey, patchFn) => {
      const el = containerEl.querySelector('#' + id);
      el.innerHTML = opts.map(o => `<button type="button" data-v="${esc(o[0])}">${esc(o[1])}</button>`).join('');
      el.onclick = e => {
        const b = e.target.closest('button');
        if (!b || b.dataset.v === getKey()) return;
        YMApp.setState({ patchParams: patchFn(b.dataset.v) });
      };
    };

    buildSeg('socScope', M_SCOPES.map(s => [s, s]), () => M_ST.scope, v => ({ scope: v === 'Весь холдинг' ? null : v }));
    buildSeg('socTPlat', [['all', 'Все'], ...M_PL.map(p => [p, p])], () => M_ST.plat, v => ({ plat: v === 'all' ? null : v }));
    buildSeg('socBwScope', M_BLOCKS.map(s => [s, s]), () => M_ST.bw, v => ({ bw: v === 'Муниципальные' ? null : v }));

    const ms = containerEl.querySelector('#socTMetric');
    ms.innerHTML = M_METRICS.map(x => `<option value="${x.k}">${esc(x.name)}</option>`).join('');
    ms.onchange = () => {
      YMApp.setState({ patchParams: { em: ms.value === 'views' ? null : ms.value } });
    };
  }

  function renderMonthlyTiles(D, m, pm) {
    const pairs = mPairsOf(D, M_ST.scope, 'all');
    const pp = pm ? mPrevOf(D, M_ST.mi - 1) : null;
    const gr = mCmp(m, pm, pairs, 'subs').diff;
    const grPrev = pm ? mCmp(pm, pp, pairs, 'subs').diff : null;
    const T = [
      { k: 'views', n: 'Просмотры' },
      { k: 'reach', n: 'Охваты ВК + ОК' },
      { k: 'subs', n: 'Подписчики' },
      { k: 'growth', n: 'Прирост подписчиков' },
      { k: 'posts', n: 'Посты' },
      { k: 'yield', n: 'Отдача поста' },
      { k: 'er', n: 'ER' }
    ];
    const html = T.map(t => {
      if (t.k === 'growth') {
        const tip = `${t.n} (${M_ST.scope}): ${mSign(gr, mInt)}` + (grPrev != null ? `<br>Прошлый месяц: ${mSign(grPrev, mInt)}` : '');
        return `<div class="soc-tile" data-tip="${esc(tip)}">` +
          `<div class="soc-tile-k">${t.n}</div>` +
          `<div class="soc-tile-v">${mSign(gr, mInt)}</div>` +
          `<div class="soc-tile-d na">прошлый месяц: ${grPrev == null ? 'н/д' : mSign(grPrev, mInt)}</div>` +
        `</div>`;
      }
      const c = mCmp(m, pm, pairs, t.k);
      const cur = c.cur;
      const cov = mCovered(m, pairs, t.k);
      const subs = [];
      if (['posts', 'yield', 'er'].includes(t.k) && cov.length && cov.length < 4) subs.push('есть только: ' + cov.join(', '));
      if (c.partial) subs.push('✱ ' + c.note);
      const sub = subs.join('<br>');
      const v = t.k === 'er' ? mMetricFmt('er', cur) : t.k === 'yield' ? mInt(cur) : mShort(cur);
      const d = t.k === 'er' ? (c.diff != null ? YMApp.fmt.deltaPp(c.diff, 2) : 'н/д') : mPct(c.pct);
      const dc = t.k === 'er' ? YMApp.fmt.deltaCls(c.diff, 2) : mCls(c.pct);
      const abs = (t.k !== 'er' && t.k !== 'yield' && c.diff != null) ? ` · ${mSign(c.diff, mInt)}` : '';
      const exactVal = t.k === 'er' ? mMetricFmt('er', cur) : mInt(cur);
      const tip = `${t.n} (${M_ST.scope}): <b>${exactVal}</b>` +
        (pm && c.prev != null ? `<br>База сравнения (${pm.label.toLowerCase()}): ${t.k === 'er' ? mMetricFmt('er', c.prev) : mInt(c.prev)}` : '') +
        (c.partial ? `<br>✱ ${c.note}` : '');
      return `<div class="soc-tile" data-tip="${esc(tip)}">` +
        `<div class="soc-tile-k">${t.n}</div>` +
        `<div class="soc-tile-v">${v}</div>` +
        `<div class="soc-tile-d ${dc}">${d}${abs}${c.partial ? ' ✱' : ''}</div>` +
        (sub ? `<div class="soc-tile-n">${sub}</div>` : '') +
      `</div>`;
    }).join('');
    containerEl.querySelector('#socMTiles').innerHTML = html;
    containerEl.querySelector('#socMTilesHint').textContent = pm
      ? 'Суммы — по всем ресурсам, где есть цифра в месяце, без выравнивания периметра. ' + (M_ST.scope === 'Весь холдинг' ? 'Холдинг = муниципальные + окружные + тематические.' : '')
      : 'Прошлого месяца нет в данных — рост не считается.';
  }

  function renderMonthlyTrend(D) {
    const ms = D.months.slice(Math.max(0, M_ST.mi - 5), M_ST.mi + 1);
    const data = ms.map(m => ({ m, v: M_PL.map(p => mAgg(m, mPairsOf(D, M_ST.scope, p), 'views')) }));
    const max = Math.max(1, ...data.flatMap(d => d.v.map(x => x || 0)));
    const W = 520, H = 210, pl = 44, pb = 24, pt = 8;
    const gw = (W - pl - 8) / ms.length;
    const bw = Math.min(26, (gw - 16) / 4 - 2);
    const y = v => pt + (H - pt - pb) * (1 - v / max);
    const ticks = [0, max / 2, max];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Просмотры по месяцам и площадкам" data-chart="bars">`;
    for (const tv of ticks) {
      s += `<line x1="${pl}" x2="${W - 4}" y1="${y(tv)}" y2="${y(tv)}" stroke="var(--line)" stroke-width="1"/>` +
        `<text x="${pl - 6}" y="${y(tv) + 4}" text-anchor="end">${mShort(tv).replace(' тыс.', 'т').replace(' млн', 'м')}</text>`;
    }
    data.forEach((d, i) => {
      const x0 = pl + i * gw + (gw - (bw + 2) * 4) / 2;
      d.v.forEach((v, j) => {
        if (v == null) return;
        const x = x0 + j * (bw + 2);
        const yy = y(v);
        const h = Math.max(0, H - pb - yy);
        const r = Math.min(4, bw / 2, h);
        s += `<rect x="${x}" y="${yy}" width="${bw}" height="${h}" rx="${r}" fill="${M_PCOL[M_PL[j]]}" data-bar="1" data-tip="${M_PL[j]} · ${esc(d.m.label)}<br>${mInt(v)}"/>`;
      });
      s += `<text x="${pl + i * gw + gw / 2}" y="${H - 7}" text-anchor="middle">${esc(d.m.label.split(' ')[0])}</text>`;
    });
    s += `<line x1="${pl}" x2="${W - 4}" y1="${H - pb}" y2="${H - pb}" stroke="var(--line-2)"/></svg>`;
    const el = containerEl.querySelector('#socTrend');
    el.innerHTML = s;
    YMApp.bindTips(el);
  }

  function renderMonthlyPlatforms(D, m, pm) {
    containerEl.querySelector('#socPLegend').innerHTML = M_PL.map(p => `<span><i style="background:${M_PCOL[p]}"></i>${p}</span>`).join('');
    const rows = M_PL.map(p => {
      const pairs = mPairsOf(D, M_ST.scope, p);
      const cv = mCmp(m, pm, pairs, 'views');
      const cp = mCmp(m, pm, pairs, 'posts');
      const cy = mCmp(m, pm, pairs, 'yield');
      const ce = mCmp(m, pm, pairs, 'er');
      return {
        p,
        v: cv.cur,
        vp: mAgg(pm, pairs, 'views'),
        po: cp.cur,
        pop: mAgg(pm, pairs, 'posts'),
        y: cy.cur,
        yp: mAgg(pm, pairs, 'yield'),
        e: ce.cur,
        cv,
        cp,
        cy,
        ce
      };
    });
    const sum = k => rows.reduce((s, r) => s + (r[k] || 0), 0);
    const share = (r, k, tot) => tot ? (r[k] || 0) / tot * 100 : null;
    const tv = sum('v');
    const tvp = sum('vp');
    const tpo = sum('po');
    const tpop = sum('pop');
    const allPairs = mPairsOf(D, M_ST.scope, 'all');
    const tcv = mCmp(m, pm, allPairs, 'views');
    const tcp = mCmp(m, pm, allPairs, 'posts');
    const tce = mCmp(m, pm, allPairs, 'er');

    const bar = (k, tot, label, mm) => {
      if (!tot) return `<div class="soc-stack-label">${esc(label)}: н/д</div>`;
      return `<div class="soc-stack-label">${esc(label)}</div><div class="soc-stack">` +
        rows.filter(r => r[k]).map(r =>
          `<div style="width:${r[k] / tot * 100}%;background:${M_PCOL[r.p]}" data-tip="${r.p} · ${esc(mm)}<br>${mInt(r[k])} · ${mDec(r[k] / tot * 100, 1)}%"></div>`
        ).join('') + '</div>';
    };
    let h = bar('v', tv, `Доля в просмотрах · ${m.label}`, m.label);
    if (pm) h += bar('vp', tvp, `Доля в просмотрах · ${pm.label}`, pm.label);
    h += bar('po', tpo, `Доля в публикациях · ${m.label}`, m.label);
    if (pm) h += bar('pop', tpop, `Доля в публикациях · ${pm.label}`, pm.label);
    const sh = containerEl.querySelector('#socShares');
    sh.innerHTML = h;
    YMApp.bindTips(sh);

    const t = containerEl.querySelector('#socPTable');
    const pp = (a, b) => (a == null || b == null) ? null : a - b;
    t.innerHTML =
      '<thead><tr><th class="l">Площадка</th><th>Просмотры</th><th>%</th><th>Доля просм.</th><th>Δ доли, п.п.</th><th>Посты</th><th>%</th><th>Доля публ.</th><th>Δ доли, п.п.</th><th>Отдача</th><th>%</th><th>ER</th><th>Δ ER, п.п.</th></tr></thead>' +
      '<tbody>' +
      rows.map(r => {
        const s1 = share(r, 'v', tv);
        const s1p = pm ? share(r, 'vp', tvp) : null;
        const s2 = r.po ? share(r, 'po', tpo) : null;
        const s2p = pm && r.pop ? share(r, 'pop', tpop) : null;
        const d1 = pp(s1, s1p);
        const d2 = pp(s2, s2p);
        const de = r.ce.diff;
        return `<tr>` +
          `<td><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${M_PCOL[r.p]};margin-right:6px"></i>${r.p}</td>` +
          `<td>${mInt(r.v)}</td>` +
          `<td class="${mCls(r.cv.pct)}">${mPct(r.cv.pct)}${r.cv.partial ? ` <span class="soc-star" data-tip="${esc(r.cv.note)}">✱</span>` : ''}</td>` +
          `<td>${s1 == null ? 'н/д' : mDec(s1, 1) + '%'}</td>` +
          `<td class="${mCls(d1)}">${d1 == null ? 'н/д' : mSign(d1, x => mDec(x, 1))}</td>` +
          `<td>${mInt(r.po)}</td>` +
          `<td class="${mCls(r.cp.pct)}">${mPct(r.cp.pct)}${r.cp.partial ? ` <span class="soc-star" data-tip="${esc(r.cp.note)}">✱</span>` : ''}</td>` +
          `<td>${s2 == null ? 'н/д' : mDec(s2, 1) + '%'}</td>` +
          `<td class="${mCls(d2)}">${d2 == null ? 'н/д' : mSign(d2, x => mDec(x, 1))}</td>` +
          `<td>${mInt(r.y)}</td>` +
          `<td class="${mCls(r.cy.pct)}">${mPct(r.cy.pct)}${r.cy.partial ? ` <span class="soc-star" data-tip="${esc(r.cy.note)}">✱</span>` : ''}</td>` +
          `<td>${mMetricFmt('er', r.e)}</td>` +
          `<td class="${YMApp.fmt.deltaCls(de, 2)}">${de == null ? 'н/д' : mSign(de, x => mDec(x, 2))}${r.ce.partial ? ` <span class="soc-star" data-tip="${esc(r.ce.note)}">✱</span>` : ''}</td>` +
        `</tr>`;
      }).join('') +
      `<tr class="soc-total">` +
        `<td>Итого</td>` +
        `<td>${mInt(tv)}</td>` +
        `<td class="${mCls(tcv.pct)}">${mPct(tcv.pct)}${tcv.partial ? ` <span class="soc-star" data-tip="${esc(tcv.note)}">✱</span>` : ''}</td>` +
        `<td>100%</td><td></td>` +
        `<td>${tpo ? mInt(tpo) : 'н/д'}</td>` +
        `<td class="${mCls(tcp.pct)}">${mPct(tcp.pct)}${tcp.partial ? ` <span class="soc-star" data-tip="${esc(tcp.note)}">✱</span>` : ''}</td>` +
        `<td>${tpo ? '100%' : ''}</td><td></td><td></td><td></td>` +
        `<td>${mMetricFmt('er', tce.cur)}</td>` +
        `<td class="${YMApp.fmt.deltaCls(tce.diff, 2)}">${tce.diff == null ? 'н/д' : mSign(tce.diff, x => mDec(x, 2))}${tce.partial ? ` <span class="soc-star" data-tip="${esc(tce.note)}">✱</span>` : ''}</td>` +
      `</tr></tbody>`;
    YMApp.bindTips(t);
    renderMonthlyTrend(D);
  }

  function renderMonthlyTable(D, m, pm) {
    const k = M_ST.metric;
    const plat = M_ST.plat;
    const isSubs = k === 'subs';
    const heads = [
      { c: 'name', t: 'Редакция', l: true },
      { c: 'prev', t: pm ? pm.label.split(' ')[0] : 'прошлый' },
      { c: 'cur', t: m.label.split(' ')[0] },
      { c: 'diff', t: isSubs ? 'Прирост' : (k === 'er' ? 'Δ, п.п.' : 'Рост') },
      { c: 'pct', t: '%' }
    ];
    let h = '<thead><tr><th class="soc-rank">№</th>' + heads.map(x =>
      `<th class="sort ${x.l ? 'l' : ''}" data-c="${x.c}">${esc(x.t)}${M_ST.sortCol === x.c ? (M_ST.sortDir < 0 ? ' ↓' : ' ↑') : ''}</th>`
    ).join('') + '</tr></thead><tbody>';

    const fmt = v => mMetricFmt(k, v);
    const qLow = M_ST.q ? normName(M_ST.q).toLowerCase() : '';

    for (const b of M_BLOCKS) {
      const eds = D.editorials.filter(e =>
        e.block === b &&
        mPlatsOf(e, plat).length &&
        (k !== 'reach' || mPlatsOf(e, plat).some(p => p === 'ВК' || p === 'ОК'))
      );
      if (!eds.length) continue;

      const rows = eds.map(e => {
        const pairs = mPlatsOf(e, plat).map(p => [e.name, p]);
        const c = mCmp(m, pm, pairs, k);
        return { name: e.name, cur: c.cur, prev: c.prev, diff: c.diff, pct: c.pct, partial: c.partial, note: c.note };
      });
      const rk = rows.slice().filter(r => r.cur != null).sort((a, c) => c.cur - a.cur);
      const sortKey = M_ST.sortCol;
      rows.sort((a, c) => {
        if (sortKey === 'name') return M_ST.sortDir * a.name.localeCompare(c.name, 'ru');
        const x = a[sortKey];
        const y = c[sortKey];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return M_ST.sortDir * (x - y);
      });

      h += `<tr class="soc-block"><td colspan="6">${b}</td></tr>`;
      for (const r of rows) {
        const n = (b === 'Муниципальные' && r.cur != null) ? rk.indexOf(r) + 1 : '';
        const isHit = qLow && r.name.toLowerCase().includes(qLow);
        const diffCls = k === 'er' ? YMApp.fmt.deltaCls(r.diff, 2) : mIntCls(r.diff);
        const diffTxt = r.diff == null ? 'н/д' : (k === 'er' ? mSign(r.diff, x => mDec(x, 2)) : mSign(r.diff, mInt));
        h += `<tr class="${isHit ? 'soc-hit' : ''}">` +
          `<td class="soc-rank">${n}</td>` +
          `<td class="l">${mNameBtn(r.name)}</td>` +
          `<td>${fmt(r.prev)}</td>` +
          `<td>${fmt(r.cur)}</td>` +
          `<td class="${diffCls}">${diffTxt}</td>` +
          `<td class="${mCls(r.pct)}">${mPct(r.pct)}${r.partial ? ` <span class="soc-star" data-tip="${esc(r.note || 'нет цифры в одном из месяцев')}">✱</span>` : ''}</td>` +
        `</tr>`;
      }
      const pairs = [];
      eds.forEach(e => mPlatsOf(e, plat).forEach(p => pairs.push([e.name, p])));
      const tcc = mCmp(m, pm, pairs, k);
      const td = tcc.diff;
      const tdCls = k === 'er' ? YMApp.fmt.deltaCls(td, 2) : mIntCls(td);
      h += `<tr class="soc-total">` +
        `<td></td>` +
        `<td class="l">Итого · ${b.toLowerCase()}</td>` +
        `<td>${fmt(tcc.prev)}</td>` +
        `<td>${fmt(tcc.cur)}</td>` +
        `<td class="${tdCls}">${td == null ? 'н/д' : (k === 'er' ? mSign(td, x => mDec(x, 2)) : mSign(td, mInt))}</td>` +
        `<td class="${mCls(tcc.pct)}">${k === 'er' ? '' : mPct(tcc.pct)}${tcc.partial ? ` <span class="soc-star" data-tip="${esc(tcc.note)}">✱</span>` : ''}</td>` +
      `</tr>`;
    }
    h += '</tbody>';
    const t = containerEl.querySelector('#socETable');
    t.innerHTML = h;
    YMApp.bindTips(t);
    mBindNames(t);
    t.querySelectorAll('th.sort').forEach(th => {
      th.onclick = () => {
        const c = th.dataset.c;
        if (M_ST.sortCol === c) M_ST.sortDir *= -1;
        else { M_ST.sortCol = c; M_ST.sortDir = c === 'name' ? 1 : -1; }
        renderMonthlyTable(D, m, pm);
      };
    });
  }

  function bennetTip(name, on, vCur, vPrev, po, pop, y, yp) {
    if (!on.length || po == null || pop == null || y == null || yp == null) return '';
    const dVol = (po - pop) * (yp + y) / 2;
    const dYld = (y - yp) * (pop + po) / 2;
    const dTot = dVol + dYld;
    return `${esc(name)} · разложение ΔV по Беннету (${esc(on.join(', '))}):<br>` +
      `ΔV итого: <b>${mSign(dTot, mInt)}</b><br>` +
      `За счёт выпуска: <b>${mSign(dVol, mInt)}</b><br>` +
      `За счёт отдачи: <b>${mSign(dYld, mInt)}</b>`;
  }

  function renderMonthlyBW(D, m, pm) {
    const eds = D.editorials.filter(e => e.block === M_ST.bw);
    const rows = eds.map(e => {
      const all = e.platforms.map(p => [e.name, p]);
      const cv = mCmp(m, pm, all, 'views');
      const v = cv.cur;
      const vp = cv.prev;
      const both = pm ? all.filter(([ed, p]) => {
        const a = mCell(m, ed, p);
        const b = mCell(pm, ed, p);
        return a && b && a.posts && b.posts && a.views != null && b.views != null;
      }) : [];
      const po = both.length ? mAgg(m, both, 'posts') : null;
      const pop = both.length ? mAgg(pm, both, 'posts') : null;
      const y = both.length ? mAgg(m, both, 'yield') : null;
      const yp = both.length ? mAgg(pm, both, 'yield') : null;
      const vb = both.length ? mAgg(m, both, 'views') : null;
      const vbp = both.length ? mAgg(pm, both, 'views') : null;
      const on = both.map(x => x[1]);
      return {
        name: e.name,
        v,
        vp,
        p: cv.pct,
        partial: cv.partial,
        note: cv.note,
        vol: mPctCalc(po, pop),
        yld: mPctCalc(y, yp),
        on,
        tip: bennetTip(e.name, on, vb, vbp, po, pop, y, yp)
      };
    }).filter(r => r.p != null);

    rows.sort((a, b) => b.p - a.p);
    const line = r => `<li><b>${mNameBtn(r.name)}</b> <span class="${mCls(r.p)}">${mPct(r.p)}</span>` +
      (r.vol != null ? ` <span class="soc-small">· выпуск ${mPct(r.vol)}, отдача ${mPct(r.yld)} (${r.on.join(', ')})</span>` : ' <span class="soc-small">· посты н/д</span>') + '</li>';

    const n = Math.min(4, Math.floor(rows.length / 2));
    const bestEl = containerEl.querySelector('#socBest');
    const worstEl = containerEl.querySelector('#socWorst');
    bestEl.innerHTML = (pm && rows.length && n) ? rows.slice(0, n).map(line).join('') : '<li class="na">нет данных для сравнения</li>';
    worstEl.innerHTML = (pm && rows.length && n) ? rows.slice(-n).reverse().map(line).join('') : '<li class="na">нет данных для сравнения</li>';
    mBindNames(bestEl);
    mBindNames(worstEl);

    const t = containerEl.querySelector('#socBwTable');
    t.innerHTML =
      '<thead><tr><th class="l">Редакция</th><th>Просмотры, прошлый</th><th>Просмотры, текущий</th><th>%</th><th>Выпуск, %</th><th>Отдача, %</th><th class="l">Посты по</th></tr></thead>' +
      '<tbody>' +
      rows.map(r =>
        `<tr${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}>` +
          `<td>${mNameBtn(r.name)}</td>` +
          `<td>${mInt(r.vp)}</td>` +
          `<td>${mInt(r.v)}</td>` +
          `<td class="${mCls(r.p)}">${mPct(r.p)}${r.partial ? ` <span class="soc-star" data-tip="${esc(r.note)}">✱</span>` : ''}</td>` +
          `<td class="${mCls(r.vol)}">${mPct(r.vol)}</td>` +
          `<td class="${mCls(r.yld)}">${mPct(r.yld)}</td>` +
          `<td class="l soc-small">${esc(r.on.join(', ') || 'н/д')}</td>` +
        `</tr>`
      ).join('') + '</tbody>';
    YMApp.bindTips(t);
    mBindNames(t);
    containerEl.querySelector('#socBwHint').textContent =
      'Просмотры — сумма по всем площадкам редакции. Выпуск и отдача — только по площадкам, где посты есть в обоих месяцах (указаны справа; при наведении — разложение ΔV по Беннету).';
  }

  function mRankIn(D, m, pm, e, plat, k, byDiff) {
    const eds = D.editorials.filter(x => x.block === e.block && mPlatsOf(x, plat).length);
    const vals = eds.map(x => {
      const c = mCmp(m, pm, mPlatsOf(x, plat).map(p => [x.name, p]), k);
      return { n: x.name, v: byDiff ? c.diff : c.cur };
    }).filter(x => x.v != null).sort((a, b) => b.v - a.v);
    const i = vals.findIndex(x => x.n === e.name);
    return i < 0 ? null : { r: i + 1, of: vals.length };
  }

  function mMiniChart(vals, labels, cur, color, k, title) {
    const W = 300, H = 120, ml = 46, mr = 18, mt = 10, mb = 22;
    const ys = vals.filter(v => v != null);
    if (!ys.length) return '<div class="soc-empty">нет данных</div>';
    let lo = Math.min(0, ...ys);
    let hi = Math.max(...ys);
    if (hi === lo) hi = lo + 1;
    const n = vals.length;
    const X = i => ml + (n === 1 ? (W - ml - mr) / 2 : i * (W - ml - mr) / (n - 1));
    const Y = v => mt + (hi - v) / (hi - lo) * (H - mt - mb);
    const ft = v => k === 'er' ? mDec(v, 2) + '%' : mShort(v).replace(' тыс.', 'т').replace(' млн', 'м');
    let s = `<svg class="soc-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
    s += `<rect class="curw" x="${X(cur) - 14}" y="${mt}" width="28" height="${H - mt - mb}" rx="4"/>`;
    for (const t of [lo, (lo + hi) / 2, hi]) {
      s += `<line class="gl" x1="${ml}" x2="${W - mr}" y1="${Y(t)}" y2="${Y(t)}"/>` +
        `<text x="${ml - 6}" y="${Y(t) + 4}" text-anchor="end">${ft(t)}</text>`;
    }
    labels.forEach((l, i) => {
      s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle"${i === cur ? ' style="fill:var(--ink);font-weight:700"' : ''}>${esc(l)}</text>`;
    });
    let d = '', pen = false;
    vals.forEach((v, i) => {
      if (v != null) {
        d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
        pen = true;
      } else {
        pen = false;
      }
    });
    s += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    vals.forEach((v, i) => {
      if (v != null) {
        s += `<circle cx="${X(i)}" cy="${Y(v)}" r="${i === cur ? 5 : 3.5}" fill="${color}" stroke="var(--surface)" stroke-width="1.5" data-tip="${esc(title)} · ${esc(labels[i])}<br>${mMetricFmt(k, v)}"/>`;
      }
    });
    return s + '</svg>';
  }

  function openMonthlyCard(rawName, isRefresh) {
    const D = YMApp.data.months;
    if (!D || !D.editorials) return;
    const resolved = normName(rawName);
    const e = D.editorials.find(x => x.name === resolved) || D.editorials.find(x => x.name.toLowerCase() === resolved.toLowerCase());
    if (!e) {
      YMApp.closeDrawer();
      return;
    }
    const name = e.name;
    const m = D.months[M_ST.mi];
    const pm = mPrevOf(D, M_ST.mi);
    const ppm = pm ? mPrevOf(D, M_ST.mi - 1) : null;
    const all = e.platforms.map(p => [name, p]);
    const notes = [];

    const starHtml = c => c.partial ? ` <span class="soc-star" data-tip="${esc(c.note)}">✱</span>` : '';
    const dTxt = (k, c) => k === 'er' ? (c.diff == null ? 'н/д' : YMApp.fmt.deltaPp(c.diff, 2)) : mPct(c.pct);
    const dCls = (k, c) => k === 'er' ? YMApp.fmt.deltaCls(c.diff, 2) : mCls(c.pct);
    const T = k => mCmp(m, pm, all, k);

    const tile = (k, extra = '') => {
      const c = T(k);
      if (c.partial) notes.push(`${M_LABEL[k]} (все площадки): ${c.note}.`);
      return `<div class="soc-ctile" data-t="${k}">` +
        `<div class="k">${M_LABEL[k]}${k === 'reach' ? ' ВК + ОК' : ''}</div>` +
        `<div class="v">${mMetricFmt(k, c.cur)}</div>` +
        `<div class="d ${dCls(k, c)}">${dTxt(k, c)}${starHtml(c)}</div>` +
        extra +
      `</div>`;
    };

    const rkViews = mRankIn(D, m, pm, e, 'all', 'views', false);
    const cs = T('subs');
    const grPrev = pm ? mCmp(pm, ppm, all, 'subs').diff : null;
    const hasReach = e.platforms.some(p => p === 'ВК' || p === 'ОК');
    const tiles = tile('views', rkViews ? `<div class="n">${rkViews.r} из ${rkViews.of} ${M_BLOCK_GEN[e.block]}</div>` : '') +
      (hasReach ? tile('reach') : '<div class="soc-ctile"><div class="k">Охваты ВК + ОК</div><div class="v">н/д</div><div class="n">нет ВК и ОК</div></div>') +
      tile('posts') + tile('yield') + tile('er') +
      tile('subs', `<div class="n">прирост за месяц: ${cs.diff == null ? 'н/д' : mSign(cs.diff, mInt)}${grPrev != null ? ` · было ${mSign(grPrev, mInt)}` : ''}</div>`);

    const td = (k, p) => {
      if (k === 'reach' && (p === 'ТГ' || p === 'МАКС')) return '<td>н/д</td>';
      const c = mCmp(m, pm, [[name, p]], k);
      const rk = mRankIn(D, m, pm, e, p, k, false);
      if (c.cur != null && pm && c.diff == null) {
        notes.push(`${p}, ${M_LABEL[k].toLowerCase()}: нет цифры за ${pm.label.toLowerCase()} — рост не считается.`);
      }
      const dd = k === 'posts' ? (c.diff == null ? 'н/д' : `${mSign(c.diff, mInt)} · ${mPct(c.pct)}`) : dTxt(k, c);
      return `<td><span>${mMetricFmt(k, c.cur)}</span>${c.cur == null ? '' : `<small class="${dCls(k, c)}">${dd}</small>`}${rk ? `<small class="pl">место ${rk.r} из ${rk.of}</small>` : ''}</td>`;
    };

    const rows = M_PL.map(p => {
      const dot = `<span class="soc-dot" style="--c:${M_PCOL[p]};margin-right:6px"></span>${p}`;
      if (!e.platforms.includes(p)) return `<tr><td>${dot}</td><td colspan="7" class="none">нет площадки</td></tr>`;
      const c = mCell(m, name, p);
      if (!c || !['views', 'reach', 'subs', 'posts', 'likes'].some(k => c[k] != null)) {
        notes.push(`${p}: нет данных за ${m.label.toLowerCase()}.`);
        return `<tr><td>${dot}</td><td colspan="7" class="none">нет данных за месяц</td></tr>`;
      }
      const g = mCmp(m, pm, [[name, p]], 'subs');
      const gp = pm ? mCmp(pm, ppm, [[name, p]], 'subs').diff : null;
      const rg = mRankIn(D, m, pm, e, p, 'subs', true);
      return `<tr><td>${dot}</td>${td('views', p)}${td('reach', p)}${td('posts', p)}${td('yield', p)}${td('er', p)}${td('subs', p)}` +
        `<td><span>${g.diff == null ? 'н/д' : mSign(g.diff, mInt)}</span>${gp != null ? `<small class="pl">было ${mSign(gp, mInt)}</small>` : ''}${rg ? `<small class="pl">место ${rg.r} из ${rg.of}</small>` : ''}</td></tr>`;
    }).join('');

    const okBoth = p => {
      const a = mCell(m, name, p);
      const b = mCell(pm, name, p);
      return a && b && a.posts && b.posts && a.views != null && b.views != null;
    };
    const both = pm ? all.filter(([, p]) => okBoth(p)) : [];
    const dec = (pairs, viewsCmp) => {
      const po = pairs.length ? mAgg(m, pairs, 'posts') : null;
      const pop = pairs.length ? mAgg(pm, pairs, 'posts') : null;
      const y = pairs.length ? mAgg(m, pairs, 'yield') : null;
      const yp = pairs.length ? mAgg(pm, pairs, 'yield') : null;
      const vb = pairs.length ? mAgg(m, pairs, 'views') : null;
      const vbp = pairs.length ? mAgg(pm, pairs, 'views') : null;
      return { v: viewsCmp, vol: mPctCalc(po, pop), yld: mPctCalc(y, yp), po, pop, y, yp, vb, vbp };
    };
    const decRows = e.platforms.map(p => {
      const hasB = pm && okBoth(p);
      const r = dec(hasB ? [[name, p]] : [], mCmp(m, pm, [[name, p]], 'views'));
      const tip = hasB ? bennetTip(`${name}, ${p}`, [p], r.vb, r.vbp, r.po, r.pop, r.y, r.yp) : '';
      return `<tr${tip ? ` data-tip="${esc(tip)}"` : ''}><td><span class="soc-dot" style="--c:${M_PCOL[p]};margin-right:6px"></span>${p}</td><td class="${mCls(r.v.pct)}">${mPct(r.v.pct)}</td><td class="${mCls(r.vol)}">${mPct(r.vol)}</td><td class="${mCls(r.yld)}">${mPct(r.yld)}</td></tr>`;
    }).join('');
    const tot = dec(both, T('views'));
    const totTip = both.length ? bennetTip(name, both.map(x => x[1]), tot.vb, tot.vbp, tot.po, tot.pop, tot.y, tot.yp) : '';
    const decTotal = `<tr class="soc-total"${totTip ? ` data-tip="${esc(totTip)}"` : ''}><td>Все площадки${both.length && both.length < e.platforms.length ? ` <small class="pl" style="display:inline;font-weight:500">выпуск и отдача по ${both.map(x => x[1]).join(', ')}</small>` : ''}</td><td class="${mCls(tot.v.pct)}">${mPct(tot.v.pct)}${starHtml(tot.v)}</td><td class="${mCls(tot.vol)}">${mPct(tot.vol)}</td><td class="${mCls(tot.yld)}">${mPct(tot.yld)}</td></tr>`;

    const vs = e.platforms.map(p => ({ p, v: mCell(m, name, p) ? mCell(m, name, p).views : null })).filter(x => x.v);
    const vt = vs.reduce((s, x) => s + x.v, 0);
    const share = vt
      ? `<div class="soc-dshare">${vs.map(x => `<i style="--c:${M_PCOL[x.p]};width:${x.v / vt * 100}%" data-tip="${x.p}<br>${mInt(x.v)} · ${mDec(x.v / vt * 100, 1)}%"></i>`).join('')}</div>` +
        `<div class="soc-dshare-l">${vs.map(x => `<span><span class="soc-dot" style="--c:${M_PCOL[x.p]}"></span>${x.p} ${mDec(x.v / vt * 100, 1)}%</span>`).join('')}</div>`
      : '<div class="soc-empty">нет просмотров за месяц</div>';

    if (!pm) notes.unshift('Прошлого месяца нет в данных — рост не считается.');
    (D.notes || []).filter(n => (n.month === '*' || n.month === m.month) && n.editorial === name)
      .forEach(n => notes.push(`${n.platform === '*' ? '' : n.platform + ': '}${n.text}`));

    const oldBody = document.querySelector('#drawerRoot .drawer .body');
    const oldAside = document.querySelector('#drawerRoot .drawer');
    const keepBodyTop = isRefresh && oldBody ? oldBody.scrollTop : 0;
    const keepAsideTop = isRefresh && oldAside ? oldAside.scrollTop : 0;

    const bodyHtml =
      '<div class="soc-drawer-body">' +
        `<div class="soc-panel"><h3>Итог по всем площадкам</h3><div class="soc-ctiles" id="socCTiles">${tiles}</div></div>` +
        `<div class="soc-panel"><h3>По площадкам</h3><div class="soc-sub">под значением — изменение к прошлому месяцу и место среди ${M_BLOCK_GEN[e.block]} на этой площадке</div>` +
          `<div class="soc-mx-wrap"><table class="soc-drawer-tbl" id="socCPlat"><thead><tr><th>Площадка</th><th>Просмотры</th><th>Охваты</th><th>Посты</th><th>Отдача</th><th>ER</th><th>Подписчики</th><th>Прирост</th></tr></thead><tbody>${rows}</tbody></table></div></div>` +
        `<div class="soc-panel"><h3>Почему изменились просмотры</h3><div class="soc-sub">выпуск и отдача — только где посты есть в обоих месяцах (при наведении — ΔV по Беннету)</div>` +
          `<div class="soc-mx-wrap"><table class="soc-drawer-tbl" id="socCDec"><thead><tr><th>Площадка</th><th>Просмотры</th><th>Выпуск (посты)</th><th>Отдача</th></tr></thead><tbody>${decRows}${decTotal}</tbody></table></div></div>` +
        `<div class="soc-panel"><h3>Доля площадок в просмотрах</h3>${share}</div>` +
        `<div class="soc-panel"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px"><h3 style="margin:0">Динамика по месяцам</h3><div class="soc-seg" id="socCardSeg">${M_CARD_METRICS.map(([k, t]) => `<button type="button" data-v="${k}">${t}</button>`).join('')}</div></div>` +
          `<div class="soc-sub">у каждой площадки своя шкала, текущий месяц выделен</div><div class="soc-cm" id="socCCharts"></div></div>` +
        `<div class="soc-panel"><h3>Пометки по редакции</h3>${notes.length ? `<ul class="soc-cnotes">${[...new Set(notes)].map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<div class="soc-empty">пометок нет</div>'}</div>` +
      '</div>';

    const subtitle = `${M_BLOCK1[e.block]} · ${pm ? 'сравнение с прошлым месяцем (' + pm.label.toLowerCase() + ')' : 'прошлого месяца нет, рост не считается'}`;
    const drawerEl = YMApp.openDrawer(name, subtitle, bodyHtml, { cardId: name });
    if (!drawerEl) return;

    const headInfo = drawerEl.querySelector('.dh > div');
    if (headInfo) {
      const cmn = document.createElement('div');
      cmn.className = 'soc-cmn';
      cmn.innerHTML =
        `<button type="button" id="socCPrev" title="Предыдущий месяц"${M_ST.mi > 0 ? '' : ' disabled'}>‹</button>` +
        `<span>${esc(m.label)}</span>` +
        `<button type="button" id="socCNext" title="Следующий месяц"${M_ST.mi < D.months.length - 1 ? '' : ' disabled'}>›</button>`;
      headInfo.appendChild(cmn);
      cmn.querySelector('#socCPrev').onclick = () => {
        if (M_ST.mi > 0) {
          YMApp.setState({ patchParams: { m: D.months[M_ST.mi - 1].month } });
          const prevBtn = document.getElementById('socCPrev');
          if (prevBtn) prevBtn.focus();
        }
      };
      cmn.querySelector('#socCNext').onclick = () => {
        if (M_ST.mi < D.months.length - 1) {
          YMApp.setState({ patchParams: { m: D.months[M_ST.mi + 1].month } });
          const nextBtn = document.getElementById('socCNext');
          if (nextBtn) nextBtn.focus();
        }
      };
    }

    const drawCharts = () => {
      const k = M_ST.cardMetric;
      const labels = D.months.map(x => x.label.split(' ')[0].slice(0, 3).toLowerCase());
      const box = drawerEl.querySelector('#socCCharts');
      box.innerHTML = e.platforms.map(p => {
        const vals = D.months.map(mm => mAgg(mm, [[name, p]], k));
        return `<div><h4><span class="soc-dot" style="--c:${M_PCOL[p]}"></span>${p}<span class="soc-now">${mMetricFmt(k, vals[M_ST.mi])}</span></h4>` +
          `${mMiniChart(vals, labels, M_ST.mi, M_PCOL[p], k, `${name}, ${p}: ${M_CARD_METRICS.find(x => x[0] === k)[1]}`)}</div>`;
      }).join('');
      YMApp.bindTips(box);
      drawerEl.querySelectorAll('#socCardSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === k));
    };
    drawCharts();
    drawerEl.querySelectorAll('#socCardSeg button').forEach(b => {
      b.onclick = () => {
        M_ST.cardMetric = b.dataset.v;
        drawCharts();
      };
    });

    YMApp.bindTips(drawerEl);
    if (keepBodyTop && drawerEl.querySelector('.body')) drawerEl.querySelector('.body').scrollTop = keepBodyTop;
    if (keepAsideTop) drawerEl.scrollTop = keepAsideTop;
    if (!isRefresh) {
      const closeBtn = drawerEl.querySelector('#drawerClose');
      if (closeBtn) closeBtn.focus();
    }
  }

  function renderMonthMode(state, data) {
    const D = data.months;
    if (!D || !D.months || !D.months.length) {
      containerEl.innerHTML = '<div class="soc-card"><div class="soc-empty">Месячные данные соцсетей не загружены.</div></div>';
      return;
    }

    const rawM = state.params.get('m');
    let validM = D.months.some(x => x.month === rawM) ? rawM : null;
    if (!validM && lastMonthState.m && D.months.some(x => x.month === lastMonthState.m)) {
      validM = lastMonthState.m;
    }
    if (!validM) validM = D.months[D.months.length - 1].month;

    const rawScope = state.params.get('scope');
    const validScope = M_SCOPES.includes(rawScope) ? rawScope : (lastRenderedMode !== 'month' ? lastMonthState.scope : 'Весь холдинг');

    const rawPlat = state.params.get('plat');
    const validPlat = (rawPlat === 'all' || M_PL.includes(rawPlat)) ? rawPlat : (lastRenderedMode !== 'month' ? lastMonthState.plat : 'all');

    const rawEm = state.params.get('em');
    const validEm = M_METRICS.some(x => x.k === rawEm) ? rawEm : (lastRenderedMode !== 'month' ? lastMonthState.em : 'views');

    const rawBw = state.params.get('bw');
    const validBw = M_BLOCKS.includes(rawBw) ? rawBw : (lastRenderedMode !== 'month' ? lastMonthState.bw : 'Муниципальные');

    const rawQ = state.params.has('q')
      ? (state.params.get('q') || '')
      : (lastRenderedMode !== 'month' ? (lastMonthState.q || '') : '');

    lastMonthState.m = validM;
    lastMonthState.scope = validScope;
    lastMonthState.plat = validPlat;
    lastMonthState.em = validEm;
    lastMonthState.bw = validBw;
    lastMonthState.q = rawQ;

    const nextParams = new URLSearchParams();
    nextParams.set('m', validM);
    if (validScope !== 'Весь холдинг') nextParams.set('scope', validScope);
    if (validPlat !== 'all') nextParams.set('plat', validPlat);
    if (validEm !== 'views') nextParams.set('em', validEm);
    if (validBw !== 'Муниципальные') nextParams.set('bw', validBw);
    if (rawQ) nextParams.set('q', rawQ);

    if (nextParams.toString() !== state.params.toString()) {
      lastRenderedMode = 'month';
      YMApp.setState({ params: nextParams });
      return;
    }
    lastRenderedMode = 'month';

    M_ST.mi = D.months.findIndex(x => x.month === validM);
    M_ST.scope = validScope;
    M_ST.plat = validPlat;
    M_ST.metric = validEm;
    M_ST.bw = validBw;
    M_ST.q = rawQ.trim().toLowerCase();

    if (mountedMode !== 'month' || !containerEl.querySelector('.soc-root.soc-month')) {
      buildMonthShell(D);
    }

    const m = D.months[M_ST.mi];
    const pm = mPrevOf(D, M_ST.mi);
    containerEl.querySelector('#socMonth').value = String(M_ST.mi);
    containerEl.querySelector('#socPrevM').disabled = M_ST.mi <= 0;
    containerEl.querySelector('#socNextM').disabled = M_ST.mi >= D.months.length - 1;

    const qInput = containerEl.querySelector('#socQ');
    if (qInput && document.activeElement !== qInput) qInput.value = rawQ;

    containerEl.querySelectorAll('#socScope button').forEach(b => b.classList.toggle('on', b.dataset.v === M_ST.scope));
    containerEl.querySelectorAll('#socTPlat button').forEach(b => b.classList.toggle('on', b.dataset.v === M_ST.plat));
    containerEl.querySelectorAll('#socBwScope button').forEach(b => b.classList.toggle('on', b.dataset.v === M_ST.bw));
    containerEl.querySelector('#socTMetric').value = M_ST.metric;

    const fmtDate = d => d.split('-').reverse().join('.');
    const snap = m.subsSnapshots
      ? 'подписчики: ' + Object.entries(m.subsSnapshots).map(([d, ps]) => `${ps.join(' и ')} на ${fmtDate(d)}`).join(', ')
      : 'подписчики на ' + (m.subsSnapshot ? fmtDate(m.subsSnapshot) : 'н/д');
    containerEl.querySelector('#socMMeta').innerHTML =
      `<b>${esc(m.label)}</b> · прошлый месяц для сравнения: ${pm ? esc(pm.label.toLowerCase()) : '— (прошлого месяца нет в данных)'} · ${esc(snap)} · обновлено ${new Date(D.updated).toLocaleDateString('ru-RU')}`;

    renderMonthlyTiles(D, m, pm);
    renderMonthlyPlatforms(D, m, pm);
    renderMonthlyTable(D, m, pm);
    renderMonthlyBW(D, m, pm);
  }

  /* ============================================================================
     CONTOUR 2: WEEKLY (90 accounts / 29 editorials, ported 1-to-1 from repo/index.html)
     ============================================================================ */
  const W_PLATFORMS = [
    { key: 'ВКонтакте', label: 'ВКонтакте', short: 'VK', abbr: 'ВК', css: '--s-vk' },
    { key: 'МАКС', label: 'МАКС', short: 'MAX', abbr: 'МАКС', css: '--s-max' },
    { key: 'Telegram', label: 'Telegram', short: 'TG', abbr: 'ТГ', css: '--s-tg' },
    { key: 'Одноклассники', label: 'Одноклассники', short: 'OK', abbr: 'ОК', css: '--s-ok' }
  ];
  const W_METRICS = [
    { key: 'growth', title: 'Прирост подписчиков', tab: 'Прирост подписчиков', file: 'subscribers', unit: 'чел. за неделю', hero: 'прирост подписчиков', diverging: true, export: true, kind: 'was' },
    { key: 'er', title: 'ER', tab: 'ER', file: 'ER', unit: '% подписчиков в день', hero: 'ER в день', export: true, kind: 'pp' },
    { key: 'views', title: 'Просмотры', tab: 'Просмотры', file: 'views', unit: 'за неделю', hero: 'просмотров', export: true, kind: 'pct', additive: true },
    { key: 'subs', title: 'Подписчики', tab: 'Подписчики', file: 'followers', unit: 'подписчиков на конец недели', hero: 'подписчиков', export: false, kind: 'pct' },
    { key: 'vpp', title: 'Просмотры на пост', tab: 'На пост', file: 'per_post', unit: 'просмотров на публикацию', hero: 'просмотров на пост', export: false, kind: 'pct' }
  ];
  const W_TAB_ORDER = ['views', 'vpp', 'er', 'subs', 'growth'];
  const W_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const W_MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const W_SHARE_WORD = { views: 'просмотрах', subs: 'подписчиках' };
  const IMG = {
    bg: '#ffffff', band: '#001b39', bandSub: '#8fd3f2', ink: '#0f1b2d', ink2: '#4a5568',
    muted: '#7a8699', grid: '#e6ebf1', pos: '#0096d6', neg: '#e0662f',
    good: '#2e8b3e', bad: '#d03b3b', zebra: '#f6f8fb'
  };

  function loadExcluded() {
    try { return new Set(JSON.parse(localStorage.getItem('ym-rating-excluded') || '[]')); }
    catch (e) { return new Set(); }
  }
  function saveExcluded(set) {
    try { localStorage.setItem('ym-rating-excluded', JSON.stringify([...set])); } catch (e) {}
  }
  function loadPref(k, d) {
    try { return localStorage.getItem(k) || d; } catch (e) { return d; }
  }
  function savePref(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
  }

  const W_ST = {
    raw: [],
    weeks: [],
    publishedRef: null,
    mode: 'published',
    excluded: loadExcluded(),
    cur: null,
    prev: null,
    period: 'week',
    metric: W_TAB_ORDER.includes(loadPref('ym-metric', 'views')) ? loadPref('ym-metric', 'views') : 'views',
    sort: 'value',
    cardMetric: null,
    q: '',
    mxSort: 'total',
    baseMsgs: []
  };

  const lastWeekState = {
    per: 'week',
    w: null,
    c: null,
    m: null,
    q: ''
  };

  const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const wSigned = (v, f) => {
    if (v == null || !isFinite(v)) return 'н/д';
    const s = f(Math.abs(v));
    if (isZeroFmt(s)) return s;
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + s;
  };
  const wMetricOf = k => W_METRICS.find(m => m.key === k);
  const wColor = p => `var(${p.css})`;
  const wIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function wHumanRange(w) {
    const a = w.start, b = w.end;
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${W_MONTHS[b.getMonth()]} ${b.getFullYear()}`;
    return `${a.getDate()} ${W_MONTHS[a.getMonth()]} – ${b.getDate()} ${W_MONTHS[b.getMonth()]} ${b.getFullYear()}`;
  }
  const wShortRange = w => w.start.getMonth() === w.end.getMonth()
    ? `${pad(w.start.getDate())}–${pad(w.end.getDate())}.${pad(w.end.getMonth() + 1)}`
    : `${pad(w.start.getDate())}.${pad(w.start.getMonth() + 1)}–${pad(w.end.getDate())}.${pad(w.end.getMonth() + 1)}`;
  const wLabelOf = w => w.label || wHumanRange(w);
  const wLowerFirst = t => W_ST.period === 'month' ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  const wShortOf = w => w.short || wShortRange(w);
  const wFileTag = w => wShortOf(w).replace('–', '-').replace(/\s+/g, '_');

  function wCompact(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return nf1.format(v / 1e6).replace(',0', '').replace('-', MINUS) + ' млн';
    if (a >= 1e4) return nf0.format(v / 1e3).replace('-', MINUS) + ' тыс.';
    const r = Math.round(v);
    return r === 0 ? '0' : nf0.format(r).replace('-', MINUS);
  }
  function wFmtValue(metric, v) {
    if (v == null || !isFinite(v)) return 'н/д';
    if (metric.key === 'er') {
      const s = nf2.format(Math.abs(v));
      return (isZeroFmt(s) ? '0,00' : (v < 0 ? MINUS : '') + s) + ' %';
    }
    if (metric.key === 'growth') return wSigned(v, nf0.format);
    const r = Math.round(v);
    return r === 0 ? '0' : nf0.format(v).replace('-', MINUS);
  }
  function wFmtTick(metric, v) {
    if (metric.key === 'er') {
      const s = nf2.format(Math.abs(v)).replace(/,?0+$/, '');
      return (isZeroFmt(s) ? '0' : (v < 0 ? MINUS : '') + s) + '%';
    }
    if (metric.key === 'growth') return wSigned(v, nf0.format);
    return wCompact(v);
  }
  function wDir(v, digits) {
    if (v == null || !isFinite(v)) return 'flat';
    const r = +v.toFixed(digits);
    return r > 0 ? 'up' : r < 0 ? 'down' : 'flat';
  }
  function wPlural(n) {
    const a = n % 10, b = n % 100;
    return (a === 1 && b !== 11) ? '' : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'а' : 'ов';
  }
  const wUnitOf = m => (m.key === 'subs' && W_ST.cur && W_ST.cur.audienceNote)
    ? 'подписчиков на дату среза'
    : W_ST.period === 'week'
      ? m.unit
      : m.unit.replace('за неделю', 'за ' + (W_ST.period === 'month' ? 'месяц' : 'квартал')).replace('конец недели', 'конец ' + (W_ST.period === 'month' ? 'месяца' : 'квартала'));

  function wEnrich(x) {
    x.vpp = (x.views != null && x.pubs) ? x.views / x.pubs : null;
    if (x.days == null) x.days = 7;
    x.disp = normName(x.name);
    return x;
  }

  function wThursday(w) {
    const d = new Date(w.start);
    d.setDate(d.getDate() + 3);
    return d;
  }

  function buildPeriods(weeks, kind) {
    if (kind === 'week') return weeks;
    const groups = new Map();
    for (const w of weeks) {
      const t = wThursday(w);
      const q = Math.floor(t.getMonth() / 3);
      const k = kind === 'month' ? `${t.getFullYear()}-${pad(t.getMonth() + 1)}` : `${t.getFullYear()}-Q${q + 1}`;
      if (!groups.has(k)) groups.set(k, { t, weeks: [] });
      groups.get(k).weeks.push(w);
    }
    return [...groups.values()].map(g => {
      const ws = g.weeks;
      const y = g.t.getFullYear();
      const mo = g.t.getMonth();
      const q = Math.floor(mo / 3);
      const from = kind === 'month' ? new Date(y, mo, 1) : new Date(y, q * 3, 1);
      const to = kind === 'month' ? new Date(y, mo + 1, 0) : new Date(y, q * 3 + 3, 0);
      let exp = 0;
      for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 4) exp++;
      }
      const base = kind === 'month' ? `${W_MONTHS_NOM[mo]} ${y}` : `${['I', 'II', 'III', 'IV'][q]} квартал ${y}`;
      const partial = ws.length < exp;
      const map = new Map();
      for (const w of ws) {
        for (const x of w.items) {
          const k = x.platform + '|' + x.name;
          if (!map.has(k)) {
            map.set(k, { platform: x.platform, name: x.name, pubs: null, views: null, likes: null, subs: null, growth: null, days: 0, _likeW: 0 });
          }
          const a = map.get(k);
          const add = f => { if (x[f] != null) a[f] = (a[f] || 0) + x[f]; };
          add('pubs'); add('views'); add('likes'); add('growth');
          if (x.subs != null) a.subs = x.subs;
          if (x.likes != null && x.subs) a._likeW++;
        }
      }
      const items = [...map.values()].map(a => {
        a.days = 7 * a._likeW;
        delete a._likeW;
        a.er = (a.likes != null && a.subs && a.days) ? a.likes / a.subs / a.days * 100 : null;
        return wEnrich(a);
      });
      return {
        kind,
        start: ws[0].start,
        end: ws[ws.length - 1].end,
        nWeeks: ws.length,
        expWeeks: exp,
        partial,
        items,
        label: base + (partial ? ` (${ws.length} из ${exp} нед.)` : ''),
        short: kind === 'month' ? `${pad(mo + 1)}.${y}` : `Q${q + 1} ${y}`,
        sheet: ''
      };
    });
  }

  const wSumsComparable = () => !W_ST.prev || (W_ST.cur.nWeeks || 1) === (W_ST.prev.nWeeks || 1);
  const wKey = (p, n) => p + '|' + n;
  const wIncluded = x => !W_ST.excluded.has(wKey(x.platform, x.name)) && !W_ST.excluded.has(wKey(x.platform, x.disp || normName(x.name)));

  function wAgg(items) {
    const a = { n: items.length, views: 0, likes: 0, subs: 0, growth: 0, pubs: 0, nViews: 0, nSubs: 0, nGrowth: 0, erL: 0, erS: 0, vV: 0, vP: 0 };
    for (const x of items) {
      if (x.views != null) { a.views += x.views; a.nViews++; }
      if (x.likes != null) a.likes += x.likes;
      if (x.subs != null) { a.subs += x.subs; a.nSubs++; }
      if (x.pubs != null) a.pubs += x.pubs;
      if (x.growth != null) { a.growth += x.growth; a.nGrowth++; }
      if (x.likes != null && x.subs) { a.erL += x.likes; a.erS += x.subs * (x.days || 7); }
      if (x.views != null && x.pubs) { a.vV += x.views; a.vP += x.pubs; }
    }
    a.er = a.erS ? a.erL / a.erS * 100 : null;
    a.vpp = a.vP ? a.vV / a.vP : null;
    if (!a.nViews) a.views = null;
    if (!a.nSubs) a.subs = null;
    if (!a.nGrowth) a.growth = null;
    return a;
  }

  function wItemsOf(week, pkey) {
    return week ? week.items.filter(x => (!pkey || x.platform === pkey) && wIncluded(x)) : [];
  }

  function wSummary(pkey, m) {
    const cur = wItemsOf(W_ST.cur, pkey);
    const A = wAgg(cur);
    const out = { A, n: cur.length, value: A[m.key], delta: null };
    if (!W_ST.prev) return out;
    const pmap = new Map(wItemsOf(W_ST.prev, pkey).map(x => [wKey(x.platform, x.name), x]));
    const has = x => m.key === 'er' ? (x.likes != null && x.subs) : m.key === 'vpp' ? (x.views != null && x.pubs) : x[m.key] != null;
    const both = cur.filter(x => {
      const p = pmap.get(wKey(x.platform, x.name));
      return p && has(x) && has(p);
    });
    const C = wAgg(both);
    const P = wAgg(both.map(x => pmap.get(wKey(x.platform, x.name))));
    if (m.kind === 'pct') {
      if (m.additive && !wSumsComparable()) return out;
      if (P[m.key]) out.delta = (C[m.key] - P[m.key]) / P[m.key] * 100;
    } else if (m.kind === 'pp') {
      if (C.er != null && P.er != null) out.delta = C.er - P.er;
    } else if (wSumsComparable()) {
      out.delta = P.growth;
    }
    return out;
  }

  function wRankList(week, pkey, mkey) {
    if (!week) return [];
    return week.items
      .filter(x => x.platform === pkey && wIncluded(x) && x[mkey] != null)
      .sort((a, b) => b[mkey] - a[mkey] || a.name.localeCompare(b.name, 'ru'))
      .map((x, i) => ({ ...x, value: x[mkey], rank: i + 1 }));
  }

  function wBuildSpec(platform, metric) {
    const cur = wRankList(W_ST.cur, platform.key, metric.key);
    const prevMap = new Map(wRankList(W_ST.prev, platform.key, metric.key).map(x => [x.name, x]));
    const prevNames = new Set(W_ST.prev ? W_ST.prev.items.filter(y => y.platform === platform.key).map(y => y.name) : []);
    const sums = wSumsComparable();
    const rows = cur.map(x => {
      const p = prevMap.get(x.name);
      let delta = null, prevValue = p ? p.value : null;
      if (p) {
        if (metric.kind === 'pct') delta = (metric.additive && !sums) ? null : (p.value ? (x.value - p.value) / p.value * 100 : null);
        else if (metric.kind === 'pp') delta = x.value - p.value;
        else if (!sums) prevValue = null;
        else delta = x.value - p.value;
      }
      return { ...x, prevValue, prevRank: p ? p.rank : null, inPrev: prevNames.has(x.name), delta, raw: x };
    });
    return { platform, metric, rows, week: W_ST.cur, prev: W_ST.prev };
  }

  const wPd = m => m.key === 'subs' ? 2 : 1;
  const wPctFmt = m => wPd(m) === 2 ? nf2.format : nf1.format;

  function wFmtDelta(metric, row) {
    if (row.prevValue == null) return '';
    if (metric.kind === 'pct') return row.delta == null ? '' : wSigned(+row.delta.toFixed(wPd(metric)), wPctFmt(metric)) + ' %';
    if (metric.kind === 'pp') return wSigned(row.delta, nf2.format) + ' п.п.';
    return 'было ' + wSigned(row.prevValue, nf0.format);
  }

  function wMoveOf(r) {
    if (!W_ST.prev) return { cls: 'flat', t: '' };
    if (r.prevRank == null) return r.inPrev ? { cls: 'na', t: 'н/д' } : { cls: 'na', t: 'нов.' };
    const d = r.prevRank - r.rank;
    return d > 0 ? { cls: 'up', t: '▲' + d } : d < 0 ? { cls: 'down', t: '▼' + (-d) } : { cls: 'flat', t: '—' };
  }

  /* ---------- 12-PNG Canvas Generator + JSZip ---------- */
  const L = { W: 1600, band: 150, head: 54, row: 34, foot: 84, padX: 48 };

  function fitText(g, t, maxW) {
    if (g.measureText(t).width <= maxW) return t;
    while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  function roundBar(g, x, y, w, h, r, side) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    if (side === 'right') {
      g.moveTo(x, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
      g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r); g.lineTo(x, y + h);
    } else {
      g.moveTo(x + w, y); g.lineTo(x + r, y); g.arcTo(x, y, x, y + r, r);
      g.lineTo(x, y + h - r); g.arcTo(x, y + h, x + r, y + h, r); g.lineTo(x + w, y + h);
    }
    g.closePath();
    g.fill();
  }

  function drawCanvas(canvas, spec) {
    const { rows, metric, platform } = spec;
    const n = Math.max(rows.length, 1);
    const H = L.band + L.head + n * L.row + L.foot;
    canvas.width = L.W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    g.textBaseline = 'middle';
    g.fillStyle = IMG.bg;
    g.fillRect(0, 0, L.W, H);
    g.fillStyle = IMG.band;
    g.fillRect(0, 0, L.W, L.band);
    if (logoImg) g.drawImage(logoImg, L.padX - 8, (L.band - 112) / 2, 112, 112);
    const tx = L.padX + 112 + 12;
    g.fillStyle = '#fff';
    g.font = '800 46px Manrope';
    g.fillText(`${platform.label} · ${metric.title}`, tx, 58);
    g.fillStyle = IMG.bandSub;
    g.font = '600 24px Manrope';
    g.fillText(`Рейтинг пабликов Ямал-Медиа · ${wLabelOf(spec.week)}`, tx, 104);

    const xRank = L.padX + 34, xMove = L.padX + 52, xName = L.padX + 440, xDeltaR = L.W - L.padX;
    const deltaW = 200, valW = 150;
    let p0 = xName + 24, p1 = xDeltaR - deltaW - valW;
    const vals = rows.map(r => r.value);
    let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    if (hi === lo) hi = lo + 1;
    if (lo < 0) p0 += valW - 20;
    const x = v => p0 + (v - lo) / (hi - lo) * (p1 - p0);
    const x0 = x(0);
    const yHead = L.band + L.head / 2 + 4;
    g.font = '600 18px Manrope';
    g.fillStyle = IMG.muted;
    g.textAlign = 'right';
    g.fillText('место', xRank + 10, yHead);
    g.fillText('паблик', xName, yHead);
    g.textAlign = 'left';
    g.fillText(wUnitOf(metric), metric.diverging ? x0 + 8 : p0, yHead);
    if (spec.prev) {
      g.textAlign = 'right';
      g.fillText('к ' + wShortOf(spec.prev), xDeltaR, yHead);
    }

    const top = L.band + L.head;
    if (!rows.length) {
      g.textAlign = 'left';
      g.fillStyle = IMG.muted;
      g.font = '500 22px Manrope';
      g.fillText('Нет данных по выбранным ресурсам', p0, top + L.row / 2);
    }
    rows.forEach((r, i) => {
      const y = top + i * L.row, cy = y + L.row / 2;
      if (i % 2 === 1) {
        g.fillStyle = IMG.zebra;
        g.fillRect(L.padX - 16, y, L.W - 2 * L.padX + 32, L.row);
      }
      g.textAlign = 'right';
      g.font = '700 19px Manrope';
      g.fillStyle = IMG.ink2;
      g.fillText(String(r.rank), xRank, cy);

      g.textAlign = 'left';
      g.font = '700 16px Manrope';
      if (spec.prev) {
        if (r.prevRank == null) {
          g.fillStyle = IMG.muted;
          g.fillText(r.inPrev ? 'н/д' : 'нов.', xMove, cy);
        } else {
          const d = r.prevRank - r.rank;
          if (d > 0) { g.fillStyle = IMG.good; g.fillText('▲' + d, xMove, cy); }
          else if (d < 0) { g.fillStyle = IMG.bad; g.fillText('▼' + (-d), xMove, cy); }
          else { g.fillStyle = IMG.muted; g.fillText('—', xMove, cy); }
        }
      }

      g.textAlign = 'right';
      g.fillStyle = IMG.ink;
      g.font = '600 20px Manrope';
      g.fillText(fitText(g, r.disp || r.name, xName - xMove - 70), xName, cy);

      const xv = x(r.value), bh = 20;
      const a = Math.min(x0, xv), w = Math.max(Math.abs(xv - x0), r.value === 0 ? 0 : 2);
      g.fillStyle = r.value < 0 ? IMG.neg : IMG.pos;
      roundBar(g, a, cy - bh / 2, w, bh, 4, r.value < 0 ? 'left' : 'right');

      g.fillStyle = IMG.ink;
      g.font = '700 19px Manrope';
      if (r.value < 0) { g.textAlign = 'right'; g.fillText(wFmtValue(metric, r.value), xv - 8, cy); }
      else { g.textAlign = 'left'; g.fillText(wFmtValue(metric, r.value), xv + 8, cy); }

      const dt = wFmtDelta(metric, r);
      if (dt) {
        g.textAlign = 'right';
        g.font = '600 17px Manrope';
        const pos = (metric.key === 'growth' || r.delta == null) ? null : +r.delta.toFixed(metric.key === 'er' ? 2 : wPd(metric));
        g.fillStyle = pos == null ? IMG.ink2 : pos > 0 ? IMG.good : pos < 0 ? IMG.bad : IMG.ink2;
        g.fillText(dt, xDeltaR, cy);
      }
    });

    if (metric.diverging && rows.length) {
      g.fillStyle = IMG.ink2;
      g.fillRect(Math.round(x0) - 1, top - 4, 2, n * L.row + 8);
    }
    const fy = top + n * L.row + 30;
    g.textAlign = 'left';
    g.fillStyle = IMG.muted;
    g.font = '500 17px Manrope';
    const wk = W_ST.period === 'week';
    const notes = {
      er: wk ? 'ER — лайки за неделю ÷ подписчики ÷ 7 × 100%: доля подписчиков, ставящих лайк за день.' : 'ER — лайки за период ÷ подписчики ÷ число дней × 100%: доля подписчиков, ставящих лайк за день.',
      views: wk ? 'Просмотры публикаций недели. Δ — изменение к прошлой неделе.' : `Просмотры публикаций за период. Δ — изменение к прошлому ${W_ST.period === 'month' ? 'месяцу' : 'кварталу'}.`,
      vpp: wk ? 'Просмотры на пост — просмотры недели ÷ число публикаций. Δ — изменение к прошлой неделе.' : `Просмотры на пост — просмотры за период ÷ число публикаций. Δ — изменение к прошлому ${W_ST.period === 'month' ? 'месяцу' : 'кварталу'}.`,
      subs: wk ? 'Подписчики на дату среза. Δ — изменение между срезами.' : `Подписчики на конец периода. Δ — изменение к прошлому ${W_ST.period === 'month' ? 'месяцу' : 'кварталу'}.`,
      growth: wk ? 'Прирост числа подписчиков за неделю. «было» — прирост прошлой недели.' : 'Прирост числа подписчиков за период. «было» — прирост прошлого периода.'
    };
    g.fillText(notes[metric.key], L.padX, fy);
    const nd = rows.some(r => r.prevRank == null && r.inPrev);
    const mvNote = wk
      ? (nd ? '▲▼ — смена места к прошлой неделе · н/д — за прошлую неделю нет данных' : '▲▼ — смена места в рейтинге к прошлой неделе')
      : (nd ? '▲▼ — смена места к прошлому периоду · н/д — за прошлый период нет данных' : '▲▼ — смена места в рейтинге к прошлому периоду');
    g.fillText(mvNote, L.padX, fy + 28);
    g.textAlign = 'right';
    g.fillText('Ямал-Медиа · аналитика', L.W - L.padX, fy + 28);
  }

  function allSpecs() {
    const out = [];
    let i = 0;
    for (const p of W_PLATFORMS) {
      for (const m of W_METRICS.filter(m => m.export)) {
        const spec = wBuildSpec(p, m);
        out.push({ spec, name: `${pad(++i)}_${p.short}_${m.file}_${wFileTag(W_ST.cur)}.png` });
      }
    }
    return out;
  }

  const canvasBlob = spec => new Promise(res => {
    const cv = document.createElement('canvas');
    drawCanvas(cv, spec);
    cv.toBlob(res, 'image/png');
  });

  async function downloadZip() {
    if (typeof window.JSZip !== 'function') {
      YMApp.toast('Библиотека JSZip не загружена');
      return;
    }
    await ensureReady();
    const zip = new window.JSZip();
    for (const { spec, name } of allSpecs()) {
      zip.file(name, await canvasBlob(spec));
    }
    saveBlob(await zip.generateAsync({ type: 'blob' }), `rating_${wFileTag(W_ST.cur)}.zip`);
  }

  async function downloadOne(p, m) {
    await ensureReady();
    if (m.export) {
      const it = allSpecs().find(x => x.spec.platform === p && x.spec.metric === m);
      saveBlob(await canvasBlob(it.spec), it.name);
    } else {
      const spec = wBuildSpec(p, m);
      saveBlob(await canvasBlob(spec), `${p.short}_${m.file}_${wFileTag(W_ST.cur)}.png`);
    }
  }

  /* ---------- 6-Sheet Excel Export ---------- */
  function wMatrixRows(m) {
    const names = [...new Set(wItemsOf(W_ST.cur).map(x => x.disp || normName(x.name)))];
    const rows = names.map(name => {
      const cells = W_PLATFORMS.map(p => {
        const x = W_ST.cur.items.find(y => y.platform === p.key && (y.disp || normName(y.name)) === name && wIncluded(y));
        return x && x[m.key] != null ? { v: x[m.key], x } : null;
      });
      const items = W_ST.cur.items.filter(y => (y.disp || normName(y.name)) === name && wIncluded(y));
      return { name, cells, total: wAgg(items)[m.key] };
    });
    const col = W_ST.mxSort;
    const val = r => col === 'total' ? r.total : col === 'name' ? null : (r.cells[col] ? r.cells[col].v : null);
    if (col === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    else rows.sort((a, b) => (val(b) ?? -Infinity) - (val(a) ?? -Infinity) || a.name.localeCompare(b.name, 'ru'));
    return rows;
  }

  function downloadXlsx() {
    if (typeof window.XLSX === 'undefined') {
      YMApp.toast('Библиотека XLSX не загружена');
      return;
    }
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const per = wLabelOf(W_ST.cur);
    const cmp = W_ST.prev ? wLabelOf(W_ST.prev) : 'без сравнения';
    const mkSheet = (title, head, rows, fmts, widths) => {
      const ws = XLSX.utils.aoa_to_sheet([[title], [`Период: ${per} · сравнение: ${cmp}`], [], head, ...rows]);
      const R = XLSX.utils.decode_range(ws['!ref']);
      for (let r = 4; r <= R.e.r; r++) {
        for (let c = 0; c < fmts.length; c++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })];
          if (cell && cell.t === 'n' && fmts[c]) cell.z = fmts[c];
        }
      }
      ws['!cols'] = widths.map(w => ({ wch: w }));
      return ws;
    };
    const N = '#,##0', P1 = '0.0%', D2 = '0.00', SG = '+#,##0;-#,##0;0';
    const snap = (v, d) => {
      if (v == null || !isFinite(v)) return null;
      const eps = 0.5 * Math.pow(10, -d);
      return (Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0) ? 0 : v;
    };
    const xInt = v => {
      if (v == null || !isFinite(v)) return null;
      const r = Math.round(v);
      return r === 0 ? 0 : r;
    };
    const xD2 = v => {
      const s = snap(v, 2);
      return s == null ? null : (s === 0 ? 0 : +s.toFixed(3));
    };
    const xPct = v => {
      const s = snap(v, 1);
      return s == null ? null : (s === 0 ? 0 : s / 100);
    };

    const sumRows = [{ label: 'Холдинг', p: null }].concat(W_PLATFORMS.map(p => ({ label: p.label, p }))).map(t => {
      const A = wAgg(wItemsOf(W_ST.cur, t.p ? t.p.key : null));
      const dv = wSummary(t.p ? t.p.key : null, wMetricOf('views')).delta;
      return [
        t.label, A.n, A.views, xPct(dv), A.pubs || null,
        xInt(A.vpp),
        xD2(A.er),
        A.subs || null, xInt(A.growth)
      ];
    });
    XLSX.utils.book_append_sheet(wb, mkSheet(
      'Итоги по площадкам',
      ['Площадка', 'Пабликов', 'Просмотры', 'Δ просмотров', 'Публикаций', 'Просмотров на пост', 'ER в день, %', 'Подписчики', 'Прирост подписчиков'],
      sumRows,
      [null, N, N, P1, N, N, D2, N, SG],
      [16, 10, 14, 13, 12, 18, 13, 13, 20]
    ), 'Итоги');

    const m = wMetricOf(W_ST.metric);
    for (const p of W_PLATFORMS) {
      const spec = wBuildSpec(p, m);
      const vSpec = new Map(wBuildSpec(p, wMetricOf('views')).rows.map(r => [r.name, r]));
      const eSpec = new Map(wBuildSpec(p, wMetricOf('er')).rows.map(r => [r.name, r]));
      const gSpec = new Map(wBuildSpec(p, wMetricOf('growth')).rows.map(r => [r.name, r]));
      const rows = spec.rows.map(r => {
        const x = r.raw, v = vSpec.get(r.name), e = eSpec.get(r.name), g = gSpec.get(r.name);
        return [
          r.rank, r.prevRank, r.disp || r.name, x.views,
          xPct(v && v.delta),
          x.pubs, xInt(x.vpp),
          x.likes, xD2(x.er),
          xD2(e && e.delta),
          x.subs, xInt(x.growth), xInt(g ? g.prevValue : null)
        ];
      });
      XLSX.utils.book_append_sheet(wb, mkSheet(
        `${p.label} · рейтинг: ${m.title}`,
        ['Место', 'Место пред.', 'Паблик', 'Просмотры', 'Δ просмотров', 'Публикаций', 'Просмотров на пост', 'Лайки', 'ER в день, %', 'Δ ER, п.п.', 'Подписчики', 'Прирост', 'Прирост пред.'],
        rows,
        [null, null, null, N, P1, N, N, N, D2, '+0.00;-0.00;0.00', N, SG, SG],
        [7, 11, 24, 12, 13, 11, 18, 9, 13, 11, 12, 10, 13]
      ), p.abbr);
    }

    const mx = wMatrixRows(m);
    XLSX.utils.book_append_sheet(wb, mkSheet(
      `Редакции × площадки: ${m.title}`,
      ['Редакция', ...W_PLATFORMS.map(p => p.abbr), 'Холдинг'],
      mx.map(r => [
        r.name,
        ...r.cells.map(c => c ? (m.key === 'er' ? xD2(c.v) : xInt(c.v)) : null),
        r.total == null ? null : (m.key === 'er' ? xD2(r.total) : xInt(r.total))
      ]),
      [null, ...Array(5).fill(m.key === 'er' ? D2 : m.key === 'growth' ? SG : N)],
      [24, 12, 12, 12, 12, 13]
    ), 'Редакции');

    XLSX.writeFile(wb, `rating_${wFileTag(W_ST.cur)}.xlsx`);
  }

  /* ---------- Weekly Line Chart (SVG) ---------- */
  function wNiceTicks(lo, hi, n) {
    if (lo === hi) hi = lo + (lo === 0 ? 1 : Math.abs(lo) * 0.1);
    const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => span / s <= n) || 10 * mag;
    const t0 = Math.floor(lo / step) * step, t1 = Math.ceil(hi / step) * step;
    const out = [];
    for (let t = t0; t <= t1 + step / 2; t += step) out.push(+t.toFixed(10));
    return out;
  }

  function wLineChart({ series, xs, cur, metric, width = 420, height = 150, onPick, tipTitle }) {
    const W = Math.max(220, Math.round(width)), H = Math.round(height), ml = 50, mr = 10, mt = 10, mb = 22;
    const all = series.flatMap(s => s.vals.filter(Boolean).map(v => v.y));
    const wrap = document.createElement('div');
    if (!all.length) {
      wrap.innerHTML = '<div class="soc-empty">нет данных</div>';
      return wrap;
    }
    let lo = Math.min(...all), hi = Math.max(...all);
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
    const ticks = wNiceTicks(lo, hi, 3);
    lo = ticks[0];
    hi = ticks[ticks.length - 1];
    const n = xs.length;
    const X = i => ml + (n === 1 ? (W - ml - mr) / 2 : i * (W - ml - mr) / (n - 1));
    const Y = v => mt + (hi - v) / (hi - lo) * (H - mt - mb);
    let s = `<svg class="soc-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tipTitle || '')}">`;
    if (cur != null) s += `<rect class="curw" x="${X(cur) - 14}" y="${mt}" width="28" height="${H - mt - mb}" rx="4"/>`;
    for (const t of ticks) {
      s += `<line class="${t === 0 && lo < 0 ? 'zero' : 'gl'}" x1="${ml}" x2="${W - mr}" y1="${Y(t)}" y2="${Y(t)}"/>` +
        `<text x="${ml - 6}" y="${Y(t) + 4}" text-anchor="end">${wFmtTick(metric, t)}</text>`;
    }
    const step = Math.ceil(n / 5);
    xs.forEach((l, i) => {
      if (i % step === 0 || i === n - 1) {
        s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle"${i === cur ? ' style="fill:var(--ink);font-weight:700"' : ''}>${esc(l)}</text>`;
      }
    });
    for (const se of series) {
      let d = '', pen = false;
      se.vals.forEach((v, i) => {
        if (v) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v.y).toFixed(1); pen = true; }
        else pen = false;
      });
      s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      se.vals.forEach((v, i) => {
        if (!v) return;
        const r = i === cur ? 5 : 3.5;
        s += v.partial
          ? `<circle cx="${X(i)}" cy="${Y(v.y)}" r="${r}" fill="var(--surface)" stroke="${se.c}" stroke-width="2"/>`
          : `<circle cx="${X(i)}" cy="${Y(v.y)}" r="${r}" fill="${se.c}" stroke="var(--surface)" stroke-width="1.5"/>`;
      });
    }
    s += `<line class="guide" x1="0" x2="0" y1="${mt}" y2="${H - mb}" style="display:none"/>`;
    s += `<rect x="${ml - 10}" y="0" width="${W - ml - mr + 20}" height="${H}" fill="transparent" style="cursor:${onPick ? 'pointer' : 'default'}"/></svg>`;
    wrap.innerHTML = s;
    const svg = wrap.firstChild, guide = svg.querySelector('.guide'), hit = svg.lastElementChild;
    const idxAt = e => {
      const r = svg.getBoundingClientRect();
      const px = (e.clientX - r.left) * W / (r.width || 1);
      return Math.max(0, Math.min(n - 1, Math.round((px - ml) / ((W - ml - mr) / Math.max(n - 1, 1)))));
    };
    hit.addEventListener('mousemove', e => {
      const i = idxAt(e);
      guide.setAttribute('x1', X(i));
      guide.setAttribute('x2', X(i));
      guide.style.display = '';
      const lines = series.map(se => {
        const v = se.vals[i];
        return `<div><i style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${se.c}"></i>${esc(se.label)}: <span style="color:#9fd8f2">${v ? wFmtValue(metric, v.y) : '—'}</span>${v && v.note ? ` <small>${esc(v.note)}</small>` : ''}</div>`;
      }).join('');
      YMApp.showTip(e, `<b>${esc(xs[i])}</b>${lines}${onPick && i !== cur ? '<div style="opacity:.7">клик — открыть этот период</div>' : ''}`);
    });
    hit.addEventListener('mouseleave', () => {
      guide.style.display = 'none';
      YMApp.hideTip();
    });
    if (onPick) hit.addEventListener('click', e => onPick(idxAt(e)));
    return wrap;
  }

  /* ---------- Weekly Shell & Rendering ---------- */
  function buildWeekShell() {
    if (ranksRO) {
      ranksRO.disconnect();
      ranksRO = null;
    }
    mountedMode = 'week';
    containerEl.innerHTML =
      '<div class="soc-root soc-week" data-mode="week">' +
        '<div id="socDrop" class="soc-drop" tabindex="0" role="button" hidden>' +
          '<b>Перетащите сюда файл еженедельного съёма (.xlsx)</b>' +
          '<small>или нажмите, чтобы выбрать. Файл читается прямо в браузере и никуда не отправляется.</small>' +
        '</div>' +
        '<input id="socFile" type="file" accept=".xlsx,.xlsm,.xls" hidden>' +
        '<div class="soc-toolbar">' +
          '<div class="soc-seg" id="socPerSeg" role="group" aria-label="Период">' +
            '<button type="button" data-p="week">Неделя</button>' +
            '<button type="button" data-p="month">Месяц</button>' +
            '<button type="button" data-p="quarter">Квартал</button>' +
          '</div>' +
          '<select id="socWWeek" class="soc-select" aria-label="Период"></select>' +
          '<label for="socWPrev">сравнить с</label>' +
          '<select id="socWPrev" class="soc-select"></select>' +
          '<details class="soc-res" id="socResBox">' +
            '<summary>Ресурсы <small id="socResCount"></small></summary>' +
            '<div class="soc-pop" id="socResCols"></div>' +
          '</details>' +
          '<input id="socWQ" class="soc-search" type="search" placeholder="Найти паблик" list="socWNames" autocomplete="off" aria-label="Найти паблик">' +
          '<datalist id="socWNames"></datalist>' +
          '<div class="soc-wactions">' +
            '<button id="socXlsBtn" class="soc-btn" type="button" title="Таблицы рейтинга, итоги и матрица — в Excel">Excel</button>' +
            '<button id="socPreviewBtn" class="soc-btn" type="button" title="Построить дашборд по файлу с компьютера — на сайт он не попадёт">Файл…</button>' +
            '<button id="socZipBtn" class="soc-btn primary" type="button">Скачать 12 PNG</button>' +
          '</div>' +
        '</div>' +
        '<div id="socWMsgs" class="soc-msgs"></div>' +
        '<div class="soc-tabsrow"><div class="soc-tabs" role="tablist" id="socWTabs"></div></div>' +
        '<section class="soc-wkpis" id="socWKpis" aria-label="Итоги"></section>' +
        '<p class="soc-kpi-sub" id="socAudienceNote" hidden></p>' +
        '<div class="soc-sec-h"><h2 id="socRankTitle">Рейтинг</h2><span id="socRankSub"></span>' +
          '<span class="soc-spacer"></span>' +
          '<div class="soc-seg" id="socSortSeg">Сортировка: ' +
            '<button type="button" data-sort="value" aria-pressed="true">по значению</button>' +
            '<button type="button" data-sort="delta" aria-pressed="false">по изменению</button>' +
          '</div>' +
        '</div>' +
        '<section class="soc-ranks" id="socWRanks"></section>' +
        '<div class="soc-sec-h"><h2 id="socMxTitle">Редакции × площадки</h2><span id="socMxSub"></span></div>' +
        '<section class="soc-panel"><div class="soc-mx-wrap" id="socWMatrix"></div></section>' +
        '<div class="soc-sec-h"><h2 id="socTrendTitle">Динамика</h2><span>сумма по выбранным пабликам · клик по точке — открыть период · полая точка — неполные данные</span></div>' +
        '<section class="soc-trend" id="socWTrend"></section>' +
        '<footer class="soc-footer">' +
          'ER — лайки ÷ подписчики ÷ число дней × 100%: какая доля подписчиков в среднем ставит лайк за день (аналог ER Page). ' +
          'Просмотры на пост — просмотры ÷ число публикаций. Подписчики — на конец периода (у месяца и квартала — на конец последней недели). ' +
          'Δ в итогах площадок считается по сопоставимым пабликам — тем, что есть в обоих периодах. ' +
          '▲▼ — смена места к периоду сравнения; «нов.» — паблика не было; «н/д» — был, но метрики за тот период нет. ' +
          'Месяц и квартал собираются из недель: неделя относится к месяцу, в который попадает её четверг.' +
        '</footer>' +
      '</div>';

    const fileInput = containerEl.querySelector('#socFile');
    const drop = containerEl.querySelector('#socDrop');
    drop.addEventListener('click', () => fileInput.click());
    drop.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) handleWeekFile(fileInput.files[0]);
      fileInput.value = '';
    });

    containerEl.querySelector('#socWWeek').onchange = e => {
      const idx = +e.target.value;
      const cur = W_ST.weeks[idx];
      if (!cur) return;
      if (W_ST.mode === 'local') {
        W_ST.cur = cur;
        W_ST.prev = prevWeekOf(cur);
        renderWeekContent();
      } else {
        const pv = prevWeekOf(cur);
        YMApp.setState({ patchParams: { w: wIso(cur.end), c: pv ? wIso(pv.end) : 'none' } });
      }
    };

    containerEl.querySelector('#socWPrev').onchange = e => {
      const v = +e.target.value;
      const pv = v < 0 ? null : W_ST.weeks[v];
      if (W_ST.mode === 'local') {
        W_ST.prev = pv;
        renderWeekContent();
      } else {
        YMApp.setState({ patchParams: { c: pv ? wIso(pv.end) : 'none' } });
      }
    };

    containerEl.querySelectorAll('#socPerSeg button').forEach(b => {
      b.onclick = () => {
        if (b.dataset.p === W_ST.period) return;
        if (W_ST.mode === 'local') {
          setWeekPeriod(b.dataset.p);
          renderWeekContent();
        } else {
          const nextWeeks = buildPeriods(W_ST.raw, b.dataset.p);
          const target = W_ST.cur ? W_ST.cur.end : null;
          const nextCur = (target && nextWeeks.find(w => w.start <= target && target <= w.end)) || nextWeeks[nextWeeks.length - 1];
          const ni = nextWeeks.indexOf(nextCur);
          const nextPrev = ni > 0 ? nextWeeks[ni - 1] : null;
          YMApp.setState({
            patchParams: {
              per: b.dataset.p,
              w: nextCur ? wIso(nextCur.end) : null,
              c: nextPrev ? wIso(nextPrev.end) : 'none'
            }
          });
        }
      };
    });

    containerEl.querySelector('#socPreviewBtn').onclick = () => fileInput.click();
    containerEl.querySelector('#socXlsBtn').onclick = () => {
      try { downloadXlsx(); } catch (e) { YMApp.toast('Не удалось собрать Excel'); }
    };
    containerEl.querySelector('#socZipBtn').onclick = async () => {
      const b = containerEl.querySelector('#socZipBtn');
      b.disabled = true;
      b.textContent = 'Собираю…';
      try { await downloadZip(); }
      catch (e) { YMApp.toast('Не удалось собрать архив PNG'); }
      finally { b.disabled = false; b.textContent = 'Скачать 12 PNG'; }
    };

    const qInput = containerEl.querySelector('#socWQ');
    qInput.addEventListener('input', () => {
      const rawVal = qInput.value.trim();
      W_ST.q = normName(rawVal).toLowerCase();
      lastWeekState.q = rawVal;
      if (W_ST.mode === 'local') {
        renderWRanks();
        renderWMatrix();
      } else {
        YMApp.setState({ patchParams: { q: rawVal || null } });
      }
      const namesEl = containerEl.querySelector('#socWNames');
      const exact = [...namesEl.options].find(o => o.value.toLowerCase() === W_ST.q);
      if (exact && document.activeElement === qInput && qInput.value.trim().toLowerCase() === exact.value.toLowerCase()) {
        openWeeklyCard(exact.value);
      }
    });

    qInput.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !W_ST.q || !W_ST.cur) return;
      e.preventDefault();
      const hits = [...new Set(
        W_ST.cur.items
          .filter(x => wIncluded(x) && ((x.disp || x.name).toLowerCase().includes(W_ST.q) || x.name.toLowerCase().includes(W_ST.q)))
          .map(x => x.disp || x.name)
      )];
      if (hits.length) openWeeklyCard(hits[0]);
    });

    containerEl.querySelectorAll('#socSortSeg button').forEach(b => {
      b.onclick = () => {
        W_ST.sort = b.dataset.sort;
        containerEl.querySelectorAll('#socSortSeg button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        renderWRanks();
      };
    });

    const ranksBox = containerEl.querySelector('#socWRanks');
    if (typeof ResizeObserver === 'function' && ranksBox) {
      let roT = null;
      ranksRO = new ResizeObserver(() => {
        if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week' || !W_ST.cur || !containerEl) return;
        const w = Math.round(ranksBox.clientWidth);
        if (!w || w === lastRanksBoxW) return;
        lastRanksBoxW = w;
        clearTimeout(roT);
        roT = setTimeout(() => {
          if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week' || !W_ST.cur || !containerEl) return;
          YMApp.hideTip();
          renderWRanks();
        }, 50);
      });
      ranksRO.observe(ranksBox);
    }
  }

  function prevWeekOf(w) {
    const i = W_ST.weeks.indexOf(w);
    return i > 0 ? W_ST.weeks[i - 1] : null;
  }

  function setWeekPeriod(kind, keepEnd) {
    W_ST.period = kind;
    W_ST.weeks = buildPeriods(W_ST.raw, kind);
    const target = keepEnd || (W_ST.cur ? W_ST.cur.end : null);
    W_ST.cur = (target && W_ST.weeks.find(w => w.start <= target && target <= w.end)) || W_ST.weeks[W_ST.weeks.length - 1];
    W_ST.prev = prevWeekOf(W_ST.cur);
  }

  function wPeriodNote() {
    if (W_ST.period === 'week' || !W_ST.cur) return null;
    const notes = [];
    if (W_ST.cur.partial) notes.push(`${wLabelOf(W_ST.cur)} — период ещё не закончился`);
    if (!wSumsComparable()) notes.push('периоды разной длины: просмотры и прирост сравниваются только по месту в рейтинге, Δ для них не считается');
    return notes.length ? notes.join('; ') + '.' : null;
  }

  function wShowMsgs(list) {
    const box = containerEl.querySelector('#socWMsgs');
    box.innerHTML = list.map(m => `<div class="soc-msg ${m.t}">${m.html}</div>`).join('');
    const backBtn = box.querySelector('#socBackPub');
    if (backBtn) backBtn.onclick = restorePublishedWeeks;
  }

  function fmtStamp(isoStr) {
    const d = new Date(isoStr);
    return isNaN(d) ? '' : d.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }

  function hydratePublishedWeeks(P) {
    const weeks = P.weeks.map(window.YMParser.fromJSON);
    weeks.forEach(w => w.items.forEach(wEnrich));
    const last = weeks[weeks.length - 1];
    const msgs = [{ t: 'info', html: `Данные по <b>${wHumanRange(last)}</b> · недель в истории: ${weeks.length} · обновлено ${fmtStamp(P.updated)}` }];
    (P.warnings || []).forEach(w => msgs.push({ t: 'warn', html: esc(w) }));
    W_ST.publishedRef = P;
    W_ST.mode = 'published';
    W_ST.raw = weeks;
    W_ST.baseMsgs = msgs;
    W_ST.cur = null;
    setWeekPeriod('week', last ? last.end : null);
  }

  function restorePublishedWeeks() {
    if (!YMApp.data.weeks) return;
    hydratePublishedWeeks(YMApp.data.weeks);
    YMApp.setState({ card: null });
  }

  async function handleWeekFile(file) {
    if (typeof window.XLSX === 'undefined' || !window.YMParser) {
      YMApp.toast('Парсер XLSX не загружен');
      return;
    }
    wShowMsgs([{ t: 'info', html: `Читаю «${esc(file.name)}»…` }]);
    try {
      await ensureReady();
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const res = window.YMParser.parseWorkbook(wb, window.XLSX);
      const msgs = [];
      res.errors.forEach(e => msgs.push({ t: 'err', html: esc(e) }));
      res.warns.forEach(e => msgs.push({ t: 'warn', html: esc(e) }));
      if (!res.weeks.length) {
        msgs.unshift({ t: 'err', html: 'В файле не нашлось ни одного листа недели. Ожидаются листы вида «21-27.09» с заголовками «Площадка | Ресурс | Публикаций | Просмотры | … | Подписчики | Прирост подписчиков».' });
        wShowMsgs(msgs);
        return;
      }
      res.weeks.forEach(w => w.items.forEach(wEnrich));
      W_ST.mode = 'local';
      const back = YMApp.data.weeks ? ' <button class="soc-btn sm" id="socBackPub" type="button">Вернуться к опубликованным данным</button>' : '';
      msgs.unshift({ t: 'warn', html: `Предпросмотр файла «${esc(file.name)}» — на сайте он не сохранён. Недель в файле: ${res.weeks.length}, текущая — <b>${wHumanRange(res.def)}</b>.${back}` });
      W_ST.raw = res.weeks;
      W_ST.cur = null;
      W_ST.baseMsgs = msgs;
      setWeekPeriod('week', res.def ? res.def.end : null);
      renderWeekContent();
    } catch (e) {
      wShowMsgs([{ t: 'err', html: 'Не удалось прочитать файл: ' + esc(e.message || e) }]);
    }
  }

  function wSetExcluded(cb) {
    const rawK = cb.dataset.k;
    const dispK = cb.dataset.dk;
    if (cb.checked) {
      W_ST.excluded.delete(rawK);
      if (dispK) W_ST.excluded.delete(dispK);
    } else {
      W_ST.excluded.add(rawK);
      if (dispK && dispK !== rawK) W_ST.excluded.delete(dispK);
    }
  }

  function renderWResources() {
    const all = new Map();
    for (const w of W_ST.raw) {
      for (const it of w.items) {
        if (!all.has(it.platform)) all.set(it.platform, new Set());
        all.get(it.platform).add(it.name);
      }
    }
    const inCur = new Set((W_ST.cur && W_ST.cur.items || []).map(x => wKey(x.platform, x.name)));
    const cols = containerEl.querySelector('#socResCols');
    cols.innerHTML = '';
    for (const p of W_PLATFORMS) {
      const names = [...(all.get(p.key) || [])];
      const order = new Map((W_ST.cur && W_ST.cur.items || []).filter(x => x.platform === p.key).map((x, i) => [x.name, i]));
      names.sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b, 'ru'));
      const col = document.createElement('div');
      col.className = 'soc-pop-col';
      col.innerHTML = `<h4><span><span class="soc-dot" style="--c:${wColor(p)}"></span> ${p.label}</span> <span>все / ни одного</span></h4>` +
        names.map(n => {
          const k = wKey(p.key, n);
          const dName = normName(n);
          const dk = wKey(p.key, dName);
          const na = !inCur.has(k);
          const isExcl = W_ST.excluded.has(k) || W_ST.excluded.has(dk);
          return `<label class="${na ? 'na' : ''}"><input type="checkbox" data-k="${esc(k)}" data-dk="${esc(dk)}" ${isExcl ? '' : 'checked'}> ${esc(dName)}${na ? ' <small>(нет данных)</small>' : ''}</label>`;
        }).join('');
      cols.appendChild(col);
    }
    cols.querySelectorAll('input[type=checkbox]').forEach(cb => {
      cb.onchange = () => {
        wSetExcluded(cb);
        saveExcluded(W_ST.excluded);
        updateWResCount();
        renderWeekContentOnly();
      };
    });
    cols.querySelectorAll('h4 > span:last-child').forEach(sp => {
      sp.onclick = () => {
        const boxes = [...sp.closest('.soc-pop-col').querySelectorAll('input')];
        const allOn = boxes.every(b => b.checked);
        boxes.forEach(b => {
          b.checked = !allOn;
          wSetExcluded(b);
        });
        saveExcluded(W_ST.excluded);
        updateWResCount();
        renderWeekContentOnly();
      };
    });
    const allDispNames = [...new Set(W_ST.raw.flatMap(w => w.items.map(x => x.disp || normName(x.name))))].sort((a, b) => a.localeCompare(b, 'ru'));
    containerEl.querySelector('#socWNames').innerHTML = allDispNames.map(n => `<option value="${esc(n)}">`).join('');
    updateWResCount();
  }

  function updateWResCount() {
    const items = (W_ST.cur && W_ST.cur.items) || [];
    containerEl.querySelector('#socResCount').textContent = `${items.filter(wIncluded).length} из ${items.length}`;
  }

  function fillWSelects() {
    const weekSel = containerEl.querySelector('#socWWeek');
    weekSel.innerHTML = W_ST.weeks.map((w, i) => `<option value="${i}">${esc(wLabelOf(w))}</option>`).reverse().join('');
    weekSel.value = String(W_ST.weeks.indexOf(W_ST.cur));

    const ci = W_ST.weeks.indexOf(W_ST.cur);
    const prevSel = containerEl.querySelector('#socWPrev');
    prevSel.innerHTML = ['<option value="-1">— не сравнивать</option>'].concat(
      W_ST.weeks.map((w, i) => i === ci ? '' : `<option value="${i}">${esc(wLabelOf(w))}</option>`).reverse()
    ).join('');
    prevSel.value = String(W_ST.prev ? W_ST.weeks.indexOf(W_ST.prev) : -1);
  }

  function dHtml(m, v) {
    if (v == null || !isFinite(v)) return '';
    if (m.kind === 'pct') {
      const r = +v.toFixed(wPd(m));
      return `<span class="soc-d ${wDir(v, wPd(m))}">${r > 0 ? '▲ ' : r < 0 ? '▼ ' : ''}${wPctFmt(m)(Math.abs(r))} %</span>`;
    }
    if (m.kind === 'pp') {
      const r = +v.toFixed(2);
      return `<span class="soc-d ${wDir(v, 2)}">${r > 0 ? '▲ ' : r < 0 ? '▼ ' : ''}${nf2.format(Math.abs(r))} п.п.</span>`;
    }
    return `<span class="soc-d flat">было ${wSigned(v, nf0.format)}</span>`;
  }

  function renderWTabs() {
    const tabsEl = containerEl.querySelector('#socWTabs');
    tabsEl.innerHTML = W_TAB_ORDER.map(k =>
      `<button role="tab" type="button" data-m="${k}" aria-selected="${W_ST.metric === k ? 'true' : 'false'}">${esc(wMetricOf(k).tab)}</button>`
    ).join('');
    tabsEl.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        W_ST.metric = b.dataset.m;
        savePref('ym-metric', W_ST.metric);
        if (W_ST.mode === 'local') {
          renderWeekContentOnly();
        } else {
          YMApp.setState({ patchParams: { m: W_ST.metric } });
        }
      };
    });

    const m = wMetricOf(W_ST.metric);
    containerEl.querySelector('#socRankTitle').textContent = `${m.title}: рейтинг за ${W_ST.period === 'week' ? wHumanRange(W_ST.cur) : wLowerFirst(wLabelOf(W_ST.cur))}`;
    containerEl.querySelector('#socMxSub').textContent = (W_SHARE_WORD[m.key] ? `% — доля площадки в ${W_SHARE_WORD[m.key]} редакции · ` : '') + 'цвет — место паблика среди своей площадки · клик по заголовку — сортировка';
    containerEl.querySelector('#socRankSub').textContent = W_ST.prev ? `Δ и ▲▼ — к ${W_ST.period === 'week' ? wHumanRange(W_ST.prev) : wLowerFirst(wLabelOf(W_ST.prev))}` : 'без сравнения';
    containerEl.querySelector('#socMxTitle').textContent = `Редакции × площадки: ${m.title.toLowerCase()}`;
    containerEl.querySelector('#socTrendTitle').textContent = `${m.title}: динамика по ${W_ST.period === 'week' ? 'неделям' : W_ST.period === 'month' ? 'месяцам' : 'кварталам'}`;
    containerEl.querySelectorAll('#socPerSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === W_ST.period ? 'true' : 'false'));
  }

  function renderWKpis() {
    const m = wMetricOf(W_ST.metric);
    const notes = [];
    if (W_ST.cur && W_ST.cur.audienceNote) notes.push('Срез подписчиков · ' + W_ST.cur.audienceNote);
    if ((m.key === 'subs' || m.key === 'growth') && W_ST.prev && W_ST.prev.audienceNote) notes.push('Срез для сравнения · ' + W_ST.prev.audienceNote);
    const noteEl = containerEl.querySelector('#socAudienceNote');
    noteEl.textContent = notes.join(' ');
    noteEl.hidden = !notes.length;

    const tiles = [{ label: 'Холдинг', p: null }].concat(W_PLATFORMS.map(p => ({ label: p.label, p })));
    containerEl.querySelector('#socWKpis').innerHTML = tiles.map(t => {
      const s = wSummary(t.p ? t.p.key : null, m);
      const coverage = n => (n > 0 && n < s.n) ? ` по ${n} из ${s.n}` : '';
      const audience = s.A.nSubs ? `${nf0.format(s.A.subs)} подписч.${coverage(s.A.nSubs)}` : 'подписчики н/д';
      const metricCoverage = m.key === 'subs' ? coverage(s.A.nSubs) : m.key === 'growth' ? coverage(s.A.nGrowth) : '';
      let share = '';
      if (!t.p && W_SHARE_WORD[m.key] && s.value) {
        const parts = W_PLATFORMS.map(p => ({ p, v: wAgg(wItemsOf(W_ST.cur, p.key))[m.key] || 0 }));
        share = `<div class="soc-share" title="Доля площадок в ${W_SHARE_WORD[m.key]} холдинга">${parts.map(x => `<i style="--c:${wColor(x.p)};width:${x.v / s.value * 100}%"></i>`).join('')}</div>` +
          `<div class="soc-share-l">${parts.map(x => `<span><span class="soc-dot" style="--c:${wColor(x.p)};width:7px;height:7px"></span>${x.p.abbr} ${nf0.format(x.v / s.value * 100)}%</span>`).join('')}</div>`;
      }
      return `<div class="soc-wkpi${t.p ? '' : ' total'}" ${t.p ? `style="--c:${wColor(t.p)}"` : ''}>` +
        `<div class="soc-wkpi-h">${t.p ? '<span class="soc-dot"></span>' : ''}${esc(t.label)}</div>` +
        (s.n
          ? `<div class="soc-hero"><span class="v">${s.value == null ? '—' : wFmtValue(m, s.value)}</span>${dHtml(m, s.delta)}</div>` +
            `<div class="soc-kpi-sub">${esc(m.hero)}${metricCoverage} · ${s.n} паблик${wPlural(s.n)}${m.key === 'subs' ? '' : ` · ${audience}`}</div>${share}`
          : '<div class="soc-kpi-sub" style="margin-top:8px">нет данных за период</div>') +
      `</div>`;
    }).join('');
  }

  const wMatchQ = r => W_ST.q && (
    (r.disp || normName(r.name)).toLowerCase().includes(W_ST.q) ||
    r.name.toLowerCase().includes(W_ST.q)
  );

  function wRowTip(r, m) {
    const x = r.raw;
    const parts = [
      `<b>${r.rank}. ${esc(r.disp || r.name)}</b>`,
      `${esc(m.title)}: <span style="color:#9fd8f2">${wFmtValue(m, r.value)}</span>`
    ];
    if (r.prevValue != null) parts.push(`пред. период: ${wFmtValue(m, r.prevValue)} (место ${r.prevRank})`);
    parts.push(`просмотры ${x.views == null ? '—' : nf0.format(x.views)} · постов ${x.pubs ?? '—'} · на пост ${x.vpp == null ? '—' : nf0.format(x.vpp)}`);
    parts.push(`лайки ${x.likes == null ? '—' : nf0.format(x.likes)} · подписчики ${x.subs == null ? '—' : nf0.format(x.subs)}`);
    return parts.join('<br>');
  }

  function renderWRanks() {
    const box = containerEl.querySelector('#socWRanks');
    if (!box) return;
    box.innerHTML = '';
    const m = wMetricOf(W_ST.metric);
    const later = [];
    for (const p of W_PLATFORMS) {
      const spec = wBuildSpec(p, m);
      const panel = document.createElement('div');
      panel.className = 'soc-panel';
      panel.style.setProperty('--c', wColor(p));
      const head = document.createElement('div');
      head.className = 'soc-rank-h';
      head.innerHTML = `<h3><span class="soc-dot"></span>${esc(p.label)}</h3><span style="color:var(--muted);font-size:12.5px">${spec.rows.length} паблик${wPlural(spec.rows.length)} · ${esc(wUnitOf(m))}</span>`;
      const pbtn = document.createElement('button');
      pbtn.className = 'soc-btn sm';
      pbtn.type = 'button';
      pbtn.textContent = 'PNG';
      pbtn.title = 'Скачать эту картинку в формате для рассылки';
      pbtn.onclick = () => downloadOne(p, m);
      head.appendChild(pbtn);
      panel.appendChild(head);

      if (!spec.rows.length) {
        panel.insertAdjacentHTML('beforeend', '<div class="soc-empty">Нет данных по выбранным пабликам за этот период</div>');
        box.appendChild(panel);
        continue;
      }

      let rows = spec.rows.slice();
      if (W_ST.sort === 'delta') {
        const dv = r => m.key === 'growth' ? (r.prevValue == null ? null : r.value - r.prevValue) : r.delta;
        rows.sort((a, b) => (dv(b) ?? -Infinity) - (dv(a) ?? -Infinity));
      }
      const vals = spec.rows.map(r => r.value);
      let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
      if (hi === lo) hi = lo + 1;
      const grid = document.createElement('div');
      grid.className = 'soc-rows' + (W_ST.q ? ' dimmed' : '');
      panel.appendChild(grid);
      box.appendChild(panel);

      later.push(() => {
        let padL, padR, pos, z;
        const setScale = (l, r) => {
          padL = l; padR = r;
          pos = v => padL + (v - lo) / (hi - lo) * (100 - padL - padR);
          z = pos(0);
        };
        const paint = () => {
          grid.innerHTML =
            `<div class="hd r">#</div><div class="hd"></div><div class="hd">паблик</div><div class="hd"></div><div class="hd r">${W_ST.prev ? 'к ' + esc(wShortOf(W_ST.prev)) : ''}</div>` +
            rows.map(r => {
              const mv = wMoveOf(r), v = pos(r.value);
              const dName = r.disp || normName(r.name);
              const bar = r.value < 0
                ? `<div class="soc-bar neg" style="left:${v}%;width:${Math.max(z - v, 0.4)}%"></div><span class="soc-val" style="right:${100 - v + 1}%">${wFmtValue(m, r.value)}</span>`
                : `<div class="soc-bar pos" style="left:${z}%;width:${r.value === 0 ? 0 : Math.max(v - z, 0.4)}%"></div><span class="soc-val" style="left:calc(${v}% + 6px)">${wFmtValue(m, r.value)}</span>`;
              const dcls = m.key === 'growth' ? 'flat' : wDir(r.delta, m.key === 'er' ? 2 : wPd(m));
              return `<div class="soc-row${wMatchQ(r) ? ' hit' : ''}" data-i="${spec.rows.indexOf(r)}">` +
                `<div class="rk">${r.rank}</div>` +
                `<div class="mv ${mv.cls}">${mv.t}</div>` +
                `<div><button class="soc-nmb" type="button" data-name="${esc(dName)}" title="Открыть карточку паблика">${esc(dName)}</button></div>` +
                `<div><div class="soc-track">${lo < 0 ? `<div class="zl" style="left:${z}%"></div>` : ''}${bar}</div></div>` +
                `<div class="dl ${dcls}">${wFmtDelta(m, r)}</div>` +
              `</div>`;
            }).join('');
        };

        setScale(lo < 0 ? 16 : 0, 22);
        paint();

        const firstTrack = grid.querySelector('.soc-track');
        const tw = firstTrack ? firstTrack.clientWidth : 0;
        if (tw && tw < 170) {
          grid.classList.add('narrow');
          setScale(0, 6);
          paint();
        } else if (tw) {
          const fr = v => (v - lo) / (hi - lo);
          const labW = [...grid.querySelectorAll('.soc-row')].map(el => {
            const vel = el.querySelector('.soc-val');
            return (vel ? vel.offsetWidth : 0) / tw * 100;
          });
          let needL = lo < 0 ? 16 : 0;
          rows.forEach((r, i) => { if (r.value < 0) needL = Math.max(needL, labW[i] + 1); });
          needL = Math.min(needL, 45);
          let needR = 22;
          rows.forEach((r, i) => {
            const f = fr(r.value);
            if (r.value >= 0 && f > 0) {
              const Lwidth = labW[i] + 600 / tw + 1;
              needR = Math.max(needR, 100 - needL - (100 - needL - Lwidth) / f);
            }
          });
          needR = Math.min(needR, 70);
          if (needL !== padL || needR !== padR) {
            setScale(needL, needR);
            paint();
          }
        }

        grid.querySelectorAll('.soc-row').forEach(el => {
          const r = spec.rows[+el.dataset.i];
          el.addEventListener('mousemove', e => YMApp.showTip(e, wRowTip(r, m)));
          el.addEventListener('mouseleave', YMApp.hideTip);
        });
        grid.querySelectorAll('.soc-nmb').forEach(b => {
          b.onclick = () => {
            YMApp.hideTip();
            openWeeklyCard(b.dataset.name);
          };
        });
      });
    }
    later.forEach(f => f());
    lastRanksBoxW = Math.round(box.clientWidth);
  }

  function renderWMatrix() {
    const m = wMetricOf(W_ST.metric);
    const rows = wMatrixRows(m);
    const pct = W_PLATFORMS.map((p, ci) => {
      const vs = rows.map(r => r.cells[ci] && r.cells[ci].v).filter(v => v != null).sort((a, b) => a - b);
      return v => vs.length < 2 ? 1 : vs.indexOf(v) / (vs.length - 1);
    });
    const tv = rows.map(r => r.total).filter(v => v != null).sort((a, b) => a - b);
    const tp = v => tv.length < 2 ? 1 : tv.indexOf(v) / (tv.length - 1);
    const shade = (c, t) => `background:color-mix(in srgb, ${c} ${Math.round(4 + t * 30)}%, transparent)`;
    const th = (k, html) => `<th data-k="${k}" class="${String(W_ST.mxSort) === String(k) ? 'on' : ''}">${html}${String(W_ST.mxSort) === String(k) ? ' ↓' : ''}</th>`;
    const showShare = !!W_SHARE_WORD[m.key];

    let h = `<table class="soc-mx${W_ST.q ? ' dimmed' : ''}"><thead><tr>${th('name', 'Редакция')}${W_PLATFORMS.map((p, i) => th(i, `<span class="soc-dot" style="--c:${wColor(p)}"></span>${p.abbr}`)).join('')}${th('total', 'Холдинг')}</tr></thead><tbody>`;
    h += rows.map(r => {
      const hit = W_ST.q && r.name.toLowerCase().includes(W_ST.q);
      return `<tr class="${hit ? 'hit' : ''}"><td><button class="soc-nmb" type="button" data-name="${esc(r.name)}">${esc(r.name)}</button></td>` +
        r.cells.map((c, i) => c
          ? `<td style="${shade(wColor(W_PLATFORMS[i]), pct[i](c.v))}">${wFmtValue(m, c.v)}${showShare && r.total ? `<span class="sh">${nf0.format(c.v / r.total * 100)}%</span>` : ''}</td>`
          : '<td class="na">—</td>').join('') +
        `<td class="tot" style="${r.total == null ? '' : shade('var(--accent)', tp(r.total))}">${r.total == null ? '—' : wFmtValue(m, r.total)}</td></tr>`;
    }).join('');
    h += '</tbody></table>';
    const box = containerEl.querySelector('#socWMatrix');
    box.innerHTML = h;
    box.querySelectorAll('th').forEach(t => {
      t.onclick = () => {
        const k = t.dataset.k;
        W_ST.mxSort = (k === 'name' || k === 'total') ? k : +k;
        renderWMatrix();
      };
    });
    box.querySelectorAll('.soc-nmb').forEach(b => {
      b.onclick = () => openWeeklyCard(b.dataset.name);
    });
  }

  function wTrendSeries(pkey, metric) {
    const has = x => metric.key === 'er' ? (x.likes != null && x.subs) : metric.key === 'vpp' ? (x.views != null && x.pubs) : x[metric.key] != null;
    const per = W_ST.weeks.map(w => {
      const items = wItemsOf(w, pkey).filter(has);
      return { y: wAgg(items)[metric.key], n: items.length, w };
    });
    const max = Math.max(...per.map(v => v.n));
    return per.map(v => (v.y == null || !v.n)
      ? null
      : {
        y: v.y,
        partial: v.n < max || !!v.w.partial,
        note: (v.w.partial ? 'неполный период · ' : '') + (v.n < max ? `данные по ${v.n} из ${max}` : `${v.n} паблик${wPlural(v.n)}`)
      });
  }

  function sharePanel(m) {
    const panel = document.createElement('div');
    panel.className = 'soc-panel soc-wide';
    const ci = W_ST.weeks.indexOf(W_ST.cur);
    const data = W_ST.weeks.map(w => {
      const parts = W_PLATFORMS.map(p => ({ p, v: wAgg(wItemsOf(w, p.key))[m.key] || 0 }));
      return { w, parts, tot: parts.reduce((s, x) => s + x.v, 0) };
    });
    panel.innerHTML = `<h3>Доля площадок в ${W_SHARE_WORD[m.key]} холдинга</h3><div class="soc-sub">${W_PLATFORMS.map(p => `<span style="white-space:nowrap;margin-right:12px"><span class="soc-dot" style="--c:${wColor(p)}"></span> ${p.label}</span>`).join('')}</div>` +
      `<div class="soc-stk">${data.map((d, i) => `<div class="lb${i === ci ? ' on' : ''}">${esc(wShortOf(d.w))}</div><div class="bars" data-i="${i}">${d.parts.map(x => `<i style="--c:${wColor(x.p)};width:${d.tot ? x.v / d.tot * 100 : 0}%"></i>`).join('')}</div><div class="tt">${wCompact(d.tot)}</div>`).join('')}</div>`;
    panel.querySelectorAll('.bars').forEach(el => {
      const d = data[+el.dataset.i];
      el.addEventListener('mousemove', e => {
        YMApp.showTip(e, `<b>${esc(wLabelOf(d.w))}</b>` + d.parts.map(x =>
          `<div><i style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${wColor(x.p)}"></i>${x.p.label}: <span style="color:#9fd8f2">${d.tot ? nf1.format(x.v / d.tot * 100) : 0}%</span> · ${nf0.format(x.v)}</div>`
        ).join(''));
      });
      el.addEventListener('mouseleave', YMApp.hideTip);
    });
    return panel;
  }

  function pickWeekIdx(i) {
    if (i === W_ST.weeks.indexOf(W_ST.cur)) return;
    const cur = W_ST.weeks[i];
    if (!cur) return;
    YMApp.hideTip();
    if (W_ST.mode === 'local') {
      W_ST.cur = cur;
      W_ST.prev = prevWeekOf(cur);
      renderWeekContent();
    } else {
      const pv = prevWeekOf(cur);
      YMApp.setState({ patchParams: { w: wIso(cur.end), c: pv ? wIso(pv.end) : 'none' } });
    }
  }

  function renderWTrend() {
    const box = containerEl.querySelector('#socWTrend');
    box.innerHTML = '';
    const m = wMetricOf(W_ST.metric);
    const ci = W_ST.weeks.indexOf(W_ST.cur);
    const xs = W_ST.weeks.map(wShortOf);
    const later = [];
    for (const p of W_PLATFORMS) {
      const vals = wTrendSeries(p.key, m);
      const panel = document.createElement('div');
      panel.className = 'soc-panel';
      panel.style.setProperty('--c', wColor(p));
      const now = vals[ci];
      panel.innerHTML = `<h3><span class="soc-dot"></span>${esc(p.label)}<span class="soc-now">${now ? wFmtValue(m, now.y) : '—'}</span></h3>`;
      box.appendChild(panel);
      later.push(() => {
        const w = Math.max(220, panel.clientWidth - 24);
        panel.appendChild(wLineChart({
          series: [{ label: p.label, c: wColor(p), vals }],
          xs,
          cur: ci,
          metric: m,
          width: w,
          height: Math.max(130, w * 0.48),
          onPick: i => pickWeekIdx(i),
          tipTitle: `${p.label}: ${m.title}`
        }));
      });
    }
    later.forEach(f => f());
    if (W_SHARE_WORD[m.key]) box.appendChild(sharePanel(m));
  }

  function openWeeklyCard(rawCardId) {
    if (!W_ST.cur || !W_ST.weeks.length) return;
    const targetName = normName(rawCardId);
    const matchItem = x => (x.disp || normName(x.name)) === targetName;
    const where = W_PLATFORMS.filter(p => W_ST.weeks.some(w => w.items.some(x => x.platform === p.key && matchItem(x))));
    if (!where.length) {
      YMApp.closeDrawer();
      return;
    }

    const ci = W_ST.weeks.indexOf(W_ST.cur);
    const xs = W_ST.weeks.map(wShortOf);
    const sums = wSumsComparable();

    const rowsHtml = where.map(p => {
      const x = W_ST.cur.items.find(y => y.platform === p.key && matchItem(y));
      const pv = W_ST.prev && W_ST.prev.items.find(y => y.platform === p.key && matchItem(y));
      const dot = `<span class="soc-dot" style="--c:${wColor(p)};margin-right:6px"></span>${esc(p.label)}`;
      if (!x) return `<tr><td>${dot}</td><td colspan="5" class="none">нет данных за период</td></tr>`;
      const rk = k => {
        const l = wRankList(W_ST.cur, p.key, k);
        const r = l.find(y => matchItem(y));
        return r ? `<small class="pl">место ${r.rank} из ${l.length}</small>` : '';
      };
      const pctD = (a, b, ok) => (ok && a != null && b) ? (a - b) / b * 100 : null;
      const dv = pctD(x.views, pv && pv.views, sums);
      const dp = pctD(x.vpp, pv && pv.vpp, true);
      const de = (x.er != null && pv && pv.er != null) ? x.er - pv.er : null;
      return `<tr><td>${dot}</td>` +
        `<td>${x.views == null ? '—' : nf0.format(x.views)}${dv == null ? '' : `<small class="soc-d ${wDir(dv, 1)}">${wSigned(dv, nf1.format)} %</small>`}${rk('views')}</td>` +
        `<td>${x.vpp == null ? '—' : nf0.format(x.vpp)}${dp == null ? '' : `<small class="soc-d ${wDir(dp, 1)}">${wSigned(dp, nf1.format)} %</small>`}${rk('vpp')}</td>` +
        `<td>${x.er == null ? '—' : nf2.format(x.er) + ' %'}${de == null ? '' : `<small class="soc-d ${wDir(de, 2)}">${wSigned(de, nf2.format)} п.п.</small>`}${rk('er')}</td>` +
        `<td>${x.growth == null ? '—' : wSigned(x.growth, nf0.format)}${sums && pv && pv.growth != null ? `<small class="soc-d flat">было ${wSigned(pv.growth, nf0.format)}</small>` : ''}${rk('growth')}</td>` +
        `<td>${x.subs == null ? '—' : nf0.format(x.subs)}${rk('subs')}<small class="pl">${x.pubs ?? '—'} пост.</small></td></tr>`;
    }).join('');

    const bodyHtml =
      '<div class="soc-drawer-body">' +
        '<div class="soc-panel"><h3>Период по площадкам</h3>' +
          `<div class="soc-mx-wrap"><table class="soc-drawer-tbl"><thead><tr><th>Площадка</th><th>Просмотры</th><th>На пост</th><th>ER в день</th><th>Прирост</th><th>Подписчики</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>` +
        '</div>' +
        '<div id="socWCardCharts"></div>' +
      '</div>';

    const subtitle = `${wLabelOf(W_ST.cur)}${W_ST.prev ? ' · сравнение с ' + wShortOf(W_ST.prev) : ''}`;
    const drawerEl = YMApp.openDrawer(targetName, subtitle, bodyHtml, { cardId: targetName });
    if (!drawerEl) return;

    const charts = drawerEl.querySelector('#socWCardCharts');
    W_ST.cardMetric = W_ST.cardMetric || W_ST.metric;

    const drawCharts = () => {
      const m = wMetricOf(W_ST.cardMetric);
      charts.innerHTML =
        `<div class="soc-panel"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">` +
          `<h3 style="margin:0">Динамика</h3><span class="soc-spacer"></span>` +
          `<div class="soc-seg" id="socWCardSeg">${W_TAB_ORDER.map(k => `<button type="button" data-m="${k}" aria-pressed="${k === W_ST.cardMetric ? 'true' : 'false'}">${esc(wMetricOf(k).tab)}</button>`).join('')}</div>` +
        `</div><div class="soc-sub">у каждой площадки своя шкала</div><div class="soc-cm"></div></div>`;
      const grid = charts.querySelector('.soc-cm');
      const later = [];
      for (const p of where) {
        const vals = W_ST.weeks.map(w => {
          const x = w.items.find(y => y.platform === p.key && matchItem(y));
          return x && x[m.key] != null ? { y: x[m.key], partial: !!w.partial } : null;
        });
        const cell = document.createElement('div');
        cell.style.setProperty('--c', wColor(p));
        const now = vals[ci];
        cell.innerHTML = `<h4><span class="soc-dot"></span>${esc(p.label)}<span class="soc-now">${now ? wFmtValue(m, now.y) : '—'}</span></h4>`;
        grid.appendChild(cell);
        later.push(() => {
          const w = Math.max(220, cell.clientWidth || 250);
          cell.appendChild(wLineChart({
            series: [{ label: p.label, c: wColor(p), vals }],
            xs,
            cur: ci,
            metric: m,
            width: w,
            height: Math.max(120, w * 0.45),
            tipTitle: `${targetName}, ${p.label}: ${m.title}`
          }));
        });
      }
      later.forEach(f => f());
      YMApp.bindTips(charts);
      charts.querySelectorAll('#socWCardSeg button').forEach(b => {
        b.onclick = () => {
          W_ST.cardMetric = b.dataset.m;
          drawCharts();
        };
      });
    };
    drawCharts();
  }

  function renderWeekContentOnly() {
    renderWTabs();
    renderWKpis();
    renderWRanks();
    renderWMatrix();
    renderWTrend();
  }

  function renderWeekContent() {
    const extra = wPeriodNote();
    wShowMsgs(extra ? W_ST.baseMsgs.concat([{ t: 'warn', html: esc(extra) }]) : W_ST.baseMsgs);
    fillWSelects();
    renderWResources();
    renderWeekContentOnly();
  }

  function renderWeekMode(state, data) {
    if (!data.weeks || !data.weeks.weeks || !data.weeks.weeks.length) {
      containerEl.innerHTML = '<div class="soc-card"><div class="soc-empty">Недельные данные соцсетей не загружены.</div></div>';
      return;
    }

    W_ST.excluded = loadExcluded();

    if (W_ST.mode !== 'local' && W_ST.publishedRef !== data.weeks) {
      hydratePublishedWeeks(data.weeks);
    }

    if (W_ST.mode === 'published') {
      const rawPer = state.params.get('per');
      const validPer = ['week', 'month', 'quarter'].includes(rawPer)
        ? rawPer
        : (lastRenderedMode !== 'week' ? lastWeekState.per : 'week');

      if (W_ST.period !== validPer || !W_ST.weeks.length) {
        setWeekPeriod(validPer);
      }

      const rawW = state.params.get('w');
      let targetCur = rawW ? W_ST.weeks.find(x => wIso(x.end) === rawW) : null;
      if (!targetCur && lastRenderedMode !== 'week' && lastWeekState.w) {
        targetCur = W_ST.weeks.find(x => wIso(x.end) === lastWeekState.w);
      }
      if (!targetCur) targetCur = W_ST.weeks[W_ST.weeks.length - 1];
      W_ST.cur = targetCur;

      const rawC = state.params.get('c');
      let targetPrev;
      if (rawC === 'none') {
        targetPrev = null;
      } else if (rawC) {
        const foundC = W_ST.weeks.find(x => wIso(x.end) === rawC);
        targetPrev = (foundC && foundC !== W_ST.cur) ? foundC : prevWeekOf(W_ST.cur);
      } else if (lastRenderedMode !== 'week' && lastWeekState.c) {
        if (lastWeekState.c === 'none') targetPrev = null;
        else {
          const foundLastC = W_ST.weeks.find(x => wIso(x.end) === lastWeekState.c);
          targetPrev = (foundLastC && foundLastC !== W_ST.cur) ? foundLastC : prevWeekOf(W_ST.cur);
        }
      } else {
        targetPrev = prevWeekOf(W_ST.cur);
      }
      W_ST.prev = targetPrev;

      const rawM = state.params.get('m');
      const validM = W_TAB_ORDER.includes(rawM)
        ? rawM
        : (lastRenderedMode !== 'week' && W_TAB_ORDER.includes(lastWeekState.m)
          ? lastWeekState.m
          : (W_TAB_ORDER.includes(loadPref('ym-metric', 'views')) ? loadPref('ym-metric', 'views') : 'views'));
      W_ST.metric = validM;

      const rawQ = state.params.has('q')
        ? (state.params.get('q') || '')
        : (lastRenderedMode !== 'week' ? (lastWeekState.q || '') : '');

      lastWeekState.per = W_ST.period;
      lastWeekState.w = wIso(W_ST.cur.end);
      lastWeekState.c = W_ST.prev ? wIso(W_ST.prev.end) : 'none';
      lastWeekState.m = W_ST.metric;
      lastWeekState.q = rawQ;

      const nextParams = new URLSearchParams();
      nextParams.set('per', W_ST.period);
      nextParams.set('w', lastWeekState.w);
      nextParams.set('c', lastWeekState.c);
      nextParams.set('m', W_ST.metric);
      if (rawQ) nextParams.set('q', rawQ);

      if (nextParams.toString() !== state.params.toString()) {
        lastRenderedMode = 'week';
        YMApp.setState({ params: nextParams });
        return;
      }
      W_ST.q = normName(rawQ.trim()).toLowerCase();
    }

    lastRenderedMode = 'week';

    if (mountedMode !== 'week' || !containerEl.querySelector('.soc-root.soc-week')) {
      buildWeekShell();
    }

    const qInput = containerEl.querySelector('#socWQ');
    if (qInput && document.activeElement !== qInput) {
      qInput.value = lastWeekState.q || '';
    }
    containerEl.querySelectorAll('#socSortSeg button').forEach(b =>
      b.setAttribute('aria-pressed', b.dataset.sort === W_ST.sort ? 'true' : 'false')
    );

    renderWeekContent();
    ensureReady();
  }

  /* ============================================================================
     SPA REGISTRATION & GLOBAL LISTENERS
     ============================================================================ */
  function bindGlobalListenersOnce() {
    if (globalListenersBound) return;
    globalListenersBound = true;

    document.addEventListener('click', e => {
      if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week') return;
      const box = document.getElementById('socResBox');
      if (box && box.open && !box.contains(e.target)) box.open = false;
    });

    document.addEventListener('dragover', e => {
      if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week') return;
      e.preventDefault();
      const drop = document.getElementById('socDrop');
      if (drop) drop.classList.add('over');
    });

    document.addEventListener('dragleave', e => {
      if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week') return;
      const drop = document.getElementById('socDrop');
      if (drop && e.target === drop) drop.classList.remove('over');
    });

    document.addEventListener('drop', e => {
      if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week') return;
      e.preventDefault();
      const drop = document.getElementById('socDrop');
      if (drop) drop.classList.remove('over');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleWeekFile(f);
    });

    let lastW = window.innerWidth;
    let rsT = null;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(rsT);
      rsT = setTimeout(() => {
        if (YMApp.state.tab !== 'social' || YMApp.state.mode !== 'week' || !W_ST.cur || !containerEl) return;
        YMApp.hideTip();
        renderWRanks();
        renderWTrend();
        if (YMApp.state.card) openWeeklyCard(YMApp.state.card);
      }, 60);
    });
  }

  function mount(el) {
    if (ranksRO) {
      ranksRO.disconnect();
      ranksRO = null;
    }
    containerEl = el;
    mountedMode = null;
    bindGlobalListenersOnce();
  }

  function render(state, data) {
    if (!containerEl) return;

    // Promotion of legacy #per=month|quarter&w=... links to Weekly contour (on initial load or hashchange)
    if (
      state.mode === 'month' &&
      state.params.has('w') &&
      !/^\d{4}-\d{2}$/.test(state.params.get('m') || '') &&
      (lastRenderedMode === null || !/(?:^#|&)mode=month(?:&|$)/.test(window.location.hash))
    ) {
      lastRenderedMode = 'promoting';
      YMApp.setState({ mode: 'week' });
      return;
    }

    if (state.mode === 'week') {
      renderWeekMode(state, data);
    } else {
      renderMonthMode(state, data);
    }
  }

  function openCard(cardId, state) {
    if (!cardId) return;
    if (state.mode === 'week') {
      openWeeklyCard(cardId);
    } else {
      openMonthlyCard(cardId, true);
    }
  }

  YMApp.registerTab('social', { mount, render, openCard });
})();
