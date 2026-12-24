import { el, fmtPct, fmtNum } from '../components.js';
import { buildTrackRecordPanel } from './scanner.js';
import { forwardPanel } from './strategies.js';

export async function render(container, ctx) {
  const data = await ctx.loadJson('track_record.json');
  container.textContent = '';
  const grid = el('div', { class: 'research-summary' });
  for (const [id,label] of [['leaders_nvdr','Leader ที่แสดง'],['hero_nvdr','Hero ยืนยัน'],['watch','เฝ้าดู · รอ NVDR']]) {
    const r = data.signal_buckets_1m.find(x => x.id === id);
    if (!r) continue;
    grid.appendChild(el('section', {class:'research-metric'}, [
      el('div', {class:'metric-head'}, label),
      el('div', {class:'num metric-value'}, fmtPct(r.mean_ex_1m,2)),
      el('small', {}, 'เฉลี่ยเหนือ SET สุทธิ 21 วัน · ' + fmtNum(r.n,0) + ' ตัวอย่าง'),
    ]));
  }
  container.appendChild(grid);
  if(ctx.dataMode==='data'){
    const slot=el('div',{class:'v2-page'});
    container.appendChild(slot);
    const v2=await ctx.loadJson('strategies.json').catch(()=>null);
    if(v2 && v2.asof===ctx.meta.asof_date)slot.appendChild(forwardPanel(v2,ctx));
    if(slot.isConnected===false && container.isConnected===true)return;
  }
  const history = data.selection_history || {};
  const dates = Object.keys(history).sort().reverse();
  if (dates.length) {
    const details = el('div', {class:'history-lists', 'aria-live':'polite'});
    function draw(date) {
      const selected = history[date];
      details.textContent = '';
      for (const [key, title] of [['leaders','Leader มาตรฐาน'],['heroes','Hero ยืนยัน'],['watch','รอ NVDR']]) {
        const names = selected[key];
        details.appendChild(el('div', {class:'history-row'}, [
          el('strong', {}, title + ' · ' + names.length),
          el('span', {class:'num'}, names.length ? names.flatMap((tk,i)=>[
            i?'  ·  ':'',
            ctx.stocks?.s?.[tk]?el('button',{class:'v2-tk',type:'button','data-tk':tk},tk):tk,
          ]) : '—'),
        ]));
      }
    }
    const choice = el('select', {class:'history-date num', 'aria-label':'เลือกวันสแกนย้อนหลัง',
      onChange: e => draw(e.target.value)}, dates.map(date => el('option', {value:date}, date)));
    draw(dates[0]);
    container.appendChild(el('section', {class:'research-history'}, [
      el('div', {class:'history-head'}, [
        el('strong', {}, 'รายชื่อรายวันย้อนหลัง ' + dates.length + ' วันซื้อขาย'),
        choice,
        el('small', {}, 'คำนวณย้อนหลังตามกฎปัจจุบัน · แยกจากบันทึกการออกรายชื่อจริง'),
      ]), details,
    ]));
  }
  container.appendChild(buildTrackRecordPanel(data));
  container.appendChild(el('div', {class:'flowbanner'},
    'ผลการคัดกรองตามเกณฑ์ ไม่ใช่คำแนะนำการลงทุน · ข้อมูลจำลองย้อนหลัง อาจมีการแก้ไขงบและหมวดธุรกิจภายหลัง · ค่าขาดทุนสูงสุดวัด ณ วันปรับพอร์ต · ผลจริงยังต้องติดตามหลังออกสัญญาณ'));
}
