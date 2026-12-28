/**
 * SET Scanner — Application Shell, Routing, Global Search, Watchlist & Stock Detail Drawer
 * Vanilla ES Modules | UOBKH Institutional Terminal
 *
 * STRICT RULES:
 * - Zero hardcoded hex colors.
 * - Zero debug logging or browser dialog popups in production.
 * - Clean View Context passed to WP7 view modules (./views/<tab>.js).
 */

import { mountChart } from './stock_chart.js';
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
  renderQuarterlyChartSvg,
  renderRangeBar,
  renderSortableTable,
  renderSparklineSvg,
  renderStatusBadge,
  renderTickerLink,
  valSignClass,
} from './components.js';

const THEME_KEY = 'set_scanner_gpt_theme';
const WATCHLIST_KEY = 'set_scanner_watchlist_gpt';
const VALID_TABS = ['market', 'breadth', 'rotation', 'scanner', 'strategies', 'calendar', 'track'];
let disposeChart;
const DISCLAIMER_SHORT = 'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน';

const state = {
  dataBase: null,
  isMock: false,
  meta: null,
  stocks: null,
  cache: new Map(),
  activeTab: 'market',
  renderSeq: 0,
  watchlist: [],
  openDrawer: null, // null | 'stock' | 'watchlist'
  activeTicker: null,
  searchMatches: [],
  searchIndex: -1,
  clearConfirmPending: false,
};

const dom = {};

/* ==========================================================================
   Theme Management (Light Default + Dark Mode Toggle)
   ========================================================================== */
function getSavedTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  if (next === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  if (dom.btnTheme) {
    dom.btnTheme.textContent = next === 'dark' ? '☀' : '☾';
    dom.btnTheme.setAttribute(
      'aria-label',
      next === 'dark' ? 'สลับเป็นโหมดสว่าง (Light Mode)' : 'สลับเป็นโหมดมืด (Dark Mode)'
    );
    dom.btnTheme.title = next === 'dark' ? 'สลับเป็น Light Mode' : 'สลับเป็น Dark Mode';
  }
}

/* ==========================================================================
   Watchlist Persistence & Change Detection
   ========================================================================== */
function loadWatchlist() {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const clean = [];
    for (const item of parsed) {
      const tk = String(item || '').trim().toUpperCase();
      if (tk && !seen.has(tk)) {
        seen.add(tk);
        clean.push(tk);
      }
    }
    return clean;
  } catch {
    return [];
  }
}

function saveWatchlist() {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(state.watchlist));
  } catch {
    // Ignore storage errors
  }
}

export function isStarred(tk) {
  return state.watchlist.includes(String(tk || '').toUpperCase());
}

export function toggleStar(tk) {
  const sym = String(tk || '').trim().toUpperCase();
  if (!sym) return false;
  const idx = state.watchlist.indexOf(sym);
  let starred;
  if (idx >= 0) {
    state.watchlist.splice(idx, 1);
    starred = false;
  } else {
    state.watchlist.unshift(sym);
    starred = true;
  }
  saveWatchlist();
  updateWatchlistButton();
    document.querySelectorAll('.v2-symbol .star-btn').forEach(button=>{
      if(button.getAttribute('aria-label')==='รายการโปรด '+sym)button.textContent=starred?'★':'☆';
    });
  if (state.openDrawer === 'watchlist') renderWatchlistDrawer();
  if (state.openDrawer === 'stock' && state.activeTicker === sym) {
    const starBtn = dom.stockDrawer.querySelector('.star-btn');
    if (starBtn) {
      starBtn.classList.toggle('starred', starred);
      starBtn.textContent = starred ? '★' : '☆';
      starBtn.setAttribute('aria-pressed', String(starred));
    }
  }
  return starred;
}

function getWatchlistChanges() {
  const changes = state.meta?.watchlist_changes || {};
  const wlSet = new Set(state.watchlist);
  const labels = [
    { key: 'top_in',   text: 'เข้าตัวเด่นวันนี้',    tone: 'up' },
    { key: 'top_out',  text: 'หลุดตัวเด่น',         tone: 'warn' },
    { key: 'base_in',  text: 'เข้าเกณฑ์ฐาน',        tone: 'up' },
    { key: 'base_out', text: 'หลุดเกณฑ์ฐาน',        tone: 'dn' },
    { key: 'hero_in',  text: 'เข้า Hero of the Weak', tone: 'gold' },
    { key: 'hero_out', text: 'ออกจาก Hero ยืนยัน', tone: 'muted' },
    { key: 'watch_in', text: 'เข้าเฝ้าดู รอ NVDR', tone: 'warn' },
    { key: 'watch_out', text: 'ออกจากกลุ่มรอ NVDR', tone: 'muted' },
  ];
  const hits = [];
  for (const cfg of labels) {
    const list = Array.isArray(changes[cfg.key]) ? changes[cfg.key] : [];
    for (const tk of list) {
      const sym = String(tk).toUpperCase();
      if (wlSet.has(sym)) {
        hits.push({ tk: sym, text: cfg.text, tone: cfg.tone });
      }
    }
  }
  return hits;
}

function updateWatchlistButton() {
  if (!dom.wlCount || !dom.wlDot) return;
  dom.wlCount.textContent = String(state.watchlist.length);
  const hits = getWatchlistChanges();
  dom.wlDot.classList.toggle('visible', hits.length > 0);
  if (dom.btnWatchlist) {
    dom.btnWatchlist.title =
      hits.length > 0
        ? `รายการโปรด (${state.watchlist.length} ตัว · มี ${hits.length} รายการเปลี่ยนสถานะวันนี้)`
        : `รายการโปรด (${state.watchlist.length} ตัว)`;
  }
}

/* ==========================================================================
   Data Base Path Auto-Detection & JSON Loader
   ========================================================================== */
