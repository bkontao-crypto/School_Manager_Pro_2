import {useEffect,useState} from 'react';
import {api} from '../api';

type Vehicle = {id:number;plate:string;label:string;capacity:number;status:string;insurance_expiry:string|null;inspection_expiry:string|null};
type Route = {id:number;name:string;vehicle_label:string|null;departure_time:string|null;stops:number};

export default function Transport() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [err, setErr] = useState('');
  const [showRoute, setShowRoute] = useState(false);
  const [newRoute, setNewRoute] = useState({name:'', departure_time:''});
  const createRoute = async () => {
    if (!newRoute.name) return;
    setErr('');
    try {
      await api('/transport/routes', {method:'POST', body:newRoute});
      setNewRoute({name:'', departure_time:''});
      setShowRoute(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const [showCreate, setShowCreate] = useState(false);
  const [newVeh, setNewVeh] = useState({plate:'', label:'', capacity:30});

  const createVeh = async () => {
    if (!newVeh.plate || !newVeh.label) return;
    setErr('');
    try {
      await api('/transport/vehicles', {method:'POST', body:newVeh});
      setNewVeh({plate:'', label:'', capacity:30});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try {
      setVehicles(await api('/transport/vehicles'));
      setRoutes(await api('/transport/routes'));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Transport scolaire</h1>
      <button onClick={()=>setShowRoute(!showRoute)} className="text-sm bg-blue-700 text-white px-3 py-1 rounded mb-4 ml-2">Nouvelle tournée</button>
      {showRoute && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <input className="border rounded p-2" placeholder="Nom de la tournée" value={newRoute.name} onChange={e=>setNewRoute({...newRoute, name:e.target.value})} />
          <input className="border rounded p-2" type="time" value={newRoute.departure_time} onChange={e=>setNewRoute({...newRoute, departure_time:e.target.value})} />
          <button onClick={createRoute} className="bg-green-700 text-white rounded p-2 sm:col-span-2">Créer la tournée</button>
        </div>
      )}

      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouveau véhicule</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <input className="border rounded p-2" placeholder="Immatriculation" value={newVeh.plate} onChange={e=>setNewVeh({...newVeh, plate:e.target.value.toUpperCase()})} />
          <input className="border rounded p-2" placeholder="Désignation" value={newVeh.label} onChange={e=>setNewVeh({...newVeh, label:e.target.value})} />
          <input className="border rounded p-2" type="number" placeholder="Capacité" value={newVeh.capacity} onChange={e=>setNewVeh({...newVeh, capacity:+e.target.value})} />
          <button onClick={createVeh} className="bg-blue-700 text-white rounded p-2">Créer le véhicule</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Véhicules ({vehicles.length})</div>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr><th className="p-2 text-left">Immat.</th><th>Désignation</th><th>Places</th><th>Statut</th></tr></thead>
              <tbody>
                {vehicles.map(v => (
                  <tr key={v.id} className="border-t">
                    <td className="p-2 font-mono text-xs">{v.plate}</td>
                    <td>{v.label}</td>
                    <td className="text-right">{v.capacity}</td>
                    <td><span className={`text-xs px-1.5 py-0.5 rounded ${v.status==='actif'?'bg-green-100':'bg-orange-100'}`}>{v.status}</span></td>
                  </tr>
                ))}
                {vehicles.length===0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">Aucun véhicule</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Tournées ({routes.length})</div>
          <div className="max-h-[60vh] overflow-auto p-3 space-y-2 text-sm">
            {routes.map(r => (
              <div key={r.id} className="border rounded p-2">
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-slate-600">{r.vehicle_label || 'Sans véhicule'} · {r.departure_time || '—'} · {r.stops || 0} arrêt(s)</div>
              </div>
            ))}
            {routes.length===0 && <p className="text-slate-400 text-xs">Aucune tournée</p>}
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-400 mt-4">Consultation des véhicules et tournées. Gestion des affectations et alertes via l’API ou un écran avancé.</p>
    </div>
  );
}
