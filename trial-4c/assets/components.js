/**
 * SET Scanner — Reusable UOBKH Institutional UI Components & Formatters
 * Shared by WP6 (App Shell, Stock Drawer, Watchlist, Styleguide) and WP7 (Views).
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors (use CSS custom properties from tokens.css only).
 * - Zero debug logging or browser dialog popups in production.
 * - Strict numeric discipline: '+' for positive, '\u2212' for negative, '—' for missing.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export const MINUS = '\u2212';
export const DASH = '\u2014';

/**
 * Check whether a value is a finite number.
 * @param {unknown} val
 * @returns {val is number}
 */
export function isNum(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Create a DOM element with attributes, event listeners, and children.
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @param {Array<Node|string|number|null|undefined|false>|Node|string|number} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'className' || k === 'class') {
        node.className = String(v);
      } else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv !== null && dv !== undefined) node.dataset[dk] = String(dv);
        }
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(node.style, v);
      } else if (k === 'text') {
        node.textContent = String(v);
      } else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }
  return node;
}

/**
 * Create an SVG element safely in the SVG namespace.
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @param {Array<Node|string|number|null|undefined|false>|Node|string|number} [children]
 * @returns {SVGElement}
 */
export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs && typeof attrs === 'object') {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'className' || k === 'class') {
        node.setAttribute('class', String(v));
      } else if (k === 'text') {
        node.textContent = String(v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }
  return node;
}

/**
 * Format a numeric value with UOBKH institutional rules.
 * @param {number|null|undefined} val
 * @param {number} [dec=2]
 * @param {{ signed?: boolean, prefix?: string, suffix?: string }} [opts]
 * @returns {string}
 */
export function fmtNum(val, dec = 2, opts = {}) {
  if (!isNum(val)) return DASH;
  const { signed = false, prefix = '', suffix = '' } = opts;
  const absStr = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
  const isNegZero = val < 0 && Number(Math.abs(val).toFixed(dec)) === 0;
  let sign = '';
  if (val < 0 && !isNegZero) sign = MINUS;
  else if (signed && val > 0 && Number(val.toFixed(dec)) > 0) sign = '+';
  return `${sign}${prefix}${absStr}${suffix}`;
}

/**
 * Format a percentage value (signed by default: +12.4%, −2.1%, —).
 * @param {number|null|undefined} val
 * @param {number} [dec=1]
 * @param {{ signed?: boolean }} [opts]
 * @returns {string}
 */
export function fmtPct(val, dec = 1, opts = {}) {
  const { signed = true } = opts;
  return fmtNum(val, dec, { signed, suffix: '%' });
}

/**
 * Format THB millions (e.g., +2,122.4 ลบ. or 43,238 ลบ.).
 * @param {number|null|undefined} val
 * @param {number} [dec=1]
 * @param {{ signed?: boolean, unit?: string }} [opts]
 * @returns {string}
 */
export function fmtMoneyM(val, dec = 1, opts = {}) {
  const { signed = false, unit = ' ลบ.' } = opts;
  return fmtNum(val, dec, { signed, suffix: unit });
}

/**
 * Return semantic CSS class name for numeric sign ('pos' | 'neg' | 'muted' | '').
 * @param {number|null|undefined} val
 * @returns {string}
 */
export function valSignClass(val) {
  if (!isNum(val)) return 'muted';
  if (val > 0) return 'pos';
  if (val < 0) return 'neg';
  return '';
}

/**
 * Render a compact pill badge.
 * @param {string} text
 * @param {'up'|'dn'|'warn'|'vino'|'gold'|'muted'} [tone='muted']
 * @param {string} [extraClass='']
 * @returns {HTMLElement}
 */
export function renderBadge(text, tone = 'muted', extraClass = '') {
  const cls = ['pill', `badge-${tone}`, extraClass].filter(Boolean).join(' ');
  return el('span', { class: cls }, text);
}

/**
 * Render Hairline KPI Strip (.strip) matching daily_market_movement.
 * @param {Array<{ label: string, value: string|Node, sub?: string|Node, tone?: string }>} items
 * @returns {HTMLElement}
 */
