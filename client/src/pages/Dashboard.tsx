import {useEffect,useState,ReactNode} from 'react';import {BarChart,Bar,LineChart,Line,PieChart,Pie,Cell,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts';
import {api,fcfa} from '../api';import type {Me} from '../App';
// « Centre de pilotage » : toutes les valeurs viennent de /api/dashboard (stats, charts, alerts + direction). Un indicateur sans donnée s'affiche « — ».
const nf=new Intl.NumberFormat('fr-FR'),nf1=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
const N=(n:number|null|undefined)=>n==null?'—':nf.format(Math.round(n));
const P=(n:number|null|undefined)=>n==null?'—':nf1.format(n)+' %';
const M=(n:number)=>Math.abs(n)>=1e6?nf1.format(n/1e6)+' M':Math.abs(n)>=1e3?nf1.format(n/1e3)+' k':nf.format(Math.round(n));
const pl=(n:number,s:string,p=s+'s')=>`${nf.format(n)} ${n>1?p:s}`;
const MOIS=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];const ml=(m:string)=>MOIS[+m.slice(5,7)-1]||m;
const C={blue:'#536dfe',cyan:'#2bb8c7',green:'#19a779',orange:'#f0a43a',red:'#e66a73',purple:'#9274e8'};
const OBJ_RECOUVREMENT=90; // objectif de recouvrement affiché dans le design (%)
type Tone='blue'|'green'|'orange'|'red'|'cyan'|'purple';

