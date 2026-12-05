import {useEffect,useMemo,useState} from 'react';import {api,fcfa} from '../api';import {Btn,Field,inp} from '../components/ui';import ExportMenu from '../components/ExportMenu';
const STU=['actif','transféré','suspendu','abandonné','diplômé','archivé'],DIS=['observation','incident','sanction','avertissement','exclusion temporaire','récompense','félicitation'],PAY=['payé','partiellement payé','impayé','en retard'];
export const fmt=(v:any,f:string)=>v==null||v===''?'—':f==='money'?fcfa(v):f==='percent'?String(v).replace('.',',')+' %':f==='number'?new Intl.NumberFormat('fr-FR').format(v):String(v);
function ParamInput({p,v,set,ctx}:{p:any;v:string;set:(x:string)=>void;ctx:any}){
  const sel=(opts:[string,string][],any='Tous')=><select className={inp} value={v} onChange={e=>set(e.target.value)}><option value="">{any}</option>{opts.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>;
  switch(p.type){case 'year':return sel(ctx.years.map((y:any)=>[String(y.id),y.label+(y.is_current?' (en cours)':'')]),'Année en cours');
   case 'class':return sel(ctx.classes.map((c:any)=>[String(c.id),`${c.name}${ctx.multiYear?' · '+c.year_label:''}`]));
   case 'period':return sel([['1','Période 1'],['2','Période 2'],['3','Période 3'],['all','Année entière']],'Année entière');
   case 'sex':return sel([['M','Garçons'],['F','Filles']]);case 'student_status':return sel(STU.map(x=>[x,x]));case 'discipline_type':return sel(DIS.map(x=>[x,x]));
   case 'pay_status':return sel(PAY.map(x=>[x,x]),'Non soldés');case 'method':return sel(ctx.methods.map((m:any)=>[String(m.id),m.name]));
   case 'date':return <input type="date" className={inp} value={v} onChange={e=>set(e.target.value)}/>;
   default:return <input type="number" min="0" max="20" step="0.5" className={inp} value={v} placeholder="10" onChange={e=>set(e.target.value)}/>;}}
const reload = () => window.location.reload();
export default function Reports(){
  const [list,setList]=useState<any[]>([]);const [sel,setSel]=useState<any>(null);const [vals,setVals]=useState<Record<string,string>>({});const [res,setRes]=useState<any>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
  const [ctx,setCtx]=useState<any>({years:[],classes:[],methods:[],multiYear:false});const [q,setQ]=useState('');const [sort,setSort]=useState<{k:string;d:number}|null>(null);const [page,setPage]=useState(1);const SIZE=25;
  useEffect(()=>{api('/reports').then(setList).catch(e=>setErr(e.message));Promise.all([api('/school-years').catch(()=>[]),api('/classes?year_id=all').catch(()=>[]),api('/payments/methods').catch(()=>[])]).then(([years,classes,methods])=>setCtx({years,classes,methods,multiYear:new Set(classes.map((c:any)=>c.school_year_id)).size>1}));},[]);
  const cats=useMemo(()=>[...new Set(list.map(x=>x.category))],[list]);
  const pick=(r:any)=>{setSel(r);setVals({});setRes(null);setErr('');setQ('');setSort(null);setPage(1);};
  const run=async()=>{setErr('');for(const k of sel.required||[])if(!vals[k])return setErr('Renseignez : '+sel.params.find((p:any)=>p.key===k).label);
    const qs=Object.entries(vals).filter(([,v])=>v).map(([k,v])=>`${k}=${encodeURIComponent(v)}`).join('&');setBusy(true);try{setRes(await api(`/reports/${sel.id}${qs?'?'+qs:''}`));setQ('');setSort(null);setPage(1);}catch(e:any){setErr(e.message);setRes(null);}finally{setBusy(false);}};
  const rows=useMemo(()=>{if(!res)return[];let r=res.rows as any[];if(q){const s=q.toLowerCase();r=r.filter(x=>Object.values(x).some(v=>String(v??'').toLowerCase().includes(s)));}
    if(sort)r=[...r].sort((a,b)=>{const x=a[sort.k],y=b[sort.k];return (x==null?1:y==null?-1:typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'fr'))*sort.d;});return r;},[res,q,sort]);
  const pages=Math.max(1,Math.ceil(rows.length/SIZE)),shown=rows.slice((page-1)*SIZE,page*SIZE);
  return <div className="space-y-4"><div className="grid lg:grid-cols-[260px_1fr] gap-4">
    <div className="space-y-3">{cats.map(c=><div key={c} className="bg-white border rounded-xl p-2"><div className="text-xs font-semibold text-slate-500 px-2 py-1">{c.toUpperCase()}</div>{list.filter(x=>x.category===c).map(x=><button key={x.id} onClick={()=>pick(x)} className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm ${sel?.id===x.id?'bg-blue-700 text-white':'hover:bg-slate-100'}`}>{x.title}</button>)}</div>)}</div>
    <div className="space-y-3 min-w-0">{!sel?<p className="text-sm text-slate-500">Choisissez un rapport.</p>:<>
      <div className="bg-white border rounded-xl p-4 space-y-3"><h2 className="font-semibold">{sel.title}</h2>
        {sel.params.length>0&&<div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{sel.params.map((p:any)=><Field key={p.key} l={p.label+((sel.required||[]).includes(p.key)?' *':'')}><ParamInput p={p} v={vals[p.key]||''} set={x=>setVals({...vals,[p.key]:x})} ctx={ctx}/></Field>)}</div>}
        <Btn disabled={busy} onClick={run}>{busy?'Génération…':'Générer le rapport'}</Btn>{err&&<p className="text-sm text-red-600">{err}</p>}</div>
      {res&&<div className="bg-white border rounded-xl p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2 items-end"><div><div className="font-semibold">{res.title}</div><div className="text-xs text-slate-500">{[res.subtitle,`${res.count} ligne(s)`,'généré le '+res.generated_at.slice(0,10)].filter(Boolean).join(' · ')}</div></div>
        <input className="border rounded-lg p-2 text-sm w-full sm:w-56" placeholder="Rechercher dans le tableau…" value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></div>
        <ExportMenu report={res.id} params={res.params}/>
        {res.truncated&&<p className="text-xs text-amber-700">Affichage limité aux 5 000 premières lignes : affinez les filtres.</p>}
        <div className="overflow-x-auto border rounded-lg"><table className="w-full text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{res.columns.map((c:any)=><th key={c.key} onClick={()=>setSort(sort&&sort.k===c.key?{k:c.key,d:-sort.d}:{k:c.key,d:1})} className={`p-2.5 cursor-pointer whitespace-nowrap select-none ${c.align==='right'?'text-right':'text-left'}`}>{c.label}{sort&&sort.k===c.key?(sort.d>0?' ▲':' ▼'):''}</th>)}</tr></thead>
          <tbody>{shown.map((r,i)=><tr key={i} className="border-t">{res.columns.map((c:any)=><td key={c.key} className={`p-2.5 ${c.align==='right'?'text-right whitespace-nowrap':''}`}>{fmt(r[c.key],c.format)}</td>)}</tr>)}
            {res.totals&&<tr className="border-t-2 bg-slate-50 font-semibold">{res.columns.map((c:any)=><td key={c.key} className={`p-2.5 ${c.align==='right'?'text-right whitespace-nowrap':''}`}>{res.totals[c.key]!==undefined?fmt(res.totals[c.key],c.format):''}</td>)}</tr>}</tbody></table></div>
        {!rows.length&&<p className="text-sm text-slate-500">Aucune donnée pour ces critères.</p>}
        <div className="flex items-center justify-between text-sm"><span>{rows.length} résultat(s)</span><div className="flex items-center gap-2"><Btn kind="ghost" disabled={page<=1} onClick={()=>setPage(page-1)}>‹</Btn><span>{page}/{pages}</span><Btn kind="ghost" disabled={page>=pages} onClick={()=>setPage(page+1)}>›</Btn></div></div></div>}</>}</div></div></div>;}
