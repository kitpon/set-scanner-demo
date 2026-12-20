/**
 * SET Scanner — Sector, Theme & Style Rotation (RRG) View (WP7)
 * Interactive Weekly/Daily RRG SVG, 4 Quadrant Summary Cards, Aligned Bullish box,
 * and Sortable Rotation Table with clickable member ticker chips.
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors (CSS custom properties only).
 * - Zero debug logging or browser dialog popups.
 * - Every ticker rendered via renderTickerLink / [data-tk].
 */

import {
  DASH,
  el,
  fmtMoneyM,
  fmtNum,
  fmtPct,
  isNum,
  renderBadge,
  renderPanel,
  renderQuadBadge,
  renderSortableTable,
  renderTickerLink,
  valSignClass,
} from '../components.js';
import { renderRrgSvg } from '../charts.js';

const VIEW_ORDER = ['sectors', 'themes', 'styles'];
const DEFAULT_LABELS = {
  sectors: 'SET Sectors',
  themes: 'Thai Themes',
  styles: 'Indices & Size',
};

// Spatial 2x2 order matching the RRG chart quadrants exactly:
// Top-Left: Improving | Top-Right: Leading
// Bottom-Left: Lagging | Bottom-Right: Weakening
const QUAD_CARDS = [
  { key: 'Improving', pos: '↖ บนซ้าย',  th: 'เริ่มฟื้น (ฝั่งซ้ายบน)',  desc: 'แรงส่งฟื้นตัว (ยังไม่ใช่จุดยืนยัน)', color: 'var(--q-improving)', soft: 'var(--q-improving-soft)' },
  { key: 'Leading',   pos: '↗ บนขวา',   th: 'นำตลาด (ฝั่งขวาบน)',    desc: 'แข็งกว่า SET และแรงส่งขึ้น',         color: 'var(--q-leading)',   soft: 'var(--q-leading-soft)' },
  { key: 'Lagging',   pos: '↙ ล่างซ้าย', th: 'ตามหลัง (ฝั่งซ้ายล่าง)', desc: 'อ่อนกว่า SET และแรงส่งลง',           color: 'var(--q-lagging)',   soft: 'var(--q-lagging-soft)' },
  { key: 'Weakening', pos: '↘ ล่างขวา',  th: 'ชะลอตัว (ฝั่งขวาล่าง)', desc: 'ยังแข็งกว่า SET แต่แรงส่งแผ่ว',       color: 'var(--q-weakening)', soft: 'var(--q-weakening-soft)' },
];

const DISCLAIMER_TEXT = 'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน · RRG คำนวณเทียบดัชนี .SET';

function dirBadge(dir) {
  if (dir === 'up') return el('span', { class: 'pos', title: 'ทิศทางเพิ่มขึ้น' }, '▲');
  if (dir === 'down') return el('span', { class: 'neg', title: 'ทิศทางลดลง' }, '▼');
  return el('span', { class: 'muted' }, '•');
}

function smaCheck(flag, label) {
  return el(
    'span',
    {
      class: `pill ${flag ? 'badge-up' : 'badge-muted'} num`,
      title: `${label}: ${flag ? 'เหนือเส้นเฉลี่ย' : 'ต่ำกว่าเส้นเฉลี่ย'}`,
    },
    `${flag ? '✓' : '✗'} ${label}`
  );
}

/**
 * Render the Rotation (RRG) view into container.
 * @param {HTMLElement} container
 * @param {Record<string, any>} ctx
 */
