/* Tab 5 «Телевидение» — АО «Медиа Хилс»: суточный охват KPI, 6 городов, прайм-тайм, врезки ОТР и трансляции */
(function () {
  'use strict';

  const CITY_STYLE = {
    novy_urengoy: { name: 'Новый Уренгой', color: '#0f766e' },
    salekhard: { name: 'Салехард', color: 'var(--accent)' },
    other: { name: 'Др. нас. пункты', color: 'var(--s-max)' },
    noyabrsk: { name: 'Ноябрьск', color: 'var(--s-ok)' },
    nadym: { name: 'Надым', color: 'var(--s-tg)' },
    muravlenko: { name: 'Муравленко', color: '#64748b' }
  };

  const CAT_LABELS = {
    superliga: 'Волейбол · Суперлига/Кубок',
    snow: 'Волейбол на снегу',
    beach: 'Пляжный волейбол',
    concert: 'Концерт / спецэфир',
    futsal: 'Футзал · Кубок Лиги'
  };

  const SHORT_MON = {
    '01': 'Янв', '02': 'Фев', '03': 'Мар', '04': 'Апр', '05': 'Май', '06': 'Июн',
    '07': 'Июл', '08': 'Авг', '09': 'Сен', '10': 'Окт', '11': 'Ноя', '12': 'Дек'
  };

  let containerEl = null;
  let rootEl = null;
  let lastState = null;
  let lastData = null;

  let localTvMonth = null; // overrides month when browsing Jan–Jun inside TV tab
  let trendView = 'daily'; // 'daily' | 'months' | 'quarters'
  let citySrcMode = 'period'; // 'period' | 'volleyAll'
  let eventFilter = 'all'; // 'all' | 'nov' | 'superliga' | 'snowbeach' | 'concert' | 'futsal' | 'programs'

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function fmtDateRu(iso) {
    if (!iso || typeof iso !== 'string') return 'н/д';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? (m[3] + '.' + m[2] + '.' + m[1]) : iso;
  }

  function getActiveTvMonth(tv, state) {
    const p = (state && state.params) || new URLSearchParams();
    const pTvm = p.get('tvm');
    if (pTvm && /^\d{4}-\d{2}$/.test(pTvm)) return pTvm;
    if (localTvMonth) return localTvMonth;
    return YMApp.getSelectedMonth ? YMApp.getSelectedMonth() : '2026-11';
  }

  const GEN_SHORT_MON = {
    '01': 'янв.', '02': 'февр.', '03': 'мар.', '04': 'апр.', '05': 'мая', '06': 'июн.',
    '07': 'июл.', '08': 'авг.', '09': 'сент.', '10': 'окт.', '11': 'нояб.', '12': 'дек.'
  };
  const NOM_SHORT_MON = {
    '01': 'янв.', '02': 'февр.', '03': 'март', '04': 'апр.', '05': 'май', '06': 'июнь',
    '07': 'июль', '08': 'авг.', '09': 'сент.', '10': 'окт.', '11': 'нояб.', '12': 'дек.'
  };
  const NOM_FULL_MON = {
    '01': 'январь', '02': 'февраль', '03': 'март', '04': 'апрель', '05': 'май', '06': 'июнь',
    '07': 'июль', '08': 'август', '09': 'сентябрь', '10': 'октябрь', '11': 'ноябрь', '12': 'декабрь'
  };

  function formatPartialMonthSuffix(mObj, mk) {
    if (!mObj || mObj.complete !== false) return '';
    const mm = (mk || mObj.monthKey || '').slice(5);
    const gShort = GEN_SHORT_MON[mm] || mm;
    return ' (1–' + mObj.daysCount + ' ' + gShort + ' ✱)';
  }

  function formatQuarterRangeShort(tv, q) {
    const mks = (q && q.months) || [];
    if (!mks.length) return 'неполн.';
    const byM = (tv && tv.byMonth) || {};
    const firstMm = mks[0].slice(5);
    const lastMk = mks[mks.length - 1];
    const lastMm = lastMk.slice(5);
    const lastObj = byM[lastMk];
    const startLbl = NOM_SHORT_MON[firstMm] || firstMm;
    if (lastObj && lastObj.complete === false) {
      const endLbl = lastObj.daysCount + ' ' + (GEN_SHORT_MON[lastMm] || lastMm);
      return mks.length === 1 ? ('1–' + endLbl) : (startLbl + '–' + endLbl);
    }
    if (mks.length === 1) return startLbl;
    return startLbl + '–' + (NOM_SHORT_MON[lastMm] || lastMm);
  }

  function formatQuarterRangeFull(tv, q) {
    const mks = (q && q.months) || [];
    if (!mks.length) return 'неполный период';
    const byM = (tv && tv.byMonth) || {};
    const lastMk = mks[mks.length - 1];
    const lastObj = byM[lastMk];
    if (lastObj && lastObj.complete === false) {
      const fullParts = mks.slice(0, -1).map(mk => NOM_FULL_MON[mk.slice(5)] || mk);
      const partStr = '1–' + lastObj.daysCount + ' ' + (GEN_SHORT_MON[lastMk.slice(5)] || lastMk);
      return fullParts.length ? (fullParts.join(', ') + ' и ' + partStr) : partStr;
    }
    return mks.map(mk => NOM_FULL_MON[mk.slice(5)] || mk).join('–');
  }

  function buildMonthOptions(tv) {
    const byM = (tv && tv.byMonth) || {};
    const ebM = (tv && tv.eventsByMonth) || {};
    const keys = Array.from(new Set([...Object.keys(byM), ...Object.keys(ebM), '2026-11'])).sort().reverse();
    const nom = [
      '', 'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
      'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
    ];
    return keys.map(k => {
      const [y, m] = k.split('-').map(Number);
      const lbl = (byM[k] && byM[k].label) || ((nom[m] || k) + ' ' + y);
      const suffix = byM[k] ? formatPartialMonthSuffix(byM[k], k) : ' (только эфиры)';
      return { key: k, label: lbl + suffix };
    });
  }

  function buildDailyChartSvg(days, eventsByDate, titleLabel) {
    const f = YMApp.fmt;
    if (!days || !days.length) return '';

    const W = 740;
    const H = 205;
    const padL = 44;
    const padR = 12;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxV = Math.max(10, ...days.map(d => isNum(d.totalK) ? d.totalK : 0));
    const step = maxV > 45 ? 20 : 10;
    const yMax = Math.max(step * 2, Math.ceil((maxV * 1.12) / step) * step);
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    let grid = '';
    for (let v = 0; v <= yMax; v += step) {
      const y = yAt(v).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (v > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + v + '</text>';
    }

    const n = days.length;
    const gap = n > 20 ? 3 : 7;
    const barW = Math.max(6, (plotW - gap * (n - 1)) / n);
    const stepLbl = n > 20 ? 5 : (n > 10 ? 2 : 1);

    const bars = days.map((d, idx) => {
      const x = padL + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const y = yAt(d.totalK);
      const h = Math.max(2, padT + plotH - y);
      const evs = eventsByDate[d.date] || [];
      const fillCol = evs.length ? 'var(--s-ok)' : (d.isWeekend ? 'var(--accent)' : '#0f766e');
      const dayNum = d.date.slice(8, 10);
      const xLbl = (idx === 0 || idx === n - 1 || idx % stepLbl === 0)
        ? '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle" font-size="9.5" fill="var(--muted)">' + dayNum + '</text>'
        : '';
      const tip = '<b>' + fmtDateRu(d.date) + ' (' + f.esc(d.dow) + ')</b><br>' +
        'Охват: <b>' + f.dec(d.totalK, 3) + ' тыс. чел.</b>' +
        (d.byCityK ? ('<br>НУР: ' + f.dec(d.byCityK.novy_urengoy, 2) + ' · СХД: ' + f.dec(d.byCityK.salekhard, 2) + ' тыс.') : '') +
        (evs.length ? ('<br>Эфиры: ' + evs.map(e => f.esc(e.title.slice(0, 38)) + ' (' + f.dec(e.reachK, 1) + ' т.)').join('; ')) : '');
      const marker = evs.length
        ? '<circle cx="' + cx + '" cy="' + Math.max(8, y - 6).toFixed(1) + '" r="3" fill="var(--s-ok)"/>'
        : '';
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2.5" fill="' + fillCol + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' + marker + xLbl;
    }).join('');

    return '<svg class="tv-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Посуточный охват: ' + f.esc(titleLabel) + '">' +
      grid + bars +
    '</svg>';
  }

  function buildEventsMiniChartSvg(events, titleLabel) {
    const f = YMApp.fmt;
    if (!events || !events.length) return '<div class="na" style="padding:28px 8px;text-align:center">Трансляции не найдены</div>';

    const W = 740;
    const H = 205;
    const padL = 44;
    const padR = 14;
    const padT = 22;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxV = Math.max(5, ...events.map(e => isNum(e.reachK) ? e.reachK : 0));
    const step = maxV > 20 ? 10 : 5;
    const yMax = Math.max(step * 2, Math.ceil((maxV * 1.18) / step) * step);
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    let grid = '';
    for (let v = 0; v <= yMax; v += step) {
      const y = yAt(v).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (v > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + v + '</text>';
    }

    const n = events.length;
    const gap = 14;
    const barW = Math.min(62, Math.max(20, (plotW - gap * (n - 1)) / n));
    const usedW = n * barW + (n - 1) * gap;
    const startX = padL + Math.max(0, (plotW - usedW) / 2);

    const bars = events.map((ev, idx) => {
      const x = startX + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const y = yAt(ev.reachK);
      const h = Math.max(3, padT + plotH - y);
      const col = ev.category === 'snow' ? '#0f766e' : 'var(--accent)';
      const ddmm = ev.date.slice(8, 10) + '.' + ev.date.slice(5, 7);
      const tip = f.esc(ev.title) + '<br>' + fmtDateRu(ev.date) + ' · ' + f.esc(ev.timeSlot || '') + '<br>Охват: <b>' + f.dec(ev.reachK, 3) + ' тыс. чел.</b> · клик для городов';
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3.5" fill="' + col + '" data-tv-ev="' + f.esc(ev.id) + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
        '<text x="' + cx + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="' + col + '">' + f.dec(ev.reachK, 1) + '</text>' +
        '<text x="' + cx + '" y="' + (H - 7) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + ddmm + '</text>';
    }).join('');

    return '<svg class="tv-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Эфиры: ' + f.esc(titleLabel) + '">' +
      grid + bars +
    '</svg>';
  }

  function buildMonthsBarSvg(tv, activeMk) {
    const f = YMApp.fmt;
    const byM = (tv && tv.byMonth) || {};
    const keys = Array.from(new Set([...Object.keys(byM), '2026-11'])).sort();
    if (!keys.length) return '';

    const W = 740;
    const H = 205;
    const padL = 48;
    const padR = 14;
    const padT = 22;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxV = Math.max(200, ...keys.map(k => (byM[k] && isNum(byM[k].reachSumK)) ? byM[k].reachSumK : 0));
    const yMax = Math.ceil((maxV * 1.15) / 200) * 200;
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const grid = [0, 0.25, 0.5, 0.75, 1].map(frac => {
      const v = Math.round(yMax * frac);
      const y = yAt(v).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (frac > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + v + '</text>';
    }).join('');

    const n = keys.length;
    const gap = 10;
    const barW = Math.max(20, (plotW - gap * (n - 1)) / n);

    const bars = keys.map((mk, idx) => {
      const mObj = byM[mk];
      const mm = mk.split('-')[1] || '';
      const isPartial = !!(mObj && mObj.complete === false);
      const shortLbl = (SHORT_MON[mm] || mk) + (isPartial ? '✱' : '');
      const x = padL + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const isAct = mk === activeMk;
      const xLbl = '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" font-weight="' + (isAct ? '800' : '600') + '" fill="' + (isAct ? 'var(--ink)' : (isPartial ? 'var(--neg)' : 'var(--muted)')) + '">' + shortLbl + '</text>';

      if (mObj && isNum(mObj.reachSumK)) {
        const y = yAt(mObj.reachSumK);
        const h = Math.max(3, padT + plotH - y);
        const col = isAct ? 'var(--accent)' : (isPartial ? 'var(--neg)' : '#0f766e');
        const valTop = Math.round(mObj.reachSumK) + (isPartial ? '✱' : '');
        const tip = f.esc(mObj.label + formatPartialMonthSuffix(mObj, mk)) + '<br>Сумма суточных охватов: <b>' + f.dec(mObj.reachSumK, 1) + ' тыс. чел.</b><br>Ср./день: ' + f.dec(mObj.avgDailyK, 1) + ' тыс. (' + mObj.daysCount + (isPartial ? (' из ' + (mObj.expectedDays || 31)) : '') + ' дн.)' + (isPartial ? '<br>Неполный месяц (без MoM-%)' : '') + '<br>Клик — выбрать месяц';
        return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3.5" fill="' + col + '" data-tv-pick-month="' + mk + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
          '<text x="' + cx + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + col + '">' + valTop + '</text>' +
          xLbl;
      }

      const sh = 24;
      const sy = padT + plotH - sh;
      return '<rect x="' + x.toFixed(1) + '" y="' + sy.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + sh + '" rx="3.5" fill="var(--surface-2)" stroke="var(--line)" stroke-dasharray="3 2" stroke-width="1" data-tv-pick-month="' + mk + '" data-tip="Ноябрь 2026: посуточный отчёт не загружен (н/д)" style="cursor:pointer"/>' +
        '<text x="' + cx + '" y="' + (sy + 15).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="600" fill="var(--muted)" style="pointer-events:none">н/д</text>' +
        xLbl;
    }).join('');

    return '<svg class="tv-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Помесячный охват ТВ за 2026 год">' +
      grid + bars +
    '</svg>';
  }

  function buildQuartersBarSvg(tv) {
    const f = YMApp.fmt;
    const qMap = (tv && tv.quarters) || {};
    const qKeys = ['Q1', 'Q2', 'Q3', 'Q4'].filter(q => qMap[q]);
    if (!qKeys.length) return '';

    const W = 740;
    const H = 205;
    const padL = 52;
    const padR = 20;
    const padT = 24;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxV = Math.max(1000, ...qKeys.map(q => qMap[q].reachSumK || 0));
    const yMax = Math.ceil((maxV * 1.15) / 500) * 500;
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const grid = [0, 0.5, 1].map(frac => {
      const v = Math.round(yMax * frac);
      const y = yAt(v).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (frac > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + f.exactNum(v) + '</text>';
    }).join('');

    const gap = 34;
    const barW = Math.min(110, (plotW - gap * (qKeys.length - 1)) / qKeys.length);
    const used = qKeys.length * barW + (qKeys.length - 1) * gap;
    const startX = padL + Math.max(0, (plotW - used) / 2);

    const bars = qKeys.map((qk, idx) => {
      const q = qMap[qk];
      const x = startX + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const y = yAt(q.reachSumK);
      const h = Math.max(3, padT + plotH - y);
      const col = q.complete ? '#0f766e' : 'var(--neg)';
      const lblVal = f.dec(q.reachSumK, 1) + ' тыс.' + (q.complete ? '' : ' ✱');
      const qMFullStr = formatQuarterRangeFull(tv, q);
      const qMShortStr = formatQuarterRangeShort(tv, q);
      const tip = f.esc(q.label) + '<br>Сумма суточных охватов KPI: <b>' + f.dec(q.reachSumK, 3) + ' тыс. чел.</b><br>' +
        'Дней: ' + q.daysCount + ' · ср./день: ' + f.dec(q.avgDailyK, 1) + ' тыс.' + (q.complete ? '' : '<br>Неполный квартал (' + qMFullStr + ')');
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="5" fill="' + col + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
        '<text x="' + cx + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="800" fill="' + col + '">' + f.esc(lblVal) + '</text>' +
        '<text x="' + cx + '" y="' + (H - 7) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink-2)">' + f.esc(q.label) + (q.complete ? '' : ' (' + qMShortStr + ')') + '</text>';
    }).join('');

    return '<svg class="tv-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Квартальный KPI телесмотрения">' +
      grid + bars +
    '</svg>';
  }

  function buildHourlySvg(hourly) {
    const f = YMApp.fmt;
    const slots = (hourly && hourly.slots) || [];
    if (!slots.length) return '';

    const W = 680;
    const H = 205;
    const padL = 40;
    const padR = 12;
    const padT = 22;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxV = Math.max(5, ...slots.map(s => isNum(s.avgK) ? s.avgK : 0));
    const yMax = Math.ceil((maxV * 1.15) / 2) * 2;
    const yAt = v => padT + plotH - (Math.max(0, v) / yMax) * plotH;

    const grid = [0, 0.5, 1].map(frac => {
      const v = yMax * frac;
      const y = yAt(v).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="var(--grid)" ' + (frac > 0 ? 'stroke-dasharray="3 3" ' : '') + 'stroke-width="1"/>' +
        '<text x="' + (padL - 5) + '" y="' + (+y + 3.5) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + f.dec(v, 0) + '</text>';
    }).join('');

    const n = slots.length;
    const gap = 8;
    const barW = Math.max(16, (plotW - gap * (n - 1)) / n);
    const bars = slots.map((s, idx) => {
      const x = padL + idx * (barW + gap);
      const cx = (x + barW / 2).toFixed(1);
      const y = yAt(s.avgK);
      const h = Math.max(3, padT + plotH - y);
      const col = s.slot === '21:00' ? 'var(--accent)' : (s.isPrime ? '#0f766e' : 'var(--line-2)');
      const tip = 'Слот <b>' + f.esc(s.slot) + '</b> (' + f.esc(hourly.samplePeriod) + ')<br>' +
        'Среднесуточно: <b>' + f.dec(s.avgK, 2) + ' тыс.</b><br>' +
        'Будни: ' + f.dec(s.weekdayAvgK, 2) + ' · Выходные: ' + f.dec(s.weekendAvgK, 2) + ' тыс.<br>' +
        'Сумма за 14 дней: ' + f.dec(s.sumK, 1) + ' тыс.';
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '" data-tip="' + f.esc(tip) + '" style="cursor:pointer"/>' +
        '<text x="' + cx + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="700" fill="' + (s.isPrime ? col : 'var(--muted)') + '">' + f.dec(s.avgK, 1) + '</text>' +
        '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle" font-size="9.5" fill="var(--muted)">' + f.esc(s.slot.replace(':00', '')) + 'ч</text>';
    }).join('');

    return '<svg class="tv-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Почасовой профиль телесмотрения">' +
      grid + bars +
    '</svg>';
  }

  /* ---------- Drawers ---------- */
  function openCityDrawer(cityId, data) {
    const f = YMApp.fmt;
    const tv = data && data.tv;
    const st = CITY_STYLE[cityId];
    if (!tv || !st) {
      YMApp.closeDrawer(true);
      return;
    }

    const byM = tv.byMonth || {};
    const mKeys = Object.keys(byM).sort();
    const ytdTotal = mKeys.reduce((acc, k) => acc + ((byM[k].byCityK && byM[k].byCityK[cityId]) || 0), 0);
    const ytdAll = mKeys.reduce((acc, k) => acc + (byM[k].reachSumK || 0), 0);
    const ytdShare = ytdAll > 0 ? (ytdTotal / ytdAll) * 100 : null;

    const rowsHtml = mKeys.slice().reverse().map(k => {
      const m = byM[k];
      const val = (m.byCityK && m.byCityK[cityId]) || 0;
      const sh = m.reachSumK > 0 ? (val / m.reachSumK) * 100 : null;
      return '<div class="d-row">' +
        '<span>' + f.esc(m.label + formatPartialMonthSuffix(m, k)) + '</span>' +
        '<span class="tnum"><b>' + f.dec(val, 1) + ' тыс.</b> <small style="color:var(--muted)">(' + f.pct(sh, 1) + ')</small></span>' +
      '</div>';
    }).join('');

    const vbEvents = (tv.events || []).filter(e => e.byCityK && isNum(e.byCityK[cityId]));
    const vbSum = vbEvents.reduce((acc, e) => acc + (e.byCityK[cityId] || 0), 0);

    const dpEnd = tv.dailyPeriod && tv.dailyPeriod.end;
    const lastMk = mKeys[mKeys.length - 1] || '2026-11';
    const ytdRangeLbl = dpEnd ? ('За 01.01–' + fmtDateRu(dpEnd)) : ('За янв.–' + (NOM_SHORT_MON[lastMk.slice(5)] || 'нояб.') + ' 2026');
    const body =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">' + ytdRangeLbl + '</div><div class="val">' + f.dec(ytdTotal, 1) + ' тыс.</div><div class="na">доля ' + f.pct(ytdShare, 1) + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Волейбол (36 эф.)</div><div class="val">' + f.dec(vbSum, 1) + ' тыс.</div><div class="na">сумма по эфирам</div></div>' +
        '<div class="d-stat"><div class="lbl">Аудитория</div><div class="val" style="font-size:15px">4+, ≥20 сек.</div><div class="na">АО «Медиа Хилс»</div></div>' +
      '</div>' +
      '<div><strong>Динамика по месяцам 2026 (тыс. чел.)</strong></div>' +
      '<div class="d-list">' + rowsHtml + '</div>' +
      '<div class="d-actions"><button type="button" class="btn-secondary" id="tvCityClose">Закрыть</button></div>';

    YMApp.openDrawer(st.name, 'Территория вещания ТВ · АО «Медиа Хилс»', body, { cardId: 'tvcity:' + cityId });
    const cBtn = document.getElementById('tvCityClose');
    if (cBtn) cBtn.addEventListener('click', () => YMApp.closeDrawer());
  }

  function openEventDrawer(evId, data) {
    const f = YMApp.fmt;
    const tv = data && data.tv;
    const ev = tv && (tv.events || []).find(x => x.id === evId);
    if (!ev) {
      YMApp.closeDrawer(true);
      return;
    }

    const citiesHtml = ev.byCityK
      ? (tv.cities || []).map(c => {
          const st = CITY_STYLE[c.id] || { color: 'var(--accent)' };
          const val = ev.byCityK[c.id];
          const sh = ev.reachK > 0 && isNum(val) ? (val / ev.reachK) * 100 : null;
          return '<div class="d-row">' +
            '<span><span class="ov-dot" style="background:' + st.color + ';margin-right:6px"></span>' + f.esc(c.name) + '</span>' +
            '<span class="tnum"><b>' + f.dec(val, 3) + ' тыс.</b> <small style="color:var(--muted)">(' + f.pct(sh, 1) + ')</small></span>' +
          '</div>';
        }).join('')
      : '<div class="d-row"><span class="na">Городская разбивка для этой трансляции в отчёте отсутствует</span></div>';

    const body =
      '<div class="d-grid">' +
        '<div class="d-stat"><div class="lbl">Охват (4+, ≥20 сек.)</div><div class="val">' + f.dec(ev.reachK, 3) + ' тыс.</div><div class="na">' + f.esc(CAT_LABELS[ev.category] || 'Трансляция') + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Дата и время</div><div class="val" style="font-size:15px">' + fmtDateRu(ev.date) + '</div><div class="na">' + f.esc(ev.timeSlot || 'н/д') + '</div></div>' +
        '<div class="d-stat"><div class="lbl">Хронометраж</div><div class="val" style="font-size:15px">' + f.esc(ev.duration || 'н/д') + '</div><div class="na">АО «Медиа Хилс»</div></div>' +
      '</div>' +
      '<div><strong>Охват по 6 территориям ЯНАО (тыс. чел.)</strong></div>' +
      '<div class="d-list">' + citiesHtml + '</div>' +
      '<div class="d-actions"><button type="button" class="btn-secondary" id="tvEvClose">Закрыть</button></div>';

    YMApp.openDrawer(ev.title, 'Спецтрансляция ТВ · АО «Медиа Хилс»', body, { cardId: 'tvev:' + ev.id });
    const cBtn = document.getElementById('tvEvClose');
    if (cBtn) cBtn.addEventListener('click', () => YMApp.closeDrawer());
  }

  /* ---------- Lifecycle ---------- */
  function mount(el) {
    containerEl = el;
    containerEl.innerHTML = '<div class="tr-page tv-root"></div>';
    rootEl = containerEl.querySelector('.tv-root');

    rootEl.addEventListener('change', evt => {
      const mSel = evt.target.closest('#tvMonthSelect');
      if (mSel && mSel.value) {
        localTvMonth = mSel.value;
        YMApp.setState({ patchParams: { tvm: mSel.value }, card: null });
      }
    });

    rootEl.addEventListener('click', evt => {
      const goOctBtn = evt.target.closest('[data-tv-pick-month]');
      if (goOctBtn) {
        const mk = goOctBtn.dataset.tvPickMonth;
        localTvMonth = mk;
        YMApp.setState({ mode: 'month', patchParams: { tvm: mk }, card: null });
        return;
      }

      const tBtn = evt.target.closest('[data-tv-trend]');
      if (tBtn) {
        trendView = tBtn.dataset.tvTrend;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const cBtn = evt.target.closest('[data-tv-csrc]');
      if (cBtn) {
        citySrcMode = cBtn.dataset.tvCsrc;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const fBtn = evt.target.closest('[data-tv-filter]');
      if (fBtn) {
        eventFilter = fBtn.dataset.tvFilter;
        render(lastState, lastData);
        YMApp.bindTips(rootEl);
        return;
      }

      const cityRow = evt.target.closest('[data-tv-city]');
      if (cityRow) {
        openCityDrawer(cityRow.dataset.tvCity, lastData);
        return;
      }

      const evRow = evt.target.closest('[data-tv-ev]');
      if (evRow) {
        openEventDrawer(evRow.dataset.tvEv, lastData);
      }
    });
  }

  function render(state, data) {
    if (!rootEl) return;
    lastState = state;
    lastData = data;
    const f = YMApp.fmt;
    const tv = data && data.tv;
    if (!tv) {
      rootEl.innerHTML = '<div class="card stub-panel"><h2>Нет данных по телевидению</h2></div>';
      return;
    }

    const isWeek = state && state.mode === 'week';
    const selWeek = YMApp.getSelectedWeek ? YMApp.getSelectedWeek() : '2026-11-29';
    const activeMk = getActiveTvMonth(tv, state);
    const mOpts = buildMonthOptions(tv);

    const rawDayPeriodObj = isWeek ? (tv.byWeek && tv.byWeek[selWeek]) : (tv.byMonth && tv.byMonth[activeMk]);
    const dayPeriodObj = (isWeek && rawDayPeriodObj && !rawDayPeriodObj.complete) ? null : rawDayPeriodObj;
    const evPeriodObj = isWeek ? (tv.eventsByWeek && tv.eventsByWeek[selWeek]) : (tv.eventsByMonth && tv.eventsByMonth[activeMk]);
    const dp = tv.dailyPeriod || {};
    const latestDailyMk = dp.latestMonthKey || '2026-11';
    const latestDailyObj = tv.byMonth && tv.byMonth[latestDailyMk];
    const latestCompleteWkObj = (dp.latestCompleteWeekEnd && tv.byWeek) ? tv.byWeek[dp.latestCompleteWeekEnd] : null;
    const selWeekLbl = YMApp.getSelectedWeekLabel ? YMApp.getSelectedWeekLabel() : selWeek;
    const activeMonthObj = mOpts.find(o => o.key === activeMk);
    const periodTitle = isWeek ? ('Неделя ' + selWeekLbl) : ((dayPeriodObj && dayPeriodObj.label) || (activeMonthObj && activeMonthObj.label) || activeMk);

    const eventsByDate = Object.create(null);
    for (const ev of tv.events || []) {
      eventsByDate[ev.date] = eventsByDate[ev.date] || [];
      eventsByDate[ev.date].push(ev);
    }

    /* ---------- Context Strip ---------- */
    const ctxHtml =
      '<div class="tr-ctx">' +
        '<div class="tr-ctx-badges">' +
          '<span class="tr-pill">' + f.esc(tv.sourceName || 'АО «Медиа Хилс»') + '</span>' +
          '<span class="tr-pill">Гор. 4+ · контакт ≥ 20 сек · KPI = сумма суточных охватов</span>' +
          (!isWeek
            ? ('<label style="display:inline-flex;align-items:center;gap:6px;font-weight:700">Месяц ТВ: <select id="tvMonthSelect" class="tv-sel" aria-label="Месяц телесмотрения">' +
                mOpts.map(o => '<option value="' + f.esc(o.key) + '"' + (o.key === activeMk ? ' selected' : '') + '>' + f.esc(o.label) + '</option>').join('') +
              '</select></label>')
            : '<span class="tr-pill">Срез: ' + f.esc(periodTitle) + '</span>') +
        '</div>' +
        '<div class="tr-ctx-right">' +
          (!dayPeriodObj && latestDailyObj
            ? '<button type="button" class="ov-link" data-tv-pick-month="' + f.esc(latestDailyMk) + '">Открыть полный посуточный ' + f.esc(latestDailyObj.label) + ' →</button>'
            : ('Посуточные данные: ' + fmtDateRu(dp.start) + ' – ' + fmtDateRu(dp.end) + ' (' + f.exactNum(dp.daysCount) + ' дн.)')) +
        '</div>' +
      '</div>';

    /* ---------- Quarterly KPI Strip (Q1..Q4) ---------- */
    const qStripHtml =
      '<div class="tv-q-strip">' +
        ['Q1', 'Q2', 'Q3', 'Q4'].map(qk => {
          const q = tv.quarters && tv.quarters[qk];
          if (!q) return '';
          const qShortStr = formatQuarterRangeShort(tv, q);
          return '<div class="tv-q-chip" data-tip="' + f.esc(q.label + ': сумма суточных охватов ' + f.dec(q.reachSumK, 3) + ' тыс. за ' + q.daysCount + ' дн.') + '">' +
            '<div class="tv-q-chip-top"><span>' + f.esc(q.label) + '</span><span>' + (q.complete ? (q.daysCount + ' дн.') : (qShortStr + ' ✱')) + '</span></div>' +
            '<div class="tv-q-chip-val">' + f.dec(q.reachSumK, 1) + ' тыс.</div>' +
            '<div class="tv-q-chip-sub">ср./день: ' + f.dec(q.avgDailyK, 1) + ' тыс. чел.</div>' +
          '</div>';
        }).join('') +
      '</div>';

    /* ---------- 5 KPI Cards ---------- */
    const evList = (evPeriodObj && evPeriodObj.events) || [];
    const topEv = evList.slice().sort((a, b) => (b.reachK || 0) - (a.reachK || 0))[0] || null;
    const cityFallbackObj = (dayPeriodObj && dayPeriodObj.byCityK)
      ? { byCityK: dayPeriodObj.byCityK, label: periodTitle }
      : (evPeriodObj && evPeriodObj.byCityK)
        ? { byCityK: evPeriodObj.byCityK, label: 'эфиры (' + evPeriodObj.citiesKnownCount + ')' }
        : (latestDailyObj && latestDailyObj.byCityK)
          ? { byCityK: latestDailyObj.byCityK, label: latestDailyObj.label + ' ✱' }
          : null;

    const citySumForKpi = cityFallbackObj
      ? Object.values(cityFallbackObj.byCityK).reduce((s, v) => s + (isNum(v) ? v : 0), 0)
      : 0;
    const nurShare = (cityFallbackObj && citySumForKpi > 0)
      ? ((cityFallbackObj.byCityK.novy_urengoy || 0) / citySumForKpi) * 100 : null;
    const sxdShare = (cityFallbackObj && citySumForKpi > 0)
      ? ((cityFallbackObj.byCityK.salekhard || 0) / citySumForKpi) * 100 : null;

    const dpEndShort = dp.end ? fmtDateRu(dp.end).slice(0, 5) : '30.11';
    const latestMShortLbl = latestDailyObj ? (String(latestDailyObj.label || '').split(' ')[0].toLowerCase().slice(0, 4) + '.') : 'нояб.';
    const isPartialMonthSel = !!(dayPeriodObj && !isWeek && dayPeriodObj.complete === false);
    const kpi1Val = dayPeriodObj ? (f.dec(dayPeriodObj.reachSumK, 1) + ' тыс.') : '<span class="na">н/д</span>';
    const kpi1Badge = dayPeriodObj
      ? (isNum(dayPeriodObj.reachDeltaPct)
          ? '<span class="' + f.deltaCls(dayPeriodObj.reachDeltaPct, 1) + '">' + f.deltaPct(dayPeriodObj.reachDeltaPct, 1) + '</span>'
          : (isPartialMonthSel
              ? '<span class="flag">✱ ' + dayPeriodObj.daysCount + ' из ' + (dayPeriodObj.expectedDays || 31) + ' дн.</span>'
              : '<span class="tr-pill">' + dayPeriodObj.daysCount + ' дн.</span>'))
      : '<span class="flag">✱ по ' + f.esc(dpEndShort) + '</span>';
    const kpi1Sub = dayPeriodObj
      ? ('Сумма суточных охватов (' + dayPeriodObj.daysCount + ' дн.' + (isPartialMonthSel ? ' · неполный мес.' : '') + ')')
      : (isWeek && latestCompleteWkObj
          ? ('Ожидается срез; ' + String(latestCompleteWkObj.label || '').replace(/\.20\d{2}$/, '') + ': ' + f.dec(latestCompleteWkObj.reachSumK, 1) + ' тыс.')
          : ('Ожидается срез; ' + latestMShortLbl + ' ' + (latestDailyObj ? f.dec(latestDailyObj.reachSumK, 1) + ' тыс.' : 'н/д')));

    const kpi2Val = dayPeriodObj ? (f.dec(dayPeriodObj.avgDailyK, 1) + ' тыс.') : '<span class="na">н/д</span>';
    const kpi2Sub = dayPeriodObj && isNum(dayPeriodObj.weekdayAvgK)
      ? ('Будни ' + f.dec(dayPeriodObj.weekdayAvgK, 1) + ' · Вых. ' + f.dec(dayPeriodObj.weekendAvgK, 1) + ' (' + f.deltaPct(dayPeriodObj.weekendBoostPct, 1) + ')')
      : 'Прайм-тайм (сент.): пик 21:00';

    const kpi3Val = (dayPeriodObj && dayPeriodObj.peakDay)
      ? (f.dec(dayPeriodObj.peakDay.totalK, 1) + ' тыс.')
      : (topEv ? (f.dec(topEv.reachK, 1) + ' тыс.') : '<span class="na">н/д</span>');
    const kpi3Badge = (dayPeriodObj && dayPeriodObj.peakDay)
      ? ('<span class="tr-pill">' + fmtDateRu(dayPeriodObj.peakDay.date).slice(0, 5) + ' (' + f.esc(dayPeriodObj.peakDay.dow) + ')</span>')
      : (topEv ? '<span class="tr-pill">' + fmtDateRu(topEv.date).slice(0, 5) + '</span>' : '');
    const kpi3Sub = (dayPeriodObj && dayPeriodObj.peakDay)
      ? ('Макс. суточный охват периода')
      : (topEv ? f.esc(topEv.title.slice(0, 46)) : 'Нет данных');

    const kpiCardsHtml =
      '<div class="tv-kpi-grid">' +
        '<div class="ws-kpi-card" data-tip="Официальный KPI: сумма суточных охватов по 6 городам ЯНАО">' +
          '<div class="ws-kpi-lbl"><span>Охват KPI</span>' + kpi1Badge + '</div>' +
          '<div class="ws-kpi-val">' + kpi1Val + '</div>' +
          '<div class="ws-kpi-sub">' + kpi1Sub + '</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tip="Средний охват одного дня в выбранном периоде и эффект выходных дней">' +
          '<div class="ws-kpi-lbl"><span>Ср./день</span>' + (dayPeriodObj && isNum(dayPeriodObj.weekendBoostPct) ? '<span class="' + f.deltaCls(dayPeriodObj.weekendBoostPct, 1) + '">' + f.deltaPct(dayPeriodObj.weekendBoostPct, 1) + ' вых.</span>' : '') + '</div>' +
          '<div class="ws-kpi-val">' + kpi2Val + '</div>' +
          '<div class="ws-kpi-sub">' + kpi2Sub + '</div>' +
        '</div>' +
        '<div class="ws-kpi-card">' +
          '<div class="ws-kpi-lbl"><span>' + (dayPeriodObj ? 'Пиковый день' : 'Топ-эфир периода') + '</span>' + kpi3Badge + '</div>' +
          '<div class="ws-kpi-val">' + kpi3Val + '</div>' +
          '<div class="ws-kpi-sub">' + kpi3Sub + '</div>' +
        '</div>' +
        '<div class="ws-kpi-card" data-tv-city="novy_urengoy" style="cursor:pointer" data-tip="Лидирующие территории ЯНАО в телесмотрении; клик для детализации Нового Уренгоя">' +
          '<div class="ws-kpi-lbl"><span>Лидер · Н. Уренгой</span><span class="tr-pill">' + f.esc(cityFallbackObj ? cityFallbackObj.label : 'ЯНАО') + '</span></div>' +
          '<div class="ws-kpi-val">' + (isNum(nurShare) ? f.pct(nurShare, 1) : '<span class="na">н/д</span>') + '</div>' +
          '<div class="ws-kpi-sub">НУР + СХД = ' + (isNum(nurShare) && isNum(sxdShare) ? f.pct(nurShare + sxdShare, 1) : 'н/д') + '</div>' +
        '</div>' +
        '<div class="ws-kpi-card">' +
          '<div class="ws-kpi-lbl"><span>Спецтрансляции</span><span class="tr-pill">' + (evPeriodObj ? (evPeriodObj.count + ' эф.') : '0 эф.') + '</span></div>' +
          '<div class="ws-kpi-val">' + (evPeriodObj ? (f.dec(evPeriodObj.reachSumK, 1) + ' тыс.') : '<span class="na">н/д</span>') + '</div>' +
          '<div class="ws-kpi-sub">' + (evPeriodObj ? 'Волейбол / концерты / футзал' : 'Эфиров в периоде нет') + '</div>' +
        '</div>' +
      '</div>';

    /* ---------- Middle Row: Daily/Monthly/Quarterly Chart + 6 Cities Bars ---------- */
    let leftChartHtml = '';
    let leftChartTitle = 'Посуточный охват · ' + periodTitle;
    let leftChartSub = 'тыс. чел. (4+, ≥20 сек.) · оранжевые точки — дни со спецтрансляциями';
    if (trendView === 'months') {
      leftChartTitle = 'Помесячный охват ТВ (' + (dp.start && dp.end ? (fmtDateRu(dp.start) + ' – ' + fmtDateRu(dp.end)) : ('январь–' + (latestDailyObj ? String(latestDailyObj.label || '').toLowerCase() : 'ноябрь 2026'))) + ')';
      leftChartSub = 'сумма суточных охватов (KPI, тыс. чел.; ✱ — неполный месяц) · клик по столбцу выбирает месяц';
      leftChartHtml = buildMonthsBarSvg(tv, activeMk);
    } else if (trendView === 'quarters') {
      const q4Obj = tv.quarters && tv.quarters.Q4;
      const q4Note = (q4Obj && !q4Obj.complete)
        ? ('IV кв. включает ' + formatQuarterRangeFull(tv, q4Obj) + ' (' + q4Obj.daysCount + ' дн.)')
        : 'все 4 квартала 2026';
      leftChartTitle = 'Квартальные итоги KPI (2026)';
      leftChartSub = 'шкала от 0 · ' + q4Note;
      leftChartHtml = buildQuartersBarSvg(tv);
    } else if (dayPeriodObj && dayPeriodObj.days && dayPeriodObj.days.length) {
      leftChartHtml = buildDailyChartSvg(dayPeriodObj.days, eventsByDate, periodTitle);
    } else {
      leftChartTitle = 'Спецтрансляции за ' + periodTitle + ' (посуточный срез ожидается)';
      leftChartSub = 'тыс. чел. за эфир · клик по столбцу открывает разбивку по 6 городам';
      leftChartHtml = buildEventsMiniChartSvg(evList, periodTitle);
    }

    // 6 Cities horizontal bars
    let cityMapForBars = null;
    let cityBarsNote = '';
    if (citySrcMode === 'volleyAll') {
      const agg = Object.create(null);
      let cntVb = 0;
      for (const ev of tv.events || []) {
        if (!ev.byCityK) continue;
        cntVb++;
        for (const c of tv.cities || []) agg[c.id] = (agg[c.id] || 0) + (ev.byCityK[c.id] || 0);
      }
      cityMapForBars = agg;
      cityBarsNote = 'Сумма по ' + cntVb + ' трансляциям волейбола (янв.–нояб.)';
    } else if (dayPeriodObj && dayPeriodObj.byCityK) {
      cityMapForBars = dayPeriodObj.byCityK;
      cityBarsNote = 'Посуточный эфир · ' + periodTitle + ' · клик по городу открывает динамику';
    } else if (evPeriodObj && evPeriodObj.byCityK) {
      cityMapForBars = evPeriodObj.byCityK;
      cityBarsNote = 'Только ' + evPeriodObj.citiesKnownCount + ' трансляций (' + periodTitle + ') · клик открывает город';
    } else if (latestDailyObj && latestDailyObj.byCityK) {
      cityMapForBars = latestDailyObj.byCityK;
      cityBarsNote = '✱ Последний полный срез: ' + latestDailyObj.label;
    }

    let cityBarsHtml = '<div class="na">Нет данных по городам</div>';
    if (cityMapForBars) {
      const cRows = (tv.cities || []).map(c => ({
        id: c.id,
        name: c.name,
        val: cityMapForBars[c.id] || 0,
        color: (CITY_STYLE[c.id] && CITY_STYLE[c.id].color) || 'var(--accent)'
      })).sort((a, b) => b.val - a.val);
      const totC = cRows.reduce((s, r) => s + r.val, 0);
      const maxC = Math.max(1e-6, ...cRows.map(r => r.val));
      cityBarsHtml = cRows.map(r => {
        const w = (r.val / maxC) * 100;
        const sh = totC > 0 ? (r.val / totC) * 100 : null;
        return '<div class="tr-bar-row is-click" data-tv-city="' + f.esc(r.id) + '" data-tip="' + f.esc(r.name) + ': ' + f.dec(r.val, 3) + ' тыс. чел. (' + f.pct(sh, 1) + ') · клик для динамики">' +
          '<div class="tr-bar-lbl"><span class="ov-dot" style="background:' + r.color + '"></span>' + f.esc(r.name) + '</div>' +
          '<div class="tr-bar-track"><div class="tr-bar-fill" style="width:' + w.toFixed(2) + '%;background:' + r.color + '"></div></div>' +
          '<div class="tr-bar-val">' + f.dec(r.val, 1) + ' тыс. <small class="flat">' + f.pct(sh, 1) + '</small></div>' +
        '</div>';
      }).join('');
    }

    const midHtml =
      '<div class="tv-mid-grid">' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>' + f.esc(leftChartTitle) + '</h2></div>' +
            '<div class="tr-seg" role="group" aria-label="Масштаб графика ТВ">' +
              '<button type="button" data-tv-trend="daily" aria-pressed="' + (trendView === 'daily' ? 'true' : 'false') + '">По дням</button>' +
              '<button type="button" data-tv-trend="months" aria-pressed="' + (trendView === 'months' ? 'true' : 'false') + '">По месяцам 2026</button>' +
              '<button type="button" data-tv-trend="quarters" aria-pressed="' + (trendView === 'quarters' ? 'true' : 'false') + '">Кварталы KPI</button>' +
            '</div>' +
          '</div>' +
          leftChartHtml +
          '<div class="tr-panel-sub">' + f.esc(leftChartSub) + '</div>' +
        '</section>' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>География ЯНАО (6 терр.)</h2></div>' +
            '<div class="tr-seg" role="group" aria-label="Источник географии ТВ">' +
              '<button type="button" data-tv-csrc="period" aria-pressed="' + (citySrcMode === 'period' ? 'true' : 'false') + '">За период</button>' +
              '<button type="button" data-tv-csrc="volleyAll" aria-pressed="' + (citySrcMode === 'volleyAll' ? 'true' : 'false') + '">Волейбол (год)</button>' +
            '</div>' +
          '</div>' +
          '<div class="ov-bars">' + cityBarsHtml + '</div>' +
          '<div class="tr-panel-sub">' + f.esc(cityBarsNote) + '</div>' +
        '</section>' +
      '</div>';

    /* ---------- Grid & OTR Analytics Row (from MediaHills DOCX sample) ---------- */
    const hp = tv.hourlyProfile || {};
    const newsRows = (tv.newsSlots || []).map(ns =>
      '<tr>' +
        '<td><b>' + f.esc(ns.program) + '</b></td>' +
        '<td>' + f.esc(ns.slot) + '</td>' +
        '<td>' + f.esc(ns.role) + '</td>' +
        '<td class="num">' + f.dec(ns.avgK, 2) + ' тыс.</td>' +
        '<td class="num">' + f.dec(ns.sumK, 1) + ' тыс.</td>' +
      '</tr>'
    ).join('');

    const otrCardsHtml = (tv.otrComparisons || []).map(oc =>
      '<div class="tv-otr-card">' +
        '<div class="tv-otr-head"><span>«' + f.esc(oc.title) + '»</span><span class="up">+' + f.dec(oc.upliftPct, 0) + '% на ОТР</span></div>' +
        '<div class="tv-otr-row"><span>Премьера 16:10 (' + oc.premiereCount + ' пок.)</span><b>' + f.dec(oc.premiereAvgK, 2) + ' тыс.</b></div>' +
        '<div class="tv-otr-row"><span>Повтор ОТР 17–19 (' + oc.otrRepeatCount + ' пок.)</span><b>' + f.dec(oc.otrRepeatAvgK, 2) + ' тыс.</b></div>' +
      '</div>'
    ).join('');

    const analyticsRowHtml =
      '<div class="tv-two-eq">' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>Почасовой профиль эфира</h2><span class="tr-pill">' + f.esc(hp.samplePeriod || '01–14.09.2026') + '</span></div>' +
            '<span class="tr-panel-sub">пик 21:00 · прайм 12–13 и 19–22 ч.</span>' +
          '</div>' +
          buildHourlySvg(hp) +
          '<div class="tr-panel-sub">' + f.esc(hp.otrSlotsNote || 'Врезки ОТР: 06:00–09:00 и 17:00–19:00') + ' · значения: среднесуточный охват, тыс. чел.</div>' +
        '</section>' +
        '<section class="tr-panel">' +
          '<div class="tr-panel-head">' +
            '<div class="tr-panel-title"><h2>Информационные слоты и эффект ОТР</h2></div>' +
            '<span class="tr-panel-sub">будни 01–14.09 + окт. выборка</span>' +
          '</div>' +
          '<div class="tr-table-wrap"><table class="tr-table is-compact">' +
            '<thead><tr><th>Программа</th><th>Время</th><th>Показ</th><th class="num">Ср./день</th><th class="num">Сумма 10 дн.</th></tr></thead>' +
            '<tbody>' + newsRows + '</tbody>' +
          '</table></div>' +
          '<div class="tv-otr-grid">' + otrCardsHtml + '</div>' +
        '</section>' +
      '</div>';

    /* ---------- Bottom Detail Table: Broadcast Events & Programs ---------- */
    const allEvents = tv.events || [];
    const allPrograms = tv.programs || [];
    let tableHtml = '';
    let filteredCount = 0;

    if (eventFilter === 'programs') {
      filteredCount = allPrograms.length;
      tableHtml = '<div class="tr-table-wrap"><table class="tr-table is-compact">' +
        '<thead><tr><th>#</th><th>Цикл / фильм</th><th>Название выпуска</th><th>Дата</th><th>Время</th><th class="num">Охват, тыс.</th></tr></thead>' +
        '<tbody>' +
          allPrograms.map((p, i) =>
            '<tr>' +
              '<td class="tnum" style="color:var(--muted)">' + (i + 1) + '</td>' +
              '<td>' + f.esc(p.groupLabel) + '</td>' +
              '<td><b>' + f.esc(p.title) + '</b></td>' +
              '<td style="white-space:nowrap">' + fmtDateRu(p.date) + '</td>' +
              '<td style="white-space:nowrap">' + f.esc(p.timeSlot) + '</td>' +
              '<td class="num"><b>' + f.dec(p.reachK, 3) + '</b></td>' +
            '</tr>'
          ).join('') +
        '</tbody>' +
      '</table></div>';
    } else {
      const list = allEvents.slice().reverse().filter(ev => {
        if (eventFilter === 'nov') return ev.monthKey === '2026-11';
        if (eventFilter === 'superliga') return ev.category === 'superliga';
        if (eventFilter === 'snowbeach') return ev.category === 'snow' || ev.category === 'beach';
        if (eventFilter === 'concert') return ev.category === 'concert';
        if (eventFilter === 'futsal') return ev.category === 'futsal';
        return true;
      });
      filteredCount = list.length;
      tableHtml = '<div class="tr-table-wrap"><table class="tr-table is-compact">' +
        '<thead><tr><th>#</th><th>Трансляция</th><th>Категория</th><th>Дата</th><th>Время</th><th>Хрон.</th><th class="num">НУР</th><th class="num">СХД</th><th class="num">ИТОГО, тыс.</th></tr></thead>' +
        '<tbody>' +
          list.map((ev, i) => {
            const nur = ev.byCityK ? f.dec(ev.byCityK.novy_urengoy, 2) : '<span class="na">н/д</span>';
            const sxd = ev.byCityK ? f.dec(ev.byCityK.salekhard, 2) : '<span class="na">н/д</span>';
            return '<tr data-tv-ev="' + f.esc(ev.id) + '" style="cursor:pointer">' +
              '<td class="tnum" style="color:var(--muted)">' + (i + 1) + '</td>' +
              '<td><b>' + f.esc(ev.title) + '</b></td>' +
              '<td><span class="tr-pill">' + f.esc(CAT_LABELS[ev.category] || ev.category) + '</span></td>' +
              '<td style="white-space:nowrap">' + fmtDateRu(ev.date) + '</td>' +
              '<td style="white-space:nowrap">' + f.esc(ev.timeSlot || 'н/д') + '</td>' +
              '<td style="white-space:nowrap">' + f.esc(ev.duration || 'н/д') + '</td>' +
              '<td class="num">' + nur + '</td>' +
              '<td class="num">' + sxd + '</td>' +
              '<td class="num"><b>' + f.dec(ev.reachK, 3) + '</b></td>' +
            '</tr>';
          }).join('') +
        '</tbody>' +
      '</table></div>';
    }

    const eventsPanelHtml =
      '<section class="tr-panel">' +
        '<div class="tr-panel-head">' +
          '<div class="tr-panel-title"><h2>Реестр трансляций и программ ТВ</h2><span class="tr-pill">' + filteredCount + ' шт.</span></div>' +
          '<div class="tr-seg" role="group" aria-label="Фильтр трансляций ТВ">' +
            '<button type="button" data-tv-filter="all" aria-pressed="' + (eventFilter === 'all' ? 'true' : 'false') + '">Все трансляции (' + allEvents.length + ')</button>' +
            '<button type="button" data-tv-filter="nov" aria-pressed="' + (eventFilter === 'nov' ? 'true' : 'false') + '">Ноябрь 2026 (8)</button>' +
            '<button type="button" data-tv-filter="superliga" aria-pressed="' + (eventFilter === 'superliga' ? 'true' : 'false') + '">Суперлига/Кубок</button>' +
            '<button type="button" data-tv-filter="snowbeach" aria-pressed="' + (eventFilter === 'snowbeach' ? 'true' : 'false') + '">Снежка и пляж</button>' +
            '<button type="button" data-tv-filter="concert" aria-pressed="' + (eventFilter === 'concert' ? 'true' : 'false') + '">Концерты</button>' +
            '<button type="button" data-tv-filter="futsal" aria-pressed="' + (eventFilter === 'futsal' ? 'true' : 'false') + '">Футзал</button>' +
            '<button type="button" data-tv-filter="programs" aria-pressed="' + (eventFilter === 'programs' ? 'true' : 'false') + '">Доккино и ОТР (' + allPrograms.length + ')</button>' +
          '</div>' +
        '</div>' +
        tableHtml +
      '</section>';

    rootEl.innerHTML =
      ctxHtml +
      qStripHtml +
      kpiCardsHtml +
      midHtml +
      analyticsRowHtml +
      eventsPanelHtml;
  }

  function openCard(cardId, state, data) {
    if (!cardId || typeof cardId !== 'string') return;
    if (cardId.startsWith('tvev:')) {
      openEventDrawer(cardId.slice(5), data);
    } else if (cardId.startsWith('tvcity:')) {
      openCityDrawer(cardId.slice(7), data);
    }
  }

  YMApp.registerTab('tv', { mount, render, openCard });
})();
