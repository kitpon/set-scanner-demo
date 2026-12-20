/**
 * SET Scanner — Dual-Engine Screener & 8-Year Track Record View (WP7)
 * Engine 1: Thai Quality-Flow Leaders (Regime-aware, 3 Liquidity Tiers, <= 9 Cards, 3-Subtab Table)
 * Engine 2: Rebound Watch · Hero of the Weak (+ NVDR) & 4 Thai Red Flags Sector Audit
 * Track Record: Historical simulation including delisted stocks (Signal Buckets, IS vs OOS Portfolios, Recent Signals)
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors (CSS custom properties only).
 * - Zero debug logging or browser dialog popups.
 * - All numbers formatted via components.js helpers with .num class.
 * - Every ticker clickable via renderTickerLink / [data-tk].
 */

import {
  DASH,
  el,
  fmtMoneyM,
  fmtNum,
  fmtPct,
  isNum,
  renderBadge,
  renderFlowBadge,
  renderKpiStrip,
  renderPanel,
  renderRangeBar,
  renderSortableTable,
  renderSparklineSvg,
  renderStatusBadge,
  renderTickerLink,
  valSignClass,
} from '../components.js';

const TIER_OPTIONS = [
  { key: 'high',     label: 'สถาบัน (>= 50 ลบ.)' },
  { key: 'standard', label: 'มาตรฐาน (>= 10 ลบ.)' },
  { key: 'broad',    label: 'กว้าง (>= 3 ลบ.)' },
];

const FOUR_RED_FLAGS = [
  {
    label: 'ผลประกอบการ',
    value: 'TTM NP > 0',
    sub: 'กำไรสุทธิ 4 ไตรมาสเป็นบวกและผ่านเกณฑ์การเติบโต',
  },
  {
    label: 'งบดุลและกระแสเงินสด',
    value: 'D/E · FCF · ROE',
    sub: 'กลุ่มการเงินตรวจ ROE กลุ่มอื่นตรวจ D/E และหนี้สุทธิคู่กับ FCF',
  },
  {
    label: 'มูลค่า',
    value: 'P/E <= 30x',
    sub: 'ยกเว้น P/BV ต่ำตามเกณฑ์และกำไรสุทธิ 4 ไตรมาสเป็นบวก',
  },
  {
    label: 'การเพิ่มจำนวนหุ้น',
    value: 'Dilution ต่ำ',
    sub: 'ตรวจจำนวนหุ้นที่เพิ่มขึ้นในรอบ 12 เดือนเมื่อมีข้อมูล',
  },
];

const DISCLAIMER_TEXT = 'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน · ผลทดสอบย้อนหลังไม่เป็นการรับประกันผลตอบแทนในอนาคต';

function renderInsiderBadge(ins) {
  if (!ins || typeof ins !== 'object') return null;
  const side = String(ins.side || '').toLowerCase();
  if (side !== 'buy' && side !== 'sell' && side !== 'mixed') return null;
  let label;
  let tone;
  if (side === 'buy') {
    label = `59-2 ซื้อ ${fmtMoneyM(ins.net_m, 1, { signed: true })}`;
    tone = 'up';
  } else if (side === 'sell') {
    label = `59-2 ขาย ${fmtMoneyM(ins.net_m, 1, { signed: true })}`;
    tone = 'dn';
  } else {
    label = `59-2 สุทธิ ${fmtMoneyM(ins.net_m, 1, { signed: true })}`;
    tone = 'warn';
  }
  const badge = renderBadge(label, tone);
  const execs = Array.isArray(ins.executives) ? ins.executives.filter(Boolean).join(', ') : '';
  badge.title = `แบบ 59-2 (${ins.latest_date || DASH})${execs ? ` · ${execs}` : ''}`;
  return badge;
}

function renderCashBalanceBadge(cb) {
  if (!cb || typeof cb !== 'object') return null;
  const st = String(cb.status || 'NORMAL').toUpperCase();
  const prog = isNum(cb.progress_pct) ? cb.progress_pct : isNum(cb.turnover_progress_pct) ? cb.turnover_progress_pct : null;
  const isHighRisk = st !== 'NORMAL' || (isNum(prog) && prog >= 50);
  const label = st !== 'NORMAL' ? `CB ${st}` : 'CB เฝ้าระวัง';
  const badge = renderBadge(label, isHighRisk ? 'dn' : 'warn');
  badge.title = cb.reason || `Cash Balance (${st}${isNum(prog) ? ` · Turnover ${fmtPct(prog, 1, { signed: false })}` : ''})`;
  return badge;
}

function renderDeepHintButton(tk, rec) {
  if (!rec || !rec.deep) return null;
  return el(
    'button',
    {
      type: 'button',
      class: 'deep-hint-btn',
      dataset: { tk },
      title: `คลิกเพื่อเปิดภาพรวมเชิงลึกของ ${tk}`,
    },
    'มีภาพรวมเชิงลึก ↗'
  );
}

