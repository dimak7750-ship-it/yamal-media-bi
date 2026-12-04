/* Tab 4 «Цитируемость» — Медиалогия: 3 окружных СМИ, профессиональный SVG-график ИЦ, компактная детализация */
(function () {
  'use strict';

  const MEDIA_STYLE = {
    ym: { color: 'var(--accent)', width: 3 },
    sp: { color: 'var(--s-max)', width: 2.4 },
    ks: { color: 'var(--s-ok)', width: 2 }
  };

  let containerEl = null;
  let rootEl = null;
  let lastState = null;
  let lastData = null;

  let cmpMetric = 'ic';
  let monthEffMetric = 'kpd'; // 'kpd' | 'weight' | 'top30'
  let detailTab = 'topIc'; // 'topIc' | 'topCit' | 'citing' | 'top30'
  let citingView = 'grouped';
  let expandedCiting = Object.create(null);

  function getActiveMonthReport(cit, selMonth) {
    if (!cit) return null;
    return (cit.byMonth && cit.byMonth[selMonth]) ||
      (cit.periods && cit.periods.month && cit.periods.month.monthKey === selMonth ? cit.periods.month : null);
  }

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function safeExtUrl(raw) {
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    if (!s) return null;
    try {
      const u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch (e) {
      return null;
    }
    return null;
  }

  function renderExtTitle(title, url) {
    const f = YMApp.fmt;
    const safe = safeExtUrl(url);
    const label = title ? f.esc(title) : 'Материал';
    if (safe) {
      return '<a class="tr-ext-link" href="' + f.esc(safe) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    }
    return '<span>' + (title ? f.esc(title) : '<span class="na">н/д</span>') + '</span>';
  }

  function fmtDateRu(iso) {
    if (!iso || typeof iso !== 'string') return 'н/д';
    const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return m[3] + '.' + m[2] + '.' + m[1];
    return YMApp.fmt.esc(iso);
  }

  function fmtSignedDec(v, digits) {
    const f = YMApp.fmt;
    if (!isNum(v)) return 'н/д';
    const d = digits == null ? 3 : digits;
    const eps = 0.5 * Math.pow(10, -d);
    if (Object.is(v, -0) || Math.abs(v) < eps || Number(v.toFixed(d)) === 0) {
      return (0).toFixed(d).replace('.', ',');
    }
    const sign = v > 0 ? '+' : f.MINUS;
    return sign + f.dec(Math.abs(v), d);
  }

  function niceStep(maxVal) {
    if (!isNum(maxVal) || maxVal <= 0) return 1;
    const rough = maxVal / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow;
    let niceFrac = 1;
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 2.5) niceFrac = 2.5;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
    return niceFrac * pow;
  }

  function groupCitingMedia(rows) {
    const map = Object.create(null);
    const order = [];
    for (const r of rows || []) {
      const key = r && r.media ? String(r.media) : 'Не указано';
      if (!map[key]) {
        map[key] = {
          media: key,
          items: [],
          cities: [],
          citySet: Object.create(null),
          maxIc: -Infinity
        };
        order.push(map[key]);
      }
      const g = map[key];
      g.items.push(r);
      if (r && r.city && !g.citySet[r.city]) {
        g.citySet[r.city] = true;
        g.cities.push(r.city);
      }
      if (r && isNum(r.ic) && r.ic > g.maxIc) g.maxIc = r.ic;
    }
    order.sort((a, b) => {
      const aIc = isNum(a.maxIc) ? a.maxIc : -1;
      const bIc = isNum(b.maxIc) ? b.maxIc : -1;
      if (bIc !== aIc) return bIc - aIc;
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      return a.media.localeCompare(b.media, 'ru');
    });
    return order;
  }

  /* Smooth monotone-like SVG cubic path that avoids overshoot */
  function smoothPathD(pts) {
    if (pts.length < 2) return '';
    if (pts.length === 2) {
      return 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1) +
        ' L' + pts[1][0].toFixed(1) + ',' + pts[1][1].toFixed(1);
    }
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const dx = p2[0] - p1[0];
      const cp1x = p1[0] + dx * 0.35;
      const cp2x = p2[0] - dx * 0.35;
      let cp1y = p1[1] + (p2[1] - p0[1]) * 0.14;
      let cp2y = p2[1] - (p3[1] - p1[1]) * 0.14;
      const minY = Math.min(p1[1], p2[1]);
      const maxY = Math.max(p1[1], p2[1]);
      cp1y = Math.max(minY, Math.min(maxY, cp1y));
      cp2y = Math.max(minY, Math.min(maxY, cp2y));
      d += ' C' + cp1x.toFixed(1) + ',' + cp1y.toFixed(1) + ' ' + cp2x.toFixed(1) + ',' + cp2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function buildIcChartSafe(mediaList, weeks, opts) {
    const f = YMApp.fmt;
    const compact = opts && opts.compact;
    const W = compact ? 540 : 810;
    const H = compact ? 160 : 252;
    const padL = compact ? 38 : 44;
    const padR = compact ? 22 : 220;
    const padT = 22;
    const padB = compact ? 24 : 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let maxVal = 0;
    for (const m of mediaList) {
      for (const v of (m.icSeries || [])) {
        if (isNum(v) && v > maxVal) maxVal = v;
      }
    }
    const step = niceStep(maxVal > 0 ? maxVal * 1.12 : 4);
    const yMax = Math.max(step, Math.ceil((maxVal > 0 ? maxVal * 1.12 : 4) / step) * step);
    const tickCount = Math.max(1, Math.round(yMax / step));

    const xAt = idx => padL + (weeks.length > 1 ? (idx / (weeks.length - 1)) * plotW : plotW / 2);
    const yAt = val => padT + plotH - (Math.max(0, val) / yMax) * plotH;

    let gridSvg = '';
    for (let i = 0; i <= tickCount; i++) {
      const val = i * step;
      const y = yAt(val).toFixed(1);
      const lbl = Number.isInteger(val) ? String(val) : f.dec(val, 1);
      gridSvg += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (i > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 7) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10.5" fill="var(--muted)">' + f.esc(lbl) + '</text>';
    }

    const vGuides = weeks.map((_, idx) => {
      const x = xAt(idx).toFixed(1);
      return '<line x1="' + x + '" y1="' + padT + '" x2="' + x + '" y2="' + (padT + plotH) + '" stroke="var(--grid)" stroke-width="1" opacity="0.65"/>';
    }).join('');

    const xLabelsSvg = weeks.map((wk, idx) => {
      const lbl = wk && wk.label ? wk.label : ('Нед. ' + (idx + 1));
      const short = compact ? lbl.slice(0, 5) : lbl;
      const anchor = idx === 0 ? 'start' : idx === weeks.length - 1 ? 'end' : 'middle';
      return '<text x="' + xAt(idx).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + anchor + '" font-size="10.5" font-weight="600" fill="var(--muted)">' + f.esc(short) + '</text>';
    }).join('');

    // Collect point labels per week to avoid vertical overlap
    const pointLabelsByWeek = weeks.map(() => []);
    const rightEndLabels = [];
    let areaSvg = '';

    const seriesSvg = mediaList.map(m => {
      const st = MEDIA_STYLE[m.id] || { color: 'var(--accent)', width: 2.4 };
      const series = m.icSeries || [];
      const segments = [];
      let curSeg = [];
      const dots = [];
      let prevFinite = null;
      let prevFiniteIdx = -1;

      for (let i = 0; i < series.length; i++) {
        const v = series[i];
        if (isNum(v)) {
          const x = xAt(i);
          const y = yAt(v);
          curSeg.push([x, y]);

          const wkLbl = weeks[i] && weeks[i].label ? weeks[i].label : ('Неделя ' + (i + 1));
          let wowLine = '';
          if (prevFinite !== null && prevFinite > 0) {
            const pct = (v / prevFinite - 1) * 100;
            const isAdjacent = prevFiniteIdx === i - 1;
            const prevWkLbl = (weeks[prevFiniteIdx] && weeks[prevFiniteIdx].label)
              ? String(weeks[prevFiniteIdx].label).replace(/\.\d{2}$/, '')
              : ('нед. ' + (prevFiniteIdx + 1));
            const deltaPrefix = isAdjacent ? 'WoW:' : ('К ' + f.esc(prevWkLbl) + ':');
            wowLine = '<br>' + deltaPrefix + ' ' + f.deltaPct(pct, 1) + ' (' + fmtSignedDec(v - prevFinite, 3) + ')';
          }
          prevFinite = v;
          prevFiniteIdx = i;

          pointLabelsByWeek[i].push({
            x,
            y,
            color: st.color,
            text: f.dec(v, 2),
            id: m.id
          });

          const tip = f.esc(m.name) + ' · ' + f.esc(wkLbl) + '<br>ИЦ: <b>' + f.dec(v, 3) + '</b>' + wowLine;
          dots.push(
            '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.5" fill="' + st.color + '" stroke="var(--surface)" stroke-width="1.8"/>' +
            '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="12" fill="transparent" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>'
          );
        } else if (curSeg.length) {
          segments.push(curSeg);
          curSeg = [];
        }
      }
      if (curSeg.length) segments.push(curSeg);

      if (!compact && m.id === 'ym' && segments.length && segments[0].length >= 2) {
        const pts = segments[0];
        const pathD = smoothPathD(pts);
        const baseY = (padT + plotH).toFixed(1);
        areaSvg =
          '<defs><linearGradient id="citYmGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.18"/>' +
            '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01"/>' +
          '</linearGradient></defs>' +
          '<path d="' + pathD + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + baseY + ' L' + pts[0][0].toFixed(1) + ',' + baseY + ' Z" fill="url(#citYmGrad)"/>';
      }

      if (segments.length && segments[segments.length - 1].length) {
        const seg = segments[segments.length - 1];
        const lastPt = seg[seg.length - 1];
        const lt = m.latest || {};
        rightEndLabels.push({
          name: m.name,
          ic: lt.ic,
          deltaPct: lt.icDeltaPct,
          color: st.color,
          x: lastPt[0] + 12,
          y: lastPt[1]
        });
      }

      const paths = segments
        .filter(seg => seg.length >= 2)
        .map(seg => '<path fill="none" stroke="' + st.color + '" stroke-width="' + st.width + '" stroke-linecap="round" stroke-linejoin="round" d="' + smoothPathD(seg) + '"/>')
        .join('');

      return paths + dots.join('');
    }).join('');

    // De-overlap point value labels cleanly
    let ptLabelsSvg = '';
    if (!compact) {
      for (let wi = 0; wi < pointLabelsByWeek.length; wi++) {
        const arr = pointLabelsByWeek[wi].slice().sort((a, b) => a.y - b.y);
        for (let k = 0; k < arr.length; k++) {
          arr[k].ly = arr[k].y - 9;
          if (k > 0 && arr[k].ly - arr[k - 1].ly < 13) {
            arr[k].ly = arr[k].y + 16;
          }
        }
        ptLabelsSvg += arr.map(p => {
          const anchor = wi === 0 ? 'start' : 'middle';
          const lx = wi === 0 ? (p.x + 3) : p.x;
          return '<text x="' + lx.toFixed(1) + '" y="' + p.ly.toFixed(1) + '" text-anchor="' + anchor + '" font-size="10" font-weight="700" fill="' + p.color + '">' + f.esc(p.text) + '</text>';
        }).join('');
      }
    }

    let rightEndSvg = '';
    if (!compact && rightEndLabels.length) {
      rightEndLabels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < rightEndLabels.length; i++) {
        if (rightEndLabels[i].y - rightEndLabels[i - 1].y < 18) {
          rightEndLabels[i].y = rightEndLabels[i - 1].y + 18;
        }
      }
      rightEndSvg = rightEndLabels.map(e => {
        const dCls = isNum(e.deltaPct) ? (e.deltaPct > 0 ? 'var(--good)' : e.deltaPct < 0 ? 'var(--bad)' : 'var(--muted)') : 'var(--muted)';
        return '<text x="' + e.x.toFixed(1) + '" y="' + (e.y + 3.5).toFixed(1) + '" font-size="11.5" font-weight="800" fill="' + e.color + '">' +
          f.esc(e.name) + ' · ' + f.dec(e.ic, 2) +
          ' <tspan fill="' + dCls + '" font-weight="700">(' + f.deltaPct(e.deltaPct, 1) + ')</tspan></text>';
      }).join('');
    }

    return '<svg class="cit-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Динамика ИЦ за 4 недели ноября">' +
      gridSvg + vGuides + areaSvg + xLabelsSvg + seriesSvg + ptLabelsSvg + rightEndSvg +
      '</svg>';
  }

  /* ---------- Drill-Down Drawer ---------- */
  function openCitDrawer(citId, state, data) {
    const f = YMApp.fmt;
    const cit = data && data.citation;
    const isWeek = !state || state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const mObj = !isWeek ? getActiveMonthReport(cit, selMonth) : null;
    const wkObj = isWeek && cit && cit.byWeek ? cit.byWeek[selWeek] : null;
    const mediaList = mObj
      ? (mObj.media || [])
      : ((wkObj && Array.isArray(wkObj.media) && wkObj.media.length) ? wkObj.media : ((cit && cit.media) || []));
    const item = mediaList.find(x => x.id === citId);
    if (!item) {
      YMApp.closeDrawer(true);
      return;
    }

    const latest = item.latest || {};
    const weeks = (wkObj && Array.isArray(wkObj.weeks) && wkObj.weeks.length) ? wkObj.weeks : ((cit && cit.weeks) || []);
    const periodLbl = mObj ? (mObj.label || selMonth) : ((wkObj && wkObj.label) || (cit && cit.latestWeek && cit.latestWeek.label) || 'н/д');
    const kpd = (latest.articles > 0 && isNum(latest.ic)) ? (latest.ic / latest.articles) * 100 : null;
    const weight = (latest.citations > 0 && isNum(latest.ic)) ? (latest.ic / latest.citations) : null;

    let seriesBlock = '';
    if (isWeek) {
      const seriesRows = (item.icSeries || []).map((val, idx) =>
        '<div class="d-row">' +
          '<span>Неделя ' + f.esc(weeks[idx] ? weeks[idx].label : (idx + 1)) + '</span>' +
          '<strong class="tnum">ИЦ ' + f.dec(val, 3) + '</strong>' +
        '</div>'
      ).join('');
      seriesBlock =
        '<div><strong>Динамика ИЦ (4 недели по ' + f.esc(periodLbl.replace(/\.26$/, '')) + ' · не суммируются)</strong></div>' +
        buildIcChartSafe([item], weeks, { compact: true }) +
        '<div class="d-list">' + seriesRows + '</div>';
    } else {
      seriesBlock =
        '<div><strong>Удельная эффективность за месяц (' + f.esc(periodLbl) + ')</strong></div>' +
        '<div class="d-list">' +
          '<div class="d-row"><span>КПД (ИЦ на 100 материалов)</span><strong class="tnum">' + f.dec(kpd, 2) + ' ИЦ/100 мат.</strong></div>' +
          '<div class="d-row"><span>Средний вес 1 цитаты</span><strong class="tnum">' + f.dec(weight, 4) + '</strong></div>' +
        '</div>';
    }

    const topIcHtml = (item.topByIc || []).slice(0, 3).map((m, idx) =>
      '<div class="d-row">' +
        '<span><b>' + (idx + 1) + '.</b> ' + renderExtTitle(m.title, m.url) + ' <small style="color:var(--muted)">(' + fmtDateRu(m.date) + ')</small></span>' +
        '<span class="tnum" style="white-space:nowrap"><b>ИЦ ' + f.dec(m.ic, 3) + '</b> · ' + f.exactNum(m.citations) + ' цит.</span>' +
      '</div>'
    ).join('') || '<div class="d-row"><span class="na">н/д</span></div>';

    const topCitHtml = (item.topByCitations || []).slice(0, 3).map((m, idx) =>
      '<div class="d-row">' +
        '<span><b>' + (idx + 1) + '.</b> ' + renderExtTitle(m.title, m.url) + ' <small style="color:var(--muted)">(' + fmtDateRu(m.date) + ')</small></span>' +
        '<span class="tnum" style="white-space:nowrap"><b>' + f.exactNum(m.citations) + ' цит.</b> · ИЦ ' + f.dec(m.ic, 3) + '</span>' +
      '</div>'
    ).join('') || '<div class="d-row"><span class="na">н/д</span></div>';

    const groupedCiting = groupCitingMedia(item.topCitingMedia);
    const citingHtml = groupedCiting.slice(0, 10).map((g, idx) =>
      '<div class="d-row">' +
        '<span><b>' + (idx + 1) + '.</b> ' + f.esc(g.media) + (g.cities.length ? ' <small style="color:var(--muted)">(' + f.esc(g.cities.join(', ')) + ')</small>' : '') + '</span>' +
        '<span class="tnum" style="white-space:nowrap"><b>' + f.exactNum(g.items.length) + '</b> мат. · макс. ИЦ ' + f.dec(isNum(g.maxIc) ? g.maxIc : null, 3) + '</span>' +
      '</div>'
    ).join('') || '<div class="d-row"><span class="na">н/д</span></div>';

    const deltaHtml = isNum(latest.icDeltaPct)
      ? '<div class="' + f.deltaCls(latest.icDeltaPct, 1) + '">' + f.deltaPct(latest.icDeltaPct, 1) + ' (' + fmtSignedDec(latest.icDeltaAbs, 3) + ')</div>'
      : '<div class="na">пред. период н/д</div>';

    const bodyHtml =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">ИЦ (' + f.esc(periodLbl) + ')</div><div class="val">' + f.dec(latest.ic, 3) + '</div>' + deltaHtml + '</div>' +
        '<div class="d-stat"><div class="lbl">Цитаты</div><div class="val">' + f.exactNum(latest.citations) + '</div><div class="na">пред. ИЦ: ' + f.dec(latest.prevIc, 3) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Материалы</div><div class="val">' + f.exactNum(latest.articles) + '</div><div class="na">Медиалогия</div></div>' +
      '</div>' +
      seriesBlock +
      '<div><strong>Топ-3 материала по ИЦ (без ПДн)</strong></div>' +
      '<div class="d-list">' + topIcHtml + '</div>' +
      '<div><strong>Топ-3 материала по количеству цитат</strong></div>' +
      '<div class="d-list">' + topCitHtml + '</div>' +
      '<div><strong>Топ цитирующих СМИ (уникальных: ' + groupedCiting.length + ')</strong></div>' +
      '<div class="d-list">' + citingHtml + '</div>' +
      '<div class="d-actions">' +
        '<button type="button" class="btn-secondary" id="citDrawerClose">Закрыть</button>' +
        '<button type="button" class="btn-primary" id="citDrawerSelect">Показать в разделе</button>' +
      '</div>';

    const drawerSub = isWeek ? ('✱ Недельный срез Медиалогии · ' + periodLbl) : ('Месячный отчёт Медиалогии · ' + periodLbl);
    YMApp.openDrawer(item.name, drawerSub, bodyHtml, { cardId: 'cit:' + item.id });

    const closeBtn = document.getElementById('citDrawerClose');
    if (closeBtn) closeBtn.addEventListener('click', () => YMApp.closeDrawer());
    const selBtn = document.getElementById('citDrawerSelect');
    if (selBtn) {
      selBtn.addEventListener('click', () => {
        YMApp.setState({ patchParams: { media: item.id }, card: null });
      });
    }
  }

  /* ---------- Lifecycle ---------- */
  function mount(el) {
    containerEl = el;
    containerEl.innerHTML = '<div class="tr-page cit-root"></div>';
    rootEl = containerEl.querySelector('.cit-root');

    rootEl.addEventListener('click', evt => {
      const goWeekBtn = evt.target.closest('[data-cit-go-week]');
      if (goWeekBtn) {
        YMApp.setState({
          mode: 'week',
          patchParams: { w: goWeekBtn.dataset.citGoWeek, m: null, c: null, per: null },
          card: null
        });
        return;
      }

      const cardBtn = evt.target.closest('[data-cit-card]');
      if (cardBtn) {
        evt.stopPropagation();
        openCitDrawer(cardBtn.dataset.citCard, lastState, lastData);
        return;
      }

      const mediaEl = evt.target.closest('[data-cit-media]');
      if (mediaEl) {
        YMApp.setState({ patchParams: { media: mediaEl.dataset.citMedia } });
        return;
      }

      const dtabBtn = evt.target.closest('[data-cit-dtab]');
      if (dtabBtn) {
        detailTab = dtabBtn.dataset.citDtab;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const cmpBtn = evt.target.closest('[data-cit-cmp]');
      if (cmpBtn) {
        cmpMetric = cmpBtn.dataset.citCmp;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const meffBtn = evt.target.closest('[data-cit-meff]');
      if (meffBtn) {
        monthEffMetric = meffBtn.dataset.citMeff;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const viewBtn = evt.target.closest('[data-cit-cview]');
      if (viewBtn) {
        citingView = viewBtn.dataset.citCview;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const expAllBtn = evt.target.closest('[data-cit-exp-all]');
      if (expAllBtn) {
        const mode = expAllBtn.dataset.citExpAll;
        const mId = expAllBtn.dataset.citMid;
        const cit = lastData && lastData.citation;
        const isWk = !lastState || lastState.mode === 'week';
        const selM = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
        const selW = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
        const monObj = !isWk ? getActiveMonthReport(cit, selM) : null;
        const wkObj = isWk && cit && cit.byWeek ? cit.byWeek[selW] : null;
        const mList = monObj ? (monObj.media || []) : ((wkObj && Array.isArray(wkObj.media) && wkObj.media.length) ? wkObj.media : ((cit && cit.media) || []));
        const mObj = mList.find(x => x.id === mId);
        if (mObj) {
          const groups = groupCitingMedia(mObj.topCitingMedia);
          for (const g of groups) {
            expandedCiting[mId + '|' + g.media] = mode === 'open';
          }
          render(lastState, lastData);
          YMApp.bindTips(rootEl);
        }
        return;
      }

      const grpBtn = evt.target.closest('[data-cit-grp]');
      if (grpBtn) {
        const key = grpBtn.dataset.citGrp;
        expandedCiting[key] = !expandedCiting[key];
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
      }
    });
  }

  function render(state, data) {
    if (!rootEl) return;
    lastState = state;
    lastData = data;
    const f = YMApp.fmt;
    const cit = data && data.citation;
    if (!cit || !Array.isArray(cit.media) || !cit.media.length) {
      rootEl.innerHTML = '<div class="card stub-panel"><h2>Нет данных по цитируемости</h2></div>';
      return;
    }

    const isWeek = state && state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const weeks = cit.weeks || [];
    const latestWeekEnd = (cit.latestWeek && cit.latestWeek.end) || '2026-11-29';
    const latestWeekLbl = (cit.latestWeek && cit.latestWeek.label) || '23.11-29.11.26';
    const latestWeekShort = latestWeekLbl.replace(/\.26$/, '');
    const perimeterText = cit.perimeter || '3 окружных СМИ (Ямал-Медиа, Север-Пресс, Красный Север)';

    let activeSourceMedia = null;
    let activeMonthReport = null;
    let activeWeeks = weeks;
    let partialWeekOnly = false;
    let activePeriodLbl = latestWeekLbl;
    let prevPeriodLbl = weeks.length >= 2 && weeks[weeks.length - 2] ? weeks[weeks.length - 2].label : 'пред. нед.';

    if (!isWeek) {
      const monthLbl = YMApp.getSelectedMonthLabel ? YMApp.getSelectedMonthLabel() : selMonth;
      const mObj = getActiveMonthReport(cit, selMonth);
      if (!mObj || !Array.isArray(mObj.media) || !mObj.media.length) {
        rootEl.innerHTML =
          '<div class="tr-ctx">' +
            '<div class="tr-ctx-badges">' +
              '<strong>Месяц · ' + f.esc(monthLbl) + '</strong>' +
              '<span class="tr-pill">' + f.esc(perimeterText) + '</span>' +
              '<span class="tr-pill">Источник: Медиалогия · без ФИО авторов</span>' +
            '</div>' +
            '<div class="tr-ctx-right">Месячный отчёт не приложен</div>' +
          '</div>' +
          '<section class="tr-panel">' +
            '<div class="tr-panel-head"><div class="tr-panel-title"><h2>За ' + f.esc(monthLbl) + ' месячный отчёт по цитируемости не приложен</h2></div></div>' +
            '<p style="margin:0;color:var(--ink-2);line-height:1.5;max-width:780px">' +
              'Для месячного среза используются только месячные отчёты направлений. ' +
              'По цитируемости СМИ загружен недельный отчёт Медиалогии (' + f.esc(latestWeekLbl) + ') — он доступен в режиме «Неделя». ' +
              'При добавлении месячного файла в <code>inputs/month/citation/</code> показатели месяца появятся автоматически.' +
            '</p>' +
            '<div>' +
              '<button type="button" class="btn-primary" data-cit-go-week="' + f.esc(latestWeekEnd) + '">Переключить на недельный срез (' + f.esc(latestWeekShort) + ') →</button>' +
            '</div>' +
          '</section>';
        return;
      }
      activeMonthReport = mObj;
      activeSourceMedia = mObj.media;
      activePeriodLbl = mObj.label || monthLbl;
    } else {
      const wkEntry = (cit.byWeek && cit.byWeek[selWeek]) || null;
      const isFull = (wkEntry && wkEntry.fullReport) || (!wkEntry && latestWeekEnd === selWeek);
      if (isFull) {
        activeSourceMedia = (wkEntry && Array.isArray(wkEntry.media) && wkEntry.media.length)
          ? wkEntry.media
          : cit.media;
        activeWeeks = (wkEntry && Array.isArray(wkEntry.weeks) && wkEntry.weeks.length)
          ? wkEntry.weeks
          : weeks;
        activePeriodLbl = (wkEntry && wkEntry.label) || latestWeekLbl;
        prevPeriodLbl = activeWeeks.length >= 2 && activeWeeks[activeWeeks.length - 2]
          ? activeWeeks[activeWeeks.length - 2].label
          : 'пред. нед.';
      } else if (wkEntry && wkEntry.mediaIc) {
        partialWeekOnly = true;
        activePeriodLbl = wkEntry.label || selWeek;
        const idx = weeks.findIndex(w => w.end === selWeek);
        prevPeriodLbl = idx > 0 && weeks[idx - 1] ? weeks[idx - 1].label : 'нет базы';
        activeSourceMedia = cit.media.map(m => {
          const wIc = wkEntry.mediaIc[m.id] || {};
          return {
            ...m,
            latest: {
              articles: null,
              citations: null,
              ic: isNum(wIc.ic) ? wIc.ic : null,
              prevIc: isNum(wIc.prevIc) ? wIc.prevIc : null,
              icDeltaAbs: isNum(wIc.icDeltaAbs) ? wIc.icDeltaAbs : null,
              icDeltaPct: isNum(wIc.icDeltaPct) ? wIc.icDeltaPct : null
            },
            topByIc: [],
            topByCitations: [],
            topCitingMedia: []
          };
        });
      } else {
        const weekLbl = YMApp.getSelectedWeekLabel ? YMApp.getSelectedWeekLabel() : selWeek;
        rootEl.innerHTML =
          '<div class="tr-ctx">' +
            '<div class="tr-ctx-badges">' +
              '<strong>Неделя · ' + f.esc(weekLbl) + '</strong>' +
              '<span class="tr-pill">' + f.esc(perimeterText) + '</span>' +
            '</div>' +
            '<div class="tr-ctx-right">Отчёт за выбранную неделю не приложен</div>' +
          '</div>' +
          '<section class="tr-panel">' +
            '<div class="tr-panel-head"><div class="tr-panel-title"><h2>За неделю ' + f.esc(weekLbl) + ' отчёт Медиалогии не приложен</h2></div></div>' +
            '<p style="margin:0;color:var(--ink-2);line-height:1.5">Доступны недельные данные Медиалогии за ноябрь 2026 (полный отчёт — за ' + f.esc(latestWeekLbl) + ').</p>' +
            '<div><button type="button" class="btn-primary" data-cit-go-week="' + f.esc(latestWeekEnd) + '">Перейти к неделе ' + f.esc(latestWeekShort) + ' →</button></div>' +
          '</section>';
        return;
      }
    }

    const sortedMedia = activeSourceMedia.slice().sort((a, b) => {
      const av = a.latest && isNum(a.latest.ic) ? a.latest.ic : -1;
      const bv = b.latest && isNum(b.latest.ic) ? b.latest.ic : -1;
      return bv - av;
    });

    const p = (state && state.params) || new URLSearchParams();
    const reqMedia = p.get('media');
    const activeMedia = sortedMedia.find(m => m.id === reqMedia) || sortedMedia[0];

    let totalCitations = 0;
    let totalArticles = 0;
    let hasCitations = false;
    let hasArticles = false;
    for (const m of sortedMedia) {
      if (m.latest && isNum(m.latest.citations)) { totalCitations += m.latest.citations; hasCitations = true; }
      if (m.latest && isNum(m.latest.articles)) { totalArticles += m.latest.articles; hasArticles = true; }
    }

    const top30List = (!isWeek && activeMonthReport && Array.isArray(activeMonthReport.top30ByIc))
      ? activeMonthReport.top30ByIc
      : [];
    if ((isWeek || !top30List.length) && detailTab === 'top30') {
      detailTab = 'topIc';
    }
    if (!top30List.length && monthEffMetric === 'top30') {
      monthEffMetric = 'kpd';
    }

    /* ---------- Calm Single Context Strip (NO yellow banners) ---------- */
    const sliceHint = !isWeek
      ? ('месячный отчёт · ' + activePeriodLbl)
      : ('неделя ' + activePeriodLbl + (prevPeriodLbl ? ' к ' + prevPeriodLbl : ''));

    const ctxHtml =
      '<div class="tr-ctx">' +
        '<div class="tr-ctx-badges">' +
          '<span class="tr-pill">' + (isWeek ? '✱ ' : '') + f.esc(perimeterText) + '</span>' +
          '<span class="tr-pill">' + f.esc(sliceHint) + '</span>' +
          '<span class="tr-pill">Источник: Медиалогия · без ФИО авторов</span>' +
        '</div>' +
        '<div class="tr-ctx-right">Итого по ' + sortedMedia.length + ' СМИ: <b>' + f.exactNum(hasCitations ? totalCitations : null) + '</b> цит. · <b>' + f.exactNum(hasArticles ? totalArticles : null) + '</b> мат. · ' + (isWeek ? 'недельные ИЦ не суммируются' : 'ИЦ 3 СМИ не суммируются') + '</div>' +
      '</div>';

    /* ---------- 3 Media KPI Cards + Unit Efficiency (Weight & KPD) ---------- */
    const cardsHtml =
      '<div class="cit-media-grid">' +
        sortedMedia.map(m => {
          const lt = m.latest || {};
          const st = MEDIA_STYLE[m.id] || { color: 'var(--accent)' };
          const isAct = m.id === activeMedia.id;
          const weight = (lt.citations > 0 && isNum(lt.ic)) ? lt.ic / lt.citations : null;
          const kpd = (lt.articles > 0 && isNum(lt.ic)) ? (lt.ic / lt.articles) * 100 : null;
          const deltaBadge = isNum(lt.icDeltaPct)
            ? '<span class="ov-kpi-delta ' + f.deltaCls(lt.icDeltaPct, 1) + '">' + f.deltaPct(lt.icDeltaPct, 1) + (isWeek ? ' WoW' : ' MoM') + '</span>'
            : '<span class="tr-pill">пред. период н/д</span>';
          return '<div class="cit-media-card' + (isAct ? ' is-active' : '') + '" data-cit-media="' + f.esc(m.id) + '">' +
            '<div class="cit-card-top">' +
              '<div class="cit-card-name"><span class="ov-dot" style="background:' + st.color + '"></span><span>' + f.esc(m.name) + '</span>' + (isAct ? '<span class="tr-pill is-accent">Выбрано</span>' : '') + '</div>' +
              (partialWeekOnly ? '' : '<button type="button" class="ov-link" data-cit-card="' + f.esc(m.id) + '" aria-label="Карточка: ' + f.esc(m.name) + '">Карточка →</button>') +
            '</div>' +
            '<div class="cit-ic-row">' +
              '<span class="cit-ic-val">' + f.dec(lt.ic, 3) + '</span>' +
              deltaBadge +
            '</div>' +
            '<div class="cit-ic-sub">Вес цитаты: <b>' + f.dec(weight, 4) + '</b> · КПД: <b>' + f.dec(kpd, 2) + '</b> ИЦ/100 мат.</div>' +
            '<div class="cit-meta-row">' +
              '<span>Цитаты: <b class="tnum">' + f.exactNum(lt.citations) + '</b></span>' +
              '<span>Материалы: <b class="tnum">' + f.exactNum(lt.articles) + '</b></span>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    /* ---------- Middle Grid: Comparison Bars + Trend or Month Efficiency ---------- */
    const cmpKey = (!partialWeekOnly && (cmpMetric === 'citations' || cmpMetric === 'articles')) ? cmpMetric : 'ic';
    const cmpList = sortedMedia.slice().sort((a, b) => {
      const av = a.latest && isNum(a.latest[cmpKey]) ? a.latest[cmpKey] : -1;
      const bv = b.latest && isNum(b.latest[cmpKey]) ? b.latest[cmpKey] : -1;
      return bv - av;
    });
    const cmpMax = Math.max(1e-9, ...cmpList.map(m => (m.latest && isNum(m.latest[cmpKey])) ? m.latest[cmpKey] : 0));

    const cmpBarsHtml = cmpList.map(m => {
      const lt = m.latest || {};
      const st = MEDIA_STYLE[m.id] || { color: 'var(--accent)' };
      const val = lt[cmpKey];
      const w = isNum(val) && val > 0 ? (val / cmpMax) * 100 : 0;
      const valTxt = cmpKey === 'ic' ? f.dec(val, 3) : f.exactNum(val);
      const extra = (cmpKey === 'ic' && isNum(lt.icDeltaPct))
        ? ' <small class="' + f.deltaCls(lt.icDeltaPct, 1) + '">' + f.deltaPct(lt.icDeltaPct, 1) + '</small>'
        : '';
      const tipDelta = isNum(lt.icDeltaPct) ? (' (' + f.deltaPct(lt.icDeltaPct, 1) + ')') : '';
      const tip = f.esc(m.name) + (partialWeekOnly ? '' : ' · клик для карточки') + '<br>ИЦ: ' + f.dec(lt.ic, 3) + tipDelta + '<br>Цитаты: ' + f.exactNum(lt.citations) + ' · Материалы: ' + f.exactNum(lt.articles);

      return '<div class="tr-bar-row' + (partialWeekOnly ? '' : ' is-click') + '" ' + (partialWeekOnly ? '' : ('data-cit-card="' + f.esc(m.id) + '" ')) + 'data-tip="' + f.esc(tip) + '">' +
        '<div class="tr-bar-lbl"><span class="ov-dot" style="background:' + st.color + '"></span>' + f.esc(m.name) + '</div>' +
        '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w.toFixed(2) + '%;background:' + st.color + '"></div></div>' +
        '<div class="tr-bar-val">' + valTxt + extra + '</div>' +
      '</div>';
    }).join('');

    let midRightPanelHtml = '';
    let monthTrendPanelHtml = '';
    if (isWeek) {
      const chartMedia = (partialWeekOnly ? cit.media : activeSourceMedia).slice().sort((a, b) =>
        ((b.latest && isNum(b.latest.ic)) ? b.latest.ic : -1) - ((a.latest && isNum(a.latest.ic)) ? a.latest.ic : -1)
      );
      const chartTitle = partialWeekOnly
        ? 'Динамика ИЦ за 4 недели ноября'
        : ('Динамика ИЦ (4 недели по ' + activePeriodLbl.replace(/\.26$/, '') + ')');
      midRightPanelHtml =
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>' + f.esc(chartTitle) + '</h2></div>' +
            '<span class="tr-panel-sub">шкала от 0 · недельные ИЦ не суммируются</span>' +
          '</div>' +
          buildIcChartSafe(chartMedia, activeWeeks, { compact: false }) +
        '</section>';
    } else {
      if (Array.isArray(cit.monthSeries) && cit.monthSeries.length >= 2) {
        const mWeeks = cit.monthSeries.map(pt => ({ label: pt.label }));
        const mMediaSeries = sortedMedia.map(m => ({
          ...m,
          icSeries: cit.monthSeries.map(pt => (pt.byMedia && isNum(pt.byMedia[m.id])) ? pt.byMedia[m.id] : null)
        }));
        monthTrendPanelHtml =
          '<section class="tr-panel">' +
            '<div class="tr-panel-head">' +
              '<div class="tr-panel-title"><h2>Динамика ИЦ по месяцам</h2></div>' +
              '<span class="tr-panel-sub">шкала от 0 · ИЦ 3 СМИ не суммируются</span>' +
            '</div>' +
            buildIcChartSafe(mMediaSeries, mWeeks, { compact: false }) +
          '</section>';
      }
      const top30Counts = Object.create(null);
      for (const r of top30List) {
        if (r && r.mediaId) top30Counts[r.mediaId] = (top30Counts[r.mediaId] || 0) + 1;
      }
      const effRows = sortedMedia.map(m => {
        const lt = m.latest || {};
        const kpd = (lt.articles > 0 && isNum(lt.ic)) ? (lt.ic / lt.articles) * 100 : 0;
        const weight = (lt.citations > 0 && isNum(lt.ic)) ? (lt.ic / lt.citations) : 0;
        const t30 = top30Counts[m.id] || 0;
        let val = kpd;
        let valTxt = f.dec(kpd, 2);
        let extraTxt = f.exactNum(lt.articles) + ' мат.';
        if (monthEffMetric === 'weight') {
          val = weight;
          valTxt = f.dec(weight, 4);
          extraTxt = f.exactNum(lt.citations) + ' цит.';
        } else if (monthEffMetric === 'top30') {
          val = t30;
          valTxt = t30 + ' из ' + top30List.length;
          extraTxt = top30List.length > 0 ? f.pct((t30 / top30List.length) * 100, 1) : '';
        }
        return {
          m,
          val,
          valTxt,
          extraTxt,
          kpd,
          weight,
          t30
        };
      }).sort((a, b) => b.val - a.val);
      const effMax = Math.max(1e-9, ...effRows.map(r => r.val || 0));
      const effBarsHtml = effRows.map(r => {
        const st = MEDIA_STYLE[r.m.id] || { color: 'var(--accent)' };
        const w = r.val > 0 ? (r.val / effMax) * 100 : 0;
        const tip = f.esc(r.m.name) + ' · ' + f.esc(activePeriodLbl) +
          '<br>КПД: ' + f.dec(r.kpd, 2) + ' ИЦ/100 мат.' +
          '<br>Вес цитаты: ' + f.dec(r.weight, 4) +
          (top30List.length ? ('<br>В ТОП-30 холдинга: ' + r.t30 + ' из ' + top30List.length) : '');
        return '<div class="tr-bar-row is-click" data-cit-card="' + f.esc(r.m.id) + '" data-tip="' + f.esc(tip) + '">' +
          '<div class="tr-bar-lbl"><span class="ov-dot" style="background:' + st.color + '"></span>' + f.esc(r.m.name) + '</div>' +
          '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w.toFixed(2) + '%;background:' + st.color + '"></div></div>' +
          '<div class="tr-bar-val">' + r.valTxt + (r.extraTxt ? ' <small class="flat">' + f.esc(r.extraTxt) + '</small>' : '') + '</div>' +
        '</div>';
      }).join('');
      const effSub = monthEffMetric === 'kpd'
        ? 'Отдача контента: ИЦ на 100 опубликованных материалов (от 0)'
        : monthEffMetric === 'weight'
          ? 'Средний вес 1 цитаты в индексе ИЦ (ИЦ ÷ цитаты, от 0)'
          : 'Число материалов СМИ в общем ТОП-30 публикаций холдинга по ИЦ';

      midRightPanelHtml =
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>Удельная эффективность и ТОП-30</h2></div>' +
            '<div class="tr-seg" role="group" aria-label="Показатель эффективности">' +
              '<button type="button" data-cit-meff="kpd" aria-pressed="' + (monthEffMetric === 'kpd' ? 'true' : 'false') + '">КПД / 100 мат.</button>' +
              '<button type="button" data-cit-meff="weight" aria-pressed="' + (monthEffMetric === 'weight' ? 'true' : 'false') + '">Вес цитаты</button>' +
              (top30List.length ? '<button type="button" data-cit-meff="top30" aria-pressed="' + (monthEffMetric === 'top30' ? 'true' : 'false') + '">Вклад в ТОП-30</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="ov-bars">' + effBarsHtml + '</div>' +
          '<div class="tr-panel-sub">' + f.esc(effSub) + '</div>' +
        '</section>';
    }

    const midHtml =
      '<div class="cit-mid-grid">' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>Сравнение 3 СМИ (от 0)</h2></div>' +
            (partialWeekOnly
              ? '<span class="tr-pill">ИЦ недели</span>'
              : '<div class="tr-seg" role="group" aria-label="Метрика сравнения">' +
                  '<button type="button" data-cit-cmp="ic" aria-pressed="' + (cmpKey === 'ic' ? 'true' : 'false') + '">ИЦ</button>' +
                  '<button type="button" data-cit-cmp="citations" aria-pressed="' + (cmpKey === 'citations' ? 'true' : 'false') + '">Цитаты</button>' +
                  '<button type="button" data-cit-cmp="articles" aria-pressed="' + (cmpKey === 'articles' ? 'true' : 'false') + '">Материалы</button>' +
                '</div>') +
          '</div>' +
          '<div class="ov-bars">' + cmpBarsHtml + '</div>' +
          '<div class="tr-panel-sub">' + (isWeek ? 'Неделя ' : 'Месяц · ') + f.esc(activePeriodLbl) + (partialWeekOnly ? ' · по листу «Динамика»' : ' · клик по строке открывает карточку СМИ') + '</div>' +
        '</section>' +
        midRightPanelHtml +
      '</div>';

    if (partialWeekOnly) {
      rootEl.innerHTML =
        ctxHtml +
        cardsHtml +
        midHtml +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head"><div class="tr-panel-title"><h2>Детализация по материалам и цитирующим СМИ</h2></div></div>' +
          '<p style="margin:0;color:var(--ink-2);line-height:1.5">Для недели <b>' + f.esc(activePeriodLbl) + '</b> в исходной книге Медиалогии представлены только значения ИЦ; топы материалов и список цитирующих СМИ доступны за отчётную неделю <b>' + f.esc(latestWeekLbl) + '</b>.</p>' +
          '<div><button type="button" class="btn-primary" data-cit-go-week="' + f.esc(latestWeekEnd) + '">Перейти к полному отчёту (' + f.esc(latestWeekShort) + ') →</button></div>' +
        '</section>';
      return;
    }

    /* ---------- Compact Unified Detail Panel ---------- */
    const renderTopTable = rows => {
      const list = rows || [];
      if (!list.length) return '<div class="na">Нет данных</div>';
      return '<div class="tr-table-wrap">' +
        '<table class="tr-table is-compact">' +
          '<thead><tr><th>#</th><th>Материал</th><th>Дата</th><th class="num">Цитаты</th><th class="num">ИЦ</th></tr></thead>' +
          '<tbody>' +
            list.map((r, idx) =>
              '<tr>' +
                '<td class="tnum" style="color:var(--muted)">' + (idx + 1) + '</td>' +
                '<td>' + renderExtTitle(r.title, r.url) + '</td>' +
                '<td style="white-space:nowrap">' + fmtDateRu(r.date) + '</td>' +
                '<td class="num">' + f.exactNum(r.citations) + '</td>' +
                '<td class="num"><b>' + f.dec(r.ic, 3) + '</b></td>' +
              '</tr>'
            ).join('') +
          '</tbody>' +
        '</table>' +
      '</div>';
    };

    const rawCiting = activeMedia.topCitingMedia || [];
    const groupedCiting = groupCitingMedia(rawCiting);
    const anyExpanded = groupedCiting.some(g => !!expandedCiting[activeMedia.id + '|' + g.media]);

    let detailBodyHtml = '';
    if (detailTab === 'top30' && top30List.length) {
      detailBodyHtml = '<div class="tr-table-wrap">' +
        '<table class="tr-table is-compact">' +
          '<thead><tr><th>#</th><th>Материал</th><th>СМИ</th><th>Дата</th><th class="num">Цитаты</th><th class="num">ИЦ</th></tr></thead>' +
          '<tbody>' +
            top30List.map((r, idx) => {
              const st = MEDIA_STYLE[r.mediaId] || { color: 'var(--accent)' };
              return '<tr>' +
                '<td class="tnum" style="color:var(--muted)">' + (r.rank || (idx + 1)) + '</td>' +
                '<td>' + renderExtTitle(r.title, r.url) + '</td>' +
                '<td style="white-space:nowrap"><span class="ov-dot" style="background:' + st.color + ';margin-right:6px"></span>' + f.esc(r.media || 'н/д') + '</td>' +
                '<td style="white-space:nowrap">' + fmtDateRu(r.date) + '</td>' +
                '<td class="num">' + f.exactNum(r.citations) + '</td>' +
                '<td class="num"><b>' + f.dec(r.ic, 3) + '</b></td>' +
              '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>';
    } else if (detailTab === 'topCit') {
      detailBodyHtml = renderTopTable(activeMedia.topByCitations);
    } else if (detailTab === 'citing') {
      const subTools =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
          '<span class="tr-panel-sub">' + groupedCiting.length + ' уникальных СМИ · ' + rawCiting.length + ' материалов</span>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            (citingView === 'grouped' && groupedCiting.length
              ? '<button type="button" class="cit-btn-sm" data-cit-exp-all="' + (anyExpanded ? 'close' : 'open') + '" data-cit-mid="' + f.esc(activeMedia.id) + '">' + (anyExpanded ? 'Свернуть все' : 'Развернуть все') + '</button>'
              : '') +
            '<div class="tr-seg" role="group" aria-label="Режим списка цитирующих СМИ">' +
              '<button type="button" data-cit-cview="grouped" aria-pressed="' + (citingView === 'grouped' ? 'true' : 'false') + '">Группы (' + groupedCiting.length + ')</button>' +
              '<button type="button" data-cit-cview="flat" aria-pressed="' + (citingView === 'flat' ? 'true' : 'false') + '">Все статьи (' + rawCiting.length + ')</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      if (!rawCiting.length) {
        detailBodyHtml = '<div class="na">Нет данных о цитирующих СМИ</div>';
      } else if (citingView === 'flat') {
        detailBodyHtml = subTools +
          '<div class="tr-table-wrap"><table class="tr-table is-compact">' +
            '<thead><tr><th>#</th><th>Цитирующее СМИ</th><th>Город</th><th>Материал</th><th>Дата</th><th class="num">ИЦ</th></tr></thead>' +
            '<tbody>' +
              rawCiting.map((r, idx) =>
                '<tr>' +
                  '<td class="tnum" style="color:var(--muted)">' + (idx + 1) + '</td>' +
                  '<td><b>' + f.esc(r.media) + '</b></td>' +
                  '<td>' + (r.city ? f.esc(r.city) : '<span class="na">н/д</span>') + '</td>' +
                  '<td>' + renderExtTitle(r.title, r.url) + '</td>' +
                  '<td style="white-space:nowrap">' + fmtDateRu(r.date) + '</td>' +
                  '<td class="num"><b>' + f.dec(r.ic, 3) + '</b></td>' +
                '</tr>'
              ).join('') +
            '</tbody>' +
          '</table></div>';
      } else {
        detailBodyHtml = subTools +
          '<div class="cit-group-list">' +
            groupedCiting.map((g, idx) => {
              const key = activeMedia.id + '|' + g.media;
              const isExp = !!expandedCiting[key];
              const citiesStr = g.cities.length ? g.cities.join(', ') : 'город н/д';
              return '<div class="cit-group-card">' +
                '<button type="button" class="cit-group-btn" data-cit-grp="' + f.esc(key) + '" aria-expanded="' + (isExp ? 'true' : 'false') + '">' +
                  '<div class="cit-group-left">' +
                    '<span class="tnum" style="color:var(--muted);font-weight:700">' + (idx + 1) + '.</span>' +
                    '<b>' + f.esc(g.media) + '</b>' +
                    '<span class="tr-pill">' + f.esc(citiesStr) + '</span>' +
                  '</div>' +
                  '<div class="cit-group-right">' +
                    '<span class="tr-pill is-accent">' + f.exactNum(g.items.length) + ' мат.</span>' +
                    '<span>макс. ИЦ <b>' + f.dec(isNum(g.maxIc) ? g.maxIc : null, 3) + '</b></span>' +
                    '<span>' + (isExp ? '▲' : '▼') + '</span>' +
                  '</div>' +
                '</button>' +
                (isExp
                  ? '<div class="cit-group-body"><div class="tr-table-wrap"><table class="tr-table is-compact">' +
                      '<thead><tr><th>Материал</th><th>Город</th><th>Дата</th><th class="num">ИЦ</th></tr></thead>' +
                      '<tbody>' +
                        g.items.map(r =>
                          '<tr>' +
                            '<td>' + renderExtTitle(r.title, r.url) + '</td>' +
                            '<td>' + (r.city ? f.esc(r.city) : '<span class="na">н/д</span>') + '</td>' +
                            '<td style="white-space:nowrap">' + fmtDateRu(r.date) + '</td>' +
                            '<td class="num"><b>' + f.dec(r.ic, 3) + '</b></td>' +
                          '</tr>'
                        ).join('') +
                      '</tbody>' +
                    '</table></div></div>'
                  : '') +
              '</div>';
            }).join('') +
          '</div>';
      }
    } else {
      detailBodyHtml = renderTopTable(activeMedia.topByIc);
    }

    const detailPanelHtml =
      '<section class="tr-panel">' +
        '<div class="tr-panel-head">' +
          '<div class="tr-panel-title">' +
            '<h2>' + (detailTab === 'top30' && top30List.length ? 'Топ-30 публикаций холдинга' : ('Детализация: ' + f.esc(activeMedia.name))) + '</h2>' +
            '<div class="tr-seg" role="group" aria-label="Выбор окружного СМИ">' +
              sortedMedia.map(m =>
                '<button type="button" data-cit-media="' + f.esc(m.id) + '" aria-pressed="' + (m.id === activeMedia.id ? 'true' : 'false') + '">' +
                  f.esc(m.name) +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
          '<div class="tr-seg" role="group" aria-label="Разрез детализации">' +
            '<button type="button" data-cit-dtab="topIc" aria-pressed="' + (detailTab === 'topIc' ? 'true' : 'false') + '">Топ-10 по ИЦ (' + (activeMedia.topByIc || []).length + ')</button>' +
            '<button type="button" data-cit-dtab="topCit" aria-pressed="' + (detailTab === 'topCit' ? 'true' : 'false') + '">Топ-10 по цитатам (' + (activeMedia.topByCitations || []).length + ')</button>' +
            '<button type="button" data-cit-dtab="citing" aria-pressed="' + (detailTab === 'citing' ? 'true' : 'false') + '">Цитирующие СМИ (' + groupedCiting.length + ')</button>' +
            (top30List.length ? '<button type="button" data-cit-dtab="top30" aria-pressed="' + (detailTab === 'top30' ? 'true' : 'false') + '">Топ-30 холдинга (' + top30List.length + ')</button>' : '') +
          '</div>' +
        '</div>' +
        detailBodyHtml +
      '</section>';

    rootEl.innerHTML =
      ctxHtml +
      cardsHtml +
      midHtml +
      detailPanelHtml +
      monthTrendPanelHtml;
  }

  function openCard(cardId, state, data) {
    if (!cardId || typeof cardId !== 'string') return;
    if (cardId.startsWith('cit:')) {
      openCitDrawer(cardId.slice(4), state, data);
    }
  }

  YMApp.registerTab('citation', { mount, render, openCard });
})();