const Kpi=({t,g,tone,v,sub}:{t:string;g:string;tone:Tone;v:ReactNode;sub:ReactNode})=><article className="d-card"><div className="d-kt">{t}<span className={`d-ico i-${tone}`} aria-hidden="true">{g}</span></div><div className="d-val">{v}</div><div className="d-sub">{sub}</div></article>;
const Sec=({id,t,hint,children}:{id:string;t:string;hint?:string;children:ReactNode})=><section id={'sec-'+id} className="sec"><div className="d-sec"><h3>{t}</h3>{hint&&<small>{hint}</small>}</div>{children}</section>;
const Prog=({l,v,pc,c}:{l:ReactNode;v:ReactNode;pc:number;c:string})=><div className="d-pr"><div className="d-pm"><span>{l}</span><b>{v}</b></div><div className="d-track"><div className="d-fill" style={{width:Math.max(0,Math.min(100,pc))+'%',background:c}}/></div></div>;
const Row=({l,v}:{l:ReactNode;v:ReactNode})=><div className="d-pr"><div className="d-pm"><span>{l}</span><b>{v}</b></div></div>;
const Pill=({k,children}:{k:'red'|'orange'|'green'|'blue';children:ReactNode})=><span className={`pill p-${k}`}>{children}</span>;
const Head=({t,p,pill}:{t:string;p?:string;pill?:ReactNode})=><div className="d-ct"><div><h3>{t}</h3>{p&&<p>{p}</p>}</div>{pill}</div>;
const Empty=({children}:{children:ReactNode})=><p className="d-empty">{children}</p>;
const nice=(v:number)=>{const e=10**Math.floor(Math.log10(v)),m=v/e;return (m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*e;};

// Évolution des effectifs : cumul (axe gauche) et nouvelles inscriptions du mois (axe droit)
function Trend({rows}:{rows:{month:string;n:number;total:number}[]}){
  const W=620,Hh=210,L=46,R=40,T=14,B=186,pw=W-L-R;
  const tot=rows.map(r=>r.total),lo=Math.min(...tot),hi=Math.max(...tot),sp=(hi-lo)||Math.max(hi*.1,1);
  const a0=Math.max(0,lo-sp*.2),a1=hi+sp*.2,b1=nice(Math.max(...rows.map(r=>r.n),1));
  const x=(i:number)=>L+(rows.length>1?i*pw/(rows.length-1):pw/2),ya=(v:number)=>B-(v-a0)/(a1-a0)*(B-T),yb=(v:number)=>B-v/b1*(B-T);
  const l1=rows.map((r,i)=>`${x(i).toFixed(1)},${ya(r.total).toFixed(1)}`).join(' '),l2=rows.map((r,i)=>`${x(i).toFixed(1)},${yb(r.n).toFixed(1)}`).join(' ');
  return <div className="d-chart"><svg viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label={`Effectif cumulé de ${N(rows[0].total)} à ${N(rows[rows.length-1].total)} élèves sur ${rows.length} mois`}>
    {[0,1,2,3,4].map(k=>{const y=T+k*(B-T)/4;return <g key={k}><line className="d-grl" x1={L} x2={W-R} y1={y} y2={y}/><text className="d-axis" x={L-6} y={y+3} textAnchor="end">{N(a1-(a1-a0)*k/4)}</text><text className="d-axis" x={W-R+6} y={y+3} fill={C.cyan}>{nf1.format(b1-b1*k/4)}</text></g>;})}
    <polygon points={`${x(0)},${B} ${l1} ${x(rows.length-1)},${B}`} fill={C.blue} opacity=".09"/>
    <polyline points={l1} fill="none" stroke={C.blue} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
    <polyline points={l2} fill="none" stroke={C.cyan} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    {rows.map((r,i)=><text key={r.month} className="d-axis" x={x(i)} y={B+17} textAnchor="middle">{ml(r.month)}</text>)}</svg></div>;}

// Encaissements / dépenses par mois (barres groupées)
function Flow({rows,exp}:{rows:{month:string;in:number;out:number}[];exp:boolean}){
  const W=620,Hh=210,L=46,R=10,T=14,B=186,top=nice(Math.max(...rows.flatMap(r=>[r.in,r.out]),1)),gw=(W-L-R)/rows.length,bw=Math.min(24,gw/3),h=(v:number)=>v/top*(B-T);
  return <div className="d-chart"><svg viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label="Encaissements et dépenses par mois, en FCFA">
    {[0,1,2,3,4].map(k=>{const y=T+k*(B-T)/4;return <g key={k}><line className="d-grl" x1={L} x2={W-R} y1={y} y2={y}/><text className="d-axis" x={L-6} y={y+3} textAnchor="end">{M(top-top*k/4)}</text></g>;})}
    {rows.map((r,i)=>{const cx=L+gw*i+gw/2;return <g key={r.month}>
      {r.in>0&&<rect x={exp?cx-bw-1:cx-bw/2} y={B-h(r.in)} width={bw} height={h(r.in)} rx="3" fill="#657bfa"/>}
      {exp&&r.out>0&&<rect x={cx+1} y={B-h(r.out)} width={bw} height={h(r.out)} rx="3" fill="#a8b5ff"/>}
      <text className="d-axis" x={cx} y={B+17} textAnchor="middle">{ml(r.month)}</text></g>;})}</svg></div>;}

function Donut({segs,center,caption}:{segs:{v:number;c:string}[];center:string;caption:string}){
  const r=59,Cc=2*Math.PI*r,tot=segs.reduce((a,s)=>a+s.v,0);let off=0;
  return <svg viewBox="0 0 160 160" width="150" height="150" style={{flex:'none'}} role="img" aria-label={`${center} ${caption}`}><circle cx="80" cy="80" r={r} fill="none" stroke="#eef0f5" strokeWidth="17"/>
    {tot>0&&segs.filter(s=>s.v>0).map((s,i)=>{const len=s.v/tot*Cc,o=off;off+=len;return <circle key={i} cx="80" cy="80" r={r} fill="none" stroke={s.c} strokeWidth="17" strokeDasharray={`${len} ${Cc-len}`} strokeDashoffset={-o} transform="rotate(-90 80 80)"/>;})}
    <text x="80" y="78" textAnchor="middle" fontSize="18" fontWeight="800" fill="#1b2540">{center}</text><text x="80" y="94" textAnchor="middle" fontSize="9" fill="#8791a6">{caption}</text></svg>;}

// Synthèse décisionnelle : règles simples appliquées aux indicateurs réels (aucun texte figé)
type Ins={tone:Tone;g:string;k:string;t:string};
function insights(s:any,D:any,presRate:number|null):Ins[]{
  const o:Ins[]=[],ac=D.academic,fn=D.finance,st=D.stock,eq=D.equipment,tr=D.transport,al=D.alerts||{};
  const strong:string[]=[];if(ac?.growth&&ac.growth.pct>0)strong.push(`les effectifs progressent de ${nf1.format(ac.growth.pct)} %`);if(s.success_rate!=null&&s.success_rate>=75)strong.push(`la réussite académique atteint ${P(s.success_rate)}`);
  if(strong.length)o.push({tone:'green',g:'↗',k:'Point fort',t:strong.join(' et ')+'.'});
  const vig:string[]=[];if(fn?.recovery!=null&&fn.recovery<OBJ_RECOUVREMENT)vig.push(`le recouvrement (${P(fn.recovery)}) reste inférieur de ${nf1.format(OBJ_RECOUVREMENT-fn.recovery)} points à l'objectif de ${OBJ_RECOUVREMENT} %`);
  if(s.success_rate!=null&&s.success_rate<60)vig.push(`la réussite académique n'atteint que ${P(s.success_rate)}`);if(presRate!=null&&presRate<90)vig.push(`l'assiduité du jour est de ${P(presRate)}`);
  if(vig.length)o.push({tone:'orange',g:'!',k:'Vigilance',t:vig.join(' ; ')+'.'});
  const act:string[]=[];if(al.overdue>0)act.push(`prioriser les ${pl(al.overdue,'dossier échu','dossiers échus')}`);
  if(al.dropout>0)act.push(`${act.length?'puis ':''}cibler les ${pl(al.dropout,'élève')} cumulant absences et baisse de résultats`);else if(al.absences5>0)act.push(`${act.length?'puis ':''}suivre les ${pl(al.absences5,'élève')} avec 5 absences ou plus`);
  if(act.length)o.push({tone:'red',g:'⚑',k:'Action conseillée',t:act.join(', ')+'.'});
  const ops:string[]=[];if(st?.rupture>0)ops.push(`sécuriser les ${pl(st.rupture,'référence')} en rupture`);else if(st?.low>0)ops.push(`surveiller les ${pl(st.low,'référence')} sous le seuil`);
  if(eq?.maintenance_overdue>0)ops.push(`planifier la maintenance de ${pl(eq.maintenance_overdue,'équipement')}`);if(tr?.docs_expired>0)ops.push(`régulariser ${pl(tr.docs_expired,'document')} de transport expiré(s)`);
  if(ops.length)o.push({tone:'cyan',g:'▦',k:'Opérations',t:ops.join(' ; ')+'.'});
  return o;}

// ----- analyses détaillées (graphiques d'origine, conservés) -----
const Box=({t,children}:{t:string;children:ReactNode})=><div className="d-card pad"><h3 className="text-[13px] font-semibold mb-3">{t}</h3><div className="h-56">{children}</div></div>;
const Bar1=({d,k,x='name',c=C.blue}:{d:any[];k:string;x?:string;c?:string})=><ResponsiveContainer><BarChart data={d}><CartesianGrid strokeDasharray="3 3" stroke="#edf0f5"/><XAxis dataKey={x} tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} width={40}/><Tooltip/><Bar dataKey={k} fill={c} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>;
const Names=({t,rows,f}:{t:string;rows?:any[];f:(r:any)=>string})=><div className="d-card"><h3 className="text-[13px] font-semibold">{t}</h3>{rows&&rows.length?<ul className="d-list">{rows.map((r,i)=><li key={i}><a href={'#/students/'+r.id} className="truncate hover:underline">{r.last_name} {r.first_name}</a><span className="text-slate-500 shrink-0">{f(r)}</span></li>)}</ul>:<Empty>Aucune alerte</Empty>}</div>;

