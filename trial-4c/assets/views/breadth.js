/** Official end-of-day participation. No signal or portfolio state is read or changed. */
import { el } from '../components.js';
import { rounded, matrix, percentiles, cell } from '../breadth_metrics.js';

const W = [20,50,100,200];
const COLORS = ['--q-improving','--up','--q-weakening','--vino'];
const NAMES = {SET:'SET',mai:'mai',Liquid150:'Liquid 150',compare:'SET เทียบ Liquid 150'};
const RANGE = {'1M':1,'3M':3,'6M':6,'1Y':12,ALL:0};
const box = (cls, children, attrs={}) => el('div',{class:'br-'+cls,...attrs},children);
const text = (s,cls='') => el('span',{class:cls},s);
const num = (v,d=1) => Number.isFinite(v) ? rounded(v,d).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
const pct = v => Number.isFinite(v) ? num(v)+'%' : '—';
const signed = (v,d=1) => (rounded(v,d)>0?'+':'')+num(v,d);
const sign = v => rounded(v)>0?'br-up':rounded(v)<0?'br-dn':'';
const button = (name,fn,active) => el('button',{type:'button',onclick:fn,'aria-pressed':active==null?null:String(active)},name);
const dateFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const day = d => dateFmt.format(new Date(d));
function dot(color,label) {
  return el('span',{class:'br-key'},[el('i',{style:{background:'var('+color+')'}}),label]);
}
function choice(labels,current,select) {
  return box('choices',Object.entries(labels).map(([k,v])=>button(v,()=>select(k),k===current)));
}
function save(blob,name) {
  const a = el('a',{href:URL.createObjectURL(blob),download:name});
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function csv(rows,name) {
  const fields = [...new Set(rows.flatMap(r=>Object.keys(r)))];
  const quote = v=>'"'+String(v??'').replaceAll('"','""')+'"';
  const body = [fields,...rows.map(r=>fields.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n');
  save(new Blob(['\uFEFF',body],{type:'text/csv;charset=utf-8'}),name+'.csv');
}
function stamp(data) {
  return {status:data.status,formula:data.formula_version,stocks_as_of:data.stocks_as_of,set_index_as_of:data.set_index_as_of};
}
function fromDate(last,range) {
  if (!RANGE[range]) return '';
  const t=new Date(last), d=t.getUTCDate();
  t.setUTCDate(1);
  t.setUTCMonth(t.getUTCMonth()-RANGE[range]);
  const end=new Date(t); end.setUTCMonth(end.getUTCMonth()+1,0);
  t.setUTCDate(Math.min(d,end.getUTCDate()));
  return t.toISOString().slice(0,10);
}

function explanation(data) {
  const s=data.quality.scanner_sma200, b=data.markets.SET.summary;
  const c=s?.den?' ('+s.gt+'/'+s.den+' ตัว)':'';
  return box('definition',[
    el('b',{},'ทำไม SMA200 สองค่าต่างกัน? '),
    'Regime ใช้ SET เทียบ SMA200 ร่วมกับสัดส่วนหุ้นที่ผ่านการคัดกรองของ Scanner เดิม'+c+
    ' ส่วน Breadth ของ SET ใช้สมาชิกและประวัติราคาที่ผ่านเกณฑ์ของแต่ละเส้น ('+b.gt200+'/'+b.den200+' ตัว) จึงมีตัวหารต่างกัน'
  ]);
}

function cdcPanel(data,market,range) {
  const rows=data.markets[market].series;
  const start=rows.findIndex(r=>r.date>=fromDate(data.stocks_as_of,range));
  const {counts,active,total}=matrix(rows,data.index,start);
  const cellAt=i=>el('td',{class:active===i?'br-current':'','aria-current':active===i?'true':null},[
    el('strong',{},total?pct(100*counts[i]/total):'—'),
    text(counts[i]+' วัน'),active===i?el('b',{},'ล่าสุด'):null
  ]);
  const head=data.index.at(-1).set_cdc;
  return box('matrix',[
    box('line',[el('h3',{},'SET CDC × '+NAMES[market]),text(range+' · '+total+' วัน')]),
    box('small','หุ้นเหนือ SMA50 ล่าสุด '+pct(rows.at(-1).pct50)+' · SET CDC '+(head?'เขียว':'ไม่เขียว')),
    el('table',{'aria-label':'สถานะ SET CDC และสัดส่วนหุ้นเหนือ SMA50 ของ '+NAMES[market]},[
      el('thead',{},el('tr',{},['SET CDC','≤ 50%','> 50%'].map(t=>el('th',{scope:'col'},t)))),
      el('tbody',{},[0,2].map(i=>el('tr',{},[
        el('th',{scope:'row'},dot(i===0?'--up':'--dn',i===0?'เขียว':'ไม่เขียว')),cellAt(i),cellAt(i+1)
      ])))
    ]),
    box('small','ร้อยละของวันในช่วงที่เลือก แถบสีเน้นช่องของวันล่าสุด')
  ]);
}

function summarize(data,groups) {
  const green=data.index.at(-1).set_cdc;
  const parts=groups.map(k=>{
    const r=data.markets[k].summary;
    return NAMES[k]+' เหนือ SMA200 '+pct(r.pct200)+' ('+signed(r.delta5_200)+
      ' จุดเปอร์เซ็นต์ใน 5 วัน) · เหนือ SMA50 '+pct(r.pct50)+' ('+signed(r.delta5_50)+
      ' จุดเปอร์เซ็นต์ใน 5 วัน) · NH/NL '+r.nh+'/'+r.nl+' · McClellan '+signed(r.mc)+
      (k==='Liquid150'?' · Trend Template '+r.trend+'/'+r.n:'');
  });
  return day(data.stocks_as_of)+' ทางการ · SET CDC '+(green?'เขียว':'ไม่เขียว')+' · '+parts.join(' | ');
}

function summaryBox(data,groups) {
  const s=summarize(data,groups);
  const info=text('','br-small');
  info.setAttribute('role','status');
  const field=el('textarea',{readonly:true,hidden:true,rows:3,'aria-label':'ข้อความสรุปสำหรับคัดลอก'});
  field.value=s;
  async function copy() {
    try {
      await navigator.clipboard.writeText(s);
      field.hidden=true;info.textContent='คัดลอกแล้ว';
    } catch {
      field.hidden=false;field.focus();field.select();
      info.textContent='เลือกข้อความไว้แล้ว กดคัดลอกบนอุปกรณ์';
    }
  }
  return box('copy',[button('คัดลอกสรุปไทย',copy),info,field]);
}

function percentileCard(stats,n) {
  const r=stats.ranks[n];
  const label=Number.isFinite(r.pct)?'P'+num(r.pct):'—';
  return box('rank',[text('เปอร์เซ็นไทล์'),el('b',{},label)],
    {title:r.le+' จาก '+r.count+' วัน มีค่าไม่เกินวันนี้'});
}

function projection(a,n) {
  const item=a.rolloff?.[n];
  if(!item)return '';
  const when=item.sessions>20
    ? new Intl.DateTimeFormat('th-TH-u-ca-gregory',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(item.estimate))
    : day(item.estimate);
  return ' · คาดพ้นช่วงใน '+item.sessions+' วันทำการ (ราว '+when+')';
}

function warnings(data,groups) {
  const notes=[], q=data.quality;
  const issues=q.alerts.filter(a=>groups.includes(a.market)).sort((a,b)=>b.date.localeCompare(a.date));
  const list=[];
  for(const a of issues) {
    const impact=W.filter(n=>a.affected[n].length).map(n=>'SMA'+n+' ลด '+a.affected[n].length+' ตัว'+projection(a,n));
    const msg=NAMES[a.market]+' · '+day(a.date)+' ขาด '+a.missing_count+' แถว · มีมูลค่าตลาดเป็นบวก '+
      a.positive_cap+' จาก '+a.rows+' แถว (มัธยฐาน 20 วัน '+num(a.median20,0)+' แถว)';
    if (impact.length) notes.push(box('notice',[el('strong',{},msg),box('small',impact.join('  /  '))]));
    list.push(el('li',{},[el('b',{},msg),box('small',[
      (impact.length?impact.join(' · '):'ไม่มีผลแยกเดี่ยวต่อตัวหารล่าสุด')+' · ตรวจทศนิยม Low '+a.precision+' แถว',
      a.missing.length?' · แถวที่ขาด '+a.missing.join(', '):'',
      ...W.filter(n=>a.affected[n].length).map(n=>box('small','ยังมีผลต่อ SMA'+n+' ณ '+day(data.stocks_as_of)+' · '+a.affected[n].join(', ')))
    ])]));
  }
  const ipo=q.unregistered.filter(r=>groups.includes(r.market)||!r.market);
  const rev=q.revisions.filter(r=>groups.includes(r.market));
  const more=el('details',{},[
    el('summary',{},'ตรวจคุณภาพข้อมูล · '+issues.length+' รายการ · รอทะเบียน '+ipo.length+' · ปรับย้อนหลัง '+rev.length),
    box('small','ตรวจหาแถวหายจากหุ้นที่เคยซื้อขายใน 20 วันก่อนหน้า สำหรับ Liquid 150 ใช้รายชื่อวันก่อนตรวจแถวหาย แล้วประเมินผลต่อสมาชิกล่าสุดทีละวันเกิดเหตุ'),
    ...ipo.map(r=>box('small',[el('b',{},r.symbol+' · '),
      r.status==='metadata_candidate'?'สมาชิกชั่วคราว วันที่ '+r.sessions+' จาก '+r.deadline+' · ต้องยืนยันประเภทก่อนเข้า SMA20':'พักการนับจนกว่าจะยืนยันทะเบียน'])),
    ...rev.map(r=>box('small',r.market+' · '+day(r.date)+' · '+r.metric+' '+signed(r.delta_pp)+' จุดเปอร์เซ็นต์')),
    el('ul',{},list),
    box('small','หมวดตามทะเบียนปัจจุบัน · ปฏิทินภายนอกตรวจถึง '+day(q.calendar.external_through)+' · '+data.formula_version)
  ]);
  return box(notes.length?'warning':'history',[
    ...notes.slice(0,3),
    ...ipo.filter(i=>i.status==='metadata_candidate').map(i=>text(i.symbol+' · สมาชิกชั่วคราว รอยืนยันทะเบียน','br-ipo')),more
  ]);
}

function cards(r,market,stats) {
  const counts=[['ขึ้น','advance','--up'],['ลง','decline','--dn'],['คงเดิม','flat','--muted']];
  const other=r.n-r.advance-r.decline-r.flat;
  return box('overview',[
    box('line',[el('strong',{},NAMES[market]+' · '+r.n+' ตัว'),text('ณ '+day(r.date)),
      r.trend==null?null:text('ผ่านเกณฑ์ Trend '+r.trend+' ตัว')]),
    box('kpis',W.map((n,i)=>box('kpi',[
      dot(COLORS[i],'เหนือ SMA'+n),
      box('stat',[el('strong',{},pct(r['pct'+n])),text(r['gt'+n]+'/'+r['den'+n])]),
      box('meter',el('i',{style:{width:(r['pct'+n]||0)+'%',background:'var('+COLORS[i]+')'}})),
      box('changes',[text('5 วัน '+signed(r['delta5_'+n]),sign(r['delta5_'+n])),
        text('20 วัน '+signed(r['delta20_'+n]),sign(r['delta20_'+n]))]),
      percentileCard(stats,n)
    ]))),
    box('small','เปอร์เซ็นไทล์ย้อนหลังสูงสุด 3 ปี · '+day(stats.first)+' – '+day(stats.last)+' · P คือร้อยละของวันที่ค่าไม่เกินวันนี้'),
    box('flow',[
      box('part',[
        box('line',[el('b',{},'ขึ้น–ลงสุทธิ'),el('b',{class:sign(r.net)},signed(r.net,0)),text('เฉลี่ย 20 วัน '+signed(r.ad_slope20)),text('RANA '+signed(r.rana,0))]),
        box('meter',[...counts.map(([,key,color])=>el('i',{style:{width:(100*r[key]/r.n)+'%',background:'var('+color+')'}}))]),
        box('line',[...counts.map(([label,key,color])=>dot(color,label+' '+r[key])),text('อื่น ๆ '+other)]),
        el('details',{},[el('summary',{},'แยกสถานะที่เหลือ'),text('ไม่ซื้อขาย '+r.no_trade+' · ข้อมูลขาด '+r.missing+' · ปรับสิทธิ '+r.corporate_action+' · กลับมาซื้อขาย '+r.resumed+' · วันแรก '+r.first+' · รอยืนยัน '+r.pending)])
      ]),
      box('part',[
        box('line',[el('b',{},'52 สัปดาห์ · '+r.den252+' ตัว'),text('สุทธิ 10 วัน '+signed(r.net10,0),sign(r.net10))]),
        box('line',[dot('--up','สูงใหม่ '+r.nh),text('แตะเดิม '+r.touch_high),dot('--dn','ต่ำใหม่ '+r.nl),text('แตะเดิม '+r.touch_low)]),
        box('small','ปิดใกล้จุดสูงสุดภายใน 5% จำนวน '+r.near5+' ตัว · ภายใน 10% จำนวน '+r.near10+' ตัว')
      ])
    ])
  ]);
}

// All tracks use the same x axis. The displayed period never resets cumulative values.
function series(data,market,start) {
  let total=0;
  return data.markets[market].series.map((r,i)=>{
    if(Number.isFinite(r.mc)) total+=r.mc;
    return {...r,set_close:data.index[i].close,set_cdc:data.index[i].set_cdc,
      cdc_cell:cell(data.index[i].set_cdc,r.pct50),liquid_trend:data.markets.Liquid150.series[i].trend,
      summation:r.mc==null?null:total};
  }).slice(start);
}
function charts(data,groups,range,session) {
  const start=data.index.findIndex(x=>x.date>=fromDate(data.stocks_as_of,range));
  const sets=groups.map(k=>series(data,k,start));
  const rows=sets[0], last=rows.length-1;
  const compare=groups.length>1;
  const caption=el('b',{},day(rows[last].date));
  const inputs=el('input',{type:'range',min:0,max:last,value:last,'aria-label':'เลือกวันร่วมทุกกราฟ'});
  const canvas=el('canvas',{'aria-label':'กราฟตลาดตามวันซื้อขาย',role:'img'});
  const status=text('','br-small');
  const stack=box('chart',canvas);
  const hint='Equal Weight เฉลี่ยหุ้นที่ขึ้น ลง หรือคงเดิมด้วยน้ำหนักเท่ากันทุกวัน จำกัดผลตอบแทนรายตัวที่ ±15% ก่อนเฉลี่ยและทบต้น ใช้ดูการกระจายของตลาด ไม่ใช่ดัชนีที่ลงทุนได้จริง';
  let selected=last, width=0, frame=0;
  const defs=[
    ['SET Index', [['set_close','SET','--ink']],2],
    ['เหนือ SMA (%)',W.map((n,i)=>['pct'+n,String(n),COLORS[i]]),1,[0,100]],
    ['A/D สะสม',[['ad_line','A/D','--q-improving']],0],
    ['McClellan',[['mc','MC','--up']],1,null,true],
    ['Summation',[['summation','รวม','--q-improving']],0],
    ['52W • จุดใหม่',[['nh','สูง','--up'],['nl','ต่ำ','--dn']],0,null,true],
    ['NH − NL • 10 วัน',[['net10','สุทธิ','--vino']],0,null,true],
    ['Equal Weight',[['ew_index','EW','--q-improving']],2],
  ];
  if(groups.includes('Liquid150')) defs.splice(2,0,['Trend Template',[['liquid_trend','Liquid 150','--q-weakening']],0,null,true]);
  const controls=box('line',[]);
  if(compare) {
    defs[1][0]='เหนือ SMA'+session.window+' (%)';
    defs[1][1]=[['pct'+session.window,'SMA','--up']];
    if(session.ad==='rana_line') defs[3]=['RANA สะสม',[['rana_line','RANA','--q-improving']],0];
    defs[6]=['52W • สุทธิวันนี้',[['daily_nh','สุทธิ','--up']],0,null,true];
    sets.forEach(a=>a.forEach(r=>r.daily_nh=r.nh-r.nl));
    function change(key,value) {
      session[key]=value;
      session.dispose();
      const previous=stack.parentNode;
      const updated=charts(data,groups,range,session);
      previous.replaceWith(updated);
      updated.querySelector('input').value=selected;
      updated.querySelector('input').dispatchEvent(new Event('input'));
    }
    controls.append(choice(Object.fromEntries(W.map(n=>[String(n),'SMA'+n])),session.window,k=>change('window',k)),
      choice({rana_line:'RANA สะสม',ad_line:'A/D สะสม'},session.ad,k=>change('ad',k)));
  }
  const tracks=defs.map(([title,lines,digits,scale,zero],i)=>{
    const plots=lines.map(([key,name,color])=>({name,color,values:rows.map(r=>r[key])}));
    if(compare && i>0 && lines[0][0]!=='liquid_trend') {
      plots[0].name='SET';
      plots[0].color='--q-improving';
      plots.push({name:'Liquid 150',color:'--vino',values:sets[1].map(r=>r[lines[0][0]])});
    }
    const values=plots.flatMap(p=>p.values).filter(Number.isFinite);
    let [lo,hi]=scale||[Math.min(...values),Math.max(...values)];
    if(!values.length) {lo=0;hi=1;}
    if(zero) {lo=Math.min(0,lo);hi=Math.max(0,hi);}
    if(lo===hi) {lo-=1;hi+=1;}
    return {title,plots,digits,lo,hi,zero};
  });
  function paint() {
    const w=Math.floor(stack.clientWidth);
    if(!w || !canvas.isConnected) return;
    width=w;
    const narrow=w<580, trackH=narrow?146:136;
    const h=tracks.length*trackH+38;
    const dpr=Math.max(1.5,Math.min(2,window.devicePixelRatio||1));
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      canvas.style.height=h+'px';
    }
    const c=canvas.getContext('2d');
    c.setTransform(dpr,0,0,dpr,0,0);
    const styles=getComputedStyle(canvas);
    const color=k=>styles.getPropertyValue(k).trim();
    const font=styles.getPropertyValue('--sans');
    function label(str,x,y,k='--ink',align='left',size=12,bold=false) {
      c.font=(bold?'600 ':'400 ')+size+'px '+font;
      c.fillStyle=color(k);c.textAlign=align;
      c.fillText(str,x,y);
      return c.measureText(str).width;
    }
    function line(x1,y1,x2,y2,k) {
      c.strokeStyle=color(k);c.lineWidth=1;
      c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
    }
    c.fillStyle=color('--bg');c.fillRect(0,0,w,h);
    const left=9,right=w-61;
    const x=i=>left+(right-left)*i/Math.max(1,last);
    label(day(rows[selected].date),left,18,'--ink-strong','left',13,true);
    label(groups.map(k=>NAMES[k]).join(' / ')+' · '+range,right+50,18,'--muted','right',12);
    tracks.forEach(({title,plots,digits,lo,hi,zero},t)=>{
      const y0=t*trackH+30, top=y0+(narrow?47:31), bottom=y0+trackH-(t===0?31:19);
      const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
      line(0,y0,w,y0,'--line');
      label(title,left,y0+17,'--ink-strong','left',13,true);
      let cursor=narrow?left:Math.min(195,w*.32);
      for(const p of plots) {
        const val=num(p.values[selected],digits);
        cursor+=label(p.name+' '+val,cursor,y0+(narrow?36:17),p.color,'left',narrow?11:12,true)+(narrow?11:21);
      }
      for(const v of [lo,(lo+hi)/2,hi]) {
        line(left,y(v),right,y(v),'--line');
        label(num(v,hi-lo<5?1:0),w-6,y(v)+4,'--muted','right',10);
      }
      if(zero && lo<0 && hi>0) line(left,y(0),right,y(0),'--line-strong');
      if(t===0) {
        rows.forEach((r,i)=>{
          c.fillStyle=color(r.set_cdc?'--up':'--dn');
          const a=i===0?left:x(i-.5), b=i===last?right:x(i+.5);
          c.fillRect(a,bottom+3,Math.max(.6,b-a+.2),7);
        });
        const green=rows[selected].set_cdc;
        label(green?'CDC เขียว':'ไม่เขียว',w-6,bottom+19,green?'--up':'--dn','right',10,true);
      }
      const ticks=narrow?3:6;
      for(let j=0;j<ticks;j++){
        const i=Math.round(last*j/(ticks-1));
        line(x(i),top,x(i),bottom,'--line');
        label(day(rows[i].date),x(i),bottom+(t===0?25:13),'--muted',j===0?'left':j===ticks-1?'right':'center',10);
      }
      line(x(selected),top,x(selected),bottom,'--ink');
      for(const p of plots){
        c.strokeStyle=color(p.color);c.lineWidth=1.65;
        c.beginPath();let open=false;
        p.values.forEach((v,i)=>{
          if(!Number.isFinite(v)){open=false;return;}
          if(open)c.lineTo(x(i),y(v));else c.moveTo(x(i),y(v));
          open=true;
        });
        c.stroke();
        if(Number.isFinite(p.values[selected])){
          c.fillStyle=color(p.color);c.beginPath();c.arc(x(selected),y(p.values[selected]),3,0,Math.PI*2);c.fill();
        }
      }
    });
  }
  function refresh(){
    cancelAnimationFrame(frame);frame=requestAnimationFrame(paint);
  }
  function select(i){
    selected=Math.max(0,Math.min(last,i));inputs.value=selected;
    caption.textContent=day(rows[selected].date);
    inputs.setAttribute('aria-valuetext',caption.textContent);
    refresh();
  }
  function move(e){
    const rect=canvas.getBoundingClientRect();
    if(width>80)select(Math.round(last*(e.clientX-rect.left-9)/(width-70)));
  }
  canvas.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)move(e);};
  canvas.onpointerdown=move;
  inputs.oninput=()=>select(Number(inputs.value));
  const resize=new ResizeObserver(refresh);
  resize.observe(stack);
  const topbar=document.querySelector('.topbar');
  const pin=new ResizeObserver(()=>{
    if(stack.isConnected) stack.parentNode.style.setProperty('--br-pin',topbar.offsetHeight+'px');
  });
  if(topbar)pin.observe(topbar);
  const theme=new MutationObserver(refresh);
  theme.observe(document.documentElement,{attributeFilter:['data-theme']});
  session.dispose=()=>{resize.disconnect();pin.disconnect();theme.disconnect();cancelAnimationFrame(frame);};
  document.fonts.ready.then(refresh);
  const filename='breadth-'+groups.join('-')+'-'+range+'-'+data.stocks_as_of;
  function exportCsv(){
    const out=sets.flatMap((list,i)=>list.map(r=>({...stamp(data),market:groups[i],...r})));
    csv(out,filename);
  }
  async function png(copy){
    paint();
    // Initiate the clipboard write during the tap, before PNG encoding finishes.
    const image=new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    status.textContent='';
    if(copy && navigator.clipboard?.write && typeof ClipboardItem!=='undefined'){
      try {
        await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
        status.textContent='คัดลอกรูปแล้ว';
        return;
      } catch { /* Offer the same PNG for download if access was denied. */ }
    }
    const blob=await image;
    if(!blob){status.textContent='สร้างรูปไม่ได้';return;}
    save(blob,filename+'.png');
    if(copy)status.textContent='คัดลอกไม่ได้ จึงส่งไฟล์ PNG ให้ดาวน์โหลด';
  }
  return box('panel',[
    box('line',[el('h3',{},'แนวโน้มรายวัน'),text(rows.length+' วันทำการ'),text(day(rows[0].date)+' – '+day(rows[last].date)),
      box('actions',[button('CSV รายวัน',exportCsv),button('บันทึก PNG',()=>png(false)),button('คัดลอกรูป',()=>png(true))]),status]),
    compare?controls:null,box('small',hint),
    box('scrub',[caption,inputs,button('ล่าสุด',()=>select(last))]),stack
  ]);
}

