import {useEffect,useState} from 'react';
import {api} from '../api';

type Meeting = {id:number;title:string;kind:string;starts_at:string;ends_at:string;status:string;location:string|null};

export default function Meetings() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [err, setErr] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newM, setNewM] = useState({title:'', kind:'autre', starts_at:'', ends_at:'', location:''});
  const createM = async () => {
    if (!newM.title || !newM.starts_at || !newM.ends_at) return;
    setErr('');
    try {
      await api('/meetings', {method:'POST', body:newM});
      setNewM({title:'', kind:'autre', starts_at:'', ends_at:'', location:''});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try { setMeetings(await api('/meetings')); } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const format = (iso:string) => iso ? iso.replace('T',' ').slice(0,16) : '—';

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Réunions</h1>
      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouvelle réunion</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm space-y-2">
          <input className="w-full border rounded p-2" placeholder="Titre" value={newM.title} onChange={e=>setNewM({...newM, title:e.target.value})} />
          <div className="grid sm:grid-cols-2 gap-2">
            <select className="border rounded p-2" value={newM.kind} onChange={e=>setNewM({...newM, kind:e.target.value})}>
              <option value="conseil_classe">Conseil de classe</option>
              <option value="pédagogique">Pédagogique</option>
              <option value="parents">Parents</option>
              <option value="administrative">Administrative</option>
              <option value="autre">Autre</option>
            </select>
            <input className="border rounded p-2" placeholder="Lieu" value={newM.location} onChange={e=>setNewM({...newM, location:e.target.value})} />
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <input className="border rounded p-2" type="datetime-local" value={newM.starts_at} onChange={e=>setNewM({...newM, starts_at:e.target.value})} />
            <input className="border rounded p-2" type="datetime-local" value={newM.ends_at} onChange={e=>setNewM({...newM, ends_at:e.target.value})} />
          </div>
          <button onClick={createM} className="bg-blue-700 text-white rounded px-4 py-1.5">Créer</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-100"><tr><th className="p-2 text-left">Titre</th><th>Type</th><th>Début</th><th>Fin</th><th>Statut</th><th>Lieu</th></tr></thead>
          <tbody>
            {meetings.map(m => (
              <tr key={m.id} className="border-t">
                <td className="p-2">{m.title}</td>
                <td className="text-xs">{m.kind}</td>
                <td className="text-xs">{format(m.starts_at)}</td>
                <td className="text-xs">{format(m.ends_at)}</td>
                <td><span className="text-xs px-1.5 py-0.5 rounded bg-slate-100">{m.status}</span></td>
                <td className="text-xs text-slate-600">{m.location || '—'}</td>
              </tr>
            ))}
            {meetings.length===0 && <tr><td colSpan={6} className="p-4 text-center text-slate-400">Aucune réunion</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400 mt-4">Consultation des réunions auxquelles vous participez ou que vous organisez. Planification et procès-verbal via l’API.</p>
    </div>
  );
}
