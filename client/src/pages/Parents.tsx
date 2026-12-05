import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';import {Btn,Field,inp,Modal} from '../components/ui';import ExportMenu from '../components/ExportMenu';
export function ParentForm({init,onClose,onSaved}:{init:any;onClose:()=>void;onSaved:(id:number)=>void}){
  const [f,setF]=useState<any>(init);const [err,setErr]=useState('');const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
  const save=async()=>{setErr('');if(!f.last_name?.trim()||!f.first_name?.trim())return setErr('Nom et prénom requis');
    try{const r=await api(f.id?`/parents/${f.id}`:'/parents',{method:f.id?'PUT':'POST',body:f});onSaved(f.id||r.id);}catch(e:any){setErr(e.message);}};
  return <Modal t={f.id?'Modifier le parent':'Nouveau parent / tuteur'} onClose={onClose}><div className="grid sm:grid-cols-2 gap-3">
    <Field l="Nom *"><input className={inp} value={f.last_name||''} onChange={set('last_name')}/></Field><Field l="Prénom *"><input className={inp} value={f.first_name||''} onChange={set('first_name')}/></Field>
    <Field l="Téléphone"><input className={inp} inputMode="tel" value={f.phone||''} onChange={set('phone')}/></Field><Field l="2e téléphone"><input className={inp} inputMode="tel" value={f.phone2||''} onChange={set('phone2')}/></Field>
    <Field l="Email"><input className={inp} value={f.email||''} onChange={set('email')}/></Field><Field l="Profession"><input className={inp} value={f.profession||''} onChange={set('profession')}/></Field>
    <div className="sm:col-span-2"><Field l="Adresse"><input className={inp} value={f.address||''} onChange={set('address')}/></Field></div></div>
    {err&&<p className="text-sm text-red-600 mt-3">{err}</p>}<div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={onClose}>Annuler</Btn><Btn onClick={save}>Enregistrer</Btn></div></Modal>;}
export default function Parents({me}:{me:Me}){
  const [q,setQ]=useState('');const [page,setPage]=useState(1);const [d,setD]=useState<any>({rows:[],total:0,size:20});const [form,setForm]=useState(false);const [err,setErr]=useState('');const w=me.perms.includes('parents.write');
  const load=useCallback(()=>{api(`/parents?q=${encodeURIComponent(q)}&page=${page}`).then(setD).catch(e=>setErr(e.message));},[q,page]);useEffect(()=>{const t=setTimeout(load,250);return()=>clearTimeout(t);},[load]);
  const pages=Math.max(1,Math.ceil(d.total/d.size));
  return <div className="space-y-4"><div className="flex flex-wrap gap-2 items-end"><div className="flex-1 min-w-[180px]"><Field l="Recherche (nom, téléphone)"><input className={inp} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></Field></div>{w&&<Btn onClick={()=>setForm(true)}>+ Nouveau parent</Btn>}</div>
    {err&&<p className="text-sm text-red-600">{err}</p>}
    {me.perms.includes('reports.read')&&<ExportMenu report="parents_list" label="Exporter la liste"/>}
    <div className="hidden md:block bg-white border rounded-xl overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr>{['Nom','Prénom','Téléphone','Profession','Enfants',''].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead>
      <tbody>{d.rows.map((p:any)=><tr key={p.id} className="border-t hover:bg-slate-50"><td className="p-3 font-medium">{p.last_name}</td><td className="p-3">{p.first_name}</td><td className="p-3">{p.phone||'—'}</td><td className="p-3">{p.profession||'—'}</td><td className="p-3">{p.children_count}</td><td className="p-3 text-right"><a href={`#/parents/${p.id}`} title="Voir" className="px-2">👁</a></td></tr>)}</tbody></table></div>
    <div className="md:hidden space-y-2">{d.rows.map((p:any)=><a key={p.id} href={`#/parents/${p.id}`} className="bg-white border rounded-xl p-3 flex items-center gap-3"><div className="flex-1 min-w-0"><div className="font-medium truncate">{p.last_name} {p.first_name}</div><div className="text-xs text-slate-500">{p.phone||'—'} · {p.children_count} enfant(s)</div></div></a>)}</div>
    {!d.rows.length&&<p className="text-sm text-slate-500">Aucun parent trouvé.</p>}
    <div className="flex items-center justify-between text-sm"><span>{d.total} parent(s)</span><div className="flex items-center gap-2"><Btn kind="ghost" disabled={page<=1} onClick={()=>setPage(page-1)}>‹</Btn><span>{page}/{pages}</span><Btn kind="ghost" disabled={page>=pages} onClick={()=>setPage(page+1)}>›</Btn></div></div>
    {form&&<ParentForm init={{}} onClose={()=>setForm(false)} onSaved={id=>{setForm(false);location.hash='#/parents/'+id;}}/>}</div>;}
