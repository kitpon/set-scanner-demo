/**
 * SET Scanner — Market Overview Tab (WP7)
 * Renders Daily Diff, 6-KPI Strip, 4-Investor Flow (1D/5D/20D/YTD + 60D SVG),
 * Risk-on vs Risk-off Sectors (Diverging Bars), and SET Top 10 & DELTA Impact Tracker.
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors (CSS custom properties only).
 * - Zero debug logging or browser dialog popups.
 * - All numbers formatted with components.js helpers + .num class.
 * - Every stock ticker clickable via renderTickerLink / [data-tk].
 */

import {
  DASH,
  el,
  fmtMoneyM,
  fmtNum,
  fmtPct,
  isNum,
  renderBadge,
  renderKpiStrip,
  renderPanel,
  renderQuadBadge,
  renderSortableTable,
  renderTickerLink,
  valSignClass,
} from '../components.js';
import { renderDivergingBarSvg, renderFlowCumulativeSvg } from '../charts.js';

const DISCLAIMER_TEXT = 'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน · ข้อมูลอ้างอิงจาก SETSMART EOD';

function renderTrendBadge(trend) {
  const norm = String(trend || '').toLowerCase();
  if (norm === 'uptrend') return renderBadge('Uptrend', 'up');
  if (norm === 'downtrend') return renderBadge('Downtrend', 'dn');
  if (norm === 'mixed') return renderBadge('Mixed', 'warn');
  return renderBadge(trend ? String(trend) : DASH, 'muted');
}

function renderTickerRow(label, tickers, tone) {
  const list = Array.isArray(tickers) ? tickers : [];
  return el(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'wrap',
        padding: '4px 0',
        borderBottom: '1px solid var(--line)',
      },
    },
    [
      renderBadge(label, tone),
      list.length > 0
        ? el(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } },
            list.map((tk) => renderTickerLink(tk, { chip: true }))
          )
        : el('span', { class: 'muted num' }, DASH),
    ]
  );
}

function renderMoversMiniTable(title, rows, tone) {
  const list = Array.isArray(rows) ? rows : [];
  return el('div', { class: 'chk-card' }, [
    el('h4', {}, [title, renderBadge(`${list.length} อันดับ`, tone)]),
    renderSortableTable({
      columns: [
        {
          key: 'tk',
          label: 'Ticker',
          render: (r) => renderTickerLink(r.tk),
        },
        {
          key: 'sector',
          label: 'Sector',
          render: (r) => renderBadge(r.sector || DASH, 'muted'),
        },
        {
          key: 'chg_1d',
          label: '1D %',
          numeric: true,
          render: (r) => el('span', { class: `num ${valSignClass(r.chg_1d)}` }, fmtPct(r.chg_1d, 1)),
        },
      ],
      rows: list,
      emptyText: 'ไม่มีข้อมูลความเคลื่อนไหว',
    }),
  ]);
}

