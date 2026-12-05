import {useEffect,useState} from 'react';
import {api} from '../api';

type Book = {id:number;title:string;author:string|null;isbn:string|null;copies:number;available:number};
type Loan = {id:number;book_title:string;borrower:string;due_date:string;status:string};

export default function Library() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [showBook, setShowBook] = useState(false);
  const [newBook, setNewBook] = useState({title:'', author:'', isbn:''});
  const createBook = async () => {
    if (!newBook.title) return;
    setErr('');
    try {
      await api('/library/books', {method:'POST', body:newBook});
      setNewBook({title:'', author:'', isbn:''});
      setShowBook(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const [showLoan, setShowLoan] = useState(false);
  const [loan, setLoan] = useState({book_id:'', student_id:'', teacher_id:''});
  const [booksList, setBooksList] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);

  useEffect(() => {
    api('/library/books').then(setBooksList).catch(()=>{});
    api('/students').then(setStudents).catch(()=>{});
    api('/teachers').then(setTeachers).catch(()=>{});
  }, []);

  const createLoan = async () => {
    if (!loan.book_id || (!loan.student_id && !loan.teacher_id)) return;
    setErr('');
    try {
      await api('/library/loans', {method:'POST', body:{
        book_id: +loan.book_id,
        student_id: loan.student_id ? +loan.student_id : null,
        teacher_id: loan.teacher_id ? +loan.teacher_id : null
      }});
      setLoan({book_id:'', student_id:'', teacher_id:''});
      setShowLoan(false);
      await load();
    } catch(e:any) { setErr(e.message); }
  };


  
  const returnLoan = async (id:number) => {
    setErr('');
    try {
      await api(`/library/loans/${id}/return`, {method:'POST', body:{}});
      await load();
    } catch(e:any) { setErr(e.message); }
  };

  const load = async () => {
    try {
      const params = q ? `?q=${encodeURIComponent(q)}` : '';
      setBooks(await api(`/library/books${params}`));
      setLoans(await api('/library/loans?status=actif'));
    } catch(e:any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, [q]);

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Bibliothèque</h1>
      <button onClick={()=>setShowBook(!showBook)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4 ml-2">Nouvel ouvrage</button>
      {showBook && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-3 gap-2">
          <input className="border rounded p-2" placeholder="Titre" value={newBook.title} onChange={e=>setNewBook({...newBook, title:e.target.value})} />
          <input className="border rounded p-2" placeholder="Auteur" value={newBook.author} onChange={e=>setNewBook({...newBook, author:e.target.value})} />
          <input className="border rounded p-2" placeholder="ISBN" value={newBook.isbn} onChange={e=>setNewBook({...newBook, isbn:e.target.value})} />
          <button onClick={createBook} className="bg-blue-700 text-white rounded p-2 sm:col-span-3">Ajouter l’ouvrage</button>
        </div>
      )}

      {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

      
      <button onClick={()=>setShowLoan(!showLoan)} className="text-sm bg-green-700 text-white px-3 py-1 rounded mb-4">Nouveau prêt</button>
      {showLoan && (
        <div className="bg-white rounded-lg shadow p-4 mb-4 text-sm grid sm:grid-cols-2 gap-2">
          <select className="border rounded p-2" value={loan.book_id} onChange={e=>setLoan({...loan, book_id:e.target.value})}>
            <option value="">Ouvrage...</option>
            {booksList.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          <select className="border rounded p-2" value={loan.student_id} onChange={e=>setLoan({...loan, student_id:e.target.value, teacher_id:''})}>
            <option value="">Élève (ou enseignant ci-dessous)</option>
            {students.map(s=><option key={s.id} value={s.id}>{s.last_name} {s.first_name}</option>)}
          </select>
          <select className="border rounded p-2" value={loan.teacher_id} onChange={e=>setLoan({...loan, teacher_id:e.target.value, student_id:''})}>
            <option value="">Enseignant</option>
            {teachers.map(t=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}
          </select>
          <button onClick={createLoan} className="bg-blue-700 text-white rounded p-2 sm:col-span-2">Enregistrer le prêt</button>
        </div>
      )}

      <input className="border rounded p-2 mb-4 w-full max-w-md" placeholder="Rechercher un titre ou auteur..." value={q} onChange={e=>setQ(e.target.value)} />

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Catalogue ({books.length})</div>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 text-left">Titre</th><th>Auteur</th><th>Dispo</th></tr></thead>
              <tbody>
                {books.map(b => (
                  <tr key={b.id} className="border-t">
                    <td className="p-2">{b.title}</td>
                    <td className="text-xs text-slate-600">{b.author || '—'}</td>
                    <td className="text-right">{b.available ?? '—'} / {b.copies ?? '—'}</td>
                  </tr>
                ))}
                {books.length===0 && <tr><td colSpan={3} className="p-4 text-center text-slate-400">Aucun ouvrage</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-3 border-b font-semibold">Prêts actifs ({loans.length})</div>
          <div className="max-h-[60vh] overflow-auto p-3 space-y-2 text-sm">
            {loans.map(l => (
              <div key={l.id} className="border rounded p-2">
                <div className="font-medium">{l.book_title}</div>
                <div className="text-xs text-slate-600">{l.borrower} · retour le {l.due_date}</div><button onClick={()=>returnLoan(l.id)} className="text-xs text-blue-600 mt-1">Retourner</button>
              </div>
            ))}
            {loans.length===0 && <p className="text-slate-400 text-xs">Aucun prêt actif</p>}
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-400 mt-4">Consultation du catalogue et des prêts. Enregistrement des prêts et retours via l’API ou un écran avancé.</p>
    </div>
  );
}