async function tryFetchJson(url) {
  if (window.SCANNER_DATA) return window.SCANNER_DATA[url.split('/').pop()];
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function resolveDataBaseAndMeta() {
  const params = new URLSearchParams(window.location.search);
  const forceMock = params.get('mock') === '1' || params.get('mock') === 'true';

  const candidates = forceMock
    ? [
        { base: '../mock', isMock: true },
        { base: './mock', isMock: true },
      ]
    : [{ base: './data', isMock: false }];

  for (const cand of candidates) {
    try {
      const meta = await tryFetchJson(`${cand.base}/meta.json`);
      if (meta && meta.asof_date) {
        state.dataBase = cand.base;
        state.isMock = cand.isMock;
        state.cache.set('meta.json', meta);
        return meta;
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error('ไม่สามารถโหลดไฟล์ข้อมูล meta.json จาก ./data/ หรือ ../mock/ ได้');
}

export async function loadJson(filename, refresh=false) {
  if (refresh) state.cache.delete(filename);
  if (state.cache.has(filename)) return state.cache.get(filename);
  const data = window.SCANNER_CHARTS?.[filename] ? JSON.parse(window.SCANNER_CHARTS[filename])
    : window.SCANNER_DATA ? window.SCANNER_DATA[filename]
    : await tryFetchJson(`${state.dataBase}/${filename}`);
  if (filename.startsWith('charts/')) {
    const keys = [...state.cache.keys()].filter(k => k.startsWith('charts/') && !k.endsWith('manifest.json'));
    if (keys.length >= 12) state.cache.delete(keys[0]);
  }
  state.cache.set(filename, data);
  return data;
}

/* ==========================================================================
   Header Meta, Regime Hero Banner & Tabs
   ========================================================================== */
function renderHeaderMeta() {
  if (!dom.hdrMeta || !state.meta) return;
  const { asof_th, set_index, regime, data_mode } = state.meta;
  dom.hdrMeta.textContent = '';

  const setVal = el('span', { class: 'v num' }, [
    fmtNum(set_index?.close, 2),
    ' ',
    el('span', { class: valSignClass(set_index?.chg_1d_pct) }, fmtPct(set_index?.chg_1d_pct, 2)),
  ]);

  const regCode = String(regime?.code || 'CAUTION').toUpperCase();
  const regTone = regCode === 'BULL' ? 'up' : regCode === 'BEAR' ? 'dn' : 'warn';

  dom.hdrMeta.appendChild(
    el('div', { class: 'hdr-meta-item' }, [
      el('span', { class: 'k' }, 'As of'),
      el('span', { class: 'v num' }, [
        asof_th || state.meta.asof_date || DASH,
        data_mode === 'provisional' ? ' ' : null,
        data_mode === 'provisional' ? renderBadge('Prov.', 'warn') : null,
        state.isMock ? ' ' : null,
        state.isMock ? renderBadge('Mock', 'muted') : null,
      ]),
    ])
  );

  dom.hdrMeta.appendChild(
    el('div', { class: 'hdr-meta-item' }, [
      el('span', { class: 'k' }, 'SET Index'),
      setVal,
    ])
  );

  dom.hdrMeta.appendChild(
    el('div', { class: 'hdr-meta-item' }, [
      el('span', { class: 'k' }, 'Regime'),
      el('span', { class: 'v' }, renderBadge(regCode, regTone)),
    ])
  );
}

function renderRegimeBanner() {
  if (!dom.regimeBanner || !state.meta?.regime) return;
  const reg = state.meta.regime;
  const code = String(reg.code || 'CAUTION').toUpperCase();
  const clsMap = { BULL: 'regime-bull', CAUTION: 'regime-caution', BEAR: 'regime-bear' };
  const toneMap = { BULL: 'up', CAUTION: 'warn', BEAR: 'dn' };

  dom.regimeBanner.className = `regime-hero ${clsMap[code] || 'regime-caution'}`;
  dom.regimeBanner.textContent = '';

  dom.regimeBanner.appendChild(
    el('div', { class: 'regime-main' }, [
      renderBadge(code, toneMap[code] || 'warn'),
      el('span', { class: 'regime-title' }, reg.label_th || code),
      el('span', { class: 'regime-guidance' }, reg.guidance_th || ''),
    ])
  );

  dom.regimeBanner.appendChild(
    el('div', { class: 'regime-metrics' }, [
      el('span', { class: 'regime-metric' }, [
        el('span', { class: 'muted' }, 'SET vs SMA200:'),
        el('strong', { class: `num ${valSignClass(reg.set_vs_sma200_pct)}` }, fmtPct(reg.set_vs_sma200_pct, 1)),
      ]),
      el('span', { class: 'regime-metric' }, [
        el('span', { class: 'muted' }, 'Scanner เดิม > SMA200'),
        el('strong', { class: 'num strong' }, fmtPct(reg.breadth_sma200_pct, 1, { signed: false })),
      ]),
    ])
  );
}

function updateTabBadges() {
  if (!state.meta) return;
  const counts = state.meta.counts || {};
  const badgeScanner = document.getElementById('badge-scanner');
  const badgeCalendar = document.getElementById('badge-calendar');
  if (badgeScanner && isNum(counts.top_leaders)) {
    badgeScanner.textContent = `${counts.top_leaders} ตัวเด่น`;
  }
  if (badgeCalendar) {
    badgeCalendar.textContent = state.meta.phase2_enabled?.calendar ? 'Live' : 'Phase 2';
  }
}

function renderFooterMeta() {
  const metaSpan = document.getElementById('foot-meta');
  if (!metaSpan || !state.meta) return;
  const modeLabel = state.isMock
    ? 'โหมดข้อมูลตัวอย่าง (Mock)'
    : state.meta.data_mode === 'provisional'
      ? 'SETSMART Provisional'
      : 'SETSMART Official EOD';
  metaSpan.textContent = `แหล่งข้อมูล: ${modeLabel} · ข้อมูล ณ ${state.meta.asof_th || state.meta.asof_date} · อัปเดต ${state.meta.built_at || DASH}`;
}

/* ==========================================================================
   Hash Routing & Dynamic View Loading (WP7 Integration Contract)
   ========================================================================== */
function getTabFromHash() {
  const raw = (window.location.hash || '').replace(/^#/, '').split(/[/?&]/)[0].toLowerCase();
  return VALID_TABS.includes(raw) ? raw : 'market';
}

export function navigate(tab) {
  const target = VALID_TABS.includes(tab) ? tab : 'market';
  if (window.location.hash !== `#${target}`) {
    window.location.hash = `#${target}`;
  } else {
    renderActiveTab();
  }
}

function buildViewContext() {
  return {
    meta: state.meta,
    stocks: state.stocks,
    dataBase: state.dataBase,
    dataMode: state.isMock ? 'mock' : 'data',
    loadJson,
    openStockDrawer,
    isStarred,
    toggleStar,
    getWatchlist: () => [...state.watchlist],
    navigate,
  };
}

async function renderActiveTab() {
  const tab = getTabFromHash();
  state.activeTab = tab;
  document.body.classList.toggle('breadth-view',tab==='breadth');
  const seq = ++state.renderSeq;

  document.querySelectorAll('nav.tabs .tab').forEach((link) => {
    const isActive = link.dataset.tab === tab;
    link.classList.toggle('active', isActive);
    link.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  dom.viewRoot.textContent = '';
  dom.viewRoot.appendChild(el('div', { class: 'loading-box' }, `กำลังโหลดมุมมอง ${tab.toUpperCase()}...`));

  try {
    const mod = await import(`./views/${tab}.js`);
    if (seq !== state.renderSeq) return;
    const renderFn = mod.render || mod.default;
    if (typeof renderFn !== 'function') {
      throw new Error('Missing tab render method');
    }
    dom.viewRoot.textContent = '';
    await renderFn(dom.viewRoot, buildViewContext());
  } catch {
    if (seq !== state.renderSeq) return;
    dom.viewRoot.textContent = 'เปิดมุมมองนี้ไม่ได้ กรุณาตรวจไฟล์ข้อมูลและสร้างเว็บใหม่';
  }
}

/* ==========================================================================
   Instant Global Search (#q)
   ========================================================================== */
function searchStocks(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !state.stocks?.s) return [];
  const sectors = state.stocks.sectors || {};
  const scored = [];

  for (const [tk, rec] of Object.entries(state.stocks.s)) {
    const tkL = tk.toLowerCase();
    const nthL = String(rec.n_th || '').toLowerCase();
    const nenL = String(rec.n_en || '').toLowerCase();
    const secCode = String(rec.sec || '').toLowerCase();
    const secTh = String(sectors[rec.sec]?.name_th || '').toLowerCase();

    let score = 0;
    if (tkL === q) score = 100;
    else if (tkL.startsWith(q)) score = 85;
    else if (tkL.includes(q)) score = 70;
    else if (nthL.includes(q)) score = 55;
    else if (nenL.includes(q)) score = 50;
    else if (secCode === q || secTh.includes(q)) score = 35;

    if (score > 0) {
      scored.push({ tk, rec, score, val: isNum(rec.val20_m) ? rec.val20_m : 0 });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.val - a.val || a.tk.localeCompare(b.tk));
  return scored.slice(0, 12);
}

function renderSearchDropdown() {
  const box = dom.searchResults;
  if (!box) return;
  const q = (dom.searchInput?.value || '').trim();
  if (dom.searchClear) dom.searchClear.classList.toggle('visible', q.length > 0);

  if (!q) {
    box.classList.remove('open');
    box.textContent = '';
    state.searchMatches = [];
    state.searchIndex = -1;
    return;
  }

  const matches = searchStocks(q);
  state.searchMatches = matches;
  state.searchIndex = matches.length > 0 ? 0 : -1;

  box.textContent = '';
  if (matches.length === 0) {
    box.appendChild(el('div', { class: 'search-empty' }, `ไม่พบหุ้นที่ตรงกับ "${q}"`));
  } else {
    matches.forEach((m, idx) => {
      const { tk, rec } = m;
      const item = el(
        'button',
        {
          type: 'button',
          class: `search-item${idx === state.searchIndex ? ' active' : ''}`,
          role: 'option',
          onMouseDown: (ev) => {
            ev.preventDefault();
            selectSearchMatch(tk);
          },
        },
        [
          el('div', { class: 'search-item-main' }, [
            el('div', { class: 'search-item-top' }, [
              el('span', { class: 'search-item-tk num' }, tk),
              renderBadge(rec.sec || DASH, 'muted'),
              renderStatusBadge(rec.st, rec.is_hero),
            ]),
            el('div', { class: 'search-item-name' }, `${rec.n_th || ''} · ${rec.n_en || ''}`),
          ]),
          el('div', { class: 'search-item-side' }, [
            el('div', { class: 'num strong' }, fmtNum(rec.px, 2)),
            el('div', { class: `num ${valSignClass(rec.chg_1d)}` }, fmtPct(rec.chg_1d, 1)),
          ]),
        ]
      );
      box.appendChild(item);
    });
  }
  box.classList.add('open');
}

function highlightSearchIndex(nextIdx) {
  if (state.searchMatches.length === 0) return;
  const len = state.searchMatches.length;
  state.searchIndex = ((nextIdx % len) + len) % len;
  const items = dom.searchResults.querySelectorAll('.search-item');
  items.forEach((node, i) => {
    node.classList.toggle('active', i === state.searchIndex);
    if (i === state.searchIndex) node.scrollIntoView({ block: 'nearest' });
  });
}

function selectSearchMatch(tk) {
  dom.searchResults.classList.remove('open');
  dom.searchInput.blur();
  openStockDrawer(tk);
}

/* ==========================================================================
   Slide-Over Drawer Controls
   ========================================================================== */
function closeDrawers() {
  disposeChart?.();
  state.openDrawer = null;
  state.clearConfirmPending = false;
  dom.backdrop.classList.remove('open');
  dom.stockDrawer.classList.remove('open');
  dom.watchlistDrawer.classList.remove('open');
  dom.stockDrawer.setAttribute('aria-hidden', 'true');
  dom.watchlistDrawer.setAttribute('aria-hidden', 'true');
}

/* ==========================================================================
   Watchlist Slide-Over Drawer
   ========================================================================== */
function exportWatchlistCsv() {
  const headers = ['Ticker', 'Name_TH', 'Sector', 'Price', 'Chg_1D_Pct', 'From_52W_Hi_Pct', 'NVDR_20D_M', 'Status', 'Hero'];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  const dict = state.stocks?.s || {};
  for (const tk of state.watchlist) {
    const r = dict[tk] || {};
    lines.push(
      [
        tk,
        r.n_th || '',
        r.sec || '',
        isNum(r.px) ? r.px : '',
        isNum(r.chg_1d) ? r.chg_1d : '',
        isNum(r.from_hi) ? r.from_hi : '',
        isNum(r.nvdr_20d_m) ? r.nvdr_20d_m : '',
        r.st || '',
        r.is_hero ? 'TRUE' : 'FALSE',
      ]
        .map(esc)
        .join(',')
    );
  }
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = el('a', {
    href: url,
    download: `set_scanner_watchlist_gpt_${state.meta?.asof_date || 'latest'}.csv`,
  });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderWatchlistDrawer() {
  const drawer = dom.watchlistDrawer;
  drawer.textContent = '';

  const head = el('div', { class: 'drawer-head' }, [
    el('div', { class: 'drawer-head-left' }, [
      el('div', { class: 'drawer-tk-row' }, [
        el('span', { class: 'drawer-tk' }, '★ รายการโปรด'),
        renderBadge(`${state.watchlist.length} หลักทรัพย์`, 'vino'),
      ]),
      el('div', { class: 'drawer-name-en' }, 'บันทึกบนเบราว์เซอร์ (localStorage) · แจ้งเตือนเมื่อหุ้นเปลี่ยนสถานะสแกน'),
    ]),
    el('div', { class: 'drawer-head-actions' }, [
      el('button', { type: 'button', class: 'close-btn', 'aria-label': 'ปิดรายการโปรด', onClick: closeDrawers }, '✕'),
    ]),
  ]);

  const body = el('div', { class: 'drawer-body' });

  // Today's status changes for starred tickers
  const hits = getWatchlistChanges();
  if (hits.length > 0) {
    body.appendChild(
      el('div', { class: 'wl-changes' }, [
        el('div', { class: 'strong' }, `ความเคลื่อนไหววันนี้ (${state.meta?.asof_th || state.meta?.asof_date || ''})`),
        ...hits.map((h) =>
          el('div', { class: 'wl-change-item' }, [
            renderTickerLink(h.tk),
            renderBadge(h.text, h.tone),
          ])
        ),
      ])
    );
  }

  if (state.watchlist.length === 0) {
    const suggestions = Object.keys(state.stocks?.s || {}).slice(0, 6);
    body.appendChild(
      el('div', { class: 'wl-empty' }, [
        el('div', { class: 'strong' }, 'ยังไม่มีหุ้นในรายการโปรด'),
        el('div', { class: 'muted' }, 'กดปุ่ม ☆ ในหน้าต่างรายละเอียดหุ้น หรือเลือกจากหุ้นตัวอย่างด้านล่างเพื่อเริ่มติดตาม'),
        el(
          'div',
          { class: 'wl-suggest' },
          suggestions.map((tk) =>
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm',
                onClick: () => toggleStar(tk),
              },
              `+ ★ ${tk}`
            )
          )
        ),
      ])
    );
  } else {
    const dict = state.stocks?.s || {};
    const rows = state.watchlist.map((tk) => ({ tk, ...(dict[tk] || {}) }));
    body.appendChild(
      renderSortableTable({
        columns: [
          {
            key: 'tk',
            label: 'Ticker',
            render: (r) =>
              el('div', {}, [
                renderTickerLink(r.tk),
                r.sec ? el('div', { class: 'muted' }, r.sec) : null,
              ]),
          },
          {
            key: 'px',
            label: 'ราคา',
            numeric: true,
            render: (r) => fmtNum(r.px, 2),
          },
          {
            key: 'chg_1d',
            label: '1D%',
            numeric: true,
            render: (r) => el('span', { class: valSignClass(r.chg_1d) }, fmtPct(r.chg_1d, 1)),
          },
          {
            key: 'from_hi',
            label: 'จาก 52W Hi',
            numeric: true,
            render: (r) => el('span', { class: valSignClass(r.from_hi) }, fmtPct(r.from_hi, 1)),
          },
          {
            key: 'nvdr_20d_m',
            label: 'NVDR 20D',
            numeric: true,
            render: (r) => el('span', { class: valSignClass(r.nvdr_20d_m) }, fmtMoneyM(r.nvdr_20d_m, 1, { signed: true, unit: '' })),
          },
          {
            key: 'st',
            label: 'สถานะ',
            sortable: false,
            render: (r) => renderStatusBadge(r.st, r.is_hero),
          },
          {
            key: '_rm',
            label: '',
            align: 'center',
            sortable: false,
            render: (r) =>
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-ghost btn-sm rm-btn',
                  title: `นำ ${r.tk} ออก`,
                  'aria-label': `นำ ${r.tk} ออกจากรายการโปรด`,
                  onClick: (ev) => {
                    ev.stopPropagation();
                    toggleStar(r.tk);
                  },
                },
                '✕'
              ),
          },
        ],
        rows,
      })
    );
  }

  const clearBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      disabled: state.watchlist.length === 0 ? true : undefined,
      onClick: () => {
        if (!state.clearConfirmPending) {
          state.clearConfirmPending = true;
          clearBtn.textContent = 'กดอีกครั้งเพื่อยืนยันล้างทั้งหมด';
          clearBtn.classList.add('btn-primary');
          return;
        }
        state.watchlist = [];
        state.clearConfirmPending = false;
        saveWatchlist();
        updateWatchlistButton();
        renderWatchlistDrawer();
      },
    },
    'ล้างทั้งหมด'
  );

  const foot = el('div', { class: 'drawer-foot' }, [
    el('div', { class: 'disclaimer' }, DISCLAIMER_SHORT),
    el('div', { class: 'drawer-head-actions' }, [
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-primary btn-sm',
          disabled: state.watchlist.length === 0 ? true : undefined,
          onClick: exportWatchlistCsv,
        },
        'ส่งออก CSV'
      ),
      clearBtn,
    ]),
  ]);

  drawer.appendChild(head);
  drawer.appendChild(body);
  drawer.appendChild(foot);
}