function buildDailyDiffPanel(market) {
  const diff = market?.diff || {};
  const topIn = Array.isArray(diff.top_in) ? diff.top_in : [];
  const topOut = Array.isArray(diff.top_out) ? diff.top_out : [];
  const baseIn = Array.isArray(diff.base_in) ? diff.base_in : [];
  const baseOut = Array.isArray(diff.base_out) ? diff.base_out : [];
  const heroIn = Array.isArray(diff.hero_in) ? diff.hero_in : [];
  const sectorMoves = Array.isArray(diff.sector_moves) ? diff.sector_moves : [];
  const basePrev = isNum(diff.base_count_prev) ? diff.base_count_prev : null;
  const baseNow = isNum(diff.base_count_now) ? diff.base_count_now : null;
  const baseDelta = isNum(basePrev) && isNum(baseNow) ? baseNow - basePrev : null;

  const deltaText = isNum(baseDelta)
    ? `ฐาน ${fmtNum(basePrev, 0)} → ${fmtNum(baseNow, 0)} (${fmtNum(baseDelta, 0, { signed: true })})`
    : DASH;

  const diffKpis = renderKpiStrip([
    { label: 'เข้าตัวเด่น', value: fmtNum(topIn.length, 0, { signed: topIn.length > 0 }), tone: topIn.length > 0 ? 'pos' : '', sub: 'Quality-Flow Leaders ใหม่' },
    { label: 'หลุดตัวเด่น', value: fmtNum(topOut.length, 0), tone: topOut.length > 0 ? 'warn' : '', sub: 'ออกจากกลุ่มตัวเด่น' },
    { label: 'ผ่านฐานใหม่', value: fmtNum(baseIn.length, 0, { signed: baseIn.length > 0 }), tone: baseIn.length > 0 ? 'pos' : '', sub: deltaText },
    { label: 'หลุดฐาน', value: fmtNum(baseOut.length, 0), tone: baseOut.length > 0 ? 'neg' : '', sub: 'ออกจากเกณฑ์ฐาน' },
    { label: 'กลุ่มย้ายช่อง', value: fmtNum(sectorMoves.length, 0), tone: sectorMoves.length > 0 ? 'vino' : '', sub: 'เปลี่ยนช่อง RRG' },
  ]);

  const tickerChanges = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '12px' } }, [
    renderTickerRow('เข้าตัวเด่น', topIn, 'up'),
    renderTickerRow('หลุดตัวเด่น', topOut, 'warn'),
    renderTickerRow('ผ่านฐานใหม่', baseIn, 'up'),
    renderTickerRow('หลุดฐาน', baseOut, 'dn'),
    heroIn.length > 0 ? renderTickerRow('เข้า Hero ยืนยัน', heroIn, 'gold') : null,
    diff.hero_out?.length ? renderTickerRow('ออกจาก Hero ยืนยัน', diff.hero_out, 'warn') : null,
    diff.watch_in?.length ? renderTickerRow('เข้าเฝ้าดู · รอ NVDR', diff.watch_in, 'gold') : null,
    diff.watch_out?.length ? renderTickerRow('ออกจากกลุ่มรอ NVDR', diff.watch_out, 'muted') : null,
  ]);

  // Sector moves block
  const movesBlock = el('div', { class: 'chk-card', style: { marginBottom: '12px' } }, [
    el('h4', {}, ['กลุ่มธุรกิจที่ย้ายช่อง RRG วันนี้', el('span', { class: 'num muted' }, `${sectorMoves.length} กลุ่ม`)]),
    sectorMoves.length > 0
      ? el(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          sectorMoves.map((mv) =>
            el(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                  fontSize: '12px',
                },
              },
              [
                el('span', { class: 'strong' }, [
                  mv.name_th || mv.group || DASH,
                  ' ',
                  el('span', { class: 'muted num' }, mv.group || ''),
                ]),
                el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } }, [
                  renderQuadBadge(mv.from),
                  el('span', { class: 'muted' }, '→'),
                  renderQuadBadge(mv.to),
                ]),
              ]
            )
          )
        )
      : el('div', { class: 'muted' }, 'ไม่มีกลุ่มธุรกิจย้ายช่อง RRG ในวันนี้'),
  ]);

  const moversSplit = el('div', { class: 'split' }, [
    renderMoversMiniTable('Top 5 ปรับตัวขึ้นแรง (Gainers)', diff.gainers_top5, 'up'),
    renderMoversMiniTable('Top 5 ปรับตัวลงแรง (Losers)', diff.losers_top5, 'dn'),
  ]);

  return renderPanel({
    title: 'วันนี้เปลี่ยนอะไร (Daily Diff)',
    subtitle: `เทียบ ${diff.prev_date || DASH} → ${market?.asof_date || DASH}`,
    variant: 'vino',
    collapsible: true,
    open: true,
    right: el('span', { class: 'panel-head-sub num' }, `${deltaText} · คลิกเพื่อย่อ/ขยาย`),
    body: [diffKpis, tickerChanges, movesBlock, moversSplit],
  });
}

