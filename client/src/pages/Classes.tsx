import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';import {Btn,Field,inp,Modal} from '../components/ui';
export function ClassForm({init,onClose,onSaved}:{init:any;onClose:()=>void;onSaved:()=>void}){
  const [f,setF]=useState<any>(init);const [t,setT]=useState<any[]>([]);const [err,setErr]=useState('');
  useEffect(()=>{api('/teachers/options').then(setT).catch(()=>{});},[]);
  const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
  const save=async()=>{setErr('');if(!f.name?.trim()||!f.level?.trim())return setErr('Nom et niveau requis');if(!(+f.capacity>0))return setErr('Capacité invalide');
    try{const body={...f,capacity:+f.capacity,main_teacher_id:f.main_teacher_id?+f.main_teacher_id:null};await api(f.id?`/classes/${f.id}`:'/classes',{method:f.id?'PUT':'POST',body});onSaved();}catch(e:any){setErr(e.message);}};
  return <Modal t={f.id?'Modifier la classe':'Nouvelle classe'} onClose={onClose}><div className="grid sm:grid-cols-2 gap-3">
    <Field l="Nom *"><input className={inp} value={f.name||''} onChange={set('name')}/></Field><Field l="Niveau *"><input className={inp} value={f.level||''} onChange={set('level')}/></Field>
    <Field l="Série"><input className={inp} value={f.series||''} onChange={set('series')}/></Field><Field l="Salle"><input className={inp} value={f.room||''} onChange={set('room')}/></Field>
    <Field l="Capacité *"><input type="number" min="1" className={inp} value={f.capacity} onChange={set('capacity')}/></Field>
    <Field l="Enseignant principal"><select className={inp} value={f.main_teacher_id||''} onChange={set('main_teacher_id')}><option value="">—</option>{t.map(x=><option key={x.id} value={x.id}>{x.last_name} {x.first_name}</option>)}</select></Field></div>
    {err&&<p className="text-sm text-red-600 mt-3">{err}</p>}<div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={onClose}>Annuler</Btn><Btn onClick={save}>Enregistrer</Btn></div></Modal>;}
export default function Classes({me}:{me:Me}){
  const [years,setYears]=useState<any[]>([]);const [y,setY]=useState('');const [rows,setRows]=useState<any[]>([]);const [form,setForm]=useState<any>(null);const [yf,setYf]=useState<any>(null);const [err,setErr]=useState('');
  const w=me.perms.includes('classes.write');
  const loadY=useCallback(()=>api('/school-years').then(r=>{setYears(r);setY(v=>v||String(r.find((x:any)=>x.is_current)?.id||r[0]?.id||''));}).catch(e=>setErr(e.message)),[]);
  const load=useCallback(()=>{if(y)api('/classes?year_id='+y).then(setRows).catch(e=>setErr(e.message));},[y]);
  useEffect(()=>{loadY();},[loadY]);useEffect(()=>{load();},[load]);
  const saveYear=async()=>{try{await api('/school-years',{method:'POST',body:yf});setYf(null);loadY();}catch(e:any){setErr(e.message);}};
  const setCur=async()=>{try{await api(`/school-years/${y}/current`,{method:'PUT'});loadY();}catch(e:any){setErr(e.message);}};
  const cur=years.find(x=>String(x.id)===y);
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2 items-end"><div className="w-full sm:w-56"><Field l="Année scolaire"><select className={inp} value={y} onChange={e=>setY(e.target.value)}>{years.map(x=><option key={x.id} value={x.id}>{x.label}{x.is_current?' (en cours)':''}</option>)}</select></Field></div>
      {w&&<><Btn kind="ghost" onClick={()=>setYf({label:'',period_mode:'trimestre'})}>+ Année</Btn>{cur&&!cur.is_current&&<Btn kind="ghost" onClick={setCur}>Définir en cours</Btn>}<Btn onClick={()=>setForm({capacity:40,school_year_id:+y})}>+ Nouvelle classe</Btn></>}</div>
    {err&&<p className="text-sm text-red-600">{err}</p>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{rows.map(c=><a key={c.id} href={`#/classes/${c.id}`} className="bg-white border rounded-xl p-4 block hover:shadow-sm">
      <div className="flex justify-between"><b>{c.name}</b><span className="text-xs text-slate-500">{c.room||''}</span></div><div className="text-xs text-slate-500">{c.level}{c.series?' · '+c.series:''} · {c.teacher||'Sans enseignant principal'}</div>
      <div className="mt-3 h-2 bg-slate-100 rounded"><div className={`h-2 rounded ${c.effectif>=c.capacity?'bg-red-500':'bg-blue-600'}`} style={{width:Math.min(100,100*c.effectif/c.capacity)+'%'}}/></div><div className="text-xs mt-1">{c.effectif} / {c.capacity} élèves</div></a>)}</div>
    {!rows.length&&<p className="text-sm text-slate-500">Aucune classe pour cette année.</p>}
    {form&&<ClassForm init={form} onClose={()=>setForm(null)} onSaved={()=>{setForm(null);load();}}/>}
    {yf&&<Modal t="Nouvelle année scolaire" onClose={()=>setYf(null)}><div className="grid sm:grid-cols-2 gap-3"><Field l="Libellé (AAAA-AAAA)"><input className={inp} placeholder="2028-2029" value={yf.label} onChange={e=>setYf({...yf,label:e.target.value})}/></Field>
      <Field l="Périodes"><select className={inp} value={yf.period_mode} onChange={e=>setYf({...yf,period_mode:e.target.value})}><option value="trimestre">Trimestres</option><option value="semestre">Semestres</option></select></Field>
      <Field l="Début"><input type="date" className={inp} onChange={e=>setYf({...yf,start_date:e.target.value})}/></Field><Field l="Fin"><input type="date" className={inp} onChange={e=>setYf({...yf,end_date:e.target.value})}/></Field></div>
      <div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={()=>setYf(null)}>Annuler</Btn><Btn onClick={saveYear}>Créer</Btn></div></Modal>}</div>;}
