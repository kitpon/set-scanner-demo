import { el, fmtNum } from '../components.js';

const num=(x,n=2)=>x==null?'—':fmtNum(x,n);
const pct=x=>x==null?'—':num(x)+'%';
const keys=['td','vcp','leaders','pull','dip'];
const names=['TD / CDC','VCP Breakout','Momentum Leaders+','Leader Pullback','NVDR Dip'];
const tick=p=>p<2?.01:p<5?.02:p<10?.05:p<25?.1:p<100?.25:p<200?.5:p<400?1:2;
const box=(cls,content)=>el('div',{class:cls},content);
const btn=(text,onClick,cls='')=>el('button',{type:'button',class:cls,onClick},text);
const metric=(name,value)=>box('v2-metric',[el('small',{},name),el('strong',{class:'num'},value)]);
const pill=(label,cls='')=>el('span',{class:'v2-label '+cls},label);
const grade=r=>pill(r.vcp_grade??'—',r.vcp_grade==='A'?'good':'');
const rs63=r=>r.rs==null?'—':num(100*r.rs,2);
const tkLink=(sym,ctx)=>ctx.stocks?.s?.[sym]?el('button',{class:'v2-tk',type:'button','data-tk':sym},sym):sym;
function table(headers,rows){
  const line=(cells,tag)=>el('tr',{},cells.map(c=>el(tag,{},c)));
  return box('v2-scroll',el('table',{class:'v2-table'},[
    el('thead',{},line(headers,'th')),el('tbody',{},rows.map(r=>line(r,'td')))
  ]));
}

