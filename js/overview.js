/* Tab 1 «Обзор холдинга» — Executive Overview in Power BI 3-tier layout (Yamal-Media palette) */
(function () {
  'use strict';

  const PLAT_ORDER = ['ВК', 'МАКС', 'ОК', 'ТГ'];
  const PLAT_COLORS = {
    'ВК': 'var(--s-vk)',
    'МАКС': 'var(--s-max)',
    'ОК': 'var(--s-ok)',
    'ТГ': 'var(--s-tg)'
  };
  const WEEK_PLAT_MAP = {
    'ВКонтакте': 'ВК',
    'МАКС': 'МАКС',
    'Одноклассники': 'ОК',
    'Telegram': 'ТГ'
  };

  const TV_CITY_META = [
    { id: 'novy_urengoy', name: 'Новый Уренгой', short: 'НУР', color: '#0f766e' },
    { id: 'salekhard', name: 'Салехард', short: 'СХД', color: 'var(--accent)' },
    { id: 'other', name: 'Др. нас. пункты', short: 'Прочие', color: 'var(--s-max)' },
    { id: 'noyabrsk', name: 'Ноябрьск', short: 'НБР', color: 'var(--s-ok)' },
    { id: 'nadym', name: 'Надым', short: 'НДМ', color: 'var(--s-tg)' },
    { id: 'muravlenko', name: 'Муравленко', short: 'МУР', color: '#64748b' }
  ];

  let containerEl = null;
  let donutMode = 'social'; // 'social' | 'tvCities'
  let midBarMode = 'webViews'; // 'webViews' | 'ynaoShare' | 'dzenDep' | 'citIc' | 'tvEvents'
  let bottomMode = 'socialTime'; // 'socialTime' | 'citTime' | 'tvTime'

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  /* ---------- Social Aggregations (LFL matches donor cmp()) ---------- */
  function socialCell(m, ed, p) {
    return m && m.cells ? m.cells[ed + '|' + p] || null : null;
  }

  function socialHas(m, ed, p, k) {
    const c = socialCell(m, ed, p);
    return !!c && isNum(c[k]);
  }

  function socialAgg(m, pairs, k) {
    if (!m) return null;
    let sum = 0;
    let cnt = 0;
    for (const [ed, p] of pairs) {
      const c = socialCell(m, ed, p);
      if (c && isNum(c[k])) {
        sum += c[k];
        cnt++;
      }
    }
    return cnt > 0 ? sum : null;
  }

  function socialCmp(m, pm, pairs, k) {
    const cur = socialAgg(m, pairs, k);
    if (!pm) return { cur, prev: null, curL: null, diff: null, pct: null, partial: false, bothCount: 0, maxCount: 0 };
    const now = pairs.filter(([ed, p]) => socialHas(m, ed, p, k));
    const both = now.filter(([ed, p]) => socialHas(pm, ed, p, k));
    const prevAll = pairs.filter(([ed, p]) => socialHas(pm, ed, p, k));
    if (!both.length) {
      return { cur, prev: socialAgg(pm, pairs, k), curL: null, diff: null, pct: null, partial: false, bothCount: 0, maxCount: Math.max(now.length, prevAll.length) };
    }
    const a = socialAgg(m, both, k);
    const b = socialAgg(pm, both, k);
    const partial = both.length < now.length || both.length < prevAll.length;
    const pctVal = (a != null && b != null && b !== 0) ? (a / b - 1) * 100 : null;
    return {
      cur,
      prev: b,
      curL: a,
      diff: a != null && b != null ? a - b : null,
      pct: pctVal,
      partial,
      bothCount: both.length,
      maxCount: Math.max(now.length, prevAll.length)
    };
  }

  function computeSocialMonth(monthsData, monthKey) {
    const list = (monthsData && monthsData.months) || [];
    let mi = monthKey ? list.findIndex(x => x.month === monthKey) : -1;
    if (mi < 0) mi = list.length - 1;
    const m = list[mi] || null;
    const pm = mi >= 1 ? list[mi - 1] : null;
    const pairs = [];
    for (const ed of (monthsData && monthsData.editorials) || []) {
      for (const p of ed.platforms || []) pairs.push([ed.name, p]);
    }
    const views = socialCmp(m, pm, pairs, 'views');
    const subs = socialCmp(m, pm, pairs, 'subs');
    const reach = socialCmp(m, pm, pairs, 'reach');

    const byPlat = Object.create(null);
    for (const p of PLAT_ORDER) byPlat[p] = 0;
    for (const [ed, p] of pairs) {
      const c = socialCell(m, ed, p);
      if (c && isNum(c.views)) byPlat[p] = (byPlat[p] || 0) + c.views;
    }
    const totalViews = views.cur || 0;
    const platforms = PLAT_ORDER.map(p => ({
      id: p,
      name: p,
      views: byPlat[p] || 0,
      share: totalViews > 0 ? ((byPlat[p] || 0) / totalViews) * 100 : null,
      color: PLAT_COLORS[p]
    })).sort((a, b) => b.views - a.views);

    // Monthly series per platform up to selected month
    const series = list.slice(0, mi + 1).map(mo => {
      const row = { label: (mo.label || '').split(' ')[0].slice(0, 3), fullLabel: mo.label, byPlat: {} };
      for (const p of PLAT_ORDER) row.byPlat[p] = 0;
      for (const [ed, p] of pairs) {
        const c = socialCell(mo, ed, p);
        if (c && isNum(c.views)) row.byPlat[p] = (row.byPlat[p] || 0) + c.views;
      }
      return row;
    });

    return {
      periodLabel: m ? m.label : 'н/д',
      prevLabel: pm ? pm.label : 'нет базы',
      pairCount: pairs.length,
      views,
      subs,
      third: reach,
      platforms,
      series
    };
  }

  function computeSocialWeek(weeksData, weekEnd) {
    const list = (weeksData && weeksData.weeks) || [];
    let wi = weekEnd ? list.findIndex(x => x.end === weekEnd) : -1;
    if (wi < 0) wi = list.length - 1;
    const w = list[wi] || null;
    const pw = wi >= 1 ? list[wi - 1] : null;

    function sumWeek(wk, key) {
      if (!wk || !wk.items) return null;
      let s = 0, n = 0;
      for (const it of wk.items) {
        if (isNum(it[key])) { s += it[key]; n++; }
      }
      return n > 0 ? s : null;
    }

    const vCur = sumWeek(w, 'views');
    const vPrev = sumWeek(pw, 'views');
    const sCur = sumWeek(w, 'subs');
    const sPrev = sumWeek(pw, 'subs');
    const gCur = sumWeek(w, 'growth');
    const pCur = sumWeek(w, 'pubs');
    const pPrev = sumWeek(pw, 'pubs');
    const pctFn = (a, b) => (a != null && b != null && b !== 0) ? (a / b - 1) * 100 : null;

    const byPlat = Object.create(null);
    for (const p of PLAT_ORDER) byPlat[p] = 0;
    for (const it of (w && w.items) || []) {
      const k = WEEK_PLAT_MAP[it.platform] || it.platform;
      if (isNum(it.views)) byPlat[k] = (byPlat[k] || 0) + it.views;
    }
    const platforms = PLAT_ORDER.map(p => ({
      id: p,
      name: p,
      views: byPlat[p] || 0,
      share: vCur > 0 ? ((byPlat[p] || 0) / vCur) * 100 : null,
      color: PLAT_COLORS[p]
    })).sort((a, b) => b.views - a.views);

    // Up to 8 weeks ending at selected week
    const tail = list.slice(Math.max(0, wi - 7), wi + 1);
    const series = tail.map(wk => {
      const row = { label: (wk.sheet || '').slice(0, 5), fullLabel: wk.sheet, byPlat: {} };
      for (const p of PLAT_ORDER) row.byPlat[p] = 0;
      for (const it of wk.items || []) {
        const k = WEEK_PLAT_MAP[it.platform] || it.platform;
        if (isNum(it.views)) row.byPlat[k] = (row.byPlat[k] || 0) + it.views;
      }
      return row;
    });

    return {
      periodLabel: w ? w.sheet : 'н/д',
      prevLabel: pw ? pw.sheet : 'нет базы',
      pairCount: w && w.items ? w.items.length : 0,
      views: { cur: vCur, prev: vPrev, diff: vCur != null && vPrev != null ? vCur - vPrev : null, pct: pctFn(vCur, vPrev), partial: false },
      subs: { cur: sCur, prev: sPrev, diff: gCur != null ? gCur : (sCur != null && sPrev != null ? sCur - sPrev : null), pct: pctFn(sCur, sPrev), partial: false },
      third: { cur: pCur, prev: pPrev, diff: pCur != null && pPrev != null ? pCur - pPrev : null, pct: pctFn(pCur, pPrev), partial: false },
      platforms,
      series
    };
  }

  /* ---------- Websites Aggregations ---------- */
  function weightedDelta(items, valKey, deltaKey) {
    let curSum = 0, prevSum = 0, matched = 0;
    for (const it of items) {
      const cur = it[valKey];
      const dp = it[deltaKey];
      if (isNum(cur) && isNum(dp) && (1 + dp / 100) > 0) {
        curSum += cur;
        prevSum += cur / (1 + dp / 100);
        matched++;
      }
    }
    if (!matched || prevSum <= 0) return { pct: null, partial: true };
    return { pct: (curSum / prevSum - 1) * 100, partial: matched < items.length };
  }

  function computeWebsites(webData, mode, monthKey, weekEnd) {
    const periods = (webData && webData.periods) || {};
    let src = null;
    if (mode === 'week') {
      const byW = (webData && webData.byWeek) || {};
      const wkObj = byW[weekEnd] || (weekEnd === '2026-11-29' ? periods.week : null);
      src = wkObj && wkObj.wordSlice;
    } else {
      const byM = (webData && webData.byMonth) || {};
      src = byM[monthKey] || (monthKey === '2026-11' ? periods.month : null);
    }

    const list = (src && src.summary15) || [];
    if (!src || !list.length) {
      return {
        mode,
        available: false,
        list: [],
        sliceLabel: mode === 'week' ? 'нет нед. отчёта' : 'нет мес. отчёта',
        viewsSite: null,
        viewsDeltaPct: null,
        viewsDeltaPartial: false,
        visitsTotal: null,
        visitsTotalDeltaPct: null,
        visitsSite: null,
        visitsYnao: null,
        quality: {
          ynaoSharePct: null,
          prevYnaoSharePct: null,
          ynaoShareDeltaPp: null,
          dzenDepPct: null,
          prevDzenDepPct: null,
          dzenDepDeltaPp: null,
          engagedVisits: null,
          prevEngagedVisits: null,
          engagedDeltaPct: null,
          engagedSharePct: null
        }
      };
    }

    let viewsSite = 0, visitsTotal = 0, visitsSite = 0, visitsYnao = 0, engagedVisits = 0;
    let hasViews = false, hasVisitsTotal = false, hasVisitsSite = false, hasYnao = false, hasEngaged = false;

    let ynaoCurN = 0, ynaoCurD = 0, ynaoPrevN = 0, ynaoPrevD = 0, ynaoPrevCnt = 0;
    let dzCurTot = 0, dzCurSite = 0, dzPrevTot = 0, dzPrevSite = 0, dzPrevCnt = 0;
    let engCurSum = 0, engPrevSum = 0, engPrevCnt = 0;

    for (const it of list) {
      if (isNum(it.viewsSite)) { viewsSite += it.viewsSite; hasViews = true; }
      if (isNum(it.visitsTotal)) { visitsTotal += it.visitsTotal; hasVisitsTotal = true; }
      if (isNum(it.visitsSite)) { visitsSite += it.visitsSite; hasVisitsSite = true; }
      if (isNum(it.visitsYnao)) { visitsYnao += it.visitsYnao; hasYnao = true; }
      const eng = it.quality && it.quality.engagedVisits;
      if (isNum(eng)) { engagedVisits += eng; hasEngaged = true; }

      const pSite = isNum(it.visitsSite) && isNum(it.visitsSiteDeltaPct) && (1 + it.visitsSiteDeltaPct / 100) > 0
        ? it.visitsSite / (1 + it.visitsSiteDeltaPct / 100) : null;
      const pYnao = isNum(it.visitsYnao) && isNum(it.visitsYnaoDeltaPct) && (1 + it.visitsYnaoDeltaPct / 100) > 0
        ? it.visitsYnao / (1 + it.visitsYnaoDeltaPct / 100) : null;
      const pTot = isNum(it.visitsTotal) && isNum(it.visitsTotalDeltaPct) && (1 + it.visitsTotalDeltaPct / 100) > 0
        ? it.visitsTotal / (1 + it.visitsTotalDeltaPct / 100) : null;
      const pBounce = isNum(it.bouncePct) && isNum(it.bounceDeltaPp)
        ? Math.max(0, Math.min(100, it.bouncePct - it.bounceDeltaPp)) : null;

      if (isNum(it.visitsYnao) && isNum(it.visitsSite) && it.visitsSite > 0 && pYnao !== null && pSite !== null && pSite > 0) {
        ynaoCurN += it.visitsYnao; ynaoCurD += it.visitsSite;
        ynaoPrevN += pYnao; ynaoPrevD += pSite;
        ynaoPrevCnt++;
      }
      if (isNum(it.visitsTotal) && isNum(it.visitsSite) && it.visitsTotal > 0 && pTot !== null && pSite !== null && pTot > 0) {
        dzCurTot += it.visitsTotal; dzCurSite += it.visitsSite;
        dzPrevTot += pTot; dzPrevSite += pSite;
        dzPrevCnt++;
      }
      if (isNum(eng) && pSite !== null && pBounce !== null) {
        engCurSum += eng;
        engPrevSum += pSite * (1 - pBounce / 100);
        engPrevCnt++;
      }
    }

    const vDelta = weightedDelta(list, 'viewsSite', 'viewsSiteDeltaPct');
    const tDelta = weightedDelta(list, 'visitsTotal', 'visitsTotalDeltaPct');

    const ynaoSharePct = (hasYnao && hasVisitsSite && visitsSite > 0) ? (visitsYnao / visitsSite) * 100 : null;
    const prevYnaoSharePct = ynaoPrevCnt > 0 && ynaoPrevD > 0 ? (ynaoPrevN / ynaoPrevD) * 100 : null;
    const ynaoShareDeltaPp = (ynaoPrevCnt > 0 && ynaoCurD > 0 && prevYnaoSharePct !== null)
      ? ((ynaoCurN / ynaoCurD) * 100 - prevYnaoSharePct) : null;

    const dzenDepPct = (hasVisitsTotal && hasVisitsSite && visitsTotal > 0) ? ((visitsTotal - visitsSite) / visitsTotal) * 100 : null;
    const prevDzenDepPct = dzPrevCnt > 0 && dzPrevTot > 0 ? ((dzPrevTot - dzPrevSite) / dzPrevTot) * 100 : null;
    const dzenDepDeltaPp = (dzPrevCnt > 0 && dzCurTot > 0 && prevDzenDepPct !== null)
      ? (((dzCurTot - dzCurSite) / dzCurTot) * 100 - prevDzenDepPct) : null;

    const engagedDeltaPct = (engPrevCnt > 0 && engPrevSum > 0) ? ((engCurSum / engPrevSum - 1) * 100) : null;

    let sliceLabel = 'н/д';
    if (mode === 'week') {
      const baseLbl = String(src.label || '').replace(/\.20\d{2}$/, '') || '16–22.11';
      sliceLabel = baseLbl + (src.laggingByWeek ? ' ✱' : '');
    } else {
      sliceLabel = String(src.sliceDate || '').replace(/\.20\d{2}$/, '') || '01–30.11';
    }

    return {
      mode,
      available: true,
      list,
      sliceLabel,
      viewsSite: hasViews ? viewsSite : null,
      viewsDeltaPct: vDelta.pct,
      viewsDeltaPartial: vDelta.partial,
      visitsTotal: hasVisitsTotal ? visitsTotal : null,
      visitsTotalDeltaPct: tDelta.pct,
      visitsSite: hasVisitsSite ? visitsSite : null,
      visitsYnao: hasYnao ? visitsYnao : null,
      quality: {
        ynaoSharePct,
        prevYnaoSharePct,
        ynaoShareDeltaPp,
        dzenDepPct,
        prevDzenDepPct,
        dzenDepDeltaPp,
        engagedVisits: hasEngaged ? engagedVisits : null,
        prevEngagedVisits: engPrevCnt > 0 ? engPrevSum : null,
        engagedDeltaPct,
        engagedSharePct: (hasEngaged && hasVisitsSite && visitsSite > 0) ? (engagedVisits / visitsSite) * 100 : null
      }
    };
  }

  /* ---------- Citation Aggregations ---------- */
  function computeCitation(citData, mode, monthKey, weekEnd) {
    const empty = {
      available: false,
      fullReport: false,
      hasTrend: false,
      isMonth: mode !== 'week',
      latestLabel: mode === 'week' ? 'нет нед. отчёта' : 'нет мес. отчёта',
      media: [],
      leader: null,
      weeks: (citData && citData.weeks) || [],
      monthSeries: (citData && citData.monthSeries) || [],
      totalArticles: null,
      totalCitations: null
    };
    if (!citData) return empty;

    if (mode !== 'week') {
      const byM = citData.byMonth || {};
      const mObj = byM[monthKey] || (citData.periods && citData.periods.month && citData.periods.month.monthKey === monthKey ? citData.periods.month : null);
      if (!mObj || !Array.isArray(mObj.media) || !mObj.media.length) return empty;
      const media = mObj.media.slice().sort((a, b) =>
        ((b.latest && isNum(b.latest.ic)) ? b.latest.ic : -1) - ((a.latest && isNum(a.latest.ic)) ? a.latest.ic : -1)
      );
      let totalArticles = 0, totalCitations = 0;
      for (const m of media) {
        if (m.latest && isNum(m.latest.articles)) totalArticles += m.latest.articles;
        if (m.latest && isNum(m.latest.citations)) totalCitations += m.latest.citations;
      }
      const mSeries = Array.isArray(citData.monthSeries) ? citData.monthSeries : [];
      return {
        available: true,
        fullReport: true,
        hasTrend: mSeries.length >= 2,
        isMonth: true,
        latestLabel: mObj.label || monthKey,
        media,
        leader: media[0] || null,
        weeks: citData.weeks || [],
        monthSeries: mSeries,
        totalArticles,
        totalCitations
      };
    }

    const byW = citData.byWeek || {};
    const wkEntry = byW[weekEnd] || null;
    const isLatestFull = (wkEntry && wkEntry.fullReport) ||
      (!wkEntry && citData.latestWeek && citData.latestWeek.end === weekEnd);
    const activeWeeks = (wkEntry && Array.isArray(wkEntry.weeks) && wkEntry.weeks.length)
      ? wkEntry.weeks
      : (citData.weeks || []);
    const hasWeekTrend = activeWeeks.length >= 2;

    if (isLatestFull) {
      const baseMedia = (wkEntry && Array.isArray(wkEntry.media) && wkEntry.media.length)
        ? wkEntry.media
        : (citData.media || []);
      const media = baseMedia.slice().sort((a, b) =>
        ((b.latest && isNum(b.latest.ic)) ? b.latest.ic : -1) - ((a.latest && isNum(a.latest.ic)) ? a.latest.ic : -1)
      );
      let totalArticles = 0, totalCitations = 0;
      for (const m of media) {
        if (m.latest && isNum(m.latest.articles)) totalArticles += m.latest.articles;
        if (m.latest && isNum(m.latest.citations)) totalCitations += m.latest.citations;
      }
      return {
        available: true,
        fullReport: true,
        hasTrend: hasWeekTrend,
        isMonth: false,
        latestLabel: (wkEntry && wkEntry.label) || (citData.latestWeek && citData.latestWeek.label) || '23–29.11.26',
        media,
        leader: media[0] || null,
        weeks: activeWeeks,
        monthSeries: [],
        totalArticles,
        totalCitations
      };
    }

    if (wkEntry && wkEntry.mediaIc) {
      const media = (citData.media || []).map(m => {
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
          }
        };
      }).sort((a, b) => ((b.latest && isNum(b.latest.ic)) ? b.latest.ic : -1) - ((a.latest && isNum(a.latest.ic)) ? a.latest.ic : -1));
      return {
        available: true,
        fullReport: false,
        hasTrend: hasWeekTrend,
        isMonth: false,
        latestLabel: wkEntry.label || 'н/д',
        media,
        leader: media[0] || null,
        weeks: citData.weeks || [],
        monthSeries: [],
        totalArticles: null,
        totalCitations: null
      };
    }

    return empty;
  }

  /* ---------- TV (АО «Медиа Хилс») Aggregations ---------- */
  function computeTv(tvData, mode, monthKey, weekEnd) {
    const empty = {
      available: false,
      dailyAvailable: false,
      complete: false,
      isMonth: mode !== 'week',
      periodLabel: 'н/д',
      reachSumK: null,
      reachDeltaPct: null,
      avgDailyK: null,
      weekdayAvgK: null,
      weekendAvgK: null,
      weekendBoostPct: null,
      peakDay: null,
      byCityK: null,
      cityList: [],
      citySourceTag: '',
      eventsAvailable: false,
      eventsCount: 0,
      eventsReachK: null,
      eventsList: [],
      eventsByCityK: null,
      latestMonthLabel: '',
      latestMonthReachK: null,
      latestWeekLabel: '',
      latestWeekReachK: null,
      quarters: (tvData && tvData.quarters) || {}
    };
    if (!tvData) return empty;

    const byM = tvData.byMonth || {};
    const byW = tvData.byWeek || {};
    const ebM = tvData.eventsByMonth || {};
    const ebW = tvData.eventsByWeek || {};
    const dp = tvData.dailyPeriod || {};

    const latestMObj = dp.latestMonthKey ? byM[dp.latestMonthKey] : null;
    const latestWObj = dp.latestCompleteWeekEnd ? byW[dp.latestCompleteWeekEnd] : null;

    const rawDailyObj = mode !== 'week' ? (byM[monthKey] || null) : (byW[weekEnd] || null);
    const dailyObj = (mode === 'week' && rawDailyObj && !rawDailyObj.complete) ? null : rawDailyObj;
    const evObj = mode !== 'week' ? (ebM[monthKey] || null) : (ebW[weekEnd] || null);

    let citySrc = (dailyObj && dailyObj.byCityK) || null;
    let cityTag = '';
    if (citySrc && dailyObj) {
      cityTag = mode === 'week' ? (dailyObj.label || 'неделя') : (dailyObj.label || monthKey);
    } else if (evObj && evObj.byCityK) {
      citySrc = evObj.byCityK;
      cityTag = (evObj.citiesKnownCount || evObj.count) + ' эфиров (без фона)';
    } else if (latestMObj && latestMObj.byCityK && mode !== 'week') {
      citySrc = latestMObj.byCityK;
      cityTag = (latestMObj.label || 'Окт.').split(' ')[0].slice(0, 3).toLowerCase() + '. ✱';
    } else if (latestWObj && latestWObj.byCityK && mode === 'week') {
      citySrc = latestWObj.byCityK;
      cityTag = String(latestWObj.label || '').replace(/\.20\d{2}$/, '') + ' ✱';
    }

    let citySum = 0;
    const rawCityRows = [];
    if (citySrc) {
      for (const cm of TV_CITY_META) {
        const val = isNum(citySrc[cm.id]) ? citySrc[cm.id] : 0;
        citySum += val;
        rawCityRows.push({
          id: cm.id,
          name: cm.name,
          short: cm.short,
          valK: val,
          color: cm.color
        });
      }
      rawCityRows.sort((a, b) => b.valK - a.valK);
    }
    const cityList = rawCityRows.map(r => ({
      ...r,
      share: citySum > 0 ? (r.valK / citySum) * 100 : null
    }));

    return {
      available: !!(dailyObj || evObj || latestMObj || latestWObj),
      dailyAvailable: !!dailyObj,
      complete: !!(dailyObj && dailyObj.complete),
      isMonth: mode !== 'week',
      periodLabel: dailyObj ? dailyObj.label : (mode === 'week' ? weekEnd : monthKey),
      reachSumK: dailyObj ? dailyObj.reachSumK : null,
      reachDeltaPct: dailyObj ? dailyObj.reachDeltaPct : null,
      avgDailyK: dailyObj ? dailyObj.avgDailyK : null,
      weekdayAvgK: dailyObj ? dailyObj.weekdayAvgK : null,
      weekendAvgK: dailyObj ? dailyObj.weekendAvgK : null,
      weekendBoostPct: dailyObj ? dailyObj.weekendBoostPct : null,
      peakDay: dailyObj ? dailyObj.peakDay : null,
      byCityK: dailyObj ? dailyObj.byCityK : null,
      cityList,
      cityTotalK: citySum,
      citySourceTag: cityTag,
      eventsAvailable: !!(evObj && evObj.count > 0),
      eventsCount: evObj ? evObj.count : 0,
      eventsReachK: evObj ? evObj.reachSumK : null,
      eventsList: (evObj && evObj.events) || [],
      eventsByCityK: (evObj && evObj.byCityK) || null,
      latestMonthLabel: latestMObj ? latestMObj.label : '',
      latestMonthReachK: latestMObj ? latestMObj.reachSumK : null,
      latestWeekLabel: latestWObj ? latestWObj.label : '',
      latestWeekReachK: latestWObj ? latestWObj.reachSumK : null,
      quarters: tvData.quarters || {}
    };
  }

  /* ---------- Donut SVG (Social 4 Platforms OR TV 6 Cities) ---------- */
  function buildDonutSvg(items, totalVal, unitLabel, isThousandUnit, ariaLabel) {
    const f = YMApp.fmt;
    const size = 152;
    const cx = 76;
    const cy = 76;
    const r = 52;
    const strokeW = 20;
    const C = 2 * Math.PI * r;
    let offset = 0;

    const slices = items.map(p => {
      const val = isNum(p.val) ? p.val : 0;
      const frac = totalVal > 0 ? (val / totalVal) : 0;
      const len = Math.max(0, frac * C);
      const gap = len > 3 ? 2 : 0;
      const valStr = isThousandUnit ? (f.dec(val, 1) + ' тыс.') : (f.exactNum(val) + ' просм.');
      const tip = f.esc(p.name) + ': ' + valStr + ' (' + f.pct(p.share, 1) + ')';
      const el = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="' + strokeW + '" ' +
        'stroke-dasharray="' + Math.max(0, len - gap).toFixed(2) + ' ' + C.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'transform="rotate(-90 ' + cx + ' ' + cy + ')" ' +
        'data-tip="' + f.esc(tip) + '" style="cursor:pointer;transition:opacity .15s ease"/>';
      offset += len;
      return el;
    }).join('');

    const centerMain = isThousandUnit ? f.dec(totalVal, 1) : f.shortNum(totalVal);
    return '<svg class="ov-donut-svg" viewBox="0 0 ' + size + ' ' + size + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + f.esc(ariaLabel) + '">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--grid)" stroke-width="' + strokeW + '"/>' +
      slices +
      '<text x="' + cx + '" y="' + (cy - 3) + '" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)" style="font-variant-numeric:tabular-nums">' + f.esc(centerMain) + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 12) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--muted)">' + f.esc(unitLabel) + '</text>' +
    '</svg>';
  }

  /* ---------- Bottom Chart 1: Grouped Channel Columns Over Time (Power BI style) ---------- */
  function buildSocialGroupedBarsSvg(soc) {
    const f = YMApp.fmt;
    const series = soc.series || [];
    if (!series.length) return '';

    const W = 980;
    const H = 136;
    const padL = 48;
    const padR = 14;
    const padT = 10;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let maxVal = 0;
    for (const row of series) {
      for (const p of PLAT_ORDER) {
        const v = row.byPlat[p] || 0;
        if (v > maxVal) maxVal = v;
      }
    }
    const yMax = Math.max(1e5, maxVal * 1.12);
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    // 3 horizontal gridlines from 0
    const gridSvg = [0, 0.5, 1].map(frac => {
      const val = yMax * frac;
      const y = yAt(val).toFixed(1);
      const lbl = frac === 0 ? '0' : f.shortNum(val, 1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + f.esc(lbl) + '</text>';
    }).join('');

    const groupGap = 18;
    const groupW = (plotW - groupGap * (PLAT_ORDER.length - 1)) / PLAT_ORDER.length;
    const nBars = series.length;
    const barGap = nBars > 6 ? 2 : 3;
    const barW = Math.max(6, (groupW - barGap * (nBars - 1)) / nBars);

    const groupsSvg = PLAT_ORDER.map((plat, gi) => {
      const gx = padL + gi * (groupW + groupGap);
      const color = PLAT_COLORS[plat];
      const divX = gi > 0 ? (gx - groupGap / 2).toFixed(1) : null;
      const divider = divX
        ? '<line x1="' + divX + '" y1="' + padT + '" x2="' + divX + '" y2="' + (padT + plotH + 18) + '" stroke="var(--line)" stroke-dasharray="3 3" stroke-width="1"/>'
        : '';

      const bars = series.map((row, bi) => {
        const val = row.byPlat[plat] || 0;
        const x = gx + bi * (barW + barGap);
        const y = yAt(val);
        const h = Math.max(2, padT + plotH - y);
        const tip = f.esc(plat) + ' · ' + f.esc(row.fullLabel) + '<br>Просмотры: <b>' + f.exactNum(val) + '</b>';
        const showPeriodLbl = nBars <= 6 || bi === 0 || bi === nBars - 1 || bi % 2 === 0;
        const pLbl = showPeriodLbl
          ? '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (padT + plotH + 12) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + f.esc(row.label) + '</text>'
          : '';
        return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2.5" fill="' + color + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' + pLbl;
      }).join('');

      const grpCenter = (gx + groupW / 2).toFixed(1);
      const grpLabel = '<text x="' + grpCenter + '" y="' + (H - 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink-2)">' + f.esc(plat) + '</text>';
      return divider + bars + grpLabel;
    }).join('');

    return '<svg class="ov-bottom-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Динамика просмотров соцсетей по площадкам">' +
      gridSvg + groupsSvg +
    '</svg>';
  }

  /* ---------- Bottom Chart 2: Clean Citation Trend (4 weeks of November) ---------- */
  function buildCitationTimeSvg(cit) {
    const f = YMApp.fmt;
    const weeks = cit.weeks || [];
    const media = cit.media || [];
    if (!weeks.length || !media.length) return '';

    const W = 980;
    const H = 136;
    const padL = 42;
    const padR = 215;
    const padT = 12;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let maxIc = 0;
    for (const m of media) {
      for (const v of m.icSeries || []) {
        if (isNum(v) && v > maxIc) maxIc = v;
      }
    }
    const yMax = Math.max(4, Math.ceil(maxIc * 1.15 / 5) * 5);
    const xAt = i => padL + (weeks.length > 1 ? (i / (weeks.length - 1)) * plotW : plotW / 2);
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const styles = {
      ym: { stroke: 'var(--accent)', width: 3 },
      sp: { stroke: 'var(--s-max)', width: 2.3 },
      ks: { stroke: 'var(--s-ok)', width: 2 }
    };

    const grid = [0, 0.333, 0.666, 1].map(frac => {
      const val = yMax * frac;
      const y = yAt(val).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" stroke-dasharray="' + (frac === 0 ? '' : '3 3') + '" stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + Math.round(val) + '</text>';
    }).join('');

    const xLbls = weeks.map((wk, i) => {
      const anchor = i === 0 ? 'start' : i === weeks.length - 1 ? 'end' : 'middle';
      return '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + anchor + '" font-size="10" fill="var(--muted)">' + f.esc(wk.label || '') + '</text>';
    }).join('');

    const endLabels = [];
    const linesSvg = media.map(m => {
      const st = styles[m.id] || { stroke: 'var(--accent)', width: 2.2 };
      const pts = [];
      const dots = [];
      (m.icSeries || []).forEach((v, i) => {
        if (isNum(v)) {
          const x = xAt(i);
          const y = yAt(v);
          pts.push([x, y, v, i]);
          const tip = f.esc(m.name) + ' · ' + f.esc(weeks[i] ? weeks[i].label : '') + '<br>ИЦ: <b>' + f.dec(v, 3) + '</b>';
          dots.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + st.stroke + '" stroke="var(--surface)" stroke-width="1.5" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>');
        }
      });
      if (!pts.length) return '';
      const last = pts[pts.length - 1];
      endLabels.push({ m, st, x: last[0] + 10, y: last[1], val: last[2] });
      const poly = '<polyline fill="none" stroke="' + st.stroke + '" stroke-width="' + st.width + '" stroke-linecap="round" stroke-linejoin="round" points="' +
        pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '"/>';
      return poly + dots.join('');
    }).join('');

    endLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < 14) endLabels[i].y = endLabels[i - 1].y + 14;
    }
    const rightTxt = endLabels.map(e => {
      const dp = e.m.latest ? e.m.latest.icDeltaPct : null;
      return '<text x="' + e.x.toFixed(1) + '" y="' + (e.y + 3.5).toFixed(1) + '" font-size="11" font-weight="700" fill="' + e.st.stroke + '">' +
        f.esc(e.m.name) + ': ' + f.dec(e.val, 2) + ' (' + f.deltaPct(dp, 1) + ')</text>';
    }).join('');

    return '<svg class="ov-bottom-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Динамика ИЦ за 4 недели ноября">' +
      grid + xLbls + linesSvg + rightTxt +
    '</svg>';
  }

  /* ---------- Bottom Chart 3: Monthly Citation Grouped Columns (scale from 0, null != 0) ---------- */
  function buildCitationMonthlyBarsSvg(monthsData, citData, selMonth) {
    const f = YMApp.fmt;
    const byM = (citData && citData.byMonth) || {};
    const mMap = Object.create(null);
    for (const mo of (monthsData && monthsData.months) || []) {
      if (mo && mo.month) mMap[mo.month] = mo.label || mo.month;
    }
    for (const mk of Object.keys(byM)) {
      if (!mMap[mk]) mMap[mk] = (byM[mk] && byM[mk].label) || mk;
    }
    const shortMon = {
      '01': 'Янв', '02': 'Фев', '03': 'Мар', '04': 'Апр', '05': 'Май', '06': 'Июн',
      '07': 'Июл', '08': 'Авг', '09': 'Сен', '10': 'Окт', '11': 'Ноя', '12': 'Дек'
    };
    const monthKeys = Object.keys(mMap)
      .filter(mk => !selMonth || mk <= selMonth)
      .sort();
    if (!monthKeys.length) return { svg: '', count: 0 };

    const groups = [
      { id: 'ym', name: 'Ямал-Медиа', color: 'var(--accent)' },
      { id: 'sp', name: 'Север-Пресс', color: 'var(--s-max)' },
      { id: 'ks', name: 'Красный Север', color: 'var(--s-ok)' }
    ];

    let maxIc = 0;
    for (const mk of monthKeys) {
      const mObj = byM[mk];
      for (const e of (mObj && mObj.media) || []) {
        if (e && e.latest && isNum(e.latest.ic) && e.latest.ic > maxIc) maxIc = e.latest.ic;
      }
    }
    const yMax = Math.max(10, Math.ceil((maxIc > 0 ? maxIc * 1.15 : 10) / 10) * 10);

    const W = 980;
    const H = 136;
    const padL = 48;
    const padR = 14;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const gridSvg = [0, 0.5, 1].map(frac => {
      const val = yMax * frac;
      const y = yAt(val).toFixed(1);
      const lbl = frac === 0 ? '0' : String(Math.round(val));
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + f.esc(lbl) + '</text>';
    }).join('');

    const groupGap = 24;
    const groupW = (plotW - groupGap * (groups.length - 1)) / groups.length;
    const nBars = monthKeys.length;
    const barGap = nBars > 6 ? 3 : 5;
    const barW = Math.max(10, (groupW - barGap * (nBars - 1)) / nBars);

    const groupsSvg = groups.map((grp, gi) => {
      const gx = padL + gi * (groupW + groupGap);
      const divX = gi > 0 ? (gx - groupGap / 2).toFixed(1) : null;
      const divider = divX
        ? '<line x1="' + divX + '" y1="' + padT + '" x2="' + divX + '" y2="' + (padT + plotH + 18) + '" stroke="var(--line)" stroke-dasharray="3 3" stroke-width="1"/>'
        : '';

      const bars = monthKeys.map((mk, bi) => {
        const fullLabel = mMap[mk] || mk;
        const mm = mk.split('-')[1] || '';
        const pShort = shortMon[mm] || fullLabel.split(' ')[0].slice(0, 3);
        const x = gx + bi * (barW + barGap);
        const cx = (x + barW / 2).toFixed(1);

        const mObj = byM[mk];
        const entry = mObj && Array.isArray(mObj.media) ? mObj.media.find(e => e.id === grp.id) : null;
        const lt = entry && entry.latest;

        const pLbl = '<text x="' + cx + '" y="' + (padT + plotH + 12) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + f.esc(pShort) + '</text>';

        if (lt && isNum(lt.ic)) {
          const y = yAt(lt.ic);
          const h = Math.max(3, padT + plotH - y);
          const vLbl = f.dec(lt.ic, 1);
          const tip = f.esc(grp.name) + ' · ' + f.esc(fullLabel) +
            '<br>ИЦ: <b>' + f.dec(lt.ic, 3) + '</b>' +
            (isNum(lt.icDeltaPct) ? ' (' + f.deltaPct(lt.icDeltaPct, 1) + ' MoM)' : '') +
            (isNum(lt.citations) ? ('<br>Цитаты: ' + f.exactNum(lt.citations) + ' · Материалы: ' + f.exactNum(lt.articles)) : '');
          return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2.5" fill="' + grp.color + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
            '<text x="' + cx + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="700" fill="' + grp.color + '">' + f.esc(vLbl) + '</text>' +
            pLbl;
        }

        const slotH = 18;
        const slotY = padT + plotH - slotH;
        const naTip = f.esc(grp.name) + ' · ' + f.esc(fullLabel) + '<br>Месячный отчёт Медиалогии не загружен (н/д)';
        return '<rect x="' + x.toFixed(1) + '" y="' + slotY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + slotH + '" rx="2.5" fill="var(--surface-2, var(--surface))" stroke="var(--line)" stroke-dasharray="3 2" stroke-width="1" data-tip="' + f.esc(naTip) + '" style="cursor:pointer"/>' +
          '<text x="' + cx + '" y="' + (slotY + 12).toFixed(1) + '" text-anchor="middle" font-size="8.5" font-weight="600" fill="var(--muted)" style="pointer-events:none">н/д</text>' +
          pLbl;
      }).join('');

      const grpCenter = (gx + groupW / 2).toFixed(1);
      const grpLabel = '<text x="' + grpCenter + '" y="' + (H - 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink-2)">' + f.esc(grp.name) + '</text>';
      return divider + bars + grpLabel;
    }).join('');

    return {
      count: monthKeys.length,
      svg: '<svg class="ov-bottom-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Динамика ИЦ по СМИ и месяцам">' +
        gridSvg + groupsSvg +
      '</svg>'
    };
  }

  /* ---------- Bottom Chart 4: TV Daily Reach KPI Bars (scale from 0, null != 0) ---------- */
  function buildTvBottomBarsSvg(monthsData, weeksData, tvData, mode, monthKey, weekEnd) {
    const f = YMApp.fmt;
    if (!tvData) return { svg: '', count: 0 };
    const isWeek = mode === 'week';
    const slots = [];

    if (!isWeek) {
      const mList = (monthsData && monthsData.months) || [];
      const shortMon = {
        '01': 'Янв', '02': 'Фев', '03': 'Мар', '04': 'Апр', '05': 'Май', '06': 'Июн',
        '07': 'Июл', '08': 'Авг', '09': 'Сен', '10': 'Окт', '11': 'Ноя', '12': 'Дек'
      };
      const byM = tvData.byMonth || {};
      const mMap = Object.create(null);
      for (const mo of mList) if (mo && mo.month) mMap[mo.month] = mo.label || mo.month;
      for (const mk of Object.keys(byM)) if (!mMap[mk]) mMap[mk] = byM[mk].label || mk;
      const keys = Object.keys(mMap).filter(mk => !monthKey || mk <= monthKey).sort();
      const tail = keys.slice(-10);
      for (const mk of tail) {
        const obj = byM[mk] || null;
        const mm = mk.split('-')[1] || '';
        slots.push({
          short: shortMon[mm] || mk,
          fullLabel: mMap[mk],
          valK: obj ? obj.reachSumK : null,
          complete: obj ? !!obj.complete : false,
          daysCount: obj ? obj.daysCount : 0,
          avgDailyK: obj ? obj.avgDailyK : null,
          deltaPct: obj ? obj.reachDeltaPct : null,
          evCount: (tvData.eventsByMonth && tvData.eventsByMonth[mk] && tvData.eventsByMonth[mk].count) || 0,
          evReachK: (tvData.eventsByMonth && tvData.eventsByMonth[mk] && tvData.eventsByMonth[mk].reachSumK) || null
        });
      }
    } else {
      const wList = (weeksData && weeksData.weeks) || [];
      let wi = weekEnd ? wList.findIndex(x => x.end === weekEnd) : -1;
      if (wi < 0) wi = wList.length - 1;
      const tail = wList.slice(Math.max(0, wi - 7), wi + 1);
      const byW = tvData.byWeek || {};
      for (const wk of tail) {
        const obj = byW[wk.end] || null;
        slots.push({
          short: (wk.sheet || '').slice(0, 5),
          fullLabel: wk.sheet || wk.end,
          valK: obj ? obj.reachSumK : null,
          complete: obj ? !!obj.complete : false,
          daysCount: obj ? obj.daysCount : 0,
          avgDailyK: obj ? obj.avgDailyK : null,
          deltaPct: obj ? obj.reachDeltaPct : null,
          evCount: (tvData.eventsByWeek && tvData.eventsByWeek[wk.end] && tvData.eventsByWeek[wk.end].count) || 0,
          evReachK: (tvData.eventsByWeek && tvData.eventsByWeek[wk.end] && tvData.eventsByWeek[wk.end].reachSumK) || null
        });
      }
    }

    if (!slots.length) return { svg: '', count: 0 };

    let maxV = 0;
    for (const s of slots) {
      if (isNum(s.valK) && s.valK > maxV) maxV = s.valK;
    }
    const stepBase = isWeek ? 50 : 200;
    const yMax = Math.max(stepBase, Math.ceil((maxV > 0 ? maxV * 1.15 : stepBase) / stepBase) * stepBase);

    const W = 980;
    const H = 136;
    const padL = 56;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const gridSvg = [0, 0.5, 1].map(frac => {
      const val = yMax * frac;
      const y = yAt(val).toFixed(1);
      const lbl = frac === 0 ? '0' : (Math.round(val) + ' т.');
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + f.esc(lbl) + '</text>';
    }).join('');

    const n = slots.length;
    const gap = n > 7 ? 12 : 18;
    const barW = Math.min(72, Math.max(18, (plotW - gap * (n - 1)) / n));
    const totalUsed = n * barW + (n - 1) * gap;
    const startX = padL + Math.max(0, (plotW - totalUsed) / 2);

    const barsSvg = slots.map((s, idx) => {
      const x = startX + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const xLbl = '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" font-weight="600" fill="var(--muted)">' + f.esc(s.short) + '</text>';

      if (isNum(s.valK)) {
        const y = yAt(s.valK);
        const h = Math.max(3, padT + plotH - y);
        const fillCol = s.complete ? '#0f766e' : 'var(--neg)';
        const valLbl = f.dec(s.valK, 1) + (s.complete ? '' : '✱');
        const tip = 'ТВ (Медиа Хилс) · ' + f.esc(s.fullLabel) +
          '<br>Сумма суточных охватов: <b>' + f.dec(s.valK, 1) + ' тыс. чел.</b>' +
          (isNum(s.avgDailyK) ? '<br>Ср./день: ' + f.dec(s.avgDailyK, 1) + ' тыс. (' + s.daysCount + ' дн.)' : '') +
          (isNum(s.deltaPct) ? '<br>К пред. периоду: ' + f.deltaPct(s.deltaPct, 1) : '') +
          (s.evCount ? '<br>Спецтрансляции (' + s.evCount + '): ' + f.dec(s.evReachK, 1) + ' тыс.' : '');
        return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3.5" fill="' + fillCol + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
          '<text x="' + cx + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + fillCol + '">' + f.esc(valLbl) + '</text>' +
          xLbl;
      }

      const slotH = 22;
      const slotY = padT + plotH - slotH;
      const tipNa = 'ТВ · ' + f.esc(s.fullLabel) + '<br>Посуточный охват не загружен (н/д)' +
        (s.evCount ? '<br>Трансляции (' + s.evCount + ' эф.): ' + f.dec(s.evReachK, 1) + ' тыс.' : '');
      return '<rect x="' + x.toFixed(1) + '" y="' + slotY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + slotH + '" rx="3.5" fill="var(--surface-2, var(--surface))" stroke="var(--line)" stroke-dasharray="3 2" stroke-width="1" data-tip="' + f.esc(tipNa) + '" style="cursor:pointer"/>' +
        '<text x="' + cx + '" y="' + (slotY + 14).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="600" fill="var(--muted)" style="pointer-events:none">н/д</text>' +
        xLbl;
    }).join('');

    return {
      count: slots.length,
      svg: '<svg class="ov-bottom-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Динамика телесмотрения по периодам">' +
        gridSvg + barsSvg +
      '</svg>'
    };
  }

  /* ---------- Drill-Down Drawers (kept intact for deep-links) ---------- */
  function openSiteDrawer(siteId, state, data) {
    const f = YMApp.fmt;
    const periods = (data && data.websites && data.websites.periods) || {};
    const selM = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selW = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const isWeek = state.mode === 'week';
    const srcObj = isWeek
      ? ((data.websites && data.websites.byWeek && data.websites.byWeek[selW]) || (selW === '2026-11-29' ? periods.week : null))
      : ((data.websites && data.websites.byMonth && data.websites.byMonth[selM]) || (selM === '2026-11' ? periods.month : null));
    const slice = isWeek ? (srcObj && srcObj.wordSlice) : srcObj;
    const list = (slice && slice.summary15) || [];
    const item = list.find(x => x.id === siteId);
    if (!item) return;

    const q = item.quality || {};
    const sourcesHtml = (item.trafficSources || []).slice(0, 6).map(s =>
      '<div class="d-row">' +
        '<span>' + f.esc(s.source) + '</span>' +
        '<span class="tnum"><b>' + f.pct(s.sharePct, 1) + '</b> <small class="' + f.deltaCls(s.deltaPct) + '">' + f.deltaPct(s.deltaPct, 1) + '</small></span>' +
      '</div>'
    ).join('') || '<div class="d-row"><span class="na">Источники трафика: н/д</span></div>';

    const body =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">Просмотры сайта</div><div class="val">' + f.exactNum(item.viewsSite) + '</div><div class="' + f.deltaCls(item.viewsSiteDeltaPct) + '">' + f.deltaPct(item.viewsSiteDeltaPct, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Визиты (сайт + Дзен)</div><div class="val">' + f.exactNum(item.visitsTotal) + '</div><div class="' + f.deltaCls(item.visitsTotalDeltaPct) + '">' + f.deltaPct(item.visitsTotalDeltaPct, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Визиты сайта</div><div class="val">' + f.exactNum(item.visitsSite) + '</div><div class="' + f.deltaCls(item.visitsSiteDeltaPct) + '">' + f.deltaPct(item.visitsSiteDeltaPct, 1) + '</div></div>' +
      '</div>' +
      '<div class="ov-quality">' +
        '<div class="ov-q-head"><span>Качество веб-трафика</span><span>' + (item.group === 'regional' ? 'Окружное СМИ' : 'Муниципальное СМИ') + '</span></div>' +
        '<div class="ov-q-grid">' +
          '<div class="ov-q-item" data-tip="Визиты из ЯНАО ÷ Визиты сайта × 100%"><div class="ov-q-lbl">Доля ЯНАО <span class="' + f.deltaCls(q.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(q.ynaoShareDeltaPp, 1) + '</span></div><div class="ov-q-val">' + f.pct(q.ynaoSharePct, 1) + '</div><div class="ov-q-sub">пред. ' + f.pct(q.prevYnaoSharePct, 1) + ' · ' + f.exactNum(item.visitsYnao) + ' виз.</div></div>' +
          '<div class="ov-q-item" data-tip="(Визиты сайт+Дзен − Визиты сайта) ÷ Визиты сайт+Дзен × 100%"><div class="ov-q-lbl">Завис. от Дзена <span class="' + f.deltaCls(q.dzenDependencyDeltaPp, 1, true) + '">' + f.deltaPp(q.dzenDependencyDeltaPp, 1) + '</span></div><div class="ov-q-val">' + f.pct(q.dzenDependencyPct, 1) + '</div><div class="ov-q-sub">пред. ' + f.pct(q.prevDzenDependencyPct, 1) + ' · гл. ' + f.dec(item.depth, 2) + '</div></div>' +
          '<div class="ov-q-item" data-tip="Визиты сайта × (1 − Отказы)"><div class="ov-q-lbl">Вовлеч. визиты <span class="' + f.deltaCls(q.engagedVisitsDeltaPct, 1) + '">' + f.deltaPct(q.engagedVisitsDeltaPct, 1) + '</span></div><div class="ov-q-val">' + f.exactNum(q.engagedVisits) + '</div><div class="ov-q-sub">пред. ' + f.exactNum(q.prevEngagedVisits) + ' · отк. ' + f.pct(item.bouncePct, 2) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div><strong>Основные источники трафика</strong></div>' +
      '<div class="d-list">' + sourcesHtml + '</div>' +
      '<div class="d-actions">' +
        '<button type="button" class="btn-secondary" id="dCloseBtn">Закрыть</button>' +
        '<button type="button" class="btn-primary" id="dGoWebsites">Открыть во вкладке «Сайты» →</button>' +
      '</div>';

    const subtitle = isWeek
      ? 'Срез ' + ((slice && slice.label) || '16–22.11.2026') + ' (Word)'
      : 'Срез ' + ((slice && slice.sliceDate) || '01–30.11.2026') + ' (' + ((slice && slice.label) || 'Ноябрь 2026') + ')';
    YMApp.openDrawer(item.name, subtitle, body, { cardId: 'site:' + item.id });
    const cBtn = document.getElementById('dCloseBtn');
    const goBtn = document.getElementById('dGoWebsites');
    if (cBtn) cBtn.addEventListener('click', () => YMApp.closeDrawer());
    if (goBtn) goBtn.addEventListener('click', () => YMApp.setState({ tab: 'websites', card: 'site:' + item.id }));
  }

  function openCitDrawer(citId, state, data) {
    const f = YMApp.fmt;
    const cit = data && data.citation;
    if (!cit) return;
    const isWeek = state && state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const mObj = !isWeek
      ? ((cit.byMonth && cit.byMonth[selMonth]) || (cit.periods && cit.periods.month && cit.periods.month.monthKey === selMonth ? cit.periods.month : null))
      : null;
    const wkObj = isWeek && cit.byWeek ? cit.byWeek[selWeek] : null;
    const sourceList = mObj
      ? (mObj.media || [])
      : ((wkObj && Array.isArray(wkObj.media) && wkObj.media.length) ? wkObj.media : (cit.media || []));
    const item = sourceList.find(x => x.id === citId);
    if (!item) return;

    const latest = item.latest || {};
    const topMats = (item.topByIc || []).slice(0, 4).map(m =>
      '<div class="d-row">' +
        '<span>' + f.esc(m.title) + ' <small style="color:var(--muted)">(' + f.esc(m.date) + ')</small></span>' +
        '<span class="tnum"><b>ИЦ ' + f.dec(m.ic, 3) + '</b> · ' + f.exactNum(m.citations) + ' цит.</span>' +
      '</div>'
    ).join('');

    const kpd = (latest.articles > 0 && isNum(latest.ic)) ? (latest.ic / latest.articles) * 100 : null;
    const weight = (latest.citations > 0 && isNum(latest.ic)) ? (latest.ic / latest.citations) : null;
    const periodLbl = mObj ? (mObj.label || selMonth) : ((wkObj && wkObj.label) || (cit.latestWeek && cit.latestWeek.label) || 'н/д');

    let middleBlock = '';
    if (isWeek) {
      const weeks = (wkObj && Array.isArray(wkObj.weeks) && wkObj.weeks.length) ? wkObj.weeks : (cit.weeks || []);
      const seriesHtml = (item.icSeries || []).map((val, idx) =>
        '<div class="d-row"><span>Неделя ' + f.esc(weeks[idx] ? weeks[idx].label : (idx + 1)) + '</span><strong class="tnum">ИЦ ' + f.dec(val, 3) + '</strong></div>'
      ).join('');
      middleBlock =
        '<div><strong>Динамика ИЦ за 4 недели ноября (не суммируется)</strong></div>' +
        '<div class="d-list">' + seriesHtml + '</div>';
    } else {
      middleBlock =
        '<div><strong>Удельная эффективность (' + f.esc(periodLbl) + ')</strong></div>' +
        '<div class="d-list">' +
          '<div class="d-row"><span>КПД (ИЦ на 100 материалов)</span><strong class="tnum">' + f.dec(kpd, 2) + '</strong></div>' +
          '<div class="d-row"><span>Средний вес 1 цитаты</span><strong class="tnum">' + f.dec(weight, 4) + '</strong></div>' +
        '</div>';
    }

    const deltaSub = isNum(latest.icDeltaPct)
      ? '<div class="' + f.deltaCls(latest.icDeltaPct) + '">' + f.deltaPct(latest.icDeltaPct, 1) + (isWeek ? ' WoW' : ' MoM') + '</div>'
      : '<div class="na">пред. период н/д</div>';

    const body =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">ИЦ (' + f.esc(periodLbl) + ')</div><div class="val">' + f.dec(latest.ic, 3) + '</div>' + deltaSub + '</div>' +
        '<div class="d-stat"><div class="lbl">Цитаты</div><div class="val">' + f.exactNum(latest.citations) + '</div><div class="na">пред. ИЦ: ' + f.dec(latest.prevIc, 3) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Материалы</div><div class="val">' + f.exactNum(latest.articles) + '</div><div class="na">Медиалогия</div></div>' +
      '</div>' +
      middleBlock +
      '<div><strong>Топ материалов по ИЦ (без ПДн)</strong></div>' +
      '<div class="d-list">' + topMats + '</div>' +
      '<div class="d-actions">' +
        '<button type="button" class="btn-secondary" id="dCloseBtn">Закрыть</button>' +
        '<button type="button" class="btn-primary" id="dGoCit">Открыть во вкладке «Цитируемость» →</button>' +
      '</div>';

    const subtitle = isWeek ? ('✱ Недельный срез Медиалогии · ' + periodLbl) : ('Месячный отчёт Медиалогии · ' + periodLbl);
    YMApp.openDrawer(item.name, subtitle, body, { cardId: 'cit:' + item.id });
    const cBtn = document.getElementById('dCloseBtn');
    const goBtn = document.getElementById('dGoCit');
    if (cBtn) cBtn.addEventListener('click', () => YMApp.closeDrawer());
    if (goBtn) goBtn.addEventListener('click', () => YMApp.setState({ tab: 'citation', card: 'cit:' + item.id }));
  }

  function openTvEventDrawer(evId, data) {
    const f = YMApp.fmt;
    const tv = data && data.tv;
    const ev = tv && (tv.events || []).find(x => x.id === evId);
    if (!ev) return;

    const citiesHtml = ev.byCityK
      ? TV_CITY_META.map(cm => {
          const val = ev.byCityK[cm.id];
          const share = ev.reachK > 0 && isNum(val) ? (val / ev.reachK) * 100 : null;
          return '<div class="d-row">' +
            '<span><span class="ov-dot" style="background:' + cm.color + ';margin-right:6px"></span>' + f.esc(cm.name) + '</span>' +
            '<span class="tnum"><b>' + f.dec(val, 3) + ' тыс.</b> <small style="color:var(--muted)">(' + f.pct(share, 1) + ')</small></span>' +
          '</div>';
        }).join('')
      : '<div class="d-row"><span class="na">Разбивка по территориям для данной трансляции в выгрузке отсутствует</span></div>';

    const body =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">Охват (4+, ≥20 сек.)</div><div class="val">' + f.dec(ev.reachK, 3) + ' тыс.</div><div class="na">АО «Медиа Хилс»</div></div>' +
        '<div class="d-stat"><div class="lbl">Дата эфира</div><div class="val" style="font-size:15px">' + f.esc(ev.date.split('-').reverse().join('.')) + '</div><div class="na">' + f.esc(ev.timeSlot || 'н/д') + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Хронометраж</div><div class="val" style="font-size:15px">' + f.esc(ev.duration || 'н/д') + '</div><div class="na">Ямал-Медиа (ТВ)</div></div>' +
      '</div>' +
      '<div><strong>Охват по 6 территориям ЯНАО (тыс. чел.)</strong></div>' +
      '<div class="d-list">' + citiesHtml + '</div>' +
      '<div class="d-actions">' +
        '<button type="button" class="btn-secondary" id="dCloseBtn">Закрыть</button>' +
        '<button type="button" class="btn-primary" id="dGoTv">Открыть во вкладке «Телевидение» →</button>' +
      '</div>';

    YMApp.openDrawer(ev.title, 'Эфирная трансляция · АО «Медиа Хилс»', body, { cardId: 'tvev:' + ev.id });
    const cBtn = document.getElementById('dCloseBtn');
    const goBtn = document.getElementById('dGoTv');
    if (cBtn) cBtn.addEventListener('click', () => YMApp.closeDrawer());
    if (goBtn) goBtn.addEventListener('click', () => YMApp.setState({ tab: 'tv', card: 'tvev:' + ev.id }));
  }

  /* ---------- Lifecycle ---------- */
  function mount(el) {
    containerEl = el;
  }

  function render(state, data) {
    if (!containerEl) return;
    const f = YMApp.fmt;
    const isWeek = state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';

    const soc = isWeek ? computeSocialWeek(data.weeks, selWeek) : computeSocialMonth(data.months, selMonth);
    const web = computeWebsites(data.websites, state.mode, selMonth, selWeek);
    const cit = computeCitation(data.citation, state.mode, selMonth, selWeek);
    const tv = computeTv(data.tv, state.mode, selMonth, selWeek);

    const citByMonthKeys = Object.keys((data.citation && data.citation.byMonth) || {});
    const hasCitBottom = isWeek ? (cit.available && cit.hasTrend) : (citByMonthKeys.length > 0);
    const hasTvBottom = !!(data.tv && (Object.keys(data.tv.byMonth || {}).length || Object.keys(data.tv.byWeek || {}).length));
    const hasTvDonut = tv.cityList && tv.cityList.length > 0;
    const hasTvMidEvents = tv.eventsAvailable && tv.eventsList && tv.eventsList.length > 0;

    if (!cit.available && midBarMode === 'citIc') midBarMode = 'webViews';
    if (!hasTvMidEvents && midBarMode === 'tvEvents') midBarMode = 'webViews';
    if (!hasTvDonut && donutMode === 'tvCities') donutMode = 'social';
    if (!hasCitBottom && bottomMode === 'citTime') bottomMode = 'socialTime';
    if (!hasTvBottom && bottomMode === 'tvTime') bottomMode = 'socialTime';

    /* Titlebar (Power BI top strip + brief assistant icon button on right) */
    const subtitleWeb = web.available
      ? (isWeek ? ('Сайты ' + (web.sliceLabel.includes('✱') ? '✱ ' : '') + web.sliceLabel.replace(' ✱', '')) : ('Сайты ' + web.list.length + ' СМИ'))
      : ('Сайты: ' + (isWeek ? 'нет нед. отчёта' : 'нет мес. отчёта'));
    const subtitleCit = cit.available
      ? (cit.isMonth ? ('Цитируемость ' + cit.media.length + ' СМИ') : ('Цитируемость ✱ ' + cit.latestLabel))
      : ('Цитируемость: ' + (isWeek ? 'нет нед. отчёта' : 'нет мес. отчёта'));
    const subtitleTv = tv.dailyAvailable
      ? ('ТВ 6 терр.' + (tv.complete ? '' : ' ✱'))
      : (tv.eventsAvailable ? ('ТВ: ' + tv.eventsCount + ' эфиров (посуточно по окт. ✱)') : 'ТВ: нет среза');

    const subtitleHtml = (isWeek ? ('Неделя <b>' + f.esc(soc.periodLabel) + '</b>') : ('Месяц <b>' + f.esc(soc.periodLabel) + '</b>')) +
      ' · Соцсети ' + soc.pairCount + ' пл. · ' + f.esc(subtitleWeb) + ' · ' + f.esc(subtitleCit) + ' · ' + f.esc(subtitleTv);

    const titlebarHtml =
      '<div class="ov-titlebar">' +
        '<div class="ov-titlebar-left">' +
          '<h2 class="ov-titlebar-h">АНО «Ямал-Медиа» · Управленческий обзор</h2>' +
          '<span class="ov-titlebar-sub">' + subtitleHtml + '</span>' +
        '</div>' +
        '<button type="button" class="ov-brief-trigger" id="ovOpenBriefBtn" title="Открыть автоматическую сводку и сигналы внимания">💬 Сводка</button>' +
      '</div>';

    /* Row 1: 6 Unified Executive KPI Cards in 3 Paired Columns (Social | Websites | Citation) */
    const socViewsTip = isWeek
      ? 'Соцсети · просмотры за ' + soc.periodLabel + ': ' + f.exactNum(soc.views.cur) + ' (к пред. нед.: ' + f.exactNum(soc.views.prev) + ')'
      : 'Соцсети · просмотры за ' + soc.periodLabel + ': ' + f.exactNum(soc.views.cur) + ' · LFL (' + soc.views.bothCount + '/' + soc.views.maxCount + ' пар): ' + f.deltaPct(soc.views.pct, 1);
    const socSubsTip = 'Подписчики пабликов: ' + f.exactNum(soc.subs.cur) + ' · ' + (isWeek ? 'Публикации: ' + f.exactNum(soc.third.cur) : 'Охваты (ВК+ОК): ' + f.exactNum(soc.third.cur));

    const webViewsCardHtml = web.available
      ? '<div class="ov-kpi-card" data-go="websites" data-tip="' + f.esc('Просмотры ' + web.list.length + ' сайтов (без Дзена): ' + f.exactNum(web.viewsSite) + '<br>Визиты сайт+Дзен: ' + f.exactNum(web.visitsTotal) + '<br>Визиты сайта: ' + f.exactNum(web.visitsSite)) + '">' +
          '<div class="ov-kpi-card-top"><span>Сайты · Просмотры</span><span class="tr-pill' + (web.sliceLabel.includes('✱') ? ' is-flag' : '') + '">' + f.esc(web.sliceLabel) + '</span></div>' +
          '<div class="ov-kpi-card-val">' + f.shortNum(web.viewsSite) + '</div>' +
          '<div class="ov-kpi-card-foot is-web"><b class="' + f.deltaCls(web.viewsDeltaPct) + '">' + f.deltaPct(web.viewsDeltaPct, 1) + '</b><span>+Дзен: ' + f.shortNum(web.visitsTotal) + '</span></div>' +
        '</div>'
      : '<div class="ov-kpi-card" data-go="websites" data-tip="Отчёт по сайтам за выбранный период отсутствует">' +
          '<div class="ov-kpi-card-top"><span>Сайты · Просмотры</span><span class="tr-pill">нет отчёта</span></div>' +
          '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
          '<div class="ov-kpi-card-foot is-web"><span>' + (isWeek ? 'Нед. отчёт не приложен' : 'Мес. отчёт не приложен') + '</span></div>' +
        '</div>';

    const webQualCardHtml = web.available
      ? '<div class="ov-kpi-card" data-go="websites" data-tip="' + f.esc('Качество веб-трафика (' + web.list.length + ' СМИ):<br>Доля ЯНАО = ' + f.exactNum(web.visitsYnao) + ' ÷ ' + f.exactNum(web.visitsSite) + ' = ' + f.pct(web.quality.ynaoSharePct, 1) + ' (' + f.deltaPp(web.quality.ynaoShareDeltaPp, 1) + ', пред. ' + f.pct(web.quality.prevYnaoSharePct, 1) + ')<br>Зависимость от Дзена: ' + f.pct(web.quality.dzenDepPct, 1) + ' (' + f.deltaPp(web.quality.dzenDepDeltaPp, 1) + ')<br>Вовлечённые визиты: ' + f.exactNum(web.quality.engagedVisits) + ' (' + f.deltaPct(web.quality.engagedDeltaPct, 1) + ')') + '">' +
          '<div class="ov-kpi-card-top"><span>Качество · Доля ЯНАО</span><span class="tr-pill">' + web.list.length + ' СМИ</span></div>' +
          '<div class="ov-kpi-card-val">' + f.pct(web.quality.ynaoSharePct, 1) + '</div>' +
          '<div class="ov-kpi-card-foot is-qual"><b class="' + f.deltaCls(web.quality.ynaoShareDeltaPp, 1) + '">' + f.deltaPp(web.quality.ynaoShareDeltaPp, 1) + '</b><span>Дзен ' + f.pct(web.quality.dzenDepPct, 1) + ' · Вовл. ' + f.shortNum(web.quality.engagedVisits) + '</span></div>' +
        '</div>'
      : '<div class="ov-kpi-card" data-go="websites" data-tip="Отчёт по сайтам за выбранный период отсутствует">' +
          '<div class="ov-kpi-card-top"><span>Качество · Доля ЯНАО</span><span class="tr-pill">нет отчёта</span></div>' +
          '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
          '<div class="ov-kpi-card-foot is-qual"><span>Отчёт за период отсутствует</span></div>' +
        '</div>';

    let citLeaderCardHtml = '';
    let citCitesCardHtml = '';
    if (cit.available) {
      const citLeader = cit.leader;
      const citLatest = (citLeader && citLeader.latest) || {};
      const citTip = cit.media.map(m => f.esc(m.name) + ': ИЦ ' + f.dec(m.latest && m.latest.ic, 3) +
        (isNum(m.latest && m.latest.icDeltaPct) ? ' (' + f.deltaPct(m.latest.icDeltaPct, 1) + ')' : ' (пред. период н/д)')).join('<br>');
      const shortTags = { ym: 'ЯМ', sp: 'СП', ks: 'КС' };
      const leaderTag = (citLeader && shortTags[citLeader.id]) || 'ЯМ';
      const citBadgeHtml = cit.isMonth
        ? '<span class="tr-pill">' + cit.media.length + ' СМИ</span>'
        : '<span class="flag">✱ ' + f.esc(cit.latestLabel.replace(/\.26$/, '')) + '</span>';
      const citDeltaHtml = isNum(citLatest.icDeltaPct)
        ? '<b class="' + f.deltaCls(citLatest.icDeltaPct) + '">' + f.deltaPct(citLatest.icDeltaPct, 1) + '</b>'
        : '';

      citLeaderCardHtml =
        '<div class="ov-kpi-card" data-go="citation" data-tip="' + f.esc(citTip) + '">' +
          '<div class="ov-kpi-card-top"><span>Цитируемость · Лидер ИЦ</span>' + citBadgeHtml + '</div>' +
          '<div class="ov-kpi-card-val">' + f.dec(citLatest.ic, 2) + ' <small style="font-size:12px;font-weight:700;color:var(--muted)">' + f.esc(leaderTag) + '</small></div>' +
          '<div class="ov-kpi-card-foot is-cit">' + citDeltaHtml + '<span>' +
            cit.media.slice(1).map(m => (shortTags[m.id] || m.name) + ' ' + f.dec(m.latest && m.latest.ic, 2)).join(' · ') +
          '</span></div>' +
        '</div>';

      if (cit.fullReport) {
        const ymMedia = cit.media.find(x => x.id === 'ym') || cit.media[0];
        const spMedia = cit.media.find(x => x.id === 'sp') || cit.media[1];
        const kpdYm = ymMedia && ymMedia.latest && ymMedia.latest.articles > 0 ? (ymMedia.latest.ic / ymMedia.latest.articles) * 100 : null;
        const kpdSp = spMedia && spMedia.latest && spMedia.latest.articles > 0 ? (spMedia.latest.ic / spMedia.latest.articles) * 100 : null;
        const citCitesTip = 'Сумма по 3 окружным СМИ (' + f.esc(cit.latestLabel) + '): ' + f.exactNum(cit.totalCitations) + ' цитат на ' + f.exactNum(cit.totalArticles) + ' материалов<br>КПД (ИЦ на 100 материалов): СП ' + f.dec(kpdSp, 2) + ' · ЯМ ' + f.dec(kpdYm, 2) + '<br>Недельные ИЦ не суммируются';
        citCitesCardHtml =
          '<div class="ov-kpi-card" data-go="citation" data-tip="' + f.esc(citCitesTip) + '">' +
            '<div class="ov-kpi-card-top"><span>Цитируемость · Цитаты</span><span class="tr-pill">' + f.exactNum(cit.totalArticles) + ' мат.</span></div>' +
            '<div class="ov-kpi-card-val">' + f.exactNum(cit.totalCitations) + '</div>' +
            '<div class="ov-kpi-card-foot is-cit"><span>КПД: СП ' + f.dec(kpdSp, 2) + ' · ЯМ ' + f.dec(kpdYm, 2) + ' ИЦ/100</span></div>' +
          '</div>';
      } else {
        const latestCitLbl = String((data.citation && data.citation.latestWeek && data.citation.latestWeek.label) || '30.11–06.12').replace(/\.26$/, '');
        citCitesCardHtml =
          '<div class="ov-kpi-card" data-go="citation" data-tip="По ранним неделям в книге Медиалогии доступна только динамика ИЦ">' +
            '<div class="ov-kpi-card-top"><span>Цитируемость · Цитаты</span><span class="tr-pill">Динамика ИЦ</span></div>' +
            '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
            '<div class="ov-kpi-card-foot is-cit"><span>Детализация в отчёте ' + f.esc(latestCitLbl) + ' →</span></div>' +
          '</div>';
      }
    } else {
      const latestCitEndLbl = String((data.citation && data.citation.latestWeek && data.citation.latestWeek.label) || '06.12.2026');
      const noCitTip = isWeek
        ? ('За выбранную неделю отчёт Медиалогии не приложен; доступно по ' + latestCitEndLbl)
        : 'Для режима «Месяц» используются только месячные отчёты. Месячный отчёт Медиалогии за этот период не приложен.';
      citLeaderCardHtml =
        '<div class="ov-kpi-card" data-go="citation" data-tip="' + f.esc(noCitTip) + '">' +
          '<div class="ov-kpi-card-top"><span>Цитируемость · Лидер ИЦ</span><span class="tr-pill">' + (isWeek ? 'нет нед. отчёта' : 'нет мес. отчёта') + '</span></div>' +
          '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
          '<div class="ov-kpi-card-foot is-cit"><span>' + (isWeek ? ('Доступно по ' + f.esc(latestCitEndLbl)) : 'Только недельные отчёты →') + '</span></div>' +
        '</div>';
      citCitesCardHtml =
        '<div class="ov-kpi-card" data-go="citation" data-tip="' + f.esc(noCitTip) + '">' +
          '<div class="ov-kpi-card-top"><span>Цитируемость · Цитаты</span><span class="tr-pill">Медиалогия</span></div>' +
          '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
          '<div class="ov-kpi-card-foot is-cit"><span>' + (isWeek ? 'Отчёт за неделю отсутствует' : 'См. срез «Неделя» →') + '</span></div>' +
        '</div>';
    }

    const prevMonthShort = {
      'январь': 'янв.', 'февраль': 'февр.', 'март': 'марту', 'апрель': 'апр.',
      'май': 'маю', 'июнь': 'июню', 'июль': 'июлю', 'август': 'авг.',
      'сентябрь': 'сент.', 'октябрь': 'окт.', 'ноябрь': 'нояб.', 'декабрь': 'дек.'
    };
    const socPrevShort = soc.prevLabel === 'нет базы'
      ? 'нет базы'
      : ('LFL к ' + (prevMonthShort[String(soc.prevLabel || '').split(' ')[0].toLowerCase()] || String(soc.prevLabel || '').split(' ')[0].toLowerCase()));

    let tvReachCardHtml = '';
    let tvSecondCardHtml = '';
    if (tv.dailyAvailable) {
      const q3 = tv.quarters && tv.quarters.Q3;
      const topCity = tv.cityList && tv.cityList[0];
      const secondCity = tv.cityList && tv.cityList[1];
      const tvTip = 'Телевидение (АО «Медиа Хилс», 4+, ≥20 сек.):<br>Сумма суточных охватов (KPI): <b>' + f.dec(tv.reachSumK, 1) + ' тыс. чел.</b>' +
        (isNum(tv.reachDeltaPct) ? ' (' + f.deltaPct(tv.reachDeltaPct, 1) + ')' : '') +
        '<br>Среднесуточный охват: ' + f.dec(tv.avgDailyK, 1) + ' тыс. чел.' +
        (tv.peakDay ? ('<br>Пиковый день: ' + tv.peakDay.date.split('-').reverse().join('.') + ' (' + f.dec(tv.peakDay.totalK, 1) + ' тыс.)') : '') +
        (q3 ? ('<br>III кв. 2026: ' + f.dec(q3.reachSumK, 1) + ' тыс.') : '');
      const tvBadge = tv.complete ? '<span class="tr-pill">6 терр.</span>' : '<span class="flag">✱ ' + (tv.peakDay ? 'неполн.' : 'часть') + '</span>';
      const tvDelta = isNum(tv.reachDeltaPct)
        ? '<b class="' + f.deltaCls(tv.reachDeltaPct, 1) + '">' + f.deltaPct(tv.reachDeltaPct, 1) + '</b>'
        : '';

      tvReachCardHtml =
        '<div class="ov-kpi-card" data-go="tv" data-tip="' + f.esc(tvTip) + '">' +
          '<div class="ov-kpi-card-top"><span>ТВ · Охват KPI</span>' + tvBadge + '</div>' +
          '<div class="ov-kpi-card-val">' + f.dec(tv.reachSumK, 1) + ' <small style="font-size:12px;font-weight:700;color:var(--muted)">тыс.</small></div>' +
          '<div class="ov-kpi-card-foot is-tv">' + tvDelta + '<span>Ср./день: ' + f.dec(tv.avgDailyK, 1) + ' тыс.</span></div>' +
        '</div>';

      if (tv.eventsAvailable) {
        const evTip = 'Спецтрансляции ТВ за период: ' + tv.eventsCount + ' эфиров на сумму ' + f.dec(tv.eventsReachK, 1) + ' тыс. чел.<br>' +
          tv.eventsList.slice(0, 3).map(e => f.esc(e.title.slice(0, 42)) + ': ' + f.dec(e.reachK, 1) + ' тыс.').join('<br>');
        tvSecondCardHtml =
          '<div class="ov-kpi-card" data-go="tv" data-tip="' + f.esc(evTip) + '">' +
            '<div class="ov-kpi-card-top"><span>ТВ · Спецтрансляции</span><span class="tr-pill">' + tv.eventsCount + ' эф.</span></div>' +
            '<div class="ov-kpi-card-val">' + f.dec(tv.eventsReachK, 1) + ' <small style="font-size:12px;font-weight:700;color:var(--muted)">тыс.</small></div>' +
            '<div class="ov-kpi-card-foot is-tv-ev"><span>' + (topCity ? (f.esc(topCity.short) + ' ' + f.pct(topCity.share, 1) + ' · Вых. ' + f.deltaPct(tv.weekendBoostPct, 1)) : 'Эфиры ТВ') + '</span></div>' +
          '</div>';
      } else {
        const geoTip = tv.cityList.map(c => f.esc(c.name) + ': ' + f.dec(c.valK, 1) + ' тыс. (' + f.pct(c.share, 1) + ')').join('<br>');
        tvSecondCardHtml =
          '<div class="ov-kpi-card" data-go="tv" data-tip="' + f.esc(geoTip) + '">' +
            '<div class="ov-kpi-card-top"><span>ТВ · География 4+</span><span class="tr-pill">' + (tv.peakDay ? ('пик ' + f.dec(tv.peakDay.totalK, 1) + ' т.') : 'ЯНАО') + '</span></div>' +
            '<div class="ov-kpi-card-val">' + (topCity ? (f.pct(topCity.share, 1) + ' <small style="font-size:12px;font-weight:700;color:var(--muted)">' + f.esc(topCity.short) + '</small>') : '<span class="na">н/д</span>') + '</div>' +
            '<div class="ov-kpi-card-foot is-tv-ev"><span>' + (secondCity ? (f.esc(secondCity.short) + ' ' + f.pct(secondCity.share, 1)) : '') + (isNum(tv.weekendBoostPct) ? (' · Вых. ' + f.deltaPct(tv.weekendBoostPct, 1)) : '') + '</span></div>' +
          '</div>';
      }
    } else {
      const tvDpEnd = (data.tv && data.tv.dailyPeriod && data.tv.dailyPeriod.end) || '2026-11-30';
      const tvDpEndFull = tvDpEnd.split('-').reverse().join('.');
      const tvDpEndShort = tvDpEndFull.slice(0, 5);
      const latestWShort = String(tv.latestWeekLabel || '').replace(/\.20\d{2}$/, '') || '23–29.11';
      const latestMShort = (String(tv.latestMonthLabel || '').split(' ')[0].toLowerCase().slice(0, 4) || 'нояб') + '.';
      const refHint = isWeek
        ? (tv.latestWeekReachK ? (latestWShort + ': ' + f.dec(tv.latestWeekReachK, 1) + ' т.') : ('по ' + tvDpEndShort + ' ✱'))
        : (tv.latestMonthReachK ? (latestMShort + ' ' + f.dec(tv.latestMonthReachK, 1) + ' т.') : ('по ' + tvDpEndShort + ' ✱'));
      const noDailyTip = 'За выбранный период полный посуточный отчёт АО «Медиа Хилс» ещё не поступил (доступно 01.01–' + tvDpEndFull + '). Последний полный срез: ' +
        (isWeek ? (tv.latestWeekLabel + ' — ' + f.dec(tv.latestWeekReachK, 1) + ' тыс.') : (tv.latestMonthLabel + ' — ' + f.dec(tv.latestMonthReachK, 1) + ' тыс.'));

      tvReachCardHtml =
        '<div class="ov-kpi-card" data-go="tv" data-tip="' + f.esc(noDailyTip) + '">' +
          '<div class="ov-kpi-card-top"><span>ТВ · Охват KPI</span><span class="flag">✱ ' + f.esc(refHint) + '</span></div>' +
          '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
          '<div class="ov-kpi-card-foot is-tv"><span>Посуточный срез по ' + f.esc(tvDpEndShort) + ' →</span></div>' +
        '</div>';

      if (tv.eventsAvailable) {
        const topEv = tv.eventsList.slice().sort((a, b) => (b.reachK || 0) - (a.reachK || 0))[0];
        const snowSum = tv.eventsList.filter(e => e.category === 'snow').reduce((s, e) => s + (e.reachK || 0), 0);
        const topCityEv = tv.cityList && tv.cityList[0];
        const evTip = 'Эфирные трансляции за выбранный период (' + tv.eventsCount + ' эфиров, АО «Медиа Хилс»):<br>' +
          tv.eventsList.map(e => f.esc(e.date.split('-').reverse().join('.')) + ' — ' + f.esc(e.title.slice(0, 44)) + ': <b>' + f.dec(e.reachK, 3) + ' тыс.</b>').join('<br>');
        const footTxt = snowSum > 0
          ? ('Снежка ' + f.dec(snowSum, 1) + ' тыс.' + (topCityEv ? (' · ' + f.esc(topCityEv.short) + ' ' + f.pct(topCityEv.share, 1)) : ''))
          : (topEv ? (f.esc(topEv.date.split('-').reverse().join('.').slice(0, 5)) + ' · ' + (topCityEv ? (f.esc(topCityEv.short) + ' ' + f.pct(topCityEv.share, 1)) : f.esc(topEv.timeSlot))) : 'Трансляции ТВ');
        tvSecondCardHtml =
          '<div class="ov-kpi-card" data-go="tv" data-tip="' + f.esc(evTip) + '">' +
            '<div class="ov-kpi-card-top"><span>ТВ · Спецтрансляции</span><span class="tr-pill">' + tv.eventsCount + (tv.eventsCount === 1 ? ' эфир' : (tv.eventsCount < 5 ? ' эфира' : ' эфиров')) + '</span></div>' +
            '<div class="ov-kpi-card-val">' + f.dec(tv.eventsReachK, 1) + ' <small style="font-size:12px;font-weight:700;color:var(--muted)">тыс.</small></div>' +
            '<div class="ov-kpi-card-foot is-tv-ev"><span>' + footTxt + '</span></div>' +
          '</div>';
      } else {
        tvSecondCardHtml =
          '<div class="ov-kpi-card" data-go="tv" data-tip="Спецтрансляции и выборка программ в разделе «Телевидение»">' +
            '<div class="ov-kpi-card-top"><span>ТВ · Спецтрансляции</span><span class="tr-pill">Медиа Хилс</span></div>' +
            '<div class="ov-kpi-card-val"><span class="na">н/д</span></div>' +
            '<div class="ov-kpi-card-foot is-tv-ev"><span>Нет эфиров в периоде →</span></div>' +
          '</div>';
      }
    }

    const kpi8Html =
      '<div class="ov-kpi8">' +
        '<div class="ov-kpi-col">' +
          '<div class="ov-kpi-card" data-go="social" data-tip="' + f.esc(socViewsTip) + '">' +
            '<div class="ov-kpi-card-top"><span>Соцсети · Просмотры</span><span class="tr-pill">' + soc.pairCount + ' пл.</span></div>' +
            '<div class="ov-kpi-card-val">' + f.shortNum(soc.views.cur) + '</div>' +
            '<div class="ov-kpi-card-foot is-soc"><b class="' + f.deltaCls(soc.views.pct) + '">' + f.deltaPct(soc.views.pct, 1) + (soc.views.partial ? ' ✱' : '') + '</b><span>' + (isWeek ? 'WoW к пред. нед.' : f.esc(socPrevShort)) + '</span></div>' +
          '</div>' +
          '<div class="ov-kpi-card" data-go="social" data-tip="' + f.esc(socSubsTip) + '">' +
            '<div class="ov-kpi-card-top"><span>Соцсети · Подписчики</span><span class="' + f.deltaCls(soc.subs.pct) + '">' + f.deltaPct(soc.subs.pct, 1) + '</span></div>' +
            '<div class="ov-kpi-card-val">' + f.shortNum(soc.subs.cur) + '</div>' +
            '<div class="ov-kpi-card-foot is-sub"><span>' + (isWeek ? 'Посты: ' + f.exactNum(soc.third.cur) : 'Охваты (ВК+ОК): ' + f.shortNum(soc.third.cur)) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="ov-kpi-col">' +
          webViewsCardHtml +
          webQualCardHtml +
        '</div>' +
        '<div class="ov-kpi-col">' +
          citLeaderCardHtml +
          citCitesCardHtml +
        '</div>' +
        '<div class="ov-kpi-col">' +
          tvReachCardHtml +
          tvSecondCardHtml +
        '</div>' +
      '</div>';

    /* Row 2: Donut (Social 4 Platforms OR TV 6 Cities) + Flagships Horizontal Bars */
    const showTvDonut = donutMode === 'tvCities' && hasTvDonut;
    const donutItems = showTvDonut
      ? tv.cityList.map(c => ({ id: c.id, name: c.name, val: c.valK, share: c.share, color: c.color }))
      : soc.platforms.map(p => ({ id: p.id, name: p.name, val: p.views, share: p.share, color: p.color }));
    const donutTotal = showTvDonut ? (tv.cityTotalK || 0) : (soc.views.cur || 0);

    const legendHtml = donutItems.map(p => {
      const valTxt = showTvDonut ? (f.dec(p.val, 1) + ' т.') : f.shortNum(p.val);
      const tipTxt = showTvDonut
        ? (f.esc(p.name) + ': ' + f.dec(p.val, 3) + ' тыс. чел. (' + f.pct(p.share, 1) + ')')
        : (f.esc(p.name) + ': ' + f.exactNum(p.val) + ' просм. (' + f.pct(p.share, 1) + ')');
      return '<div class="ov-legend-row" data-tip="' + tipTxt + '">' +
        '<span class="ov-legend-name"><span class="ov-dot" style="background:' + p.color + '"></span>' + f.esc(p.name) + '</span>' +
        '<span class="ov-legend-val">' + valTxt + '<small>' + f.pct(p.share, 1) + '</small></span>' +
      '</div>';
    }).join('');

    const leftPanelHtml =
      '<section class="ov-panel">' +
        '<div class="ov-panel-head">' +
          '<div class="ov-panel-title"><h2>' + (showTvDonut ? 'ТВ по городам ЯНАО' : 'Соцсети по площадкам') + '</h2><span class="ov-panel-sub">' + (showTvDonut ? f.esc(tv.citySourceTag || '6 терр.') : (soc.pairCount + ' пл.')) + '</span></div>' +
          '<div style="display:flex;align-items:center;gap:6px">' +
            (hasTvDonut
              ? '<div class="ov-seg" role="group" aria-label="Срез диаграммы">' +
                  '<button type="button" data-donut="social" aria-pressed="' + (!showTvDonut ? 'true' : 'false') + '">Соцсети</button>' +
                  '<button type="button" data-donut="tvCities" aria-pressed="' + (showTvDonut ? 'true' : 'false') + '">ТВ · гео</button>' +
                '</div>'
              : '') +
            '<button type="button" class="ov-link" data-go="' + (showTvDonut ? 'tv' : 'social') + '">В раздел →</button>' +
          '</div>' +
        '</div>' +
        '<div class="ov-donut-wrap">' +
          buildDonutSvg(donutItems, donutTotal, showTvDonut ? 'тыс. чел.' : 'просмотров', showTvDonut, showTvDonut ? 'География телесмотрения' : 'Доли соцсетей') +
          '<div class="ov-donut-legend">' + legendHtml + '</div>' +
        '</div>' +
      '</section>';

    // Right panel rows depending on midBarMode
    let barRows = [];
    let barTitle = 'Топ-5 сайтов: просмотры';
    let barGo = 'websites';
    if (midBarMode === 'tvEvents' && hasTvMidEvents) {
      barTitle = 'Топ-5 эфиров ТВ (' + tv.eventsCount + ' за период)';
      barGo = 'tv';
      const fmtTvTeam = raw => {
        const clean = String(raw || '').trim();
        if (/^ФАКЕЛ(\s+ЯМАЛ)?$/i.test(clean)) return 'Факел';
        if (clean && clean === clean.toUpperCase()) {
          return clean.toLowerCase().replace(/(^|[\s\-\/«"])([a-zа-яё])/g, (_, sep, ch) => sep + ch.toUpperCase());
        }
        return clean;
      };
      const compactTvEventTitle = e => {
        const t = String((e && e.title) || '').trim();
        if ((e && e.category === 'snow') || /Волейбол на снегу/i.test(t)) {
          let stage = (e && e.timeSlot) || 'эфир';
          if (/Финал/i.test(t)) stage = 'финалы';
          else if (/Полуфинал/i.test(t)) stage = '1/2 и малые';
          else if (/Группов/i.test(t)) stage = 'группа';
          else if (/Квалифик/i.test(t)) stage = 'квалиф.';
          return 'Снежка · ' + stage;
        }
        const teams = [];
        const re = /["«]([^"»]+)["»]/g;
        let m;
        while ((m = re.exec(t)) !== null) {
          if (m[1]) teams.push(m[1].trim());
        }
        if (teams.length >= 2) {
          return fmtTvTeam(teams[0]) + ' — ' + fmtTvTeam(teams[1]);
        }
        return t
          .replace(/^Прямая трансляция\.\s*/i, '')
          .replace(/^РОЛЬФ\s+Суперлига\.[^"«]+/i, '')
          .replace(/^Рольф\.\s*Суперлига\.[^"«]+/i, '')
          .replace(/^Волейбол\.\s*Чемпионат России\.[^"«]+/i, '')
          .replace(/^Футзал\.[^"«]+/i, '')
          .trim() || t;
      };
      const topEvs = tv.eventsList.slice().sort((a, b) => (b.reachK || 0) - (a.reachK || 0)).slice(0, 5);
      const maxRk = Math.max(1e-6, ...topEvs.map(e => e.reachK || 0));
      barRows = topEvs.map(e => {
        const val = e.reachK || 0;
        const shortName = compactTvEventTitle(e);
        return {
          id: e.id,
          cardType: 'tvev',
          name: shortName,
          widthPct: Math.max(3, (val / maxRk) * 100),
          color: e.category === 'snow' ? '#0f766e' : 'var(--accent)',
          valText: f.dec(val, 1) + ' тыс.',
          deltaText: e.date.split('-').reverse().join('.').slice(0, 5),
          deltaCls: 'flat',
          tip: f.esc(e.title) + '<br>' + f.esc(e.date.split('-').reverse().join('.')) + ' · ' + f.esc(e.timeSlot || '') + '<br>Охват: <b>' + f.dec(val, 3) + ' тыс. чел.</b> · клик для городов'
        };
      });
    } else if (midBarMode === 'citIc' && cit.available) {
      barTitle = 'Индекс ИЦ (3 СМИ' + (cit.isMonth ? '' : ' ✱') + ')';
      barGo = 'citation';
      const maxIc = Math.max(1e-6, ...cit.media.map(m => (m.latest && isNum(m.latest.ic)) ? m.latest.ic : 0));
      const citCol = { ym: 'var(--accent)', sp: 'var(--s-max)', ks: 'var(--s-ok)' };
      barRows = cit.media.map(m => {
        const val = m.latest ? m.latest.ic : 0;
        const dp = m.latest && m.latest.icDeltaPct;
        const hasDp = isNum(dp);
        return {
          id: m.id,
          cardType: 'cit',
          name: m.name,
          widthPct: Math.max(2, (val / maxIc) * 100),
          color: citCol[m.id] || 'var(--accent)',
          valText: f.dec(val, 3),
          deltaText: hasDp ? f.deltaPct(dp, 1) : (isNum(m.latest && m.latest.citations) ? f.exactNum(m.latest.citations) + ' цит.' : 'н/д'),
          deltaCls: hasDp ? f.deltaCls(dp, 1) : 'flat',
          tip: f.esc(m.name) + ' · ИЦ ' + f.dec(val, 3) +
            (hasDp ? ' (' + f.deltaPct(dp, 1) + (cit.isMonth ? ' MoM' : ' WoW') + ')' : '') +
            (isNum(m.latest && m.latest.citations) ? ' · Цитаты: ' + f.exactNum(m.latest.citations) : '')
        };
      });
    } else if (!web.available) {
      barTitle = 'Сайты (нет отчёта за период)';
      barRows = [];
    } else if (midBarMode === 'ynaoShare' || midBarMode === 'dzenDep') {
      const isYnao = midBarMode === 'ynaoShare';
      barTitle = isYnao ? 'Топ-5 сайтов: доля ЯНАО' : 'Топ-5 сайтов: доля Дзена';
      const sorted = web.list.slice()
        .filter(x => x.quality && isNum(isYnao ? x.quality.ynaoSharePct : x.quality.dzenDependencyPct))
        .sort((a, b) => (isYnao ? b.quality.ynaoSharePct - a.quality.ynaoSharePct : b.quality.dzenDependencyPct - a.quality.dzenDependencyPct))
        .slice(0, 5);
      barRows = sorted.map(s => {
        const val = isYnao ? s.quality.ynaoSharePct : s.quality.dzenDependencyPct;
        const dPp = isYnao ? s.quality.ynaoShareDeltaPp : s.quality.dzenDependencyDeltaPp;
        const color = isYnao ? 'var(--good)' : (val >= 75 ? 'var(--neg)' : 'var(--accent)');
        return {
          id: s.id,
          cardType: 'site',
          name: s.name,
          widthPct: Math.max(2, Math.min(100, val)),
          color,
          valText: f.pct(val, 1),
          deltaText: isNum(dPp) ? f.deltaPp(dPp, 1) : (isYnao ? f.shortNum(s.visitsYnao) + ' виз.' : ('отк. ' + f.pct(s.bouncePct, 1))),
          deltaCls: isNum(dPp) ? f.deltaCls(dPp, 1, !isYnao) : 'flat',
          tip: f.esc(s.name) + ' · Доля ЯНАО: ' + f.pct(s.quality.ynaoSharePct, 1) + ' · Дзен: ' + f.pct(s.quality.dzenDependencyPct, 1) + ' · клик для карточки'
        };
      });
    } else {
      barTitle = 'Топ-5 сайтов: просмотры';
      const sorted = web.list.slice().filter(x => isNum(x.viewsSite)).sort((a, b) => b.viewsSite - a.viewsSite).slice(0, 5);
      const maxV = Math.max(1, ...sorted.map(s => s.viewsSite || 0));
      barRows = sorted.map(s => ({
        id: s.id,
        cardType: 'site',
        name: s.name,
        widthPct: Math.max(2, (s.viewsSite / maxV) * 100),
        color: 'var(--accent)',
        valText: f.shortNum(s.viewsSite),
        deltaText: f.deltaPct(s.viewsSiteDeltaPct, 1),
        deltaCls: f.deltaCls(s.viewsSiteDeltaPct, 1),
        tip: f.esc(s.name) + ' · Просмотры: ' + f.exactNum(s.viewsSite) + ' (' + f.deltaPct(s.viewsSiteDeltaPct, 1) + ') · клик для карточки'
      }));
    }

    const barsHtml = barRows.length
      ? barRows.map(r => {
          const cardAttr = r.cardType === 'cit' ? 'data-cit-card' : (r.cardType === 'tvev' ? 'data-tvev-card' : 'data-site-card');
          return '<div class="ov-pro-row" ' + cardAttr + '="' + f.esc(r.id) + '" data-tip="' + f.esc(r.tip) + '">' +
            '<div class="ov-pro-lbl"><span class="ov-dot" style="background:' + r.color + '"></span><span>' + f.esc(r.name) + '</span></div>' +
            '<div class="ov-pro-track"><div class="ov-pro-fill" style="width:' + r.widthPct.toFixed(1) + '%;background:' + r.color + '"></div></div>' +
            '<div class="ov-pro-num">' + r.valText + '<small class="' + r.deltaCls + '">' + r.deltaText + '</small></div>' +
          '</div>';
        }).join('')
      : '<div class="na" style="padding:18px 8px;text-align:center">Отчёт по сайтам за выбранный период не приложен.</div>';

    const rightPanelHtml =
      '<section class="ov-panel">' +
        '<div class="ov-panel-head">' +
          '<div class="ov-panel-title"><h2>' + f.esc(barTitle) + '</h2></div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
            '<div class="ov-seg" role="group" aria-label="Метрика рейтинга">' +
              '<button type="button" data-midbar="webViews" aria-pressed="' + (midBarMode === 'webViews' ? 'true' : 'false') + '">Просмотры</button>' +
              '<button type="button" data-midbar="ynaoShare" aria-pressed="' + (midBarMode === 'ynaoShare' ? 'true' : 'false') + '">ЯНАО %</button>' +
              '<button type="button" data-midbar="dzenDep" aria-pressed="' + (midBarMode === 'dzenDep' ? 'true' : 'false') + '">Дзен %</button>' +
              (cit.available ? '<button type="button" data-midbar="citIc" aria-pressed="' + (midBarMode === 'citIc' ? 'true' : 'false') + '">ИЦ' + (cit.isMonth ? '' : ' ✱') + '</button>' : '') +
              (hasTvMidEvents ? '<button type="button" data-midbar="tvEvents" aria-pressed="' + (midBarMode === 'tvEvents' ? 'true' : 'false') + '">ТВ эфиры</button>' : '') +
            '</div>' +
            '<button type="button" class="ov-link" data-go="' + barGo + '">В раздел →</button>' +
          '</div>' +
        '</div>' +
        '<div class="ov-bars-pro">' + barsHtml + '</div>' +
      '</section>';

    /* Row 3: Full-width Bottom Time-Series Chart */
    const showCitBottom = bottomMode === 'citTime' && hasCitBottom;
    const showTvBottom = bottomMode === 'tvTime' && hasTvBottom;
    const citMonthlyMeta = (!isWeek && showCitBottom) ? buildCitationMonthlyBarsSvg(data.months, data.citation, selMonth) : null;
    const tvBottomMeta = showTvBottom ? buildTvBottomBarsSvg(data.months, data.weeks, data.tv, state.mode, selMonth, selWeek) : null;

    const bottomChartHtml = showTvBottom
      ? ((tvBottomMeta && tvBottomMeta.svg) || '')
      : (showCitBottom
          ? (isWeek ? buildCitationTimeSvg(cit) : (citMonthlyMeta && citMonthlyMeta.svg) || '')
          : buildSocialGroupedBarsSvg(soc));

    let bottomLegend = 'Ед.: просмотры (шкала от 0) · ' + (isWeek ? ('до ' + soc.series.length + ' нед. по ' + soc.periodLabel) : ('динамика по ' + soc.periodLabel + ' (площадки)'));
    let bottomTitle = 'Динамика соцсетей по площадкам и периодам';
    let bottomSub = soc.series.length + (isWeek ? ' нед.' : ' мес.');

    if (showTvBottom) {
      const qObj = tv.quarters || {};
      const qStr = ['Q1', 'Q2', 'Q3'].filter(q => qObj[q]).map(q => q[1] + ' кв. ' + f.dec(qObj[q].reachSumK, 0) + ' т.').join(' · ');
      bottomTitle = isWeek ? 'Динамика телесмотрения по неделям (KPI)' : 'Динамика телесмотрения по месяцам (KPI)';
      bottomSub = (tvBottomMeta ? tvBottomMeta.count : 0) + (isWeek ? ' нед.' : ' мес.') + (qStr ? (' · ' + qStr) : '');
      bottomLegend = 'Ед.: сумма суточных охватов АО «Медиа Хилс», тыс. чел. (4+, ≥20 сек., от 0) · н/д — посуточный срез не загружен';
    } else if (showCitBottom) {
      bottomTitle = isWeek ? 'Динамика цитируемости (4 недели ноября)' : 'Динамика цитируемости по СМИ и месяцам';
      bottomSub = isWeek ? '3 окружных СМИ' : ((citMonthlyMeta ? citMonthlyMeta.count : soc.series.length) + ' мес. · 3 окружных СМИ');
      bottomLegend = isWeek
        ? 'Ед.: индекс цитируемости (Медиалогия) · ✱ недельные ИЦ не суммируются'
        : 'Ед.: индекс цитируемости (Медиалогия, шкала от 0) · н/д — месячный отчёт не загружен';
    }

    const bottomPanelHtml =
      '<section class="ov-panel">' +
        '<div class="ov-panel-head">' +
          '<div class="ov-panel-title">' +
            '<h2>' + bottomTitle + '</h2>' +
            '<span class="ov-panel-sub">' + f.esc(bottomSub) + '</span>' +
          '</div>' +
          '<div class="ov-seg" role="group" aria-label="Динамика">' +
            '<button type="button" data-bottom="socialTime" aria-pressed="' + (!showCitBottom && !showTvBottom ? 'true' : 'false') + '">Соцсети (столбцы)</button>' +
            (hasCitBottom ? '<button type="button" data-bottom="citTime" aria-pressed="' + (showCitBottom ? 'true' : 'false') + '">Цитируемость (ИЦ)</button>' : '') +
            (hasTvBottom ? '<button type="button" data-bottom="tvTime" aria-pressed="' + (showTvBottom ? 'true' : 'false') + '">Телевидение (KPI)</button>' : '') +
          '</div>' +
        '</div>' +
        bottomChartHtml +
        '<div class="ov-bottom-foot">' +
          '<span>' + bottomLegend + '</span>' +
          '<span>Разнородные метрики (просмотры, визиты, ИЦ, охват ТВ) не суммируются</span>' +
        '</div>' +
      '</section>';

    containerEl.innerHTML =
      '<div class="ov-shell">' +
        titlebarHtml +
        kpi8Html +
        '<div class="ov-mid2">' + leftPanelHtml + rightPanelHtml + '</div>' +
        bottomPanelHtml +
      '</div>';

    /* Event bindings */
    const briefBtn = document.getElementById('ovOpenBriefBtn');
    if (briefBtn && window.YMBrief) {
      briefBtn.addEventListener('click', () => window.YMBrief.togglePanel());
    }

    containerEl.querySelectorAll('[data-go]').forEach(el => {
      el.addEventListener('click', evt => {
        evt.stopPropagation();
        YMApp.setState({ tab: el.dataset.go, card: null });
      });
    });

    containerEl.querySelectorAll('button[data-donut]').forEach(btn => {
      btn.addEventListener('click', () => {
        donutMode = btn.dataset.donut;
        render(state, data);
        YMApp.bindTips(containerEl);
      });
    });

    containerEl.querySelectorAll('button[data-midbar]').forEach(btn => {
      btn.addEventListener('click', () => {
        midBarMode = btn.dataset.midbar;
        render(state, data);
        YMApp.bindTips(containerEl);
      });
    });

    containerEl.querySelectorAll('button[data-bottom]').forEach(btn => {
      btn.addEventListener('click', () => {
        bottomMode = btn.dataset.bottom;
        render(state, data);
        YMApp.bindTips(containerEl);
      });
    });

    containerEl.querySelectorAll('[data-site-card]').forEach(el => {
      el.addEventListener('click', () => openSiteDrawer(el.dataset.siteCard, state, data));
    });

    containerEl.querySelectorAll('[data-cit-card]').forEach(el => {
      el.addEventListener('click', () => openCitDrawer(el.dataset.citCard, state, data));
    });

    containerEl.querySelectorAll('[data-tvev-card]').forEach(el => {
      el.addEventListener('click', () => openTvEventDrawer(el.dataset.tvevCard, data));
    });
  }

  function openCard(cardId, state, data) {
    if (!cardId) return;
    if (cardId.startsWith('site:')) {
      openSiteDrawer(cardId.slice(5), state, data);
    } else if (cardId.startsWith('cit:')) {
      openCitDrawer(cardId.slice(4), state, data);
    } else if (cardId.startsWith('tvev:')) {
      openTvEventDrawer(cardId.slice(5), data);
    }
  }

  YMApp.registerTab('overview', { mount, render, openCard });
})();
