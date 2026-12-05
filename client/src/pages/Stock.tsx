import {useEffect,useState} from 'react';
import {api} from '../api';

type Item = {id:number;code:string;name:string;unit:string;quantity:number;min_threshold:number;category:string|null;low?:boolean};

export default function Stock() {
  const [items, setItems] = useState<Item[]>([]);
  const [alerts, setAlerts] = useState<Item[]>([]);
  const [val, setVal] = useState<any>(null);
  useEffect(() => { api('/stock/valuation').then(setVal).catch(()=>{}); }, []);

  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [move, setMove] = useState({itemId:'', type:'entrée', quantity:1, reason:''});
  const [showCreate, setShowCreate] = useState(false);
  const [newItem, setNewItem] = useState({code:'', name:'', unit:'unité', min_threshold:0, category:''});

  const createItem = async () => {
    if (!newItem.code || !newItem.name) return;
    setErr('');
    try {
      await api('/stock/items', {method:'POST', body:newItem});
      setNewItem({code:'', name:'', unit:'unité', min_threshold:0, category:''});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try {
      const params = q ? `?q=${encodeURIComponent(q)}` : '';
      setItems(await api(`/stock/items${params}`));
      setAlerts(await api('/stock/alerts'));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, [q]);

  const doMove = async () => {
    if (!move.itemId || !move.quantity) return;
    setErr('');
    try {
      await api(`/stock/items/${move.itemId}/movements`, {method:'POST', body:{type:move.type, quantity:move.quantity, reason:move.reason}});
      setMove({itemId:'', type:'entrée', quantity:1, reason:''});
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Gestion des stocks</h1>
      {val && <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4 text-sm">Valorisation totale : <b>{val.total?.toFixed?.(2) || val.total || '—'}</b> ({val.without_cost || 0} articles sans coût)</div>}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      {alerts.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded p-3 mb-4 text-sm">
          <b>Alertes de seuil ({alerts.length})</b>
          <ul className="mt-1 list-disc list-inside">
            {alerts.slice(0,5).map(a => <li key={a.id}>{a.name} ({a.code}) : {a.quantity} {a.unit} (seuil {a.min_threshold})</li>)}
          </ul>
        </div>
      )}

      
      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouvel article</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <input className="border rounded p-2" placeholder="Code (ex: CRAIE)" value={newItem.code} onChange={e=>setNewItem({...newItem, code:e.target.value.toUpperCase()})} />
          <input className="border rounded p-2" placeholder="Nom" value={newItem.name} onChange={e=>setNewItem({...newItem, name:e.target.value})} />
          <input className="border rounded p-2" placeholder="Unité" value={newItem.unit} onChange={e=>setNewItem({...newItem, unit:e.target.value})} />
          <input className="border rounded p-2" type="number" placeholder="Seuil" value={newItem.min_threshold} onChange={e=>setNewItem({...newItem, min_threshold:+e.target.value})} />
          <input className="border rounded p-2 sm:col-span-2" placeholder="Catégorie (optionnel)" value={newItem.category} onChange={e=>setNewItem({...newItem, category:e.target.value})} />
          <button onClick={createItem} className="bg-blue-700 text-white rounded p-2 sm:col-span-2">Créer l’article</button>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <input className="border rounded p-2 flex-1" placeholder="Rechercher un article..." value={q} onChange={e=>setQ(e.target.value)} />
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden mb-6">
        <table className="w-full text-sm">
          <thead className="bg-slate-100"><tr><th className="p-2 text-left">Code</th><th>Nom</th><th>Qté</th><th>Seuil</th><th>Catégorie</th></tr></thead>
          <tbody>
            {items.map(it => (
              <tr key={it.id} className={`border-t ${it.low ? 'bg-orange-50' : ''}`}>
                <td className="p-2 font-mono text-xs">{it.code}</td>
                <td>{it.name}</td>
                <td className="text-right">{it.quantity} {it.unit}</td>
                <td className="text-right">{it.min_threshold}</td>
                <td className="text-xs text-slate-500">{it.category || '—'}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-slate-400">Aucun article</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-3">Mouvement rapide</h2>
        <div className="grid sm:grid-cols-4 gap-2 text-sm">
          <select className="border rounded p-2" value={move.itemId} onChange={e=>setMove({...move, itemId:e.target.value})}>
            <option value="">Article...</option>
            {items.map(it => <option key={it.id} value={it.id}>{it.code} — {it.name}</option>)}
          </select>
          <select className="border rounded p-2" value={move.type} onChange={e=>setMove({...move, type:e.target.value})}>
            <option value="entrée">Entrée</option>
            <option value="sortie">Sortie</option>
            <option value="ajustement">Ajustement</option>
          </select>
          <input className="border rounded p-2" type="number" min="0" step="0.001" value={move.quantity} onChange={e=>setMove({...move, quantity:+e.target.value})} />
          <input className="border rounded p-2" placeholder="Motif (obligatoire pour sortie)" value={move.reason} onChange={e=>setMove({...move, reason:e.target.value})} />
        </div>
        <button onClick={doMove} disabled={!move.itemId} className="mt-3 bg-blue-700 text-white rounded px-4 py-2 text-sm disabled:opacity-50">Enregistrer le mouvement</button>
      </div>
    </div>
  );
}
