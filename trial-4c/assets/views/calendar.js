/**
 * SET Scanner — Market Calendar View (WP7 · Phase 1 Placeholder + Phase 2 Ready)
 * When calendar.enabled === false: renders institutional Phase 2 (WP9) roadmap panel.
 * When calendar.enabled === true: renders weekly Mon–Fri heatmap & sortable event list.
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors (CSS custom properties only).
 * - Zero debug logging or browser dialog popups.
 * - Every stock ticker rendered via renderTickerLink / [data-tk].
 */

import {
  DASH,
  el,
  fmtNum,
  renderBadge,
  renderKpiStrip,
  renderPanel,
  renderSortableTable,
  renderStatusBadge,
  renderTickerLink,
} from '../components.js';

const DISCLAIMER_TEXT = 'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน · กำหนดการบริษัทจดทะเบียนอาจเปลี่ยนแปลงตามประกาศของตลาดหลักทรัพย์ฯ';

const WEEKDAYS_TH = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];

const CATEGORY_MAP = {
  xd:       { label: 'XD / CA',         tone: 'vino' },
  earnings: { label: 'งบการเงิน (F45)', tone: 'up' },
  oppday:   { label: 'OppDay',          tone: 'gold' },
  macro:    { label: 'Macro / วันหยุด', tone: 'warn' },
};

function normalizeCategory(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('xd') || s.includes('xr') || s.includes('xm') || s.includes('ca') || s.includes('split')) return 'xd';
  if (s.includes('f45') || s.includes('earn') || s.includes('งบ')) return 'earnings';
  if (s.includes('opp')) return 'oppday';
  if (s.includes('macro') || s.includes('mpc') || s.includes('fed') || s.includes('กนง') || s.includes('วันหยุด') || s.includes('holiday')) return 'macro';
  return 'xd';
}

function renderStatusDot(confirmed) {
  const isConf = confirmed === true;
  return el('span', {
    class: `cal-dot ${isConf ? 'confirmed' : 'estimated'}`,
    title: isConf ? 'ยืนยันแล้ว (Confirmed)' : 'คาดการณ์รอบงบ (Estimated)',
    'aria-label': isConf ? 'ยืนยันแล้ว' : 'คาดการณ์รอบงบ',
  });
}

function renderConfirmedLegend() {
  return el('div', { class: 'cal-legend', 'aria-label': 'คำอธิบายสัญลักษณ์สถานะกำหนดการ' }, [
    el('span', { class: 'cal-legend-item' }, [renderStatusDot(true), 'ยืนยันแล้ว (Confirmed)']),
    el('span', { class: 'cal-legend-item' }, [renderStatusDot(false), 'คาดการณ์รอบงบ (Estimated)']),
  ]);
}

function renderPhase1Placeholder(container, calendar, ctx) {
  const note =
    calendar?.note_th ||
    'ปฏิทิน XD / XR / XM, กำหนดประกาศงบ F45 และตาราง Opportunity Day (OppDay) จาก SET API จะเปิดใช้งานเต็มรูปแบบใน Phase 2 (WP9)';

  const roadmapCards = el('div', { class: 'cards-grid', style: { marginTop: '10px', marginBottom: '12px' } }, [
    el('div', { class: 'card' }, [
      el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
        el('strong', { class: 'strong' }, '1. XD / XR / XM & Corporate Actions'),
        renderBadge('WP9', 'vino'),
      ]),
      el(
        'div',
        { class: 'muted', style: { fontSize: '12px' } },
        'ดึงปฏิทินวันขึ้นเครื่องหมาย XD/XR/XM อัตโนมัติจาก set.or.th API พร้อมแจ้งเตือนหุ้นที่ติดโผตัวเด่นหรืออยู่ในรายการโปรด'
      ),
    ]),
    el('div', { class: 'card' }, [
      el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
        el('strong', { class: 'strong' }, '2. กำหนดส่งงบ F45 รายไตรมาส'),
        renderBadge('WP9', 'up'),
      ]),
      el(
        'div',
        { class: 'muted', style: { fontSize: '12px' } },
        'ติดตามช่วงประกาศงบรายไตรมาสและสรุปตัวเลขรายได้/กำไรสุทธิเทียบ YoY สำหรับหุ้นที่ผ่านเกณฑ์สแกน'
      ),
    ]),
    el('div', { class: 'card' }, [
      el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
        el('strong', { class: 'strong' }, '3. SET OppDay & UOBKH Hooks'),
        renderBadge('WP9', 'gold'),
      ]),
      el(
        'div',
        { class: 'muted', style: { fontSize: '12px' } },
        'รวมตาราง OppDay รายสัปดาห์ (Heatmap จ.–ศ.) และเชื่อมต่อสัญญาณเสริมจาก Cron (59-2 / Cash Balance / TFEX)'
      ),
    ]),
  ]);

  const actions = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-primary btn-sm',
        onClick: () => ctx.navigate?.('scanner'),
      },
      'ไปยัง Dual-Engine Scanner'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-sm',
        onClick: () => ctx.navigate?.('market'),
      },
      'ดูภาพรวมตลาด (Market)'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-sm',
        onClick: () => ctx.navigate?.('rotation'),
      },
      'ดูกราฟ RRG (Rotation)'
    ),
  ]);

  container.appendChild(
    renderPanel({
      title: 'ปฏิทินตลาดหุ้นไทย · Market Calendar',
      subtitle: 'Phase 2 Roadmap (WP9)',
      variant: 'gold',
      right: renderBadge('Phase 2 · Pending WP9', 'warn'),
      body: [
        el('div', { class: 'flowbanner' }, note),
        roadmapCards,
        actions,
      ],
    })
  );

  container.appendChild(el('p', { class: 'disclaimer' }, DISCLAIMER_TEXT));
}

