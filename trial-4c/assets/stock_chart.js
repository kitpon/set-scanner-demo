import { el, fmtNum } from './components.js';

const periods = [10,25,50,200];
const shades = ['--star','--q-improving','--vino','--ink'];
const num = (v, n=2) => v==null ? '—' : fmtNum(v,n);
const shortDate = d => d.slice(8)+'/'+d.slice(5,7)+'/'+d.slice(2,4);
function groupKey(day, unit) {
  if (unit==='M') return day.slice(0,7);
  const d = new Date(day+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}
export function aggregate(rows, unit) {
  if (unit==='D') return rows;
  let key, current;
  const data=[];
  for (const bar of rows) {
    const k = groupKey(bar[0],unit);
    if (key!==k) {
      key=k;
      current=bar.slice(0,7);
      data.push(current);
    } else {
      current[0]=bar[0];
      current[2]=Math.max(current[2],bar[2]);
      current[3]=Math.min(current[3],bar[3]);
      current[4]=bar[4];
      current[5]+=bar[5];
      current[6]=bar[6]==null || current[6]==null ? null : current[6]+bar[6];
    }
  }
  return data.slice(1); // first period may have been truncated by the warmup boundary
}

export function mountChart(body,drawer,tk,meta,load) {
  let closed=false, resize, theme;
  const panel=el('section',{class:'stock-chart','aria-label':'กราฟราคา '+tk},'กำลังโหลดกราฟ '+tk+'…');
  body.appendChild(panel);
  async function start() {
    let data;
    for(let attempt=0;attempt<2;attempt++) {
      const index=await load('charts/manifest.json',!!attempt);
      if (closed) return;
      const item=index?.items?.[tk];
      if (!item) { panel.textContent='ยังไม่มีกราฟสำหรับ '+tk; return; }
      if (index.asof!==meta.asof_date || index.version!==1) continue;
      try {
        const file=await load('charts/'+index.build+'/'+item.file,!!attempt);
        if (file?.asof===index.asof && file.build===index.build && file.symbol===tk) { data=file; break; }
      } catch { /* reload the manifest if the static build changed */ }
    }
    if (closed) return;
    if (!data?.bars?.length) throw new Error('No matching build');
    panel.textContent='';
    let unit='D', span=120, offset=0, cursor=null, rows, averages, drag;
    const active=new Set([25,50,'Signal']);
    const control=(label,fn,cls='')=>el('button',{type:'button',class:cls,onClick:fn},label);
    const bar=()=>el('div',{class:'chart-bar'});
    const mode=bar(), buttons=bar(), lines=bar(), nav=bar();
    const heading=el('strong',{},tk+' · ราคาปรับสิทธิ');
    const expand=control('ขยาย ⤢',()=>{
      const wide=drawer.classList.toggle('chart-wide');
      expand.textContent=wide?'ย่อ ↙':'ขยาย ⤢';
      panel.scrollIntoView({block:'nearest'});
    },'chart-expand');
    const subtitle=el('small',{class:'chart-caption'});
    const price=el('div',{class:'chart-prices num'});
    const info=el('div',{class:'chart-info'});
    const canvas=el('canvas',{tabindex:'0','aria-label':'กราฟ '+tk+' ใช้ลูกศรซ้ายขวาเลื่อนอ่านราคา'});
    const scroll=el('input',{type:'range',min:0,step:1,'aria-label':'เลื่อนช่วงกราฟ'});
    const details=el('details',{},el('summary',{},'ตารางราคาช่วงที่แสดง'));
    const table=el('div',{class:'chart-list'});
    details.appendChild(table);
    const dates=el('small',{class:'num'});
    const settings=[];
    function option(holder,label,action,selected,style,dayOnly=false){
      const b=control(label,()=>{action(); render();});
      holder.appendChild(b);
      settings.push(()=>{b.setAttribute('aria-pressed',String(selected()));b.disabled=dayOnly&&unit!=='D';});
      if(style)b.style.borderBottom='3px solid var('+style+')';
    }
    function reset(n=120){span=n;offset=0;cursor=null;}
    function prepare(){
      const all=aggregate(data.bars,unit);
      const sums=[0];
      for(const r of all) sums.push(sums.at(-1)+r[4]);
      averages=periods.map(n=>all.map((r,i)=>i+1>=n?(sums[i+1]-sums[i+1-n])/n:null).slice(-504));
      rows=all.slice(-504);
    }
    for(const [u,label] of [['D','วัน'],['W','สัปดาห์'],['M','เดือน']]){
      option(mode,label,()=>{unit=u;reset();prepare();},()=>unit===u);
    }
    mode.appendChild(expand);
    for(const n of [60,120,252,504]) option(buttons,n+' แท่ง',()=>reset(n),()=>span===n);
    const toggle=k=>active.has(k)?active.delete(k):active.add(k);
    periods.forEach((n,i)=>option(lines,'MA'+n,()=>toggle(n),()=>active.has(n),shades[i]));
    for(const [k,label] of [['CDC','CDC'],['TD','TD 9/13'],['Signal','สัญญาณ'],['NVDR','NVDR']]){
      option(lines,label,()=>toggle(k),()=>active.has(k)&&(unit==='D'||k==='NVDR'),null,k!=='NVDR');
    }
    function zoom(mult){span=Math.max(15,Math.min(504,Math.round(Math.min(rows.length,span)*mult)));cursor=null;render();}
    nav.append(control('−',()=>zoom(1.5)),scroll,control('+',()=>zoom(.67)),control('ล่าสุด',()=>{reset();render();}));
    panel.append(heading,mode,buttons,lines,subtitle,price,canvas,nav,dates,info,details);
    const latest=data.bars.at(-1)[0];
    function visible(){
      const end=rows.length-offset;
      return rows.slice(Math.max(0,end-span),end);
    }
    function tableView(){
      if(!details.open)return;
      const tr=(tag,values)=>el('tr',{},values.map(v=>el(tag,{},v)));
      table.replaceChildren(el('table',{},[
        tr('th',['วันที่','เปิด','สูง','ต่ำ','ปิด','ปริมาณ','NVDR ลบ.']),
        ...visible().reverse().map(r=>tr('td',[shortDate(r[0]),...r.slice(1,5).map(x=>num(x)),num(r[5],0),num(r[6])]))
      ]));
    }
    details.ontoggle=tableView;
    function render(){
      offset=Math.max(0,Math.min(offset,rows.length-span));
      scroll.max=String(Math.max(0,rows.length-span));
      scroll.value=Number(scroll.max)-offset;
      settings.forEach(f=>f());
      subtitle.textContent=(latest===meta.asof_date?'':'ราคาล่าสุดต่างจากวันสแกน · ')+shortDate(latest)+
        (unit==='D'?' · แตะหรือชี้ที่แท่งเพื่อดูราคา':' · แท่งล่าสุดอาจยังไม่จบรอบ · สัญญาณใช้กราฟวัน');
      tableView();draw();
    }
    function draw(){
      const v=visible(), n=v.length, w=canvas.clientWidth,h=canvas.clientHeight;
      if(!n){price.textContent='ข้อมูลยังไม่ครบช่วง';info.textContent='';dates.textContent='';canvas.width=0;return;}
      if(w<60||!h)return;
      const first=rows.length-offset-n, step=(w-54)/n;
      const themeStyle=getComputedStyle(panel),color=k=>themeStyle.getPropertyValue(k).trim();
      const dpr=window.devicePixelRatio||1;
      canvas.width=w*dpr;canvas.height=h*dpr;
      const pen=canvas.getContext('2d');
      pen.scale(dpr,dpr);
      const x=i=>4+(i+.5)*step;
      const line=(a,b,c,d,s)=>{pen.strokeStyle=s;pen.beginPath();pen.moveTo(a,b);pen.lineTo(c,d);pen.stroke();};
      const ma=averages.map(arr=>arr.slice(first,first+n));
      const levels=ma.flatMap((s,i)=>active.has(periods[i])?s.filter(z=>z!=null):[]);
      const max=Math.max(...v.map(b=>b[2]),...levels),min=Math.min(...v.map(b=>b[3]),...levels);
      const y=p=>24+(max-p)*(h-130)/(max-min||1);
      const up=color('--up'),dn=color('--dn'),ink=color('--ink'),muted=color('--muted'),bg=color('--line');
      const isDay=unit==='D',flow=active.has('NVDR');
      const maxVol=Math.max(1,...v.map(b=>Math.abs(b[flow?6:5]||0)));
      const base=h-(flow?53:22);
      pen.font='11px Segoe UI, sans-serif';pen.fillStyle=muted;
      for(let k=0;k<5;k++){
        const p=min+(max-min)*k/4;
        line(2,y(p),w-49,y(p),bg);pen.fillText(p.toFixed(2),w-46,y(p)+4);
      }
      line(2,base,w-49,base,bg);
      pen.fillText(flow?'NVDR':'VOL',w-46,base);
      const width=Math.max(.75,step*.67);
      let lastLabel=-100;
      for(let i=0;i<n;i++){
        const [date,o,high,low,c,vol,net,t9,t13,zone]=v[i];
        const col=isDay&&active.has('CDC')?(zone>0?up:zone<0?dn:muted):c>=o?up:dn;
        const point=x(i);
        line(point,y(low),point,y(high),col);
        pen.fillStyle=col;pen.fillRect(point-width/2,Math.min(y(o),y(c)),width,Math.max(1,Math.abs(y(c)-y(o))));
        pen.globalAlpha=.58;
        pen.fillStyle=flow?(net>=0?up:dn):col;
        pen.fillRect(point-width/2,base,width,-(flow?(net||0)*29:vol*52)/maxVol);pen.globalAlpha=1;
        if(!isDay)continue;
        const s=data.signals[date];
        if(active.has('Signal')&&s){
          for(const [j,key] of [[1,'--q-improving'],[2,'--star']]){
            if(s[j]!=null&&s[j]<=max&&s[j]>=min)line(point-step/2,y(s[j]),point+step/2,y(s[j]),color(key));
          }
        }
        const mark=active.has('TD')&&(t13||t9)?String(Math.abs(t13||t9)):
          active.has('Signal')?(data.trades?.[date] || (s?.[3]?'V':s?.[4]?'+':data.history[date])):null;
        if(mark&&point-lastLabel>13){pen.fillStyle=ink;pen.fillText(mark,point-4,y(high)-6);lastLabel=point;}
      }
      ma.forEach((s,k)=>{
        if(!active.has(periods[k]))return;
        const col=color(shades[k]);pen.lineWidth=1.35;
        for(let i=1;i<n;i++)if(s[i-1]!=null&&s[i]!=null)line(x(i-1),y(s[i-1]),x(i),y(s[i]),col);
        pen.lineWidth=1;
      });
      const idx=cursor==null?n-1:Math.max(0,Math.min(n-1,cursor));
      const [d,o,high,low,c,vol,nv,t9,t13,z,dist]=v[idx];
      pen.setLineDash([3,3]);line(x(idx),8,x(idx),h-15,ink);
      const signal=data.signals[d];
      price.textContent=shortDate(d)+'  O '+num(o)+'  H '+num(high)+'  L '+num(low)+'  C '+num(c)+'  ·  Vol '+num(vol,0);
      const tags=periods.map((k,i)=>active.has(k)?'MA'+k+' '+num(ma[i][idx]):null);
      if(flow)tags.push('NVDR '+num(nv)+' ลบ.');
      if(isDay){
        tags.push('High252 '+num(dist)+'%');
        if(signal) tags.push('RS63 '+num(signal[0],1));
        if(active.has('CDC'))tags.push('CDC '+(z>0?'เขียว':z<0?'แดง':'กลาง'));
        if(active.has('TD')&&(t13||t9))tags.push('TD '+((t13||t9)>0?'Buy ':'Sell ')+Math.abs(t13||t9));
        if(active.has('Signal')){
          if(signal?.[1])tags.push('Pivot '+num(signal[1])+' / Low '+num(signal[2]));
          if(signal?.[6])tags.push('เบรก '+num(signal[6]));
          if(signal?.[3]||signal?.[4])tags.push((signal[3]?'VCP A ณ วันเบรก':'Leaders+ ใหม่')+(signal[5]?' · SET ผ่าน':' · เฝ้าดู'));
          if(data.history[d])tags.push(data.history[d]==='H'?'Hero':'Leader');
          if(data.trades?.[d])tags.push(data.trades[d]==='IN'?'เข้าพอร์ตจำลอง':'ออกจากพอร์ตจำลอง');
        }
      }
      dates.textContent=shortDate(v[0][0])+' – '+shortDate(v.at(-1)[0])+' · '+n+' แท่ง';
      info.textContent=tags.filter(Boolean).join(' · ')+(isDay&&active.has('Signal')?'  |  V เกรด A ณ วันเบรก · + Leaders+ ใหม่ · L/H รายชื่อย้อนหลัง':'');
    }
    scroll.oninput=()=>{offset=Number(scroll.max)-Number(scroll.value);cursor=null;render();};
    const pos=e=>Math.floor((e.clientX-canvas.getBoundingClientRect().left-4)*visible().length/(canvas.clientWidth-54));
    canvas.onpointerdown=e=>{cursor=pos(e);drag=[e.clientX,offset];canvas.setPointerCapture(e.pointerId);draw();};
    canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointermove=e=>{
      if(drag&&Math.abs(e.clientX-drag[0])>5){
        offset=drag[1]+Math.round((e.clientX-drag[0])*visible().length/(canvas.clientWidth-54));render();
      }else{cursor=pos(e);draw();}
    };
    canvas.onkeydown=e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();const n=visible().length;
        cursor=Math.max(0,Math.min(n-1,(cursor??n-1)+(e.key==='ArrowRight'?1:-1)));draw();
      }
    };
    prepare();render();
    resize=new ResizeObserver(draw);resize.observe(canvas);
    theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  start().catch(()=>{if(!closed)panel.textContent='โหลดกราฟไม่ได้หรือข้อมูลคนละชุด กรุณารีเฟรชหน้าเว็บ';});
  return ()=>{closed=true;resize?.disconnect();theme?.disconnect();drawer.classList.remove('chart-wide');};
}