export function renderKpiStrip(items = []) {
  const strip = el('div', { class: 'strip' });
  for (const item of items) {
    const valCls = ['v', 'num', item.tone || ''].filter(Boolean).join(' ');
    const stat = el('div', { class: 'stat' }, [
      el('span', { class: 'k' }, item.label || ''),
      el('span', { class: valCls }, item.value ?? DASH),
      item.sub ? el('span', { class: 'sub' }, item.sub) : null,
    ]);
    strip.appendChild(stat);
  }
  return strip;
}

/**
 * Render a structured UOBKH panel (.panel / .panel.vino / .panel.gold).
 * @param {{
 *   title: string,
 *   subtitle?: string,
 *   variant?: 'default'|'vino'|'gold',
 *   right?: Node|string|null,
 *   body?: Node|Array<Node>|string|null,
 *   flush?: boolean,
 *   collapsible?: boolean,
 *   open?: boolean,
 *   id?: string
 * }} opts
 * @returns {HTMLElement}
 */
export function renderPanel(opts = {}) {
  const {
    title = '',
    subtitle = '',
    variant = 'default',
    right = null,
    body = null,
    flush = false,
    collapsible = false,
    open = true,
    id = undefined,
  } = opts;

  const cls = ['panel', variant !== 'default' ? variant : ''].filter(Boolean).join(' ');
  const headingLeft = el('span', { class: 'panel-head-title' }, [
    title,
    subtitle ? el('span', { class: 'panel-head-sub' }, ` · ${subtitle}`) : null,
  ]);
  const bodyWrap = el('div', { class: flush ? 'panel-body-flush' : 'panel-body' }, body);

  if (collapsible) {
    const details = el('details', { class: cls, id, open: open ? true : undefined }, [
      el('summary', { class: 'panel-head' }, [headingLeft, right]),
      bodyWrap,
    ]);
    return details;
  }

  return el('section', { class: cls, id }, [
    el('h2', {}, [headingLeft, right]),
    bodyWrap,
  ]);
}

/**
 * Render clickable ticker button carrying [data-tk] for global Stock Drawer delegate.
 * @param {string} tk
 * @param {{ chip?: boolean, extraText?: string }} [opts]
 * @returns {HTMLElement}
 */
export function renderTickerLink(tk, opts = {}) {
  const { chip = false, extraText = '' } = opts;
  return el(
    'button',
    {
      type: 'button',
      class: chip ? 'tk-chip' : 'tk-link num',
      dataset: { tk },
      title: `ดูรายละเอียด ${tk}`,
    },
    extraText ? [tk, el('span', { class: 'muted' }, extraText)] : tk
  );
}

/**
 * Render NVDR / Foreign Flow badge pill.
 * @param {string|null|undefined} code
 * @param {{ compact?: boolean }} [opts]
 * @returns {HTMLElement}
 */
export function renderFlowBadge(code, opts = {}) {
  const { compact = false } = opts;
  const map = {
    strong_in:  { label: compact ? 'NVDR หนุน' : 'NVDR หนุนแรง', tone: 'up' },
    in:         { label: 'NVDR หนุน', tone: 'up' },
    buying_dip: { label: 'ต่างชาติเริ่มเก็บ', tone: 'up' },
    divergence: { label: 'NVDR สวนทาง', tone: 'warn' },
    out:        { label: 'NVDR ขายออก', tone: 'dn' },
    high_vol:   { label: 'ผันผวนสูง', tone: 'dn' },
    neutral:    { label: 'NVDR กลาง', tone: 'muted' },
  };
  const cfg = map[code] || { label: code ? String(code) : DASH, tone: 'muted' };
  return renderBadge(cfg.label, cfg.tone);
}

/**
 * Render RRG Quadrant pill badge.
 * @param {string|null|undefined} quad
 * @param {{ showThai?: boolean }} [opts]
 * @returns {HTMLElement}
 */
