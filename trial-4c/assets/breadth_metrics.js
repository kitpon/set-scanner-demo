/** Derived descriptions only. No trading decisions, storage or data fetching. */
export function rounded(value, digits=1) {
  if (!Number.isFinite(value)) return null;
  const scale=10**digits;
  return Math.sign(value)*Math.round((Math.abs(value)+Number.EPSILON)*scale)/scale || 0;
}

export function percentiles(rows) {
  const latest=rows.at(-1);
  const cutoff=new Date(latest.date);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear()-3);
  const from=cutoff.toISOString().slice(0,10);
  const history=rows.filter(row=>row.date>=from);
  const ranks={};
  for(const n of [20,50,100,200]) {
    const key='pct'+n;
    const usable=history.filter(row=>Number.isFinite(row[key]));
    const le=usable.filter(row=>row[key]<=latest[key]).length;
    ranks[n]={count:usable.length,le,
      pct:usable.length && Number.isFinite(latest[key])?100*le/usable.length:null};
  }
  return {first:history[0].date,last:latest.date,ranks};
}

// At exactly 50%, participation has not exceeded half.
export function cell(green,pct50) {
  if(typeof green!=='boolean'||!Number.isFinite(pct50)) return null;
  return (green?0:2)+(pct50>50?1:0);
}

export function matrix(rows,index,start) {
  const counts=[0,0,0,0];
  for(let i=start;i<rows.length;i++) {
    const k=cell(index[i].set_cdc,rows[i].pct50);
    if(k!==null) counts[k]++;
  }
  return {counts,active:cell(index.at(-1).set_cdc,rows.at(-1).pct50),
    total:counts.reduce((a,b)=>a+b,0)};
}
