import {useEffect,useState} from 'react';
import {api} from '../api';

type Plan = {id:number;code:string;name:string;price_month:number|null;price_meal:number|null;active:number};
type Sub = {id:number;student_name:string;plan_name:string;start_date:string;end_date:string|null};

export default function Canteen() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [err, setErr] = useState('');
  const [showSub, setShowSub] = useState(false);
  const [newSub, setNewSub] = useState({student_id:'', plan_id:'', start_date:''});
  const [students, setStudents] = useState<any[]>([]);
  useEffect(() => { api('/students').then(setStudents).catch(()=>{}); }, []);
  const createSub = async () => {
    if (!newSub.student_id || !newSub.plan_id) return;
    setErr('');
    try {
      await api('/canteen/subscriptions', {method:'POST', body:newSub});
      setNewSub({student_id:'', plan_id:'', start_date:''});
      setShowSub(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const [showCreate, setShowCreate] = useState(false);
  const [newPlan, setNewPlan] = useState({code:'', name:'', price_month:0, price_meal:0});

  const createPlan = async () => {
    if (!newPlan.code || !newPlan.name) return;
    setErr('');
    try {
      await api('/canteen/plans', {method:'POST', body:newPlan});
      setNewPlan({code:'', name:'', price_month:0, price_meal:0});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try {
      setPlans(await api('/canteen/plans'));
      setSubs(await api('/canteen/subscriptions'));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Cantine</h1>
      <button onClick={()=>setShowSub(!showSub)} className="text-sm bg-blue-700 text-white px-3 py-1 rounded mb-4 ml-2">Nouvel abonnement</button>
      {showSub && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-3 gap-2">
          <select className="border rounded p-2" value={newSub.student_id} onChange={e=>setNewSub({...newSub, student_id:e.target.value})}>
            <option value="">Élève...</option>
            {students.map(s=><option key={s.id} value={s.id}>{s.last_name} {s.first_name}</option>)}
          </select>
          <select className="border rounded p-2" value={newSub.plan_id} onChange={e=>setNewSub({...newSub, plan_id:e.target.value})}>
            <option value="">Formule...</option>
            {plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input className="border rounded p-2" type="date" value={newSub.start_date} onChange={e=>setNewSub({...newSub, start_date:e.target.value})} />
          <button onClick={createSub} className="bg-green-700 text-white rounded p-2 sm:col-span-3">Créer l’abonnement</button>
        </div>
      )}

      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouvelle formule</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <input className="border rounded p-2" placeholder="Code" value={newPlan.code} onChange={e=>setNewPlan({...newPlan, code:e.target.value})} />
          <input className="border rounded p-2" placeholder="Nom" value={newPlan.name} onChange={e=>setNewPlan({...newPlan, name:e.target.value})} />
          <input className="border rounded p-2" type="number" placeholder="Prix mensuel" value={newPlan.price_month || ''} onChange={e=>setNewPlan({...newPlan, price_month:+e.target.value})} />
          <input className="border rounded p-2" type="number" placeholder="Prix repas" value={newPlan.price_meal || ''} onChange={e=>setNewPlan({...newPlan, price_meal:+e.target.value})} />
          <button onClick={createPlan} className="bg-blue-700 text-white rounded p-2 sm:col-span-2">Créer la formule</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Formules ({plans.length})</div>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr><th className="p-2 text-left">Code</th><th>Nom</th><th>Prix mois</th><th>Prix repas</th></tr></thead>
              <tbody>
                {plans.map(p => (
                  <tr key={p.id} className="border-t">
                    <td className="p-2 font-mono text-xs">{p.code}</td>
                    <td>{p.name}</td>
                    <td className="text-right">{p.price_month ?? '—'}</td>
                    <td className="text-right">{p.price_meal ?? '—'}</td>
                  </tr>
                ))}
                {plans.length===0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">Aucune formule</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Abonnements ({subs.length})</div>
          <div className="max-h-[50vh] overflow-auto p-3 space-y-2 text-sm">
            {subs.map(s => (
              <div key={s.id} className="border rounded p-2">
                <div className="font-medium">{s.student_name}</div>
                <div className="text-xs text-slate-600">{s.plan_name} · depuis {s.start_date}{s.end_date ? ` jusqu’au ${s.end_date}` : ''}</div>
              </div>
            ))}
            {subs.length===0 && <p className="text-slate-400 text-xs">Aucun abonnement</p>}
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-400 mt-4">Consultation des formules et abonnements. Menus et facturation via l’API (non relié au module Finance).</p>
    </div>
  );
}