export function renderQuadBadge(quad, opts = {}) {
  const { showThai = false } = opts;
  const norm = String(quad || '').toLowerCase();
  const map = {
    leading:   { en: 'Leading',   th: 'นำตลาด',   cls: 'quad-leading' },
    weakening: { en: 'Weakening', th: 'ชะลอตัว',  cls: 'quad-weakening' },
    improving: { en: 'Improving', th: 'เริ่มฟื้น', cls: 'quad-improving' },
    lagging:   { en: 'Lagging',   th: 'ตามหลัง',  cls: 'quad-lagging' },
  };
  const cfg = map[norm];
  if (!cfg) return renderBadge(quad ? String(quad) : DASH, 'muted');
  const label = showThai ? `${cfg.en} (${cfg.th})` : cfg.en;
  return el('span', { class: `pill ${cfg.cls}` }, label);
}

/**
 * Render Scanner status badge (plus optional Hero badge).
 * @param {string|null|undefined} st
 * @param {boolean} [isHero=false]
 * @returns {HTMLElement}
 */
export function renderStatusBadge(st, isHero = false) {
  const wrap = el('span', { class: 'nowrap' });
  const map = {
    top:      { label: 'ตัวเด่น', tone: 'vino' },
    pass:     { label: 'ผ่าน (ติดเพดานกลุ่ม)', tone: 'up' },
    base:     { label: 'ผ่านเกณฑ์ฐาน', tone: 'up' },
    watch_ma: { label: 'เหนือสองเส้น', tone: 'warn' },
    none:     { label: 'นอกเกณฑ์', tone: 'muted' },
  };
  const cfg = map[st] || { label: st ? String(st) : DASH, tone: 'muted' };
  wrap.appendChild(renderBadge(cfg.label, cfg.tone));
  if (isHero) {
    wrap.appendChild(document.createTextNode(' '));
    wrap.appendChild(renderBadge('Hero Watch', 'gold'));
  }
  return wrap;
}

/**
 * Render 52W Range Bar (.rb) showing current price position between 52W Low and 52W High.
 * @param {number|null|undefined} low
 * @param {number|null|undefined} high
 * @param {number|null|undefined} current
 * @param {{ fromHi?: number|null, showLabel?: boolean }} [opts]
 * @returns {HTMLElement}
 */
export function renderRangeBar(low, high, current, opts = {}) {
  const { fromHi = null, showLabel = true } = opts;
  if (!isNum(low) || !isNum(high) || !isNum(current) || high <= low) {
    return el('span', { class: 'num muted' }, DASH);
  }
  const pct = Math.max(0, Math.min(100, ((current - low) / (high - low)) * 100));
  const computedFromHi = isNum(fromHi) ? fromHi : ((current / high) - 1) * 100;
  const title = `52W: ${fmtNum(low, 2)} – ${fmtNum(high, 2)} (ปัจจุบัน ${fmtNum(current, 2)} | ${fmtPct(computedFromHi, 1)} จาก High)`;

  return el('div', { class: 'rb', title }, [
    el('div', { class: 'rb-track' }, [
      el('div', { class: 'rb-fill', style: { width: `${pct.toFixed(1)}%` } }),
      el('div', { class: 'rb-dot', style: { left: `${pct.toFixed(1)}%` } }),
    ]),
    showLabel ? el('span', { class: 'rb-lbl' }, fmtPct(computedFromHi, 1)) : null,
  ]);
}

/**
 * Render interactive sortable table wrapped in horizontal .scroll container.
 * @param {{
 *   columns: Array<{
 *     key: string,
 *     label: string,
 *     align?: 'left'|'right'|'center',
 *     numeric?: boolean,
 *     sortable?: boolean,
 *     sortValue?: (row: any) => number|string|null,
 *     render?: (row: any, val: any) => Node|string|number
 *   }>,
 *   rows: Array<Record<string, any>>,
 *   defaultSort?: { key: string, dir?: 'asc'|'desc' } | null,
 *   emptyText?: string,
 *   rowClass?: (row: any) => string,
 *   onRowClick?: (row: any, tr: HTMLElement) => void
 * }} config
 * @returns {HTMLElement}
 */