function buildLeaderCard(tk, rec, ctx) {
  const starred = typeof ctx.isStarred === 'function' && ctx.isStarred(tk);
  const fund = rec.fund || {};
  const isBank = Boolean(fund.is_bank);

  const headRow = el(
    'div',
    { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' } },
    [
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
        renderTickerLink(tk),
        starred ? el('span', { style: { color: 'var(--star)' }, title: 'อยู่ในรายการโปรด' }, '★') : null,
        renderBadge(rec.sec || DASH, 'muted'),
      ]),
      renderFlowBadge(rec.flow_badge),
    ]
  );

  const p2Insider = renderInsiderBadge(rec.insider_59_2);
  const p2Cb = renderCashBalanceBadge(rec.cash_balance);
  const p2Deep = renderDeepHintButton(tk, rec);
  const p2Strip =
    p2Insider || p2Cb || p2Deep
      ? el('div', { class: 'card-p2-strip' }, [
          el('div', { class: 'card-p2-badges' }, [p2Insider, p2Cb]),
          p2Deep,
        ])
      : null;

  const priceRow = el(
    'div',
    { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
    [
      el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '6px' } }, [
        el('span', { class: 'num strong', style: { fontSize: '18px' } }, fmtNum(rec.px, 2)),
        el('span', { class: `num ${valSignClass(rec.chg_1d)}`, style: { fontSize: '12px', fontWeight: '600' } }, fmtPct(rec.chg_1d, 1)),
      ]),
      el(
        'span',
        {
          class: 'muted',
          style: {
            fontSize: '11px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '175px',
          },
          title: rec.n_th || rec.n_en || tk,
        },
        rec.n_th || rec.n_en || DASH
      ),
    ]
  );

  const metricsRow = el('div', { class: 'nvdr-grid' }, [
    el('div', { class: 'kv-mini' }, [
      el('span', { class: 'k' }, 'ห่าง 52W High'),
      el('span', { class: `v num ${valSignClass(rec.from_hi)}` }, fmtPct(rec.from_hi, 1)),
    ]),
    el('div', { class: 'kv-mini' }, [
      el('span', { class: 'k' }, 'NVDR 20D'),
      el('span', { class: `v num ${valSignClass(rec.nvdr_20d_m)}` }, fmtMoneyM(rec.nvdr_20d_m, 1, { signed: true, unit: '' })),
    ]),
    el('div', { class: 'kv-mini' }, [
      el('span', { class: 'k' }, '6M vs SET'),
      el('span', { class: `v num ${valSignClass(rec.x6)}` }, fmtPct(rec.x6, 1)),
    ]),
  ]);

  const sparkBox = el('div', { class: 'spark-box', style: { padding: '6px 8px' } }, [
    renderSparklineSvg(rec.sp || [], {
      width: 240,
      height: 52,
      sma: isNum(rec.s100) ? rec.s100 : null,
      ariaLabel: `กราฟราคา 6 เดือน ${tk}`,
    }),
    el('div', { class: 'spark-legend' }, [
      el('span', {}, 'ราคา 6 เดือน · เส้นประ SMA100'),
      el('span', { class: 'num' }, `SMA100 ${fmtNum(rec.s100, 2)}`),
    ]),
  ]);

  // Collapsible details: Business, Bank-aware Fundamentals, & Base+Leader Checklists
  const chkBase = Array.isArray(rec.chk_base) ? rec.chk_base : [];
  const chkLeader = Array.isArray(rec.chk_leader) ? rec.chk_leader : [];
  const allChecks = [...chkBase, ...chkLeader];
  const passCount = allChecks.filter((c) => Array.isArray(c) && c[1]).length;

  const fundLine = isBank
    ? `งบ ${fund.asof_q || DASH} (Bank-aware): กำไรสุทธิ YoY ${fmtPct(fund.np_yoy, 1)} · ROE ${fmtPct(fund.roe, 1, { signed: false })} · P/BV ${fmtNum(fund.pbv, 2)}x · ปันผล ${fmtPct(fund.div_yield, 1, { signed: false })}`
    : `งบ ${fund.asof_q || DASH}: รายได้ YoY ${fmtPct(fund.rev_yoy, 1)} · กำไร YoY ${fmtPct(fund.np_yoy, 1)} · P/E ${fmtNum(fund.pe, 1)}x · ROE ${fmtPct(fund.roe, 1, { signed: false })} · ปันผล ${fmtPct(fund.div_yield, 1, { signed: false })}`;

  const details = el(
    'details',
    {
      style: {
        borderTop: '1px solid var(--line)',
        paddingTop: '6px',
        fontSize: '11.5px',
      },
    },
    [
      el(
        'summary',
        {
          style: {
            cursor: 'pointer',
            fontWeight: '600',
            color: 'var(--ink-strong)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          },
        },
        [
          'ธุรกิจ · งบการเงิน & เกณฑ์คัดกรอง',
          el('span', { class: 'num pos' }, `${passCount}/${allChecks.length} ผ่าน`),
        ]
      ),
      el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' } }, [
        rec.biz_th ? el('div', { class: 'muted' }, rec.biz_th) : null,
        el('div', { class: 'num', style: { fontSize: '11px', color: 'var(--ink-strong)' } }, fundLine),
        allChecks.length > 0
          ? el(
              'ul',
              { class: 'chk-list' },
              allChecks.map(([lbl, ok]) =>
                el('li', {}, [
                  el('span', { class: `chk-ico ${ok ? 'pass' : 'fail'}` }, ok ? '✓' : '✗'),
                  el('span', {}, lbl),
                ])
              )
            )
          : null,
      ]),
    ]
  );

  return el('article', { class: 'card' }, [headRow, p2Strip, priceRow, metricsRow, sparkBox, details]);
}