export function openWatchlistDrawer() {
  disposeChart?.();
  state.clearConfirmPending = false;
  dom.stockDrawer.classList.remove('open');
  dom.stockDrawer.setAttribute('aria-hidden', 'true');
  renderWatchlistDrawer();
  state.openDrawer = 'watchlist';
  dom.backdrop.classList.add('open');
  dom.watchlistDrawer.classList.add('open');
  dom.watchlistDrawer.setAttribute('aria-hidden', 'false');
}

/* ==========================================================================
   Stock Detail Slide-Over Drawer (Full Specification)
   ========================================================================== */
function renderChecklistBlock(title, items) {
  const list = Array.isArray(items) ? items : [];
  const passed = list.filter((x) => Array.isArray(x) && x[1]).length;
  return el('div', { class: 'chk-card' }, [
    el('h4', {}, [
      title,
      el('span', { class: `num ${passed === list.length && list.length > 0 ? 'pos' : 'muted'}` }, `${passed}/${list.length}`),
    ]),
    el(
      'ul',
      { class: 'chk-list' },
      list.map(([label, ok]) =>
        el('li', {}, [
          el('span', { class: `chk-ico ${ok ? 'pass' : 'fail'}` }, ok ? '✓' : '✗'),
          el('span', {}, label),
        ])
      )
    ),
  ]);
}