export function renderSortableTable(config = {}) {
  const {
    columns = [],
    rows = [],
    defaultSort = null,
    emptyText = 'ไม่มีข้อมูล',
    rowClass = null,
    onRowClick = null,
  } = config;

  let sortKey = defaultSort?.key || null;
  let sortDir = defaultSort?.dir === 'asc' ? 'asc' : 'desc';

  const wrapper = el('div', { class: 'scroll' });
  const table = el('table', { class: 'tbl' });
  const thead = el('thead');
  const tbody = el('tbody');
  table.appendChild(thead);
  table.appendChild(tbody);
  wrapper.appendChild(table);

  function getSortVal(row, col) {
    if (typeof col.sortValue === 'function') return col.sortValue(row);
    return row[col.key];
  }

  function compareRows(a, b, col) {
    const va = getSortVal(a, col);
    const vb = getSortVal(b, col);
    const aNull = va === null || va === undefined || (typeof va === 'number' && !Number.isFinite(va));
    const bNull = vb === null || vb === undefined || (typeof vb === 'number' && !Number.isFinite(vb));
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;

    let cmp = 0;
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = va - vb;
    } else {
      cmp = String(va).localeCompare(String(vb), 'th');
    }
    return sortDir === 'asc' ? cmp : -cmp;
  }

  function draw() {
    thead.textContent = '';
    tbody.textContent = '';

    const headRow = el('tr');
    for (const col of columns) {
      const canSort = col.sortable !== false;
      const isSorted = canSort && sortKey === col.key;
      const alignCls =
        col.align === 'right' || (col.numeric && !col.align)
          ? 'text-right'
          : col.align === 'center'
            ? 'text-center'
            : '';
      const thCls = [alignCls, canSort ? 'sortable' : '', isSorted ? 'sorted' : ''].filter(Boolean).join(' ');
      const th = el(
        'th',
        {
          class: thCls,
          scope: 'col',
          'aria-sort': isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined,
          onClick: canSort
            ? () => {
                if (sortKey === col.key) {
                  sortDir = sortDir === 'desc' ? 'asc' : 'desc';
                } else {
                  sortKey = col.key;
                  sortDir = col.numeric ? 'desc' : 'asc';
                }
                draw();
              }
            : undefined,
        },
        [
          col.label,
          isSorted ? el('span', { class: 'sort-ind' }, sortDir === 'asc' ? '▲' : '▼') : null,
        ]
      );
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    if (!rows || rows.length === 0) {
      tbody.appendChild(
        el('tr', {}, [
          el('td', { colspan: String(Math.max(1, columns.length)), class: 'tbl-empty' }, emptyText),
        ])
      );
      return;
    }

    const activeCol = columns.find((c) => c.key === sortKey);
    const ordered = activeCol ? [...rows].sort((a, b) => compareRows(a, b, activeCol)) : rows;

    for (const row of ordered) {
      const extraCls = typeof rowClass === 'function' ? rowClass(row) : '';
      const tr = el('tr', {
        class: extraCls || undefined,
        onClick: typeof onRowClick === 'function' ? () => onRowClick(row, tr) : undefined,
      });

      for (const col of columns) {
        const alignCls =
          col.align === 'right' || (col.numeric && !col.align)
            ? 'text-right'
            : col.align === 'center'
              ? 'text-center'
              : '';
        const tdCls = [alignCls, col.numeric ? 'num' : ''].filter(Boolean).join(' ');
        const raw = row[col.key];
        const content = typeof col.render === 'function' ? col.render(row, raw) : raw ?? DASH;
        tr.appendChild(el('td', { class: tdCls || undefined }, content));
      }
      tbody.appendChild(tr);
    }
  }

  draw();
  return wrapper;
}

/** Alias matching WP6 spec wording */
export const renderTableSortable = renderSortableTable;

/**
 * Render 6-month price sparkline SVG with optional dashed SMA100 reference line.
 * @param {number[]} points
 * @param {{
 *   width?: number,
 *   height?: number,
 *   sma?: number|null,
 *   trend?: 'up'|'dn'|null,
 *   ariaLabel?: string
 * }} [opts]
 * @returns {SVGElement|HTMLElement}
 */