export async function render(container,ctx){
  const page=box('v2-page',[]);container.appendChild(page);
  const data=await ctx.loadJson('strategies.json').catch(()=>null);
  if(!data||data.asof!==ctx.meta.asof_date){
    page.textContent='ยังไม่มีชุดกลยุทธ์ของวันสแกนนี้ กรุณาใช้เว็บข้อมูลจริงที่สร้างพร้อม Strategies';return;
  }
  const rows=data.rows, by=k=>rows.filter(r=>r[k]);
  const group=location.hash.split('/')[1];
  const tab=keys.includes(group)?keys.indexOf(group):2;
  const stale=ctx.meta.health?.stale;
  const status=stale?'เฝ้าดูเท่านั้น · รอข้อมูลทางการ':!data.ready?'ข้อมูลยังไม่พร้อม':data.gate?'ผ่านตัวกรองตลาด':'เฝ้าดูเท่านั้น';
  page.append(box('v2-market',[
    box('v2-caption',[el('strong',{},'SET CDC'),pill(status,data.gate&&!stale?'good':'wait'),
      el('small',{},'VCP และ Leaders+ · '+ctx.meta.asof_th+' · '+rows.length+' หุ้น')]),
    box('v2-metrics',[metric('SET',num(data.close)),metric('EMA12',num(data.ema12)),metric('EMA26',num(data.ema26)),
      metric('SMA50',num(data.ma50)),metric('เหนือ SMA50',pct(data.breadth))]),
    el('small',{},'เปิดสถานะทดลองเมื่อ SET > EMA12 > EMA26 · แยกจาก SMA200 ใน Market · NVDR '+data.nvdr_asof)
  ]));
  const counts=[rows.filter(r=>r.td_window||r.cdc||r.buy9).length,rows.filter(r=>r.br||r.setup).length,by('leaders').length,by('pull').length,by('dip').length];
  page.append(box('v2-links',names.map((n,i)=>el('a',{href:'#strategies/'+keys[i],'aria-current':i===tab?'page':'false'},
    [n,el('b',{class:'num'},counts[i])]))));
  const stage=box('v2-panels',[]);page.appendChild(stage);
  const section=(title,description,list,headers,values,footer)=>{
    const card=el('section',{class:'v2-card'},[
      box('v2-caption',[el('h3',{},title),pill(list.length+' ตัว')]),el('p',{},description)
    ]);
    if(list.length){
      card.appendChild(table(['หลักทรัพย์',...headers],list.map(r=>{
        const sym=r.symbol;
        const star=btn(ctx.isStarred(sym)?'★':'☆',e=>{
          e.currentTarget.textContent=ctx.toggleStar(sym)?'★':'☆';
        },'star-btn');
        star.setAttribute('aria-label','รายการโปรด '+sym);
        return [box('v2-symbol',[star,tkLink(sym,ctx)]),...values(r)];
      })));
    }else card.appendChild(box('v2-empty','ไม่มีหุ้นผ่านเงื่อนไขในช่วงนี้'));
    if(footer)card.appendChild(el('p',{},footer));
    stage.appendChild(card);
  };
  if(tab===0){
    section('TD Buy Setup','นับวันครบ 9 และสองแท่งถัดมา ตรวจ RSI14 ต่ำกว่า 30 และ SMA200 สูงกว่า 20 วันก่อน',
      rows.filter(r=>r.buy9||r.td_window),['ปิด','วันครบ 9','RSI14','ผ่านเกณฑ์'],
      r=>[num(r.price),r.buy9?'วันนี้':'ก่อนหน้า',num(r.rsi),r.day9?'ครบ 9 วันนี้':r.td_window?'ภายใน 3 แท่ง':'—']);
    section('CDC Action Zone','วันแรกที่ราคาปิด > EMA12 > EMA26 หลังโซนแดงล่าสุด ในกลุ่มสภาพคล่อง Top 150',
      by('cdc'),['ปิด','อันดับ RS63','สภาพคล่อง'],r=>[num(r.price),num(r.rs*100,1),r.liq],
      'ข้อมูลนี้แสดงสัญญาณเบื้องต้น การจัดอันดับ SET100 นอก SET50 ยังรอประวัติสมาชิกดัชนี');
  }
  if(tab===1){
    section('Breakout วันนี้','ปิดเหนือ Pivot ของวันก่อนและผ่านแนวโน้ม เกรด A ต้องมี RS63 ตั้งแต่ 80 และสภาพคล่องอันดับ 51–150',
      by('br'),['เกรด','ปิด','Pivot เดิม','RS63','อันดับสภาพคล่อง'],r=>[grade(r),num(r.price),num(r.prior_pivot),rs63(r),r.liq]);
    section('จ่อเบรก · Setup','ช่วงย่อหดตัวอย่างน้อย 2 รอบ · ZigZag 5% นับการกลับตัวในแท่งเดียวกันเมื่อปิดวัน · ใช้เฝ้าดู',
      by('setup').sort((a,b)=>a.pivot/a.price-b.pivot/b.price),
      ['เกรด','ปิด','Pivot','ระยะถึง Pivot','RS63','อันดับสภาพคล่อง','Swing Low','รอบย่อ','ย่อล่าสุด'],
      r=>[grade(r),num(r.price),num(r.pivot),pct((r.pivot/r.price-1)*100),rs63(r),r.liq,num(r.support),r.legs,pct(100*r.depth)]);
    section('เบรกใน 5 วันทำการ','วันที่และ Pivot อ้างอิงวันเบรก · เกรด RS63 และอันดับสภาพคล่องอิงวันสแกน '+ctx.meta.asof_th,
      data.recent,['เกรดล่าสุด','วันที่เบรก','Pivot','RS63 ล่าสุด','อันดับสภาพคล่องล่าสุด'],
      r=>[grade(r),r.date.slice(0,10),num(r.prior_pivot),rs63(r),r.liq??'—'],
      'เกรดล่าสุดอาจเปลี่ยนจากวันเบรก · หากไม่มีอันดับใน Top 150 วันนี้ จะแสดง —');
  }
  if(tab===2){
    section('Momentum Leaders+','ราคาปิดใกล้จุดสูงสุด 252 วันในกลุ่ม 10% แรกและผ่านแนวโน้ม เกรด A ต้องมี EPS โดยประมาณปรับขึ้นใน 60 วัน',
      by('leaders').sort((a,b)=>b.ratio-a.ratio),['เกรด','ปิด','เทียบ High252','EPS ล่าสุด','RS63','สถานะ','ซ้อนกลยุทธ์'],
      r=>[pill(r.A?'A':'B',r.A?'good':''),num(r.price),pct(r.ratio*100),r.change==null?'—':pct(r.change*100),num(r.rs*100,1),
        r.fresh?'A ใหม่':r.A?'ผ่านอยู่ / เว้นซ้ำ':'เฝ้าดู',r.setup||r.br?el('a',{href:'#strategies/vcp'},'VCP ↗'):'—'],
      'EPS อนุมานจากราคาและ P/E อาจคลาดเคลื่อนจากวันที่ประกาศงบจริง · สูตร ข ตรวจวันแรกของ A และเว้น 20 วันก่อนกรองตลาด');
    for(const [k,title,note] of [['drift','Earnings Drift','EPS เพิ่มอย่างน้อย 20% ใน 40 วัน และราคาสูงกว่า SMA50'],
      ['flow_top','NVDR Flow','สัดส่วน NVDR สุทธิ 20 วันต่อมูลค่าซื้อขายอยู่กลุ่มบน 10% และผ่านแนวโน้ม'],
      ['avoid','จับตา EPS ลด','การปรับ EPS ล่าสุดลดลงตั้งแต่ 10% ใน 60 วัน']]){
      section(title,note,by(k),['ปิด','EPS เปลี่ยน','NVDR 20 วัน','RS63'],r=>[num(r.price),r.change==null?'—':pct(r.change*100),
        r.net==null?'—':pct(r.net*100),num(r.rs*100,1)]);
    }
  }
  if(tab>=3){
    const check=el('input',{type:'checkbox'});
    page.insertBefore(box('v2-caption',[pill('ตัวช่วยหาไอเดีย','wait'),el('label',{},[check,' ซ่อนหุ้นต่ำกว่า 2 บาท'])]),stage);
    function refresh(){
      stage.replaceChildren();
      const list=by(keys[tab]).filter(r=>!check.checked||r.price>=2);
      section(names[tab],tab===3?'RS63 ตั้งแต่ 75 · ราคา ≥ 85% ของ High252 และเหนือ SMA50 · RSI2 < 15 · ปิดใต้ SMA5':
        'เหนือ SMA200 · RSI2 < 15 · IBS < 0.25 · NVDR สุทธิ 5 วัน ≥ 5% ของมูลค่าซื้อขายเฉลี่ย 20 วัน',
        list,['ปิด','หนึ่งช่อง','ถึง SMA5','หัก 0.34%','หัก 0.50%','IBS','NVDR 5 วัน / ADTV','สถานะ'],
        r=>[num(r.price),pct(100*tick(r.price)/r.price),pct(r.target),pct(r.target-.34),pct(r.target-.5),
          num(r.ibs,3),pct(r.nv5_pct),r.target<1?pill('ระยะต่ำกว่า 1%','wait'):'—'],
        'ส่วนต่างถึง SMA5 หลังต้นทุนเป็นการคำนวณจากราคาปิดวันนี้ ผลตอบแทนจริงอาจต่างออกไป · ผลทดสอบ 5 วันหลังต้นทุน 0.50% ช่วง 2020–26 ใกล้ศูนย์');
    }
    check.onchange=refresh;refresh();
  }
  page.appendChild(box('v2-caption',[el('small',{},data.version+' · ทดลองเท่านั้น · กดชื่อหุ้นเพื่อดูกราฟ'),
    el('a',{href:'#track'},'ติดตามผล v2 →')]));
}