function renderNvdrAndForeignBox(rec) {
  const fh = isNum(rec.fh_pct) ? rec.fh_pct : null;
  const nvdr = isNum(rec.nvdr_pct) ? rec.nvdr_pct : null;
  const avail = isNum(rec.for_avail_pct) ? rec.for_avail_pct : null;
  const totalBar = Math.max(100, (fh || 0) + (nvdr || 0) + (avail || 0));

  const cells = [
    {
      k: 'NVDR สุทธิ 20D',
      v: fmtMoneyM(rec.nvdr_20d_m, 1, { signed: true }),
      cls: valSignClass(rec.nvdr_20d_m),
    },
    {
      k: 'NVDR % มูลค่าซื้อขาย 20D',
      v: fmtPct(rec.nvdr_20d_pct, 2),
      cls: valSignClass(rec.nvdr_20d_pct),
    },
    {
      k: 'เปลี่ยน Foreign 20D',
      v: fmtPct(rec.for_chg_20d, 2),
      cls: valSignClass(rec.for_chg_20d),
    },
    {
      k: 'ถือครองต่างชาติ (FH)',
      v: fmtPct(fh, 1, { signed: false }),
      cls: '',
    },
    {
      k: 'ถือครองผ่าน NVDR',
      v: fmtPct(nvdr, 1, { signed: false }),
      cls: '',
    },
    {
      k: 'Foreign Room คงเหลือ',
      v: fmtPct(avail, 1, { signed: false }),
      cls: '',
    },
  ];

  const bar =
    fh !== null || nvdr !== null || avail !== null
      ? el('div', {}, [
          el('div', { class: 'for-bar', title: `FH ${fmtPct(fh, 1, { signed: false })} · NVDR ${fmtPct(nvdr, 1, { signed: false })} · Room ${fmtPct(avail, 1, { signed: false })}` }, [
            fh ? el('div', { class: 'for-bar-fh', style: { width: `${((fh / totalBar) * 100).toFixed(1)}%` } }) : null,
            nvdr ? el('div', { class: 'for-bar-nvdr', style: { width: `${((nvdr / totalBar) * 100).toFixed(1)}%` } }) : null,
            avail ? el('div', { class: 'for-bar-avail', style: { width: `${((avail / totalBar) * 100).toFixed(1)}%` } }) : null,
          ]),
          el('div', { class: 'for-bar-legend' }, [
            el('span', {}, [el('span', { class: 'legend-dot fh' }), `FH ${fmtPct(fh, 1, { signed: false })}`]),
            el('span', {}, [el('span', { class: 'legend-dot nvdr' }), `NVDR ${fmtPct(nvdr, 1, { signed: false })}`]),
            el('span', {}, [el('span', { class: 'legend-dot avail' }), `Room ${fmtPct(avail, 1, { signed: false })}`]),
          ]),
        ])
      : null;

  return el('div', { class: 'nvdr-box' }, [
    el('div', { class: 'drawer-tk-row' }, [
      el('strong', {}, 'NVDR 20D & True Foreign Ownership'),
      renderFlowBadge(rec.flow_badge),
    ]),
    el(
      'div',
      { class: 'nvdr-grid' },
      cells.map((c) =>
        el('div', { class: 'kv-mini' }, [
          el('span', { class: 'k' }, c.k),
          el('span', { class: `v ${c.cls}` }, c.v),
        ])
      )
    ),
    bar,
  ]);
}