function buildEngine1Panel(scanner, tier, local, ctx, redraw) {
  const dict = ctx.stocks?.s || {};
  const leaders = Array.isArray(tier?.top_leaders) ? tier.top_leaders.slice(0, 9) : [];
  const passCapped = Array.isArray(tier?.pass_capped) ? tier.pass_capped : [];
  const basePass = Array.isArray(tier?.base_pass) ? tier.base_pass : [];
  const watchMa = Array.isArray(tier?.watch_ma) ? tier.watch_ma : [];
  const excluded = Array.isArray(tier?.excluded_for_fund_or_nvdr) ? tier.excluded_for_fund_or_nvdr : [];
  const criteria = scanner?.criteria_summary || {};
  const isBear = String(scanner?.regime_code || '').toUpperCase() === 'BEAR';

  // 1. Leader Cards Grid (<= 9 cards)
  const cardsSection =
    leaders.length > 0
      ? el(
          'div',
          { class: 'cards-grid', style: { marginBottom: '12px' } },
          leaders.map((tk) => buildLeaderCard(tk, dict[tk] || { sec: DASH }, ctx))
        )
      : el(
          'div',
          { class: 'wl-empty', style: { marginBottom: '12px' } },
          'ไม่มีหุ้นที่ผ่านเกณฑ์ตัวเด่นครบทุกข้อในระดับสภาพคล่องนี้ — สามารถสลับระดับสภาพคล่องหรือดูรายการผ่านเกณฑ์ฐานด้านล่าง'
        );

  // 2. Transparency notes (pass_capped + excluded_for_fund_or_nvdr)
  const notesWrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' } });

  if (passCapped.length > 0) {
    notesWrap.appendChild(
      el(
        'div',
        {
          class: 'kv-mini',
          style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' },
        },
        [
          renderBadge('ผ่านครบแต่ติดเพดาน <=2/กลุ่ม', 'gold'),
          ...passCapped.map((tk) => renderTickerLink(tk, { chip: true })),
        ]
      )
    );
  }

  if (excluded.length > 0) {
    notesWrap.appendChild(
      el('div', { class: 'flowbanner', style: { flexDirection: 'column', gap: '5px', marginBottom: '0' } }, [
        el('strong', { class: 'strong' }, `ความโปร่งใส: ผ่านเกณฑ์เทคนิคแต่ถูกคัดออกจากตัวเด่นเพราะงบการเงินหรือ NVDR (${excluded.length} ตัว)`),
        el(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          excluded.map((ex) =>
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' } }, [
              renderTickerLink(ex.tk, { chip: true }),
              el('span', {}, ex.reason_th || DASH),
            ])
          )
        ),
      ])
    );
  }

  // 3. Criteria Explanation Box (collapsible)
  const baseRules = Array.isArray(criteria.base_rules_th) ? criteria.base_rules_th : [];
  const leaderRules = Array.isArray(criteria.leader_rules_th) ? criteria.leader_rules_th : [];
  const criteriaBox = el(
    'details',
    {
      class: 'chk-card',
      style: { marginBottom: '12px' },
    },
    [
      el(
        'summary',
        { style: { cursor: 'pointer', fontWeight: '700', fontSize: '12px', color: 'var(--ink-strong)' } },
        `ดูเกณฑ์การคัดกรอง Engine 1 (เกณฑ์ฐาน ${baseRules.length} ข้อ + เกณฑ์ตัวเด่น ${leaderRules.length} ข้อ)`
      ),
      el('div', { class: 'chk-cols', style: { marginTop: '8px' } }, [
        el('div', { class: 'kv-mini' }, [
          el('div', { class: 'strong', style: { marginBottom: '4px', fontSize: '11.5px' } }, 'เกณฑ์ฐาน (Base Momentum)'),
          el(
            'ul',
            { class: 'chk-list' },
            baseRules.map((r) => el('li', {}, [el('span', { class: 'chk-ico pass' }, '•'), el('span', {}, r)]))
          ),
        ]),
        el('div', { class: 'kv-mini' }, [
          el('div', { class: 'strong', style: { marginBottom: '4px', fontSize: '11.5px' } }, 'เกณฑ์คัดตัวเด่น (Quality-Flow Leaders)'),
          el(
            'ul',
            { class: 'chk-list' },
            leaderRules.map((r) => el('li', {}, [el('span', { class: 'chk-ico pass' }, '•'), el('span', {}, r)]))
          ),
        ]),
      ]),
    ]
  );

  // 4. 3-Subtab Sortable Table (ตัวเด่น / ผ่านเกณฑ์ฐาน / เหนือสองเส้น Watchlist)
  const subtabs = [
    { key: 'top',   label: 'ตัวเด่น',               list: leaders },
    { key: 'base',  label: 'ผ่านเกณฑ์ฐาน',          list: basePass },
    { key: 'watch', label: 'เหนือสองเส้น (Watchlist)', list: watchMa },
  ];

  const activeSub = subtabs.find((s) => s.key === local.e1Tab) || subtabs[0];
  const subSeg = el(
    'div',
    { class: 'seg', role: 'tablist', 'aria-label': 'เลือกตารางรายชื่อ Engine 1' },
    subtabs.map((st) =>
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.e1Tab === st.key ? ' active' : ''}`,
          onClick: () => {
            if (local.e1Tab === st.key) return;
            local.e1Tab = st.key;
            redraw();
          },
        },
        `${st.label} (${st.list.length})`
      )
    )
  );

  const tableRows = activeSub.list.map((tk) => {
    const rec = dict[tk] || {};
    return {
      tk,
      sec: rec.sec || DASH,
      st: rec.st || 'none',
      is_hero: Boolean(rec.is_hero),
      px: rec.px ?? null,
      chg_1d: rec.chg_1d ?? null,
      lo52: rec.lo52 ?? null,
      hi52: rec.hi52 ?? null,
      from_hi: rec.from_hi ?? null,
      x6: rec.x6 ?? null,
      rs_14w: rec.rs_14w ?? null,
      nvdr_20d_m: rec.nvdr_20d_m ?? null,
      flow_badge: rec.flow_badge || 'neutral',
      vol60: rec.vol60 ?? null,
      val20_m: rec.val20_m ?? null,
      missing_th: Array.isArray(rec.missing_th) ? rec.missing_th : [],
      insider_59_2: rec.insider_59_2 || null,
      cash_balance: rec.cash_balance || null,
      has_deep: Boolean(rec.deep),
    };
  });

  const subTable = renderSortableTable({
    columns: [
      {
        key: 'tk',
        label: 'Ticker',
        render: (r) => {
          const insB = renderInsiderBadge(r.insider_59_2);
          const cbB = renderCashBalanceBadge(r.cash_balance);
          return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } }, [
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } }, [
              renderTickerLink(r.tk),
              el('span', { class: 'muted', style: { fontSize: '10.5px' } }, r.sec),
            ]),
            insB || cbB
              ? el('div', { class: 'card-p2-badges' }, [insB, cbB])
              : null,
          ]);
        },
      },
      {
        key: 'st',
        label: 'สถานะ',
        sortable: false,
        render: (r) => renderStatusBadge(r.st, r.is_hero),
      },
      {
        key: 'px',
        label: 'ราคา',
        numeric: true,
        render: (r) => fmtNum(r.px, 2),
      },
      {
        key: 'chg_1d',
        label: '1D %',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.chg_1d)}` }, fmtPct(r.chg_1d, 1)),
      },
      {
        key: 'from_hi',
        label: 'ตำแหน่ง 52W Range',
        numeric: true,
        render: (r) => renderRangeBar(r.lo52, r.hi52, r.px, { fromHi: r.from_hi }),
      },
      {
        key: 'x6',
        label: '6M vs SET',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.x6)}` }, fmtPct(r.x6, 1)),
      },
      {
        key: 'rs_14w',
        label: 'RS 14W',
        numeric: true,
        render: (r) => fmtNum(r.rs_14w, 1),
      },
      {
        key: 'nvdr_20d_m',
        label: 'NVDR 20D (ลบ.)',
        numeric: true,
        render: (r) =>
          el('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' } }, [
            el('span', { class: `num ${valSignClass(r.nvdr_20d_m)}` }, fmtMoneyM(r.nvdr_20d_m, 1, { signed: true, unit: '' })),
            renderFlowBadge(r.flow_badge, { compact: true }),
          ]),
      },
      {
        key: 'vol60',
        label: 'Vol 60D',
        numeric: true,
        render: (r) => fmtPct(r.vol60, 1, { signed: false }),
      },
      {
        key: 'val20_m',
        label: 'มูลค่า 20D',
        numeric: true,
        render: (r) => fmtMoneyM(r.val20_m, 0, { unit: '' }),
      },
      {
        key: 'missing_th',
        label: 'ขาดเกณฑ์ข้อไหน',
        sortable: false,
        render: (r) => {
          if (!r.missing_th || r.missing_th.length === 0) {
            return el('span', { class: 'pos nowrap' }, 'ครบทุกเกณฑ์ ✓');
          }
          return el(
            'div',
            { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
            r.missing_th.map((m) => renderBadge(m, 'warn'))
          );
        },
      },
    ],
    rows: tableRows,
    defaultSort: { key: 'from_hi', dir: 'desc' },
    emptyText: `ไม่มีหุ้นในกลุ่ม "${activeSub.label}" สำหรับระดับสภาพคล่องนี้`,
  });

  const bearNote = isBear
    ? el(
        'div',
        { class: 'flowbanner' },
        'หมายเหตุโหมดตลาดขาลง (BEAR): หุ้นตัวเด่นกลุ่มนี้ผ่านเกณฑ์แข็งกว่าตลาด + งบโต + NVDR หนุน แต่ควรคัดเลือกอย่างเข้มงวดและควบคุมขนาดพอร์ตตามสภาวะตลาด'
      )
    : null;

  return renderPanel({
    title: 'Engine 1 · ตัวเด่นวันนี้ (Thai Quality-Flow Leaders)',
    subtitle: `สภาพคล่อง >= ${fmtNum(tier?.min_val_m, 0)} ลบ./วัน · ตัวเด่น ${leaders.length} / สูงสุด 9 ตัว`,
    variant: 'vino',
    right: el('span', { class: 'panel-head-sub num' }, `ผ่านฐาน ${basePass.length} · เหนือสองเส้น ${watchMa.length}`),
    body: [
      bearNote,
      cardsSection,
      notesWrap.childElementCount > 0 ? notesWrap : null,
      criteriaBox,
      el('div', { class: 'toolbar', style: { marginBottom: '8px' } }, [
        subSeg,
        el('span', { class: 'muted', style: { fontSize: '11.5px' } }, 'คลิกชื่อหุ้นเพื่อเปิด Stock Detail Drawer'),
      ]),
      subTable,
    ],
  });
}

function buildEngine2Panel(scanner, ctx) {
  const dict = ctx?.stocks?.s || {};
  const how = scanner?.hero_of_weak || {};
  const heroes = Array.isArray(how.heroes) ? how.heroes : [];
  const audits = Array.isArray(how.sector_audit) ? how.sector_audit : [];
  const isBear = String(scanner?.regime_code || '').toUpperCase() === 'BEAR';

  const redFlagsStrip = renderKpiStrip(FOUR_RED_FLAGS);

  const heroTable = renderSortableTable({
    columns: [
      {
        key: 'tk',
        label: 'Ticker',
        render: (r) => {
          const rec = dict[r.tk] || {};
          const insB = renderInsiderBadge(rec.insider_59_2);
          const cbB = renderCashBalanceBadge(rec.cash_balance);
          const deepHint = renderDeepHintButton(r.tk, rec);
          return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px' } }, [
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } }, [
              renderTickerLink(r.tk),
              deepHint,
            ]),
            insB || cbB ? el('div', { class: 'card-p2-badges' }, [insB, cbB]) : null,
          ]);
        },
      },
      {
        key: 'sector',
        label: 'Sector',
        render: (r) => renderBadge(r.sector || DASH, 'muted'),
      },
      {
        key: 'nvdr_buying_dip',
        label: 'สัญญาณ NVDR',
        sortValue: (r) => (r.nvdr_buying_dip ? 1 : 0),
        render: (r) => (r.nvdr_buying_dip ? renderFlowBadge('buying_dip') : renderBadge('รอ NVDR เข้า', 'muted')),
      },
      {
        key: 'from_hi',
        label: 'จาก 52W High',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.from_hi)}` }, fmtPct(r.from_hi, 1)),
      },
      {
        key: 'nvdr_20d_m',
        label: 'NVDR 20D (ลบ.)',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.nvdr_20d_m)}` }, fmtMoneyM(r.nvdr_20d_m, 1, { signed: true, unit: '' })),
      },
      {
        key: 'pe',
        label: 'P/E',
        numeric: true,
        render: (r) => (isNum(r.pe) ? `${fmtNum(r.pe, 1)}x` : DASH),
      },
      {
        key: 'pbv',
        label: 'P/BV',
        numeric: true,
        render: (r) => (isNum(r.pbv) ? `${fmtNum(r.pbv, 2)}x` : DASH),
      },
      {
        key: 'div_yield',
        label: 'Div Yield %',
        numeric: true,
        render: (r) => fmtPct(r.div_yield, 1, { signed: false }),
      },
      {
        key: 'fund_note_th',
        label: 'สรุปพื้นฐาน (ปลอด 4 ธงแดง)',
        sortable: false,
        render: (r) => el('span', { style: { fontSize: '11.5px' } }, r.fund_note_th || DASH),
      },
    ],
    rows: heroes,
    defaultSort: { key: 'nvdr_20d_m', dir: 'desc' },
    rowClass: (r) => (r.nvdr_buying_dip ? 'is-current' : ''),
    emptyText: 'ยังไม่มีหุ้นผ่านเกณฑ์ Hero of the Weak ในวันนี้',
  });

  const auditTable = renderSortableTable({
    columns: [
      {
        key: 'sector',
        label: 'Sector อ่อน',
        render: (r) => renderBadge(r.sector || DASH, 'dn'),
      },
      {
        key: 'sec_3m',
        label: 'กลุ่ม 3M %',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.sec_3m)}` }, fmtPct(r.sec_3m, 1)),
      },
      {
        key: 'checked',
        label: 'ตรวจ (ตัว)',
        numeric: true,
        render: (r) => fmtNum(r.checked, 0),
      },
      {
        key: 'hero',
        label: 'Hero ที่คัดได้',
        render: (r) => (r.hero ? renderTickerLink(r.hero, { chip: true }) : el('span', { class: 'muted' }, DASH)),
      },
      {
        key: 'other_clean',
        label: 'ปลอดธงแดงอื่น',
        sortable: false,
        render: (r) => {
          const list = Array.isArray(r.other_clean) ? r.other_clean : [];
          if (list.length === 0) return el('span', { class: 'muted' }, DASH);
          return el(
            'div',
            { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
            list.map((tk) => renderTickerLink(tk, { chip: true }))
          );
        },
      },
      {
        key: 'rejected',
        label: 'หุ้นที่ถูกตัดออกและเหตุผล (4 ธงแดง)',
        sortable: false,
        render: (r) => {
          const rej = Array.isArray(r.rejected) ? r.rejected : [];
          if (rej.length === 0) return el('span', { class: 'muted' }, DASH);
          return el(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            rej.map((item) =>
              el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
                renderTickerLink(item.tk, { chip: true }),
                ...(Array.isArray(item.reasons) ? item.reasons.map((rsn) => renderBadge(rsn, 'dn')) : []),
              ])
            )
          );
        },
      },
    ],
    rows: audits,
    defaultSort: { key: 'sec_3m', dir: 'asc' },
    emptyText: 'ไม่มีข้อมูลการตรวจสอบรายกลุ่ม',
  });

  const auditTitle = el(
    'h4',
    {
      style: {
        margin: '14px 0 6px',
        fontSize: '12px',
        fontWeight: '700',
        color: 'var(--ink-strong)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      },
    },
    ['ตารางตรวจสอบรายกลุ่ม (Sector Audit · เหตุผลที่ตัดหุ้นอื่นออก)', el('span', { class: 'muted num' }, `${audits.length} กลุ่ม`)]
  );

  return renderPanel({
    title: isBear
      ? 'Engine 2 · Rebound Watch · Hero of the Weak (+ NVDR) — โฟกัสหลักโหมด BEAR'
      : 'Engine 2 · Rebound Watch · Hero of the Weak (+ NVDR)',
    subtitle: `กลุ่มอ่อน ${fmtNum(how.weak_sectors_count, 0)} กลุ่ม · ตรวจ ${fmtNum(how.checked_stocks_count, 0)} ตัว · ปลอดธงแดง ${fmtNum(how.clean_count, 0)} ตัว`,
    variant: 'gold',
    right: renderBadge(`NVDR สุทธิเป็นบวก ${heroes.filter((h) => h.nvdr_buying_dip).length}/${heroes.length}`, 'up'),
    body: [redFlagsStrip, heroTable,
      el('div', {class:'review-watch'}, [
        el('strong', {}, 'เฝ้าดู · รอ NVDR เป็นบวก'),
        ...(how.watch || []).map(h => renderTickerLink(h.tk, {chip:true})),
        el('span', {class:'muted'}, (how.watch || []).length ? 'แยกจากสถิติ Hero ยืนยัน' : 'ไม่มีหุ้นรอยืนยัน')
      ]), auditTitle, auditTable],
  });
}

