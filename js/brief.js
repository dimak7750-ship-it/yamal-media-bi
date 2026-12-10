/* Deterministic offline executive-brief engine & side assistant panel — window.YMBrief */
(function () {
  'use strict';

  const PLAT_ORDER = ['ВК', 'МАКС', 'ОК', 'ТГ'];
  const WEEK_PLAT_MAP = {
    'ВКонтакте': 'ВК',
    'МАКС': 'МАКС',
    'Одноклассники': 'ОК',
    'Telegram': 'ТГ'
  };

  let mounted = false;
  let isOpen = false;
  let isDetailed = false;
  let lastState = null;
  let lastData = null;

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function findMonthlyFallStreaks(monthsData, upToIdx) {
    const mList = ((monthsData && monthsData.months) || []).slice(0, upToIdx >= 0 ? upToIdx + 1 : undefined);
    if (mList.length < 3) return [];
    const pairs = [];
    for (const ed of (monthsData && monthsData.editorials) || []) {
      for (const p of ed.platforms || []) pairs.push([ed.name, p]);
    }
    const out = [];
    for (const [ed, plat] of pairs) {
      let streak = 0;
      for (let i = mList.length - 1; i >= 1; i--) {
        const a = mList[i].cells && mList[i].cells[ed + '|' + plat];
        const b = mList[i - 1].cells && mList[i - 1].cells[ed + '|' + plat];
        if (a && isNum(a.views) && b && isNum(b.views) && a.views < b.views) streak++;
        else break;
      }
      const lastCell = mList[mList.length - 1].cells && mList[mList.length - 1].cells[ed + '|' + plat];
      if (streak >= 3) {
        out.push({
          editorial: ed,
          platform: plat,
          streak,
          unit: 'мес.',
          latestViews: lastCell && isNum(lastCell.views) ? lastCell.views : 0
        });
      }
    }
    out.sort((a, b) => (b.streak - a.streak) || (b.latestViews - a.latestViews));
    return out;
  }

  function findWeeklyFallStreaks(weeksData, upToIdx) {
    const wList = ((weeksData && weeksData.weeks) || []).slice(0, upToIdx >= 0 ? upToIdx + 1 : undefined);
    if (wList.length < 4) return [];
    const map = Object.create(null);
    for (let wi = 0; wi < wList.length; wi++) {
      for (const it of wList[wi].items || []) {
        const edName = YMApp.normalizeName(it.name || it.editorial || '');
        const key = edName + '|' + (it.platform || '');
        if (!map[key]) map[key] = { editorial: edName, platform: it.platform, series: [], latestViews: 0 };
        map[key].series[wi] = isNum(it.views) ? it.views : null;
        if (wi === wList.length - 1 && isNum(it.views)) map[key].latestViews = it.views;
      }
    }
    const out = [];
    for (const obj of Object.values(map)) {
      let streak = 0;
      for (let i = wList.length - 1; i >= 1; i--) {
        const a = obj.series[i];
        const b = obj.series[i - 1];
        if (isNum(a) && isNum(b) && a < b) streak++;
        else break;
      }
      if (streak >= 4) {
        out.push({ editorial: obj.editorial, platform: obj.platform, streak, unit: 'нед.', latestViews: obj.latestViews });
      }
    }
    out.sort((a, b) => (b.streak - a.streak) || (b.latestViews - a.latestViews));
    return out;
  }

  function socialMetrics(state, data) {
    const isWeek = state && state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    if (!isWeek) {
      const mData = data.months || {};
      const list = mData.months || [];
      let mi = list.findIndex(x => x.month === selMonth);
      if (mi < 0) mi = list.length - 1;
      const m = list[mi] || null;
      const pm = mi >= 1 ? list[mi - 1] : null;
      const pairs = [];
      for (const ed of mData.editorials || []) {
        for (const p of ed.platforms || []) pairs.push([ed.name, p]);
      }
      const sumKey = (mo, listPairs, k) => {
        if (!mo || !mo.cells) return null;
        let s = 0, c = 0;
        for (const [ed, p] of listPairs) {
          const cell = mo.cells[ed + '|' + p];
          if (cell && isNum(cell[k])) { s += cell[k]; c++; }
        }
        return c > 0 ? s : null;
      };
      const curViews = sumKey(m, pairs, 'views');
      let lflPct = null;
      let lflBoth = 0;
      if (m && pm && m.cells && pm.cells) {
        const both = pairs.filter(([ed, p]) => {
          const a = m.cells[ed + '|' + p];
          const b = pm.cells[ed + '|' + p];
          return a && isNum(a.views) && b && isNum(b.views);
        });
        lflBoth = both.length;
        const a = sumKey(m, both, 'views');
        const b = sumKey(pm, both, 'views');
        if (isNum(a) && isNum(b) && b > 0) lflPct = (a / b - 1) * 100;
      }
      const byPlat = {};
      for (const p of PLAT_ORDER) byPlat[p] = 0;
      const byEd = Object.create(null);
      for (const [ed, p] of pairs) {
        const cell = m && m.cells && m.cells[ed + '|' + p];
        if (cell && isNum(cell.views)) {
          byPlat[p] = (byPlat[p] || 0) + cell.views;
          byEd[ed] = (byEd[ed] || 0) + cell.views;
        }
      }
      const platList = PLAT_ORDER.map(p => ({
        name: p,
        views: byPlat[p] || 0,
        share: curViews > 0 ? ((byPlat[p] || 0) / curViews) * 100 : null
      })).sort((a, b) => b.views - a.views);
      const topEds = Object.entries(byEd).map(([name, views]) => ({ name, views })).sort((a, b) => b.views - a.views);
      const topPlat = platList[0] || { name: 'ВК', views: 0, share: null };
      return {
        isWeek: false,
        period: m ? m.label : 'Ноябрь 2026',
        prevPeriod: pm ? pm.label : 'пред. мес.',
        pairCount: pairs.length,
        lflBoth,
        views: curViews,
        viewsPct: lflPct,
        topPlat: topPlat.name,
        topPlatViews: topPlat.views,
        topPlatShare: topPlat.share,
        platList,
        topEds,
        maxViews: byPlat['МАКС'] || 0,
        subs: sumKey(m, pairs, 'subs'),
        reach: sumKey(m, pairs, 'reach'),
        pubs: sumKey(m, pairs, 'pubs'),
        streaks: findMonthlyFallStreaks(data.months, mi)
      };
    }

    const wList = (data.weeks && data.weeks.weeks) || [];
    let wi = wList.findIndex(x => x.end === selWeek);
    if (wi < 0) wi = wList.length - 1;
    const w = wList[wi] || null;
    const pw = wi >= 1 ? wList[wi - 1] : null;
    const sumW = (wk, k) => {
      if (!wk || !wk.items) return null;
      let s = 0, c = 0;
      for (const it of wk.items) { if (isNum(it[k])) { s += it[k]; c++; } }
      return c > 0 ? s : null;
    };
    const vCur = sumW(w, 'views');
    const vPrev = sumW(pw, 'views');
    const vPct = isNum(vCur) && isNum(vPrev) && vPrev > 0 ? (vCur / vPrev - 1) * 100 : null;
    const byPlat = {};
    for (const p of PLAT_ORDER) byPlat[p] = 0;
    const byEd = Object.create(null);
    for (const it of (w && w.items) || []) {
      const p = WEEK_PLAT_MAP[it.platform] || it.platform;
      const edName = YMApp.normalizeName(it.name || '');
      if (isNum(it.views)) {
        byPlat[p] = (byPlat[p] || 0) + it.views;
        byEd[edName] = (byEd[edName] || 0) + it.views;
      }
    }
    const platList = PLAT_ORDER.map(p => ({
      name: p,
      views: byPlat[p] || 0,
      share: vCur > 0 ? ((byPlat[p] || 0) / vCur) * 100 : null
    })).sort((a, b) => b.views - a.views);
    const topEds = Object.entries(byEd).map(([name, views]) => ({ name, views })).sort((a, b) => b.views - a.views);
    const topPlat = platList[0] || { name: 'ВК', views: 0, share: null };
    return {
      isWeek: true,
      period: w ? w.sheet : '23–29.11',
      prevPeriod: pw ? pw.sheet : 'пред. нед.',
      pairCount: w && w.items ? w.items.length : 90,
      lflBoth: w && w.items ? w.items.length : 90,
      views: vCur,
      viewsPct: vPct,
      topPlat: topPlat.name,
      topPlatViews: topPlat.views,
      topPlatShare: topPlat.share,
      platList,
      topEds,
      maxViews: byPlat['МАКС'] || 0,
      subs: sumW(w, 'subs'),
      reach: null,
      pubs: sumW(w, 'pubs'),
      streaks: findWeeklyFallStreaks(data.weeks, wi)
    };
  }

  function websitesMetrics(state, data) {
    const isWeek = state && state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const webRoot = data.websites || {};
    const periods = webRoot.periods || {};
    let slice = null;
    let excelSlice = null;
    if (isWeek) {
      const wkObj = (webRoot.byWeek && webRoot.byWeek[selWeek]) || (selWeek === '2026-11-29' ? periods.week : null);
      slice = wkObj && wkObj.wordSlice;
      excelSlice = wkObj && wkObj.excelSlice;
    } else {
      slice = (webRoot.byMonth && webRoot.byMonth[selMonth]) || (selMonth === '2026-11' ? periods.month : null);
      excelSlice = slice;
    }
    const list = (slice && slice.summary15) || [];
    if (!slice || !list.length) {
      return {
        available: false,
        isWeek,
        sliceLabel: isWeek ? 'нед. отчёт не приложен' : 'мес. отчёт не приложен',
        excelLabel: '',
        count: 0,
        viewsSite: null,
        visitsTotal: null,
        visitsSite: null,
        visitsYnao: null,
        engaged: null,
        ynaoPct: null,
        dzenPct: null,
        engPct: null,
        dzenRisks: [],
        highBounce: [],
        lowBounce: null,
        topSite: null,
        topYnao: null,
        regional: [],
        content4: [],
        fastestUra: null,
        slowestUra: null
      };
    }

    let viewsSite = 0, visitsTotal = 0, visitsSite = 0, visitsYnao = 0, engaged = 0;
    for (const it of list) {
      if (isNum(it.viewsSite)) viewsSite += it.viewsSite;
      if (isNum(it.visitsTotal)) visitsTotal += it.visitsTotal;
      if (isNum(it.visitsSite)) visitsSite += it.visitsSite;
      if (isNum(it.visitsYnao)) visitsYnao += it.visitsYnao;
      if (it.quality && isNum(it.quality.engagedVisits)) engaged += it.quality.engagedVisits;
    }
    const ynaoPct = visitsSite > 0 ? (visitsYnao / visitsSite) * 100 : null;
    const dzenPct = visitsTotal > 0 ? ((visitsTotal - visitsSite) / visitsTotal) * 100 : null;
    const engPct = visitsSite > 0 ? (engaged / visitsSite) * 100 : null;

    const dzenRisks = list.filter(x => x.quality && isNum(x.quality.dzenDependencyPct) && x.quality.dzenDependencyPct >= 75)
      .sort((a, b) => b.quality.dzenDependencyPct - a.quality.dzenDependencyPct);
    const highBounce = list.filter(x => isNum(x.bouncePct) && x.bouncePct >= 70)
      .sort((a, b) => b.bouncePct - a.bouncePct);
    const lowBounce = list.filter(x => isNum(x.bouncePct))
      .sort((a, b) => a.bouncePct - b.bouncePct)[0] || null;
    const topSite = list.slice().sort((a, b) => (b.viewsSite || 0) - (a.viewsSite || 0))[0] || null;
    const topYnao = list.slice().filter(x => x.quality && isNum(x.quality.ynaoSharePct))
      .sort((a, b) => b.quality.ynaoSharePct - a.quality.ynaoSharePct)[0] || null;
    const regional = list.filter(x => x.group === 'regional').sort((a, b) => (b.viewsSite || 0) - (a.viewsSite || 0));

    let fastestUra = null;
    let slowestUra = null;
    if (isWeek && excelSlice && excelSlice.blackout) {
      const bo = excelSlice.blackout;
      const rows = bo.responseTimingUra || [];
      const names = { ks: 'КС', sp: 'СП', ym: 'ЯМ', mk: 'МК' };
      const meds = [];
      for (const id of ['ks', 'sp', 'ym', 'mk']) {
        const vals = rows.map(r => r.delaysMin && r.delaysMin[id]).filter(isNum).sort((a, b) => a - b);
        if (vals.length) {
          const mid = Math.floor(vals.length / 2);
          const med = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
          meds.push({ name: names[id], med });
        }
      }
      meds.sort((a, b) => a.med - b.med);
      fastestUra = meds[0] || null;
      slowestUra = meds[meds.length - 1] || null;
    }

    const content4 = (excelSlice && excelSlice.content4) || [];
    return {
      available: true,
      isWeek,
      sliceLabel: isWeek ? ((slice && slice.label) || '16–22.11.2026') + (slice.laggingByWeek ? ' ✱' : '') : ((slice && slice.label) || 'Ноябрь 2026'),
      excelLabel: excelSlice && excelSlice.label ? excelSlice.label : '',
      count: list.length,
      viewsSite,
      visitsTotal,
      visitsSite,
      visitsYnao,
      engaged,
      ynaoPct,
      dzenPct,
      engPct,
      dzenRisks,
      highBounce,
      lowBounce,
      topSite,
      topYnao,
      regional,
      content4,
      fastestUra,
      slowestUra
    };
  }

  function citationMetrics(state, data) {
    const isWeek = state && state.mode === 'week';
    const selMonth = YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const cit = data.citation || {};
    const eff = m => {
      if (!m || !m.latest || !isNum(m.latest.ic)) return { weight: null, kpd: null };
      const lt = m.latest;
      return {
        weight: lt.citations > 0 ? lt.ic / lt.citations : null,
        kpd: lt.articles > 0 ? (lt.ic / lt.articles) * 100 : null
      };
    };

    if (!isWeek) {
      const mObj = (cit.byMonth && cit.byMonth[selMonth]) ||
        (cit.periods && cit.periods.month && cit.periods.month.monthKey === selMonth ? cit.periods.month : null);
      if (!mObj || !Array.isArray(mObj.media) || !mObj.media.length) {
        return { available: false, fullReport: false, isMonth: true, weekLabel: 'нет мес. отчёта', media: [] };
      }
      const media = mObj.media.slice().sort((a, b) => ((b.latest && b.latest.ic) || 0) - ((a.latest && a.latest.ic) || 0));
      const ym = media.find(x => x.id === 'ym') || media[0];
      const sp = media.find(x => x.id === 'sp') || media[1];
      const ks = media.find(x => x.id === 'ks') || media[2];
      return {
        available: true,
        fullReport: true,
        isMonth: true,
        weekLabel: mObj.label || selMonth,
        media,
        ym, sp, ks,
        effYm: eff(ym), effSp: eff(sp), effKs: eff(ks),
        topMatYm: ym && ym.topByIc && ym.topByIc[0] ? ym.topByIc[0] : null,
        topMatSp: sp && sp.topByIc && sp.topByIc[0] ? sp.topByIc[0] : null,
        minKs: false
      };
    }

    const byW = cit.byWeek || {};
    const wkEntry = byW[selWeek] || null;
    const isFull = (wkEntry && wkEntry.fullReport) || (!wkEntry && cit.latestWeek && cit.latestWeek.end === selWeek);

    if (isFull) {
      const media = (cit.media || []).slice().sort((a, b) => ((b.latest && b.latest.ic) || 0) - ((a.latest && a.latest.ic) || 0));
      const ym = media.find(x => x.id === 'ym') || media[0];
      const sp = media.find(x => x.id === 'sp') || media[1];
      const ks = media.find(x => x.id === 'ks') || media[2];
      const minKs = ks && Array.isArray(ks.icSeries) && ks.latest
        ? ks.latest.ic <= Math.min(...ks.icSeries.filter(isNum))
        : false;
      return {
        available: true,
        fullReport: true,
        isMonth: false,
        weekLabel: (cit.latestWeek && cit.latestWeek.label) || '23–29.11.26',
        media, ym, sp, ks,
        effYm: eff(ym), effSp: eff(sp), effKs: eff(ks),
        topMatYm: ym && ym.topByIc && ym.topByIc[0] ? ym.topByIc[0] : null,
        topMatSp: sp && sp.topByIc && sp.topByIc[0] ? sp.topByIc[0] : null,
        minKs
      };
    }

    if (wkEntry && wkEntry.mediaIc) {
      const media = (cit.media || []).map(m => {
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
      }).sort((a, b) => ((b.latest && b.latest.ic) || 0) - ((a.latest && a.latest.ic) || 0));
      const ym = media.find(x => x.id === 'ym') || media[0];
      const sp = media.find(x => x.id === 'sp') || media[1];
      const ks = media.find(x => x.id === 'ks') || media[2];
      return {
        available: true,
        fullReport: false,
        isMonth: false,
        weekLabel: wkEntry.label || selWeek,
        media, ym, sp, ks,
        effYm: eff(ym), effSp: eff(sp), effKs: eff(ks),
        topMatYm: null, topMatSp: null, minKs: false
      };
    }

    return { available: false, fullReport: false, isMonth: false, weekLabel: 'нет нед. отчёта', media: [] };
  }

  function tvMetrics(state, data) {
    const isWeek = state && state.mode === 'week';
    const selMonth = (state && state.params && state.params.get('tvm')) || (YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11');
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const tv = data && data.tv;
    if (!tv) return { available: false, isMonth: !isWeek };

    const rawDailyObj = isWeek ? (tv.byWeek && tv.byWeek[selWeek]) : (tv.byMonth && tv.byMonth[selMonth]);
    const dailyObj = (isWeek && rawDailyObj && !rawDailyObj.complete) ? null : rawDailyObj;
    const evObj = isWeek ? (tv.eventsByWeek && tv.eventsByWeek[selWeek]) : (tv.eventsByMonth && tv.eventsByMonth[selMonth]);
    const dp = tv.dailyPeriod || {};
    const dpEndFull = dp.end ? dp.end.split('-').reverse().join('.') : '30.11.2026';
    const dpEndShort = dpEndFull.slice(0, 5);
    const latestDailyMk = dp.latestMonthKey;
    const latestObj = latestDailyMk ? (tv.byMonth && tv.byMonth[latestDailyMk]) : null;
    const latestShort = latestObj ? (String(latestObj.label || '').split(' ')[0].toLowerCase().slice(0, 4) + '.') : 'нояб.';
    const latestWObj = (dp.latestCompleteWeekEnd && tv.byWeek) ? tv.byWeek[dp.latestCompleteWeekEnd] : null;
    const citySrc = (dailyObj && dailyObj.byCityK) || (evObj && evObj.byCityK) || (isWeek && latestWObj && latestWObj.byCityK) || (latestObj && latestObj.byCityK) || null;
    const citySum = citySrc ? Object.values(citySrc).reduce((s, v) => s + (isNum(v) ? v : 0), 0) : 0;
    const nurPct = (citySrc && citySum > 0) ? ((citySrc.novy_urengoy || 0) / citySum) * 100 : null;
    const sxdPct = (citySrc && citySum > 0) ? ((citySrc.salekhard || 0) / citySum) * 100 : null;

    const periodLbl = dailyObj
      ? (dailyObj.label + (!isWeek && dailyObj.complete === false ? (' (1–' + dailyObj.daysCount + ' дн. ✱)') : ''))
      : (isWeek ? (YMApp.getSelectedWeekLabel ? YMApp.getSelectedWeekLabel() : selWeek) : selMonth);

    return {
      available: true,
      isMonth: !isWeek,
      dailyAvailable: !!dailyObj,
      periodLabel: periodLbl,
      reachSumK: dailyObj ? dailyObj.reachSumK : null,
      reachDeltaPct: dailyObj ? dailyObj.reachDeltaPct : null,
      avgDailyK: dailyObj ? dailyObj.avgDailyK : null,
      weekendBoostPct: dailyObj ? dailyObj.weekendBoostPct : null,
      eventsCount: evObj ? evObj.count : 0,
      eventsReachK: evObj ? evObj.reachSumK : null,
      latestObj,
      latestShort,
      latestWObj,
      dpEndFull,
      dpEndShort,
      quarters: tv.quarters || {},
      nurPct,
      sxdPct,
      otrNote: tv.otrComparisons && tv.otrComparisons[0]
        ? ('повторы ОТР дают +' + tv.otrComparisons[0].upliftPct + '% к премьере «Ягеля в кляре»')
        : ''
    };
  }

  function buildDetailSections(tab, soc, web, cit, tv) {
    const f = YMApp.fmt;
    const secSocial =
      '<div class="brief-detail-sec">' +
        '<h4>1. Соцсети и мессенджеры (' + soc.pairCount + ' площадок)</h4>' +
        '<p>Итог периода (' + f.esc(soc.period) + '): <b>' + f.exactNum(soc.views) + '</b> просмотров (<b class="' + f.deltaCls(soc.viewsPct) + '">' + f.deltaPct(soc.viewsPct, 1) + '</b> ' + (soc.isWeek ? 'WoW' : 'LFL по ' + soc.lflBoth + ' парам') + ' к ' + f.esc(soc.prevPeriod) + ').</p>' +
        '<p>Распределение по сетям: ' + soc.platList.map(p => '<b>' + f.esc(p.name) + '</b> — ' + f.shortNum(p.views) + ' (' + f.pct(p.share, 1) + ')').join('; ') + '.</p>' +
        '<p>Топ-3 редакции по просмотрам: ' + soc.topEds.slice(0, 3).map((e, i) => (i + 1) + '. <b>' + f.esc(e.name) + '</b> (' + f.shortNum(e.views) + ')').join(', ') + '.</p>' +
        (soc.streaks.length
          ? '<p>Серии снижения (≥' + (soc.isWeek ? '4 нед.' : '3 мес.') + ' подряд): ' + soc.streaks.slice(0, 3).map(s => '<b>' + f.esc(s.editorial) + ' (' + f.esc(s.platform) + ')</b> — ' + s.streak + ' ' + f.esc(s.unit || 'периодов')).join('; ') + '.</p>'
          : '') +
      '</div>';

    const secWeb = web.available
      ? '<div class="brief-detail-sec">' +
          '<h4>2. Сайты и качество веб-трафика (' + web.count + ' СМИ)</h4>' +
          '<p>Срез ' + f.esc(web.sliceLabel) + ': <b>' + f.exactNum(web.viewsSite) + '</b> просмотров сайтов, <b>' + f.exactNum(web.visitsSite) + '</b> визитов на сайты и <b>' + f.exactNum(web.visitsTotal) + '</b> визитов с учётом Дзена.</p>' +
          '<p>Производные метрики качества: <b>Доля ЯНАО ' + f.pct(web.ynaoPct, 1) + '</b> (' + f.exactNum(web.visitsYnao) + ' виз.), <b>Зависимость от Дзена ' + f.pct(web.dzenPct, 1) + '</b>, <b>Вовлечённые визиты ' + f.exactNum(web.engaged) + '</b> (' + f.pct(web.engPct, 1) + ' без мгновенных отказов).</p>' +
          '<p>Флагманы: ' + web.regional.map(r => '<b>' + f.esc(r.name) + '</b> (' + f.shortNum(r.viewsSite) + ' просм., ЯНАО ' + f.pct(r.quality && r.quality.ynaoSharePct, 1) + ', отк. ' + f.pct(r.bouncePct, 1) + ')').join('; ') + '.</p>' +
          (web.dzenRisks.length
            ? '<p>Критическая зависимость от ленты Дзен (≥75%): ' + web.dzenRisks.map(x => '<b>' + f.esc(x.name) + '</b> (' + f.pct(x.quality.dzenDependencyPct, 1) + ')').join(', ') + '.</p>'
            : '') +
          (web.fastestUra && web.slowestUra
            ? '<p>Оперативность в блэкаут Салехарда (Excel ' + f.esc(web.excelLabel) + ' ✱): быстрее всех к «Ура.ру» отработал <b>' + f.esc(web.fastestUra.name) + '</b> (медиана ' + f.dec(web.fastestUra.med, 0) + ' мин), медленнее — <b>' + f.esc(web.slowestUra.name) + '</b> (' + f.dec(web.slowestUra.med, 0) + ' мин).</p>'
            : '') +
        '</div>'
      : '<div class="brief-detail-sec">' +
          '<h4>2. Сайты и качество веб-трафика</h4>' +
          '<p>За выбранный период (' + f.esc(soc.period) + ') отчёт по сайтам не приложен.</p>' +
        '</div>';

    const fmtCitMediaPart = m => {
      if (!m || !m.latest) return '';
      const lt = m.latest;
      const bits = [];
      if (isNum(lt.icDeltaPct)) bits.push(f.deltaPct(lt.icDeltaPct, 1));
      if (cit.fullReport && isNum(lt.citations) && isNum(lt.articles)) {
        bits.push(f.exactNum(lt.citations) + ' цит. / ' + f.exactNum(lt.articles) + ' мат.');
      }
      return '<b>' + f.esc(m.name) + '</b> ИЦ ' + f.dec(lt.ic, 3) + (bits.length ? ' (' + bits.join(', ') + ')' : '');
    };

    const secCit = cit.available
      ? '<div class="brief-detail-sec">' +
          '<h4>3. Цитируемость СМИ (Медиалогия · ' + (cit.isMonth ? '' : '✱ ') + f.esc(cit.weekLabel) + ')</h4>' +
          '<p>' + (cit.isMonth ? 'Срез 3 окружных СМИ (ИЦ СМИ не суммируются): ' : 'Срез 3 окружных СМИ (недельные ИЦ не суммируются): ') +
            [cit.ym, cit.sp, cit.ks].filter(Boolean).map(fmtCitMediaPart).join('; ') + '.' +
          '</p>' +
          (cit.fullReport
            ? '<p>Удельная эффективность: у <b>Север-Пресса</b> выше и вес 1 цитаты (<b>' + f.dec(cit.effSp.weight, 4) + '</b> против <b>' + f.dec(cit.effYm.weight, 4) + '</b> у ЯМ и <b>' + f.dec(cit.effKs.weight, 4) + '</b> у КС), и КПД на 100 публикаций (<b>' + f.dec(cit.effSp.kpd, 2) + '</b> против <b>' + f.dec(cit.effYm.kpd, 2) + '</b> у ЯМ и <b>' + f.dec(cit.effKs.kpd, 2) + '</b> у КС).</p>'
            : '') +
          (cit.topMatSp || cit.topMatYm
            ? '<p>Лучшие материалы ' + (cit.isMonth ? 'месяца' : 'недели') + ' по ИЦ: ' +
                (cit.topMatSp ? 'СП — «' + f.esc(cit.topMatSp.title) + '» (ИЦ ' + f.dec(cit.topMatSp.ic, 3) + ')' : '') +
                (cit.topMatYm ? '; ЯМ — «' + f.esc(cit.topMatYm.title) + '» (ИЦ ' + f.dec(cit.topMatYm.ic, 3) + ')' : '') + '.</p>'
            : '') +
        '</div>'
      : '<div class="brief-detail-sec">' +
          '<h4>3. Цитируемость СМИ (Медиалогия)</h4>' +
          '<p>' + (cit.isMonth ? 'За выбранный месяц месячный отчёт по цитируемости не приложен (доступны недельные отчёты в режиме «Неделя»).' : 'За выбранную неделю отчёт Медиалогии не приложен.') + '</p>' +
        '</div>';

    const secTv = (tv && tv.available)
      ? '<div class="brief-detail-sec">' +
          '<h4>4. Телевидение (АО «Медиа Хилс», 4+, ≥20 сек.)</h4>' +
          (tv.dailyAvailable
            ? '<p>Срез ' + f.esc(tv.periodLabel) + ': сумма суточных охватов KPI <b>' + f.dec(tv.reachSumK, 1) + ' тыс. чел.</b> (' + (isNum(tv.reachDeltaPct) ? f.deltaPct(tv.reachDeltaPct, 1) + ', ' : '') + 'ср./день ' + f.dec(tv.avgDailyK, 1) + ' тыс.' + (isNum(tv.weekendBoostPct) ? ', выходные ' + f.deltaPct(tv.weekendBoostPct, 1) : '') + ').</p>'
            : '<p>Посуточный срез за ' + f.esc(tv.periodLabel) + ' ещё не поступил (последний полный месяц: ' + (tv.latestObj ? (f.esc(tv.latestObj.label) + ' — <b>' + f.dec(tv.latestObj.reachSumK, 1) + ' тыс. чел.</b>') : 'н/д') + ').</p>') +
          (tv.eventsCount > 0
            ? '<p>Спецтрансляции за период: <b>' + tv.eventsCount + '</b> эфиров на сумму <b>' + f.dec(tv.eventsReachK, 1) + ' тыс. чел.</b></p>'
            : '') +
          (isNum(tv.nurPct) && isNum(tv.sxdPct)
            ? '<p>География ЯНАО: Новый Уренгой (<b>' + f.pct(tv.nurPct, 1) + '</b>) + Салехард (<b>' + f.pct(tv.sxdPct, 1) + '</b>) формируют <b>' + f.pct(tv.nurPct + tv.sxdPct, 1) + '</b> охвата; ' + f.esc(tv.otrNote) + '.</p>'
            : '') +
        '</div>'
      : '';

    const secGov =
      '<div class="brief-detail-sec">' +
        '<h4>5. Управленческие акценты и ограничения</h4>' +
        '<p>Разнородные метрики (просмотры соцсетей, визиты сайтов, ИЦ Медиалогии, суточный охват ТВ) показаны раздельно и не суммируются, а месячные и недельные отчёты не смешиваются.' +
          (web.available ? ' Дисбаланс по сайтам: высокие общие визиты (КС, Муравленко) формируются в основном вне ЯНАО и через Дзен, тогда как соцсети удерживают стабильный окружной охват.' : '') +
        '</p>' +
      '</div>';

    if (tab === 'social') return secSocial + secGov;
    if (tab === 'websites') return secWeb + secGov;
    if (tab === 'citation') return secCit + secGov;
    if (tab === 'tv') return secTv + secGov;
    return secSocial + secWeb + secCit + secTv + secGov;
  }

  function generate(state, data) {
    const f = YMApp.fmt;
    const tab = (state && state.tab) || 'overview';
    const isWeek = state && state.mode === 'week';

    const soc = socialMetrics(state, data);
    const web = websitesMetrics(state, data);
    const cit = citationMetrics(state, data);
    const tv = tvMetrics(state, data);

    const risks = [];
    if (soc.streaks.length) {
      const s0 = soc.streaks[0];
      risks.push('Соцсети: ' + s0.editorial + ' (' + s0.platform + ') снижается ' + s0.streak + ' ' + (s0.unit || 'периодов') + ' подряд.');
    }
    if (web.available && web.dzenRisks.length) {
      risks.push('Сайты: высокая зависимость от Дзена у ' + web.dzenRisks.map(x => x.name + ' (' + f.pct(x.quality.dzenDependencyPct, 1) + ')').join(', ') + '.');
    }
    if (web.available && web.highBounce.length) {
      const hb = web.highBounce[0];
      risks.push('Сайты: аномальные отказы на ' + hb.name + ' — ' + f.pct(hb.bouncePct, 1) + (web.lowBounce ? ' (у ' + web.lowBounce.name + ' ' + f.pct(web.lowBounce.bouncePct, 2) + ')' : '') + '.');
    }
    if (cit.available && cit.minKs && cit.ks && cit.ks.latest) {
      risks.push('Цитируемость: Красный Север на минимуме ноября — ИЦ ' + f.dec(cit.ks.latest.ic, 3) + ' (' + f.deltaPct(cit.ks.latest.icDeltaPct, 1) + ' WoW).');
    } else if (cit.available && cit.isMonth && cit.ks && cit.ks.latest && cit.effKs && isNum(cit.effKs.kpd) && cit.effKs.kpd < 0.25 && cit.effSp && isNum(cit.effSp.kpd)) {
      risks.push('Цитируемость: низкая отдача у Красного Севера — ИЦ ' + f.dec(cit.ks.latest.ic, 3) + ' на ' + f.exactNum(cit.ks.latest.articles) + ' мат. (КПД ' + f.dec(cit.effKs.kpd, 2) + ' против ' + f.dec(cit.effSp.kpd, 2) + ' у СП).');
    }
    if (tv.available && !tv.dailyAvailable) {
      risks.push('Телевидение: посуточный срез АО «Медиа Хилс» за ' + tv.periodLabel + ' ожидается от эфирной службы (доступно по ' + tv.dpEndFull + ').');
    }

    const detailedHtml = buildDetailSections(tab, soc, web, cit, tv);

    if (tab === 'social') {
      const thirdPart = soc.isWeek
        ? (isNum(soc.pubs) ? ', выпуск <b>' + f.exactNum(soc.pubs) + '</b> постов.' : '.')
        : (isNum(soc.reach) ? ', охваты (ВК+ОК): <b>' + f.shortNum(soc.reach) + '</b>.' : '.');
      return {
        title: 'Сводка: Соцсети',
        periodBadge: soc.period + ' · ' + soc.pairCount + ' пл.',
        bullets: [
          'Всего <b>' + f.shortNum(soc.views) + '</b> просмотров (<b>' + f.deltaPct(soc.viewsPct, 1) + '</b> ' + (soc.isWeek ? 'WoW' : 'LFL') + ').',
          'Лидер среди сетей — <b>' + f.esc(soc.topPlat) + '</b> (' + f.pct(soc.topPlatShare, 1) + '), МАКС даёт <b>' + f.shortNum(soc.maxViews) + '</b> просм.',
          'Подписчики: <b>' + f.shortNum(soc.subs) + '</b>' + thirdPart
        ],
        risks: risks.filter(r => r.startsWith('Соцсети')),
        detailedHtml
      };
    }

    if (tab === 'websites') {
      if (!web.available) {
        return {
          title: 'Сводка: Сайты',
          periodBadge: web.sliceLabel,
          bullets: ['За выбранный период отчёт по сайтам не приложен.'],
          risks: [],
          detailedHtml
        };
      }
      return {
        title: 'Сводка: Сайты',
        periodBadge: web.sliceLabel,
        bullets: [
          '<b>' + web.count + ' СМИ:</b> ' + f.shortNum(web.viewsSite) + ' просм. сайта и ' + f.shortNum(web.visitsTotal) + ' виз. (сайт+Дзен).',
          '<b>Качество трафика:</b> ЯНАО <b>' + f.pct(web.ynaoPct, 1) + '</b>, Дзен <b>' + f.pct(web.dzenPct, 1) + '</b>, вовлеч. <b>' + f.shortNum(web.engaged) + '</b>.',
          (web.topYnao ? 'Макс. доля ЯНАО — <b>' + f.esc(web.topYnao.name) + '</b> (' + f.pct(web.topYnao.quality.ynaoSharePct, 1) + ').' : '')
        ].filter(Boolean),
        risks: risks.filter(r => r.startsWith('Сайты')),
        detailedHtml
      };
    }

    if (tab === 'citation') {
      if (!cit.available) {
        return {
          title: 'Сводка: Цитируемость',
          periodBadge: cit.isMonth ? 'нет мес. отчёта' : 'нет нед. отчёта',
          bullets: [cit.isMonth ? 'За выбранный месяц месячный отчёт по цитируемости не приложен.' : 'За выбранную неделю отчёт Медиалогии не приложен.'],
          risks: [],
          detailedHtml
        };
      }
      const ymLt = (cit.ym && cit.ym.latest) || {};
      const ymTail = isNum(ymLt.icDeltaPct)
        ? ' (<span class="' + f.deltaCls(ymLt.icDeltaPct) + '">' + f.deltaPct(ymLt.icDeltaPct, 1) + '</span>' + (isWeek ? ' WoW' : ' MoM') + ')'
        : (cit.fullReport ? ' (' + f.exactNum(ymLt.citations) + ' цит. на ' + f.exactNum(ymLt.articles) + ' мат.)' : '');
      return {
        title: 'Сводка: Цитируемость',
        periodBadge: (cit.isMonth ? '' : '✱ ') + cit.weekLabel,
        bullets: [
          'Лидер — <b>' + f.esc(cit.ym ? cit.ym.name : 'Ямал-Медиа') + '</b> с ИЦ <b>' + f.dec(ymLt.ic, 2) + '</b>' + ymTail + '.',
          (cit.fullReport ? 'Выше КПД у <b>Север-Пресса</b>: <b>' + f.dec(cit.effSp.kpd, 2) + '</b> ИЦ/100 мат. (у ЯМ ' + f.dec(cit.effYm.kpd, 2) + ').' : 'Срез по листу «Динамика» (без детализации цитат и материалов).'),
          (cit.topMatYm ? 'Топ ЯМ: «' + f.esc(cit.topMatYm.title) + '» (ИЦ ' + f.dec(cit.topMatYm.ic, 3) + ').' : '')
        ].filter(Boolean),
        risks: risks.filter(r => r.startsWith('Цитируемость')),
        detailedHtml
      };
    }

    if (tab === 'tv') {
      if (!tv.available) {
        return { title: 'Сводка: Телевидение', periodBadge: 'нет данных', bullets: ['Данные телесмотрения не загружены.'], risks: [], detailedHtml };
      }
      const q3 = tv.quarters && tv.quarters.Q3;
      return {
        title: 'Сводка: Телевидение',
        periodBadge: tv.periodLabel + ' · АО «Медиа Хилс»',
        bullets: [
          tv.dailyAvailable
            ? ('Сумма суточных охватов KPI: <b>' + f.dec(tv.reachSumK, 1) + ' тыс. чел.</b> (ср./день <b>' + f.dec(tv.avgDailyK, 1) + ' тыс.</b>).')
            : ('Посуточный срез по ' + tv.dpEndShort + ' (' + tv.latestShort + ': <b>' + (tv.latestObj ? f.dec(tv.latestObj.reachSumK, 1) : 'н/д') + ' тыс.</b>' + (tv.latestWObj ? ('; нед. ' + String(tv.latestWObj.label || '').replace(/\.20\d{2}$/, '') + ': <b>' + f.dec(tv.latestWObj.reachSumK, 1) + ' тыс.</b>') : (q3 ? ('; III кв.: <b>' + f.dec(q3.reachSumK, 1) + ' тыс.</b>') : '')) + ').'),
          tv.eventsCount > 0
            ? ('Спецтрансляции периода: <b>' + tv.eventsCount + '</b> эфиров на сумму <b>' + f.dec(tv.eventsReachK, 1) + ' тыс. чел.</b>')
            : 'Спецтрансляций в выбранном периоде нет.',
          isNum(tv.nurPct) && isNum(tv.sxdPct)
            ? ('НУР и Салехард дают <b>' + f.pct(tv.nurPct + tv.sxdPct, 1) + '</b> аудитории 4+; ' + f.esc(tv.otrNote) + '.')
            : f.esc(tv.otrNote)
        ].filter(Boolean),
        risks: risks.filter(r => r.startsWith('Телевидение')),
        detailedHtml
      };
    }

    const webBullet = web.available
      ? ('<b>Сайты (' + web.count + ' СМИ' + (web.isWeek && web.sliceLabel.includes('✱') ? ' ✱' : '') + '):</b> ' + f.shortNum(web.viewsSite) + ' просм., но доля ЯНАО <b>' + f.pct(web.ynaoPct, 1) + '</b> при Дзене <b>' + f.pct(web.dzenPct, 1) + '</b>.')
      : ('<b>Сайты:</b> за ' + f.esc(soc.period) + ' отчёт не приложен.');

    const ymOvDelta = cit.ym && cit.ym.latest && isNum(cit.ym.latest.icDeltaPct) ? ' (' + f.deltaPct(cit.ym.latest.icDeltaPct, 1) + ')' : '';
    const spOvKpd = (cit.isMonth && cit.effSp && isNum(cit.effSp.kpd)) ? ' (КПД лидера СП <b>' + f.dec(cit.effSp.kpd, 2) + '</b> ИЦ/100 мат.)' : '';
    const citBullet = cit.available
      ? ('<b>Цитируемость (' + (cit.isMonth ? '' : '✱ ') + f.esc(cit.weekLabel) + '):</b> ЯМ <b>' + f.dec(cit.ym ? cit.ym.latest.ic : null, 2) + '</b>' + ymOvDelta + ', СП <b>' + f.dec(cit.sp ? cit.sp.latest.ic : null, 2) + '</b>, КС <b>' + f.dec(cit.ks ? cit.ks.latest.ic : null, 2) + '</b>' + spOvKpd + '.')
      : ('<b>Цитируемость:</b> ' + (cit.isMonth ? 'месячный отчёт не приложен (недельные данные — в режиме «Неделя»).' : 'за выбранную неделю отчёт не приложен.'));

    const tvBullet = tv.dailyAvailable
      ? ('<b>Телевидение (' + f.esc(tv.periodLabel) + '):</b> охват KPI <b>' + f.dec(tv.reachSumK, 1) + ' тыс.</b> (ср./день ' + f.dec(tv.avgDailyK, 1) + ' тыс.' + (tv.eventsCount ? ', трансляции ' + f.dec(tv.eventsReachK, 1) + ' тыс.' : '') + ').')
      : ('<b>Телевидение:</b> ' + (tv.eventsCount > 0 ? ('<b>' + tv.eventsCount + '</b> эфиров на <b>' + f.dec(tv.eventsReachK, 1) + ' тыс.</b>; ') : '') + 'посуточный KPI ожидается (по ' + tv.dpEndShort + '; ' + tv.latestShort + ': ' + (tv.latestObj ? f.dec(tv.latestObj.reachSumK, 1) + ' тыс.' : 'н/д') + ').');

    return {
      title: 'Сводка по холдингу',
      periodBadge: isWeek ? ('Неделя · ' + soc.period) : ('Месяц · ' + soc.period),
      bullets: [
        '<b>Соцсети (' + soc.pairCount + ' пл.):</b> ' + f.shortNum(soc.views) + ' просм. (<span class="' + f.deltaCls(soc.viewsPct) + '">' + f.deltaPct(soc.viewsPct, 1) + '</span>), лидер ' + f.esc(soc.topPlat) + ' (' + f.pct(soc.topPlatShare, 1) + ').',
        webBullet,
        citBullet,
        tvBullet
      ],
      risks: risks.slice(0, 3),
      detailedHtml
    };
  }

  function mountWidget() {
    if (mounted) return;
    mounted = true;

    const headerBtn = document.getElementById('briefHeaderBtn');
    if (headerBtn) {
      headerBtn.setAttribute('aria-expanded', 'false');
      headerBtn.addEventListener('click', () => togglePanel());
    }

    const panel = document.createElement('aside');
    panel.id = 'briefPanel';
    panel.className = 'brief-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Автоматическая сводка экрана');
    document.body.appendChild(panel);
  }

  function renderPanel() {
    const panel = document.getElementById('briefPanel');
    const headerBtn = document.getElementById('briefHeaderBtn');
    if (!panel) return;
    if (headerBtn) headerBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    panel.classList.toggle('is-open', isOpen);
    panel.classList.toggle('is-detailed', isOpen && isDetailed);
    if (!isOpen || !lastState || !lastData) return;

    const f = YMApp.fmt;
    const b = generate(lastState, lastData);
    const bulletsHtml = b.bullets.map(t => '<li>' + t + '</li>').join('');
    const risksHtml = b.risks.length
      ? b.risks.map(r => '<div class="brief-risk-item">' + f.esc(r) + '</div>').join('')
      : '<div class="brief-risk-item" style="border-left-color:var(--good)">Критических сигналов по текущим правилам не выявлено.</div>';

    panel.innerHTML =
      '<div class="brief-head">' +
        '<div class="brief-head-title">' +
          '<strong>' + f.esc(b.title) + '</strong>' +
          '<span>' + f.esc(b.periodBadge) + ' · автогенерация из данных</span>' +
        '</div>' +
        '<button type="button" class="dh-close" id="briefCloseBtn" aria-label="Закрыть сводку">×</button>' +
      '</div>' +
      '<div class="brief-body">' +
        '<div class="brief-sec-lbl">Краткая сводка</div>' +
        '<ul class="brief-list">' + bulletsHtml + '</ul>' +
        '<div class="brief-sec-lbl">Сигналы внимания</div>' +
        '<div class="brief-risks">' + risksHtml + '</div>' +
        (isDetailed ? '<div class="brief-detail-box">' + b.detailedHtml + '</div>' : '') +
      '</div>' +
      '<div class="brief-foot">' +
        '<span class="brief-foot-note">Обновляется автоматически</span>' +
        '<button type="button" class="btn-primary" id="briefMoreBtn" style="padding:5px 12px;font-size:12px">' + (isDetailed ? 'Свернуть подробности ▴' : 'Показать подробнее ▾') + '</button>' +
      '</div>';

    const closeBtn = document.getElementById('briefCloseBtn');
    const moreBtn = document.getElementById('briefMoreBtn');
    if (closeBtn) closeBtn.addEventListener('click', () => togglePanel(false));
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        isDetailed = !isDetailed;
        renderPanel();
      });
    }
  }

  function togglePanel(forceOpen) {
    mountWidget();
    isOpen = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;
    renderPanel();
  }

  function update(state, data) {
    lastState = state;
    lastData = data;
    mountWidget();
    if (isOpen) renderPanel();
  }

  window.YMBrief = {
    generate,
    update,
    togglePanel
  };
})();
