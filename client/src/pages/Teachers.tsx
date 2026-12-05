import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';import {Badge,Btn,Field,inp,Modal} from '../components/ui';import ExportMenu from '../components/ExportMenu';
export function TeacherForm({init,onClose,onSaved}:{init:any;onClose:()=>void;onSaved:(id:number)=>void}){
  const [f,setF]=useState<any>(init);const [err,setErr]=useState('');const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
  const save=async()=>{setErr('');if(!f.last_name?.trim()||!f.first_name?.trim())return setErr('Nom et prénom requis');
    if(f.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email))return setErr('Email invalide');
    try{const r=await api(f.id?`/teachers/${f.id}`:'/teachers',{method:f.id?'PUT':'POST',body:f});onSaved(f.id||r.id);}catch(e:any){setErr(e.message);}};
  return <Modal t={f.id?"Modifier l'enseignant":'Nouvel enseignant'} onClose={onClose}><div className="grid sm:grid-cols-2 gap-3">
    <Field l="Nom *"><input className={inp} value={f.last_name||''} onChange={set('last_name')}/></Field><Field l="Prénom *"><input className={inp} value={f.first_name||''} onChange={set('first_name')}/></Field>
    <Field l="Sexe"><select className={inp} value={f.sex||''} onChange={set('sex')}><option value="">—</option><option value="M">Homme</option><option value="F">Femme</option></select></Field>
    <Field l="Date de naissance"><input type="date" className={inp} value={f.birth_date||''} onChange={set('birth_date')}/></Field>
    <Field l="Téléphone"><input className={inp} inputMode="tel" value={f.phone||''} onChange={set('phone')}/></Field><Field l="Email"><input className={inp} value={f.email||''} onChange={set('email')}/></Field>
    <Field l="Adresse"><input className={inp} value={f.address||''} onChange={set('address')}/></Field><Field l="Date de recrutement"><input type="date" className={inp} value={f.hired_at||''} onChange={set('hired_at')}/></Field></div>
    {err&&<p className="text-sm text-red-600 mt-3">{err}</p>}<div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={onClose}>Annuler</Btn><Btn onClick={save}>Enregistrer</Btn></div></Modal>;}
export default function Teachers({me}:{me:Me}){
  const [q,setQ]=useState('');const [page,setPage]=useState(1);const [d,setD]=useState<any>({rows:[],total:0,size:20});const [form,setForm]=useState<any>(null);const [err,setErr]=useState('');
  const w=me.perms.includes('teachers.write');
  const load=useCallback(()=>{api(`/teachers?q=${encodeURIComponent(q)}&page=${page}`).then(setD).catch(e=>setErr(e.message));},[q,page]);
  useEffect(()=>{const t=setTimeout(load,250);return()=>clearTimeout(t);},[load]);
  const pages=Math.max(1,Math.ceil(d.total/d.size));
  return <div className="space-y-4"><div className="flex flex-wrap gap-2 items-end"><div className="flex-1 min-w-[180px]"><Field l="Recherche (nom, prénom, matricule)"><input className={inp} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></Field></div>{w&&<Btn onClick={()=>setForm({})}>+ Nouvel enseignant</Btn>}</div>
    {err&&<p className="text-sm text-red-600">{err}</p>}
    {me.perms.includes('reports.read')&&<ExportMenu report="teachers_list" label="Exporter la liste"/>}
    <div className="hidden md:block bg-white border rounded-xl overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr>{['Matricule','Nom','Prénom','Téléphone','Classes','Matières','Statut',''].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead>
      <tbody>{d.rows.map((t:any)=><tr key={t.id} className="border-t hover:bg-slate-50"><td className="p-3">{t.matricule}</td><td className="p-3 font-medium">{t.last_name}</td><td className="p-3">{t.first_name}</td><td className="p-3">{t.phone||'—'}</td><td className="p-3">{t.classes_count}</td><td className="p-3">{t.subjects_count}</td><td className="p-3"><Badge s={t.status}/></td><td className="p-3 text-right"><a href={`#/teachers/${t.id}`} title="Voir" className="px-2">👁</a></td></tr>)}</tbody></table></div>
    <div className="md:hidden space-y-2">{d.rows.map((t:any)=><a key={t.id} href={`#/teachers/${t.id}`} className="bg-white border rounded-xl p-3 flex items-center gap-3"><div className="flex-1 min-w-0"><div className="font-medium truncate">{t.last_name} {t.first_name}</div><div className="text-xs text-slate-500">{t.matricule} · {t.classes_count} classe(s) · {t.subjects_count} matière(s)</div></div><Badge s={t.status}/></a>)}</div>
    {!d.rows.length&&<p className="text-sm text-slate-500">Aucun enseignant trouvé.</p>}
    <div className="flex items-center justify-between text-sm"><span>{d.total} enseignant(s)</span><div className="flex items-center gap-2"><Btn kind="ghost" disabled={page<=1} onClick={()=>setPage(page-1)}>‹</Btn><span>{page}/{pages}</span><Btn kind="ghost" disabled={page>=pages} onClick={()=>setPage(page+1)}>›</Btn></div></div>
    {form&&<TeacherForm init={form} onClose={()=>setForm(null)} onSaved={id=>{setForm(null);location.hash='#/teachers/'+id;}}/>}</div>;}
