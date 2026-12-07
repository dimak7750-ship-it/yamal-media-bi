/* Tab 3 «Сайты» — 15 СМИ (Word), «Качество веб-трафика», 4 окр. СМИ (Excel/Метрика), ЧП-блэкаут */
(function () {
  'use strict';

  const VALID_SCOPES = ['all', 'regional', 'municipal'];
  const VALID_QSORTS = ['ynaoSharePct', 'dzenDependencyPct', 'engagedVisits'];
  const VALID_ASORTS = ['views', 'date', 'name'];
  const VALID_TSORTS = [
    'name', 'viewsSite', 'visitsTotal', 'visitsSite', 'visitsYnao',
    'ynaoSharePct', 'dzenDependencyPct', 'engagedVisits',
    'depth', 'bouncePct', 'materialsTotal', 'wellReadCount'
  ];
  const VALID_CM = ['ks', 'sp', 'ym', 'mk'];
  const MEDIA_SHORT = { ks: 'КС', sp: 'СП', ym: 'ЯМ', mk: 'МК' };

  let containerEl = null;
  let rootEl = null;
  let lastState = null;
  let lastData = null;
  const openAcc = Object.create(null);

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function fmtDateRu(iso) {
    if (!iso || typeof iso !== 'string') return 'н/д';
    const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return m[3] + '.' + m[2] + '.' + m[1];
    return YMApp.fmt.esc(iso);
  }

  function fmtSignedInt(v) {
    const f = YMApp.fmt;
    if (!isNum(v)) return 'н/д';
    const r = Math.round(v);
    if (r === 0) return '0';
    return (r > 0 ? '+' : f.MINUS) + f.exactNum(Math.abs(r));
  }

  function fmtCellOrNa(v, formatter) {
    return isNum(v) ? formatter(v) : '<span class="na">н/д</span>';
  }

  function resolveWebsiteSlices(state, data) {
    const web = (data && data.websites) || {};
    const periods = web.periods || {};
    const isWeek = state && state.mode === 'week';
    if (isWeek) {
      const selW = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
      const byW = web.byWeek || {};
      const wkObj = byW[selW] || (selW === '2026-11-29' ? periods.week : null);
      return {
        isWeek: true,
        periodKey: selW,
        wordSlice: wkObj ? wkObj.wordSlice : null,
        excelSlice: wkObj ? wkObj.excelSlice : null,
        monthObj: null
      };
    }
    const selM = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const byM = web.byMonth || {};
    const mObj = byM[selM] || (selM === '2026-11' ? periods.month : null);
    return {
      isWeek: false,
      periodKey: selM,
      wordSlice: mObj,
      excelSlice: mObj,
      monthObj: mObj
    };
  }

  function computeItemQualityWithPrev(it) {
    const q = (it && it.quality) || {};
    const vt = it && it.visitsTotal;
    const vs = it && it.visitsSite;
    const vy = it && it.visitsYnao;
    const bp = it && it.bouncePct;
    const vtd = it && it.visitsTotalDeltaPct;
    const vsd = it && it.visitsSiteDeltaPct;
    const vyd = it && it.visitsYnaoDeltaPct;
    const bpd = it && it.bounceDeltaPp;

    const pVs = isNum(vs) && isNum(vsd) && (1 + vsd / 100) > 0 ? vs / (1 + vsd / 100) : null;
    const pVt = isNum(vt) && isNum(vtd) && (1 + vtd / 100) > 0 ? vt / (1 + vtd / 100) : null;
    const pVy = isNum(vy) && isNum(vyd) && (1 + vyd / 100) > 0 ? vy / (1 + vyd / 100) : null;
    const pBp = isNum(bp) && isNum(bpd) ? Math.max(0, Math.min(100, bp - bpd)) : null;

    const ynaoSharePct = isNum(q.ynaoSharePct) ? q.ynaoSharePct : (isNum(vy) && isNum(vs) && vs > 0 && vy <= vs ? vy / vs * 100 : null);
    const prevYnaoSharePct = isNum(q.prevYnaoSharePct)
      ? q.prevYnaoSharePct
      : (pVy !== null && pVs !== null && pVs > 0 && pVy <= pVs ? pVy / pVs * 100 : null);
    const ynaoShareDeltaPp = isNum(q.ynaoShareDeltaPp)
      ? q.ynaoShareDeltaPp
      : (ynaoSharePct !== null && prevYnaoSharePct !== null ? ynaoSharePct - prevYnaoSharePct : null);

    const dzenDependencyPct = isNum(q.dzenDependencyPct)
      ? q.dzenDependencyPct
      : (isNum(vt) && isNum(vs) && vt > 0 && vt >= vs ? (vt - vs) / vt * 100 : null);
    const prevDzenDependencyPct = isNum(q.prevDzenDependencyPct)
      ? q.prevDzenDependencyPct
      : (pVt !== null && pVs !== null && pVt > 0 && pVt >= pVs ? (pVt - pVs) / pVt * 100 : null);
    const dzenDepDeltaPp = isNum(q.dzenDependencyDeltaPp)
      ? q.dzenDependencyDeltaPp
      : (dzenDependencyPct !== null && prevDzenDependencyPct !== null ? dzenDependencyPct - prevDzenDependencyPct : null);

    const engagedVisits = isNum(q.engagedVisits)
      ? q.engagedVisits
      : (isNum(vs) && isNum(bp) && bp >= 0 && bp <= 100 ? Math.round(vs * (1 - bp / 100)) : null);
    const prevEngagedVisits = isNum(q.prevEngagedVisits)
      ? q.prevEngagedVisits
      : (pVs !== null && pBp !== null ? Math.round(pVs * (1 - pBp / 100)) : null);
    const engagedDeltaPct = isNum(q.engagedVisitsDeltaPct)
      ? q.engagedVisitsDeltaPct
      : (engagedVisits !== null && prevEngagedVisits !== null && prevEngagedVisits > 0 ? (engagedVisits / prevEngagedVisits - 1) * 100 : null);

    return {
      ynaoSharePct,
      prevYnaoSharePct,
      ynaoShareDeltaPp,
      dzenDependencyPct,
      prevDzenDependencyPct,
      dzenDepDeltaPp,
      engagedVisits,
      prevEngagedVisits,
      engagedDeltaPct,
      pVs,
      pVt,
      pVy,
      pBp
    };
  }

  function sumMetric(items, getter) {
    let sum = 0;
    let count = 0;
    for (const it of items) {
      const v = typeof getter === 'function' ? getter(it) : it[getter];
      if (isNum(v)) {
        sum += v;
        count++;
      }
    }
    return { sum: count > 0 ? sum : null, count };
  }

  function weightedDelta(items, valKey, deltaKey) {
    let curSum = 0;
    let prevSum = 0;
    let matched = 0;
    for (const it of items) {
      const cur = it[valKey];
      const dp = it[deltaKey];
      if (isNum(cur) && isNum(dp) && (1 + dp / 100) > 0) {
        curSum += cur;
        prevSum += cur / (1 + dp / 100);
        matched++;
      }
    }
    if (!matched || prevSum <= 0) return { pct: null, partial: matched < items.length };
    return {
      pct: (curSum / prevSum - 1) * 100,
      partial: matched < items.length
    };
  }

  function computeQualityAggregate(items) {
    let ynaoNum = 0;
    let ynaoDen = 0;
    let ynaoPrevNum = 0;
    let ynaoPrevDen = 0;
    let ynaoCurMatched = 0;
    let ynaoDenMatched = 0;
    let ynaoPrevMatched = 0;

    let dzenTot = 0;
    let dzenSite = 0;
    let dzenPrevTot = 0;
    let dzenPrevSite = 0;
    let dzenCurMatched = 0;
    let dzenCurSiteMatched = 0;
    let dzenPrevMatched = 0;

    let engNum = 0;
    let engDen = 0;
    let engCurMatched = 0;
    let engCurDenMatched = 0;
    let engPrevNum = 0;
    let engPrevMatched = 0;

    let hasYnao = false;
    let hasDzen = false;
    let hasEng = false;

    for (const it of items) {
      const qd = computeItemQualityWithPrev(it);
      if (isNum(it.visitsYnao) && isNum(it.visitsSite) && it.visitsSite > 0) {
        ynaoNum += it.visitsYnao;
        ynaoDen += it.visitsSite;
        hasYnao = true;
        if (qd.pVy !== null && qd.pVs !== null && qd.pVs > 0) {
          ynaoCurMatched += it.visitsYnao;
          ynaoDenMatched += it.visitsSite;
          ynaoPrevNum += qd.pVy;
          ynaoPrevDen += qd.pVs;
          ynaoPrevMatched++;
        }
      }
      if (isNum(it.visitsTotal) && isNum(it.visitsSite) && it.visitsTotal > 0) {
        dzenTot += it.visitsTotal;
        dzenSite += it.visitsSite;
        hasDzen = true;
        if (qd.pVt !== null && qd.pVs !== null && qd.pVt > 0) {
          dzenCurMatched += it.visitsTotal;
          dzenCurSiteMatched += it.visitsSite;
          dzenPrevTot += qd.pVt;
          dzenPrevSite += qd.pVs;
          dzenPrevMatched++;
        }
      }
      const eng = qd.engagedVisits;
      if (isNum(eng) && isNum(it.visitsSite) && it.visitsSite > 0) {
        engNum += eng;
        engDen += it.visitsSite;
        hasEng = true;
        if (qd.pVs !== null && qd.pBp !== null) {
          engCurMatched += eng;
          engCurDenMatched += qd.pVs;
          engPrevNum += qd.pVs * (1 - qd.pBp / 100);
          engPrevMatched++;
        }
      }
    }

    const ynaoSharePct = hasYnao && ynaoDen > 0 ? (ynaoNum / ynaoDen) * 100 : null;
    const prevYnaoSharePct = ynaoPrevMatched > 0 && ynaoPrevDen > 0 ? (ynaoPrevNum / ynaoPrevDen) * 100 : null;
    const ynaoShareDeltaPp = (ynaoPrevMatched > 0 && ynaoDenMatched > 0 && prevYnaoSharePct !== null)
      ? ((ynaoCurMatched / ynaoDenMatched) * 100 - prevYnaoSharePct)
      : null;

    const dzenDependencyPct = hasDzen && dzenTot > 0 ? ((dzenTot - dzenSite) / dzenTot) * 100 : null;
    const prevDzenDependencyPct = dzenPrevMatched > 0 && dzenPrevTot > 0 ? ((dzenPrevTot - dzenPrevSite) / dzenPrevTot) * 100 : null;
    const dzenDepDeltaPp = (dzenPrevMatched > 0 && dzenCurMatched > 0 && prevDzenDependencyPct !== null)
      ? (((dzenCurMatched - dzenCurSiteMatched) / dzenCurMatched) * 100 - prevDzenDependencyPct)
      : null;

    const engagedVisits = hasEng ? engNum : null;
    const prevEngagedVisits = engPrevMatched > 0 && engCurDenMatched > 0 ? Math.round(engPrevNum) : null;
    const engagedDeltaPct = (engPrevMatched > 0 && engPrevNum > 0)
      ? ((engCurMatched / engPrevNum - 1) * 100)
      : null;

    return {
      ynaoSharePct,
      prevYnaoSharePct,
      ynaoShareDeltaPp,
      ynaoVisits: hasYnao ? ynaoNum : null,
      dzenDependencyPct,
      prevDzenDependencyPct,
      dzenDepDeltaPp,
      dzenVisitsDiff: hasDzen ? (dzenTot - dzenSite) : null,
      engagedVisits,
      prevEngagedVisits,
      engagedDeltaPct,
      engagedSharePct: hasEng && engDen > 0 ? (engNum / engDen) * 100 : null
    };
  }

  function getParams(state) {
    const p = (state && state.params) || new URLSearchParams();
    const rawScope = p.get('scope');
    const scope = VALID_SCOPES.includes(rawScope) ? rawScope : 'all';

    const rawQsort = p.get('qsort');
    const qsort = VALID_QSORTS.includes(rawQsort) ? rawQsort : 'dzenDependencyPct';

    const rawTsort = p.get('tsort');
    const tsort = VALID_TSORTS.includes(rawTsort) ? rawTsort : 'viewsSite';

    const rawTdir = p.get('tdir');
    const tdir = (rawTdir === 'asc' || rawTdir === 'desc')
      ? rawTdir
      : (tsort === 'name' ? 'asc' : 'desc');

    const rawCm = p.get('cm');
    const cm = VALID_CM.includes(rawCm) ? rawCm : 'ks';

    const rawAsort = p.get('asort');
    const asort = VALID_ASORTS.includes(rawAsort) ? rawAsort : 'views';

    const ahide = p.get('ahide') === '1' ? '1' : '0';
    const amedia = p.get('amedia') || 'all';

    return { scope, qsort, tsort, tdir, cm, asort, ahide, amedia };
  }

  function getRowSortVal(item, key) {
    if (!item) return null;
    if (key === 'name') return item.name || '';
    if (key === 'ynaoSharePct' || key === 'dzenDependencyPct' || key === 'engagedVisits') {
      return item.quality ? item.quality[key] : null;
    }
    return item[key];
  }

  function sortRows(items, tsort, tdir) {
    const dir = tdir === 'asc' ? 1 : -1;
    return items.slice().sort((a, b) => {
      const av = getRowSortVal(a, tsort);
      const bv = getRowSortVal(b, tsort);
      if (tsort === 'name') {
        return String(av).localeCompare(String(bv), 'ru') * dir;
      }
      const aOk = isNum(av);
      const bOk = isNum(bv);
      if (!aOk && !bOk) return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
      if (!aOk) return 1;
      if (!bOk) return -1;
      if (av === bv) return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
      return (av - bv) * dir;
    });
  }

  function medianOf(nums) {
    if (!nums.length) return null;
    const s = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    if (s.length % 2 === 1) return s[mid];
    return (s[mid - 1] + s[mid]) / 2;
  }

  function renderKvBars(obj, totalArticles, totalViews, emptyNotice) {
    const f = YMApp.fmt;
    const entries = Object.entries(obj || {}).map(([k, v]) => ({
      label: k,
      count: v && isNum(v.count) ? v.count : 0,
      views: v && isNum(v.views) ? v.views : 0
    })).sort((a, b) => b.views - a.views || b.count - a.count);

    if (!entries.length) {
      return '<div class="ws-info-note">' + f.esc(emptyNotice || 'Данные отсутствуют') + '</div>';
    }
    const maxViews = Math.max(1, ...entries.map(e => e.views));
    return entries.map(e => {
      const w = (e.views / maxViews * 100).toFixed(1);
      const shareArt = totalArticles > 0 ? (e.count / totalArticles) * 100 : null;
      const shareViews = totalViews > 0 ? (e.views / totalViews) * 100 : null;
      const tip = f.esc(e.label) + '<br>Материалы: ' + f.exactNum(e.count) + ' (' + f.pct(shareArt, 1) + ')<br>Просмотры: ' + f.exactNum(e.views) + ' (' + f.pct(shareViews, 1) + ')';
      return '<div class="tr-bar-row" data-tip="' + f.esc(tip) + '">' +
        '<div class="tr-bar-lbl">' + f.esc(e.label) + '</div>' +
        '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w + '%"></div></div>' +
        '<div class="tr-bar-val">' + f.exactNum(e.views) + ' <small style="color:var(--muted);font-weight:600">(' + f.exactNum(e.count) + ')</small></div>' +
      '</div>';
    }).join('');
  }

  /* ---------- Drill-Down Drawer ---------- */
  function openSiteDrawer(siteId, state, data) {
    const f = YMApp.fmt;
    const resolved = resolveWebsiteSlices(state, data);
    const isWeek = resolved.isWeek;
    const wordSlice = resolved.wordSlice;
    const excelSlice = resolved.excelSlice;
    const list = (wordSlice && wordSlice.summary15) || [];
    const item = list.find(x => x.id === siteId);
    if (!item) {
      YMApp.closeDrawer(true);
      return;
    }

    const q = computeItemQualityWithPrev(item);
    const cList = (excelSlice && excelSlice.content4) || [];
    const cItem = cList.find(x => x.id === item.id) || null;
    const blackout = isWeek && excelSlice && excelSlice.blackout ? excelSlice.blackout : null;
    const bItem = blackout && Array.isArray(blackout.byMedia) ? blackout.byMedia.find(x => x.id === item.id) : null;

    const sourcesHtml = (item.trafficSources || []).length
      ? item.trafficSources.map(s =>
          '<div class="d-row">' +
            '<span>' + f.esc(s.source) + '</span>' +
            '<span class="tnum"><b>' + f.pct(s.sharePct, 2).replace(',00%', '%') + '</b> <small class="' + f.deltaCls(s.deltaPct, 1) + '">' + f.deltaPct(s.deltaPct, 1) + '</small></span>' +
          '</div>'
        ).join('')
      : '<div class="d-row"><span class="na">Источники трафика в отчёте Word приводятся только для 4 окружных СМИ</span></div>';

    const topArticleTitle = (item.topArticle && item.topArticle.title && String(item.topArticle.title).trim())
      ? f.esc(item.topArticle.title)
      : '<span class="na">Топ-материал не выделен в отчёте (н/д)</span>';
    const topArticleHtml = item.topArticle
      ? '<div class="d-row">' +
          '<div><div class="ws-art-meta">' + fmtDateRu(item.topArticle.date) + '</div><div class="ws-art-title">' + topArticleTitle + '</div></div>' +
          '<b class="tnum">' + f.exactNum(item.topArticle.views) + '</b>' +
        '</div>'
      : '';

    const kssNoteHtml = (!isWeek && item.id === 'ks' && resolved.monthObj && resolved.monthObj.kssWordVsExcelNote)
      ? '<div class="tr-banner" style="font-size:11.5px">' + f.esc(resolved.monthObj.kssWordVsExcelNote) + '</div>'
      : '';

    const threshNoteHtml = item.thresholdNote
      ? '<div class="tr-banner" style="font-size:11.5px">✱ ' + f.esc(item.thresholdNote) + '</div>'
      : '';

    const contentSectionHtml = cItem
      ? '<div><strong>Контент-аналитика и Метрика (' + (isWeek ? '✱ Excel ' + f.esc((excelSlice && excelSlice.label) || '') : 'Excel ' + f.esc((resolved.monthObj && resolved.monthObj.sliceDate) || '01–30.11.2026')) + ')</strong></div>' +
        kssNoteHtml +
        '<div class="d-grid">' +
          '<div class="d-stat"><div class="lbl">Материалы (Excel)</div><div class="val">' + f.exactNum(cItem.articlesCount) + '</div><div class="na">просм. табл.: ' + f.exactNum(cItem.viewsSum) + '</div></div>' +
          '<div class="d-stat"><div class="lbl">Метрика: все просм.</div><div class="val">' + f.exactNum(cItem.metrica && cItem.metrica.allViews) + '</div><div class="na">посет.: ' + f.exactNum(cItem.metrica && cItem.metrica.allVisitors) + '</div></div>' +
          '<div class="d-stat"><div class="lbl">Метрика: ЯНАО</div><div class="val">' + f.exactNum(cItem.metrica && cItem.metrica.ynaoViews) + '</div><div class="na">посет.: ' + f.exactNum(cItem.metrica && cItem.metrica.ynaoVisitors) + '</div></div>' +
        '</div>'
      : '';

    const boEventTitle = (excelSlice && excelSlice.blackout && excelSlice.blackout.event) || 'Спецтема недели';
    const blackoutSectionHtml = bItem
      ? '<div><strong>' + f.esc(boEventTitle) + ' (сегменты не суммируются)</strong></div>' +
        '<div class="d-grid">' +
          '<div class="d-stat"><div class="lbl">Материалы по теме</div><div class="val">' + f.exactNum(bItem.articlesCount) + '</div><div class="na">' + f.esc((excelSlice && excelSlice.label) || '') + '</div></div>' +
          '<div class="d-stat"><div class="lbl">Федеральный блок</div><div class="val">' + f.exactNum(bItem.federal && bItem.federal.views) + '</div><div class="na">посет.: ' + f.exactNum(bItem.federal && bItem.federal.visitors) + '</div></div>' +
          '<div class="d-stat"><div class="lbl">Сегмент ЯНАО</div><div class="val">' + f.exactNum(bItem.ynao && bItem.ynao.views) + '</div><div class="na">посет.: ' + f.exactNum(bItem.ynao && bItem.ynao.visitors) + '</div></div>' +
        '</div>'
      : '';

    const bodyHtml =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">Просмотры сайта</div><div class="val">' + f.exactNum(item.viewsSite) + '</div><div class="' + f.deltaCls(item.viewsSiteDeltaPct, 1) + '">' + f.deltaPct(item.viewsSiteDeltaPct, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Визиты (сайт+Дзен)</div><div class="val">' + f.exactNum(item.visitsTotal) + '</div><div class="' + f.deltaCls(item.visitsTotalDeltaPct, 1) + '">' + f.deltaPct(item.visitsTotalDeltaPct, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Визиты сайта</div><div class="val">' + f.exactNum(item.visitsSite) + '</div><div class="' + f.deltaCls(item.visitsSiteDeltaPct, 1) + '">' + f.deltaPct(item.visitsSiteDeltaPct, 1) + '</div></div>' +
      '</div>' +
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">Визиты из ЯНАО</div><div class="val">' + f.exactNum(item.visitsYnao) + '</div><div class="' + f.deltaCls(item.visitsYnaoDeltaPct, 1) + '">' + f.deltaPct(item.visitsYnaoDeltaPct, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Глубина / Отказы</div><div class="val">' + f.dec(item.depth, 2) + ' / ' + f.pct(item.bouncePct, 2) + '</div><div><span class="' + f.deltaCls(item.depthDeltaPct, 1) + '">' + f.deltaPct(item.depthDeltaPct, 1) + '</span> · <span class="' + f.deltaCls(item.bounceDeltaPp, 2, true) + '">' + f.deltaPp(item.bounceDeltaPp, 2) + '</span></div></div>' +
        '<div class="d-stat"><div class="lbl">Материалы / хор. чит.</div><div class="val">' + f.exactNum(item.materialsTotal) + ' / ' + f.exactNum(item.wellReadCount) + '</div><div class="na">' + (item.wellReadThreshold ? f.esc(item.wellReadThreshold) : 'порог: н/д') + '</div></div>' +
      '</div>' +
      threshNoteHtml +
      '<div class="ov-quality">' +
        '<div class="ov-q-head"><span>Качество веб-трафика</span><span>' + (item.group === 'regional' ? 'Окружное СМИ' : 'Муниципальное СМИ') + '</span></div>' +
        '<div class="ov-q-grid">' +
          '<div class="ov-q-item" data-tip="Визиты из ЯНАО ÷ Визиты сайта × 100%"><div class="ov-q-lbl">Доля ЯНАО <span class="' + f.deltaCls(q.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(q.ynaoShareDeltaPp, 1) + '</span></div><div class="ov-q-val">' + f.pct(q.ynaoSharePct, 1) + '</div><div class="ov-q-sub">пред. ' + f.pct(q.prevYnaoSharePct, 1) + ' · ' + f.exactNum(item.visitsYnao) + ' виз.</div></div>' +
          '<div class="ov-q-item" data-tip="(Визиты сайт+Дзен − Визиты сайта) ÷ Визиты сайт+Дзен × 100%; снижение — плюс"><div class="ov-q-lbl">Завис. от Дзена <span class="' + f.deltaCls(q.dzenDepDeltaPp, 1, true) + '">' + f.deltaPp(q.dzenDepDeltaPp, 1) + '</span></div><div class="ov-q-val">' + f.pct(q.dzenDependencyPct, 1) + '</div><div class="ov-q-sub">пред. ' + f.pct(q.prevDzenDependencyPct, 1) + ' · гл. ' + f.dec(item.depth, 2) + '</div></div>' +
          '<div class="ov-q-item" data-tip="Визиты сайта × (1 − Отказы)"><div class="ov-q-lbl">Вовлеч. визиты <span class="' + f.deltaCls(q.engagedDeltaPct, 1) + '">' + f.deltaPct(q.engagedDeltaPct, 1) + '</span></div><div class="ov-q-val">' + f.exactNum(q.engagedVisits) + '</div><div class="ov-q-sub">пред. ' + f.exactNum(q.prevEngagedVisits) + ' · отк. ' + f.pct(item.bouncePct, 2) + '</div></div>' +
        '</div>' +
      '</div>' +
      (topArticleHtml ? '<div><strong>Топ-материал (Word)</strong></div><div class="d-list">' + topArticleHtml + '</div>' : '') +
      '<div><strong>Источники трафика (Word)</strong></div>' +
      '<div class="d-list">' + sourcesHtml + '</div>' +
      contentSectionHtml +
      blackoutSectionHtml +
      '<div class="d-actions">' +
        '<button type="button" class="btn-secondary" id="wsDrawerClose">Закрыть</button>' +
        (cItem ? '<button type="button" class="btn-primary" id="wsDrawerSelectCm">Выбрать в контент-панели</button>' : '') +
      '</div>';

    const subtitle = isWeek
      ? '✱ Срез Word: ' + ((wordSlice && wordSlice.label) || '16–22.11.2026') + (cItem ? ' · Excel: ' + ((excelSlice && excelSlice.label) || '23–29.11.2026') : '')
      : '01–30.11.2026 · Ноябрь 2026 · ' + (item.group === 'regional' ? 'Окружное СМИ' : 'Муниципальное СМИ');

    YMApp.openDrawer(item.name, subtitle, bodyHtml, { cardId: 'site:' + item.id });

    const closeBtn = document.getElementById('wsDrawerClose');
    if (closeBtn) closeBtn.addEventListener('click', () => YMApp.closeDrawer());
    const cmBtn = document.getElementById('wsDrawerSelectCm');
    if (cmBtn) {
      cmBtn.addEventListener('click', () => {
        YMApp.setState({ patchParams: { cm: item.id }, card: null });
      });
    }
  }

  /* ---------- Lifecycle ---------- */
  function mount(el) {
    containerEl = el;
    containerEl.innerHTML = '<div class="tr-page ws-root"></div>';
    rootEl = containerEl.querySelector('.ws-root');

    rootEl.addEventListener('toggle', evt => {
      const det = evt.target;
      if (det && det.matches && det.matches('details[data-acc]')) {
        openAcc[det.dataset.acc] = det.open;
      }
    }, true);

    rootEl.addEventListener('click', evt => {
      const goPerBtn = evt.target.closest('[data-ws-go-period]');
      if (goPerBtn) {
        const key = goPerBtn.dataset.wsGoPeriod;
        if (lastState && lastState.mode === 'week') {
          YMApp.setState({ patchParams: { w: key, c: null }, card: null });
        } else {
          YMApp.setState({ patchParams: { m: key, w: null, c: null, per: null }, card: null });
        }
        return;
      }

      const scopeBtn = evt.target.closest('[data-ws-scope]');
      if (scopeBtn) {
        YMApp.setState({ patchParams: { scope: scopeBtn.dataset.wsScope } });
        return;
      }

      const qBtn = evt.target.closest('[data-ws-qsort]');
      if (qBtn) {
        YMApp.setState({ patchParams: { qsort: qBtn.dataset.wsQsort } });
        return;
      }

      const tBtn = evt.target.closest('[data-ws-tsort]');
      if (tBtn) {
        const col = tBtn.dataset.wsTsort;
        const cur = getParams(lastState);
        const nextDir = cur.tsort === col
          ? (cur.tdir === 'desc' ? 'asc' : 'desc')
          : (col === 'name' ? 'asc' : 'desc');
        YMApp.setState({ patchParams: { tsort: col, tdir: nextDir } });
        return;
      }

      const cmBtn = evt.target.closest('[data-ws-cm]');
      if (cmBtn) {
        YMApp.setState({ patchParams: { cm: cmBtn.dataset.wsCm } });
        return;
      }

      const asortBtn = evt.target.closest('[data-ws-asort]');
      if (asortBtn) {
        openAcc.sources = true;
        YMApp.setState({ patchParams: { asort: asortBtn.dataset.wsAsort } });
        return;
      }

      const ahideBtn = evt.target.closest('[data-ws-ahide]');
      if (ahideBtn) {
        openAcc.sources = true;
        const cur = getParams(lastState);
        YMApp.setState({ patchParams: { ahide: cur.ahide === '1' ? null : '1' } });
        return;
      }

      const siteEl = evt.target.closest('[data-ws-site]');
      if (siteEl) {
        openSiteDrawer(siteEl.dataset.wsSite, lastState, lastData);
      }
    });

    rootEl.addEventListener('change', evt => {
      const sel = evt.target.closest('[data-ws-amedia]');
      if (sel) {
        openAcc.sources = true;
        YMApp.setState({ patchParams: { amedia: sel.value === 'all' ? null : sel.value } });
      }
    });
  }

  function render(state, data) {
    if (!rootEl) return;
    lastState = state;
    lastData = data;
    const f = YMApp.fmt;
    const webRoot = (data && data.websites) || {};
    const periods = webRoot.periods;
    if (!periods) {
      rootEl.innerHTML = '<div class="card stub-panel"><h2>Нет данных по сайтам</h2></div>';
      return;
    }

    const resolved = resolveWebsiteSlices(state, data);
    const isWeek = resolved.isWeek;
    const { scope, qsort, tsort, tdir, cm, asort, ahide, amedia } = getParams(state);

    const wordSlice = resolved.wordSlice;
    const excelSlice = resolved.excelSlice;
    const allSummary = (wordSlice && wordSlice.summary15) || [];
    const content4 = (excelSlice && excelSlice.content4) || [];

    if (!allSummary.length && !content4.length) {
      const curLbl = isWeek
        ? (YMApp.getSelectedWeekLabel ? YMApp.getSelectedWeekLabel() : resolved.periodKey)
        : (YMApp.getSelectedMonthLabel ? YMApp.getSelectedMonthLabel() : resolved.periodKey);
      const availKeys = isWeek
        ? Object.keys(webRoot.byWeek || {}).sort()
        : Object.keys(webRoot.byMonth || {}).sort();
      const targetKey = availKeys.length ? availKeys[availKeys.length - 1] : (isWeek ? '2026-11-29' : '2026-11');
      const targetLbl = isWeek ? '23.11–29.11.2026' : ((webRoot.byMonth && webRoot.byMonth[targetKey] && webRoot.byMonth[targetKey].label) || 'Ноябрь 2026');
      rootEl.innerHTML =
        '<div class="tr-ctx">' +
          '<div class="tr-ctx-badges">' +
            '<strong>' + (isWeek ? 'Неделя' : 'Месяц') + ' · ' + f.esc(curLbl) + '</strong>' +
            '<span class="tr-pill">Отчёт по сайтам не приложен</span>' +
          '</div>' +
          '<div class="tr-ctx-right">Источники: Word (15 СМИ) · Excel (4 окр. СМИ)</div>' +
        '</div>' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head"><div class="tr-panel-title"><h2>Отчёт по сайтам за ' + f.esc(curLbl) + ' не приложен</h2></div></div>' +
          '<p style="margin:0;color:var(--ink-2);line-height:1.5">Для режима «' + (isWeek ? 'Неделя' : 'Месяц') + '» используются строго ' + (isWeek ? 'недельные' : 'месячные') + ' выгрузки сайтов. Переключите период на доступный отчёт или добавьте файлы в <code>inputs/' + (isWeek ? 'week' : 'month') + '/websites/</code>.</p>' +
          '<div><button type="button" class="btn-primary" data-ws-go-period="' + f.esc(targetKey) + '">Перейти к отчёту ' + f.esc(targetLbl) + ' →</button></div>' +
        '</section>';
      return;
    }

    const regionalCount = allSummary.filter(x => x.group === 'regional').length;
    const municipalCount = allSummary.filter(x => x.group === 'municipal').length;
    const filteredSummary = scope === 'all'
      ? allSummary
      : allSummary.filter(x => x.group === scope);

    /* ---------- Calm Single Context Strip (no yellow banners) ---------- */
    let topBannerHtml = '';
    if (!isWeek) {
      const mNoteText = resolved.monthObj && resolved.monthObj.kssWordVsExcelNote
        ? ' · ✱ ' + resolved.monthObj.kssWordVsExcelNote
        : '';
      topBannerHtml =
        '<div class="tr-ctx">' +
          '<div class="tr-ctx-badges">' +
            '<strong>Месяц · ' + f.esc((wordSlice && wordSlice.label) || 'Ноябрь 2026') + '</strong>' +
            '<span class="tr-pill is-accent">Срез: ' + f.esc((wordSlice && wordSlice.sliceDate) || '01–30.11.2026') + '</span>' +
            '<span class="tr-pill">' + f.esc(allSummary.length + ' СМИ (Word) · ' + content4.length + ' окр. СМИ (Excel)') + '</span>' +
          '</div>' +
          '<div class="tr-ctx-right">' + f.esc((wordSlice && wordSlice.sourceWord) || '') + f.esc(mNoteText) + '</div>' +
        '</div>';
    } else {
      topBannerHtml =
        '<div class="tr-ctx">' +
          '<div class="tr-ctx-badges">' +
            '<strong>Неделя · Раздельные срезы без подгонки дат</strong>' +
            '<span class="tr-pill' + (wordSlice && wordSlice.laggingByWeek ? ' is-flag' : ' is-accent') + '">' + (wordSlice && wordSlice.laggingByWeek ? '✱ ' : '') + 'Срез Word: ' + f.esc((wordSlice && wordSlice.label) || '16–22.11.2026') + ' (' + allSummary.length + ' СМИ)</span>' +
            (excelSlice
              ? '<span class="tr-pill is-flag">✱ Срез Excel: ' + f.esc(excelSlice.label || '23–29.11.2026') + ' (' + content4.length + ' окр. СМИ)</span>'
              : '<span class="tr-pill">Excel за выбранную неделю не приложен</span>') +
          '</div>' +
          '<div class="tr-ctx-right">' + f.esc((wordSlice && wordSlice.sourceWord) || '') + (excelSlice && excelSlice.sourceExcel ? ' · ' + f.esc(excelSlice.sourceExcel) : '') + '</div>' +
        '</div>';
    }

    /* ---------- Block A: 6-Card Executive KPI Ribbon (includes 3 Quality metrics with deltas) ---------- */
    const aggViews = sumMetric(filteredSummary, 'viewsSite');
    const aggVisitsTotal = sumMetric(filteredSummary, 'visitsTotal');
    const aggVisitsSite = sumMetric(filteredSummary, 'visitsSite');
    const aggVisitsYnao = sumMetric(filteredSummary, 'visitsYnao');

    const dViews = weightedDelta(filteredSummary, 'viewsSite', 'viewsSiteDeltaPct');
    const dVisitsTotal = weightedDelta(filteredSummary, 'visitsTotal', 'visitsTotalDeltaPct');
    const dVisitsSite = weightedDelta(filteredSummary, 'visitsSite', 'visitsSiteDeltaPct');
    const qAgg = computeQualityAggregate(filteredSummary);

    const blockABadge = isWeek
      ? '<span class="tr-pill' + (wordSlice && wordSlice.laggingByWeek ? ' is-flag' : '') + '">Word: ' + f.esc((wordSlice && wordSlice.label) || '16–22.11.2026') + (wordSlice && wordSlice.laggingByWeek ? ' ✱' : '') + '</span>'
      : '<span class="tr-pill">' + f.esc((wordSlice && wordSlice.sliceDate) || '01–30.11.2026') + ' · Word (' + allSummary.length + ' СМИ)</span>';

    const kpiHtml =
      '<div class="ws-kpi-grid">' +
        '<div class="ws-kpi-card" data-tip="Сумма просмотров сайтов (без Дзена) по выбранному периметру">' +
          '<div class="ws-kpi-lbl"><span>Просмотры сайта</span><span class="' + f.deltaCls(dViews.pct, 1) + '">' + f.deltaPct(dViews.pct, 1) + (dViews.partial ? ' ✱' : '') + '</span></div>' +
          '<div class="ws-kpi-val">' + f.shortNum(aggViews.sum) + '</div>' +
          '<div class="ws-kpi-sub">' + f.exactNum(aggViews.sum) + ' · ' + filteredSummary.length + ' СМИ</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="Сумма визитов на сайт и в Дзен; не суммируется с просмотрами">' +
          '<div class="ws-kpi-lbl"><span>Визиты (сайт + Дзен)</span><span class="' + f.deltaCls(dVisitsTotal.pct, 1) + '">' + f.deltaPct(dVisitsTotal.pct, 1) + (dVisitsTotal.partial ? ' ✱' : '') + '</span></div>' +
          '<div class="ws-kpi-val">' + f.shortNum(aggVisitsTotal.sum) + '</div>' +
          '<div class="ws-kpi-sub">' + f.exactNum(aggVisitsTotal.sum) + '</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="Прямые/поисковые/переходные визиты непосредственно на сайт (без Дзена)">' +
          '<div class="ws-kpi-lbl"><span>Визиты сайта</span><span class="' + f.deltaCls(dVisitsSite.pct, 1) + '">' + f.deltaPct(dVisitsSite.pct, 1) + (dVisitsSite.partial ? ' ✱' : '') + '</span></div>' +
          '<div class="ws-kpi-val">' + f.shortNum(aggVisitsSite.sum) + '</div>' +
          '<div class="ws-kpi-sub">без Дзена (' + f.exactNum(aggVisitsSite.sum) + ')</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="' + f.esc('Доля ЯНАО (%) = Визиты из ЯНАО ÷ Визиты сайта × 100%\nПред. период: ' + f.pct(qAgg.prevYnaoSharePct, 2) + ' (' + f.deltaPp(qAgg.ynaoShareDeltaPp, 2) + ')') + '">' +
          '<div class="ws-kpi-lbl"><span>Доля ЯНАО</span><span class="' + f.deltaCls(qAgg.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(qAgg.ynaoShareDeltaPp, 1) + '</span></div>' +
          '<div class="ws-kpi-val">' + f.pct(qAgg.ynaoSharePct, 1) + '</div>' +
          '<div class="ws-kpi-sub">пред. ' + f.pct(qAgg.prevYnaoSharePct, 1) + ' · ' + f.exactNum(aggVisitsYnao.sum) + ' виз.</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="' + f.esc('Зависимость от Дзена (%) = (Сайт+Дзен − Сайт) ÷ (Сайт+Дзен) × 100%; снижение — положительный знак; риск >=75%\nПред. период: ' + f.pct(qAgg.prevDzenDependencyPct, 2) + ' (' + f.deltaPp(qAgg.dzenDepDeltaPp, 2) + ')') + '">' +
          '<div class="ws-kpi-lbl"><span>Зависимость Дзена</span><span class="' + f.deltaCls(qAgg.dzenDepDeltaPp, 1, true) + '">' + f.deltaPp(qAgg.dzenDepDeltaPp, 1) + '</span></div>' +
          '<div class="ws-kpi-val">' + f.pct(qAgg.dzenDependencyPct, 1) + '</div>' +
          '<div class="ws-kpi-sub">пред. ' + f.pct(qAgg.prevDzenDependencyPct, 1) + ' · ' + f.shortNum(qAgg.dzenVisitsDiff) + ' в Дзене</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="' + f.esc('Вовлечённые визиты = Визиты сайта × (1 − Отказы)\nПред. период: ' + f.exactNum(qAgg.prevEngagedVisits) + ' (' + f.deltaPct(qAgg.engagedDeltaPct, 1) + ')') + '">' +
          '<div class="ws-kpi-lbl"><span>Вовлечённые визиты</span><span class="' + f.deltaCls(qAgg.engagedDeltaPct, 1) + '">' + f.deltaPct(qAgg.engagedDeltaPct, 1) + '</span></div>' +
          '<div class="ws-kpi-val">' + f.shortNum(qAgg.engagedVisits) + '</div>' +
          '<div class="ws-kpi-sub">пред. ' + f.shortNum(qAgg.prevEngagedVisits) + ' · без отк. ' + f.pct(qAgg.engagedSharePct, 1) + '</div>' +
        '</div>' +
      '</div>';

    /* ---------- Priority Block: «Качество веб-трафика» (inside collapsible accordion) ---------- */
    const qMeta = {
      ynaoSharePct: {
        title: 'Доля ЯНАО (%)',
        aggStr: f.pct(qAgg.ynaoSharePct, 1),
        deltaHtml: '<span class="' + f.deltaCls(qAgg.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(qAgg.ynaoShareDeltaPp, 1) + '</span> <small style="color:var(--muted)">(пред. ' + f.pct(qAgg.prevYnaoSharePct, 1) + ')</small>',
        formula: 'Визиты из ЯНАО ÷ Визиты сайта × 100%',
        tip: 'Доля ЯНАО (%) = Визиты из ЯНАО ÷ Визиты сайта × 100%. Показывает, какая часть аудитории сайта находится в округе (агрегат по сумме числителей и знаменателей).'
      },
      dzenDependencyPct: {
        title: 'Зависимость от Дзена (%)',
        aggStr: f.pct(qAgg.dzenDependencyPct, 1),
        deltaHtml: '<span class="' + f.deltaCls(qAgg.dzenDepDeltaPp, 1, true) + '">' + f.deltaPp(qAgg.dzenDepDeltaPp, 1) + '</span> <small style="color:var(--muted)">(пред. ' + f.pct(qAgg.prevDzenDependencyPct, 1) + ')</small>',
        formula: '(Визиты сайт+Дзен − Визиты сайта) ÷ Визиты сайт+Дзен × 100%',
        tip: 'Зависимость от Дзена (%) = (Визиты сайт+Дзен − Визиты сайта) ÷ Визиты сайт+Дзен × 100%. Значение >= 75% сигнализирует о высокой концентрации трафика на платформе Дзен.'
      },
      engagedVisits: {
        title: 'Вовлечённые визиты (без отказов)',
        aggStr: f.exactNum(qAgg.engagedVisits),
        deltaHtml: '<span class="' + f.deltaCls(qAgg.engagedDeltaPct, 1) + '">' + f.deltaPct(qAgg.engagedDeltaPct, 1) + '</span> <small style="color:var(--muted)">(пред. ' + f.exactNum(qAgg.prevEngagedVisits) + ')</small>',
        formula: 'Визиты сайта × (1 − Отказы / 100%)',
        tip: 'Вовлечённые визиты (без отказов) = Визиты сайта × (1 − Отказы). Оценивает число визитов без мгновенного ухода; интерпретируется вместе с процентом отказов и глубиной.'
      }
    };

    // Dynamic highlights from filtered slice summary
    const bounceValid = filteredSummary.filter(x => isNum(x.bouncePct)).slice().sort((a, b) => b.bouncePct - a.bouncePct);
    const maxBounce = bounceValid[0] || null;
    const minBounce = bounceValid[bounceValid.length - 1] || null;

    const dzenRisks = filteredSummary
      .filter(x => x.quality && isNum(x.quality.dzenDependencyPct) && x.quality.dzenDependencyPct >= 75)
      .slice()
      .sort((a, b) => b.quality.dzenDependencyPct - a.quality.dzenDependencyPct);

    const ynaoLeaders = filteredSummary
      .filter(x => x.quality && isNum(x.quality.ynaoSharePct))
      .slice()
      .sort((a, b) => b.quality.ynaoSharePct - a.quality.ynaoSharePct);
    const topYnao = ynaoLeaders[0] || null;

    const bounceHlHtml = (maxBounce && minBounce && maxBounce !== minBounce)
      ? '<div class="ws-hl-item is-warn">' +
          '<strong>Отказы (методологическая оговорка)</strong>' +
          'Контраст между <b>' + f.esc(maxBounce.name) + '</b> (' + f.pct(maxBounce.bouncePct, 1) + ', вовлеч. ' + f.exactNum(maxBounce.quality && maxBounce.quality.engagedVisits) + ' из ' + f.exactNum(maxBounce.visitsSite) + ') и <b>' + f.esc(minBounce.name) + '</b> (' + f.pct(minBounce.bouncePct, 1) + ') отражает особенности счётчика/редиректов — вовлечённые визиты оценивайте вместе с глубиной.' +
        '</div>'
      : '';

    const dzenHlHtml = '<div class="ws-hl-item' + (dzenRisks.length ? ' is-warn' : '') + '">' +
      '<strong>Риск зависимости от Дзена (≥ 75%)</strong>' +
      (dzenRisks.length
        ? 'Высокая доля Дзена у ' + dzenRisks.length + ' СМИ: ' + dzenRisks.map(x => '<b>' + f.esc(x.name) + '</b> (' + f.pct(x.quality.dzenDependencyPct, 1) + ')').join(', ') + ' — риск при изменении алгоритмов ленты.'
        : 'Среди СМИ выбранного среза нет площадок с зависимостью от Дзена ≥ 75%.') +
      '</div>';

    const ynaoHlHtml = topYnao
      ? '<div class="ws-hl-item">' +
          '<strong>Локальный фокус ЯНАО</strong>' +
          'Лидер по доле окружной аудитории — <b>' + f.esc(topYnao.name) + '</b>: <b>' + f.pct(topYnao.quality.ynaoSharePct, 1) + '</b> (' + f.exactNum(topYnao.visitsYnao) + ' из ' + f.exactNum(topYnao.visitsSite) + ' визитов сайта).' +
        '</div>'
      : '';

    // Quality horizontal bar chart (scale strictly from 0)
    const qSorted = filteredSummary.slice().sort((a, b) => {
      const av = a.quality ? a.quality[qsort] : null;
      const bv = b.quality ? b.quality[qsort] : null;
      const aOk = isNum(av);
      const bOk = isNum(bv);
      if (!aOk && !bOk) return String(a.name).localeCompare(String(b.name), 'ru');
      if (!aOk) return 1;
      if (!bOk) return -1;
      return bv - av;
    });
    const maxEng = Math.max(1, ...qSorted.map(x => (x.quality && isNum(x.quality.engagedVisits)) ? x.quality.engagedVisits : 0));

    const qBarsHtml = qSorted.map(it => {
      const val = it.quality ? it.quality[qsort] : null;
      let widthPct = 0;
      let fillCls = 'ws-bar-fill';
      let valStr = '<span class="na">н/д</span>';

      if (isNum(val)) {
        if (qsort === 'engagedVisits') {
          widthPct = Math.max(0, (val / maxEng) * 100);
          valStr = f.exactNum(val) + ' <small style="color:var(--muted);font-weight:600">(отк. ' + f.pct(it.bouncePct, 1) + ')</small>';
        } else {
          widthPct = Math.max(0, Math.min(100, val));
          valStr = f.pct(val, 1);
          if (qsort === 'dzenDependencyPct' && val >= 75) fillCls += ' is-risk';
          if (qsort === 'ynaoSharePct' && val >= 40) fillCls += ' is-good';
        }
      }

      const tip = f.esc(it.name) + ' · клик для карточки<br>' +
        'Доля ЯНАО: ' + f.pct(it.quality && it.quality.ynaoSharePct, 1) + '<br>' +
        'Зависимость от Дзена: ' + f.pct(it.quality && it.quality.dzenDependencyPct, 1) + '<br>' +
        'Вовлечённые визиты: ' + f.exactNum(it.quality && it.quality.engagedVisits) + ' (отказы ' + f.pct(it.bouncePct, 2) + ')';

      return '<div class="tr-bar-row is-click" data-ws-site="' + f.esc(it.id) + '" data-tip="' + f.esc(tip) + '">' +
        '<div class="tr-bar-lbl">' + f.esc(it.name) + '</div>' +
        '<div class="tr-bar-track"><div class="' + fillCls + '" style="width:' + widthPct.toFixed(2) + '%"></div></div>' +
        '<div class="tr-bar-val">' + valStr + '</div>' +
      '</div>';
    }).join('');

    const qualityBlockHtml =
      '<details class="bi-acc" data-acc="quality"' + (openAcc.quality ? ' open' : '') + '>' +
        '<summary>' +
          '<div class="bi-acc-left">' +
            '<span class="bi-acc-caret">▶</span>' +
            '<span class="bi-acc-title">Качество веб-трафика по всем СМИ — рейтинг барами и оговорки</span>' +
            '<span class="tr-pill is-accent">ЯНАО ' + f.pct(qAgg.ynaoSharePct, 1) + '</span>' +
            '<span class="tr-pill">Дзен ' + f.pct(qAgg.dzenDependencyPct, 1) + '</span>' +
          '</div>' +
          '<span class="bi-acc-right">клик — развернуть бары</span>' +
        '</summary>' +
        '<div class="bi-acc-body">' +
          '<div class="ws-q-tabs">' +
            VALID_QSORTS.map(key => {
              const meta = qMeta[key];
              const active = qsort === key;
              return '<button type="button" class="ws-q-tab" data-ws-qsort="' + key + '" aria-pressed="' + (active ? 'true' : 'false') + '" data-tip="' + f.esc(meta.tip) + '">' +
                '<div class="ws-q-tab-top"><span>' + f.esc(meta.title) + '</span>' + (active ? '<span class="tr-pill is-accent">Сортировка</span>' : '') + '</div>' +
                '<div class="ws-q-tab-val">' + meta.aggStr + ' <small style="font-size:12px;font-weight:700">' + meta.deltaHtml + '</small></div>' +
                '<small class="ws-formula">Формула: ' + f.esc(meta.formula) + '</small>' +
              '</button>';
            }).join('') +
          '</div>' +
          '<div class="ws-highlights">' + bounceHlHtml + dzenHlHtml + ynaoHlHtml + '</div>' +
          '<div class="ws-q-bars">' + qBarsHtml + '</div>' +
        '</div>' +
      '</details>';

    /* ---------- Compact Table Helper + Executive Split (4 Regional on top, 11 Municipal in Accordion) ---------- */
    const tableCols = [
      { key: 'name', label: 'СМИ', num: false, tip: 'Издание (окружное / муниципальное)' },
      { key: 'viewsSite', label: 'Просм. сайта', num: true, tip: 'Просмотры на сайте без Дзена и Δ% к пред. периоду' },
      { key: 'visitsTotal', label: 'Виз. сайт+Дзен', num: true, tip: 'Совокупные визиты сайта и Дзена' },
      { key: 'visitsSite', label: 'Визиты сайта', num: true, tip: 'Визиты непосредственно на сайт' },
      { key: 'visitsYnao', label: 'Визиты ЯНАО', num: true, tip: 'Визиты из ЯНАО' },
      { key: 'ynaoSharePct', label: 'Доля ЯНАО', num: true, tip: 'Визиты из ЯНАО ÷ Визиты сайта × 100%' },
      { key: 'dzenDependencyPct', label: 'Дзен %', num: true, tip: '(Сайт+Дзен − Сайт) ÷ (Сайт+Дзен) × 100%; снижение — плюс; оранжевым выделено >= 75%' },
      { key: 'engagedVisits', label: 'Вовлеч. виз.', num: true, tip: 'Визиты сайта × (1 − Отказы)' },
      { key: 'depth', label: 'Глубина', num: true, tip: 'Глубина просмотров (стр./визит)' },
      { key: 'bouncePct', label: 'Отказы', num: true, tip: 'Доля отказов (%) и изменение в п.п.; снижение — плюс' },
      { key: 'materialsTotal', label: 'Материалы', num: true, tip: 'Выпуск материалов в отчёте Word' },
      { key: 'wellReadCount', label: 'Хор. чит.', num: true, tip: 'Публикации выше порога отчёта' }
    ];

    const renderTableRows = items => items.map(it => {
      const q = computeItemQualityWithPrev(it);
      const dzenVal = q.dzenDependencyPct;
      const dzenRisk = isNum(dzenVal) && dzenVal >= 75;
      const grpBadge = it.group === 'regional' ? 'Окр.' : 'Муниц.';
      const threshBadge = it.thresholdNote
        ? ' <span class="flag" data-tip="' + f.esc(it.thresholdNote) + '">✱</span>'
        : '';

      return '<tr>' +
        '<td><button type="button" class="ws-site-btn" data-ws-site="' + f.esc(it.id) + '">' + f.esc(it.name) + ' <span class="ws-grp-tag">' + grpBadge + '</span></button></td>' +
        '<td class="num">' + fmtCellOrNa(it.viewsSite, v => '<b>' + f.exactNum(v) + '</b>') + '<span class="ws-sub-num ' + f.deltaCls(it.viewsSiteDeltaPct, 1) + '">' + f.deltaPct(it.viewsSiteDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.visitsTotal, v => f.exactNum(v)) + '<span class="ws-sub-num ' + f.deltaCls(it.visitsTotalDeltaPct, 1) + '">' + f.deltaPct(it.visitsTotalDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.visitsSite, v => f.exactNum(v)) + '<span class="ws-sub-num ' + f.deltaCls(it.visitsSiteDeltaPct, 1) + '">' + f.deltaPct(it.visitsSiteDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.visitsYnao, v => f.exactNum(v)) + '<span class="ws-sub-num ' + f.deltaCls(it.visitsYnaoDeltaPct, 1) + '">' + f.deltaPct(it.visitsYnaoDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(q.ynaoSharePct, v => f.pct(v, 1)) + '<span class="ws-sub-num ' + f.deltaCls(q.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(q.ynaoShareDeltaPp, 1) + '</span></td>' +
        '<td class="num' + (dzenRisk ? ' ws-risk' : '') + '">' + fmtCellOrNa(dzenVal, v => f.pct(v, 1)) + '<span class="ws-sub-num ' + f.deltaCls(q.dzenDepDeltaPp, 1, true) + '">' + f.deltaPp(q.dzenDepDeltaPp, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(q.engagedVisits, v => f.exactNum(v)) + '<span class="ws-sub-num ' + f.deltaCls(q.engagedDeltaPct, 1) + '">' + f.deltaPct(q.engagedDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.depth, v => f.dec(v, 2)) + '<span class="ws-sub-num ' + f.deltaCls(it.depthDeltaPct, 1) + '">' + f.deltaPct(it.depthDeltaPct, 1) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.bouncePct, v => f.pct(v, 2)) + '<span class="ws-sub-num ' + f.deltaCls(it.bounceDeltaPp, 2, true) + '">' + f.deltaPp(it.bounceDeltaPp, 2) + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.materialsTotal, v => f.exactNum(v)) + '<span class="ws-sub-num ' + f.deltaCls(it.materialsDeltaAbs, 0) + '">' + (isNum(it.materialsDeltaAbs) ? fmtSignedInt(it.materialsDeltaAbs) : '<span class="na">н/д</span>') + '</span></td>' +
        '<td class="num">' + fmtCellOrNa(it.wellReadCount, v => f.exactNum(v)) + threshBadge + '<span class="ws-sub-num">' + (it.wellReadThreshold ? f.esc(it.wellReadThreshold) : '<span class="na">н/д</span>') + (isNum(it.wellReadDeltaAbs) ? ' (<span class="' + f.deltaCls(it.wellReadDeltaAbs, 0) + '">' + fmtSignedInt(it.wellReadDeltaAbs) + '</span>)' : '') + '</span></td>' +
      '</tr>';
    }).join('');

    const thHtml = tableCols.map(c => {
      const isAct = tsort === c.key;
      const ariaSort = isAct ? (tdir === 'asc' ? 'ascending' : 'descending') : 'none';
      const arrow = isAct ? (tdir === 'asc' ? '▲' : '▼') : '';
      return '<th class="' + (c.num ? 'num' : '') + '" aria-sort="' + ariaSort + '">' +
        '<button type="button" class="ws-th-sort' + (isAct ? ' is-active' : '') + '" data-ws-tsort="' + c.key + '" data-tip="' + f.esc(c.tip) + '">' +
          f.esc(c.label) + (arrow ? ' <span>' + arrow + '</span>' : '') +
        '</button>' +
      '</th>';
    }).join('');

    const primaryItems = scope === 'all'
      ? sortRows(allSummary.filter(x => x.group === 'regional'), tsort, tdir)
      : sortRows(filteredSummary, tsort, tdir);
    const primaryTitle = scope === 'all'
      ? 'Флагманы холдинга (4 окружных СМИ · Word)'
      : ('Сводка по сайтам (Word · ' + primaryItems.length + ' СМИ)');

    const tableBlockHtml =
      '<section class="tr-panel">' +
        '<div class="tr-panel-head">' +
          '<div class="tr-panel-title">' +
            '<h2>' + primaryTitle + '</h2>' +
            blockABadge +
          '</div>' +
          '<span class="tr-panel-sub">Клик по СМИ — карточка; сортировка по заголовку</span>' +
        '</div>' +
        '<div class="tr-table-wrap">' +
          '<table class="tr-table is-compact">' +
            '<thead><tr>' + thHtml + '</tr></thead>' +
            '<tbody>' + renderTableRows(primaryItems) + '</tbody>' +
          '</table>' +
        '</div>' +
      '</section>';

    /* ---------- Municipal Accordion (when scope === 'all') ---------- */
    const municipalItems = allSummary.filter(x => x.group === 'municipal');
    const municipalSorted = sortRows(municipalItems, tsort, tdir);
    const municipalAccHtml = scope === 'all'
      ? '<details class="bi-acc" data-acc="municipal"' + (openAcc.municipal ? ' open' : '') + '>' +
          '<summary>' +
            '<div class="bi-acc-left">' +
              '<span class="bi-acc-caret">▶</span>' +
              '<span class="bi-acc-title">Муниципальные сайты (' + municipalItems.length + ' СМИ) — таблица и топ-материалы</span>' +
              '<span class="tr-pill">Word</span>' +
            '</div>' +
            '<span class="bi-acc-right">клик — развернуть 11 СМИ</span>' +
          '</summary>' +
          '<div class="bi-acc-body">' +
            '<div class="tr-table-wrap"><table class="tr-table is-compact"><thead><tr>' + thHtml + '</tr></thead><tbody>' + renderTableRows(municipalSorted) + '</tbody></table></div>' +
          '</div>' +
        '</details>'
      : '';

    /* ---------- Regional Traffic Sources & Municipal Top Articles (Accordion) ---------- */
    const regionalItems = allSummary.filter(x => x.group === 'regional');
    const sourcesCardsHtml = regionalItems.map(it => {
      const srcs = (it.trafficSources || []).slice(0, 6);
      const rows = srcs.map(s => {
        const w = isNum(s.sharePct) ? Math.max(0, Math.min(100, s.sharePct)) : 0;
        const valTxt = isNum(s.sharePct) ? f.pct(s.sharePct, 1) : '<span class="na">н/д</span>';
        const dTxt = isNum(s.deltaPct)
          ? '<span class="' + f.deltaCls(s.deltaPct, 1) + '">' + f.deltaPct(s.deltaPct, 1) + '</span>'
          : '<span class="na">н/д</span>';
        return '<div class="ws-src-row">' +
          '<span class="ws-src-name" title="' + f.esc(s.source) + '">' + f.esc(s.source) + '</span>' +
          '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w.toFixed(1) + '%"></div></div>' +
          '<span class="tnum">' + valTxt + ' ' + dTxt + '</span>' +
        '</div>';
      }).join('') || '<div class="na">н/д</div>';

      return '<div class="ws-src-card">' +
        '<div class="ws-src-head">' +
          '<button type="button" class="ws-site-btn" data-ws-site="' + f.esc(it.id) + '">' + f.esc(it.name) + '</button>' +
          '<span class="tr-pill">' + (it.trafficSources || []).length + ' ист.</span>' +
        '</div>' +
        '<div class="ws-src-list">' + rows + '</div>' +
      '</div>';
    }).join('');

    const validTopItems = municipalItems
      .filter(it => it.topArticle && isNum(it.topArticle.views))
      .slice()
      .sort((a, b) => (b.topArticle.views - a.topArticle.views) || String(a.name || '').localeCompare(String(b.name || ''), 'ru'));
    const rankById = Object.create(null);
    validTopItems.forEach((it, idx) => { rankById[it.id] = idx + 1; });

    const amediaValid = amedia === 'all' || municipalItems.some(x => x.id === amedia);
    const activeAmedia = amediaValid ? amedia : 'all';

    let filteredArts = municipalItems.slice();
    if (activeAmedia !== 'all') {
      filteredArts = filteredArts.filter(it => it.id === activeAmedia);
    }
    if (ahide === '1') {
      filteredArts = filteredArts.filter(it => it.topArticle && isNum(it.topArticle.views));
    }

    filteredArts.sort((a, b) => {
      const aa = a.topArticle;
      const bb = b.topArticle;
      if (asort === 'name') {
        return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
      }
      if (asort === 'date') {
        const ad = aa && aa.date ? String(aa.date) : '';
        const bd = bb && bb.date ? String(bb.date) : '';
        if (!ad && !bd) return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
        if (!ad) return 1;
        if (!bd) return -1;
        if (ad !== bd) return bd.localeCompare(ad);
        const av = aa && isNum(aa.views) ? aa.views : -1;
        const bv = bb && isNum(bb.views) ? bb.views : -1;
        return (bv - av) || String(a.name || '').localeCompare(String(b.name || ''), 'ru');
      }
      const av = aa && isNum(aa.views) ? aa.views : null;
      const bv = bb && isNum(bb.views) ? bb.views : null;
      const aOk = isNum(av);
      const bOk = isNum(bv);
      if (!aOk && !bOk) return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
      if (!aOk) return 1;
      if (!bOk) return -1;
      return (bv - av) || String(a.name || '').localeCompare(String(b.name || ''), 'ru');
    });

    const municipalArtsHtml = filteredArts.length
      ? filteredArts.map(it => {
          const art = it.topArticle;
          const rank = rankById[it.id] || null;
          const rankBadge = '<span class="ws-art-rank' + (rank && rank <= 3 ? ' is-top' : '') + '">' + (rank ? ('#' + rank) : '—') + '</span>';
          return '<div class="ws-art-row">' +
            '<div class="ws-art-main">' +
              '<div class="ws-art-meta">' + rankBadge + '<button type="button" class="ws-site-btn" data-ws-site="' + f.esc(it.id) + '">' + f.esc(it.name) + '</button>' + (art && art.date ? ' · ' + fmtDateRu(art.date) : '') + '</div>' +
              '<div class="ws-art-title">' + (art && art.title ? f.esc(art.title) : '<span class="na">Топ-материал не выделен в отчёте (н/д)</span>') + '</div>' +
            '</div>' +
            '<div class="tnum" style="white-space:nowrap">' + (art && isNum(art.views) ? '<b>' + f.exactNum(art.views) + '</b> просм.' : '<span class="na">н/д</span>') + '</div>' +
          '</div>';
        }).join('')
      : '<div class="ws-info-note">Нет материалов по выбранному фильтру</div>';

    const artControlsHtml =
      '<div class="ws-art-controls">' +
        '<div class="tr-seg" role="group" aria-label="Сортировка топ-материалов">' +
          '<button type="button" data-ws-asort="views" aria-pressed="' + (asort === 'views' ? 'true' : 'false') + '">Просмотры ▼</button>' +
          '<button type="button" data-ws-asort="date" aria-pressed="' + (asort === 'date' ? 'true' : 'false') + '">Дата ▼</button>' +
          '<button type="button" data-ws-asort="name" aria-pressed="' + (asort === 'name' ? 'true' : 'false') + '">СМИ А–Я</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
          '<div class="tr-seg"><button type="button" data-ws-ahide aria-pressed="' + (ahide === '1' ? 'true' : 'false') + '">Скрыть н/д</button></div>' +
          '<select class="tv-sel" data-ws-amedia aria-label="Фильтр по СМИ">' +
            '<option value="all"' + (activeAmedia === 'all' ? ' selected' : '') + '>Все СМИ (' + municipalItems.length + ')</option>' +
            municipalItems.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ru')).map(m =>
              '<option value="' + f.esc(m.id) + '"' + (activeAmedia === m.id ? ' selected' : '') + '>' + f.esc(m.name) + '</option>'
            ).join('') +
          '</select>' +
        '</div>' +
      '</div>';

    const sourcesAndTopsHtml =
      '<details class="bi-acc" data-acc="sources"' + (openAcc.sources ? ' open' : '') + '>' +
        '<summary>' +
          '<div class="bi-acc-left">' +
            '<span class="bi-acc-caret">▶</span>' +
            '<span class="bi-acc-title">Источники трафика (4 окр. СМИ) и рейтинг топ-материалов муниципальных сайтов</span>' +
            blockABadge +
          '</div>' +
          '<span class="bi-acc-right">клик — развернуть</span>' +
        '</summary>' +
        '<div class="bi-acc-body">' +
          '<div class="ws-two-col">' +
            '<div><div style="font-weight:800;font-size:13px;margin-bottom:7px">Источники трафика (4 окружных СМИ · Word)</div><div class="ws-sources-grid">' + sourcesCardsHtml + '</div></div>' +
            '<div><div style="font-weight:800;font-size:13px;margin-bottom:7px">Рейтинг топ-материалов муниципальных СМИ (' + filteredArts.length + ' из ' + municipalItems.length + ' · без ПДн)</div>' + artControlsHtml + '<div class="ws-top-articles">' + municipalArtsHtml + '</div></div>' +
          '</div>' +
        '</div>' +
      '</details>';

    /* ---------- Block B: 4 Regional Content Analytics & Metrica (Excel) ---------- */
    const activeCm = content4.find(x => x.id === cm) || content4[0] || null;
    const blockBBadge = isWeek
      ? '<span class="tr-pill is-flag">Срез Excel: ' + f.esc((excelSlice && excelSlice.label) || '23–29.11.2026') + ' ✱</span>'
      : '<span class="tr-pill">' + f.esc((wordSlice && wordSlice.sliceDate) || '01–30.11.2026') + ' · Excel (КСС/СПС/ЯМС/МКС)</span>';

    const cmCardsHtml = content4.map(c => {
      const isAct = activeCm && c.id === activeCm.id;
      const met = c.metrica || {};
      const metMainLine = (met.allVisitors == null && isNum(met.allVisits))
        ? 'Метрика: <b>' + f.exactNum(met.allViews) + '</b> просм. · виз.: <b>' + f.exactNum(met.allVisits) + '</b>'
        : 'Метрика: <b>' + f.exactNum(met.allViews) + '</b> просм. · посет.: <b>' + f.exactNum(met.allVisitors) + '</b>';
      return '<button type="button" class="ws-cm-card" data-ws-cm="' + f.esc(c.id) + '" aria-pressed="' + (isAct ? 'true' : 'false') + '">' +
        '<div class="ws-cm-name"><span>' + f.esc(c.name) + '</span><span class="tr-pill">' + f.esc(MEDIA_SHORT[c.id] || c.id.toUpperCase()) + '</span></div>' +
        '<div class="ws-cm-line">Выпуск: <b>' + f.exactNum(c.articlesCount) + '</b> мат. · <b>' + f.exactNum(c.viewsSum) + '</b> просм.</div>' +
        '<div class="ws-cm-line">Медиана / среднее: <b>' + f.dec(c.viewsMedian, 1) + '</b> / <b>' + f.dec(c.viewsMean, 1) + '</b></div>' +
        '<div class="ws-cm-line">' + metMainLine + '</div>' +
        '<div class="ws-cm-line">Метрика ЯНАО: <b>' + f.exactNum(met.ynaoViews) + '</b> просм. · <b>' + f.exactNum(met.ynaoVisitors) + '</b> посет.</div>' +
      '</button>';
    }).join('');

    let cmBreakdownHtml = '';
    if (activeCm) {
      const unspec = activeCm.unspecifiedTopic || { count: 0, views: 0 };
      const unspecShare = activeCm.articlesCount > 0 ? (unspec.count / activeCm.articlesCount) * 100 : null;
      const topics = activeCm.topTopics || [];
      const maxTopicViews = Math.max(1, ...topics.map(t => isNum(t.views) ? t.views : 0));

      const topicsBarsHtml = topics.length
        ? topics.map(t => {
            const w = isNum(t.views) ? (t.views / maxTopicViews * 100).toFixed(1) : '0';
            const mean = t.count > 0 ? t.views / t.count : null;
            const tip = f.esc(t.topic) + '<br>Материалы: ' + f.exactNum(t.count) + '<br>Просмотры: ' + f.exactNum(t.views) + '<br>Среднее на материал: ' + f.dec(mean, 1);
            return '<div class="tr-bar-row" data-tip="' + f.esc(tip) + '">' +
              '<div class="tr-bar-lbl">' + f.esc(t.topic) + '</div>' +
              '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w + '%"></div></div>' +
              '<div class="tr-bar-val">' + f.exactNum(t.views) + ' <small style="color:var(--muted);font-weight:600">(' + f.exactNum(t.count) + ')</small></div>' +
            '</div>';
          }).join('')
        : '<div class="ws-info-note">Топ тем отсутствует в выгрузке.</div>';

      const kssReminder = (!isWeek && activeCm.id === 'ks' && resolved.monthObj && resolved.monthObj.kssWordVsExcelNote)
        ? '<div class="tr-banner" style="font-size:12px">' + f.esc(resolved.monthObj.kssWordVsExcelNote) + '</div>'
        : '';

      cmBreakdownHtml =
        kssReminder +
        '<div class="ws-breakdown-grid">' +
          '<div class="ws-sub-card">' +
            '<h4><span>Формат материалов</span><span class="tr-pill">' + f.esc(activeCm.name) + '</span></h4>' +
            renderKvBars(
              activeCm.byFormat,
              activeCm.articlesCount,
              activeCm.viewsSum,
              'Разбивка по формату не формируется: в выгрузке Excel «' + activeCm.name + '» столбец формата содержит URL-адреса материалов.'
            ) +
          '</div>' +
          '<div class="ws-sub-card">' +
            '<h4><span>География повестки (Регион / Федералка)</span><span class="tr-pill">' + f.exactNum(activeCm.articlesCount) + ' мат.</span></h4>' +
            renderKvBars(activeCm.byScope, activeCm.articlesCount, activeCm.viewsSum) +
          '</div>' +
          '<div class="ws-sub-card">' +
            '<h4><span>Происхождение контента</span><span class="tr-pill">просмотры (материалы)</span></h4>' +
            renderKvBars(activeCm.byType, activeCm.articlesCount, activeCm.viewsSum) +
          '</div>' +
          '<div class="ws-sub-card">' +
            '<h4><span>Топ-10 тем по просмотрам</span><span class="tr-pill">шкала от 0</span></h4>' +
            topicsBarsHtml +
            '<div class="ws-unspec-note">Без указания темы: <b>' + f.exactNum(unspec.count) + '</b> мат. (' + f.exactNum(unspec.views) + ' просм.' + (unspecShare != null ? ', ' + f.pct(unspecShare, 1) + ' выпуска' : '') + ')</div>' +
          '</div>' +
        '</div>';
    }

    const blockBHtml = content4.length
      ? '<details class="bi-acc" data-acc="content"' + ((!allSummary.length || openAcc.content) ? ' open' : '') + '>' +
          '<summary>' +
            '<div class="bi-acc-left">' +
              '<span class="bi-acc-caret">▶</span>' +
              '<span class="bi-acc-title">Контент-аналитика и Метрика (' + content4.length + ' окружных СМИ · Excel: форматы, Регион/Федералка, темы)</span>' +
              blockBBadge +
            '</div>' +
            '<span class="bi-acc-right">клик — развернуть</span>' +
          '</summary>' +
          '<div class="bi-acc-body">' +
            '<div class="ws-cm-grid">' + cmCardsHtml + '</div>' +
            cmBreakdownHtml +
          '</div>' +
        '</details>'
      : '';

    /* ---------- Block C (Week Mode Only): ЧП-блэкаут Салехарда ---------- */
    let blockCHtml = '';
    if (isWeek && excelSlice && excelSlice.blackout) {
      const bo = excelSlice.blackout;
      const byMedia = bo.byMedia || [];
      const maxFedViews = Math.max(1, ...byMedia.map(x => (x.federal && isNum(x.federal.views)) ? x.federal.views : 0));
      const maxYnaoViews = Math.max(1, ...byMedia.map(x => (x.ynao && isNum(x.ynao.views)) ? x.ynao.views : 0));

      const boRowsHtml = byMedia.map(m => {
        const fedV = m.federal ? m.federal.views : null;
        const fedVis = m.federal ? m.federal.visitors : null;
        const ynV = m.ynao ? m.ynao.views : null;
        const ynVis = m.ynao ? m.ynao.visitors : null;
        const fw = isNum(fedV) ? (fedV / maxFedViews * 100).toFixed(1) : '0';
        const yw = isNum(ynV) ? (ynV / maxYnaoViews * 100).toFixed(1) : '0';

        return '<tr>' +
          '<td><b>' + f.esc(m.name) + '</b></td>' +
          '<td class="num">' + f.exactNum(m.articlesCount) + '</td>' +
          '<td class="num ws-split-cell is-fed">' + f.exactNum(fedVis) + '</td>' +
          '<td class="num"><b>' + f.exactNum(fedV) + '</b><div class="tr-bar-track" style="margin-top:4px"><div class="tr-bar-fill" style="width:' + fw + '%"></div></div></td>' +
          '<td class="num ws-split-cell is-ynao">' + f.exactNum(ynVis) + '</td>' +
          '<td class="num"><b>' + f.exactNum(ynV) + '</b><div class="tr-bar-track" style="margin-top:4px"><div class="tr-bar-fill is-good" style="width:' + yw + '%"></div></div></td>' +
        '</tr>';
      }).join('');

      const uraRows = bo.responseTimingUra || [];
      const uraSummaryHtml = ['ks', 'sp', 'ym', 'mk'].map(id => {
        const vals = uraRows.map(r => r.delaysMin && r.delaysMin[id]).filter(isNum);
        const med = medianOf(vals);
        const medStr = med == null ? '<span class="na">н/д</span>' : (Number.isInteger(med) ? f.exactNum(med) : f.dec(med, 1)) + ' мин';
        const mObj = byMedia.find(x => x.id === id);
        return '<div class="ws-kpi-card" data-tip="Медиана задержки относительно «Ура.ру» рассчитана строго по ненулевым событиям (' + vals.length + ' из ' + uraRows.length + '); пропуски (н/д) не приравниваются к 0">' +
          '<div class="ws-kpi-lbl"><span>' + f.esc(mObj ? mObj.name : MEDIA_SHORT[id]) + '</span><span>' + vals.length + '/' + uraRows.length + ' соб.</span></div>' +
          '<div class="ws-kpi-val">' + medStr + '</div>' +
          '<div class="ws-kpi-sub">медианная задержка к «Ура.ру»</div>' +
        '</div>';
      }).join('');

      const uraTrHtml = uraRows.map(r => {
        const d = r.delaysMin || {};
        const validVals = ['ks', 'sp', 'ym', 'mk'].map(k => d[k]).filter(isNum);
        const minDelay = validVals.length ? Math.min(...validVals) : null;
        const cell = key => {
          const val = d[key];
          if (!isNum(val)) return '<td class="num"><span class="na">н/д</span></td>';
          const isFast = minDelay !== null && val === minDelay;
          return '<td class="num' + (isFast ? ' ws-fastest' : '') + '">' + f.exactNum(val) + ' мин</td>';
        };
        return '<tr class="' + (r.isFirstEvent ? 'ws-first-ev' : '') + '">' +
          '<td style="white-space:nowrap">' + f.esc(r.timeLabel) + (r.isFirstEvent ? ' <span class="tr-pill is-accent">Первое</span>' : '') + '</td>' +
          '<td>' + f.esc(r.title) + '</td>' +
          cell('ks') + cell('sp') + cell('ym') + cell('mk') +
        '</tr>';
      }).join('');

      const boAccTitle = uraRows.length
        ? ('Спецблок ЧП: ' + f.esc(bo.event || 'Блэкаут Салехарда (27–28.11.2026)') + ' и оперативность к «Ура.ру»')
        : ('Спецтема недели: ' + f.esc(bo.event || 'Спецтема') + ' (федеральный блок и сегмент ЯНАО)');
      const uraBlockHtml = uraRows.length
        ? ('<div class="tr-panel-head" style="margin-top:4px">' +
            '<div class="tr-panel-title"><h3>Оперативность реакции относительно «Ура.ру» (' + uraRows.length + ' событий)</h3></div>' +
            '<span class="tr-panel-sub">зелёным отмечено минимальное время реакции в строке; пропуски «н/д» не учитываются в медиане</span>' +
          '</div>' +
          '<div class="ws-ura-kpis">' + uraSummaryHtml + '</div>' +
          '<div class="tr-table-wrap">' +
            '<table class="tr-table is-compact">' +
              '<thead><tr><th>Время</th><th>Событие</th><th class="num">КС (мин)</th><th class="num">СП (мин)</th><th class="num">ЯМ (мин)</th><th class="num">МК (мин)</th></tr></thead>' +
              '<tbody>' + uraTrHtml + '</tbody>' +
            '</table>' +
          '</div>')
        : '';

      blockCHtml =
        '<details class="bi-acc" data-acc="blackout"' + (openAcc.blackout ? ' open' : '') + '>' +
          '<summary>' +
            '<div class="bi-acc-left">' +
              '<span class="bi-acc-caret">▶</span>' +
              '<span class="bi-acc-title">' + boAccTitle + '</span>' +
              blockBBadge +
            '</div>' +
            '<span class="bi-acc-right">клик — развернуть</span>' +
          '</summary>' +
          '<div class="bi-acc-body">' +
            '<div class="tr-table-wrap">' +
              '<table class="tr-table is-compact">' +
                '<thead>' +
                  '<tr>' +
                    '<th rowspan="2">СМИ</th>' +
                    '<th rowspan="2" class="num">Материалы</th>' +
                    '<th colspan="2" class="ws-split-hdr is-fed">Федеральный / общий блок</th>' +
                    '<th colspan="2" class="ws-split-hdr is-ynao">Сегмент ЯНАО</th>' +
                  '</tr>' +
                  '<tr>' +
                    '<th class="num ws-split-hdr is-fed">Посетители</th>' +
                    '<th class="num">Просмотры (от 0)</th>' +
                    '<th class="num ws-split-hdr is-ynao">Посетители</th>' +
                    '<th class="num">Просмотры (от 0)</th>' +
                  '</tr>' +
                '</thead>' +
                '<tbody>' + boRowsHtml + '</tbody>' +
              '</table>' +
            '</div>' +
            uraBlockHtml +
          '</div>' +
        '</details>';
    }

    if (!allSummary.length && content4.length) {
      const curLbl = isWeek
        ? (YMApp.getSelectedWeekLabel ? YMApp.getSelectedWeekLabel() : resolved.periodKey)
        : (YMApp.getSelectedMonthLabel ? YMApp.getSelectedMonthLabel() : resolved.periodKey);
      const fullWordWeek = Object.keys(webRoot.byWeek || {}).sort().reverse().find(k => {
        const w = webRoot.byWeek[k];
        return w && w.wordSlice && Array.isArray(w.wordSlice.summary15) && w.wordSlice.summary15.length && !w.wordSlice.laggingByWeek;
      }) || '2026-12-06';
      const fullWordLbl = String((webRoot.byWeek && webRoot.byWeek[fullWordWeek] && webRoot.byWeek[fullWordWeek].wordSlice && webRoot.byWeek[fullWordWeek].wordSlice.label) || '30.11–06.12').replace(/\.20\d{2}$/, '');

      let metViewsSum = 0, metVisSum = 0, metVisitsSum = 0, artSum = 0, tabViewsSum = 0;
      let hasVis = false, hasVisits = false;
      for (const c of content4) {
        const met = c.metrica || {};
        if (isNum(met.allViews)) metViewsSum += met.allViews;
        if (isNum(met.allVisitors)) { metVisSum += met.allVisitors; hasVis = true; }
        if (isNum(met.allVisits)) { metVisitsSum += met.allVisits; hasVisits = true; }
        if (isNum(c.articlesCount)) artSum += c.articlesCount;
        if (isNum(c.viewsSum)) tabViewsSum += c.viewsSum;
      }
      const avgViewsPerArt = artSum > 0 ? tabViewsSum / artSum : null;
      const secondLbl = (!hasVis && hasVisits) ? 'Визиты Метрики' : 'Посетители Метрики';
      const secondVal = (!hasVis && hasVisits) ? metVisitsSum : (hasVis ? metVisSum : null);

      const excelOnlyCtx =
        '<div class="tr-ctx">' +
          '<div class="tr-ctx-badges">' +
            '<strong>' + (isWeek ? 'Неделя' : 'Месяц') + ' · Срез Excel: ' + f.esc((excelSlice && excelSlice.label) || curLbl) + '</strong>' +
            '<span class="tr-pill is-accent">' + content4.length + ' окружных СМИ (Excel)</span>' +
            '<span class="tr-pill is-flag">Word-сводка (15 СМИ) не приложена</span>' +
          '</div>' +
          '<div class="tr-ctx-right">' +
            (isWeek ? '<button type="button" class="ov-link" data-ws-go-period="' + f.esc(fullWordWeek) + '">Перейти к неделе с полным Word (' + f.esc(fullWordLbl) + ') →</button>' : '') +
          '</div>' +
        '</div>';

      const excelOnlyKpi =
        '<div class="ws-kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">' +
          '<div class="ws-kpi-card"><div class="ws-kpi-lbl"><span>Метрика · Просмотры</span><span class="tr-pill">4 окр. СМИ</span></div><div class="ws-kpi-val">' + f.shortNum(metViewsSum) + '</div><div class="ws-kpi-sub">' + f.exactNum(metViewsSum) + ' · без Дзена</div></div>' +
          '<div class="ws-kpi-card"><div class="ws-kpi-lbl"><span>' + secondLbl + '</span><span class="tr-pill">Метрика</span></div><div class="ws-kpi-val">' + f.shortNum(secondVal) + '</div><div class="ws-kpi-sub">' + f.exactNum(secondVal) + '</div></div>' +
          '<div class="ws-kpi-card"><div class="ws-kpi-lbl"><span>Выпуск материалов</span><span class="tr-pill">Excel</span></div><div class="ws-kpi-val">' + f.exactNum(artSum) + '</div><div class="ws-kpi-sub">просм. в табл.: ' + f.shortNum(tabViewsSum) + '</div></div>' +
          '<div class="ws-kpi-card"><div class="ws-kpi-lbl"><span>Ср. на материал</span><span class="tr-pill">таблицы</span></div><div class="ws-kpi-val">' + f.dec(avgViewsPerArt, 1) + '</div><div class="ws-kpi-sub">КСС / СПС / ЯМС / МКС</div></div>' +
        '</div>';

      rootEl.innerHTML = excelOnlyCtx + excelOnlyKpi + blockBHtml + blockCHtml;
      return;
    }

    /* ---------- Scope Bar + Assemble ---------- */
    const scopeToolbarHtml =
      '<div class="ws-toolbar">' +
        '<div class="tr-seg" role="group" aria-label="Фильтр периметра СМИ">' +
          '<button type="button" data-ws-scope="all" aria-pressed="' + (scope === 'all' ? 'true' : 'false') + '">Все (' + allSummary.length + ')</button>' +
          '<button type="button" data-ws-scope="regional" aria-pressed="' + (scope === 'regional' ? 'true' : 'false') + '">Окружные (' + regionalCount + ')</button>' +
          '<button type="button" data-ws-scope="municipal" aria-pressed="' + (scope === 'municipal' ? 'true' : 'false') + '">Муниципальные (' + municipalCount + ')</button>' +
        '</div>' +
        blockABadge +
      '</div>';

    rootEl.innerHTML =
      topBannerHtml +
      scopeToolbarHtml +
      kpiHtml +
      tableBlockHtml +
      municipalAccHtml +
      qualityBlockHtml +
      sourcesAndTopsHtml +
      blockBHtml +
      blockCHtml;
  }

  function openCard(cardId, state, data) {
    if (!cardId || typeof cardId !== 'string') return;
    if (cardId.startsWith('site:')) {
      openSiteDrawer(cardId.slice(5), state, data);
    }
  }

  YMApp.registerTab('websites', { mount, render, openCard });
})();