function renderComparisonBar(val, maxAbs, toneVar) {
  if (!isNum(val)) return el('span', { class: 'muted num' }, DASH);
  const pct = Math.min(100, Math.max(4, (Math.abs(val) / Math.max(1, maxAbs)) * 100));
  return el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: '105px' } }, [
    el(
      'div',
      {
        style: {
          flex: '1 1 56px',
          height: '7px',
          background: 'var(--steel)',
          borderRadius: '99px',
          overflow: 'hidden',
        },
      },
      [
        el('div', {
          style: {
            width: `${pct.toFixed(1)}%`,
            height: '100%',
            background: toneVar,
            borderRadius: '99px',
          },
        }),
      ]
    ),
    el('span', { class: `num ${valSignClass(val)}`, style: { minWidth: '46px', textAlign: 'right' } }, fmtPct(val, 2)),
  ]);
}

export function buildTrackRecordPanel(trackRecord) {
  if (!trackRecord) return null;
  const buckets = Array.isArray(trackRecord.signal_buckets_1m) ? trackRecord.signal_buckets_1m : [];
  const portfolios = Array.isArray(trackRecord.portfolios) ? trackRecord.portfolios : [];
  const signals = Array.isArray(trackRecord.recent_signals) ? trackRecord.recent_signals : [];

  const maxEx1m = Math.max(1.5, ...buckets.map((b) => (isNum(b.mean_ex_1m) ? Math.abs(b.mean_ex_1m) : 0)));
  const maxEx3m = Math.max(2.0, ...buckets.map((b) => (isNum(b.mean_ex_3m) ? Math.abs(b.mean_ex_3m) : 0)));

  const bucketsTable = renderSortableTable({
    columns: [
      {
        key: 'label',
        label: 'กลุ่มสัญญาณ (Signal Bucket)',
        render: (r) => el('strong', { class: 'strong' }, r.label || r.id || DASH),
      },
      {
        key: 'n',
        label: 'N · 21 วัน',
        numeric: true,
        render: (r) => fmtNum(r.n, 0),
      },
      {
        key: 'gross_1m', label: 'ก่อนต้นทุน 21 วัน', numeric: true, render: r => fmtPct(r.gross_1m, 2),
      },
      {
        key: 'win_1m',
        label: 'ชนะ SET 21 วัน',
        numeric: true,
        render: (r) => {
          const w = isNum(r.win_1m) ? Math.max(0, Math.min(100, r.win_1m)) : 0;
          return el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: '96px' } }, [
            el(
              'div',
              { style: { flex: '1 1 48px', height: '7px', background: 'var(--steel)', borderRadius: '99px', overflow: 'hidden' } },
              [el('div', { style: { width: `${w.toFixed(1)}%`, height: '100%', background: w >= 49 ? 'var(--up)' : 'var(--ink)' } })]
            ),
            el('span', { class: 'num' }, fmtPct(r.win_1m, 1, { signed: false })),
          ]);
        },
      },
      {
        key: 'med_ex_1m',
        label: 'มัธยฐานเทียบ SET 21 วัน',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.med_ex_1m)}` }, fmtPct(r.med_ex_1m, 2)),
      },
      {
        key: 'mean_ex_1m',
        label: 'เฉลี่ยสุทธิเทียบ SET 21 วัน',
        numeric: true,
        render: (r) => renderComparisonBar(r.mean_ex_1m, maxEx1m, isNum(r.mean_ex_1m) && r.mean_ex_1m >= 0 ? 'var(--up)' : 'var(--dn)'),
      },
      {
        key: 'n_3m', label: 'N · 63 วัน', numeric: true, render: r => fmtNum(r.n_3m, 0),
      },
      {
        key: 'win_3m',
        label: 'ชนะ SET 63 วัน',
        numeric: true,
        render: (r) => fmtPct(r.win_3m, 1, { signed: false }),
      },
      {
        key: 'mean_ex_3m',
        label: 'เฉลี่ยสุทธิเทียบ SET 63 วัน',
        numeric: true,
        render: (r) => renderComparisonBar(r.mean_ex_3m, maxEx3m, isNum(r.mean_ex_3m) && r.mean_ex_3m >= 0 ? 'var(--vino)' : 'var(--dn)'),
      },
    ],
    rows: buckets,
    emptyText: 'ไม่มีข้อมูล Signal Buckets',
  });

  const portfolioTable = renderSortableTable({
    columns: [
      {
        key: 'name',
        label: 'กลยุทธ์พอร์ตจำลองหลังต้นทุน',
        render: (r) => el('strong', { class: 'strong' }, r.name || DASH),
      },
      {
        key: 'cagr',
        label: 'CAGR %',
        numeric: true,
        render: (r) => el('span', { class: `num strong ${valSignClass(r.cagr)}` }, fmtPct(r.cagr, 2)),
      },
      {
        key: 'max_dd',
        label: 'Max DD %',
        numeric: true,
        render: (r) => el('span', { class: 'num neg' }, fmtPct(r.max_dd, 1)),
      },
      {
        key: 'win_m',
        label: 'Monthly Win vs SET',
        numeric: true,
        render: (r) => r.win_m == null ? DASH : fmtPct(r.win_m, 1, { signed: false }),
      },
      {
        key: 'is_tot',
        label: '2019–2022',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.is_tot)}` }, fmtPct(r.is_tot, 1)),
      },
      {
        key: 'oos_tot',
        label: 'ตั้งแต่ 2023',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.oos_tot)}` }, fmtPct(r.oos_tot, 1)),
      },
    ],
    rows: portfolios,
    defaultSort: { key: 'cagr', dir: 'desc' },
    emptyText: 'ไม่มีข้อมูลเปรียบเทียบพอร์ต',
  });

  const recentSignalsTable = renderSortableTable({
    columns: [
      { key: 'signal_date', label: 'วันคัด', render: r => r.signal_date || DASH },
      { key: 'entry_date', label: 'วันที่เข้า', render: (r) => el('span', { class: 'num' }, r.entry_date || DASH) },
      { key: 'tk',         label: 'Ticker',     render: (r) => renderTickerLink(r.tk) },
      { key: 'sector',     label: 'Sector',     render: (r) => renderBadge(r.sector || DASH, 'muted') },
      {
        key: 'engine',
        label: 'Engine',
        render: (r) => renderBadge(r.engine || DASH, String(r.engine).toLowerCase() === 'hero' ? 'gold' : 'vino'),
      },
      {
        key: 'ex_1m',
        label: 'สุทธิเทียบ SET 21 วัน %',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.ex_1m)}` }, fmtPct(r.ex_1m, 1)),
      },
      {
        key: 'ex_to_date',
        label: 'สุทธิเทียบ SET ถึงวันสแกน %',
        numeric: true,
        render: (r) => el('span', { class: `num ${valSignClass(r.ex_to_date)}` }, fmtPct(r.ex_to_date, 1)),
      },
    ],
    rows: signals.slice(0, 30),
    defaultSort: { key: 'signal_date', dir: 'desc' },
    emptyText: 'ยังไม่มีประวัติสัญญาณล่าสุด',
  });

  const recentDetails = el(
    'details',
    { class: 'chk-card', style: { marginTop: '12px' } },
    [
      el(
        'summary',
        { style: { cursor: 'pointer', fontWeight: '700', fontSize: '12px', color: 'var(--ink-strong)' } },
        `ดูรายการสัญญาณล่าสุด (${Math.min(30, signals.length)} รายการ) · คลิกเพื่อเปิดตาราง`
      ),
      el('div', { style: { marginTop: '8px' } }, recentSignalsTable),
    ]
  );

  return renderPanel({
    title: 'Track Record · ผลทดสอบย้อนหลัง',
    subtitle: trackRecord.period_label || 'ข้อมูลจำลองย้อนหลัง',
    variant: 'gold',
    body: [
      trackRecord.methodology_note_th ? el('div', { class: 'flowbanner' }, trackRecord.methodology_note_th) : null,
      el('h4', { style: { margin: '0 0 6px', fontSize: '12px', color: 'var(--ink-strong)' } }, 'ผลตอบแทนส่วนเกินเทียบ SET · แยกตามกลุ่มสัญญาณระดับมาตรฐาน'),
      bucketsTable,
      el('h4', { style: { margin: '14px 0 6px', fontSize: '12px', color: 'var(--ink-strong)' } }, 'พอร์ตจำลองปรับทุก 21 วัน · แบ่งช่วงตามปีที่ออกสัญญาณ'),
      portfolioTable,
      recentDetails,
    ],
  });
}