function breakdown(data,group) {
  const holder=box('panel',[]);
  let kind='industries', order='delta_pp5', asc=false;
  const redraw=()=>{
    const rows=data.markets[group][kind].filter(r=>r.n>0);
    const canRank=r=>r.rankable && (!order.startsWith('pct')||r['den'+order.slice(3)]>=10);
    rows.sort((a,b)=>{
      if(order==='name')return (asc?1:-1)*a.name.localeCompare(b.name);
      if(canRank(a)!==canRank(b))return canRank(a)?-1:1;
      if(!canRank(a))return a.name.localeCompare(b.name);
      return (asc?1:-1)*(a[order]-b[order]) || a.name.localeCompare(b.name);
    });
    function head(k,title){
      return el('th',{'aria-sort':k===order?(asc?'ascending':'descending'):'none'},
        button(title+(k===order?(asc?' ↑':' ↓'):''),()=>{
          asc=order===k?!asc:k==='name';order=k;redraw();
        }));
    }
    const table=el('table',{},[
      el('thead',{},el('tr',{},[head('name',kind==='industries'?'อุตสาหกรรม':'หมวด'),head('n','สมาชิก'),
        ...W.map(n=>head('pct'+n,'SMA'+n)),head('delta_pp5','Δ 5 วัน'),head('delta_count5','Δ จำนวน')])),
      el('tbody',{},rows.map(r=>el('tr',{class:r.rankable?'':'br-minor'},[
        el('td',{},[el('b',{},r.name),r.industry?box('small',r.industry):null,!canRank(r)?box('small','งดจัดอันดับ'):null]),
        el('td',{},r.n),...W.map((n,i)=>el('td',{},[
          box('cell',[el('b',{},pct(r['pct'+n])),text(r['gt'+n]+'/'+r['den'+n])]),
          box('meter',el('i',{style:{background:'var('+COLORS[i]+')',width:(r['pct'+n]||0)+'%'}}))
        ])),
        el('td',{},[el('b',{class:sign(r.delta_pp5)},signed(r.delta_pp5)),box('small','เดิม '+r.prev_gt50+'/'+r.prev_den50)]),
        el('td',{class:sign(r.delta_count5)},signed(r.delta_count5,0))
      ])))
    ]);
    // Put the ranked measure and its change together, also on narrow screens.
    for(const row of table.rows) {
      const cells=Array.from(row.cells);
      row.replaceChildren(...[0,3,6,7,1,2,4,5].map(i=>cells[i]));
    }
    holder.replaceChildren(box('line',[
      el('h3',{},NAMES[group]+' · การกระจายรายกลุ่ม'),
      choice({industries:'อุตสาหกรรม',sectors:'หมวดธุรกิจ'},kind,k=>{kind=k;redraw();}),
      button('CSV ตาราง',()=>csv(rows.map(r=>({...stamp(data),market:group,level:kind,...r})),
            group+'-'+kind+'-'+data.stocks_as_of))
    ]),box('small','เรียงได้ '+rows.filter(canRank).length+' จาก '+rows.length+' กลุ่มที่มีสมาชิก · Δ เทียบ SMA50 กับ 5 วันก่อนเป็นจุดเปอร์เซ็นต์และจำนวนหุ้น · จัดอันดับเมื่อตัวหารทั้งสองวัน ≥ 10 และตัวหารของเส้นที่เลือก ≥ 10'),
      box('line',W.map((n,i)=>dot(COLORS[i],'SMA'+n))),
      box('scroll',table,{tabindex:0,'aria-label':'เลื่อนดูทุกคอลัมน์'}));
  };
  redraw();
  return holder;
}

