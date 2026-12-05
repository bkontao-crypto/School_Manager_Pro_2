import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';
import {Badge,Btn,Field,inp,Modal} from '../components/ui';import StudentForm from './StudentForm';import ExportMenu from '../components/ExportMenu';
export default function Students({me}:{me:Me}){
  const [q,setQ]=useState('');const [cls,setCls]=useState('');const [page,setPage]=useState(1);const [d,setD]=useState<any>({rows:[],total:0,size:20});
  const [classes,setClasses]=useState<any[]>([]);const [form,setForm]=useState(false);const [del,setDel]=useState<any>(null);const [err,setErr]=useState('');
  const w=me.perms.includes('students.write');
  const load=useCallback(()=>{api(`/students?q=${encodeURIComponent(q)}&page=${page}&size=20${cls?'&class_id='+cls:''}`).then(setD).catch(e=>setErr(e.message));},[q,cls,page]);
  useEffect(()=>{const t=setTimeout(load,250);return()=>clearTimeout(t);},[load]);
  useEffect(()=>{api('/classes').then(setClasses).catch(()=>{});},[]);
  const pages=Math.max(1,Math.ceil(d.total/d.size));
  const archive=async()=>{try{await api(`/students/${del.id}`,{method:'DELETE'});setDel(null);load();}catch(e:any){setErr(e.message);}};
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2 items-end">
      <div className="flex-1 min-w-[180px]"><Field l="Recherche (nom, prénom, matricule)"><input className={inp} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></Field></div>
      <div className="w-full sm:w-48"><Field l="Classe"><select className={inp} value={cls} onChange={e=>{setCls(e.target.value);setPage(1);}}><option value="">Toutes</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
      {w&&<Btn onClick={()=>setForm(true)}>+ Nouvel élève</Btn>}</div>
    {err&&<p className="text-red-600 text-sm">{err}</p>}
    {me.perms.includes('reports.read')&&<ExportMenu report="students_list" params={{class_id:cls||undefined}} label="Exporter la liste"/>}
    <div className="hidden md:block bg-white border rounded-xl overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr>{['Matricule','Nom','Prénom','Sexe','Classe','Statut',''].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead>
      <tbody>{d.rows.map((s:any)=><tr key={s.id} className="border-t hover:bg-slate-50"><td className="p-3">{s.matricule}</td><td className="p-3 font-medium">{s.last_name}</td><td className="p-3">{s.first_name}</td><td className="p-3">{s.sex}</td><td className="p-3">{s.class_name||'—'}</td><td className="p-3"><Badge s={s.status}/></td>
        <td className="p-3 text-right whitespace-nowrap"><a className="px-2" title="Voir" href={`#/students/${s.id}`}>👁</a>{w&&<button className="px-2" title="Archiver" onClick={()=>setDel(s)}>🗑</button>}</td></tr>)}</tbody></table></div>
    <div className="md:hidden space-y-2">{d.rows.map((s:any)=><div key={s.id} className="bg-white border rounded-xl p-3 flex items-center gap-3"><a href={`#/students/${s.id}`} className="flex-1 min-w-0"><div className="font-medium truncate">{s.last_name} {s.first_name}</div><div className="text-xs text-slate-500">{s.matricule} · {s.class_name||'—'}</div></a><Badge s={s.status}/>{w&&<button className="px-2 py-2" aria-label="Archiver" onClick={()=>setDel(s)}>🗑</button>}</div>)}</div>
    {!d.rows.length&&<p className="text-slate-500 text-sm">Aucun élève trouvé.</p>}
    <div className="flex items-center justify-between text-sm"><span>{d.total} élève(s)</span><div className="flex items-center gap-2"><Btn kind="ghost" disabled={page<=1} onClick={()=>setPage(page-1)}>‹</Btn><span>{page}/{pages}</span><Btn kind="ghost" disabled={page>=pages} onClick={()=>setPage(page+1)}>›</Btn></div></div>
    {form&&<StudentForm classes={classes} onClose={()=>setForm(false)} onSaved={id=>{setForm(false);location.hash='#/students/'+id;}}/>}
    {del&&<Modal t="Archiver cet élève ?" onClose={()=>setDel(null)}><p className="text-sm mb-4">{del.last_name} {del.first_name} sera archivé (consultable, non supprimé) et l'opération sera enregistrée dans son historique.</p><div className="flex gap-2 justify-end"><Btn kind="ghost" onClick={()=>setDel(null)}>Annuler</Btn><Btn kind="danger" onClick={archive}>Archiver</Btn></div></Modal>}</div>;}
