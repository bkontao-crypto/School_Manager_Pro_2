import {useEffect,useState} from 'react';
export type Att={id:number;kind:'image'|'video'|'file';name:string;mime:string;size:number;url:string};
export type Reply={id:number;sender_name:string;body:string;kind:string|null};
export type Msg={id:number;sender_id:number;sender_name:string;body:string;created_at:string;reply_to?:Reply|null;attachments:Att[];status?:'envoyé'|'délivré'|'lu';delivered?:number;read?:number;total?:number;pending?:boolean;failed?:boolean};
export type Member={id:number;full_name:string;role:string};
export type Conv={id:number;type:'direct'|'group';title:string;last_message_at:string|null;created_at:string;unread:number;last_body:string|null;last_sender:number|null;last_kind:string|null;peer_id:number|null;online:boolean|null;members:Member[]};
const COLORS=['#25d366','#128c7e','#34b7f1','#ef6c00','#8e24aa','#d81b60','#5c6bc0','#00897b','#c0792a','#6d4c41'];
export const colorOf=(id:number)=>COLORS[Math.abs(id)%COLORS.length];
export const initials=(n:string)=>n.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
export const parseDate=(s:string)=>new Date(s.replace(' ','T')+'Z');
export const hhmm=(s:string)=>parseDate(s).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const startOfDay=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
export const dayLabel=(s:string)=>{const d=parseDate(s),diff=Math.round((startOfDay(new Date())-startOfDay(d))/864e5);return diff===0?'Aujourd\'hui':diff===1?'Hier':diff<7?d.toLocaleDateString('fr-FR',{weekday:'long'}):d.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});};
export const listTime=(s:string|null)=>{if(!s)return '';const d=parseDate(s),diff=Math.round((startOfDay(new Date())-startOfDay(d))/864e5);return diff===0?hhmm(s):diff===1?'Hier':diff<7?d.toLocaleDateString('fr-FR',{weekday:'short'}):d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'2-digit'});};
export const lastSeen=(s:string|null)=>{if(!s)return '';const d=parseDate(s),diff=Math.round((startOfDay(new Date())-startOfDay(d))/864e5),t=hhmm(s);return 'vu '+(diff===0?'aujourd\'hui à '+t:diff===1?'hier à '+t:'le '+d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'})+' à '+t);};
export const size=(n:number)=>n<1024?n+' o':n<1048576?Math.round(n/1024)+' Ko':(n/1048576).toFixed(1).replace('.',',')+' Mo';
export const kindLabel=(k:string|null)=>k==='image'?'📷 Photo':k==='video'?'🎥 Vidéo':k==='file'?'📄 Document':'';
export const Avatar=({id,name,online,small,group}:{id:number;name:string;online?:boolean|null;small?:boolean;group?:boolean}) =>
  <div className={'wa-av'+(small?' sm':'')} style={{background:colorOf(id)}} aria-hidden="true">{group?'👥':initials(name)}{online?<span className="wa-dot" title="En ligne"/>:null}</div>;
// Coches : ✓ envoyé (gris), ✓✓ délivré (gris), ✓✓ lu / « vu » (bleu)
export const Ticks=({status,pending,failed}:{status?:string;pending?:boolean;failed?:boolean}) => {
  if(failed)return <span title="Échec de l'envoi" style={{color:'#d32f2f'}}>⚠</span>;
  if(pending)return <span title="Envoi en cours" style={{opacity:.6}}>🕓</span>;
  const two=status==='délivré'||status==='lu',c=status==='lu'?'#53bdeb':'#8696a0';
  return <svg width="17" height="12" viewBox="0 0 17 12" role="img" aria-label={status||'envoyé'}><title>{status==='lu'?'Vu':status==='délivré'?'Délivré':'Envoyé'}</title>
    <path d="M1 6.5l3.2 3.2L10.5 2" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    {two&&<path d="M6.3 9.4l.6.3L13.5 2" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>}</svg>;
};
// Liens cliquables : seuls http et https sont acceptés (jamais javascript:), ouverture dans un nouvel onglet sans fuite de contexte
const URL_RE=/(https?:\/\/[^\s<>"']+)/gi;
export const linksIn=(t:string):string[]=>{const out:string[]=[];for(const m of t.match(URL_RE)||[]){const h=m.replace(/[.,;:!?)\]]+$/,'');try{const u=new URL(h);if(u.protocol==='http:'||u.protocol==='https:')out.push(h);}catch{/* ignoré */}}return out;};
export const host=(h:string)=>{try{return new URL(h).hostname.replace(/^www\./,'');}catch{return h;}};
export function Linkify({text}:{text:string}){
  const parts=text.split(URL_RE);
  return <>{parts.map((p,i)=>{
    if(i%2===0)return <span key={i}>{p}</span>;
    const href=p.replace(/[.,;:!?)\]]+$/,''),trail=p.slice(href.length);let ok=false;try{const u=new URL(href);ok=u.protocol==='http:'||u.protocol==='https:';}catch{/* ignoré */}
    return ok?<span key={i}><a className="wa-link" href={href} target="_blank" rel="noopener noreferrer">{href}</a>{trail}</span>:<span key={i}>{p}</span>;})}</>;
}
const FILE_COLORS:{[k:string]:string}={pdf:'#e53935',doc:'#1e88e5',docx:'#1e88e5',odt:'#1e88e5',xls:'#2e7d32',xlsx:'#2e7d32',ods:'#2e7d32',csv:'#2e7d32',ppt:'#e65100',pptx:'#e65100',odp:'#e65100',zip:'#6d4c41',txt:'#607d8b'};
export const extOf=(n:string)=>(n.split('.').pop()||'').toLowerCase();
export function Lightbox({att,onClose}:{att:Att;onClose:()=>void}){
  useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};addEventListener('keydown',f);return()=>removeEventListener('keydown',f);},[onClose]);
  return <div className="wa-lightbox" role="dialog" aria-label={att.name} onClick={onClose}>{att.kind==='video'?<video src={att.url} controls autoPlay onClick={(e:any)=>e.stopPropagation()}/>:<img src={att.url} alt={att.name}/>}
    <button aria-label="Fermer" style={{position:'absolute',right:14,top:10,color:'#fff',fontSize:28,background:'none',border:0}} onClick={onClose}>✕</button></div>;
}
export function Attachments({list,onOpen}:{list:Att[];onOpen:(a:Att)=>void}){
  return <>{list.map(a=>a.kind==='image'?<img key={a.id} className="wa-img" src={a.url} alt={a.name} loading="lazy" onClick={()=>onOpen(a)}/>
    :a.kind==='video'?<video key={a.id} className="wa-video" src={a.url} controls preload="metadata"/>
    :<a key={a.id} className="wa-file" href={a.url} download={a.name} rel="noopener noreferrer"><span className="ic" style={{background:FILE_COLORS[extOf(a.name)]||'#607d8b'}}>{(extOf(a.name)||'FILE').slice(0,4).toUpperCase()}</span><span style={{minWidth:0}}><b>{a.name}</b><small>{size(a.size)}</small></span></a>)}</>;
}
export function useNow(ms:number){const [n,setN]=useState(Date.now());useEffect(()=>{const i=setInterval(()=>setN(Date.now()),ms);return()=>clearInterval(i);},[ms]);return n;}