function buildMainKpiStrip(market, meta) {
  const b = market?.breadth || {};
  const setB = b.set || {};
  const maiB = b.mai || {};
  const bc = b.benchmark_compare || {};
  const flow = market?.investor_flow || {};
  const d1F = flow?.summary_m?.d1?.foreign;
  const d20F = flow?.summary_m?.d20?.foreign;
  const ytdF = flow?.summary_m?.ytd?.foreign;

  const setGt200Pct = isNum(setB.n) && setB.n > 0 && isNum(setB.gt_sma200) ? (setB.gt_sma200 / setB.n) * 100 : null;
  const maiGt200Pct = isNum(maiB.n) && maiB.n > 0 && isNum(maiB.gt_sma200) ? (maiB.gt_sma200 / maiB.n) * 100 : null;
  const setClose = meta?.set_index?.close;
  const set1d = meta?.set_index?.chg_1d_pct;
  const setVal = meta?.set_index?.turnover_m;

  return renderKpiStrip([
    {
      label: 'SET Index',
      value: fmtNum(setClose, 2),
      tone: valSignClass(set1d),
      sub: `1D ${fmtPct(set1d, 2)} · มูลค่า ${fmtMoneyM(setVal, 0)}`,
    },
    {
      label: 'SET ex-DELTA (3M)',
      value: fmtPct(bc.set_ex_delta_3m, 1),
      tone: valSignClass(bc.set_ex_delta_3m),
      sub: `SET ${fmtPct(bc.set_3m, 1)} · Liquid EW ${fmtPct(bc.liquid_ew_3m, 1)}`,
    },
    {
      label: 'SET > SMA200 · Scanner',
      value: fmtPct(setGt200Pct, 1, { signed: false }),
      tone: isNum(setGt200Pct) ? (setGt200Pct >= 50 ? 'pos' : setGt200Pct < 35 ? 'neg' : 'warn') : '',
      sub: `${fmtNum(setB.gt_sma200, 0)}/${fmtNum(setB.n, 0)} ตัว · ใกล้ 52H: ${fmtNum(setB.near_52h, 0)} · ใกล้ 52L: ${fmtNum(setB.near_52l, 0)}`,
    },
    {
      label: 'mai > SMA200 · Scanner',
      value: fmtPct(maiGt200Pct, 1, { signed: false }),
      tone: isNum(maiGt200Pct) ? (maiGt200Pct >= 50 ? 'pos' : maiGt200Pct < 35 ? 'neg' : 'warn') : '',
      sub: `${fmtNum(maiB.gt_sma200, 0)}/${fmtNum(maiB.n, 0)} ตัว · ลง >30%: ${fmtNum(maiB.dd_30, 0)}`,
    },
    {
      label: 'Sectors ชนะ SET (3M)',
      value: `${fmtNum(b.sectors_beat_3m, 0)}/${fmtNum(b.sectors_total, 0)}`,
      tone: isNum(b.sectors_beat_3m) && isNum(b.sectors_total) && b.sectors_beat_3m >= b.sectors_total / 2 ? 'pos' : 'warn',
      sub: `>SMA200: ${fmtNum(b.sectors_gt_sma200, 0)} กลุ่ม · Gap ${fmtPct(b.leader_laggard_gap_3m, 1, { signed: false })}`,
    },
    {
      label: 'Foreign Flow 20D',
      value: fmtMoneyM(d20F, 0, { signed: true }),
      tone: valSignClass(d20F),
      sub: `1D ${fmtMoneyM(d1F, 0, { signed: true })} · YTD ${fmtMoneyM(ytdF, 0, { signed: true })}`,
    },
  ]);
}

