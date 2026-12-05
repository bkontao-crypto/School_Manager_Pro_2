import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';import {Btn,Field,inp,Modal} from '../components/ui';
export default function Subjects({me}:{me:Me}){
  const [rows,setRows]=useState<any[]>([]);const [f,setF]=useState<any>(null);const [det,setDet]=useState<any>(null);const [err,setErr]=useState('');const w=me.perms.includes('classes.write');
  const load=useCallback(()=>{api('/subjects').then(setRows).catch(e=>setErr(e.message));},[]);useEffect(()=>{load();},[load]);
  const save=async()=>{setErr('');if(!f.code?.trim()||!f.name?.trim())return setErr('Code et nom requis');if(!(+f.coefficient>0))return setErr('Coefficient invalide');
    try{await api(f.id?`/subjects/${f.id}`:'/subjects',{method:f.id?'PUT':'POST',body:{...f,coefficient:+f.coefficient}});setF(null);load();}catch(e:any){setErr(e.message);}};
  const arch=async(s:any)=>{if(!confirm(`Archiver la matière ${s.name} ?`))return;try{await api(`/subjects/${s.id}`,{method:'DELETE'});load();}catch(e:any){setErr(e.message);}};
  const view=async(s:any)=>setDet(await api(`/subjects/${s.id}`));
  return <div className="space-y-4"><div className="flex justify-between items-center"><h1 className="font-semibold">Matières</h1>{w&&<Btn onClick={()=>{setErr('');setF({coefficient:1});}}>+ Nouvelle matière</Btn>}</div>
    {err&&!f&&<p className="text-sm text-red-600">{err}</p>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{rows.map(s=><div key={s.id} className="bg-white border rounded-xl p-4"><div className="flex justify-between"><b>{s.name}</b><span className="text-xs bg-slate-100 rounded px-2 py-0.5">{s.code}</span></div>
      <div className="text-xs text-slate-500 mt-1">Coef. {s.coefficient}{s.weekly_hours!=null?` · ${s.weekly_hours} h/sem.`:''}{s.level?` · ${s.level}`:''}</div><div className="text-xs text-slate-500">{s.classes_count} classe(s) · {s.teachers_count} enseignant(s)</div>
      <div className="flex gap-3 mt-2 text-sm"><button onClick={()=>view(s)}>👁</button>{w&&<button onClick={()=>{setErr('');setF(s);}}>✏️</button>}{w&&<button onClick={()=>arch(s)}>🗑</button>}</div></div>)}</div>
    {f&&<Modal t={f.id?'Modifier la matière':'Nouvelle matière'} onClose={()=>setF(null)}><div className="grid sm:grid-cols-2 gap-3"><Field l="Code *"><input className={inp} value={f.code||''} onChange={e=>setF({...f,code:e.target.value})}/></Field><Field l="Nom *"><input className={inp} value={f.name||''} onChange={e=>setF({...f,name:e.target.value})}/></Field>
      <Field l="Coefficient *"><input type="number" min="0" step="0.5" className={inp} value={f.coefficient} onChange={e=>setF({...f,coefficient:e.target.value})}/></Field><Field l="Volume horaire (h/semaine)"><input type="number" min="0" className={inp} value={f.weekly_hours??''} onChange={e=>setF({...f,weekly_hours:e.target.value})}/></Field>
      <Field l="Niveau concerné"><input className={inp} value={f.level||''} onChange={e=>setF({...f,level:e.target.value})}/></Field></div>{err&&<p className="text-sm text-red-600 mt-3">{err}</p>}
      <div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={()=>setF(null)}>Annuler</Btn><Btn onClick={save}>Enregistrer</Btn></div></Modal>}
    {det&&<Modal t={det.name} onClose={()=>setDet(null)}>{det.assignments.length?det.assignments.map((a:any)=><div key={a.id} className="py-2 border-b text-sm">{a.year} · {a.class} — {a.teacher||'—'}</div>):<p className="text-sm text-slate-500">Aucune affectation.</p>}</Modal>}</div>;}
