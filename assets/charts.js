/**
 * SET Scanner — Interactive SVG Data Visualizations (WP7)
 * Reusable chart builders for Market & Rotation views:
 *   - renderRrgSvg(items, timeframe, opts)
 *   - renderFlowCumulativeSvg(series60d, opts)
 *   - renderDivergingBarSvg(items, opts)
 *
 * STRICT RULES:
 * - Zero hardcoded hex or rgb() colors (CSS custom properties from tokens.css only).
 * - Zero debug logging or browser dialog popups.
 * - Strict numeric formatting via components.js helpers.
 */

import {
  DASH,
  el,
  fmtMoneyM,
  fmtNum,
  fmtPct,
  isNum,
  renderQuadBadge,
  renderTickerLink,
  svgEl,
  valSignClass,
} from './components.js';

const QUAD_META = {
  leading:   { en: 'Leading',   th: 'นำตลาด',   color: 'var(--q-leading)',   soft: 'var(--q-leading-soft)' },
  weakening: { en: 'Weakening', th: 'ชะลอตัว',  color: 'var(--q-weakening)', soft: 'var(--q-weakening-soft)' },
  improving: { en: 'Improving', th: 'เริ่มฟื้น', color: 'var(--q-improving)', soft: 'var(--q-improving-soft)' },
  lagging:   { en: 'Lagging',   th: 'ตามหลัง',  color: 'var(--q-lagging)',   soft: 'var(--q-lagging-soft)' },
};

function quadKey(quad) {
  const k = String(quad || '').toLowerCase();
  return QUAD_META[k] ? k : 'lagging';
}

function dirArrow(dir) {
  if (dir === 'up') return '▲';
  if (dir === 'down') return '▼';
  return '•';
}