function buildInvestorFlowPanel(market) {
  const flow = market?.investor_flow || {};
  const sum = flow.summary_m || {};

  const groups = [
    { key: 'inst',    name: 'สถาบันในประเทศ', en: 'Inst' },
    { key: 'prop',    name: 'บัญชี บล.',       en: 'Prop' },
    { key: 'foreign', name: 'นักลงทุนต่างชาติ', en: 'Foreign' },
    { key: 'retail',  name: 'รายย่อยในประเทศ', en: 'Retail' },
  ];

  const rows = groups.map((g) => ({
    label: g.name,
    en: g.en,
    d1: sum.d1?.[g.key] ?? null,
    d5: sum.d5?.[g.key] ?? null,
    d20: sum.d20?.[g.key] ?? null,
    ytd: sum.ytd?.[g.key] ?? null,
  }));

  const flowCell = (v) => el('span', { class: `num ${valSignClass(v)}` }, fmtMoneyM(v, 0, { signed: true, unit: '' }));

  const table = renderSortableTable({
    columns: [
      {
        key: 'label',
        label: 'กลุ่มนักลงทุน',
        sortable: false,
        render: (r) => el('span', {}, [el('strong', { class: 'strong' }, r.label), ' ', el('span', { class: 'muted' }, r.en)]),
      },
      { key: 'd1',  label: '1D (ลบ.)',  numeric: true, sortable: false, render: (r) => flowCell(r.d1) },
      { key: 'd5',  label: '5D (ลบ.)',  numeric: true, sortable: false, render: (r) => flowCell(r.d5) },
      { key: 'd20', label: '20D (ลบ.)', numeric: true, sortable: false, render: (r) => flowCell(r.d20) },
      { key: 'ytd', label: 'YTD (ลบ.)', numeric: true, sortable: false, render: (r) => flowCell(r.ytd) },
    ],
    rows,
  });

  const warningBanner = flow.missing_days_warning
    ? el(
        'div',
        { class: 'flowbanner' },
        `หมายเหตุข้อมูลกระแสเงินทุน: วันที่ล่าสุดของข้อมูลยอดซื้อขายแยกกลุ่มนักลงทุน (${flow.set_latest_date || DASH}) ยังไม่ตรงกับวันหลักของรายงาน (${market?.asof_date || DASH})`
      )
    : null;

  const chart = renderFlowCumulativeSvg(flow.series_60d || []);

  return renderPanel({
    title: 'ยอดซื้อขาย 4 กลุ่มนักลงทุน (SET)',
    subtitle: `ข้อมูล ณ ${flow.set_latest_date || market?.asof_date || DASH}`,
    variant: 'vino',
    body: [warningBanner, table, chart],
  });
}

