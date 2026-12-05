import {useState} from 'react';import {api,setToken} from '../api';import type {Me} from '../App';
export default function Login({onLogin}:{onLogin:(m:Me)=>void}){
  const [u,setU]=useState('');const [p,setP]=useState('');const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
  const submit=async()=>{setErr('');setBusy(true);try{const r=await api('/auth/login',{method:'POST',body:{username:u,password:p}});setToken(r.token);onLogin(await api<Me>('/auth/me'));}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
  return <div className="min-h-screen flex items-center justify-center p-4 bg-blue-900">
    <div className="w-full max-w-sm bg-white rounded-xl shadow-lg p-6 space-y-4" onKeyDown={e=>e.key==='Enter'&&submit()}>
      <h1 className="text-xl font-bold text-blue-900">School Manager Pro</h1>
      <input className="w-full border rounded-lg p-3" placeholder="Identifiant" value={u} onChange={e=>setU(e.target.value)} autoFocus/>
      <input className="w-full border rounded-lg p-3" type="password" placeholder="Mot de passe" value={p} onChange={e=>setP(e.target.value)}/>
      {err&&<p className="text-sm text-red-600">{err}</p>}
      <button disabled={busy} onClick={submit} className="w-full bg-blue-700 text-white rounded-lg p-3 font-medium disabled:opacity-50">{busy?'Connexion…':'Se connecter'}</button>
    </div></div>;}