function guide() {
  return el('details',{class:'br-panel'},[
    el('summary',{},'สูตร วิธีอ่าน และขอบเขตข้อมูล'),
    ...[
      'SET CDC เขียวเมื่อ SET ปิดเหนือ EMA12 และ EMA12 อยู่เหนือ EMA26 ที่เหลือจัดเป็นไม่เขียว ไม่ได้หมายถึงสัญญาณขาย ช่องในตารางใช้สัดส่วนเหนือ SMA50 แบ่งที่มากกว่า 50% ค่าพอดีครึ่งหนึ่งอยู่ฝั่ง ≤ 50%',
      'Trend Template ใช้เกณฑ์แนวโน้มเดียวกับ Leaders+ นับเฉพาะหุ้นใน Liquid 150 ของแท็บ Breadth ตามรายชื่อ Strategies ในวันนั้น รายชื่อหุ้นที่ใช้ในงานวิจัย VCP อาจต่างกัน',
      'ต้องผ่านครบ 4 ข้อ โดยใช้ราคาปรับสิทธิ ① ราคาปิด > SMA50 > SMA150 > SMA200 ② SMA200 วันนี้สูงกว่าเมื่อ 20 วันทำการก่อน ③ ราคาปิดอย่างน้อย 75% ของจุดสูงสุด ④ ราคาปิดอย่างน้อย 130% ของจุดต่ำสุด',
      'จุดสูงสุดและต่ำสุดของ Trend Template ใช้ High และ Low ระหว่างวันย้อนหลัง 252 วันทำการรวมวันวัด ต้องมีข้อมูลอย่างน้อย 200 วัน ส่วน SMA50/150/200 ใช้ราคาปิดอย่างน้อย 45/135/180 วันตามลำดับ และเทียบค่าก่อนปัดเพื่อแสดงผล',
      'เปอร์เซ็นไทล์แต่ละเส้นใช้วันมีข้อมูลเท่านั้น รวมวันนี้และวันที่ค่าเท่ากัน ไม่เปลี่ยนตามช่วงกราฟ วันที่คาดว่าข้อมูลขาดจะพ้นช่วงคำนวณอิงวันทำการและวันหยุดที่มีในระบบ อาจเปลี่ยนเมื่อวันหยุดเพิ่มเติมหรือฐานได้รับการแก้ไข',
      'SET และ mai ใช้หุ้นสามัญ รายชื่อ Liquid 150 ใช้อันดับสภาพคล่องของ Strategies ตามวันจริง กลุ่มนี้รวมได้ทั้งสองตลาด ชื่อหมวดใช้ทะเบียนปัจจุบัน',
      'เหนือ SMA นับราคาปรับสิทธิสูงกว่าค่าเฉลี่ยจริง เศษคือจำนวนผ่าน ส่วนคือจำนวนที่คำนวณได้ เปลี่ยนแปลง 5 และ 20 วันเป็นจุดเปอร์เซ็นต์',
      'เมื่อไม่มีการซื้อขาย ใช้ราคาปิดเดิมต่อได้ไม่เกิน 4 วันทำการสำหรับการเป็นสมาชิก แถวขาดในหน้าต่าง 20/50/100/200/252 ยอมได้ 0/0/1/2/2 วัน',
      'จุดสูงหรือต่ำใหม่ต้องเกิน High หรือต่ำกว่า Low ใน 251 วันก่อนหน้า แยกแตะเดิมออก NH − NL รวมส่วนต่างเฉพาะจุดใหม่ 10 วัน',
      'A/D สะสมจำนวนขึ้นลบลง RANA = 1,000 × (ขึ้น − ลง) ÷ (ขึ้น + ลง) เว้นวันที่ตัวหารเป็นศูนย์ โหมดเทียบใช้ RANA สะสมเพื่อลดผลจากจำนวนสมาชิกต่างกัน',
      'McClellan ใช้ EMA19 ลบ EMA39 ของ RANA อุ่นค่าตั้งแต่ พ.ย. 2022 ส่วน Summation สะสม McClellan จากฐานศูนย์ก่อนวันแรกของชุดปี 2024 การย่อช่วงกราฟไม่เปลี่ยนฐาน',
      'Equal Weight เริ่มฐาน 100 ก่อนวันแรกปี 2024 ไม่รวมวันปรับสิทธิ วันแรก และวันกลับมาซื้อขายที่จัดแยก จึงต่างจาก SET Index ที่ถ่วงด้วยมูลค่าตลาด',
      'ใช้เพื่ออ่านการมีส่วนร่วมของหุ้นในตลาด กฎ Scanner และ SET CDC ของ Strategies ยังแยกจากกัน'
    ].map(s=>el('p',{},s))
  ]);
}