function renderFundamentalsBox(fund) {
  const f = fund || {};
  const isBank = Boolean(f.is_bank);

  const items = isBank
    ? [
        { k: 'กำไรสุทธิ YoY', v: fmtPct(f.np_yoy, 1), cls: valSignClass(f.np_yoy) },
        { k: 'ROE', v: fmtPct(f.roe, 1, { signed: false }), cls: '' },
        { k: 'P/BV', v: fmtNum(f.pbv, 2, { suffix: 'x' }), cls: '' },
        { k: 'P/E', v: fmtNum(f.pe, 1, { suffix: 'x' }), cls: '' },
        { k: 'Div Yield', v: fmtPct(f.div_yield, 1, { signed: false }), cls: isNum(f.div_yield) && f.div_yield > 0 ? 'pos' : '' },
        { k: 'Share Dilution 12M', v: fmtPct(f.dil_12m, 1), cls: isNum(f.dil_12m) && f.dil_12m > 5 ? 'neg' : '' },
      ]
    : [
        { k: 'รายได้ YoY', v: fmtPct(f.rev_yoy, 1), cls: valSignClass(f.rev_yoy) },
        { k: 'กำไรสุทธิ YoY', v: fmtPct(f.np_yoy, 1), cls: valSignClass(f.np_yoy) },
        { k: 'P/E', v: fmtNum(f.pe, 1, { suffix: 'x' }), cls: '' },
        { k: 'P/BV', v: fmtNum(f.pbv, 2, { suffix: 'x' }), cls: '' },
        { k: 'ROE', v: fmtPct(f.roe, 1, { signed: false }), cls: '' },
        { k: 'D/E', v: fmtNum(f.de, 2, { suffix: 'x' }), cls: '' },
        { k: 'Div Yield', v: fmtPct(f.div_yield, 1, { signed: false }), cls: isNum(f.div_yield) && f.div_yield > 0 ? 'pos' : '' },
        { k: 'FCF (TTM)', v: fmtMoneyM(f.fcf_ttm_m, 0), cls: valSignClass(f.fcf_ttm_m) },
        { k: 'Net Debt', v: fmtMoneyM(f.net_debt_m, 0), cls: isNum(f.net_debt_m) && f.net_debt_m < 0 ? 'pos' : '' },
        { k: 'Share Dilution 12M', v: fmtPct(f.dil_12m, 1), cls: isNum(f.dil_12m) && f.dil_12m > 5 ? 'neg' : '' },
      ];

  const wrap = el('div', { class: 'drawer-sec' }, [
    el('h3', { class: 'drawer-sec-title' }, [
      el('span', {}, `งบการเงินและปัจจัยพื้นฐาน (${f.asof_q || DASH})`),
      isBank ? renderBadge('Bank-Aware', 'gold') : null,
    ]),
    isBank
      ? el(
          'div',
          { class: 'flowbanner' },
          'กลุ่มธนาคาร/การเงินใช้เกณฑ์ Bank-Aware (กำไรสุทธิ YoY, ROE และ P/BV — ซ่อน Revenue YoY และ D/E เนื่องจากโครงสร้างงบการเงินแตกต่างจากบริษัททั่วไป)'
        )
      : null,
    el(
      'div',
      { class: 'fund-grid' },
      items.map((it) =>
        el('div', { class: 'fund-cell' }, [
          el('span', { class: 'k' }, it.k),
          el('span', { class: `v ${it.cls}` }, it.v),
        ])
      )
    ),
  ]);
  return wrap;
}

function renderPeersSection(tk, rec, stocksData = state.stocks) {
  const secInfo = stocksData?.sectors?.[rec.sec];
  const members = Array.isArray(secInfo?.members_by_val) ? secInfo.members_by_val : [];
  const dict = stocksData?.s || {};
  const peerRows = members
    .filter((sym) => dict[sym])
    .slice(0, 12)
    .map((sym) => ({ tk: sym, ...dict[sym] }));

  return el('div', { class: 'drawer-sec' }, [
    el('h3', { class: 'drawer-sec-title' }, [
      el('span', {}, `เทียบกลุ่มเดียวกัน · ${rec.sec || DASH} (${secInfo?.name_th || ''})`),
      el('span', { class: 'muted num' }, `${peerRows.length} บริษัท`),
    ]),
    renderSortableTable({
      columns: [
        {
          key: 'tk',
          label: 'Ticker',
          render: (r) => renderTickerLink(r.tk),
        },
        {
          key: 'px',
          label: 'ราคา',
          numeric: true,
          render: (r) => fmtNum(r.px, 2),
        },
        {
          key: 'm6',
          label: '6M%',
          numeric: true,
          render: (r) => el('span', { class: valSignClass(r.m6) }, fmtPct(r.m6, 1)),
        },
        {
          key: 'from_hi',
          label: '52W Hi',
          numeric: true,
          render: (r) => el('span', { class: valSignClass(r.from_hi) }, fmtPct(r.from_hi, 1)),
        },
        {
          key: 'nvdr_20d_m',
          label: 'NVDR 20D',
          numeric: true,
          render: (r) => el('span', { class: valSignClass(r.nvdr_20d_m) }, fmtMoneyM(r.nvdr_20d_m, 0, { signed: true, unit: '' })),
        },
        {
          key: 'pe',
          label: 'P/E',
          numeric: true,
          sortValue: (r) => r.fund?.pe ?? null,
          render: (r) => fmtNum(r.fund?.pe, 1),
        },
        {
          key: 'st',
          label: 'สถานะ',
          sortable: false,
          render: (r) => renderStatusBadge(r.st, r.is_hero),
        },
      ],
      rows: peerRows,
      rowClass: (r) => (r.tk === tk ? 'is-current' : ''),
      emptyText: 'ไม่พบข้อมูลบริษัทเปรียบเทียบในกลุ่มเดียวกัน',
    }),
  ]);
}

function renderDeepDiveList(title, items, variant = '') {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length === 0) return null;
  const ulCls = ['deep-list', variant].filter(Boolean).join(' ');
  return el('div', {}, [
    el('h4', { class: 'deep-sub-title' }, title),
    el(
      'ul',
      { class: ulCls },
      list.map((txt) =>
        el('li', {}, [
          el('span', { class: 'deep-bullet', 'aria-hidden': 'true' }, '•'),
          el('span', {}, String(txt)),
        ])
      )
    ),
  ]);
}

function renderDeepDiveBox(deep, fallbackAsof) {
  if (!deep || typeof deep !== 'object') return null;
  const eng = String(deep.engine || 'leader').toLowerCase();
  const engBadge =
    eng === 'hero'
      ? renderBadge('Hero of the Weak', 'gold')
      : eng === 'both'
        ? renderBadge('Leader + Hero', 'vino')
        : renderBadge('Quality-Flow Leader', 'vino');

  const sections = [
    renderDeepDiveList('แรงขับเคลื่อนหลัก (Drivers)', deep.drivers),
    renderDeepDiveList('กระแสเงินทุน & ผู้บริหาร (Flow & Insider)', deep.insider_flow),
    renderDeepDiveList('มูลค่า & โครงสร้างงบดุล (Valuation & Balance)', deep.valuation_balance),
    renderDeepDiveList('ความเสี่ยงที่ต้องระวัง (Risks)', deep.risks, 'is-risk'),
    renderDeepDiveList('จุดติดตามต่อ (What to Watch)', deep.watch, 'is-watch'),
  ].filter(Boolean);

  return el('section', { class: 'deep-box', 'aria-label': 'ภาพรวมเชิงลึก (Structured Deep Dive)' }, [
    el('div', { class: 'deep-head' }, [
      el('div', { class: 'deep-head-title' }, [
        el('span', {}, 'ภาพรวมเชิงลึก (Structured Deep Dive)'),
        engBadge,
      ]),
      el('span', { class: 'muted num', style: { fontSize: '11px' } }, `ณ ${deep.asof || fallbackAsof || DASH}`),
    ]),
    deep.thesis ? el('div', { class: 'deep-thesis' }, deep.thesis) : null,
    sections.length > 0 ? el('div', { class: 'deep-sections' }, sections) : null,
    el('div', { class: 'deep-foot' }, `สรุปเชิงระบบจากข้อมูลตลาดและงบการเงิน · ${DISCLAIMER_SHORT}`),
  ]);
}

