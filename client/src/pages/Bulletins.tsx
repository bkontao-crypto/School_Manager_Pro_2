
import { useEffect, useState, useCallback } from 'react';
import { api, openFile } from '../api';
import type { Me } from '../App';
import { Btn, Field, inp, Modal } from '../components/ui';

export default function Bulletins({ me }: { me: Me }) {
  const [classes, setClasses] = useState<any[]>([]);
  const [cid, setCid] = useState('');
  const [per, setPer] = useState('1');
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [ed, setEd] = useState<any>(null);
  const [busy, setBusy] = useState('');

  const cls = classes.find(c => String(c.id) === cid);
  const np = cls?.period_mode === 'semestre' ? 2 : 3;

  useEffect(() => {
    api('/classes')
      .then(r => {
        setClasses(r);
        if (r[0]) setCid(String(r[0].id));
      })
      .catch(e => setErr(e.message));
  }, []);

  const load = useCallback(() => {
    if (!cid) return;
    setErr('');
    api(`/bulletins/class/${cid}/list?period=${per}`)
      .then(setD)
      .catch(e => {
        setD(null);
        setErr(e.message);
      });
  }, [cid, per]);

  useEffect(() => {
    load();
  }, [load]);

  const dl = async (path: string, name: string, key: string) => {
    setBusy(key);
    setErr('');
    try {
      await openFile(path, name);
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    try {
      await api(`/bulletins/student/${ed.id}`, {
        method: 'PUT',
        body: {
          period: per === 'all' ? 0 : +per,
          conduct: ed.conduct,
          appreciation: ed.appreciation,
          council_decision: ed.council_decision
        }
      });
      setEd(null);
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-end">

        <div className="w-full sm:w-56">
          <Field l="Classe">
            <select
              className={inp}
              value={cid}
              onChange={e => setCid(e.target.value)}
            >
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="w-full sm:w-44">
          <Field l="Période">
            <select
              className={inp}
              value={per}
              onChange={e => setPer(e.target.value)}
            >
              {Array.from({ length: np }, (_, i) => (
                <option key={i} value={i + 1}>
                  {cls?.period_mode === 'semestre' ? 'Semestre ' : 'Trimestre '}
                  {i + 1}
                </option>
              ))}
              <option value="all">Année</option>
            </select>
          </Field>
        </div>

        <Btn
          disabled={!!busy || !d}
          onClick={() =>
            dl(
              `/bulletins/class/${cid}?period=${per}`,
              `bulletins-${cls?.name}-${per}.pdf`,
              'all'
            )
          }
        >
          {busy === 'all' ? 'Génération…' : '📄 Tous les bulletins (PDF)'}
        </Btn>
      </div>

      {err && (
        <p className="text-sm text-red-600">{err}</p>
      )}

      {d && (
        <>
          <p className="text-sm text-slate-500">
            {d.stats.ranked} élève(s) avec notes sur {d.stats.size}
            {' · '}moyenne de la classe : {d.stats.class_average ?? '—'}
          </p>

          <div className="space-y-2">
            {d.students.map((s: any) => (
              <div
                key={s.id}
                className="bg-white border rounded-xl p-3 flex flex-wrap items-center gap-2"
              >
                <div className="flex-1 min-w-[160px]">
                  <div className="font-medium">
                    {s.rank ? `${s.rank}. ` : ''}
                    {s.last_name} {s.first_name}
                  </div>

                  <div className="text-xs text-slate-500">
                    {s.matricule} · moy. {s.average ?? '—'}
                    {s.generated_at
                      ? ` · généré le ${s.generated_at.slice(0, 10)}`
                      : ''}
                  </div>
                </div>

                <Btn kind="ghost" onClick={() => setEd({ ...s })}>
                  ✏️ Appréciations
                </Btn>

                <Btn
                  kind="ghost"
                  disabled={s.average == null || !!busy}
                  onClick={() =>
                    dl(
                      `/bulletins/student/${s.id}?period=${per}`,
                      `bulletin-${s.matricule}.pdf`,
                      String(s.id)
                    )
                  }
                >
                  {busy === String(s.id) ? '…' : '📄 PDF'}
                </Btn>
              </div>
            ))}
          </div>
        </>
      )}

      {ed && (
        <Modal
          t={`Appréciations · ${ed.last_name} ${ed.first_name}`}
          onClose={() => setEd(null)}
        >
          <div className="space-y-3">

            <Field l="Conduite">
              <input
                list="cond"
                className={inp}
                value={ed.conduct || ''}
                onChange={e => setEd({ ...ed, conduct: e.target.value })}
              />
            </Field>

            <datalist id="cond">
              {[
                'Excellente',
                'Très bonne',
                'Bonne',
                'Passable',
                'À améliorer'
              ].map(x => (
                <option key={x}>{x}</option>
              ))}
            </datalist>

            <Field l="Appréciation générale (vide = automatique selon la moyenne)">
              <textarea
                rows={3}
                maxLength={500}
                className={inp}
                value={ed.appreciation || ''}
                onChange={e =>
                  setEd({ ...ed, appreciation: e.target.value })
                }
              />
            </Field>

            <Field l="Décision du conseil de classe">
              <input
                list="dec"
                className={inp}
                value={ed.council_decision || ''}
                onChange={e =>
                  setEd({ ...ed, council_decision: e.target.value })
                }
              />
            </Field>

            <datalist id="dec">
              {[
                'Passage en classe supérieure',
                'Redoublement',
                'Félicitations',
                'Encouragements',
                'Avertissement'
              ].map(x => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
          </div>

          <div className="flex gap-2 justify-end mt-4">
            <Btn kind="ghost" onClick={() => setEd(null)}>
              Annuler
            </Btn>
            <Btn onClick={save}>
              Enregistrer
            </Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