export function renderSparklineSvg(points, opts = {}) {
  const {
    width = 240,
    height = 60,
    sma = null,
    trend = null,
    ariaLabel = 'กราฟราคา 6 เดือน',
  } = opts;

  const clean = Array.isArray(points) ? points.filter((v) => isNum(v)) : [];
  if (clean.length < 2) {
    return el('div', { class: 'muted num' }, `ไม่มีข้อมูลกราฟ (${DASH})`);
  }

  const padX = 4;
  const padY = 6;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const valsForScale = isNum(sma) ? [...clean, sma] : clean;
  let minV = Math.min(...valsForScale);
  let maxV = Math.max(...valsForScale);
  if (maxV - minV < 1e-6) {
    minV -= 1;
    maxV += 1;
  }

  const xAt = (i) => padX + (i / (clean.length - 1)) * innerW;
  const yAt = (v) => padY + (1 - (v - minV) / (maxV - minV)) * innerH;

  const first = clean[0];
  const last = clean[clean.length - 1];
  const isUp = trend ? trend === 'up' : last >= first;
  const strokeVar = isUp ? 'var(--up)' : 'var(--dn)';

  const coords = clean.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
  const linePath = `M ${coords.join(' L ')}`;
  const areaPath = `${linePath} L ${xAt(clean.length - 1).toFixed(1)},${(height - padY).toFixed(1)} L ${xAt(0).toFixed(1)},${(height - padY).toFixed(1)} Z`;

  const svg = svgEl('svg', {
    class: 'spark-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': ariaLabel,
  });

  svg.appendChild(svgEl('title', {}, `${ariaLabel}: ต่ำสุด ${fmtNum(minV, 2)} · สูงสุด ${fmtNum(maxV, 2)} · ล่าสุด ${fmtNum(last, 2)}`));

  if (isNum(sma)) {
    const sy = yAt(sma);
    svg.appendChild(
      svgEl('line', {
        class: 'spark-sma',
        x1: padX,
        y1: sy.toFixed(1),
        x2: width - padX,
        y2: sy.toFixed(1),
      })
    );
  }

  svg.appendChild(svgEl('path', { class: 'spark-area', d: areaPath, fill: strokeVar }));
  svg.appendChild(svgEl('path', { class: 'spark-line', d: linePath, stroke: strokeVar }));
  svg.appendChild(
    svgEl('circle', {
      class: 'spark-dot',
      cx: xAt(clean.length - 1).toFixed(1),
      cy: yAt(last).toFixed(1),
      r: '3',
      fill: strokeVar,
    })
  );

  return svg;
}

/**
 * Render 8-Quarter Revenue & Net Profit grouped bar chart (Bank-Aware).
 * @param {Array<{ q: string, rev_m: number|null, np_m: number|null }>} qSeries
 * @param {{ isBank?: boolean, width?: number, height?: number }} [opts]
 * @returns {HTMLElement}
 */
