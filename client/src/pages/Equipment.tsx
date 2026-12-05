import {useEffect,useState} from 'react';
import {api} from '../api';

type Eq = {id:number;code:string;name:string;location:string|null;status:string};

export default function Equipment() {
  const [items, setItems] = useState<Eq[]>([]);
  const [err, setErr] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({code:'', name:'', location:''});

  const load = async () => {
    try { setItems(await api('/equipment')); } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.code || !form.name) return;
    setErr('');
    try {
      await api('/equipment', {method:'POST', body:form});
      setForm({code:'', name:'', location:''});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Équipements</h1>
        <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded">Nouvel équipement</button>
      </div>
      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-3 gap-2">
          <input className="border rounded p-2" placeholder="Code" value={form.code} onChange={e=>setForm({...form, code:e.target.value.toUpperCase()})} />
          <input className="border rounded p-2" placeholder="Nom" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} />
          <input className="border rounded p-2" placeholder="Localisation" value={form.location} onChange={e=>setForm({...form, location:e.target.value})} />
          <button onClick={create} className="bg-blue-700 text-white rounded p-2 sm:col-span-3">Créer</button>
        </div>
      )}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-100"><tr><th className="p-2 text-left">Code</th><th>Nom</th><th>Localisation</th><th>Statut</th></tr></thead>
          <tbody>
            {items.map(i => (
              <tr key={i.id} className="border-t">
                <td className="p-2 font-mono text-xs">{i.code}</td>
                <td>{i.name}</td>
                <td className="text-xs text-slate-600">{i.location || '—'}</td>
                <td><span className="text-xs px-1.5 py-0.5 rounded bg-slate-100">{i.status}</span></td>
              </tr>
            ))}
            {items.length===0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">Aucun équipement</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