function renderPhase2Calendar(container, calendar, ctx) {
  const dict = ctx.stocks?.s || {};
  const wlSet = new Set(typeof ctx.getWatchlist === 'function' ? ctx.getWatchlist() : []);
  const rawEvents = Array.isArray(calendar?.events) ? calendar.events : [];

  const events = rawEvents.map((ev) => {
    const tk = ev.tk ? String(ev.tk).toUpperCase() : null;
    const rec = tk ? dict[tk] || null : null;
    const cat = normalizeCategory(ev.category || ev.type);
    const isLeader = rec?.st === 'top';
    const isHero = Boolean(rec?.is_hero);
    const isWatchlist = Boolean(tk && wlSet.has(tk));
    const isHighlight = Boolean(isLeader || isHero || isWatchlist);
    const confirmed =
      typeof ev.confirmed === 'boolean'
        ? ev.confirmed
        : !String(ev.timing || '').includes('คาดการณ์');
    return {
      date: ev.date || DASH,
      tk,
      cat,
      type_label: ev.type || CATEGORY_MAP[cat]?.label || DASH,
      title: ev.title || ev.detail || DASH,
      time: ev.time || '',
      timing: ev.timing || (confirmed ? 'ยืนยันแล้ว' : 'คาดการณ์'),
      confirmed,
      sector: ev.sector || rec?.sec || null,
      source: ev.source || '',
      rec,
      isLeader,
      isHero,
      isWatchlist,
      isHighlight,
    };
  });

  const local = {
    catFilter: 'all',
    onlyHighlights: false,
  };

  function draw() {
    container.textContent = '';

    const filtered = events.filter((ev) => {
      if (local.catFilter !== 'all' && ev.cat !== local.catFilter) return false;
      if (local.onlyHighlights && !ev.isHighlight) return false;
      return true;
    });

    // Summary counts
    const counts = { xd: 0, earnings: 0, oppday: 0, macro: 0, hl: 0, confirmed: 0, estimated: 0 };
    for (const ev of events) {
      if (counts[ev.cat] !== undefined) counts[ev.cat] += 1;
      if (ev.isHighlight) counts.hl += 1;
      if (ev.confirmed) counts.confirmed += 1;
      else counts.estimated += 1;
    }

    if (calendar?.note_th) {
      container.appendChild(el('div', { class: 'flowbanner' }, calendar.note_th));
    }

    const windowLabel = calendar?.window_end
      ? `${calendar.asof_date || DASH} → ${calendar.window_end}`
      : `ณ ${calendar?.asof_date || DASH}`;

    container.appendChild(
      renderKpiStrip([
        { label: 'กิจกรรมทั้งหมด', value: fmtNum(events.length, 0), sub: windowLabel },
        { label: 'ยืนยันแล้ว (Confirmed)', value: fmtNum(counts.confirmed, 0), tone: 'vino', sub: 'XD/CA · กนง. · FOMC · วันหยุด' },
        { label: 'คาดการณ์รอบงบ', value: fmtNum(counts.estimated, 0), tone: 'pos', sub: `งบการเงิน ${counts.earnings} รายการ` },
        { label: 'XD / CA & มหภาค', value: `${fmtNum(counts.xd, 0)} / ${fmtNum(counts.macro, 0)}`, sub: counts.oppday > 0 ? `OppDay ${counts.oppday}` : 'สิทธิประโยชน์ / วันหยุด SET' },
        { label: 'ตัวเด่น / Hero / ★', value: fmtNum(counts.hl, 0), tone: counts.hl > 0 ? 'warn' : '', sub: 'ตรงกับรายการติดตาม' },
      ])
    );

    // Highlighted Featured Leaders & Heroes Upcoming Events Banner
    const highlightedEvents = events.filter((ev) => ev.isHighlight && ev.tk);
    if (highlightedEvents.length > 0) {
      container.appendChild(
        el('section', { class: 'cal-hl-banner', 'aria-label': 'นัดสำคัญของหุ้นตัวเด่นและ Hero' }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { class: 'strong' }, `นัดสำคัญหุ้นตัวเด่น · Hero of the Weak & รายการโปรด (${highlightedEvents.length} รายการ)`),
            renderConfirmedLegend(),
          ]),
          el(
            'div',
            { class: 'cal-hl-chips' },
            highlightedEvents.slice(0, 14).map((ev) =>
              el('span', { class: 'cal-hl-item' }, [
                renderStatusDot(ev.confirmed),
                renderTickerLink(ev.tk, { chip: false }),
                ev.isLeader ? renderBadge('ตัวเด่น', 'vino') : ev.isHero ? renderBadge('Hero', 'gold') : renderBadge('★', 'warn'),
                el('span', { class: 'num muted', style: { fontSize: '11px' } }, ev.date),
                el('span', { class: 'muted', style: { fontSize: '11px' } }, ev.type_label),
              ])
            )
          ),
        ])
      );
    }

    // Category filter pills: ทั้งหมด / งบการเงิน / XD-CA / Macro-วันหยุด (+ OppDay if present)
    const filterOpts = [
      { key: 'all', label: `ทั้งหมด (${events.length})` },
      { key: 'earnings', label: `งบการเงิน (${counts.earnings})` },
      { key: 'xd', label: `XD / CA (${counts.xd})` },
      { key: 'macro', label: `Macro / วันหยุด (${counts.macro})` },
    ];
    if (counts.oppday > 0) {
      filterOpts.push({ key: 'oppday', label: `OppDay (${counts.oppday})` });
    }

    const catSeg = el(
      'div',
      { class: 'seg', role: 'tablist', 'aria-label': 'กรองประเภทปฏิทิน' },
      filterOpts.map((opt) =>
        el(
          'button',
          {
            type: 'button',
            class: `seg-btn${local.catFilter === opt.key ? ' active' : ''}`,
            onClick: () => {
              local.catFilter = opt.key;
              draw();
            },
          },
          opt.label
        )
      )
    );

    const hlToggle = el(
      'button',
      {
        type: 'button',
        class: `btn btn-sm${local.onlyHighlights ? ' btn-primary' : ''}`,
        onClick: () => {
          local.onlyHighlights = !local.onlyHighlights;
          draw();
        },
      },
      local.onlyHighlights ? '★ เฉพาะตัวเด่น/Hero/โปรด (เปิด)' : '★ เฉพาะตัวเด่น/Hero/รายการโปรด'
    );

    container.appendChild(
      el('div', { class: 'toolbar' }, [
        catSeg,
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } }, [
          highlightedEvents.length === 0 ? renderConfirmedLegend() : null,
          hlToggle,
        ]),
      ])
    );

    // Weekly Mon–Fri Heatmap
    const byWeekday = [[], [], [], [], []];
    for (const ev of filtered) {
      const dt = new Date(`${ev.date}T00:00:00`);
      const wd = dt.getDay(); // 1..5 -> Mon..Fri
      if (wd >= 1 && wd <= 5) {
        byWeekday[wd - 1].push(ev);
      }
    }

    const heatmapGrid = el(
      'div',
      {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '8px',
        },
      },
      WEEKDAYS_TH.map((dayName, idx) => {
        const dayEvents = byWeekday[idx];
        const hasHl = dayEvents.some((e) => e.isHighlight);
        return el(
          'div',
          {
            class: 'card',
            style: {
              padding: '9px 10px',
              background: hasHl ? 'var(--vino-soft)' : 'var(--bg)',
              borderTop: `3px solid ${dayEvents.length > 0 ? (hasHl ? 'var(--vino)' : 'var(--ink)') : 'var(--line)'}`,
              gap: '6px',
            },
          },
          [
            el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
              el('strong', { class: 'strong' }, dayName),
              renderBadge(`${dayEvents.length} รายการ`, dayEvents.length > 0 ? (hasHl ? 'vino' : 'muted') : 'muted'),
            ]),
            dayEvents.length > 0
              ? el(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px' } },
                  dayEvents.slice(0, 6).map((e) =>
                    el('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } }, [
                      renderStatusDot(e.confirmed),
                      e.tk ? renderTickerLink(e.tk, { chip: true }) : null,
                      renderBadge(e.type_label, CATEGORY_MAP[e.cat]?.tone || 'muted'),
                      el('span', { class: 'muted num', style: { fontSize: '10.5px' } }, e.date),
                    ])
                  )
                )
              : el('div', { class: 'muted', style: { fontSize: '11.5px' } }, 'ไม่มีรายการ'),
          ]
        );
      })
    );

    container.appendChild(
      renderPanel({
        title: 'ปฏิทินความหนาแน่นรายสัปดาห์ (จันทร์ – ศุกร์)',
        subtitle: 'จุดทึบ = ยืนยันแล้ว · จุดโปร่ง = คาดการณ์รอบงบ · พื้นสี Vino = มีตัวเด่น/Hero/โปรด',
        variant: 'vino',
        body: heatmapGrid,
      })
    );

    // Sortable Event List Table
    const table = renderSortableTable({
      columns: [
        {
          key: 'date',
          label: 'วันที่',
          render: (r) =>
            el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, [
              renderStatusDot(r.confirmed),
              el('span', { class: 'num nowrap' }, r.time ? `${r.date} ${r.time}` : r.date),
            ]),
        },
        {
          key: 'confirmed',
          label: 'ความแน่นอน',
          sortValue: (r) => (r.confirmed ? 1 : 0),
          render: (r) =>
            renderBadge(r.confirmed ? 'ยืนยันแล้ว' : 'คาดการณ์รอบงบ', r.confirmed ? 'vino' : 'muted'),
        },
        {
          key: 'type_label',
          label: 'ประเภท',
          render: (r) => renderBadge(r.type_label, CATEGORY_MAP[r.cat]?.tone || 'muted'),
        },
        {
          key: 'tk',
          label: 'หลักทรัพย์',
          render: (r) =>
            r.tk
              ? el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } }, [
                  renderTickerLink(r.tk),
                  r.sector ? el('span', { class: 'muted', style: { fontSize: '10.5px' } }, r.sector) : null,
                ])
              : el('span', { class: 'muted' }, 'ภาพรวมตลาด'),
        },
        {
          key: 'title',
          label: 'รายละเอียดกิจกรรม',
          render: (r) =>
            el('div', {}, [
              el('div', {}, r.title),
              r.source ? el('div', { class: 'muted', style: { fontSize: '10.5px' } }, `ที่มา: ${r.source}`) : null,
            ]),
        },
        {
          key: 'status',
          label: 'สถานะสแกน',
          sortable: false,
          render: (r) =>
            r.rec ? renderStatusBadge(r.rec.st, r.rec.is_hero) : el('span', { class: 'muted' }, DASH),
        },
      ],
      rows: filtered,
      defaultSort: { key: 'date', dir: 'asc' },
      rowClass: (r) => (r.isHighlight ? 'is-current' : ''),
      emptyText: 'ไม่พบกิจกรรมที่ตรงตามเงื่อนไขที่เลือก',
    });

    container.appendChild(
      renderPanel({
        title: 'รายการปฏิทินทั้งหมด',
        subtitle: `${filtered.length} รายการ`,
        right: renderConfirmedLegend(),
        flush: true,
        body: table,
      })
    );

    container.appendChild(el('p', { class: 'disclaimer' }, DISCLAIMER_TEXT));
  }

  draw();
}

/**
 * Render the Market Calendar view into container.
 * @param {HTMLElement} container
 * @param {Record<string, any>} ctx
 */
export async function render(container, ctx) {
  let calendar = null;
  try {
    calendar = await ctx.loadJson('calendar.json');
  } catch {
    calendar = { enabled: false, events: [] };
  }

  container.textContent = '';
  if (!calendar || calendar.enabled !== true) {
    renderPhase1Placeholder(container, calendar, ctx);
    return;
  }
  renderPhase2Calendar(container, calendar, ctx);
}