/**
 * Render the Dual-Engine Scanner + Track Record view into container.
 * @param {HTMLElement} container
 * @param {Record<string, any>} ctx
 */
export async function render(container, ctx) {
  const [scanner, trackRecord] = await Promise.all([
    ctx.loadJson('scanner.json'),
    ctx.loadJson('track_record.json').catch(() => null),
  ]);

  const local = {
    tierKey: 'standard',
    e1Tab: 'top',
    orderMode: 'auto', // 'auto' | 'e1_first' | 'e2_first'
  };

  function draw() {
    container.textContent = '';

    const regimeCode = String(scanner?.regime_code || ctx.meta?.regime?.code || 'CAUTION').toUpperCase();
    const isBear = regimeCode === 'BEAR';
    const tiers = scanner?.tiers || {};
    const tier = tiers[local.tierKey] || tiers.standard || { min_val_m: 10, n_liquid: 0, top_leaders: [], base_pass: [], watch_ma: [] };
    const heroesCount = Array.isArray(scanner?.hero_of_weak?.heroes) ? scanner.hero_of_weak.heroes.length : 0;

    // 1. Regime-Aware Callout Banner
    if (isBear) {
      container.appendChild(
        el('div', { class: 'regime-hero regime-bear' }, [
          el('div', { class: 'regime-main' }, [
            renderBadge('DEFENSIVE · BEAR', 'dn'),
            el('span', { class: 'regime-title' }, 'คำเตือนโหมดตลาดขาลง (SET <= SMA200)'),
            el(
              'span',
              { class: 'regime-guidance' },
              'แสดง Hero ที่ผ่านเกณฑ์พื้นฐานและมียอดซื้อสุทธิ NVDR 20 วันเป็นบวกก่อนกลุ่ม Leader — ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน'
            ),
          ]),
        ])
      );
    } else if (regimeCode === 'BULL') {
      container.appendChild(
        el('div', { class: 'regime-hero regime-bull' }, [
          el('div', { class: 'regime-main' }, [
            renderBadge('BULL MODE', 'up'),
            el('span', { class: 'regime-title' }, 'โหมดตลาดขาขึ้น (SET > SMA200)'),
            el(
              'span',
              { class: 'regime-guidance' },
              'โฟกัสหลักที่ Engine 1: Thai Quality-Flow Leaders (หุ้นแข็งกว่าตลาด + งบเติบโต + NVDR หนุน) และใช้ Engine 2 เฝ้าดูหุ้นกลุ่มอ่อนพื้นฐานดี'
            ),
          ]),
        ])
      );
    } else {
      container.appendChild(
        el('div', { class: 'flowbanner' }, 'โหมดระมัดระวัง (CAUTION): สัญญาณดัชนีและ Breadth ยังไม่สอดคล้องเต็มที่ ควรคัดเลือกหุ้นที่มีกระแสเงิน NVDR หนุนชัดเจนควบคู่การควบคุมความเสี่ยง')
      );
    }

    // 2. Liquidity Tier Selector + Order Control Toolbar
    const tierSeg = el(
      'div',
      { class: 'seg', role: 'group', 'aria-label': 'เลือกระดับสภาพคล่อง' },
      TIER_OPTIONS.map((opt) => {
        const tObj = tiers[opt.key];
        const nTop = Array.isArray(tObj?.top_leaders) ? tObj.top_leaders.length : 0;
        return el(
          'button',
          {
            type: 'button',
            class: `seg-btn${local.tierKey === opt.key ? ' active' : ''}`,
            onClick: () => {
              if (local.tierKey === opt.key) return;
              local.tierKey = opt.key;
              draw();
            },
          },
          `${opt.label} · ${nTop}`
        );
      })
    );

    const orderSeg = el('div', { class: 'seg', role: 'group', 'aria-label': 'ลำดับการแสดงผล Engine' }, [
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.orderMode === 'auto' ? ' active' : ''}`,
          onClick: () => {
            local.orderMode = 'auto';
            draw();
          },
        },
        `อัตโนมัติ (${isBear ? 'Hero ก่อน' : 'Leaders ก่อน'})`
      ),
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.orderMode === 'e1_first' ? ' active' : ''}`,
          onClick: () => {
            local.orderMode = 'e1_first';
            draw();
          },
        },
        'Engine 1 ก่อน'
      ),
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.orderMode === 'e2_first' ? ' active' : ''}`,
          onClick: () => {
            local.orderMode = 'e2_first';
            draw();
          },
        },
        'Engine 2 ก่อน'
      ),
    ]);

    container.appendChild(
      el('div', { class: 'toolbar' }, [
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
          el('span', { class: 'muted strong', style: { fontSize: '11.5px' } }, 'ระดับสภาพคล่อง:'),
          tierSeg,
          el('span', { class: 'muted num', style: { fontSize: '11.5px' } }, `(ผ่านสภาพคล่อง ${fmtNum(tier.n_liquid, 0)} ตัว · Hero ${heroesCount} ตัว)`),
        ]),
        orderSeg,
      ])
    );

    // 3. Build Dual Engines in Regime-Aware Order
    const e1Panel = buildEngine1Panel(scanner, tier, local, ctx, draw);
    const e2Panel = buildEngine2Panel(scanner, ctx);
    const showE2First = local.orderMode === 'e2_first' || (local.orderMode === 'auto' && isBear);

    if (showE2First) {
      container.appendChild(e2Panel);
      container.appendChild(e1Panel);
    } else {
      container.appendChild(e1Panel);
      container.appendChild(e2Panel);
    }

    // 4. Track Record (8-Year Backtest)
    const trPanel = buildTrackRecordPanel(trackRecord);
    if (trPanel) container.appendChild(trPanel);

    container.appendChild(el('p', { class: 'disclaimer' }, DISCLAIMER_TEXT));
  }

  draw();
}