export function forwardPanel(data,ctx){
  const perf=data.performance;
  const card=el('section',{class:'v2-card'},[
    box('v2-caption',[el('h3',{},'ผลทดลอง v2 · พอร์ตจำลอง'),pill('สูตร ข'),'บันทึกก่อนรอบนี้ '+data.observations+' วัน']),
    el('p',{},'ราคาซื้อเปิดวันถัดไป · ถือ 20 วันรวมวันเข้า · 10 ช่อง · ต้นทุน 0.25% ต่อขา · สัญญาณที่บันทึกหลังเวลาตัดรอบจะไม่ถูกซื้อย้อนหลัง'),
    el('p',{},ctx.meta.health?.stale?'กำลังรอข้อมูลทางการรอบถัดไป · ไม่สร้างรายการย้อนหลัง':
      data.status==='late'?'รอบนี้มีข้อมูลวันถัดไปแล้ว จึงไม่นำสัญญาณไปจำลองซื้อย้อนหลัง':
      'รายการรอตรวจราคาเปิด · '+(data.picks.Combined.join(' · ')||(data.gate?'ยังไม่มีสัญญาณใหม่':'ตลาดไม่ผ่านเกณฑ์หรือข้อมูลไม่พร้อม'))),
  ]);
  const groups=['Switch','Leaders+','VCP','Combined'];
  if(!perf?.SET)card.appendChild(box('v2-empty',data.status==='preview'?'โหมดตรวจย้อนหลัง · ยังไม่มีผลติดตามจริง':'รอผลจากชุดสัญญาณที่บันทึกทันก่อนเปิดตลาดรอบถัดไป'));
  else{
    card.appendChild(table(['พอร์ต','เปิดอยู่','ปิดแล้ว','สุทธิสะสม','ขาดทุนสูงสุด'],groups.map(k=>{
      const p=perf[k];return [k,p.open,p.closed,pct(p.net),pct(p.dd)];
    })));
    card.appendChild(el('p',{},'SET ตั้งแต่ปิดวันแรก '+perf.SET.start+' · '+pct(perf.SET.net)+' · ประเมินมูลค่าหุ้นที่เปิดอยู่ด้วยราคาปิดล่าสุด'));
    const statuses={open:'ถืออยู่',closed:'ครบกำหนด',late:'บันทึกช้า',gap:'เปิดกระโดด',missing:'ไม่มีราคา',duplicate:'ถือซ้ำ',full:'เต็มพอร์ต',halt:'รอราคาขาย'};
    for(const k of groups){
      const log=perf[k].events;
      if(log.length)card.appendChild(el('details',{},[el('summary',{},k+' · '+log.length+' รายการ'),
        table(['หุ้น','วันสแกน','วันตรวจเข้า','สถานะ','เข้า','วันขาย','ออก','สุทธิ'],log.map(r=>[
          tkLink(r.symbol,ctx),r.signal,r.day,statuses[r.state],num(r.entry),r.end||'—',num(r.exit),pct(r.net)]))]));
    }
  }
  return card;
}
