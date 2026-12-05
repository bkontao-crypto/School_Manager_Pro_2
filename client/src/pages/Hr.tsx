import {useEffect,useState} from 'react';
import {api} from '../api';

type Employee = {id:number;matricule:string;last_name:string;first_name:string;position:string|null;department:string|null;status:string;hired_at:string|null};

export default function Hr() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [showLeave, setShowLeave] = useState(false);
  const [leave, setLeave] = useState({employee_id:'', start_date:'', end_date:'', type:'CONGE'});
  const createLeave = async () => {
    if (!leave.employee_id || !leave.start_date) return;
    setErr('');
    try {
      await api('/hr/leave-requests', {method:'POST', body:leave});
      setLeave({employee_id:'', start_date:'', end_date:'', type:'CONGE'});
      setShowLeave(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const [showCreate, setShowCreate] = useState(false);
  const [newEmp, setNewEmp] = useState({last_name:'', first_name:'', position:'', department:'', hired_at:''});

  const createEmp = async () => {
    if (!newEmp.last_name || !newEmp.first_name) return;
    setErr('');
    try {
      await api('/hr/employees', {method:'POST', body:newEmp});
      setNewEmp({last_name:'', first_name:'', position:'', department:'', hired_at:''});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const qs = params.toString() ? '?' + params.toString() : '';
      setEmployees(await api(`/hr/employees${qs}`));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, [q, status]);

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Ressources humaines</h1>
      <button onClick={()=>setShowLeave(!showLeave)} className="text-sm bg-blue-700 text-white px-3 py-1 rounded mb-4 ml-2">Demande de congé</button>
      {showLeave && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-3 gap-2">
          <select className="border rounded p-2" value={leave.employee_id} onChange={e=>setLeave({...leave, employee_id:e.target.value})}>
            <option value="">Employé...</option>
            {employees.map(e=><option key={e.id} value={e.id}>{e.last_name} {e.first_name}</option>)}
          </select>
          <input className="border rounded p-2" type="date" value={leave.start_date} onChange={e=>setLeave({...leave, start_date:e.target.value})} />
          <input className="border rounded p-2" type="date" value={leave.end_date} onChange={e=>setLeave({...leave, end_date:e.target.value})} />
          <button onClick={createLeave} className="bg-green-700 text-white rounded p-2 sm:col-span-3">Créer la demande</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      
      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouveau dossier</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <input className="border rounded p-2" placeholder="Nom" value={newEmp.last_name} onChange={e=>setNewEmp({...newEmp, last_name:e.target.value})} />
          <input className="border rounded p-2" placeholder="Prénom" value={newEmp.first_name} onChange={e=>setNewEmp({...newEmp, first_name:e.target.value})} />
          <input className="border rounded p-2" placeholder="Fonction" value={newEmp.position} onChange={e=>setNewEmp({...newEmp, position:e.target.value})} />
          <input className="border rounded p-2" placeholder="Service" value={newEmp.department} onChange={e=>setNewEmp({...newEmp, department:e.target.value})} />
          <input className="border rounded p-2" type="date" value={newEmp.hired_at} onChange={e=>setNewEmp({...newEmp, hired_at:e.target.value})} />
          <button onClick={createEmp} className="bg-blue-700 text-white rounded p-2">Créer le dossier</button>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <input className="border rounded p-2 flex-1" placeholder="Rechercher (nom, matricule)..." value={q} onChange={e=>setQ(e.target.value)} />
        <select className="border rounded p-2" value={status} onChange={e=>setStatus(e.target.value)}>
          <option value="">Tous statuts</option>
          <option value="actif">Actif</option>
          <option value="suspendu">Suspendu</option>
          <option value="parti">Parti</option>
        </select>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-100"><tr><th className="p-2 text-left">Matricule</th><th>Nom</th><th>Fonction</th><th>Service</th><th>Statut</th><th>Embauche</th></tr></thead>
          <tbody>
            {employees.map(e => (
              <tr key={e.id} className="border-t">
                <td className="p-2 font-mono text-xs">{e.matricule}</td>
                <td>{e.last_name} {e.first_name}</td>
                <td className="text-xs">{e.position || '—'}</td>
                <td className="text-xs text-slate-600">{e.department || '—'}</td>
                <td><span className={`text-xs px-1.5 py-0.5 rounded ${e.status==='actif'?'bg-green-100 text-green-800':e.status==='suspendu'?'bg-orange-100':'bg-slate-100'}`}>{e.status}</span></td>
                <td className="text-xs">{e.hired_at || '—'}</td>
              </tr>
            ))}
            {employees.length===0 && <tr><td colSpan={6} className="p-4 text-center text-slate-400">Aucun dossier</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400 mt-4">Consultation des dossiers. Contrats, congés et paie via l’API ou un écran avancé (données sensibles protégées).</p>
    </div>
  );
}
