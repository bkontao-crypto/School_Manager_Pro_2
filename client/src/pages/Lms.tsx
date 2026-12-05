import {useEffect,useState} from 'react';
import {api} from '../api';

type Course = {id:number;title:string;class_name:string;subject_name:string;status:string;description:string|null};

export default function Lms() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState<Course|null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [newItem, setNewItem] = useState({title:'', content:'', type:'texte'});
  const addItem = async () => {
    if (!selected || !newItem.title) return;
    setErr('');
    try {
      await api(`/lms/courses/${selected.id}/items`, {method:'POST', body:newItem});
      setNewItem({title:'', content:'', type:'texte'});
      await open(selected);
    } catch(e:any) { setErr(e.message); }
  };

  const [showCreate, setShowCreate] = useState(false);
  const [newCourse, setNewCourse] = useState({title:'', class_id:'', subject_id:'', description:''});
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);

  useEffect(() => {
    api('/classes').then(setClasses).catch(()=>{});
    api('/subjects').then(setSubjects).catch(()=>{});
  }, []);

  const createCourse = async () => {
    if (!newCourse.title || !newCourse.class_id || !newCourse.subject_id) return;
    setErr('');
    try {
      await api('/lms/courses', {method:'POST', body:{
        title: newCourse.title, class_id: +newCourse.class_id, subject_id: +newCourse.subject_id, description: newCourse.description || null
      }});
      setNewCourse({title:'', class_id:'', subject_id:'', description:''});
      setShowCreate(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  const load = async () => {
    try {
      setCourses(await api('/lms/courses'));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const open = async (c: Course) => {
    setSelected(c);
    try {
      setItems(await api(`/lms/courses/${c.id}/items`));
    } catch(e:any) { setErr(e.message); setItems([]); }
  };

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Espaces de cours (LMS)</h1>
      <button onClick={()=>setShowCreate(!showCreate)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouveau cours</button>
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm space-y-2">
          <input className="w-full border rounded p-2" placeholder="Titre du cours" value={newCourse.title} onChange={e=>setNewCourse({...newCourse, title:e.target.value})} />
          <div className="grid sm:grid-cols-2 gap-2">
            <select className="border rounded p-2" value={newCourse.class_id} onChange={e=>setNewCourse({...newCourse, class_id:e.target.value})}>
              <option value="">Classe...</option>
              {classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="border rounded p-2" value={newCourse.subject_id} onChange={e=>setNewCourse({...newCourse, subject_id:e.target.value})}>
              <option value="">Matière...</option>
              {subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <textarea className="w-full border rounded p-2" rows={2} placeholder="Description (optionnel)" value={newCourse.description} onChange={e=>setNewCourse({...newCourse, description:e.target.value})} />
          <button onClick={createCourse} className="bg-blue-700 text-white rounded px-4 py-1.5">Créer le cours</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold text-sm">Cours ({courses.length})</div>
          <ul className="max-h-[70vh] overflow-auto">
            {courses.map(c => (
              <li key={c.id} onClick={()=>open(c)} className={`p-3 border-b cursor-pointer hover:bg-slate-50 text-sm ${selected?.id===c.id?'bg-blue-50':''}`}>
                <div className="font-medium">{c.title}</div>
                <div className="text-xs text-slate-500">{c.class_name} · {c.subject_name}</div>
                <div className="text-xs mt-1"><span className={`px-1.5 py-0.5 rounded ${c.status==='publié'?'bg-green-100 text-green-800':'bg-slate-100'}`}>{c.status}</span></div>
              </li>
            ))}
            {courses.length===0 && <li className="p-4 text-center text-slate-400 text-sm">Aucun cours</li>}
          </ul>
        </div>

        <div className="lg:col-span-2 bg-white rounded-lg shadow p-4">
          {!selected && <p className="text-slate-400 text-sm">Sélectionnez un cours pour voir son contenu.</p>}
          {selected && (
            <>
              <h2 className="font-semibold text-lg">{selected.title}</h2>
              <p className="text-sm text-slate-600 mb-3">{selected.class_name} · {selected.subject_name}</p>
              {selected.description && <p className="text-sm mb-4">{selected.description}</p>}
              <h3 className="font-medium text-sm mb-2">Contenus</h3>
              {items.length===0 && <p className="text-xs text-slate-400">Aucun contenu publié.</p>}
              <div className="mt-4 border-t pt-3">
                <h3 className="font-medium text-sm mb-2">Ajouter un contenu</h3>
                <input className="w-full border rounded p-2 mb-2 text-sm" placeholder="Titre du contenu" value={newItem.title} onChange={e=>setNewItem({...newItem, title:e.target.value})} />
                <textarea className="w-full border rounded p-2 mb-2 text-sm" rows={2} placeholder="Contenu texte" value={newItem.content} onChange={e=>setNewItem({...newItem, content:e.target.value})} />
                <button onClick={addItem} className="bg-blue-700 text-white text-sm px-3 py-1 rounded">Ajouter</button>
              </div>

              <ul className="space-y-2">
                {items.map((it:any) => (
                  <li key={it.id} className="border rounded p-2 text-sm">
                    <div className="font-medium">{it.title || it.type}</div>
                    {it.content && <div className="text-xs text-slate-600 mt-1 whitespace-pre-wrap">{it.content}</div>}
                    {it.url && <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600">Lien</a>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-400 mt-4">Lecture des cours et contenus. Création, devoirs et quiz via l’API ou un écran avancé ultérieur.</p>
    </div>
  );
}
