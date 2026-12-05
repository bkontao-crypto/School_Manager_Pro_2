import {useEffect,useState,useCallback} from 'react';import {api} from '../api';import type {Me} from '../App';import {Btn,Field,inp,Modal} from '../components/ui';
const TYPES=['devoir','interrogation','composition','examen','contrôle continu','oral','pratique'];
function GradeSheet({id,onClose,onSaved,canEdit}:{id:number;onClose:()=>void;onSaved:()=>void;canEdit:boolean}){
  const [a,setA]=useState<any>(null);const [v,setV]=useState<Record<number,string>>({});const [o,setO]=useState<Record<number,string>>({});const [err,setErr]=useState('');
  useEffect(()=>{api(`/grades/assessments/${id}`).then(x=>{setA(x);setV(Object.fromEntries(x.students.map((s:any)=>[s.id,s.score==null?'':String(s.score)])));setO(Object.fromEntries(x.students.map((s:any)=>[s.id,s.observation||''])));}).catch(e=>setErr(e.message));},[id]);
  if(!a)return <Modal t="Saisie des notes" onClose={onClose}><p className="text-sm text-red-600">{err||'Chargement…'}</p></Modal>;
  const bad=(s:any)=>{const x=v[s.id];if(x===''||x==null)return false;const n=Number(x.replace(',','.'));return !Number.isFinite(n)||n<0||n>a.scale;};
  const save=async()=>{setErr('');if(a.students.some(bad))return setErr(`Corrigez les notes en rouge (entre 0 et ${a.scale}).`);
    try{await api(`/grades/assessments/${id}/grades`,{method:'PUT',body:{grades:a.students.map((s:any)=>({student_id:s.id,score:(v[s.id]??'').replace(',','.'),observation:o[s.id]||null}))}});onSaved();}catch(e:any){setErr(e.message);}};
  return <Modal t={`${a.subject} · ${a.type} · P${a.period} · /${a.scale}`} onClose={onClose}>
    <div className="space-y-2">{a.students.map((s:any)=><div key={s.id} className="flex items-center gap-2"><div className="flex-1 min-w-0 text-sm truncate">{s.last_name} {s.first_name}</div>
      <input disabled={!canEdit} inputMode="decimal" className={`w-20 border rounded-lg p-2 text-center ${bad(s)?'border-red-500 bg-red-50':''}`} placeholder="—" value={v[s.id]??''} onChange={e=>setV({...v,[s.id]:e.target.value})}/>
      <input disabled={!canEdit} className="hidden sm:block w-40 border rounded-lg p-2 text-sm" placeholder="Observation" value={o[s.id]??''} onChange={e=>setO({...o,[s.id]:e.target.value})}/></div>)}</div>
    <p className="text-xs text-slate-400 mt-2">Laisser vide = absent / non noté.</p>{err&&<p className="text-sm text-red-600 mt-2">{err}</p>}
    <div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={onClose}>Fermer</Btn>{canEdit&&<Btn onClick={save}>Enregistrer les notes</Btn>}</div></Modal>;}
