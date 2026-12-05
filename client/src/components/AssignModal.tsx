import {useEffect,useState} from 'react';import {api} from '../api';import {Btn,Field,inp,Modal} from './ui';
export default function AssignModal({teacherId,classId,onClose,onSaved}:{teacherId?:number;classId?:number;onClose:()=>void;onSaved:()=>void}){
  const [f,setF]=useState<any>({class_id:classId||'',subject_id:'',teacher_id:teacherId||'',coefficient:'',justification:''});
  const [cls,setCls]=useState<any[]>([]);const [sub,setSub]=useState<any[]>([]);const [tea,setTea]=useState<any[]>([]);const [err,setErr]=useState('');
  useEffect(()=>{if(!classId)api('/classes').then(setCls).catch(()=>{});api('/subjects').then(setSub).catch(()=>{});if(!teacherId)api('/teachers/options').then(setTea).catch(()=>{});},[classId,teacherId]);
  const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
  const save=async()=>{setErr('');if(!f.class_id||!f.subject_id||!f.teacher_id)return setErr('Classe, matière et enseignant requis');
    try{await api('/class-subjects',{method:'POST',body:{class_id:+f.class_id,subject_id:+f.subject_id,teacher_id:+f.teacher_id,coefficient:f.coefficient?+f.coefficient:undefined,justification:f.justification||undefined}});onSaved();}catch(e:any){setErr(e.message);}};
  return <Modal t="Affecter une matière" onClose={onClose}><div className="space-y-3">
    {!classId&&<Field l="Classe (année en cours)"><select className={inp} value={f.class_id} onChange={set('class_id')}><option value="">Choisir…</option>{cls.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
    <Field l="Matière"><select className={inp} value={f.subject_id} onChange={set('subject_id')}><option value="">Choisir…</option>{sub.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
    {!teacherId&&<Field l="Enseignant"><select className={inp} value={f.teacher_id} onChange={set('teacher_id')}><option value="">Choisir…</option>{tea.map(t=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}</select></Field>}
    <Field l="Coefficient spécifique (optionnel)"><input type="number" min="0" step="0.5" className={inp} value={f.coefficient} onChange={set('coefficient')}/></Field>
    <Field l="Justification (si une autre personne enseigne déjà cette matière)"><input className={inp} value={f.justification} onChange={set('justification')}/></Field>
    {err&&<p className="text-sm text-red-600">{err}</p>}</div>
    <div className="flex gap-2 justify-end mt-4"><Btn kind="ghost" onClick={onClose}>Annuler</Btn><Btn onClick={save}>Affecter</Btn></div></Modal>;}