export async function render(container, ctx) {
  const rotation = await ctx.loadJson('rotation.json');
  const viewsMap = rotation?.views || {};
  const availableKeys = VIEW_ORDER.filter((k) => viewsMap[k]);
  if (availableKeys.length === 0) {
    container.textContent = '';
    container.appendChild(el('div', { class: 'tbl-empty' }, 'ไม่พบข้อมูล Rotation ใน rotation.json'));
    return;
  }

  const local = {
    viewKey: availableKeys[0],
    timeframe: 'weekly',
    selectedId: null,
    quadFilter: null,
    zoomStates: {},
  };

  function getZoomState(viewKey, tf) {
    const k = `${viewKey}:${tf}`;
    if (!local.zoomStates[k]) {
      local.zoomStates[k] = { zoom: 1.0, centerX: 100.0, centerY: 100.0 };
    }
    return local.zoomStates[k];
  }

  function draw() {
    container.textContent = '';
    const view = viewsMap[local.viewKey] || { label: DEFAULT_LABELS[local.viewKey], items: [] };
    const items = Array.isArray(view.items) ? view.items : [];

    // 1. Toolbar: Sub-view segmented buttons + Timeframe toggle
    const viewSeg = el(
      'div',
      { class: 'seg', role: 'tablist', 'aria-label': 'เลือกมุมมอง Rotation' },
      availableKeys.map((k) => {
        const v = viewsMap[k];
        const count = isNum(v?.count) ? v.count : Array.isArray(v?.items) ? v.items.length : 0;
        return el(
          'button',
          {
            type: 'button',
            class: `seg-btn${local.viewKey === k ? ' active' : ''}`,
            onClick: () => {
              if (local.viewKey === k) return;
              local.viewKey = k;
              local.selectedId = null;
              local.quadFilter = null;
              draw();
            },
          },
          `${v?.label || DEFAULT_LABELS[k] || k} (${count})`
        );
      })
    );

    const tfSeg = el('div', { class: 'seg', role: 'group', 'aria-label': 'เลือกกรอบเวลา RRG' }, [
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.timeframe === 'weekly' ? ' active' : ''}`,
          onClick: () => {
            if (local.timeframe === 'weekly') return;
            local.timeframe = 'weekly';
            draw();
          },
        },
        'รายสัปดาห์ (Weekly)'
      ),
      el(
        'button',
        {
          type: 'button',
          class: `seg-btn${local.timeframe === 'daily' ? ' active' : ''}`,
          onClick: () => {
            if (local.timeframe === 'daily') return;
            local.timeframe = 'daily';
            draw();
          },
        },
        'รายวัน (Daily)'
      ),
    ]);

    container.appendChild(el('div', { class: 'toolbar' }, [viewSeg, tfSeg]));

    // 2. Backtest Callout Banner (.flowbanner)
    const rightCount = isNum(view.right_side_weekly)
      ? view.right_side_weekly
      : items.filter((it) => ['Leading', 'Weakening'].includes(it.weekly?.quad)).length;

    container.appendChild(
      el('div', { class: 'flowbanner' }, [
        el('div', { style: { flex: '1 1 auto' } }, [
          el('strong', { class: 'strong' }, 'วิธีอ่านกราฟ · '),
          rotation?.backtest_note_th ||
            'ใช้ตำแหน่งและเส้นทางย้อนหลังเพื่อดูความแข็งแรงสัมพัทธ์เทียบ SET',
        ]),
        renderBadge(`ฝั่งขวา Weekly ${rightCount}/${items.length}`, rightCount >= items.length / 2 ? 'up' : 'warn'),
      ])
    );

    // 3. RRG Chart + 4 Quadrant Summary Cards + Aligned Bullish
    const rrgChart = renderRrgSvg(items, local.timeframe, {
      selectedId: local.selectedId,
      zoomState: getZoomState(local.viewKey, local.timeframe),
      onSelect: (item) => {
        local.selectedId = item ? item.id : null;
        draw();
      },
    });

    const rrgPanel = renderPanel({
      title: `Relative Rotation Graph · ${view.label || local.viewKey}`,
      subtitle: local.timeframe === 'daily' ? 'รายวัน (Daily)' : 'รายสัปดาห์ (Weekly)',
      variant: 'vino',
      right: local.selectedId
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onClick: () => {
                local.selectedId = null;
                draw();
              },
            },
            `ล้างการเลือก (${local.selectedId})`
          )
        : el('span', { class: 'panel-head-sub num' }, `${items.length} กลุ่ม`),
      body: rrgChart,
    });

    // Group items by current timeframe quadrant
    const byQuad = { Leading: [], Weakening: [], Improving: [], Lagging: [] };
    for (const it of items) {
      const q = it?.[local.timeframe]?.quad || it?.weekly?.quad || 'Lagging';
      if (byQuad[q]) byQuad[q].push(it);
      else byQuad.Lagging.push(it);
    }

    const quadAxisHint = el(
      'div',
      {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '8px',
          marginBottom: '6px',
          fontSize: '10.5px',
          textAlign: 'center',
        },
      },
      [
        el('div', { class: 'muted num' }, '← RS-Ratio < 100 (ฝั่งซ้าย · อ่อนกว่าตลาด)'),
        el('div', { class: 'pos num strong' }, 'RS-Ratio >= 100 (ฝั่งขวา · แข็งกว่าตลาด) →'),
      ]
    );

    const quadCardsGrid = el(
      'div',
      {
        class: 'rrg-quad-grid',
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '8px',
          marginBottom: '12px',
        },
      },
      QUAD_CARDS.map((qc) => {
        const list = byQuad[qc.key] || [];
        const isFiltered = local.quadFilter === qc.key;
        const pct = items.length > 0 ? (list.length / items.length) * 100 : 0;
        return el(
          'button',
          {
            type: 'button',
            class: 'card',
            'data-quad-card': qc.key,
            style: {
              textAlign: 'left',
              cursor: 'pointer',
              borderLeft: `3px solid ${qc.color}`,
              background: isFiltered ? qc.soft : 'var(--bg)',
              padding: '9px 10px',
              gap: '5px',
            },
            title: `คลิกเพื่อกรองตารางเฉพาะกลุ่ม ${qc.key}`,
            onClick: () => {
              local.quadFilter = local.quadFilter === qc.key ? null : qc.key;
              draw();
            },
          },
          [
            el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' } }, [
              renderQuadBadge(qc.key),
              el('span', { class: 'num strong', style: { fontSize: '15px' } }, `${list.length}`),
            ]),
            el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' } }, [
              el('span', { class: 'strong', style: { fontSize: '11.5px' } }, qc.th),
              el('span', { class: 'muted', style: { fontSize: '10px' } }, qc.pos),
            ]),
            el('div', { class: 'muted', style: { fontSize: '11px' } }, `${qc.desc} · ${fmtPct(pct, 0, { signed: false })}`),
            list.length > 0
              ? el(
                  'div',
                  { class: 'muted num', style: { fontSize: '10.5px', lineHeight: '1.35' } },
                  list
                    .slice(0, 5)
                    .map((x) => x.name_th || x.id)
                    .join(' · ') + (list.length > 5 ? ` +${list.length - 5}` : '')
                )
              : el('div', { class: 'muted', style: { fontSize: '10.5px' } }, DASH),
          ]
        );
      })
    );

    const alignedIds = Array.isArray(view.aligned_bullish) ? view.aligned_bullish : [];
    const byId = new Map(items.map((it) => [it.id, it]));
    const alignedBox = el('div', { class: 'chk-card' }, [
      el('h4', {}, [
        'Aligned Bullish (Leading ทั้ง Weekly & Daily)',
        renderBadge(`${alignedIds.length} กลุ่ม`, alignedIds.length > 0 ? 'up' : 'muted'),
      ]),
      alignedIds.length > 0
        ? el(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
            alignedIds.map((gid) => {
              const found = byId.get(gid);
              return el(
                'button',
                {
                  type: 'button',
                  class: 'tk-chip',
                  onClick: () => {
                    local.selectedId = local.selectedId === gid ? null : gid;
                    draw();
                  },
                },
                found ? `${found.name_th || found.name} (${gid})` : gid
              );
            })
          )
        : el('div', { class: 'muted' }, 'ไม่มีกลุ่มที่อยู่ช่อง Leading พร้อมกันทั้งรายสัปดาห์และรายวัน'),
    ]);

    const summaryPanel = renderPanel({
      title: 'สรุป 4 ช่อง RRG & กลุ่มนำสอดคล้อง',
      subtitle: 'คลิกการ์ดเพื่อกรองตาราง',
      right: local.quadFilter
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onClick: () => {
                local.quadFilter = null;
                draw();
              },
            },
            'แสดงทุกช่อง'
          )
        : null,
      body: [quadAxisHint, quadCardsGrid, alignedBox],
    });

    container.appendChild(el('div', { class: 'split' }, [rrgPanel, summaryPanel]));

    // 4. Sortable Rotation Table
    const filtered = local.quadFilter
      ? items.filter((it) => (it?.[local.timeframe]?.quad || it?.weekly?.quad) === local.quadFilter)
      : items;

    const tableRows = filtered.map((it, idx) => ({
      ...it,
      _rank: idx + 1,
      _tf_rs_ratio: it?.[local.timeframe]?.rs_ratio ?? it?.weekly?.rs_ratio ?? null,
      _tf_rs_mom: it?.[local.timeframe]?.rs_mom ?? it?.weekly?.rs_mom ?? null,
      _tf_dir_r: it?.[local.timeframe]?.dir_r ?? it?.weekly?.dir_r ?? null,
      _tf_dir_m: it?.[local.timeframe]?.dir_m ?? it?.weekly?.dir_m ?? null,
      _breadth_pct:
        isNum(it.member_count) && it.member_count > 0 && isNum(it.gt_sma100_count)
          ? (it.gt_sma100_count / it.member_count) * 100
          : null,
    }));

    const table = renderSortableTable({
      columns: [
        {
          key: '_rank',
          label: '#',
          numeric: true,
          align: 'right',
          render: (r) => fmtNum(r._rank, 0),
        },
        {
          key: 'name_th',
          label: 'กลุ่ม & หุ้นตัวอย่าง',
          render: (r) => {
            const members = Array.isArray(r.members_preview) ? r.members_preview : [];
            return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px' } }, [
              el('div', {}, [
                el('strong', { class: 'strong' }, r.name_th || r.name || r.id),
                ' ',
                el('span', { class: 'muted num', style: { fontSize: '11px' } }, r.id),
              ]),
              members.length > 0
                ? el(
                    'div',
                    {
                      style: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
                      onClick: (ev) => {
                        const btn = ev.target?.closest?.('[data-tk]');
                        if (btn) {
                          ev.stopPropagation();
                          ctx.openStockDrawer?.(btn.getAttribute('data-tk'));
                        }
                      },
                    },
                    members.map((tk) => renderTickerLink(tk, { chip: true }))
                  )
                : null,
            ]);
          },
        },
        {
          key: 'weekly_quad',
          label: 'Weekly Quad',
          sortValue: (r) => r.weekly?.quad || '',
          render: (r) => renderQuadBadge(r.weekly?.quad),
        },
        {
          key: '_tf_rs_ratio',
          label: `RS-Ratio (${local.timeframe === 'daily' ? 'D' : 'W'})`,
          numeric: true,
          render: (r) =>
            el('span', { class: 'num nowrap' }, [
              fmtNum(r._tf_rs_ratio, 1),
              ' ',
              dirBadge(r._tf_dir_r),
            ]),
        },
        {
          key: '_tf_rs_mom',
          label: `RS-Mom (${local.timeframe === 'daily' ? 'D' : 'W'})`,
          numeric: true,
          render: (r) =>
            el('span', { class: 'num nowrap' }, [
              fmtNum(r._tf_rs_mom, 1),
              ' ',
              dirBadge(r._tf_dir_m),
            ]),
        },
        {
          key: 'daily_quad',
          label: 'Daily Quad',
          sortValue: (r) => r.daily?.quad || '',
          render: (r) => renderQuadBadge(r.daily?.quad),
        },
        {
          key: 'gt_sma200_idx',
          label: '>SMA100 / 200',
          align: 'center',
          sortValue: (r) => (r.gt_sma100_idx ? 1 : 0) + (r.gt_sma200_idx ? 2 : 0),
          render: (r) =>
            el('span', { style: { display: 'inline-flex', gap: '4px' } }, [
              smaCheck(Boolean(r.gt_sma100_idx), '100'),
              smaCheck(Boolean(r.gt_sma200_idx), '200'),
            ]),
        },
        {
          key: '_breadth_pct',
          label: 'หุ้น >SMA100',
          numeric: true,
          render: (r) =>
            el('span', { class: 'num nowrap' }, [
              `${fmtNum(r.gt_sma100_count, 0)}/${fmtNum(r.member_count, 0)}`,
              isNum(r._breadth_pct) ? el('span', { class: 'muted' }, ` (${fmtPct(r._breadth_pct, 0, { signed: false })})`) : null,
            ]),
        },
        {
          key: 'r3m_vs_set',
          label: '3M vs SET',
          numeric: true,
          render: (r) => el('span', { class: `num ${valSignClass(r.r3m_vs_set)}` }, fmtPct(r.r3m_vs_set, 1)),
        },
        {
          key: 'nvdr_20d_m',
          label: 'NVDR 20D (ลบ.)',
          numeric: true,
          render: (r) =>
            el('span', { class: `num ${valSignClass(r.nvdr_20d_m)}` }, fmtMoneyM(r.nvdr_20d_m, 1, { signed: true, unit: '' })),
        },
      ],
      rows: tableRows,
      defaultSort: { key: '_tf_rs_ratio', dir: 'desc' },
      rowClass: (r) => (local.selectedId && r.id === local.selectedId ? 'is-current' : ''),
      onRowClick: (r) => {
        local.selectedId = local.selectedId === r.id ? null : r.id;
        draw();
      },
      emptyText: 'ไม่พบกลุ่มที่ตรงกับตัวกรองช่อง RRG',
    });

    container.appendChild(
      renderPanel({
        title: `ตารางจัดอันดับ Rotation · ${view.label || local.viewKey}`,
        subtitle: local.quadFilter ? `กรองเฉพาะช่อง ${local.quadFilter} (${tableRows.length} กลุ่ม)` : `ทั้งหมด ${tableRows.length} กลุ่ม · คลิกแถวเพื่อเน้นจุดบน RRG`,
        flush: true,
        body: table,
      })
    );

    container.appendChild(el('p', { class: 'disclaimer' }, DISCLAIMER_TEXT));
  }

  draw();
}
