import {useState} from 'react';import {api} from '../api';import {Btn,Field,inp,Modal} from '../components/ui';
export default function StudentForm({classes,onClose,onSaved}:{classes:any[];onClose:()=>void;onSaved:(id:number)=>void}){
  const [f,setF]=useState<any>({sex:'M',nationality:'Malienne'});const [p,setP]=useState<any>({relation:'père'});
  const [fees,setFees]=useState<any>({ins:'',sco:'',disc:''});const [errs,setErrs]=useState<Record<string,string>>({});const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
  const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
  const submit=async()=>{const e:Record<string,string>={};
    if(!f.last_name?.trim())e.last_name='Nom requis';if(!f.first_name?.trim())e.first_name='Prénom requis';
    if(f.birth_date&&f.birth_date>new Date().toISOString().slice(0,10))e.birth_date='Date de naissance dans le futur';
    if(p.last_name&&!p.first_name)e.parent='Prénom du parent requis';if(!p.last_name&&p.first_name)e.parent='Nom du parent requis';
    const sco=+fees.sco||0,disc=+fees.disc||0;if(sco<0||+fees.ins<0)e.fees='Montants négatifs interdits';if(disc>sco)e.fees='Réduction supérieure aux frais de scolarité';
    setErrs(e);if(Object.keys(e).length)return;
    const feeList=[];if(+fees.ins>0)feeList.push({label:"Frais d'inscription",amount:+fees.ins});if(sco>0)feeList.push({label:'Scolarité',amount:sco,discount:disc});
    setBusy(true);setErr('');try{const r=await api('/students',{method:'POST',body:{...f,class_id:f.class_id?+f.class_id:undefined,parent:p.last_name?p:undefined,relation:p.relation,fees:feeList}});onSaved(r.id);}catch(x:any){setErr(x.message);}finally{setBusy(false);}};
  const E=({k}:{k:string})=>errs[k]?<span className="text-xs text-red-600">{errs[k]}</span>:null;
  return <Modal t="Nouvel élève" onClose={onClose}><div className="space-y-5">
    <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="font-medium mb-2">1. Identité</legend>
      <Field l="Nom *"><input className={inp} value={f.last_name||''} onChange={set('last_name')}/><E k="last_name"/></Field>
      <Field l="Prénom *"><input className={inp} value={f.first_name||''} onChange={set('first_name')}/><E k="first_name"/></Field>
      <Field l="Sexe *"><select className={inp} value={f.sex} onChange={set('sex')}><option value="M">Garçon</option><option value="F">Fille</option></select></Field>
      <Field l="Date de naissance"><input type="date" className={inp} value={f.birth_date||''} onChange={set('birth_date')}/><E k="birth_date"/></Field>
      <Field l="Lieu de naissance"><input className={inp} value={f.birth_place||''} onChange={set('birth_place')}/></Field>
      <Field l="Nationalité"><input className={inp} value={f.nationality||''} onChange={set('nationality')}/></Field>
      <Field l="Ancienne école"><input className={inp} value={f.previous_school||''} onChange={set('previous_school')}/></Field>
      <Field l="Classe précédente"><input className={inp} value={f.previous_class||''} onChange={set('previous_class')}/></Field></fieldset>
    <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="font-medium mb-2">2. Parent / tuteur</legend>
      <Field l="Nom"><input className={inp} value={p.last_name||''} onChange={e=>setP({...p,last_name:e.target.value})}/></Field>
      <Field l="Prénom"><input className={inp} value={p.first_name||''} onChange={e=>setP({...p,first_name:e.target.value})}/></Field>
      <Field l="Téléphone"><input className={inp} inputMode="tel" value={p.phone||''} onChange={e=>setP({...p,phone:e.target.value})}/></Field>
      <Field l="Lien"><select className={inp} value={p.relation} onChange={e=>setP({...p,relation:e.target.value})}>{['père','mère','tuteur'].map(x=><option key={x}>{x}</option>)}</select></Field><div className="sm:col-span-2"><E k="parent"/></div></fieldset>
    <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="font-medium mb-2">3. Classe et frais</legend>
      <Field l="Classe"><select className={inp} value={f.class_id||''} onChange={set('class_id')}><option value="">— Non affecté —</option>{classes.map(c=><option key={c.id} value={c.id} disabled={c.effectif>=c.capacity}>{c.name} ({c.effectif}/{c.capacity})</option>)}</select></Field><div/>
      <Field l="Frais d'inscription (FCFA)"><input type="number" min="0" className={inp} value={fees.ins} onChange={e=>setFees({...fees,ins:e.target.value})}/></Field>
      <Field l="Frais de scolarité (FCFA)"><input type="number" min="0" className={inp} value={fees.sco} onChange={e=>setFees({...fees,sco:e.target.value})}/></Field>
      <Field l="Réduction sur la scolarité"><input type="number" min="0" className={inp} value={fees.disc} onChange={e=>setFees({...fees,disc:e.target.value})}/></Field><div className="sm:col-span-2"><E k="fees"/></div></fieldset>
    {err&&<p className="text-sm text-red-600">{err}</p>}
    <div className="flex gap-2 justify-end"><Btn kind="ghost" onClick={onClose}>Annuler</Btn><Btn disabled={busy} onClick={submit}>{busy?'Enregistrement…':'Enregistrer'}</Btn></div></div></Modal>;}
