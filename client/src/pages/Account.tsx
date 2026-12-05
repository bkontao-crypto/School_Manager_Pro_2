import {useState} from 'react';import {api} from '../api';import type {Me} from '../App';import {Btn,Field,inp} from '../components/ui';
export default function Account({me}:{me:Me}){
  const [f,setF]=useState({current:'',password:'',confirm:''});const [err,setErr]=useState('');const [ok,setOk]=useState(false);const [busy,setBusy]=useState(false);
  const save=async()=>{setErr('');setOk(false);if(f.password.length<8)return setErr('Nouveau mot de passe : 8 caractères minimum.');if(f.password!==f.confirm)return setErr('La confirmation ne correspond pas au nouveau mot de passe.');
    setBusy(true);try{await api('/auth/password',{method:'PUT',body:{current:f.current,password:f.password}});setOk(true);setF({current:'',password:'',confirm:''});}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
  return <div className="max-w-md space-y-3"><h1 className="font-semibold">Mon compte</h1><p className="text-sm text-slate-500">{me.full_name} · {me.role}</p>
    <Field l="Mot de passe actuel"><input type="password" autoComplete="current-password" className={inp} value={f.current} onChange={e=>setF({...f,current:e.target.value})}/></Field>
    <Field l="Nouveau mot de passe (8 caractères min.)"><input type="password" autoComplete="new-password" className={inp} value={f.password} onChange={e=>setF({...f,password:e.target.value})}/></Field>
    <Field l="Confirmer le nouveau mot de passe"><input type="password" autoComplete="new-password" className={inp} value={f.confirm} onChange={e=>setF({...f,confirm:e.target.value})}/></Field>
    {err&&<p className="text-sm text-red-600">{err}</p>}{ok&&<p className="text-sm text-green-700">Mot de passe modifié.</p>}<Btn disabled={busy} onClick={save}>{busy?'Enregistrement…':'Changer le mot de passe'}</Btn></div>;}