export function renderQuarterlyChartSvg(qSeries, opts = {}) {
  const { isBank = false, width = 520, height = 148 } = opts;
  const rows = Array.isArray(qSeries) ? qSeries.slice(-8) : [];
  if (rows.length === 0) {
    return el('div', { class: 'muted' }, 'ไม่มีข้อมูลงบรายไตรมาส');
  }

  const hasRev = !isBank && rows.some((r) => isNum(r.rev_m) && r.rev_m !== 0);
  const padL = 8;
  const padR = 8;
  const padT = 18;
  const padB = 24;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const revVals = hasRev ? rows.map((r) => (isNum(r.rev_m) ? r.rev_m : 0)) : [0];
  const npVals = rows.map((r) => (isNum(r.np_m) ? r.np_m : 0));

  const maxRev = Math.max(1, ...revVals.map((v) => Math.abs(v)));
  const maxNpPos = Math.max(0, ...npVals);
  const minNpNeg = Math.min(0, ...npVals);
  const npSpan = Math.max(1, maxNpPos - minNpNeg);

  // Reserve bottom portion for negative net profit if any
  const hasNegNp = minNpNeg < 0;
  const zeroY = hasNegNp ? padT + (maxNpPos / npSpan) * chartH : padT + chartH;

  const svg = svgEl('svg', {
    class: 'q-chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': hasRev ? 'กราฟรายได้และกำไรสุทธิ 8 ไตรมาส' : 'กราฟกำไรสุทธิ 8 ไตรมาส',
  });

  // Baseline
  svg.appendChild(
    svgEl('line', {
      x1: padL,
      y1: zeroY.toFixed(1),
      x2: width - padR,
      y2: zeroY.toFixed(1),
      stroke: 'var(--line-strong)',
      'stroke-width': '1',
    })
  );

  const slotW = chartW / rows.length;
  rows.forEach((row, idx) => {
    const cx = padL + idx * slotW + slotW / 2;
    const rev = isNum(row.rev_m) ? row.rev_m : null;
    const np = isNum(row.np_m) ? row.np_m : null;

    if (hasRev) {
      const bw = Math.max(8, Math.min(18, slotW * 0.3));
      if (isNum(rev) && rev > 0) {
        const bh = Math.max(2, (rev / maxRev) * (zeroY - padT));
        const rRect = svgEl('rect', {
          x: (cx - bw - 1.5).toFixed(1),
          y: (zeroY - bh).toFixed(1),
          width: bw.toFixed(1),
          height: bh.toFixed(1),
          rx: '2',
          fill: 'var(--ink)',
          opacity: '0.45',
        });
        rRect.appendChild(svgEl('title', {}, `${row.q} รายได้: ${fmtMoneyM(rev, 0)}`));
        svg.appendChild(rRect);
      }
      if (isNum(np)) {
        const scaleH = np >= 0 ? (zeroY - padT) : (padT + chartH - zeroY);
        const denom = np >= 0 ? Math.max(1, maxNpPos) : Math.max(1, Math.abs(minNpNeg));
        const bh = Math.max(2, (Math.abs(np) / denom) * scaleH * 0.85);
        const yPos = np >= 0 ? zeroY - bh : zeroY;
        const nRect = svgEl('rect', {
          x: (cx + 1.5).toFixed(1),
          y: yPos.toFixed(1),
          width: bw.toFixed(1),
          height: bh.toFixed(1),
          rx: '2',
          fill: np >= 0 ? 'var(--vino)' : 'var(--dn)',
        });
        nRect.appendChild(svgEl('title', {}, `${row.q} กำไรสุทธิ: ${fmtMoneyM(np, 0)}`));
        svg.appendChild(nRect);
      }
    } else if (isNum(np)) {
      const bw = Math.max(14, Math.min(28, slotW * 0.48));
      const scaleH = np >= 0 ? (zeroY - padT) : (padT + chartH - zeroY);
      const denom = np >= 0 ? Math.max(1, maxNpPos) : Math.max(1, Math.abs(minNpNeg));
      const bh = Math.max(2, (Math.abs(np) / denom) * scaleH * 0.9);
      const yPos = np >= 0 ? zeroY - bh : zeroY;
      const nRect = svgEl('rect', {
        x: (cx - bw / 2).toFixed(1),
        y: yPos.toFixed(1),
        width: bw.toFixed(1),
        height: bh.toFixed(1),
        rx: '2',
        fill: np >= 0 ? 'var(--vino)' : 'var(--dn)',
      });
      nRect.appendChild(svgEl('title', {}, `${row.q} กำไรสุทธิ: ${fmtMoneyM(np, 0)}`));
      svg.appendChild(nRect);
    }

    // Quarter label
    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx.toFixed(1),
          y: (height - 6).toFixed(1),
          'text-anchor': 'middle',
          fill: 'var(--muted)',
          'font-size': '10',
          'font-family': 'var(--mono)',
        },
        row.q || ''
      )
    );
  });

  // Latest quarter numeric annotation at top right
  const latest = rows[rows.length - 1];
  const summaryParts = [];
  if (hasRev && isNum(latest.rev_m)) summaryParts.push(`รายได้ล่าสุด ${fmtMoneyM(latest.rev_m, 0)}`);
  if (isNum(latest.np_m)) summaryParts.push(`กำไรสุทธิล่าสุด ${fmtMoneyM(latest.np_m, 0)}`);

  const legend = el('div', { class: 'spark-legend' }, [
    el('span', {}, [
      hasRev ? el('span', {}, [el('span', { class: 'legend-dot rev' }), 'รายได้ (สเกลแยก)  ']) : null,
      el('span', { class: 'legend-dot np' }),
      isBank ? 'กำไรสุทธิรายไตรมาส (กลุ่มธนาคาร)' : 'กำไรสุทธิ (ลบ.)',
    ]),
    el('span', { class: 'num' }, summaryParts.join(' · ')),
  ]);

  return el('div', { class: 'q-chart-wrap' }, [svg, legend]);
}
