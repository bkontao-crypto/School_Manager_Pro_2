import {useEffect,useState} from 'react';
import {api} from '../api';

type Entry = {id:number;day:number;start_time:string;end_time:string;class:string;subject:string;teacher:string;room:string|null};
const DAYS = ['','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];

export default function Timetable() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [err, setErr] = useState('');
  const [filterDay, setFilterDay] = useState<number|''>('');

  const load = async () => {
    try {
      const q = filterDay ? `?day=${filterDay}` : '';
      setEntries(await api(`/timetable/entries${q}`));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, [filterDay]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({class_id:'', subject_id:'', teacher_id:'', day:1, start_time:'08:00', end_time:'09:00', room:''});
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);

  useEffect(() => {
    api('/classes').then(setClasses).catch(()=>{});
    api('/subjects').then(setSubjects).catch(()=>{});
    api('/teachers').then(setTeachers).catch(()=>{});
  }, []);

  
  const generate = async () => {
    setErr('');
    try {
      await api('/timetable/generate', {method:'POST', body:{dry_run:false}});
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const createEntry = async () => {
    if (!form.class_id || !form.subject_id || !form.teacher_id) return;
    setErr('');
    try {
      await api('/timetable/entries', {method:'POST', body:{
        class_id: +form.class_id, subject_id: +form.subject_id, teacher_id: +form.teacher_id,
        day: form.day, start_time: form.start_time, end_time: form.end_time, room: form.room || null
      }});
      setShowForm(false);
      setForm({class_id:'', subject_id:'', teacher_id:'', day:1, start_time:'08:00', end_time:'09:00', room:''});
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const byDay = DAYS.map((name, i) => ({
    day: i,
    name,
    items: entries.filter(e => e.day === i).sort((a,b) => a.start_time.localeCompare(b.start_time))
  })).filter(d => d.day >= 1 && d.day <= 6);

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-4">
      <button onClick={()=>setShowForm(!showForm)} className="text-sm bg-blue-700 text-white px-3 py-1 rounded">Ajouter une séance</button>
      <button onClick={generate} className="text-sm bg-purple-700 text-white px-3 py-1 rounded ml-2">Générer automatiquement</button>

      {showForm && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <select className="border rounded p-2" value={form.class_id} onChange={e=>setForm({...form, class_id:e.target.value})}>
            <option value="">Classe...</option>
            {classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="border rounded p-2" value={form.subject_id} onChange={e=>setForm({...form, subject_id:e.target.value})}>
            <option value="">Matière...</option>
            {subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="border rounded p-2" value={form.teacher_id} onChange={e=>setForm({...form, teacher_id:e.target.value})}>
            <option value="">Enseignant...</option>
            {teachers.map(t=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}
          </select>
          <select className="border rounded p-2" value={form.day} onChange={e=>setForm({...form, day:+e.target.value})}>
            {DAYS.slice(1,7).map((d,i)=><option key={i+1} value={i+1}>{d}</option>)}
          </select>
          <input className="border rounded p-2" type="time" value={form.start_time} onChange={e=>setForm({...form, start_time:e.target.value})} />
          <input className="border rounded p-2" type="time" value={form.end_time} onChange={e=>setForm({...form, end_time:e.target.value})} />
          <input className="border rounded p-2 sm:col-span-2" placeholder="Salle (optionnel)" value={form.room} onChange={e=>setForm({...form, room:e.target.value})} />
          <button onClick={createEntry} className="bg-green-700 text-white rounded p-2 sm:col-span-2">Enregistrer la séance</button>
        </div>
      )}

        <h1 className="text-xl font-bold">Emploi du temps</h1>
        <select className="border rounded p-2 text-sm" value={filterDay} onChange={e=>setFilterDay(e.target.value ? +e.target.value : '')}>
          <option value="">Tous les jours</option>
          {DAYS.slice(1,7).map((d,i)=><option key={i+1} value={i+1}>{d}</option>)}
        </select>
      </div>
      {err && <p className="text-red-600 text-sm mb-4">{err}</p>}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {byDay.map(d => (
          <div key={d.day} className="bg-white rounded-lg shadow p-3">
            <h2 className="font-semibold mb-2 text-blue-900">{d.name}</h2>
            {d.items.length === 0 && <p className="text-xs text-slate-400">Aucune séance</p>}
            <ul className="space-y-2 text-sm">
              {d.items.map(e => (
                <li key={e.id} className="border-l-4 border-blue-500 pl-2 py-1">
                  <div className="font-medium">{e.start_time}–{e.end_time} · {e.subject}</div>
                  <div className="text-xs text-slate-600">{e.class} · {e.teacher}</div>
                  {e.room && <div className="text-xs text-slate-500">Salle : {e.room}</div>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-6">Lecture seule. La génération et la modification se font via l’API ou un écran avancé ultérieur.</p>
    </div>
  );
}
