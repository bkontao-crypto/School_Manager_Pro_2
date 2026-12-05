import {useEffect,useState} from 'react';
import {api} from '../api';

type Ticket = {id:number;title:string;category:string;priority:string;status:string;created_at:string;requester:string};

export default function Tickets() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({title:'', body:'', category:'technique', priority:'normale'});
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    try { setTickets(await api('/tickets')); } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.title || !form.body) return;
    setErr('');
    try {
      await api('/tickets', {method:'POST', body:form});
      setForm({title:'', body:'', category:'technique', priority:'normale'});
      setShowForm(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Tickets d’assistance</h1>
        <button onClick={()=>setShowForm(!showForm)} className="bg-blue-700 text-white text-sm px-3 py-1.5 rounded">Nouveau ticket</button>
      </div>
      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      {showForm && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm space-y-2">
          <input className="w-full border rounded p-2" placeholder="Titre" value={form.title} onChange={e=>setForm({...form, title:e.target.value})} />
          <textarea className="w-full border rounded p-2" rows={3} placeholder="Description" value={form.body} onChange={e=>setForm({...form, body:e.target.value})} />
          <div className="flex gap-2">
            <select className="border rounded p-2" value={form.category} onChange={e=>setForm({...form, category:e.target.value})}>
              <option value="technique">Technique</option>
              <option value="compte">Compte</option>
              <option value="données">Données</option>
              <option value="autre">Autre</option>
            </select>
            <select className="border rounded p-2" value={form.priority} onChange={e=>setForm({...form, priority:e.target.value})}>
              <option value="basse">Basse</option>
              <option value="normale">Normale</option>
              <option value="haute">Haute</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
          <button onClick={create} className="bg-green-700 text-white px-4 py-1.5 rounded text-sm">Créer</button>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-100"><tr><th className="p-2 text-left">Titre</th><th>Catégorie</th><th>Priorité</th><th>Statut</th><th>Demandeur</th></tr></thead>
          <tbody>
            {tickets.map(t => (
              <tr key={t.id} className="border-t">
                <td className="p-2">{t.title}</td>
                <td className="text-xs">{t.category}</td>
                <td className="text-xs">{t.priority}</td>
                <td><span className="text-xs px-1.5 py-0.5 rounded bg-slate-100">{t.status}</span></td>
                <td className="text-xs text-slate-600">{t.requester}</td>
              </tr>
            ))}
            {tickets.length===0 && <tr><td colSpan={5} className="p-4 text-center text-slate-400">Aucun ticket</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400 mt-4">Un demandeur ne voit que ses tickets. Le traitement (assignation, clôture) se fait via l’API ou un écran avancé.</p>
    </div>
  );
}