function buildRiskSectorsPanel(market) {
  const risk = market?.risk_regime_sectors || {};
  const cyclical = Array.isArray(risk.cyclical) ? risk.cyclical : [];
  const defensive = Array.isArray(risk.defensive) ? risk.defensive : [];
  const allVals = [...cyclical, ...defensive].map((r) => (isNum(r.r3m_vs_set) ? Math.abs(r.r3m_vs_set) : 0));
  const sharedMaxAbs = Math.max(8, ...allVals) * 1.15;

  const gt200List = Array.isArray(market?.breadth?.sectors_gt_sma200_list) ? market.breadth.sectors_gt_sma200_list : [];

  const body = [
    risk.verdict_th ? el('div', { class: 'flowbanner' }, risk.verdict_th) : null,
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
      el('div', {}, [
        el(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '4px',
              paddingBottom: '3px',
              borderBottom: '1px solid var(--line)',
            },
          },
          [
            el('strong', { class: 'strong', style: { fontSize: '11.5px' } }, 'กลุ่มตั้งรับ (Defensive Sectors · 3M vs SET)'),
            el('span', { class: 'muted num', style: { fontSize: '11px' } }, `${defensive.filter((x) => isNum(x.r3m_vs_set) && x.r3m_vs_set > 0).length}/${defensive.length} ชนะ SET`),
          ]
        ),
        renderDivergingBarSvg(defensive, { maxAbs: sharedMaxAbs, title: 'Defensive Sectors 3M vs SET' }),
      ]),
      el('div', {}, [
        el(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '4px',
              paddingBottom: '3px',
              borderBottom: '1px solid var(--line)',
            },
          },
          [
            el('strong', { class: 'strong', style: { fontSize: '11.5px' } }, 'กลุ่มวัฏจักร (Cyclical Sectors · 3M vs SET)'),
            el('span', { class: 'muted num', style: { fontSize: '11px' } }, `${cyclical.filter((x) => isNum(x.r3m_vs_set) && x.r3m_vs_set > 0).length}/${cyclical.length} ชนะ SET`),
          ]
        ),
        renderDivergingBarSvg(cyclical, { maxAbs: sharedMaxAbs, title: 'Cyclical Sectors 3M vs SET' }),
      ]),
    ]),
    gt200List.length > 0
      ? el(
          'div',
          { style: { marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--line)', fontSize: '11.5px' } },
          [
            el('div', { class: 'muted', style: { marginBottom: '5px' } }, `กลุ่มที่ดัชนีเหนือ SMA200 (${gt200List.length} กลุ่ม):`),
            el(
              'div',
              { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
              gt200List.map((sym) => renderBadge(sym, 'up'))
            ),
          ]
        )
      : null,
  ];

  return renderPanel({
    title: 'Risk-on vs Risk-off (Thai Sectors)',
    subtitle: 'ผลตอบแทน 3 เดือนเทียบ SET',
    body,
  });
}

