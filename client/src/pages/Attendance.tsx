import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import {Btn,Field,inp} from '../components/ui';
const OPTS=[['présent','Présent','bg-green-600'],['absent','Absent','bg-red-600'],['retard','Retard','bg-amber-500'],['absence justifiée','Justifiée','bg-blue-600']] as const;
const session = async () => { try { await api('/attendance/session', {method:'POST', body:{}}); } catch(e){} };
export default function Attendance(){
  const today=new Date().toISOString().slice(0,10);
  const [classes,setClasses]=useState<any[]>([]);const [cid,setCid]=useState('');const [date,setDate]=useState(today);const [rows,setRows]=useState<any[]>([]);const [v,setV]=useState<Record<number,{status?:string;reason?:string}>>({});const [err,setErr]=useState('');const [msg,setMsg]=useState('');
  useEffect(()=>{api('/classes').then(r=>{setClasses(r);if(r[0])setCid(String(r[0].id));}).catch(e=>setErr(e.message));},[]);
  const load=useCallback((keepMsg?:boolean)=>{if(!cid)return;setErr('');if(keepMsg!==true)setMsg('');api(`/attendance/class/${cid}?date=${date}`).then(r=>{setRows(r.students);setV(Object.fromEntries(r.students.map((s:any)=>[s.id,{status:s.status||undefined,reason:s.reason||''}])));}).catch(e=>{setRows([]);setErr(e.message);});},[cid,date]);
  useEffect(()=>{load();},[load]);
  const set=(id:number,k:string,x:string)=>setV({...v,[id]:{...v[id],[k]:x}});
  const allPresent=()=>setV(Object.fromEntries(rows.map(s=>[s.id,{status:v[s.id]?.status||'présent',reason:v[s.id]?.reason||''}])));
  const save=async()=>{setErr('');setMsg('');const entries=rows.filter(s=>v[s.id]?.status).map(s=>({student_id:s.id,status:v[s.id].status,reason:v[s.id].reason||null}));
    const miss=entries.find(e=>e.status==='absence justifiée'&&!e.reason);if(miss)return setErr('Indiquez le motif de chaque absence justifiée.');
    try{const r=await api(`/attendance/class/${cid}`,{method:'PUT',body:{date,entries}});setMsg(`${r.changed} modification(s) enregistrée(s).`);load(true);}catch(e:any){setErr(e.message);}};
  const cnt=(st:string)=>rows.filter(s=>v[s.id]?.status===st).length;
  return <div className="space-y-4"><button onClick={session} className="text-sm bg-blue-700 text-white px-3 py-1 rounded mb-2">Appel par séance</button><div className="flex flex-wrap gap-2 items-end">
    <div className="w-full sm:w-56"><Field l="Classe"><select className={inp} value={cid} onChange={e=>setCid(e.target.value)}>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
    <div className="w-full sm:w-44"><Field l="Date"><input type="date" max={today} className={inp} value={date} onChange={e=>e.target.value&&setDate(e.target.value)}/></Field></div>
    <Btn kind="ghost" onClick={allPresent}>Tous présents</Btn></div>
    <p className="text-sm text-slate-500">Présents {cnt('présent')} · Absents {cnt('absent')} · Retards {cnt('retard')} · Justifiées {cnt('absence justifiée')}</p>
    {err&&<p className="text-sm text-red-600">{err}</p>}{msg&&<p className="text-sm text-green-700">{msg}</p>}
    <div className="space-y-2">{rows.map(s=><div key={s.id} className="bg-white border rounded-xl p-3 space-y-2"><div className="font-medium text-sm">{s.last_name} {s.first_name} <span className="text-slate-400 font-normal">{s.matricule}</span></div>
      <div className="grid grid-cols-4 gap-1">{OPTS.map(([k,l,c])=><button key={k} onClick={()=>set(s.id,'status',k)} className={`py-2.5 rounded-lg text-xs sm:text-sm ${v[s.id]?.status===k?c+' text-white':'bg-slate-100'}`}>{l}</button>)}</div>
      {(v[s.id]?.status==='absence justifiée'||v[s.id]?.status==='absent'||v[s.id]?.status==='retard')&&<input className={inp+' !mt-0 text-sm'} placeholder={v[s.id]?.status==='absence justifiée'?'Motif (obligatoire)':'Motif (facultatif)'} value={v[s.id]?.reason||''} onChange={e=>set(s.id,'reason',e.target.value)}/>}</div>)}</div>
    {!rows.length&&!err&&<p className="text-sm text-slate-500">Aucun élève dans cette classe.</p>}
    {rows.length>0&&<div className="sticky bottom-2"><Btn onClick={save}>Enregistrer l'appel</Btn></div>}</div>;}
