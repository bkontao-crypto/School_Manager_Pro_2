import {useState,useEffect,ReactNode} from 'react';import {api} from '../api';import type {Me} from '../App';import SchoolBanner from './Banner';
// Menu du « Centre de pilotage ». `p` = droit requis ; plusieurs droits séparés par « | » = au moins un d'entre eux.
// Les entrées « #/dashboard/… » ouvrent le tableau de bord à la section voulue.
type Item={n:string;h:string;p:string;g:string}; 

const GROUPS:{t:string;items:Item[]}[]=[
 {t:'PILOTAGE',items:[
  {n:'Vue générale',h:'#/',p:'dashboard.read',g:'◫'},
  {n:'Performance scolaire',h:'#/dashboard/academique',p:'dashboard.read',g:'▤'},
  {n:'Pilotage financier',h:'#/dashboard/finance',p:'finance.read',g:'◈'},
  {n:'Opérations & stocks',h:'#/dashboard/operations',p:'stock.read|equipment.read',g:'▦'},
  {n:'Transport & logistique',h:'#/dashboard/transport',p:'transport.read',g:'▣'}]},
 {t:'COMMUNICATION',items:[
  {n:'Messagerie',h:'#/messages',p:'messaging.read',g:'✉'},
  {n:'Réunions',h:'#/meetings',p:'meetings.read',g:'▤'},
  {n:'Support informatique',h:'#/tickets',p:'tickets.read',g:'⚑'}]},
 {t:'GESTION SCOLAIRE',items:[
  {n:'Élèves & inscriptions',h:'#/students',p:'students.read',g:'♙'},
  {n:'Classes',h:'#/classes',p:'classes.read',g:'▢'},
  {n:'Parents',h:'#/parents',p:'parents.read',g:'♡'},
  {n:'Matières',h:'#/subjects',p:'classes.read',g:'≡'},
  {n:'Emploi du temps',h:'#/timetable',p:'timetable.read',g:'▦'},
  {n:'Présences',h:'#/attendance',p:'attendance.write',g:'◷'},
  {n:'Discipline',h:'#/discipline',p:'discipline.read',g:'⚖'},
  {n:'Notes',h:'#/grades',p:'grades.read',g:'▧'},
  {n:'Cours (LMS)',h:'#/lms',p:'lms_courses.read',g:'▤'},
  {n:'Bibliothèque',h:'#/library',p:'library.read',g:'▤'},
  {n:'Bulletins',h:'#/bulletins',p:'bulletins.generate',g:'▨'},
  {n:'Enseignants',h:'#/teachers',p:'teachers.read',g:'♧'},
  {n:'Finances',h:'#/finance',p:'finance.read',g:'◈'},
  {n:'Stocks',h:'#/stock',p:'stock.read',g:'▦'},
  {n:'Cantine',h:'#/canteen',p:'canteen.read',g:'♨'}]},
 {t:'EXPLOITATION & ADMINISTRATION',items:[
  {n:'Ressources humaines',h:'#/hr',p:'hr.read',g:'♙'},
  {n:'Transport',h:'#/transport',p:'transport.read',g:'▣'},
  {n:'Équipements',h:'#/equipment',p:'equipment.read',g:'▦'}]},
 {t:'GOUVERNANCE',items:[
  {n:'Alertes & risques',h:'#/dashboard/risques',p:'dashboard.read',g:'⚑'},
  {n:'Rapports & décisions',h:'#/reports',p:'reports.read',g:'▥'},
  {n:"Journal d'audit",h:'#/audit',p:'audit.read',g:'☰'},
  {n:'Sauvegardes',h:'#/backups',p:'backup.manage',g:'⛁'},
  {n:'Paramètres & sécurité',h:'#/settings',p:'users.manage',g:'⚙'}]}
];
// Rôle « parent » : mêmes exclusions qu'auparavant
const PARENT_HIDDEN=['#/grades','#/attendance','#/discipline','#/parents','#/reports','#/audit','#/backups'];
const initials=(n:string)=>n.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
const allowed=(me:Me,p:string)=>p.split('|').some(c=>me.perms.includes(c));
export default function Layout({me,onLogout,children}:{me:Me;onLogout:()=>void;children:ReactNode}){
  const [open,setOpen]=useState(false);const [nt,setNt]=useState<any>({unread:0,rows:[]});const [bell,setBell]=useState(false);const [msgN,setMsgN]=useState(0);
  useEffect(()=>{const f=()=>{api('/notifications').then(setNt).catch(()=>{});if(me.perms.includes('messaging.read'))api<any>('/notifications/center').then((c:any)=>setMsgN((c.items||[]).filter((i:any)=>i.kind==='message').reduce((a:number,i:any)=>a+i.count,0))).catch(()=>{});};f();const i=setInterval(f,30000);return()=>clearInterval(i);},[]);
  const toggleBell=()=>{const o=!bell;setBell(o);if(o&&nt.unread)api('/notifications/read-all',{method:'PUT'}).then(()=>setNt((x:any)=>({...x,unread:0}))).catch(()=>{});};
  const [,setH]=useState(0);useEffect(()=>{const f=()=>setH(x=>x+1);addEventListener('hashchange',f);return()=>removeEventListener('hashchange',f);},[]);
  const hash=location.hash||'#/';
  const isOn=(h:string)=>h==='#/'?(hash==='#/'||hash==='#'):h.startsWith('#/dashboard/')?hash===h:hash.startsWith(h);
  const isParent=me.role==='parent'&&!!me.parent_id;
  const groups=[...(isParent?[{t:'MON ESPACE',items:[{n:'Mes enfants',h:'#/parents/'+me.parent_id,p:'students.read',g:'♙'}]}]:[]),...GROUPS]
    .map(g=>({...g,items:g.items.filter(i=>allowed(me,i.p)&&!(me.role==='parent'&&PARENT_HIDDEN.includes(i.h)))})).filter(g=>g.items.length);
  const menu=<nav className="smp-nav px-3 pb-6" aria-label="Navigation principale">{groups.map(g=><div key={g.t}><div className="smp-navlabel">{g.t}</div>{g.items.map(i=><a key={i.h+i.n} href={i.h} className={isOn(i.h)?'on':''} aria-current={isOn(i.h)?'page':undefined}><span className="g" aria-hidden="true">{i.g}</span><span>{i.n}</span>{i.h==='#/messages'&&msgN>0&&<span className="ml-auto bg-[#25d366] text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">{msgN>99?'99+':msgN}</span>}</a>)}</div>)}</nav>;
  const brand=<div className="flex items-center gap-3 px-5 pt-6 pb-5 border-b border-white/10"><div className="smp-logo">S</div><div><b className="block text-sm text-white">School Manager Pro</b><small className="text-[10px] tracking-[1.5px] uppercase text-[#94a4cf]">Intelligence &amp; pilotage</small></div></div>;
  const foot=<div className="mx-5 mb-6 mt-2 p-3 border border-white/10 rounded-xl text-[11px] text-[#9eacd0]"><strong className="block text-white mb-1">Centre de pilotage</strong>Vision consolidée de l'établissement</div>;
  return <div className="min-h-screen lg:flex">
    <aside className="no-print hidden lg:flex lg:flex-col w-[252px] shrink-0 smp-side lg:sticky lg:top-0 lg:h-screen overflow-y-auto">{brand}{menu}<div className="mt-auto">{foot}</div></aside>
    {open&&<div className="no-print fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/40" onClick={()=>setOpen(false)}/><aside className="relative w-72 max-w-[85vw] h-full smp-side overflow-y-auto"><button aria-label="Fermer" className="absolute right-2 top-3 w-11 h-11 text-xl text-white" onClick={()=>setOpen(false)}>✕</button>{brand}<div onClick={()=>setOpen(false)}>{menu}</div>{foot}</aside></div>}
    <div className="flex-1 min-w-0">
      <SchoolBanner/>
      <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-[#e8ebf2] flex items-center gap-3 px-3 sm:px-6 py-2.5">
        <button aria-label="Menu" className="lg:hidden text-2xl px-2 py-1" onClick={()=>setOpen(true)}>☰</button>
        <a href="#/account" title="Mon compte" className="flex-1 min-w-0 flex items-center gap-3 text-sm text-slate-500 hover:text-blue-700"><span className="smp-avatar">{initials(me.full_name)}</span><span className="truncate">{me.full_name} · {me.role}</span></a>
        <div className="relative"><button aria-label="Notifications" onClick={toggleBell} className="relative px-2 py-1 text-xl">🔔{nt.unread>0&&<span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] rounded-full px-1.5">{nt.unread}</span>}</button>
          {bell&&<div className="absolute right-0 mt-2 w-72 max-w-[85vw] bg-white border rounded-xl shadow-lg max-h-80 overflow-y-auto z-50">{nt.rows.length?nt.rows.map((n:any)=><div key={n.id} className={`p-3 border-b text-sm ${n.is_read?'':'bg-blue-50'}`}><div className="font-medium">{n.title}</div><div className="text-slate-600">{n.body}</div><div className="text-xs text-slate-400">{n.created_at}</div></div>):<p className="p-3 text-sm text-slate-500">Aucune notification.</p>}</div>}</div>
        <button onClick={onLogout} className="text-sm border border-[#e8ebf2] bg-white rounded-[10px] px-3 py-2 text-[#46516a]">Déconnexion</button></header>
      <main className="p-3 sm:p-6 max-w-[1800px] mx-auto">{children}</main></div></div>;}