function buildTop10Panel(market) {
  const tracker = market?.top10_tracker || {};
  const rows = Array.isArray(tracker.rows) ? tracker.rows : [];

  const pctCell = (v) => el('span', { class: `num ${valSignClass(v)}` }, fmtPct(v, 1));

  const table = renderSortableTable({
    columns: [
      {
        key: 'tk',
        label: 'Ticker',
        render: (r) => renderTickerLink(r.tk),
      },
      {
        key: 'sector',
        label: 'Sector',
        render: (r) => renderBadge(r.sector || DASH, 'muted'),
      },
      {
        key: 'weight_pct',
        label: 'Weight %',
        numeric: true,
        render: (r) => fmtPct(r.weight_pct, 1, { signed: false }),
      },
      {
        key: 'mcap_bn',
        label: 'M.Cap (พันลบ.)',
        numeric: true,
        render: (r) => fmtNum(r.mcap_bn, 1),
      },
      {
        key: 'px',
        label: 'ราคา',
        numeric: true,
        render: (r) => fmtNum(r.px, 2),
      },
      { key: 'w1',  label: '1W %',  numeric: true, render: (r) => pctCell(r.w1) },
      { key: 'm1',  label: '1M %',  numeric: true, render: (r) => pctCell(r.m1) },
      { key: 'm3',  label: '3M %',  numeric: true, render: (r) => pctCell(r.m3) },
      { key: 'ytd', label: 'YTD %', numeric: true, render: (r) => pctCell(r.ytd) },
      {
        key: 'nvdr_20d_m',
        label: 'NVDR 20D (ลบ.)',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.nvdr_20d_m)}` }, fmtMoneyM(r.nvdr_20d_m, 0, { signed: true, unit: '' })),
      },
      {
        key: 'trend',
        label: 'Trend',
        align: 'center',
        render: (r) => renderTrendBadge(r.trend),
      },
    ],
    rows,
    defaultSort: { key: 'weight_pct', dir: 'desc' },
    emptyText: 'ไม่มีข้อมูล SET Top 10',
  });

  const note = tracker.delta_distortion_note
    ? el('div', { class: 'flowbanner' }, tracker.delta_distortion_note)
    : null;

  return renderPanel({
    title: 'SET Top 10 & DELTA Impact Tracker',
    subtitle: 'ติดตามน้ำหนักหุ้นใหญ่และการบิดเบือนดัชนี',
    body: [note, table],
  });
}

function buildGlobalMacroStrip(market) {
  const macro = market?.global_macro;
  if (!macro || macro.enabled !== true) return null;
  const items = Array.isArray(macro.items) ? macro.items : [];
  if (items.length === 0) return null;

  const strip = el('div', { class: 'strip macro-strip' });
  for (const item of items) {
    const dp = isNum(item.dp) ? item.dp : 2;
    const valStr = fmtNum(item.value, dp, {
      prefix: item.prefix || '',
      suffix: item.suffix || '',
    });
    const chgCls = valSignClass(item.chg_1d_pct);
    strip.appendChild(
      el('div', { class: 'stat' }, [
        el('span', { class: 'k' }, item.label || item.id || DASH),
        el('span', { class: 'v num' }, valStr),
        el('span', { class: 'sub' }, [
          '1D ',
          el('span', { class: `num strong ${chgCls}` }, fmtPct(item.chg_1d_pct, 2)),
        ]),
      ])
    );
  }

  return el('section', { class: 'macro-strip-wrap', 'aria-label': 'ภาวะตลาดโลกข้ามคืน (Global Overnight Macro)' }, [
    el('div', { class: 'macro-strip-head' }, [
      el('span', { class: 'macro-title' }, 'ภาวะตลาดโลกข้ามคืน (Global Overnight Macro)'),
      el('span', { class: 'num' }, `ณ ${macro.asof || DASH} · แหล่งข้อมูล: ${macro.source || 'Yahoo Finance'}`),
    ]),
    strip,
  ]);
}

function formatExecutivesBrief(executives, txCount) {
  const list = Array.isArray(executives) ? executives.filter(Boolean) : [];
  const countPart = isNum(txCount) ? `${fmtNum(txCount, 0)} รายการ` : '';
  if (list.length === 0) return countPart || DASH;
  const first = list[0];
  const more = list.length > 1 ? ` +${list.length - 1} ท่าน` : '';
  return countPart ? `${first}${more} (${countPart})` : `${first}${more}`;
}

function buildInsiderTable(rows, sideTone, emptyText) {
  const list = Array.isArray(rows) ? rows.slice(0, 6) : [];
  return renderSortableTable({
    columns: [
      {
        key: 'tk',
        label: 'Ticker',
        render: (r) => renderTickerLink(r.tk),
      },
      {
        key: 'net_m',
        label: 'สุทธิ (ลบ.)',
        numeric: true,
        render: (r) =>
          el('span', { class: `num strong ${valSignClass(r.net_m)}` }, fmtMoneyM(r.net_m, 2, { signed: true, unit: '' })),
      },
      {
        key: 'executives',
        label: 'ผู้รายงาน / จำนวนรายการ',
        sortable: false,
        render: (r) => {
          const execs = Array.isArray(r.executives) ? r.executives.filter(Boolean) : [];
          return el(
            'span',
            {
              class: 'muted',
              style: { fontSize: '11px' },
              title: execs.join(', '),
            },
            formatExecutivesBrief(execs, r.tx_count)
          );
        },
      },
      {
        key: 'latest_date',
        label: 'วันที่ล่าสุด',
        align: 'right',
        render: (r) => el('span', { class: 'num muted nowrap' }, r.latest_date || DASH),
      },
    ],
    rows: list,
    defaultSort: { key: 'net_m', dir: sideTone === 'dn' ? 'asc' : 'desc' },
    emptyText,
  });
}

function buildForm59Panel(market) {
  const ins = market?.insider_59_2;
  if (!ins || ins.enabled !== true) return null;

  const buys = Array.isArray(ins.top_buys) ? ins.top_buys : [];
  const sells = Array.isArray(ins.top_sells) ? ins.top_sells : [];

  const miniKpis = el('div', { class: 'p2-mini-kpis' }, [
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'ซื้อรวม (ลบ.)'),
      el('span', { class: 'v pos' }, fmtMoneyM(ins.total_buy_m, 2, { signed: isNum(ins.total_buy_m) && ins.total_buy_m > 0, unit: '' })),
    ]),
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'ขายรวม (ลบ.)'),
      el('span', { class: 'v neg' }, isNum(ins.total_sell_m) && ins.total_sell_m > 0 ? fmtMoneyM(-Math.abs(ins.total_sell_m), 2, { signed: true, unit: '' }) : fmtNum(0, 2)),
    ]),
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'สุทธิทั้งหมด (ลบ.)'),
      el('span', { class: `v ${valSignClass(ins.net_m)}` }, fmtMoneyM(ins.net_m, 2, { signed: true, unit: '' })),
    ]),
  ]);

  const body = [
    miniKpis,
    el('div', { class: 'p2-subhead' }, [
      el('span', {}, 'ผู้บริหารซื้อสุทธิสูงสุด (Top Buys)'),
      renderBadge(`${buys.length} หลักทรัพย์`, 'up'),
    ]),
    buildInsiderTable(buys, 'up', 'ไม่มีรายการผู้บริหารซื้อสุทธิในรอบล่าสุด'),
    el('div', { class: 'p2-subhead' }, [
      el('span', {}, 'ผู้บริหารขายสุทธิสูงสุด (Top Sells)'),
      renderBadge(`${sells.length} หลักทรัพย์`, 'dn'),
    ]),
    buildInsiderTable(sells, 'dn', 'ไม่มีรายการผู้บริหารขายสุทธิในรอบล่าสุด'),
  ];

  return renderPanel({
    title: 'ผู้บริหารซื้อ–ขาย (แบบ 59-2)',
    subtitle: `ณ ${ins.asof_date || DASH} · ${fmtNum(ins.total_tx, 0)} รายการ`,
    variant: 'vino',
    right: renderBadge(`สุทธิ ${fmtMoneyM(ins.net_m, 1, { signed: true })}`, isNum(ins.net_m) && ins.net_m > 0 ? 'up' : isNum(ins.net_m) && ins.net_m < 0 ? 'dn' : 'muted'),
    body,
  });
}

function buildCashBalancePanel(market) {
  const cb = market?.cash_balance;
  if (!cb || cb.enabled !== true) return null;

  const watchList = Array.isArray(cb.watch_list) ? cb.watch_list : [];
  const atRisk = isNum(cb.at_risk_count) ? cb.at_risk_count : 0;
  const notable = isNum(cb.notable_count) ? cb.notable_count : 0;

  const miniKpis = el('div', { class: 'p2-mini-kpis' }, [
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'เข้าข่ายเสี่ยงสูง (T1–T3)'),
      el('span', { class: `v ${atRisk > 0 ? 'neg' : 'pos'}` }, `${fmtNum(atRisk, 0)} ตัว`),
    ]),
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'น่าจับตา (Notable)'),
      el('span', { class: `v ${notable > 0 ? 'warn-txt' : ''}` }, `${fmtNum(notable, 0)} ตัว`),
    ]),
    el('div', { class: 'p2-mini-kpi' }, [
      el('span', { class: 'k' }, 'หุ้นสามัญ Watch-List'),
      el('span', { class: 'v' }, `${fmtNum(watchList.length, 0)} ตัว`),
    ]),
  ]);

  const rows = watchList.map((w) => {
    const progressPct = isNum(w.turnover_progress_pct)
      ? w.turnover_progress_pct
      : isNum(w.progress_pct)
        ? w.progress_pct
        : null;
    return {
      ...w,
      progress_val: progressPct,
    };
  });

  const table = renderSortableTable({
    columns: [
      {
        key: 'tk',
        label: 'Ticker',
        render: (r) => renderTickerLink(r.tk),
      },
      {
        key: 'progress_val',
        label: 'Turnover Progress',
        numeric: true,
        render: (r) => {
          if (!isNum(r.progress_val)) return el('span', { class: 'muted num' }, DASH);
          const pct = Math.max(0, Math.min(100, r.progress_val));
          return el('div', { class: 'cb-progress' }, [
            el('div', { class: 'cb-track' }, [
              el('div', {
                class: `cb-fill${pct >= 60 ? ' is-high' : ''}`,
                style: { width: `${pct.toFixed(1)}%` },
              }),
            ]),
            el('span', { class: `num ${pct >= 60 ? 'neg' : ''}` }, fmtPct(r.progress_val, 1, { signed: false })),
          ]);
        },
      },
      {
        key: 'hit_pe',
        label: 'เกณฑ์ที่แตะ',
        sortable: false,
        render: (r) => {
          const pills = [];
          if (r.hit_pe) pills.push(renderBadge('P/E', 'warn'));
          if (r.hit_value) pills.push(renderBadge('Value', 'warn'));
          if (pills.length === 0) return el('span', { class: 'muted' }, DASH);
          return el('span', { style: { display: 'inline-flex', gap: '4px', flexWrap: 'wrap' } }, pills);
        },
      },
      {
        key: 'avg_val_m',
        label: 'มูลค่าเฉลี่ย (ลบ.)',
        numeric: true,
        render: (r) => fmtNum(r.avg_val_m, 1),
      },
      {
        key: 'status',
        label: 'สถานะ',
        align: 'center',
        render: (r) => {
          const st = String(r.status || 'NORMAL').toUpperCase();
          const tone = st === 'NORMAL' ? 'muted' : 'dn';
          return renderBadge(st, tone);
        },
      },
    ],
    rows,
    defaultSort: { key: 'progress_val', dir: 'desc' },
    emptyText: 'ไม่มีหุ้นสามัญในรายการเฝ้าระวัง Cash Balance',
  });

  return renderPanel({
    title: 'เฝ้าระวัง Cash Balance (T1–T3)',
    subtitle: `ณ ${cb.asof_date || DASH} · เฉพาะหุ้นสามัญ (คัด Warrant ออก)`,
    variant: 'gold',
    right: atRisk > 0 ? renderBadge(`เสี่ยงสูง ${atRisk} ตัว`, 'dn') : renderBadge('ปกติ (0 เสี่ยงสูง)', 'up'),
    body: [miniKpis, table],
  });
}

/**
 * Render the Market Overview view into container.
 * @param {HTMLElement} container
 * @param {Record<string, any>} ctx
 */
export async function render(container, ctx) {
  const market = await ctx.loadJson('market.json');
  container.textContent = '';

  container.appendChild(buildDailyDiffPanel(market));

  const macroStrip = buildGlobalMacroStrip(market);
  if (macroStrip) container.appendChild(macroStrip);

  container.appendChild(buildMainKpiStrip(market, ctx.meta));
  container.appendChild(el('a',{href:'#breadth',class:'br-market-link'},
    'ดู Market Breadth พร้อมตัวหารแยกตามเส้นเฉลี่ยและกลุ่มหุ้น →'));
  container.appendChild(
    el('div', { class: 'split' }, [
      buildInvestorFlowPanel(market),
      buildRiskSectorsPanel(market),
    ])
  );
  container.appendChild(buildTop10Panel(market));

  const form59Panel = buildForm59Panel(market);
  const cbPanel = buildCashBalancePanel(market);
  if (form59Panel && cbPanel) {
    container.appendChild(el('div', { class: 'split' }, [form59Panel, cbPanel]));
  } else if (form59Panel) {
    container.appendChild(form59Panel);
  } else if (cbPanel) {
    container.appendChild(cbPanel);
  }

  container.appendChild(el('p', { class: 'disclaimer' }, DISCLAIMER_TEXT));
}