function niceTicks(minV, maxV, count = 5) {
  const span = maxV - minV;
  if (!Number.isFinite(span) || span <= 0) return [minV];
  const rawStep = span / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = norm <= 1.2 ? mag : norm <= 2.5 ? 2 * mag : norm <= 5.5 ? 5 * mag : 10 * mag;
  const start = Math.ceil(minV / step) * step;
  const ticks = [];
  for (let v = start; v <= maxV + step * 1e-6; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

/**
 * Compute arrowhead triangle points at (x2, y2) pointing from (x1, y1).
 */
function arrowPolygonPoints(x1, y1, x2, y2, size = 7.5) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return null;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const tipX = x2 + ux * (size * 0.45);
  const tipY = y2 + uy * (size * 0.45);
  const baseX = x2 - ux * (size * 0.75);
  const baseY = y2 - uy * (size * 0.75);
  const halfW = size * 0.44;
  const p1 = `${tipX.toFixed(1)},${tipY.toFixed(1)}`;
  const p2 = `${(baseX + px * halfW).toFixed(1)},${(baseY + py * halfW).toFixed(1)}`;
  const p3 = `${(baseX - px * halfW).toFixed(1)},${(baseY - py * halfW).toFixed(1)}`;
  return `${p1} ${p2} ${p3}`;
}

/* ==========================================================================
   1. Interactive SVG RRG Chart (Relative Rotation Graph)
   ========================================================================== */

/**
 * Render Interactive SVG RRG Chart with 4 labeled quadrants, 5-point trails,
 * hover/focus readout tooltip, label density toggle, and click selection.
 *
 * @param {Array<Record<string, any>>} items
 * @param {'weekly'|'daily'} [timeframe='weekly']
 * @param {{
 *   width?: number,
 *   height?: number,
 *   selectedId?: string|null,
 *   showLabels?: boolean,
 *   onSelect?: (item: any) => void
 * }} [opts]
 * @returns {HTMLElement}
 */
export function renderRrgSvg(items = [], timeframe = 'weekly', opts = {}) {
  const {
    width = 640,
    height = 430,
    selectedId = null,
    onSelect = null,
  } = opts;

  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    return el('div', { class: 'tbl-empty' }, 'ไม่มีข้อมูล RRG สำหรับมุมมองนี้');
  }

  let showLabels = typeof opts.showLabels === 'boolean' ? opts.showLabels : list.length <= 18;
  let activeId = selectedId;

  const padL = 48;
  const padR = 20;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const parsed = list
    .map((item) => {
      const tf = item?.[timeframe] || item?.weekly || {};
      const rawTrail = Array.isArray(tf.trail) ? tf.trail : [];
      const trail = rawTrail
        .filter((pt) => Array.isArray(pt) && pt.length >= 2 && isNum(pt[0]) && isNum(pt[1]))
        .map((pt) => [pt[0], pt[1]]);
      const rsR = isNum(tf.rs_ratio) ? tf.rs_ratio : trail.length ? trail[trail.length - 1][0] : null;
      const rsM = isNum(tf.rs_mom) ? tf.rs_mom : trail.length ? trail[trail.length - 1][1] : null;
      if (!isNum(rsR) || !isNum(rsM)) return null;
      if (trail.length === 0) trail.push([rsR, rsM]);
      const qk = quadKey(tf.quad);
      return { item, tf, trail, rsR, rsM, qk };
    })
    .filter(Boolean);

  if (parsed.length === 0) {
    return el('div', { class: 'tbl-empty' }, 'ข้อมูลพิกัด RRG ไม่ครบถ้วน');
  }

  const allX = [100];
  const allY = [100];
  for (const p of parsed) {
    allX.push(p.rsR);
    allY.push(p.rsM);
    for (const [tx, ty] of p.trail) {
      allX.push(tx);
      allY.push(ty);
    }
  }

  const rawMinX = Math.min(...allX);
  const rawMaxX = Math.max(...allX);
  const rawMinY = Math.min(...allY);
  const rawMaxY = Math.max(...allY);

  const baseHalfSpanX = Math.max(2.6, Math.max(100 - rawMinX, rawMaxX - 100) * 1.18);
  const baseHalfSpanY = Math.max(2.0, Math.max(100 - rawMinY, rawMaxY - 100) * 1.22);

  // Interactive zoom & pan state (optionally shared with parent view)
  const MIN_ZOOM = 0.8;
  const MAX_ZOOM = 8.0;
  const ZOOM_STEP = 1.4;
  const zState =
    opts.zoomState && typeof opts.zoomState === 'object'
      ? opts.zoomState
      : { zoom: 1.0, centerX: 100.0, centerY: 100.0 };
  if (!isNum(zState.zoom) || zState.zoom < MIN_ZOOM || zState.zoom > MAX_ZOOM) zState.zoom = 1.0;
  if (!isNum(zState.centerX)) zState.centerX = 100.0;
  if (!isNum(zState.centerY)) zState.centerY = 100.0;

  function clampViewport() {
    zState.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zState.zoom));
    const maxOffsetX = baseHalfSpanX * 1.1;
    const maxOffsetY = baseHalfSpanY * 1.1;
    zState.centerX = Math.max(100 - maxOffsetX, Math.min(100 + maxOffsetX, zState.centerX));
    zState.centerY = Math.max(100 - maxOffsetY, Math.min(100 + maxOffsetY, zState.centerY));
  }

  function currentBounds() {
    const hsX = baseHalfSpanX / zState.zoom;
    const hsY = baseHalfSpanY / zState.zoom;
    return {
      minX: zState.centerX - hsX,
      maxX: zState.centerX + hsX,
      minY: zState.centerY - hsY,
      maxY: zState.centerY + hsY,
    };
  }

  // Build wrapper, controls, SVG, and live detail readout
  const wrap = el('div', {
    class: 'rrg-wrap',
    style: { display: 'flex', flexDirection: 'column', gap: '8px' },
  });

  const zoomBadge = el(
    'span',
    {
      class: 'num muted',
      'data-rrg-zoom': 'level',
      style: { fontSize: '11px', minWidth: '34px', textAlign: 'center' },
    },
    `${zState.zoom.toFixed(1)}x`
  );

  const zoomOutBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm num',
      'data-rrg-zoom': 'out',
      title: 'ซูมออก (Zoom Out)',
      'aria-label': 'ซูมออกกราฟ RRG',
      onClick: () => applyZoom(zState.zoom / ZOOM_STEP),
    },
    '−'
  );

  const zoomInBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm num',
      'data-rrg-zoom': 'in',
      title: 'ซูมเข้าเพื่อดูจุดที่เบียดกัน (Zoom In)',
      'aria-label': 'ซูมเข้ากราฟ RRG',
      onClick: () => applyZoom(zState.zoom * ZOOM_STEP),
    },
    '+'
  );

  const zoomResetBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      'data-rrg-zoom': 'reset',
      title: 'รีเซ็ตมุมมองกลับ 1.0x',
      'aria-label': 'รีเซ็ตซูมกราฟ RRG',
      onClick: () => {
        zState.zoom = 1.0;
        zState.centerX = 100.0;
        zState.centerY = 100.0;
        redrawPlot();
      },
    },
    'รีเซ็ต'
  );

  const labelToggleBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      onClick: () => {
        showLabels = !showLabels;
        updateVisualState(activeId);
        labelToggleBtn.textContent = showLabels ? 'ซ่อนป้ายชื่อกลุ่ม' : 'แสดงป้ายชื่อกลุ่ม';
      },
    },
    showLabels ? 'ซ่อนป้ายชื่อกลุ่ม' : 'แสดงป้ายชื่อกลุ่ม'
  );

  const controls = el(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap',
        fontSize: '11.5px',
      },
    },
    [
      el('span', { class: 'muted' }, 'วงกลมโปร่ง = 5 ช่วงก่อน → ลูกศรทึบ = ล่าสุด · เลื่อนลูกกลิ้งเพื่อซูม / ลากเพื่อเลื่อน'),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' } }, [
        zoomOutBtn,
        zoomBadge,
        zoomInBtn,
        zoomResetBtn,
        labelToggleBtn,
      ]),
    ]
  );

  const clipId = `rrg-clip-${timeframe}-${Math.random().toString(36).slice(2, 8)}`;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `กราฟ Relative Rotation Graph (${timeframe === 'daily' ? 'รายวัน' : 'รายสัปดาห์'})`,
    style:
      'display:block;width:100%;height:auto;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);touch-action:none;user-select:none;',
  });

  // Tooltip / Inspection bar beneath SVG
  const readout = el('div', {
    class: 'kv-mini',
    style: {
      minHeight: '54px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '10px',
      flexWrap: 'wrap',
      padding: '8px 10px',
    },
  });

  function renderReadout(entry) {
    readout.textContent = '';
    if (!entry) {
      readout.appendChild(
        el(
          'span',
          { class: 'muted' },
          'ชี้เมาส์หรือคลิกจุดบนกราฟ RRG เพื่อดูค่า RS-Ratio, RS-Momentum, NVDR 20D และหุ้นตัวอย่างในกลุ่ม'
        )
      );
      return;
    }
    const { item, tf } = entry;
    const previews = Array.isArray(item.members_preview) ? item.members_preview.slice(0, 5) : [];

    const leftInfo = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: '0' } }, [
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
        el('strong', { class: 'strong' }, `${item.name_th || item.name} (${item.id})`),
        item.name && item.name_th ? el('span', { class: 'muted' }, item.name) : null,
        renderQuadBadge(tf.quad, { showThai: true }),
      ]),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '11.5px' } }, [
        el('span', { class: 'num' }, [
          el('span', { class: 'muted' }, 'RS-Ratio: '),
          fmtNum(tf.rs_ratio, 1),
          ' ',
          el('span', { class: tf.dir_r === 'up' ? 'pos' : tf.dir_r === 'down' ? 'neg' : 'muted' }, dirArrow(tf.dir_r)),
        ]),
        el('span', { class: 'num' }, [
          el('span', { class: 'muted' }, 'RS-Mom: '),
          fmtNum(tf.rs_mom, 1),
          ' ',
          el('span', { class: tf.dir_m === 'up' ? 'pos' : tf.dir_m === 'down' ? 'neg' : 'muted' }, dirArrow(tf.dir_m)),
        ]),
        el('span', { class: 'num' }, [
          el('span', { class: 'muted' }, '3M vs SET: '),
          el('span', { class: valSignClass(item.r3m_vs_set) }, fmtPct(item.r3m_vs_set, 1)),
        ]),
        el('span', { class: 'num' }, [
          el('span', { class: 'muted' }, 'NVDR 20D: '),
          el('span', { class: valSignClass(item.nvdr_20d_m) }, fmtMoneyM(item.nvdr_20d_m, 1, { signed: true })),
        ]),
        el('span', { class: 'num muted' }, `>SMA100: ${fmtNum(item.gt_sma100_count, 0)}/${fmtNum(item.member_count, 0)}`),
      ]),
    ]);

    const rightInfo = el(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' } },
      previews.length > 0
        ? [el('span', { class: 'muted', style: { fontSize: '11px' } }, 'หุ้นนำ:'), ...previews.map((tk) => renderTickerLink(tk, { chip: true }))]
        : []
    );

    readout.appendChild(leftInfo);
    if (previews.length > 0) readout.appendChild(rightInfo);
  }

  let groupNodes = new Map();

  function updateVisualState(focusId) {
    for (const [id, refs] of groupNodes.entries()) {
      const isFocused = Boolean(focusId) && id === focusId;
      const isDimmed = Boolean(focusId) && !isFocused;
      refs.g.setAttribute('opacity', isDimmed ? '0.24' : '1');
      refs.ring.setAttribute('opacity', isFocused ? '0.95' : '0');
      refs.lbl.setAttribute('opacity', showLabels || isFocused ? '1' : '0');
      if (isFocused) {
        refs.g.parentNode?.appendChild(refs.g);
      }
    }
  }

  function updateZoomControls() {
    zoomBadge.textContent = `${zState.zoom.toFixed(1)}x`;
    zoomInBtn.disabled = zState.zoom >= MAX_ZOOM - 1e-4;
    zoomOutBtn.disabled = zState.zoom <= MIN_ZOOM + 1e-4;
    const isDefault =
      Math.abs(zState.zoom - 1.0) < 1e-3 &&
      Math.abs(zState.centerX - 100.0) < 1e-3 &&
      Math.abs(zState.centerY - 100.0) < 1e-3;
    zoomResetBtn.disabled = isDefault;
    svg.style.cursor = zState.zoom > 1.01 ? 'grab' : 'default';
  }

  function applyZoom(targetZoom, anchorSvgX = null, anchorSvgY = null) {
    const oldBounds = currentBounds();
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
    if (anchorSvgX !== null && anchorSvgY !== null) {
      // Keep the data coordinate under the cursor pinned during wheel/dblclick zoom
      const fx = Math.max(0, Math.min(1, (anchorSvgX - padL) / plotW));
      const fy = Math.max(0, Math.min(1, (anchorSvgY - padT) / plotH));
      const dataX = oldBounds.minX + fx * (oldBounds.maxX - oldBounds.minX);
      const dataY = oldBounds.maxY - fy * (oldBounds.maxY - oldBounds.minY);
      const newSpanX = (2 * baseHalfSpanX) / newZoom;
      const newSpanY = (2 * baseHalfSpanY) / newZoom;
      zState.centerX = dataX + (0.5 - fx) * newSpanX;
      zState.centerY = dataY - (0.5 - fy) * newSpanY;
    }
    zState.zoom = newZoom;
    clampViewport();
    redrawPlot();
  }

  function redrawPlot() {
    clampViewport();
    const { minX, maxX, minY, maxY } = currentBounds();
    const xOf = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;
    const yOf = (v) => padT + (1 - (v - minY) / (maxY - minY)) * plotH;
    const cx100 = xOf(100);
    const cy100 = yOf(100);
    const clampedCx = Math.max(padL, Math.min(padL + plotW, cx100));
    const clampedCy = Math.max(padT, Math.min(padT + plotH, cy100));

    svg.textContent = '';
    groupNodes = new Map();

    // Clip path for zoomed plot contents
    const defs = svgEl('defs', {}, [
      svgEl('clipPath', { id: clipId }, [
        svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH }),
      ]),
    ]);
    svg.appendChild(defs);

    const clippedLayer = svgEl('g', { 'clip-path': `url(#${clipId})` });

    // 4 Quadrant semantic background fills (re-projected cleanly under zoom/pan)
    const quadRects = [
      { x: padL,      y: padT,      w: clampedCx - padL,         h: clampedCy - padT,         fill: QUAD_META.improving.soft },
      { x: clampedCx, y: padT,      w: padL + plotW - clampedCx, h: clampedCy - padT,         fill: QUAD_META.leading.soft },
      { x: padL,      y: clampedCy, w: clampedCx - padL,         h: padT + plotH - clampedCy, fill: QUAD_META.lagging.soft },
      { x: clampedCx, y: clampedCy, w: padL + plotW - clampedCx, h: padT + plotH - clampedCy, fill: QUAD_META.weakening.soft },
    ];
    for (const qr of quadRects) {
      if (qr.w > 0.5 && qr.h > 0.5) {
        clippedLayer.appendChild(
          svgEl('rect', {
            x: qr.x.toFixed(1),
            y: qr.y.toFixed(1),
            width: qr.w.toFixed(1),
            height: qr.h.toFixed(1),
            fill: qr.fill,
            opacity: '0.68',
          })
        );
      }
    }

    // Subtle gridlines & axis tick labels
    const xTicks = niceTicks(minX, maxX, 5);
    const yTicks = niceTicks(minY, maxY, 5);

    for (const xt of xTicks) {
      const px = xOf(xt);
      if (px < padL - 1 || px > padL + plotW + 1) continue;
      if (Math.abs(xt - 100) > 1e-4) {
        clippedLayer.appendChild(
          svgEl('line', {
            x1: px.toFixed(1),
            y1: padT,
            x2: px.toFixed(1),
            y2: padT + plotH,
            stroke: 'var(--line)',
            'stroke-width': '1',
            'stroke-dasharray': '2 3',
          })
        );
      }
      svg.appendChild(
        svgEl(
          'text',
          {
            x: px.toFixed(1),
            y: (padT + plotH + 14).toFixed(1),
            'text-anchor': 'middle',
            fill: Math.abs(xt - 100) < 1e-4 ? 'var(--ink-strong)' : 'var(--muted)',
            'font-size': '10',
            'font-weight': Math.abs(xt - 100) < 1e-4 ? '700' : '400',
            'font-family': 'var(--mono)',
          },
          fmtNum(xt, 1)
        )
      );
    }

    for (const yt of yTicks) {
      const py = yOf(yt);
      if (py < padT - 1 || py > padT + plotH + 1) continue;
      if (Math.abs(yt - 100) > 1e-4) {
        clippedLayer.appendChild(
          svgEl('line', {
            x1: padL,
            y1: py.toFixed(1),
            x2: padL + plotW,
            y2: py.toFixed(1),
            stroke: 'var(--line)',
            'stroke-width': '1',
            'stroke-dasharray': '2 3',
          })
        );
      }
      svg.appendChild(
        svgEl(
          'text',
          {
            x: (padL - 6).toFixed(1),
            y: (py + 3.5).toFixed(1),
            'text-anchor': 'end',
            fill: Math.abs(yt - 100) < 1e-4 ? 'var(--ink-strong)' : 'var(--muted)',
            'font-size': '10',
            'font-weight': Math.abs(yt - 100) < 1e-4 ? '700' : '400',
            'font-family': 'var(--mono)',
          },
          fmtNum(yt, 1)
        )
      );
    }

    // 100,100 Crosshair lines (clipped)
    if (cx100 >= padL && cx100 <= padL + plotW) {
      clippedLayer.appendChild(
        svgEl('line', {
          x1: cx100.toFixed(1),
          y1: padT,
          x2: cx100.toFixed(1),
          y2: padT + plotH,
          stroke: 'var(--ink)',
          'stroke-width': '1.25',
          opacity: '0.55',
        })
      );
    }
    if (cy100 >= padT && cy100 <= padT + plotH) {
      clippedLayer.appendChild(
        svgEl('line', {
          x1: padL,
          y1: cy100.toFixed(1),
          x2: padL + plotW,
          y2: cy100.toFixed(1),
          stroke: 'var(--ink)',
          'stroke-width': '1.25',
          opacity: '0.55',
        })
      );
    }

    // Quadrant corner labels (only show quadrants visible in current viewport)
    const qLabels = [
      { show: clampedCx > padL + 50 && clampedCy > padT + 20, x: padL + 8,         y: padT + 15,         anchor: 'start', text: 'IMPROVING · เริ่มฟื้น', color: QUAD_META.improving.color },
      { show: clampedCx < padL + plotW - 50 && clampedCy > padT + 20, x: padL + plotW - 8, y: padT + 15, anchor: 'end',   text: 'LEADING · นำตลาด',    color: QUAD_META.leading.color },
      { show: clampedCx > padL + 50 && clampedCy < padT + plotH - 20, x: padL + 8, y: padT + plotH - 7,  anchor: 'start', text: 'LAGGING · ตามหลัง',    color: QUAD_META.lagging.color },
      { show: clampedCx < padL + plotW - 50 && clampedCy < padT + plotH - 20, x: padL + plotW - 8, y: padT + plotH - 7, anchor: 'end', text: 'WEAKENING · ชะลอตัว', color: QUAD_META.weakening.color },
    ];
    for (const ql of qLabels) {
      if (!ql.show) continue;
      clippedLayer.appendChild(
        svgEl(
          'text',
          {
            x: ql.x.toFixed(1),
            y: ql.y.toFixed(1),
            'text-anchor': ql.anchor,
            fill: ql.color,
            'font-size': '10.5',
            'font-weight': '700',
            'letter-spacing': '0.04em',
            opacity: '0.92',
          },
          ql.text
        )
      );
    }

    // Draw group trails & heads inside clippedLayer (constant crisp screen size under zoom!)
    const itemsLayer = svgEl('g', { class: 'rrg-items-layer' });
    for (const entry of parsed) {
      const { item, tf, trail, rsR, rsM, qk } = entry;
      const color = QUAD_META[qk].color;
      const g = svgEl('g', {
        class: 'rrg-item',
        'data-group-id': item.id,
        tabindex: '0',
        role: 'button',
        'aria-label': `${item.name_th || item.name} (${item.id}): ${tf.quad} RS-Ratio ${fmtNum(rsR, 1)}, RS-Momentum ${fmtNum(rsM, 1)}`,
        style: 'cursor:pointer;outline:none;',
      });

      g.appendChild(
        svgEl(
          'title',
          {},
          `${item.name_th || item.name} (${item.id}) · ${tf.quad}\nRS-Ratio: ${fmtNum(rsR, 1)} | RS-Mom: ${fmtNum(rsM, 1)}\n3M vs SET: ${fmtPct(item.r3m_vs_set, 1)} | NVDR 20D: ${fmtMoneyM(item.nvdr_20d_m, 1, { signed: true })}`
        )
      );

      const nPts = trail.length;
      for (let i = 0; i < nPts - 1; i++) {
        const [x1v, y1v] = trail[i];
        const [x2v, y2v] = trail[i + 1];
        const frac = (i + 1) / Math.max(1, nPts - 1);
        const op = (0.22 + frac * 0.72).toFixed(2);
        const sw = (1.1 + frac * 1.1).toFixed(2);
        g.appendChild(
          svgEl('line', {
            x1: xOf(x1v).toFixed(1),
            y1: yOf(y1v).toFixed(1),
            x2: xOf(x2v).toFixed(1),
            y2: yOf(y2v).toFixed(1),
            stroke: color,
            'stroke-width': sw,
            'stroke-linecap': 'round',
            opacity: op,
          })
        );
      }

      if (nPts >= 2) {
        const [sx, sy] = trail[0];
        g.appendChild(
          svgEl('circle', {
            cx: xOf(sx).toFixed(1),
            cy: yOf(sy).toFixed(1),
            r: '3.1',
            fill: 'var(--bg)',
            stroke: color,
            'stroke-width': '1.5',
            opacity: '0.85',
          })
        );
      }

      for (let i = 1; i < nPts - 1; i++) {
        const [mx, my] = trail[i];
        g.appendChild(
          svgEl('circle', {
            cx: xOf(mx).toFixed(1),
            cy: yOf(my).toFixed(1),
            r: '2',
            fill: color,
            opacity: '0.6',
          })
        );
      }

      const headX = xOf(rsR);
      const headY = yOf(rsM);
      const ring = svgEl('circle', {
        class: 'rrg-ring',
        cx: headX.toFixed(1),
        cy: headY.toFixed(1),
        r: '8.5',
        fill: 'none',
        stroke: 'var(--vino)',
        'stroke-width': '1.75',
        opacity: '0',
      });
      g.appendChild(ring);

      const prevPt = nPts >= 2 ? trail[nPts - 2] : null;
      const arrowPts = prevPt ? arrowPolygonPoints(xOf(prevPt[0]), yOf(prevPt[1]), headX, headY, 8) : null;
      if (arrowPts) {
        g.appendChild(
          svgEl('polygon', {
            points: arrowPts,
            fill: color,
            stroke: 'var(--bg)',
            'stroke-width': '0.9',
          })
        );
      } else {
        g.appendChild(
          svgEl('circle', {
            cx: headX.toFixed(1),
            cy: headY.toFixed(1),
            r: '4.4',
            fill: color,
            stroke: 'var(--bg)',
            'stroke-width': '1.2',
          })
        );
      }

      g.appendChild(
        svgEl('circle', {
          cx: headX.toFixed(1),
          cy: headY.toFixed(1),
          r: '11',
          fill: 'transparent',
        })
      );

      const shortId = String(item.id || '').replace(/^\./, '');
      const anchorRight = headX > padL + plotW - 65;
      const lbl = svgEl(
        'text',
        {
          class: 'rrg-lbl',
          x: (headX + (anchorRight ? -8 : 8)).toFixed(1),
          y: (headY - 5).toFixed(1),
          'text-anchor': anchorRight ? 'end' : 'start',
          fill: 'var(--ink-strong)',
          'font-size': '10',
          'font-weight': '600',
          'font-family': 'var(--mono)',
        },
        shortId
      );
      g.appendChild(lbl);

      g.addEventListener('mouseenter', () => {
        if (dragState.moved) return;
        updateVisualState(item.id);
        renderReadout(entry);
      });
      g.addEventListener('focus', () => {
        updateVisualState(item.id);
        renderReadout(entry);
      });
      g.addEventListener('mouseleave', () => {
        if (dragState.moved) return;
        updateVisualState(activeId);
        const pinned = parsed.find((p) => p.item.id === activeId) || null;
        renderReadout(pinned);
      });
      g.addEventListener('click', (ev) => {
        if (dragState.moved) return;
        ev.stopPropagation();
        activeId = activeId === item.id ? null : item.id;
        updateVisualState(activeId);
        const pinned = parsed.find((p) => p.item.id === activeId) || null;
        renderReadout(pinned);
        if (typeof onSelect === 'function') onSelect(activeId ? item : null);
      });
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      });

      itemsLayer.appendChild(g);
      groupNodes.set(item.id, { g, ring, lbl, entry });
    }

    clippedLayer.appendChild(itemsLayer);
    svg.appendChild(clippedLayer);

    // Outer plot border
    svg.appendChild(
      svgEl('rect', {
        x: padL,
        y: padT,
        width: plotW,
        height: plotH,
        fill: 'none',
        stroke: 'var(--line-strong)',
        'stroke-width': '1',
      })
    );

    // Axis captions
    svg.appendChild(
      svgEl(
        'text',
        {
          x: (padL + plotW / 2).toFixed(1),
          y: (height - 6).toFixed(1),
          'text-anchor': 'middle',
          fill: 'var(--muted)',
          'font-size': '10.5',
          'font-weight': '600',
        },
        'JdK RS-Ratio (ความแข็งแกร่งเทียบ SET · 100 = ตลาด)'
      )
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: '13',
          y: (padT + plotH / 2).toFixed(1),
          'text-anchor': 'middle',
          fill: 'var(--muted)',
          'font-size': '10.5',
          'font-weight': '600',
          transform: `rotate(-90 13 ${(padT + plotH / 2).toFixed(1)})`,
        },
        'JdK RS-Momentum (แรงส่ง)'
      )
    );

    updateVisualState(activeId);
    updateZoomControls();
  }

  // Convert client pointer position to SVG viewBox coords
  function clientToSvg(clientX, clientY) {
    const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { sx: padL + plotW / 2, sy: padT + plotH / 2 };
    }
    return {
      sx: ((clientX - rect.left) / rect.width) * width,
      sy: ((clientY - rect.top) / rect.height) * height,
    };
  }

  // Mouse wheel zoom toward cursor
  svg.addEventListener(
    'wheel',
    (ev) => {
      ev.preventDefault();
      const { sx, sy } = clientToSvg(ev.clientX, ev.clientY);
      const factor = ev.deltaY < 0 ? 1.22 : 1 / 1.22;
      applyZoom(zState.zoom * factor, sx, sy);
    },
    { passive: false }
  );

  // Double-click to zoom in around cursor (or reset if already heavily zoomed)
  svg.addEventListener('dblclick', (ev) => {
    ev.preventDefault();
    const { sx, sy } = clientToSvg(ev.clientX, ev.clientY);
    if (zState.zoom >= MAX_ZOOM * 0.75) {
      zState.zoom = 1.0;
      zState.centerX = 100.0;
      zState.centerY = 100.0;
      redrawPlot();
    } else {
      applyZoom(zState.zoom * 1.8, sx, sy);
    }
  });

  // Drag-to-pan when zoomed
  const dragState = {
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startCenterX: 100.0,
    startCenterY: 100.0,
  };

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (zState.zoom <= 1.01) return;
    dragState.active = true;
    dragState.moved = false;
    dragState.startClientX = ev.clientX;
    dragState.startClientY = ev.clientY;
    dragState.startCenterX = zState.centerX;
    dragState.startCenterY = zState.centerY;
    svg.style.cursor = 'grabbing';
    if (typeof svg.setPointerCapture === 'function') {
      try {
        svg.setPointerCapture(ev.pointerId);
      } catch (_e) {
        // ignore in synthetic DOM
      }
    }
  });

  svg.addEventListener('pointermove', (ev) => {
    if (!dragState.active) return;
    const dxPx = ev.clientX - dragState.startClientX;
    const dyPx = ev.clientY - dragState.startClientY;
    if (!dragState.moved && Math.hypot(dxPx, dyPx) < 4) return;
    dragState.moved = true;
    const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const svgDx = (dxPx / rect.width) * width;
    const svgDy = (dyPx / rect.height) * height;
    const spanX = (2 * baseHalfSpanX) / zState.zoom;
    const spanY = (2 * baseHalfSpanY) / zState.zoom;
    zState.centerX = dragState.startCenterX - (svgDx / plotW) * spanX;
    zState.centerY = dragState.startCenterY + (svgDy / plotH) * spanY;
    redrawPlot();
  });

  function endDrag(ev) {
    if (!dragState.active) return;
    dragState.active = false;
    svg.style.cursor = zState.zoom > 1.01 ? 'grab' : 'default';
    if (ev && typeof svg.releasePointerCapture === 'function') {
      try {
        svg.releasePointerCapture(ev.pointerId);
      } catch (_e) {
        // ignore
      }
    }
    if (dragState.moved) {
      setTimeout(() => {
        dragState.moved = false;
      }, 0);
    }
  }

  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  const initialEntry = parsed.find((p) => p.item.id === activeId) || parsed[0];
  redrawPlot();
  renderReadout(activeId ? initialEntry : null);

  wrap.appendChild(controls);
  wrap.appendChild(svg);
  wrap.appendChild(readout);
  return wrap;
}