function renderInsiderAndCashBalanceBox(rec) {
  const ins = rec?.insider_59_2 && typeof rec.insider_59_2 === 'object' ? rec.insider_59_2 : null;
  const cb = rec?.cash_balance && typeof rec.cash_balance === 'object' ? rec.cash_balance : null;
  if (!ins && !cb) return null;

  const blocks = [];

  if (ins) {
    const side = String(ins.side || '').toLowerCase();
    const sideBadge =
      side === 'buy'
        ? renderBadge('ผู้บริหารซื้อสุทธิ', 'up')
        : side === 'sell'
          ? renderBadge('ผู้บริหารขายสุทธิ', 'dn')
          : renderBadge('ผู้บริหารซื้อ–ขายผสม', 'warn');
    const execs = Array.isArray(ins.executives) ? ins.executives.filter(Boolean) : [];
    blocks.push(
      el('div', { class: 'p2-signal-block' }, [
        el('div', { class: 'p2-signal-top' }, [
          el('strong', { class: 'strong' }, 'แบบ 59-2 (รายการผู้บริหาร)'),
          sideBadge,
        ]),
        el('div', { class: 'num', style: { fontSize: '12px' } }, [
          'สุทธิ ',
          el('strong', { class: valSignClass(ins.net_m) }, fmtMoneyM(ins.net_m, 2, { signed: true })),
          ` · ซื้อ ${fmtMoneyM(ins.buy_m, 2)} · ขาย ${fmtMoneyM(ins.sell_m, 2)} · ${fmtNum(ins.tx_count, 0)} รายการ (ล่าสุด ${ins.latest_date || DASH})`,
        ]),
        execs.length > 0
          ? el('div', { class: 'muted', style: { fontSize: '11.5px' } }, `ผู้รายงาน: ${execs.join(', ')}`)
          : null,
      ])
    );
  }

  if (cb) {
    const st = String(cb.status || 'NORMAL').toUpperCase();
    const prog = isNum(cb.progress_pct)
      ? cb.progress_pct
      : isNum(cb.turnover_progress_pct)
        ? cb.turnover_progress_pct
        : null;
    const isHigh = st !== 'NORMAL' || (isNum(prog) && prog >= 50);
    const cbBadge = renderBadge(st !== 'NORMAL' ? `Cash Balance ${st}` : 'เฝ้าระวัง Cash Balance', isHigh ? 'dn' : 'warn');
    const flags = [];
    if (cb.hit_pe) flags.push(renderBadge('เข้าเกณฑ์ P/E', 'warn'));
    if (cb.hit_value) flags.push(renderBadge('เข้าเกณฑ์มูลค่า', 'warn'));

    blocks.push(
      el('div', { class: 'p2-signal-block' }, [
        el('div', { class: 'p2-signal-top' }, [
          el('strong', { class: 'strong' }, 'เกณฑ์เฝ้าระวัง Cash Balance (T1–T3)'),
          cbBadge,
        ]),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' } }, [
          el('span', { class: 'num' }, `Turnover Progress: ${fmtPct(prog, 1, { signed: false })} · Turnover: ${fmtPct(cb.turnover_pct, 1, { signed: false })}`),
          ...flags,
        ]),
        cb.reason ? el('div', { class: 'muted', style: { fontSize: '11.5px' } }, cb.reason) : null,
      ])
    );
  }

  return el('div', { class: 'p2-signal-box' }, [
    el('div', { class: 'drawer-tk-row' }, [
      el('strong', {}, 'สัญญาณผู้บริหาร (59-2) & ความเสี่ยง Cash Balance'),
    ]),
    ...blocks,
  ]);
}

function renderDrawerEventsSection(evList) {
  const list = Array.isArray(evList) ? evList.filter(Boolean) : [];
  if (list.length === 0) return null;

  const catTone = (c) => {
    const k = String(c || '').toLowerCase();
    if (k === 'xd') return 'vino';
    if (k === 'earnings') return 'up';
    if (k === 'oppday') return 'gold';
    if (k === 'macro') return 'warn';
    return 'muted';
  };

  return el('div', { class: 'drawer-sec' }, [
    el('h3', { class: 'drawer-sec-title' }, [
      el('span', {}, 'นัดข้างหน้า (Calendar)'),
      el('span', { class: 'cal-legend' }, [
        el('span', { class: 'cal-legend-item' }, [el('span', { class: 'cal-dot confirmed' }), 'ยืนยันแล้ว']),
        el('span', { class: 'cal-legend-item' }, [el('span', { class: 'cal-dot estimated' }), 'คาดการณ์']),
      ]),
    ]),
    el(
      'div',
      { class: 'drawer-ev-list' },
      list.map((ev) => {
        const isConf = ev.conf === true;
        return el('div', { class: 'drawer-ev-item' }, [
          el('span', {
            class: `cal-dot ${isConf ? 'confirmed' : 'estimated'}`,
            style: { marginTop: '5px' },
            title: isConf ? 'ยืนยันแล้ว' : 'คาดการณ์รอบงบ',
          }),
          el('div', { class: 'drawer-ev-main' }, [
            el('div', { class: 'drawer-ev-top' }, [
              el('span', { class: 'num strong' }, ev.d || DASH),
              renderBadge(ev.t || DASH, catTone(ev.c)),
              el('span', { class: 'muted', style: { fontSize: '11px' } }, isConf ? 'ยืนยันแล้ว' : 'คาดการณ์'),
            ]),
            el('div', {}, ev.title || DASH),
          ]),
        ]);
      })
    ),
  ]);
}

function renderDrawerNewsSection(newsList) {
  const list = Array.isArray(newsList) ? newsList.filter(Boolean).slice(0, 2) : [];
  if (list.length === 0) return null;

  return el('div', { class: 'drawer-sec' }, [
    el('h3', { class: 'drawer-sec-title' }, [
      el('span', {}, 'ข่าวสำคัญล่าสุดจาก SET'),
      el('span', { class: 'muted num' }, `${list.length} ข่าว`),
    ]),
    el(
      'div',
      { class: 'drawer-news-list' },
      list.map((item) => {
        const url = typeof item.url === 'string' && /^https?:\/\//i.test(item.url) ? item.url : null;
        const headlineNode = url
          ? el(
              'a',
              {
                class: 'drawer-news-link',
                href: url,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              `${item.h || DASH} ↗`
            )
          : el('span', { class: 'drawer-news-link' }, item.h || DASH);

        return el('div', { class: 'drawer-news-item' }, [
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: '0' } }, [
            headlineNode,
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
              el('span', { class: 'muted num', style: { fontSize: '11px' } }, item.d || DASH),
              item.earn ? renderBadge('งบการเงิน', 'up') : null,
            ]),
          ]),
        ]);
      })
    ),
  ]);
}

