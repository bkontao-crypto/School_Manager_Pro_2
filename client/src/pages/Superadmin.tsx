import {useEffect,useState} from 'react';

type Tenant = {id:number;slug:string;name:string;timezone:string;status:string;expires_at:string|null;pack_id:number|null;features:any};
type Pack = {id:number;code:string;name:string;price_monthly:number|null};

const api = async (path:string, opts:any={}) => {
  const token = localStorage.getItem('sa_token') || '';
  const r = await fetch('/api/superadmin' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (!r.ok) { const e = await r.json().catch(()=>({error:r.statusText})); throw new Error(e.error || 'Erreur'); }
  return r.json();
};

const reload = () => window.location.reload();
export default function Superadmin() {
  const [me, setMe] = useState<any>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState({email:'', password:''});
  const [newTenant, setNewTenant] = useState({slug:'', name:'', features:{ai_assistant:false, messaging_video:false}});
  const [selected, setSelected] = useState<number|null>(null);

  const load = async () => {
    try {
      const m = await api('/me'); setMe(m);
      setTenants(await api('/tenants'));
      setPacks(await api('/packs'));
      setAudit(await api('/audit'));
    } catch(e:any) { setMe(null); setErr(e.message); }
  };
  useEffect(() => { if (localStorage.getItem('sa_token')) load(); }, []);

  const doLogin = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api('/login', {method:'POST', body:login});
      localStorage.setItem('sa_token', r.token);
      await load();
    } catch(e:any) { setErr(e.message); } finally { setBusy(false); }
  };

  const logout = () => { localStorage.removeItem('sa_token'); setMe(null); setTenants([]); };

  
  const [newPack, setNewPack] = useState({code:'', name:'', price_monthly:0});
  const createPack = async () => {
    setBusy(true); setErr('');
    try {
      await api('/packs', {method:'POST', body:newPack});
      setNewPack({code:'', name:'', price_monthly:0});
      await load();
    } catch(e:any) { setErr(e.message); } finally { setBusy(false); }
  };

  const createTenant = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api('/tenants', {method:'POST', body:newTenant});
      alert(`Établissement créé.\nAdmin : admin\nMot de passe provisoire : ${r.admin_password_provisoire}\n(à communiquer une seule fois)`);
      setNewTenant({slug:'', name:'', features:{ai_assistant:false, messaging_video:false}});
      await load();
    } catch(e:any) { setErr(e.message); } finally { setBusy(false); }
  };

  const setFeatures = async (id:number, features:any) => {
    try { await api(`/tenants/${id}/features`, {method:'POST', body:{features}}); await load(); }
    catch(e:any) { setErr(e.message); }
  };

  const setStatus = async (id:number, status:string) => {
    const reason = status === 'suspendu' || status === 'resilie' ? prompt('Motif (optionnel)') || '' : '';
    try { await api(`/tenants/${id}/status`, {method:'POST', body:{status, reason}}); await load(); }
    catch(e:any) { setErr(e.message); }
  };

  if (!me) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <div className="bg-white rounded-xl shadow-xl p-8 w-full max-w-sm space-y-4">
        <button onClick={reload} className="text-sm bg-slate-700 text-white px-3 py-1 rounded mb-4">Actualiser</button><h1 className="text-xl font-bold text-slate-800">Superadmin · School Manager Pro</h1>
        <input className="w-full border rounded p-3" placeholder="E-mail" value={login.email} onChange={e=>setLogin({...login, email:e.target.value})} />
        <input className="w-full border rounded p-3" type="password" placeholder="Mot de passe" value={login.password} onChange={e=>setLogin({...login, password:e.target.value})} />
        {err && <p className="text-red-600 text-sm">{err}</p>}
        <button disabled={busy} onClick={doLogin} className="w-full bg-blue-700 text-white rounded p-3 font-medium disabled:opacity-50">Se connecter</button>
        <p className="text-xs text-slate-500 text-center">Accès plateforme uniquement</p>
      </div>
    </div>
  );

  const t = tenants.find(x => x.id === selected);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
        <div><b>Superadmin</b> · {me.full_name || me.email}</div>
        <button onClick={logout} className="text-sm bg-white/10 px-3 py-1 rounded">Déconnexion</button>
      </header>
      <div className="p-6 max-w-7xl mx-auto grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <h2 className="font-semibold text-lg">Établissements ({tenants.length})</h2>
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-100"><tr><th className="p-3 text-left">Nom</th><th>Slug</th><th>Statut</th><th>Expire</th><th>Actions</th></tr></thead>
              <tbody>
                {tenants.map(tn => (
                  <tr key={tn.id} className={`border-t hover:bg-slate-50 ${selected===tn.id?'bg-blue-50':''}`}>
                    <td className="p-3">{tn.name}</td>
                    <td className="font-mono text-xs">{tn.slug}</td>
                    <td><span className={`px-2 py-0.5 rounded text-xs ${tn.status==='actif'?'bg-green-100 text-green-800':tn.status==='suspendu'?'bg-orange-100':'bg-red-100'}`}>{tn.status}</span></td>
                    <td className="text-xs">{tn.expires_at ? tn.expires_at.slice(0,10) : '—'}</td>
                    <td className="space-x-1">
                      <button onClick={()=>setSelected(tn.id)} className="text-blue-600 text-xs">Détail</button>
                      {tn.status!=='actif' && <button onClick={()=>setStatus(tn.id,'actif')} className="text-green-600 text-xs">Activer</button>}
                      {tn.status==='actif' && <button onClick={()=>setStatus(tn.id,'suspendu')} className="text-orange-600 text-xs">Suspendre</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="font-semibold mb-3">Nouvel établissement</h3>
            <input className="w-full border rounded p-2 mb-2" placeholder="Slug (ex: lycee-bamako)" value={newTenant.slug} onChange={e=>setNewTenant({...newTenant, slug:e.target.value})} />
            <input className="w-full border rounded p-2 mb-2" placeholder="Nom complet" value={newTenant.name} onChange={e=>setNewTenant({...newTenant, name:e.target.value})} />
            <label className="flex items-center gap-2 text-sm mb-1"><input type="checkbox" checked={newTenant.features.ai_assistant} onChange={e=>setNewTenant({...newTenant, features:{...newTenant.features, ai_assistant:e.target.checked}})} /> Assistant IA</label>
            <label className="flex items-center gap-2 text-sm mb-3"><input type="checkbox" checked={newTenant.features.messaging_video} onChange={e=>setNewTenant({...newTenant, features:{...newTenant.features, messaging_video:e.target.checked}})} /> Messagerie vidéo</label>
            <button disabled={busy || !newTenant.slug || !newTenant.name} onClick={createTenant} className="w-full bg-blue-700 text-white rounded p-2 text-sm disabled:opacity-50">Créer</button>
          </div>
          
          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="font-semibold mb-3">Packs</h3>
            <div className="text-xs space-y-1 mb-3 max-h-32 overflow-auto">
              {packs.map(p => <div key={p.id} className="flex justify-between"><span>{p.name} ({p.code})</span><span>{p.price_monthly ?? '—'} FCFA</span></div>)}
            </div>
            <input className="w-full border rounded p-2 mb-1 text-sm" placeholder="Code" value={newPack.code} onChange={e=>setNewPack({...newPack, code:e.target.value})} />
            <input className="w-full border rounded p-2 mb-1 text-sm" placeholder="Nom" value={newPack.name} onChange={e=>setNewPack({...newPack, name:e.target.value})} />
            <input className="w-full border rounded p-2 mb-2 text-sm" type="number" placeholder="Prix mensuel" value={newPack.price_monthly || ''} onChange={e=>setNewPack({...newPack, price_monthly:+e.target.value})} />
            <button disabled={busy || !newPack.code || !newPack.name} onClick={createPack} className="w-full bg-slate-700 text-white rounded p-2 text-sm disabled:opacity-50">Créer pack</button>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="font-semibold mb-3">Journal plateforme (récent)</h3>
            <div className="text-xs space-y-1 max-h-48 overflow-auto font-mono">
              {audit.slice(0,15).map((a:any) => <div key={a.id} className="border-b py-1">{a.created_at?.slice(0,16)} · {a.action} · {a.actor || '—'}</div>)}
              {audit.length===0 && <div className="text-slate-400">Aucune entrée</div>}
            </div>
          </div>

          {t && (
            <div className="bg-white rounded-lg shadow p-4 text-sm">
              <h3 className="font-semibold mb-2">{t.name}</h3>
              <p className="text-xs text-slate-500 mb-3">Slug : {t.slug} · ID {t.id}</p>
              <div className="space-y-2">
                <label className="flex items-center gap-2"><input type="checkbox" checked={!!t.features?.ai_assistant} onChange={e=>setFeatures(t.id, {...t.features, ai_assistant:e.target.checked})} /> Assistant IA scolaire</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={!!t.features?.messaging_video} onChange={e=>setFeatures(t.id, {...t.features, messaging_video:e.target.checked})} /> Messagerie vidéo</label>
              </div>
              <div className="mt-4 space-x-2">
                <button onClick={()=>setStatus(t.id,'actif')} className="text-xs bg-green-100 px-2 py-1 rounded">Activer</button>
                <button onClick={()=>setStatus(t.id,'suspendu')} className="text-xs bg-orange-100 px-2 py-1 rounded">Suspendre</button>
                <button onClick={()=>setStatus(t.id,'resilie')} className="text-xs bg-red-100 px-2 py-1 rounded">Résilier</button>
              </div>
            </div>
          )}
        </div>
      </div>
      {err && <div className="fixed bottom-4 right-4 bg-red-600 text-white px-4 py-2 rounded shadow">{err}</div>}
    </div>
  );
}