export async function render(container,ctx) {
  const root=box('root',[]);
  container.replaceChildren(root);
  let data;
  try {
    data=await ctx.loadJson('breadth.json',true);
    if(data?.status!=='official'||data.schema_version!==2||data.stocks_as_of!==ctx.meta.asof_date||
       data.set_index_as_of!==data.stocks_as_of||data.index.at(-1)?.date!==data.stocks_as_of||
       !['SET','mai','Liquid150'].every(k=>data.markets[k].summary.date===data.stocks_as_of &&
       data.markets[k].series.length===data.index.length)||
       data.index.some(r=>typeof r.set_cdc!=='boolean')||data.quality.alerts.some(a=>!a.market||!a.affected)) throw new Error('incompatible');
  } catch {
    root.replaceChildren(box('warning',['ข้อมูล Breadth ทางการยังไม่พร้อมหรือวันไม่ตรงกับเว็บ ',
      button('ลองอีกครั้ง',()=>render(container,ctx)),el('a',{href:'#market'},' กลับไป Market')]));
    return;
  }
  if(!root.isConnected)return;
  let group='SET', range='1Y';
  try {const saved=localStorage.getItem('scanner.breadth.range');if(Object.hasOwn(RANGE,saved))range=saved;} catch {}
  const session={window:'50',ad:'rana_line'};
  const detach=new MutationObserver(()=>{
    if(!root.isConnected){session.dispose?.();detach.disconnect();}
  });
  detach.observe(container,{childList:true});
  function draw() {
    session.dispose?.();
    const groups=group==='compare'?['SET','Liquid150']:[group];
    const controls=box('toolbar',[
      box('line',[el('h2',{},'Market Breadth'),text('ทางการ','br-official'),
        text('ราคาหุ้น '+day(data.stocks_as_of)+' · SET '+day(data.set_index_as_of))]),
      box('line',[choice(NAMES,group,k=>{group=k;draw();}),
        choice(Object.fromEntries(Object.keys(RANGE).map(k=>[k,k])),range,k=>{
          range=k;try{localStorage.setItem('scanner.breadth.range',k);}catch {}draw();
        })])
    ]);
    root.replaceChildren(controls,
      box('line',[summaryBox(data,groups),text('สรุปจากข้อมูลทางการล่าสุด','br-small')]),
      explanation(data),warnings(data,groups),
      box('small','สัดส่วนหุ้นเหนือเส้นเฉลี่ย · การเปลี่ยนแปลง 5 และ 20 วันเป็นจุดเปอร์เซ็นต์'),
      ...groups.map(k=>cards(data.markets[k].summary,k,percentiles(data.markets[k].series))),
      box('matrices',groups.map(k=>cdcPanel(data,k,range))),
      box('small','SET CDC เขียวเมื่อ SET > EMA12 > EMA26 · ไม่เขียวรวมทุกกรณีที่เหลือ · ตารางแสดงความถี่ของสถานะตามสัดส่วนหุ้นเหนือ SMA50 เท่านั้น ยังไม่ได้ทดสอบผลตอบแทนภายหลังและไม่ใช่สัญญาณซื้อขาย'),
      guide(),charts(data,groups,range,session),
      ...groups.map(k=>breakdown(data,k)));
  }
  draw();
}