/* ==========================================================================
   2. 60-Day 4-Investor Cumulative Net Flow SVG Chart
   ========================================================================== */

const FLOW_SERIES = [
  { key: 'foreign', label: 'ต่างชาติ (Foreign)', color: 'var(--vino)',        width: '2.2', dash: null },
  { key: 'inst',    label: 'สถาบัน (Inst)',       color: 'var(--q-improving)', width: '1.8', dash: null },
  { key: 'retail',  label: 'รายย่อย (Retail)',    color: 'var(--up)',          width: '1.8', dash: null },
  { key: 'prop',    label: 'บัญชี บล. (Prop)',    color: 'var(--gold)',        width: '1.6', dash: '4 2.5' },
];

/**
 * Render 60-day cumulative net flow SVG chart for the 4 SET investor groups
 * with interactive hover vertical crosshair and numeric readout.
 *
 * @param {Array<{ d: string, set?: number, inst: number, prop: number, foreign: number, retail: number }>} series60d
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {HTMLElement}
 */
export function renderFlowCumulativeSvg(series60d = [], opts = {}) {
  const { width = 560, height = 220 } = opts;
  const rows = Array.isArray(series60d) ? series60d : [];
  if (rows.length < 2) {
    return el('div', { class: 'tbl-empty' }, 'ไม่มีข้อมูลกระแสเงินทุนย้อนหลัง 60 วัน');
  }

  // Accumulate daily net flow into 60D cumulative curves
  const cum = { foreign: 0, inst: 0, prop: 0, retail: 0 };
  const pts = rows.map((r) => {
    for (const s of FLOW_SERIES) {
      const v = isNum(r?.[s.key]) ? r[s.key] : 0;
      cum[s.key] += v;
    }
    return {
      d: r.d || DASH,
      set: isNum(r.set) ? r.set : null,
      daily: {
        foreign: isNum(r.foreign) ? r.foreign : 0,
        inst: isNum(r.inst) ? r.inst : 0,
        prop: isNum(r.prop) ? r.prop : 0,
        retail: isNum(r.retail) ? r.retail : 0,
      },
      cum: { ...cum },
    };
  });

  let minV = 0;
  let maxV = 0;
  for (const p of pts) {
    for (const s of FLOW_SERIES) {
      minV = Math.min(minV, p.cum[s.key]);
      maxV = Math.max(maxV, p.cum[s.key]);
    }
  }
  const padVal = Math.max(500, (maxV - minV) * 0.1);
  minV -= padVal;
  maxV += padVal;

  const padL = 56;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xAt = (i) => padL + (i / (pts.length - 1)) * plotW;
  const yAt = (v) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;
  const zeroY = yAt(0);

  const wrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' } });

  // Live hover readout strip
  const readoutBar = el('div', {
    class: 'kv-mini',
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '8px',
      flexWrap: 'wrap',
      fontSize: '11px',
      padding: '5px 8px',
    },
  });

  function updateReadout(idx) {
    const p = pts[idx] || pts[pts.length - 1];
    readoutBar.textContent = '';
    const dateLabel = idx === pts.length - 1 ? `สะสม ${pts.length} วัน (${p.d})` : `สะสมถึง ${p.d}`;
    readoutBar.appendChild(
      el('span', { class: 'strong num' }, [
        dateLabel,
        isNum(p.set) ? el('span', { class: 'muted' }, ` · SET ${fmtNum(p.set, 1)}`) : null,
      ])
    );
    const itemsWrap = el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } });
    for (const s of FLOW_SERIES) {
      const val = p.cum[s.key];
      itemsWrap.appendChild(
        el('span', { class: 'num nowrap' }, [
          el('span', {
            style: {
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: s.color,
              marginRight: '4px',
              verticalAlign: 'middle',
            },
          }),
          `${s.label.split(' ')[0]}: `,
          el('strong', { class: valSignClass(val) }, fmtMoneyM(val, 0, { signed: true, unit: '' })),
        ])
      );
    }
    readoutBar.appendChild(itemsWrap);
  }

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'กราฟยอดซื้อขายสะสม 60 วัน 4 กลุ่มนักลงทุน (ล้านบาท)',
    style: 'display:block;width:100%;height:auto;background:var(--bg-alt);border:1px solid var(--line);border-radius:var(--radius);',
  });

  // Horizontal gridlines
  const yTicks = niceTicks(minV, maxV, 4);
  for (const yt of yTicks) {
    const py = yAt(yt);
    svg.appendChild(
      svgEl('line', {
        x1: padL,
        y1: py.toFixed(1),
        x2: padL + plotW,
        y2: py.toFixed(1),
        stroke: Math.abs(yt) < 1e-4 ? 'var(--line-strong)' : 'var(--line)',
        'stroke-width': Math.abs(yt) < 1e-4 ? '1.2' : '0.8',
        'stroke-dasharray': Math.abs(yt) < 1e-4 ? null : '2 3',
      })
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: (padL - 6).toFixed(1),
          y: (py + 3.5).toFixed(1),
          'text-anchor': 'end',
          fill: 'var(--muted)',
          'font-size': '9.5',
          'font-family': 'var(--mono)',
        },
        fmtNum(yt, 0)
      )
    );
  }

  // Zero line guarantee
  svg.appendChild(
    svgEl('line', {
      x1: padL,
      y1: zeroY.toFixed(1),
      x2: padL + plotW,
      y2: zeroY.toFixed(1),
      stroke: 'var(--ink)',
      'stroke-width': '1',
      opacity: '0.4',
    })
  );

  // Series paths
  for (const s of FLOW_SERIES) {
    const dAttr = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)},${yAt(p.cum[s.key]).toFixed(1)}`)
      .join(' ');
    svg.appendChild(
      svgEl('path', {
        d: dAttr,
        fill: 'none',
        stroke: s.color,
        'stroke-width': s.width,
        'stroke-dasharray': s.dash,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );
  }

  // X-axis reference dates (start, mid, end)
  const midIdx = Math.floor((pts.length - 1) / 2);
  const xMarkers = [
    { idx: 0, anchor: 'start' },
    { idx: midIdx, anchor: 'middle' },
    { idx: pts.length - 1, anchor: 'end' },
  ];
  for (const xm of xMarkers) {
    svg.appendChild(
      svgEl(
        'text',
        {
          x: xAt(xm.idx).toFixed(1),
          y: (height - 6).toFixed(1),
          'text-anchor': xm.anchor,
          fill: 'var(--muted)',
          'font-size': '9.5',
          'font-family': 'var(--mono)',
        },
        pts[xm.idx].d
      )
    );
  }

  // Interactive hover vertical cursor & dots
  const hoverLine = svgEl('line', {
    x1: xAt(pts.length - 1).toFixed(1),
    y1: padT,
    x2: xAt(pts.length - 1).toFixed(1),
    y2: padT + plotH,
    stroke: 'var(--ink)',
    'stroke-width': '1',
    'stroke-dasharray': '3 2',
    opacity: '0',
  });
  svg.appendChild(hoverLine);

  const hoverDots = {};
  for (const s of FLOW_SERIES) {
    const dot = svgEl('circle', {
      cx: xAt(pts.length - 1).toFixed(1),
      cy: yAt(pts[pts.length - 1].cum[s.key]).toFixed(1),
      r: '3.2',
      fill: s.color,
      stroke: 'var(--bg)',
      'stroke-width': '1.2',
      opacity: '0',
    });
    svg.appendChild(dot);
    hoverDots[s.key] = dot;
  }

  function showHoverIndex(idx) {
    const clamped = Math.max(0, Math.min(pts.length - 1, idx));
    const hx = xAt(clamped).toFixed(1);
    hoverLine.setAttribute('x1', hx);
    hoverLine.setAttribute('x2', hx);
    hoverLine.setAttribute('opacity', '0.55');
    for (const s of FLOW_SERIES) {
      hoverDots[s.key].setAttribute('cx', hx);
      hoverDots[s.key].setAttribute('cy', yAt(pts[clamped].cum[s.key]).toFixed(1));
      hoverDots[s.key].setAttribute('opacity', '1');
    }
    updateReadout(clamped);
  }

  function clearHover() {
    hoverLine.setAttribute('opacity', '0');
    for (const s of FLOW_SERIES) {
      hoverDots[s.key].setAttribute('opacity', '0');
    }
    updateReadout(pts.length - 1);
  }

  const overlay = svgEl('rect', {
    x: padL,
    y: padT,
    width: plotW,
    height: plotH,
    fill: 'transparent',
    style: 'cursor:crosshair;',
  });
  overlay.addEventListener('mousemove', (ev) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((ev.clientX - rect.left) / rect.width) * width;
    const ratio = (svgX - padL) / plotW;
    const idx = Math.round(ratio * (pts.length - 1));
    showHoverIndex(idx);
  });
  overlay.addEventListener('mouseleave', clearHover);
  svg.appendChild(overlay);

  // Legend row
  const legend = el(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap',
        fontSize: '11px',
        color: 'var(--muted)',
      },
    },
    [
      el(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
        FLOW_SERIES.map((s) =>
          el('span', { class: 'nowrap' }, [
            el('span', {
              style: {
                display: 'inline-block',
                width: '10px',
                height: '3px',
                background: s.color,
                marginRight: '4px',
                verticalAlign: 'middle',
              },
            }),
            s.label,
          ])
        )
      ),
      el('span', { class: 'num' }, 'หน่วย: ล้านบาท (สะสม 60 วัน)'),
    ]
  );

  updateReadout(pts.length - 1);
  wrap.appendChild(readoutBar);
  wrap.appendChild(svg);
  wrap.appendChild(legend);
  return wrap;
}

/* ==========================================================================
   3. Horizontal Diverging Bar Chart (Risk-on vs Risk-off Sectors)
   ========================================================================== */

/**
 * Render Horizontal Diverging Bar Chart for sector relative performance (r3m_vs_set).
 *
 * @param {Array<{ sym: string, name: string, r3m_vs_set: number, trend?: string }>} items
 * @param {{ width?: number, rowHeight?: number, maxAbs?: number|null, title?: string }} [opts]
 * @returns {SVGElement|HTMLElement}
 */
export function renderDivergingBarSvg(items = [], opts = {}) {
  const { width = 500, rowHeight = 26, maxAbs = null, title = '3M vs SET (%)' } = opts;
  const rows = Array.isArray(items) ? items : [];
  if (rows.length === 0) {
    return el('div', { class: 'tbl-empty' }, 'ไม่มีข้อมูลกลุ่มธุรกิจ');
  }

  const vals = rows.map((r) => (isNum(r.r3m_vs_set) ? Math.abs(r.r3m_vs_set) : 0));
  const scaleMax = Math.max(5, isNum(maxAbs) && maxAbs > 0 ? maxAbs : Math.max(...vals, 5) * 1.15);

  const labelW = 138;
  const valW = 72;
  const padT = 8;
  const padB = 8;
  const barAreaW = Math.max(120, width - labelW - valW - 12);
  const zeroX = labelW + barAreaW / 2;
  const halfW = barAreaW / 2 - 4;
  const height = padT + padB + rows.length * rowHeight;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': title,
    style: 'display:block;width:100%;height:auto;',
  });

  // Center zero axis
  svg.appendChild(
    svgEl('line', {
      x1: zeroX.toFixed(1),
      y1: padT - 2,
      x2: zeroX.toFixed(1),
      y2: height - padB + 2,
      stroke: 'var(--line-strong)',
      'stroke-width': '1.2',
    })
  );

  rows.forEach((row, idx) => {
    const cy = padT + idx * rowHeight + rowHeight / 2;
    const v = isNum(row.r3m_vs_set) ? row.r3m_vs_set : 0;
    const barW = Math.min(halfW, (Math.abs(v) / scaleMax) * halfW);
    const barH = Math.max(10, rowHeight - 12);
    const barY = cy - barH / 2;
    const isPos = v >= 0;
    const fillVar = v > 0 ? 'var(--up)' : v < 0 ? 'var(--dn)' : 'var(--muted)';
    const trendSym = row.trend === 'Uptrend' ? '▲' : row.trend === 'Downtrend' ? '▼' : '◆';
    const trendCol = row.trend === 'Uptrend' ? 'var(--up)' : row.trend === 'Downtrend' ? 'var(--dn)' : 'var(--warn-ink)';

    const g = svgEl('g');
    g.appendChild(
      svgEl(
        'title',
        {},
        `${row.name || row.sym} (${row.sym || ''}): ${fmtPct(row.r3m_vs_set, 1)} เทียบ SET · Trend: ${row.trend || DASH}`
      )
    );

    // Subtle track
    g.appendChild(
      svgEl('rect', {
        x: labelW,
        y: barY.toFixed(1),
        width: barAreaW,
        height: barH.toFixed(1),
        rx: '2',
        fill: 'var(--steel)',
        opacity: '0.32',
      })
    );

    // Left label: trend indicator + Thai sector name
    g.appendChild(
      svgEl(
        'text',
        {
          x: '2',
          y: (cy + 3.5).toFixed(1),
          fill: trendCol,
          'font-size': '9.5',
        },
        trendSym
      )
    );
    g.appendChild(
      svgEl(
        'text',
        {
          x: '14',
          y: (cy + 3.5).toFixed(1),
          fill: 'var(--ink-strong)',
          'font-size': '11.5',
          'font-weight': '600',
        },
        `${row.name || row.sym}`
      )
    );
    if (row.sym) {
      g.appendChild(
        svgEl(
          'text',
          {
            x: (labelW - 6).toFixed(1),
            y: (cy + 3.5).toFixed(1),
            'text-anchor': 'end',
            fill: 'var(--muted)',
            'font-size': '9.5',
            'font-family': 'var(--mono)',
          },
          String(row.sym).replace(/^\./, '')
        )
      );
    }

    // Diverging bar
    if (barW > 0.5) {
      g.appendChild(
        svgEl('rect', {
          x: (isPos ? zeroX : zeroX - barW).toFixed(1),
          y: barY.toFixed(1),
          width: barW.toFixed(1),
          height: barH.toFixed(1),
          rx: '2',
          fill: fillVar,
          opacity: '0.88',
        })
      );
    }

    // Numeric readout column on right
    g.appendChild(
      svgEl(
        'text',
        {
          x: (width - 2).toFixed(1),
          y: (cy + 4).toFixed(1),
          'text-anchor': 'end',
          fill: fillVar,
          'font-size': '11.5',
          'font-weight': '600',
          'font-family': 'var(--mono)',
        },
        fmtPct(row.r3m_vs_set, 1)
      )
    );

    svg.appendChild(g);
  });

  return svg;
}