export default function Grades({me}:{me:Me}){
  const [classes,setClasses]=useState<any[]>([]);const [cid,setCid]=useState('');const [tab,setTab]=useState('Saisie');const [subs,setSubs]=useState<any[]>([]);
  const [per,setPer]=useState('');const [sub,setSub]=useState('');const [list,setList]=useState<any[]>([]);const [sheet,setSheet]=useState<number|null>(null);const [nf,setNf]=useState<any>(null);const [err,setErr]=useState('');
  const [rp,setRp]=useState('1');const [res,setRes]=useState<any>(null);const w=me.perms.includes('grades.write');
  const cls=classes.find(c=>String(c.id)===cid);const np=cls?.period_mode==='semestre'?2:3;
  useEffect(()=>{api('/classes').then(r=>{setClasses(r);if(r[0])setCid(String(r[0].id));}).catch(e=>setErr(e.message));api('/subjects').then(setSubs).catch(()=>{});},[]);
  const loadList=useCallback(()=>{if(!cid)return;setErr('');api(`/grades/assessments?class_id=${cid}${per?'&period='+per:''}${sub?'&subject_id='+sub:''}`).then(setList).catch(e=>{setList([]);setErr(e.message);});},[cid,per,sub]);
  useEffect(()=>{if(tab==='Saisie')loadList();},[loadList,tab]);
  useEffect(()=>{if(tab==='Résultats'&&cid){setErr('');api(`/grades/class/${cid}/results?period=${rp}`).then(setRes).catch(e=>{setRes(null);setErr(e.message);});}},[tab,cid,rp]);
  const create=async()=>{try{await api('/grades/assessments',{method:'POST',body:{...nf,class_id:+cid,subject_id:+nf.subject_id,period:+nf.period}});setNf(null);loadList();}catch(e:any){setErr(e.message);}};
  const del=async(a:any)=>{if(!confirm('Supprimer cette évaluation ?'))return;try{await api(`/grades/assessments/${a.id}`,{method:'DELETE'});loadList();}catch(e:any){setErr(e.message);}};
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2 items-end"><div className="w-full sm:w-56"><Field l="Classe"><select className={inp} value={cid} onChange={e=>setCid(e.target.value)}>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
      <div className="flex gap-1">{['Saisie','Résultats'].map(t=><button key={t} onClick={()=>setTab(t)} className={`px-4 py-2.5 rounded-lg text-sm ${tab===t?'bg-blue-700 text-white':'bg-white border'}`}>{t}</button>)}</div></div>
    {err&&<p className="text-sm text-red-600">{err}</p>}
    {tab==='Saisie'&&<div className="space-y-3"><div className="flex flex-wrap gap-2 items-end">
      <div className="w-32"><Field l="Période"><select className={inp} value={per} onChange={e=>setPer(e.target.value)}><option value="">Toutes</option>{Array.from({length:np},(_,i)=><option key={i} value={i+1}>P{i+1}</option>)}</select></Field></div>
      <div className="w-48"><Field l="Matière"><select className={inp} value={sub} onChange={e=>setSub(e.target.value)}><option value="">Toutes</option>{subs.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field></div>
      {w&&<Btn onClick={()=>setNf({subject_id:sub,type:'devoir',period:per||'1',scale:20,coefficient:1,title:'',date:''})}>+ Nouvelle évaluation</Btn>}</div>
      {list.map(a=><div key={a.id} className="bg-white border rounded-xl p-3 flex items-center gap-3"><div className="flex-1 min-w-0"><div className="font-medium truncate">{a.subject} · {a.type}{a.title?` — ${a.title}`:''}</div><div className="text-xs text-slate-500">P{a.period} · /{a.scale} · coef. {a.coefficient} · {a.date||'sans date'} · {a.grades_count} note(s)</div></div>
        <Btn kind="ghost" onClick={()=>setSheet(a.id)}>{w?'Saisir':'Voir'}</Btn>{w&&<button className="px-2 py-2" aria-label="Supprimer" onClick={()=>del(a)}>🗑</button>}</div>)}
      {!list.length&&!err&&<p className="text-sm text-slate-500">Aucune évaluation.</p>}</div>}
    {tab==='Résultats'&&<div className="space-y-3"><div className="flex gap-1 flex-wrap">{[...Array.from({length:np},(_,i)=>String(i+1)),'all'].map(p=><button key={p} onClick={()=>setRp(p)} className={`px-3 py-1.5 rounded-lg text-sm ${rp===p?'bg-blue-700 text-white':'bg-white border'}`}>{p==='all'?'Année':'P'+p}</button>)}</div>
      {res&&<><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Moyenne de la classe',res.stats.class_average??'—'],['Meilleure moyenne',res.stats.best??'—'],['Plus faible',res.stats.worst??'—'],['Taux de réussite',res.stats.success_rate==null?'—':res.stats.success_rate+' %']].map(([l,v])=><div key={l as string} className="bg-white border rounded-xl p-3"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-bold">{v}</div></div>)}</div>
      <div className="bg-white border rounded-xl overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Rang</th><th className="p-3">Élève</th>{res.subjects.map((s:any)=><th key={s.id} className="p-3 whitespace-nowrap">{s.name}<div className="text-xs font-normal">coef. {s.coef}</div></th>)}<th className="p-3">Moyenne</th></tr></thead>
        <tbody>{[...res.students].sort((a:any,b:any)=>(a.rank??999)-(b.rank??999)).map((s:any)=><tr key={s.id} className="border-t"><td className="p-3 font-medium">{s.rank??'—'}</td><td className="p-3 whitespace-nowrap"><a className="text-blue-700" href={`#/students/${s.id}`}>{s.last_name} {s.first_name}</a></td>{res.subjects.map((x:any)=><td key={x.id} className={`p-3 ${s.subjects[x.id]!=null&&s.subjects[x.id]<10?'text-red-600':''}`}>{s.subjects[x.id]??'—'}</td>)}<td className={`p-3 font-bold ${s.average!=null&&s.average<10?'text-red-600':''}`}>{s.average??'—'}</td></tr>)}</tbody></table></div></>}
      {!res&&!err&&<p className="text-sm text-slate-500">Chargement…</p>}</div>}
    {sheet&&<GradeSheet id={sheet} canEdit={w} onClose={()=>setSheet(null)} onSaved={()=>{setSheet(null);loadList();}}/>}
    {nf&&<Modal t="Nouvelle évaluation" onClose={()=>setNf(null)}><div className="grid sm:grid-cols-2 gap-3">
      <Field l="Matière *"><select className={inp} value={nf.subject_id} onChange={e=>setNf({...nf,subject_id:e.target.value})}><option value="">Choisir…</option>{subs.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field l="Type *"><select className={inp} value={nf.type} onChange={e=>setNf({...nf,type:e.target.value})}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field l="Période *"><select className={inp} value={nf.period} onChange={e=>setNf({...nf,period:e.target.value})}>{Array.from({length:np},(_,i)=><option key={i} value={i+1}>P{i+1}</option>)}</select></Field>
      <Field l="Date"><input type="date" className={inp} value={nf.date} onChange={e=>setNf({...nf,date:e.target.value})}/></Field>
      <Field l="Barème"><input type="number" min="1" className={inp} value={nf.scale} onChange={e=>setNf({...nf,scale:e.target.value})}/></Field>
      <Field l="Coefficient"><input type="number" min="0.5" step="0.5" className={inp} value={nf.coefficient} onChange={e=>setNf({...nf,coefficient:e.target.value})}/></Field>
      <div className="sm:col-span-2"><Field l="Titre"><input className={inp} value={nf.title} onChange={e=>setNf({...nf,title:e.target.value})}/></Field></div></div>
      <div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={()=>setNf(null)}>Annuler</Btn><Btn disabled={!nf.subject_id} onClick={create}>Créer</Btn></div></Modal>}</div>;}