const refresh = () => window.location.reload();
export default function Dashboard({me}:{me:Me}){
  const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
  useEffect(()=>{api('/dashboard').then(setD).catch(e=>setErr(e.message));},[]);
  // Les liens du menu « #/dashboard/<section> » font défiler jusqu'à la section
  useEffect(()=>{if(!d)return;const go=()=>{const m=location.hash.match(/^#\/dashboard\/(\w+)/),calm=matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
    if(!m){scrollTo({top:0,behavior:calm});return;}document.getElementById('sec-'+m[1])?.scrollIntoView({behavior:calm,block:'start'});};
    go();addEventListener('hashchange',go);return()=>removeEventListener('hashchange',go);},[d]);
  if(err)return <p role="alert" className="text-red-600">{err}</p>;if(!d)return <p className="text-slate-500">Chargement…</p>;
  const s=d.stats,c=d.charts,a=d.alerts,D=d.direction||{},ac=D.academic,hr=D.hr,fn=D.finance,st=D.stock,eq=D.equipment,tr=D.transport,al=D.alerts||{},fin=me.perms.includes('finance.read');
  const marked=s.present+s.absent,presRate=marked>0?100*s.present/marked:null,res=ac?.results||{ok:0,mid:0,low:0},resTot=res.ok+res.mid+res.low;
  const crit=st?st.low+st.rupture:0;
  const kpis=[
    <Kpi key="eff" t="Effectif scolarisé" g="♙" tone="blue" v={N(s.students)} sub={ac?.growth?<><span className={ac.growth.pct>=0?'up':'down'}>{ac.growth.pct>=0?'↑':'↓'} {nf1.format(Math.abs(ac.growth.pct))} %</span> vs {ac.growth.previous_label}</>:<>{N(s.new_students)} nouveaux inscrits (30 j)</>}/>,
    <Kpi key="pre" t="Présence aujourd'hui" g="✓" tone="green" v={P(presRate)} sub={marked>0?`${N(s.present-s.late)} présents · ${N(s.absent)} absents · ${N(s.late)} retards`:"Aucun appel enregistré aujourd'hui"}/>,
    <Kpi key="rea" t="Réussite académique" g="✦" tone="purple" v={P(s.success_rate)} sub={s.average!=null?`Moyenne générale ${nf1.format(s.average)} / 20`:'Aucune note enregistrée'}/>,
    ...(fin?[
      <Kpi key="rec" t="Recettes encaissées" g="◈" tone="green" v={M(s.collected)} sub={<>FCFA{fn?.recovery!=null&&<> · <span className="up">{P(fn.recovery)}</span> du montant facturé</>}</>}/>,
      <Kpi key="res" t="Reste à recouvrer" g="◷" tone="orange" v={M(s.debt)} sub={`FCFA · ${pl(a?.unpaid?.count||0,'dossier débiteur','dossiers débiteurs')}`}/>]:[]),
    ...(st?[<Kpi key="sto" t="Disponibilité du stock" g="▦" tone="cyan" v={P(st.availability)} sub={crit>0?<><span className="down">{pl(crit,'référence')}</span> sous le seuil</>:st.total>0?'Aucune référence sous le seuil':'Aucun article enregistré'}/>]:[])];
  const ins=insights(s,D,presRate),today=new Date().toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
  const LV:Record<string,['red'|'orange'|'green'|'blue',string]>={urgent:['red','Urgent'],todo:['orange','À traiter'],planned:['blue','Planifié'],info:['green','Info']};
  const alerts=[
    ...(fin&&al.overdue!=null?[{k:'od',g:'!',tone:'red' as Tone,col:'#cf4a55',t:'Impayés à risque',p:'Frais échus depuis plus de 30 jours',n:al.overdue}]:[]),
    ...(al.absences5!=null?[{k:'ab',g:'◷',tone:'orange' as Tone,col:'#b87a1c',t:'Absences répétées',p:'Élèves avec 5 absences ou plus (30 j)',n:al.absences5}]:[]),
    ...(al.dropout!=null?[{k:'dr',g:'↘',tone:'purple' as Tone,col:'#7a58c9',t:'Risque de décrochage',p:'Résultats en baisse et absentéisme',n:al.dropout}]:[]),
    ...(al.restock!=null?[{k:'rs',g:'▦',tone:'cyan' as Tone,col:'#12808e',t:'Réapprovisionnement',p:'Articles au seuil minimum ou en rupture',n:al.restock}]:[])];
  const flowIn=fn?.cashflow?.reduce((x:number,r:any)=>x+r.in,0)||0,flowOut=fn?.cashflow?.reduce((x:number,r:any)=>x+r.out,0)||0;
  return <div className="dash">
    <div className="d-head"><div><div className="d-crumb">SCHOOL MANAGER PRO / <b>TABLEAU DE BORD</b></div><button onClick={refresh} className="text-sm bg-slate-700 text-white px-3 py-1 rounded mb-4">Actualiser</button><h1>Vue stratégique de l'établissement</h1><p>Bonjour, {me.full_name} · Voici les indicateurs clés de votre établissement.</p></div>
      <div className="flex items-center gap-2.5 no-print">{ac?.year&&<span className="d-chip">📅 Année {ac.year.label}</span>}<button className="d-btn" onClick={()=>window.print()}>⇩ Exporter</button></div></div>
    <section className="d-welcome"><div><h2>Votre établissement, en un seul regard.</h2><p>Les données académiques, financières et opérationnelles réunies pour décider plus vite et agir mieux.</p></div>
      {D.health&&<div className="r hidden sm:block" title={D.health.components.map((x:any)=>`${x.label} : ${P(x.value)}`).join('\n')}>INDICE GLOBAL DE SANTÉ DE L'ÉTABLISSEMENT<strong>{nf1.format(D.health.score)} / 100</strong>Moyenne de {pl(D.health.components.length,'indicateur')} · données du {today}</div>}</section>

    <Sec id="vue" t="Indicateurs de direction" hint="Vue consolidée · année scolaire en cours"><section className="d-grid d-kpis">{kpis}</section></Sec>

    <Sec id="academique" t="Performance scolaire & dynamique des effectifs" hint="Élèves · assiduité · résultats">
      <div className="d-grid d-two">
        <article className="d-card pad"><Head t="Évolution des effectifs & inscriptions" p="Élèves inscrits, cumul mensuel" pill={ac?.growth&&<Pill k={ac.growth.pct>=0?'blue':'orange'}>{ac.growth.pct>=0?'+':'−'}{nf1.format(Math.abs(ac.growth.pct))} % annuel</Pill>}/>
          {ac?.enroll_series?.length>1?<><Trend rows={ac.enroll_series}/><div className="d-legend"><span><i className="d-dot" style={{background:C.blue}}/>Effectif cumulé (axe gauche)</span><span><i className="d-dot" style={{background:C.cyan}}/>Nouvelles inscriptions du mois (axe droit)</span></div></>:<Empty>Pas encore assez d'inscriptions datées pour tracer une courbe.</Empty>}</article>
        <article className="d-card pad"><Head t="Répartition des résultats" p="Moyennes générales des élèves actifs" pill={s.success_rate!=null&&<Pill k="green">{P(s.success_rate)} admis</Pill>}/>
          {resTot>0?<div className="d-donut"><Donut segs={[{v:res.ok,c:C.green},{v:res.mid,c:C.orange},{v:res.low,c:C.red}]} center={P(100*res.ok/resTot)} caption="de réussite"/>
            <div className="d-legl"><div><i className="d-dot" style={{background:C.green}}/>Admis (moyenne ≥ 10)<b>{pl(res.ok,'élève')}</b></div><div><i className="d-dot" style={{background:C.orange}}/>À renforcer (8 à 10)<b>{pl(res.mid,'élève')}</b></div><div><i className="d-dot" style={{background:C.red}}/>En difficulté (&lt; 8)<b>{pl(res.low,'élève')}</b></div></div></div>:<Empty>Aucune note enregistrée pour le moment.</Empty>}</article></div>
      <div className={'d-grid mt-[13px] '+(hr?'d-three':'d-half')}>
        <article className="d-card pad"><Head t="Assiduité par niveau" p="Taux de présence moyen · 30 derniers jours"/>
          {ac?.attendance_levels?.length?ac.attendance_levels.map((l:any,i:number)=><Prog key={l.level} l={l.level} v={P(l.rate)} pc={l.rate||0} c={[C.green,C.blue,C.cyan,C.purple][i%4]}/>):<Empty>Aucun appel enregistré sur les 30 derniers jours.</Empty>}</article>
        <article className="d-card pad"><Head t="Classes à surveiller" p="Assiduité inférieure à 90 % ou moyenne inférieure à 10 / 20" pill={ac&&(ac.watch_total>0?<Pill k="orange">{pl(ac.watch_total,'alerte')}</Pill>:<Pill k="green">Aucune alerte</Pill>)}/>
          {ac?.watch_classes?.length?ac.watch_classes.map((w:any,i:number)=><Prog key={i} l={`${w.name} · ${w.kind}`} v={<span style={{color:w.level==='red'?'#cf4a55':'#b87a1c'}}>{w.value}</span>} pc={w.pct} c={w.level==='red'?C.red:C.orange}/>):<Empty>Aucune classe sous les seuils d'alerte.</Empty>}</article>
        {hr&&<article className="d-card pad"><Head t="Ressources humaines" p="Enseignants et comptes administratifs"/>
          <div className="d-val">{N(hr.teachers)} <small>enseignants</small></div>
          <Prog l="Enseignants" v={N(hr.teachers)} pc={hr.total?100*hr.teachers/hr.total:0} c={C.blue}/><Prog l="Comptes administratifs" v={N(hr.staff_accounts)} pc={hr.total?100*hr.staff_accounts/hr.total:0} c={C.cyan}/>
          {hr.contracts.length>0&&<ul className="d-list">{hr.contracts.map((x:any)=><li key={x.name}><span>{x.name}</span><b>{N(x.n)}</b></li>)}</ul>}</article>}</div>
    </Sec>

    {fin&&fn&&<Sec id="finance" t="Performance financière & trésorerie" hint="Recettes · dépenses · recouvrement"><div className="d-grid d-two">
      <article className="d-card pad"><Head t={fn.cashflow_has_expenses?'Encaissements et dépenses mensuels':'Encaissements mensuels'} p="FCFA · derniers mois" pill={fn.cashflow_has_expenses&&fn.cashflow&&<Pill k={flowIn>=flowOut?'green':'red'}>{flowIn>=flowOut?'Solde positif':'Solde négatif'}</Pill>}/>
        {fn.cashflow?<><Flow rows={fn.cashflow} exp={!!fn.cashflow_has_expenses}/><div className="d-legend"><span><i className="d-dot" style={{background:'#657bfa'}}/>Encaissements</span>{fn.cashflow_has_expenses&&<span><i className="d-dot" style={{background:'#a8b5ff'}}/>Dépenses validées</span>}</div></>:<Empty>Aucun paiement enregistré.</Empty>}</article>
      <article className="d-card pad"><Head t="Recouvrement des frais de scolarité" p="Montants facturés vs encaissés"/>
        <div className="d-val">{P(fn.recovery)}</div><div className="d-sub">Taux de recouvrement global · objectif {OBJ_RECOUVREMENT} %</div>
        <div className="d-track" style={{height:12,margin:'17px 0'}}><div className="d-fill" style={{width:Math.min(100,fn.recovery||0)+'%',background:`linear-gradient(90deg,${C.blue},${C.cyan})`}}/></div>
        <Row l="Montant facturé" v={fcfa(fn.billed)}/><Row l="Encaissé" v={<span style={{color:'#138a64'}}>{fcfa(fn.collected)}</span>}/><Row l="Reste à recouvrer" v={<span style={{color:'#b87a1c'}}>{fcfa(fn.remaining)}</span>}/>
        {fn.budget_total!=null&&fn.budget_total>0&&fn.expenses_total!=null&&<Prog l="Dépenses validées / budget" v={`${M(fn.expenses_total)} / ${M(fn.budget_total)}`} pc={100*fn.expenses_total/fn.budget_total} c={fn.expenses_total>fn.budget_total?C.red:C.blue}/>}
        <div className="d-sub">{pl(a?.unpaid?.count||0,'dossier débiteur','dossiers débiteurs')} · {pl(fn.overdue,'échu','échus')} depuis plus de 30 jours{fn.expenses_pending>0&&<> · {pl(fn.expenses_pending,'dépense')} à valider</>}</div></article></div></Sec>}

    {(st||eq||tr)&&<Sec id="operations" t="Opérations, stocks & patrimoine" hint="Achats · magasins · équipements · transport"><div className="d-grid d-auto">
      {st&&<article className="d-card pad"><Head t="État des stocks" p="Articles et seuils de réapprovisionnement" pill={crit>0?<Pill k="orange">{pl(crit,'alerte')}</Pill>:st.total>0?<Pill k="green">Stock sain</Pill>:undefined}/>
        {st.total>0?<><div className="d-val">{P(st.availability)}</div><div className="d-sub">Références au-dessus du seuil{st.value>0&&<> · valeur {fcfa(st.value)}</>}</div>
          <Prog l="Stock normal" v={pl(st.normal,'référence')} pc={100*st.normal/st.total} c={C.green}/><Prog l="Stock faible" v={pl(st.low,'référence')} pc={100*st.low/st.total} c={C.orange}/><Prog l="Rupture" v={pl(st.rupture,'référence')} pc={100*st.rupture/st.total} c={C.red}/>
          {st.critical.length>0&&<ul className="d-list">{st.critical.map((x:any,i:number)=><li key={i}><span className="truncate">{x.name}</span><span className="shrink-0" style={{color:x.quantity<=0?'#cf4a55':'#b87a1c'}}>{nf.format(x.quantity)} / seuil {nf.format(x.min_threshold)}</span></li>)}</ul>}</>:<Empty>Aucun article de stock enregistré.</Empty>}</article>}
      {eq&&<article className="d-card pad"><Head t="Parc & équipements" p="État du patrimoine scolaire" pill={eq.maintenance_overdue>0?<Pill k="orange">{pl(eq.maintenance_overdue,'maintenance en retard','maintenances en retard')}</Pill>:undefined}/>
        {eq.total>0?<><div className="d-val">{N(eq.total)} <small>équipements suivis</small></div>
          <Prog l="Opérationnels" v={`${N(eq.operational)} · ${P(100*eq.operational/eq.total)}`} pc={100*eq.operational/eq.total} c={C.green}/><Prog l="En maintenance" v={`${N(eq.maintenance)} · ${P(100*eq.maintenance/eq.total)}`} pc={100*eq.maintenance/eq.total} c={C.orange}/><Prog l="En panne" v={`${N(eq.broken)} · ${P(100*eq.broken/eq.total)}`} pc={100*eq.broken/eq.total} c={C.red}/>
          {eq.open_orders!=null&&<div className="d-sub">{pl(eq.open_orders,'ordre de maintenance ouvert','ordres de maintenance ouverts')}</div>}</>:<Empty>Aucun équipement enregistré.</Empty>}</article>}
      {tr&&<div id="sec-transport" className="sec"><article className="d-card pad" style={{height:'100%'}}><Head t="Transport scolaire" p="Flotte et occupation" pill={tr.docs_expired>0?<Pill k="red">{pl(tr.docs_expired,'document expiré','documents expirés')}</Pill>:undefined}/>
        {tr.vehicles>0?<><div className="d-val">{N(tr.vehicles)} <small>véhicules</small></div>
          <Prog l="En circulation" v={`${N(tr.active)} / ${N(tr.vehicles)}`} pc={100*tr.active/tr.vehicles} c={C.green}/>{tr.capacity>0&&<Prog l="Places occupées" v={`${N(tr.students)} / ${N(tr.capacity)}`} pc={tr.occupancy||0} c={C.blue}/>}
          <div className="d-sub">{pl(tr.routes,'circuit actif','circuits actifs')} · {pl(tr.students,'élève transporté','élèves transportés')}{tr.maintenance>0&&<> · {tr.maintenance} en maintenance</>}{tr.out_of_service>0&&<> · {tr.out_of_service} hors service</>}</div>
          {tr.docs.length>0&&<ul className="d-list">{tr.docs.map((x:any,i:number)=><li key={i}><span className="truncate" style={{color:x.expired?'#cf4a55':'#b87a1c'}}>{x.text}</span></li>)}</ul>}</>:<Empty>Aucun véhicule enregistré.</Empty>}</article></div>}</div></Sec>}

    <Sec id="risques" t="Centre d'alertes & décisions prioritaires" hint="Les sujets qui demandent une action de la direction">
      {alerts.length>0&&<section className="d-grid d-auto">{alerts.map(x=><article key={x.k} className="d-card d-alert"><div className={`d-ico i-${x.tone}`} aria-hidden="true">{x.g}</div><div><b>{x.t}</b><p>{x.p}</p></div><div className="n" style={{color:x.col}}>{N(x.n)}</div></article>)}</section>}
      <section className="d-grid d-bottom" style={{marginTop:13}}>
        <article className="d-card pad"><Head t="Registre des actions prioritaires" p="File de priorités générée automatiquement à partir des indicateurs"/>
          {D.priorities?.length?<div className="d-tw"><table className="d-tbl"><thead><tr><th>Priorité / sujet</th><th>Responsable suggéré</th><th>Délai conseillé</th><th>Niveau</th></tr></thead><tbody>{D.priorities.map((x:any,i:number)=><tr key={i}><td><b>{x.title}</b><br/><span className="d-sub">{x.detail}</span></td><td>{x.owner}</td><td>{x.delay}</td><td><Pill k={LV[x.level][0]}>{LV[x.level][1]}</Pill></td></tr>)}</tbody></table></div>:<Empty>Aucune action prioritaire détectée sur les données actuelles.</Empty>}</article>
        <article className="d-card pad d-insight"><h3>✦ Synthèse décisionnelle</h3><p>Lecture automatique des indicateurs consolidés de l'établissement.</p>
          {ins.length?ins.map(x=><div key={x.k} className="d-ir"><span className={`d-ico i-${x.tone}`} aria-hidden="true">{x.g}</span><span><strong>{x.k} :</strong> {x.t}</span></div>):<Empty>Aucun signal particulier à signaler sur les données disponibles.</Empty>}</article></section>
    </Sec>

    <Sec id="suivi" t="Suivi nominatif" hint="Élèves concernés par les alertes · 30 derniers jours"><div className="d-grid d-auto">
      {fin&&a.unpaid&&<Names t={`Impayés (${a.unpaid.count} élèves)`} rows={a.unpaid.top} f={r=>fcfa(r.remaining)}/>}
      {fin&&<Names t="Échéances (15 jours)" rows={a.due_soon} f={r=>`${r.label} · ${r.due_date}`}/>}
      <Names t="Absences élevées (30 j)" rows={a.high_absences} f={r=>r.n+' abs.'}/>
      <Names t="Baisse de performance" rows={a.performance_drop} f={r=>'−'+r.decline+' pts'}/>
      <Names t="Problèmes disciplinaires (30 j)" rows={a.discipline} f={r=>`${r.type} · ${r.date}`}/></div></Sec>

    <Sec id="analyses" t="Analyses détaillées" hint="Effectifs · résultats · assiduité · paiements"><div className="d-grid d-half">
      <Box t="Évolution des inscriptions"><ResponsiveContainer><LineChart data={c.enrollments}><CartesianGrid strokeDasharray="3 3" stroke="#edf0f5"/><XAxis dataKey="month" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} width={30}/><Tooltip/><Line dataKey="n" stroke={C.blue} strokeWidth={2.5} dot={false}/></LineChart></ResponsiveContainer></Box>
      <Box t="Effectif par classe"><Bar1 d={c.class_sizes} k="n"/></Box>
      <Box t="Répartition garçons / filles"><ResponsiveContainer><PieChart><Pie data={c.sex} dataKey="n" nameKey="name" label>{c.sex.map((_:any,i:number)=><Cell key={i} fill={[C.blue,'#db2777'][i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></Box>
      <Box t="Performances par classe (/20)"><Bar1 d={c.class_performance} k="avg" c={C.green}/></Box>
      <Box t="Performances par matière (/20)"><Bar1 d={c.subject_performance} k="avg" c={C.orange}/></Box>
      <Box t="Évolution des moyennes par période"><Bar1 d={c.period_averages} k="avg" x="period"/></Box>
      <Box t="Absences par mois"><Bar1 d={c.absences} k="absences" x="month" c={C.red}/></Box>
      <Box t="Retards par mois"><Bar1 d={c.absences} k="lates" x="month" c={C.orange}/></Box>
      {fin&&<><Box t="Évolution des paiements"><Bar1 d={c.payments} k="total" x="month" c={C.green}/></Box>
      <Box t="Situation financière"><ResponsiveContainer><PieChart><Pie data={c.finance} dataKey="n" nameKey="name" label>{c.finance.map((_:any,i:number)=><Cell key={i} fill={[C.green,C.red][i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></Box></>}</div></Sec>
    <div className="d-foot">School Manager Pro · Centre de pilotage · données consolidées à l'ouverture de la page ({today}).</div></div>;}