export function renderStockDrawerInto(drawer, rawTk, rec, opts = {}) {
  const tk = String(rawTk || '').trim().toUpperCase();
  if (!drawer || !tk || !rec) return;

  const stocksData = opts.stocks || state.stocks || {};
  const metaData = opts.meta || state.meta || {};
  const starred = typeof opts.isStarred === 'function' ? opts.isStarred(tk) : isStarred(tk);
  const onToggleStar = typeof opts.onToggleStar === 'function' ? opts.onToggleStar : toggleStar;
  const onClose = typeof opts.onClose === 'function' ? opts.onClose : closeDrawers;

  drawer.textContent = '';

  const secNameTh = stocksData?.sectors?.[rec.sec]?.name_th || rec.sec || '';

  // Header
  const starBtn = el(
    'button',
    {
      type: 'button',
      class: `star-btn${starred ? ' starred' : ''}`,
      'aria-label': starred ? `นำ ${tk} ออกจากรายการโปรด` : `เพิ่ม ${tk} ในรายการโปรด`,
      'aria-pressed': String(starred),
      title: starred ? 'อยู่ในรายการโปรด' : 'เพิ่มในรายการโปรด',
      onClick: () => onToggleStar(tk),
    },
    starred ? '★' : '☆'
  );

  const head = el('div', { class: 'drawer-head' }, [
    el('div', { class: 'drawer-head-left' }, [
      el('div', { class: 'drawer-tk-row' }, [
        el('span', { class: 'drawer-tk' }, tk),
        renderBadge(rec.mkt || 'SET', 'muted'),
        renderBadge(`${rec.sec || DASH} · ${secNameTh}`, 'muted'),
        renderStatusBadge(rec.st, rec.is_hero),
      ]),
      el('div', { class: 'drawer-name-th' }, rec.n_th || DASH),
      el('div', { class: 'drawer-name-en' }, rec.n_en || ''),
    ]),
    el('div', { class: 'drawer-head-actions' }, [
      starBtn,
      el('button', { type: 'button', class: 'close-btn', 'aria-label': 'ปิดหน้าต่างรายละเอียดหุ้น', onClick: onClose }, '✕'),
    ]),
  ]);

  const body = el('div', { class: 'drawer-body' });

  // Price & Liquidity Summary
  body.appendChild(
    el('div', { class: 'drawer-price-row' }, [
      el('div', {}, [
        el('span', { class: 'drawer-price-big' }, fmtNum(rec.px, 2)),
        ' ',
        el('span', { class: `num strong ${valSignClass(rec.chg_1d)}` }, fmtPct(rec.chg_1d, 2)),
      ]),
      el('div', { class: 'muted num' }, [
        `MCap ${fmtNum(rec.mcap_bn, 1)} พันลบ. · Val20D ${fmtMoneyM(rec.val20_m, 1)}`,
      ]),
    ])
  );

  if (drawer === dom.stockDrawer && typeof ResizeObserver !== 'undefined' && !state.isMock) {
    disposeChart?.();
    disposeChart = mountChart(body, drawer, tk, metaData, loadJson);
  }
  // Business description
  if (rec.biz_th) {
    body.appendChild(el('div', { class: 'drawer-biz' }, rec.biz_th));
  }

  // Phase 2: Structured Deep Dive (Featured Leaders + Heroes)
  const deepBox = renderDeepDiveBox(rec.deep, metaData?.asof_date);
  if (deepBox) body.appendChild(deepBox);

  // 6M Sparkline + SMA100 + 6-Period Returns
  const retItems = [
    { k: '1W', v: rec.w1 },
    { k: '1M', v: rec.m1 },
    { k: '3M', v: rec.m3 },
    { k: '6M', v: rec.m6 },
    { k: '12M', v: rec.m12 },
    { k: 'From Hi', v: rec.from_hi },
  ];

  body.appendChild(
    el('div', { class: 'drawer-sec' }, [
      el('h3', { class: 'drawer-sec-title' }, [
        el('span', {}, 'ราคา 6 เดือน & ผลตอบแทน'),
        el('span', { class: 'muted num' }, `6M vs SET ${fmtPct(rec.x6, 1)} · RS14W ${fmtNum(rec.rs_14w, 1)} · Vol60 ${fmtPct(rec.vol60, 1, { signed: false })}`),
      ]),
      el('div', { class: 'spark-box' }, [
        renderSparklineSvg(rec.sp, { width: 520, height: 84, sma: rec.s100, ariaLabel: `กราฟราคา 6 เดือน ${tk}` }),
        el('div', { class: 'spark-legend' }, [
          el('span', { class: 'num' }, `เส้นประ: SMA100 = ${fmtNum(rec.s100, 2)} · SMA200 = ${fmtNum(rec.s200, 2)}`),
          renderRangeBar(rec.lo52, rec.hi52, rec.px, { fromHi: rec.from_hi }),
        ]),
      ]),
      el(
        'div',
        { class: 'ret-grid' },
        retItems.map((it) =>
          el('div', { class: 'ret-cell' }, [
            el('span', { class: 'k' }, it.k),
            el('span', { class: `v ${valSignClass(it.v)}` }, fmtPct(it.v, 1)),
          ])
        )
      ),
    ])
  );

  // NVDR 20D & True Foreign Ownership Box
  body.appendChild(renderNvdrAndForeignBox(rec));

  // Phase 2: Form 59-2 Insider & Cash Balance Risk Card
  const p2SignalBox = renderInsiderAndCashBalanceBox(rec);
  if (p2SignalBox) body.appendChild(p2SignalBox);

  // Phase 2: Upcoming Calendar Events
  const evSec = renderDrawerEventsSection(rec.ev);
  if (evSec) body.appendChild(evSec);

  // Phase 2: Recent SET Headlines
  const newsSec = renderDrawerNewsSection(rec.news);
  if (newsSec) body.appendChild(newsSec);

  // Scanner Checklist
  const missingList = Array.isArray(rec.missing_th) ? rec.missing_th.filter(Boolean) : [];
  body.appendChild(
    el('div', { class: 'drawer-sec' }, [
      el('h3', { class: 'drawer-sec-title' }, 'รายการตรวจเกณฑ์สแกน (Base 6 ข้อ + Leader 4 ข้อ)'),
      missingList.length > 0
        ? el('div', { class: 'flowbanner' }, `หมายเหตุ / เกณฑ์ที่ยังไม่ผ่าน: ${missingList.join(' · ')}`)
        : null,
      el('div', { class: 'chk-cols' }, [
        renderChecklistBlock('เกณฑ์ฐาน (Base Pass)', rec.chk_base),
        renderChecklistBlock('เกณฑ์ตัวเด่น (Leader)', rec.chk_leader),
      ]),
    ])
  );

  // 8Q Revenue & Net Profit Chart
  body.appendChild(
    el('div', { class: 'drawer-sec' }, [
      el('h3', { class: 'drawer-sec-title' }, 'ผลประกอบการรายไตรมาส (8 ไตรมาสล่าสุด)'),
      renderQuarterlyChartSvg(rec.fund?.q_series, { isBank: Boolean(rec.fund?.is_bank) }),
    ])
  );

  // Bank-Aware Fundamentals Box
  body.appendChild(renderFundamentalsBox(rec.fund));

  // Peer Comparison Table
  body.appendChild(renderPeersSection(tk, rec, stocksData));

  // Footer with TradingView External Link + Disclaimer
  const tvUrl = `https://www.tradingview.com/chart/?symbol=SET:${encodeURIComponent(tk)}`;
  const foot = el('div', { class: 'drawer-foot' }, [
    el('div', { class: 'disclaimer' }, DISCLAIMER_SHORT),
    el(
      'a',
      {
        class: 'btn btn-primary btn-sm',
        href: tvUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
      },
      `เปิดกราฟบน TradingView ↗`
    ),
  ]);

  drawer.appendChild(head);
  drawer.appendChild(body);
  drawer.appendChild(foot);
}

