import {useState} from 'react';import {openFile} from '../api';
// Boutons d'export PDF / Excel / CSV d'un rapport (mêmes filtres que l'affichage)
export default function ExportMenu({report,params={},label='Exporter'}:{report:string;params?:Record<string,string|undefined>;label?:string}){
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  const go=async(fmt:string)=>{setBusy(fmt);setErr('');const qs=Object.entries({...params,format:fmt}).filter(([,v])=>v).map(([k,v])=>`${k}=${encodeURIComponent(v as string)}`).join('&');
    try{await openFile(`/reports/${report}/export?${qs}`,`${report}.${fmt}`);}catch(e:any){setErr(e.message);}finally{setBusy('');}};
  return <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">📄 {label} :</span>
    {[['pdf','PDF'],['xlsx','Excel'],['csv','CSV']].map(([f,l])=><button key={f} disabled={!!busy} onClick={()=>go(f)} className="border rounded-lg px-3 py-1.5 text-sm bg-white disabled:opacity-50">{busy===f?'…':l}</button>)}{err&&<span className="text-xs text-red-600">{err}</span>}</div>;}