export function openStockDrawer(rawTk) {
  const tk = String(rawTk || '').trim().toUpperCase();
  const rec = state.stocks?.s?.[tk];
  if (!tk || !rec) return;

  state.activeTicker = tk;
  state.openDrawer = 'stock';

  dom.watchlistDrawer.classList.remove('open');
  dom.watchlistDrawer.setAttribute('aria-hidden', 'true');

  renderStockDrawerInto(dom.stockDrawer, tk, rec);

  dom.backdrop.classList.add('open');
  dom.stockDrawer.classList.add('open');
  dom.stockDrawer.setAttribute('aria-hidden', 'false');
}

/* ==========================================================================
   Global Event Listeners & App Bootstrap
   ========================================================================== */
function wireEvents() {
  // Theme Toggle
  dom.btnTheme?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyTheme(isDark ? 'light' : 'dark');
  });

  // Watchlist Button
  dom.btnWatchlist?.addEventListener('click', () => {
    if (state.openDrawer === 'watchlist') closeDrawers();
    else openWatchlistDrawer();
  });

  // Backdrop click closes drawers
  dom.backdrop?.addEventListener('click', closeDrawers);

  // Search Input
  dom.searchInput?.addEventListener('input', renderSearchDropdown);
  dom.searchInput?.addEventListener('focus', () => {
    if ((dom.searchInput.value || '').trim()) renderSearchDropdown();
  });
  dom.searchInput?.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      highlightSearchIndex(state.searchIndex + 1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      highlightSearchIndex(state.searchIndex - 1);
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const target = state.searchMatches[state.searchIndex] || state.searchMatches[0];
      if (target) selectSearchMatch(target.tk);
    } else if (ev.key === 'Escape') {
      dom.searchResults.classList.remove('open');
      dom.searchInput.blur();
    }
  });

  dom.searchClear?.addEventListener('click', () => {
    dom.searchInput.value = '';
    renderSearchDropdown();
    dom.searchInput.focus();
  });

  // Close search dropdown when clicking outside
  document.addEventListener('click', (ev) => {
    if (dom.searchBox && !dom.searchBox.contains(ev.target)) {
      dom.searchResults?.classList.remove('open');
    }
  });

  // Global [data-tk] click delegate to open Stock Detail Drawer
  document.addEventListener('click', (ev) => {
    const ignoreBtn = ev.target.closest('.star-btn, .rm-btn');
    if (ignoreBtn) return;
    const tkEl = ev.target.closest('[data-tk]');
    if (!tkEl) return;
    const tk = tkEl.getAttribute('data-tk');
    if (tk && state.stocks?.s?.[tk.toUpperCase()]) {
      ev.preventDefault();
      openStockDrawer(tk);
    }
  });

  // Keyboard shortcuts: Esc closes drawer, '/' focuses search
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && state.openDrawer) {
      if (dom.stockDrawer.classList.contains('chart-wide')) {
        dom.stockDrawer.querySelector('.chart-expand')?.click();
        return;
      }
      closeDrawers();
      return;
    }
    if (
      ev.key === '/' &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      document.activeElement?.tagName !== 'INPUT' &&
      document.activeElement?.tagName !== 'TEXTAREA'
    ) {
      ev.preventDefault();
      dom.searchInput?.focus();
    }
  });

  // Hash routing
  window.addEventListener('hashchange', renderActiveTab);
}

async function init() {
  dom.hdrMeta = document.getElementById('hdr-meta');
  dom.regimeBanner = document.getElementById('regime-banner');
  dom.viewRoot = document.getElementById('view-root');
  dom.searchBox = document.getElementById('search-box');
  dom.searchInput = document.getElementById('q');
  dom.searchClear = document.getElementById('q-clear');
  dom.searchResults = document.getElementById('search-results');
  dom.btnWatchlist = document.getElementById('btn-watchlist');
  dom.wlCount = document.getElementById('wl-count');
  dom.wlDot = document.getElementById('wl-dot');
  dom.btnTheme = document.getElementById('btn-theme');
  dom.backdrop = document.getElementById('drawer-backdrop');
  dom.stockDrawer = document.getElementById('stock-drawer');
  dom.watchlistDrawer = document.getElementById('watchlist-drawer');

  applyTheme(getSavedTheme());
  state.watchlist = loadWatchlist();
  wireEvents();

  try {
    state.meta = await resolveDataBaseAndMeta();
    state.stocks = await loadJson('stocks.json');

    const note = document.getElementById('data-note');
    if (note && state.meta.health) {
      const h = state.meta.health;
      const dates = state.meta.context_dates || {};
      const fmtDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d)
        ? new Intl.DateTimeFormat('th-TH-u-ca-gregory',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d))
        : d;
      note.hidden = false;
      note.classList.toggle('pending', h.stale || !!h.pending_date);
      note.appendChild(el('strong', {}, 'รุ่นทดลอง · ข้อมูลทางการ ' + state.meta.asof_th));
      if (h.pending_date) note.appendChild(el('span', {}, 'ราคา ' + fmtDate(h.pending_date) + ' รอยืนยัน ยังไม่นำมาคัดหุ้น'));
      else if (h.stale) note.appendChild(el('span', {}, 'รอข้อมูลรอบ ' + fmtDate(h.expected_date)));
      const list = [['59-2',dates.form59],['Cash Balance', dates.cash_balance],['Macro',dates.macro]].filter(x=>x[1]);
      if (list.length) note.appendChild(el('span', {}, 'ข้อมูลประกอบแยกจากสัญญาณ · ' + list.map(([label,d])=>label+' '+fmtDate(d)).join(' · ')));
    }
    renderHeaderMeta();
    renderRegimeBanner();
    updateTabBadges();
    updateWatchlistButton();
    renderFooterMeta();
    await renderActiveTab();

    // Optional deep-link query ?tk=BDMS
    const qTk = new URLSearchParams(window.location.search).get('tk');
    if (qTk && state.stocks?.s?.[qTk.toUpperCase()]) {
      openStockDrawer(qTk);
    }
  } catch (err) {
    if (dom.viewRoot) {
      dom.viewRoot.textContent = '';
      dom.viewRoot.appendChild(
        renderPanel({
          title: 'ไม่สามารถโหลดชุดข้อมูลสแกนได้',
          variant: 'vino',
          body: el('div', {}, [
            el('p', {}, err?.message || 'เกิดข้อผิดพลาดระหว่างโหลดไฟล์ JSON'),
            el(
              'p',
              { class: 'muted' },
              'หมายเหตุ: เมื่อเปิดแบบ Local แนะนำให้รันผ่าน HTTP server (เช่น python -m http.server) เพื่อหลีกเลี่ยงข้อจำกัด CORS ของโปรโตคอล file://'
            ),
          ]),
        })
      );
    }
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
