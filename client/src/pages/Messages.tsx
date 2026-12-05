import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {api} from '../api';import type {Me} from '../App';import {Btn,Modal,inp} from '../components/ui';
import {useChat,uploadFile} from '../components/chat/useChat';
import {Att,Attachments,Avatar,Conv,Lightbox,Linkify,Msg,Ticks,dayLabel,host,hhmm,kindLabel,lastSeen,linksIn,listTime,parseDate,size,useNow} from '../components/chat/bits';
type Feat={attachments:boolean;video:boolean;limits_mb:{image:number;file:number;video:number}};
type Up={key:string;name:string;kind:string;progress:number;preview?:string;att?:Att;error?:string};
type Pres={[id:number]:{online:boolean;last_seen_at:string|null}};
type Bus=Set<(e:any)=>void>;
const nowUtc=()=>new Date().toISOString().slice(0,19).replace('T',' ');
const kindOf=(f:File)=>f.type.startsWith('image/')?'image':f.type.startsWith('video/')?'video':'file';

const [show, setShow] = useState(false);
const send = async () => { try { await api('/messages', {method:'POST', body:{}}); } catch(e){} };
export default function Messages({me,openId}:{me:Me;openId:number|null}){
  const [convs,setConvs]=useState<Conv[]>([]);const [loaded,setLoaded]=useState(false);const [q,setQ]=useState('');const [newChat,setNewChat]=useState(false);
  const [feat,setFeat]=useState<Feat>({attachments:false,video:false,limits_mb:{image:10,file:20,video:0}});
  const [presence,setPresence]=useState<Pres>({});const [typing,setTyping]=useState<{[k:string]:number}>({});const bus=useRef<Bus>(new Set());
  const loadConvs=useCallback(async()=>{try{setConvs(await api<Conv[]>('/messaging/conversations'));}catch{/* réseau */}finally{setLoaded(true);}},[]);
  useEffect(()=>{loadConvs();api<Feat>('/messaging/features').then(setFeat).catch(()=>{});},[loadConvs]);
  const {online,send}=useChat((e:any)=>{
    if(e.type==='open'||e.type==='conversation')loadConvs();
    if(e.type==='message'){const m:Msg=e.message,cid:number=e.conversation_id;
      setConvs(cs=>{if(!cs.some(c=>c.id===cid)){loadConvs();return cs;}
        return cs.map(c=>c.id===cid?{...c,last_body:m.body,last_kind:m.attachments[0]?.kind||null,last_sender:m.sender_id,last_message_at:m.created_at,unread:c.unread+(cid===openId&&document.visibilityState==='visible'?0:1)}:c).sort((a,b)=>(b.last_message_at||b.created_at).localeCompare(a.last_message_at||a.created_at));});}
    if(e.type==='presence'){setPresence(p=>({...p,[e.user_id]:{online:!!e.online,last_seen_at:e.last_seen_at}}));setConvs(cs=>cs.map(c=>c.peer_id===e.user_id?{...c,online:!!e.online}:c));}
    if(e.type==='typing')setTyping(t=>({...t,[e.conversation_id+':'+e.user_id]:Date.now()}));
    bus.current.forEach(f=>f(e));});
  const active=convs.find(c=>c.id===openId)||null;
  const shown=useMemo(()=>convs.filter(c=>c.title.toLowerCase().includes(q.trim().toLowerCase())),[convs,q]);
  const unreadTotal=convs.reduce((a,c)=>a+c.unread,0);
  const touch=(cid:number,patch:Partial<Conv>)=>setConvs(cs=>cs.map(c=>c.id===cid?{...c,...patch}:c).sort((a,b)=>(b.last_message_at||b.created_at).localeCompare(a.last_message_at||a.created_at)));
  return <div className="wa"><div className="wa-wrap" data-open={active?'1':'0'}>
    <section className="wa-list" aria-label="Discussions">
      <div className="wa-top"><h2>Messagerie {unreadTotal>0&&<span className="wa-badge" style={{display:'inline-grid',verticalAlign:'middle'}}>{unreadTotal}</span>}</h2>
        <span title={online?'Connecté en temps réel':'Reconnexion…'} style={{width:9,height:9,borderRadius:'50%',background:online?'#00a884':'#f0a43a'}}/>
        <button className="wa-iconbtn" title="Nouvelle discussion" aria-label="Nouvelle discussion" onClick={()=>setNewChat(true)}>✎</button></div>
      <div className="wa-search"><input placeholder="Rechercher une discussion" value={q} onChange={(e:any)=>setQ(e.target.value)} aria-label="Rechercher"/></div>
      <div className="wa-convs">{!loaded?<p className="p-4 text-slate-500">Chargement…</p>:shown.length===0?<p className="p-6 text-center text-slate-500">{q?'Aucune discussion trouvée.':'Aucune discussion. Touchez ✎ pour écrire à quelqu\'un.'}</p>
        :shown.map(c=><a key={c.id} href={'#/messages/'+c.id} className={'wa-row'+(c.id===openId?' on':'')}>
          <Avatar id={c.peer_id??c.id} name={c.title} online={c.online} group={c.type==='group'}/>
          <div className="mid"><div className="l1"><span className="name">{c.title}</span><span className={'time'+(c.unread?' new':'')}>{listTime(c.last_message_at)}</span></div>
            <div className="l2"><span className="prev">{c.last_sender===me.id&&c.last_message_at?'Vous : ':''}{c.last_kind?kindLabel(c.last_kind)+(c.last_body?' ':''):''}{c.last_body||(c.last_message_at?'':'Nouvelle discussion')}</span>{c.unread>0&&<span className="wa-badge">{c.unread}</span>}</div></div></a>)}</div>
    </section>
    {active?<Chat key={active.id} conv={active} me={me} feat={feat} bus={bus.current} send={send} online={online} presence={presence} typing={typing} onTouch={touch} onReload={loadConvs}/>
      :<section className="wa-chat hidden md:flex"><div className="wa-empty"><div><div style={{fontSize:64}}>💬</div><h3>Messagerie School Manager Pro</h3><p>Échangez avec les enseignants, le personnel et les parents :<br/>messages, photos{feat.video?', vidéos':''}, documents et liens.</p></div></div></section>}
    {newChat&&<NewChat me={me} onClose={()=>setNewChat(false)} onOpen={(id:number)=>{setNewChat(false);loadConvs().then(()=>{location.hash='#/messages/'+id;});}}/>}
  </div></div>;
}

function Chat({conv,me,feat,bus,send,online,presence,typing,onTouch,onReload}:{conv:Conv;me:Me;feat:Feat;bus:Bus;send:(o:unknown)=>void;online:boolean;presence:Pres;typing:{[k:string]:number};onTouch:(cid:number,p:Partial<Conv>)=>void;onReload:()=>void}){
  const [msgs,setMsgs]=useState<Msg[]>([]);const [more,setMore]=useState(false);const [text,setText]=useState('');const [reply,setReply]=useState<Msg|null>(null);
  const [ups,setUps]=useState<Up[]>([]);const [menu,setMenu]=useState<number|null>(null);const [box,setBox]=useState<Att|null>(null);const [toast,setToast]=useState('');
  const [attMenu,setAttMenu]=useState(false);const [info,setInfo]=useState<Msg|null>(null);const [gInfo,setGInfo]=useState(false);const [media,setMedia]=useState(false);const [away,setAway]=useState(false);
  const feed=useRef<HTMLDivElement>(null);const aborts=useRef<{[k:string]:()=>void}>({});const lastTyping=useRef(0);const timer=useRef<any>(0);const payloads=useRef<{[id:number]:any}>({});
  const fileImg=useRef<HTMLInputElement>(null);const fileDoc=useRef<HTMLInputElement>(null);const now=useNow(1000);
  const say=(m:string)=>{setToast(m);setTimeout(()=>setToast(''),4500);};
  const bottom=(smooth=false)=>setTimeout(()=>{const f=feed.current;if(f)f.scrollTo({top:f.scrollHeight,behavior:smooth?'smooth':'auto'});},30);
  const markRead=useCallback(()=>{if(document.visibilityState!=='visible')return;if(online)send({type:'read',conversation_id:conv.id});else api(`/messaging/conversations/${conv.id}/read`,{method:'POST',body:{}}).catch(()=>{});onTouch(conv.id,{unread:0});},[conv.id,online,send,onTouch]);
  const load=useCallback(async(initial:boolean)=>{
    try{const r=await api<{messages:Msg[];has_more:boolean}>(`/messaging/conversations/${conv.id}/messages?limit=50`);
      setMsgs(old=>initial?r.messages:mergeStatus(old,r.messages));setMore(r.has_more);if(initial){bottom();markRead();}}catch(e:any){say(e.message);}},[conv.id]);// eslint-disable-line
  useEffect(()=>{load(true);},[load]);
  useEffect(()=>{const h=(e:any)=>{
    if(e.type==='open'){load(false);return;}
    if(e.conversation_id!==conv.id)return;
    if(e.type==='message'){const m:Msg=e.message;setMsgs(old=>old.some(x=>x.id===m.id)?old:[...old,m]);const f=feed.current;if(f&&f.scrollHeight-f.scrollTop-f.clientHeight<200)bottom(true);else setAway(true);markRead();}
    if(e.type==='receipt'){clearTimeout(timer.current);timer.current=setTimeout(()=>load(false),250);}};
    bus.add(h);const vis=()=>{if(document.visibilityState==='visible')markRead();};document.addEventListener('visibilitychange',vis);
    return()=>{bus.delete(h);document.removeEventListener('visibilitychange',vis);};},[bus,conv.id,load,markRead]);
  const olderMsgs=async()=>{if(!msgs.length)return;try{const f=feed.current,h=f?f.scrollHeight:0;const r=await api<{messages:Msg[];has_more:boolean}>(`/messaging/conversations/${conv.id}/messages?limit=50&before=${msgs[0].id}`);setMsgs(o=>[...r.messages,...o]);setMore(r.has_more);setTimeout(()=>{if(f)f.scrollTop=f.scrollHeight-h;},30);}catch(e:any){say(e.message);}};
  // ----- pièces jointes
  const addFiles=(list:FileList|File[]|null)=>{if(!list)return;for(const f of Array.from(list)){const kind=kindOf(f);
    if(!feat.attachments){say('Les pièces jointes ne sont pas incluses dans l\'abonnement de votre établissement.');continue;}
    if(kind==='video'&&!feat.video){say('L\'envoi de vidéos n\'est pas inclus dans l\'abonnement de votre établissement.');continue;}
    const max=(kind==='video'?feat.limits_mb.video:kind==='image'?feat.limits_mb.image:feat.limits_mb.file)*1048576;if(f.size>max){say(`« ${f.name} » est trop volumineux (${Math.round(max/1048576)} Mo maximum).`);continue;}
    const key=Math.random().toString(36).slice(2),preview=kind==='image'?URL.createObjectURL(f):undefined;setUps(u=>[...u,{key,name:f.name,kind,progress:0,preview}]);
    const job=uploadFile(conv.id,f,(p:number)=>setUps(u=>u.map(x=>x.key===key?{...x,progress:p}:x)));aborts.current[key]=job.abort;
    job.promise.then((att:Att)=>setUps(u=>u.map(x=>x.key===key?{...x,att,progress:1}:x))).catch((e:Error)=>setUps(u=>u.map(x=>x.key===key?{...x,error:e.message}:x)));}
    setAttMenu(false);};
  const dropUp=(u:Up)=>{if(u.att)api(`/messaging/attachments/${u.att.id}`,{method:'DELETE'}).catch(()=>{});else aborts.current[u.key]?.();if(u.preview)URL.revokeObjectURL(u.preview);setUps(x=>x.filter(y=>y.key!==u.key));};
  // ----- envoi
  const post=async(tempId:number,payload:any)=>{try{const r=await api<{message:Msg}>(`/messaging/conversations/${conv.id}/messages`,{method:'POST',body:payload});setMsgs(m=>m.map(x=>x.id===tempId?{...r.message,status:r.message.status||'envoyé'}:x));delete payloads.current[tempId];
    onTouch(conv.id,{last_body:r.message.body,last_kind:r.message.attachments[0]?.kind||null,last_sender:me.id,last_message_at:r.message.created_at});}catch(e:any){setMsgs(m=>m.map(x=>x.id===tempId?{...x,pending:false,failed:true}:x));say(e.message);}};
  const submit=()=>{const body=text.trim(),ready=ups.filter(u=>u.att);if(!body&&!ready.length)return;if(ups.some(u=>!u.att&&!u.error)){say('Patientez la fin de l\'envoi des fichiers.');return;}if(ups.some(u=>u.error)){say('Retirez les fichiers en erreur avant d\'envoyer.');return;}
    const tempId=-Date.now(),payload={body,attachment_ids:ready.map(u=>(u.att as Att).id),reply_to:reply?reply.id:undefined};payloads.current[tempId]=payload;
    setMsgs(m=>[...m,{id:tempId,sender_id:me.id,sender_name:me.full_name,body,created_at:nowUtc(),attachments:ready.map(u=>u.att as Att),reply_to:reply?{id:reply.id,sender_name:reply.sender_name,body:reply.body.slice(0,120),kind:reply.attachments[0]?.kind||null}:null,pending:true,status:'envoyé'}]);
    setText('');setUps([]);setReply(null);bottom(true);post(tempId,payload);};
  const retry=(m:Msg)=>{setMsgs(o=>o.map(x=>x.id===m.id?{...x,failed:false,pending:true}:x));post(m.id,payloads.current[m.id]||{body:m.body});};
  const onType=(v:string)=>{setText(v);if(Date.now()-lastTyping.current>3000&&v){lastTyping.current=Date.now();send({type:'typing',conversation_id:conv.id});}};
  const onPaste=(e:any)=>{const items:DataTransferItem[]=Array.from(e.clipboardData?.items||[]);const files=items.filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter((f):f is File=>!!f);if(files.length){e.preventDefault();addFiles(files);}};
  // ----- en-tête : présence et saisie en cours
  const typers=Object.entries(typing).filter(([k,t])=>k.startsWith(conv.id+':')&&now-t<4000&&+k.split(':')[1]!==me.id).map(([k])=>conv.members.find(m=>m.id===+k.split(':')[1])?.full_name.split(' ')[0]||'Quelqu\'un');
  const pr=conv.peer_id?presence[conv.peer_id]:undefined;const peerOnline=conv.peer_id?(pr?pr.online:!!conv.online):false;
  const [seen,setSeen]=useState<string|null>(null);
  useEffect(()=>{if(conv.peer_id)api<Pres>('/messaging/presence?user_ids='+conv.peer_id).then(r=>setSeen(r[conv.peer_id as number]?.last_seen_at??null)).catch(()=>{});},[conv.peer_id]);
  const sub=typers.length?<span className="wa-typing">{conv.type==='group'?typers.join(', ')+' écrit…':'écrit…'}</span>:conv.type==='group'?conv.members.map(m=>m.id===me.id?'Vous':m.full_name.split(' ')[0]).join(', '):peerOnline?'en ligne':(pr?.last_seen_at||seen)?lastSeen(pr?.last_seen_at||seen):'hors ligne';
  // ----- rendu des messages (séparateurs de date, noms d'expéditeur dans les groupes)
  const rows:any[]=[];let prevDay='',prevSender=0;for(const m of msgs){const d=dayLabel(m.created_at);if(d!==prevDay){rows.push({k:'d'+m.id,day:d});prevDay=d;prevSender=0;}rows.push({k:m.id,m,first:prevSender!==m.sender_id});prevSender=m.sender_id;}
  const jump=(id:number)=>{const el=document.getElementById('m'+id);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});}};
  return <section className="wa-chat" onDragOver={(e:any)=>e.preventDefault()} onDrop={(e:any)=>{e.preventDefault();addFiles(e.dataTransfer?.files||null);}} onClick={()=>{if(menu!==null)setMenu(null);if(attMenu)setAttMenu(false);}}>
    <div className="wa-head" onClick={()=>conv.type==='group'?setGInfo(true):setMedia(true)}><button className="wa-iconbtn md:hidden" aria-label="Retour" onClick={(e:any)=>{e.stopPropagation();location.hash='#/messages';}}>←</button>
      <Avatar id={conv.peer_id??conv.id} name={conv.title} online={peerOnline&&conv.type==='direct'} group={conv.type==='group'} small/>
      <div style={{minWidth:0,flex:1}}><div className="t">{conv.title}</div><div className={'s'+(peerOnline&&!typers.length?' on':'')}>{sub}</div></div>
      <button className="wa-iconbtn" title="Médias, documents et liens" aria-label="Médias, documents et liens" onClick={(e:any)=>{e.stopPropagation();setMedia(true);}}>🖼</button></div>
    <div className="wa-feed" ref={feed} onScroll={(e:any)=>{const f=e.currentTarget;setAway(f.scrollHeight-f.scrollTop-f.clientHeight>300);}}>
      {more&&<div className="wa-day"><button onClick={olderMsgs} style={{background:'#fff',borderRadius:8,padding:'5px 14px',fontSize:12.5,color:'#027eb5'}}>Messages plus anciens</button></div>}
      {rows.length===0&&<div className="wa-day"><span>Aucun message. Dites bonjour 👋</span></div>}
      {rows.map(r=>r.day?<div key={r.k} className="wa-day"><span>{r.day}</span></div>:<Bubble key={r.k} m={r.m} mine={r.m.sender_id===me.id} group={conv.type==='group'} first={r.first} open={menu===r.m.id} onMenu={()=>setMenu(menu===r.m.id?null:r.m.id)} onReply={()=>{setReply(r.m);setMenu(null);}} onInfo={()=>{setInfo(r.m);setMenu(null);}} onBox={setBox} onJump={jump} onRetry={()=>retry(r.m)} onCopy={()=>{navigator.clipboard?.writeText(r.m.body).catch(()=>{});setMenu(null);}}/>)}
    </div>
    {away&&<button className="wa-down" aria-label="Aller au dernier message" onClick={()=>{bottom(true);setAway(false);}}>⌄</button>}
    {toast&&<div className="wa-toast" role="status">{toast}</div>}
    {reply&&<div className="wa-replybar"><div><span style={{flex:1,minWidth:0}}><b style={{color:'#008069',fontSize:13}}>{reply.sender_id===me.id?'Vous':reply.sender_name}</b><span style={{display:'block',color:'#667781',fontSize:13,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{reply.attachments[0]?kindLabel(reply.attachments[0].kind)+' ':''}{reply.body}</span></span><button aria-label="Annuler la réponse" onClick={()=>setReply(null)}>✕</button></div></div>}
    {ups.length>0&&<div className="wa-tray">{ups.map(u=><div key={u.key} className="wa-chipf" title={u.error||u.name}>{u.preview&&<img src={u.preview} alt=""/>}{!u.preview&&<span>{u.kind==='video'?'🎥':'📄'}<br/>{u.name.slice(0,18)}</span>}
      {u.error&&<span style={{position:'absolute',inset:0,background:'#fffe',color:'#c62828',padding:3,fontSize:10,display:'grid',placeItems:'center'}}>{u.error.slice(0,60)}</span>}
      <button className="x" aria-label="Retirer" onClick={()=>dropUp(u)}>✕</button>{!u.error&&<span className="bar" style={{width:Math.round(u.progress*100)+'%',background:u.att?'#00a884':'#34b7f1'}}/>}</div>)}</div>}
    <div className="wa-comp">
      {attMenu&&<div className="wa-attmenu" onClick={(e:any)=>e.stopPropagation()}>
        {feat.attachments?<><button onClick={()=>fileImg.current?.click()}><i style={{background:'#bf59cf'}}>🖼</i>Photo{feat.video?' ou vidéo':''}</button><button onClick={()=>fileDoc.current?.click()}><i style={{background:'#5157ae'}}>📄</i>Document</button>
          {!feat.video&&<small style={{padding:'4px 12px',color:'#667781',maxWidth:220}}>Les vidéos ne sont pas incluses dans l'abonnement de votre établissement.</small>}</>:<small style={{padding:'8px 12px',color:'#667781',maxWidth:220}}>Les pièces jointes ne sont pas incluses dans l'abonnement de votre établissement.</small>}</div>}
      <input ref={fileImg} type="file" hidden multiple accept={feat.video?'image/*,video/*':'image/*'} onChange={(e:any)=>{addFiles(e.target.files);e.target.value='';}}/>
      <input ref={fileDoc} type="file" hidden multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.zip" onChange={(e:any)=>{addFiles(e.target.files);e.target.value='';}}/>
      <button className="wa-iconbtn" aria-label="Joindre un fichier" title="Joindre" onClick={(e:any)=>{e.stopPropagation();setAttMenu(!attMenu);}}>📎</button>
      <textarea rows={1} value={text} placeholder="Écrire un message" aria-label="Message" onChange={(e:any)=>{onType(e.target.value);e.target.style.height='auto';e.target.style.height=Math.min(140,e.target.scrollHeight)+'px';}} onPaste={onPaste}
        onKeyDown={(e:any)=>{if(e.key==='Enter'&&!e.shiftKey&&window.matchMedia('(min-width:768px)').matches){e.preventDefault();submit();}}}/>
      <button className="wa-send" aria-label="Envoyer" disabled={!text.trim()&&!ups.some(u=>u.att)} onClick={submit}>➤</button></div>
    {box&&<Lightbox att={box} onClose={()=>setBox(null)}/>}
    {info&&<InfoModal m={info} onClose={()=>setInfo(null)}/>}
    {gInfo&&<GroupModal conv={conv} me={me} onClose={()=>setGInfo(false)} onChanged={onReload} onMedia={()=>{setGInfo(false);setMedia(true);}}/>}
    {media&&<MediaModal conv={conv} msgs={msgs} onClose={()=>setMedia(false)} onBox={(a:Att)=>setBox(a)}/>}
  </section>;
}
// Conserve les messages en cours d'envoi ; met à jour coches et pièces jointes des messages déjà affichés
function mergeStatus(old:Msg[],fresh:Msg[]):Msg[]{
  const by=new Map<number,Msg>(fresh.map(m=>[m.id,m]));const known=new Set(old.map(m=>m.id));
  const kept=old.map(m=>by.get(m.id)||m);const added=fresh.filter(m=>!known.has(m.id));
  return [...kept,...added].sort((a,b)=>(a.id<0?1:0)-(b.id<0?1:0)||(a.id<0&&b.id<0?b.id-a.id:a.id-b.id));
}
function Bubble({m,mine,group,first,open,onMenu,onReply,onInfo,onBox,onJump,onRetry,onCopy}:{m:Msg;mine:boolean;group:boolean;first:boolean;open:boolean;onMenu:()=>void;onReply:()=>void;onInfo:()=>void;onBox:(a:Att)=>void;onJump:(id:number)=>void;onRetry:()=>void;onCopy:()=>void}){
  const links=linksIn(m.body);
  return <div className={'wa-line '+(mine?'out':'in')} id={'m'+m.id}><div className={'wa-msg '+(mine?'out':'in')} style={{marginTop:first?6:0}}>
    {group&&!mine&&first&&<div className="who" style={{color:'#00897b'}}>{m.sender_name}</div>}
    {m.reply_to&&<div className="wa-quote" onClick={()=>onJump(m.reply_to!.id)}><b>{m.reply_to.sender_name}</b><span>{m.reply_to.kind?kindLabel(m.reply_to.kind)+' ':''}{m.reply_to.body}</span></div>}
    <Attachments list={m.attachments} onOpen={onBox}/>
    {m.body&&<div className="txt"><Linkify text={m.body}/></div>}
    {links[0]&&<a className="wa-linkchip" href={links[0]} target="_blank" rel="noopener noreferrer">🔗 {host(links[0])}</a>}
    <span className="meta">{hhmm(m.created_at)}{mine&&(m.failed?<button onClick={onRetry} title="Renvoyer" style={{minWidth:0,minHeight:0}}><Ticks failed/></button>:<Ticks status={m.status} pending={m.pending}/>)}</span><div style={{clear:'both'}}/>
    {!m.pending&&!m.failed&&<button className="wa-chev" aria-label="Options du message" onClick={(e:any)=>{e.stopPropagation();onMenu();}}>⌄</button>}
    {open&&<div className="wa-pop" onClick={(e:any)=>e.stopPropagation()}><button onClick={onReply}>↩ Répondre</button>{m.body&&<button onClick={onCopy}>⧉ Copier</button>}{mine&&<button onClick={onInfo}>ⓘ Infos du message</button>}</div>}
  </div></div>;
}
function InfoModal({m,onClose}:{m:Msg;onClose:()=>void}){
  const [rows,setRows]=useState<{user_id:number;full_name:string;delivered_at:string|null;read_at:string|null}[]|null>(null);
  useEffect(()=>{api<any[]>(`/messaging/messages/${m.id}/receipts`).then(setRows).catch(()=>setRows([]));},[m.id]);
  const fmt=(s:string)=>parseDate(s).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const read=(rows||[]).filter(r=>r.read_at),recv=(rows||[]).filter(r=>!r.read_at&&r.delivered_at),wait=(rows||[]).filter(r=>!r.delivered_at);
  const sec=(t:string,l:typeof read,k:'read_at'|'delivered_at',c:string)=>l.length>0&&<div className="mb-3"><div className="text-sm font-semibold" style={{color:c}}>{t} ({l.length})</div>{l.map(r=><div key={r.user_id} className="flex justify-between text-sm py-1.5 border-b"><span>{r.full_name}</span><span className="text-slate-500">{fmt(r[k] as string)}</span></div>)}</div>;
  return <Modal t="Infos du message" onClose={onClose}>{rows===null?<p>Chargement…</p>:<>{sec('✓✓ Vu par',read,'read_at','#53bdeb')}{sec('✓✓ Reçu par',recv,'delivered_at','#667781')}{wait.length>0&&<div><div className="text-sm font-semibold text-slate-500">✓ Pas encore reçu ({wait.length})</div>{wait.map(r=><div key={r.user_id} className="text-sm py-1.5 border-b">{r.full_name}</div>)}</div>}</>}</Modal>;
}
function Directory({me,exclude,onPick,multi}:{me:Me;exclude?:number[];onPick:(v:any)=>void;multi:boolean}){
  const [q,setQ]=useState('');const [list,setList]=useState<any[]>([]);const [sel,setSel]=useState<any[]>([]);
  useEffect(()=>{const t=setTimeout(()=>api<any[]>('/messaging/users?q='+encodeURIComponent(q)).then(setList).catch(()=>setList([])),200);return()=>clearTimeout(t);},[q]);
  const rows=list.filter(u=>u.id!==me.id&&!(exclude||[]).includes(u.id));
  const toggle=(u:any)=>{const s=sel.some(x=>x.id===u.id)?sel.filter(x=>x.id!==u.id):[...sel,u];setSel(s);onPick(s);};
  return <div><input className={inp} placeholder="Rechercher une personne" value={q} onChange={(e:any)=>setQ(e.target.value)} aria-label="Rechercher une personne"/>
    <div style={{maxHeight:'46vh',overflowY:'auto',marginTop:8}}>{rows.length===0&&<p className="text-sm text-slate-500 p-3">Aucune personne trouvée.</p>}
      {rows.map(u=><div key={u.id} className="wa-row" style={{height:60,padding:0}} onClick={()=>multi?toggle(u):onPick(u)}><Avatar id={u.id} name={u.full_name} online={u.online} small/><div className="mid"><div className="l1"><span className="name">{u.full_name}</span>{multi&&sel.some(x=>x.id===u.id)&&<span style={{color:'#00a884',fontSize:20}}>✔</span>}</div><div className="l2"><span className="prev">{u.role}</span></div></div></div>)}</div></div>;
}
function NewChat({me,onClose,onOpen}:{me:Me;onClose:()=>void;onOpen:(id:number)=>void}){
  const [mode,setMode]=useState<'direct'|'group'>('direct');const [title,setTitle]=useState('');const [sel,setSel]=useState<any[]>([]);const [err,setErr]=useState('');
  const direct=async(u:any)=>{try{onOpen((await api<{id:number}>('/messaging/conversations',{method:'POST',body:{type:'direct',user_id:u.id}})).id);}catch(e:any){setErr(e.message);}};
  const group=async()=>{setErr('');try{onOpen((await api<{id:number}>('/messaging/conversations',{method:'POST',body:{type:'group',title,user_ids:sel.map(x=>x.id)}})).id);}catch(e:any){setErr(e.message);}};
  return <Modal t={mode==='direct'?'Nouvelle discussion':'Nouveau groupe'} onClose={onClose}>
    {me.role!=='parent'&&<div className="flex gap-2 mb-3"><Btn kind={mode==='direct'?'primary':'ghost'} onClick={()=>setMode('direct')}>Discussion</Btn><Btn kind={mode==='group'?'primary':'ghost'} onClick={()=>setMode('group')}>Groupe</Btn></div>}
    {mode==='group'&&<input className={inp+' mb-2'} placeholder="Nom du groupe" value={title} onChange={(e:any)=>setTitle(e.target.value)} maxLength={80} aria-label="Nom du groupe"/>}
    <Directory me={me} multi={mode==='group'} onPick={mode==='group'?setSel:direct}/>
    {err&&<p className="text-sm text-red-600 mt-2">{err}</p>}
    {mode==='group'&&<div className="flex justify-end mt-3"><Btn disabled={title.trim().length<2||!sel.length} onClick={group}>Créer le groupe ({sel.length})</Btn></div>}</Modal>;
}
function GroupModal({conv,me,onClose,onChanged,onMedia}:{conv:Conv;me:Me;onClose:()=>void;onChanged:()=>void;onMedia:()=>void}){
  const mine=conv.members.find(m=>m.id===me.id);const admin=mine?.role==='admin';const [add,setAdd]=useState(false);const [pick,setPick]=useState<any[]>([]);const [err,setErr]=useState('');
  const call=async(fn:()=>Promise<unknown>,after?:()=>void)=>{setErr('');try{await fn();onChanged();after?.();}catch(e:any){setErr(e.message);}};
  return <Modal t={conv.title} onClose={onClose}>
    <p className="text-sm text-slate-500 mb-3">Groupe · {conv.members.length} participant(s)</p>
    <div className="mb-3">{conv.members.map(m=><div key={m.id} className="flex items-center gap-3 py-2 border-b"><Avatar id={m.id} name={m.full_name} small/><div className="flex-1 min-w-0"><div className="font-medium truncate">{m.id===me.id?'Vous':m.full_name}</div><div className="text-xs text-slate-500">{m.role==='admin'?'Administrateur du groupe':''}</div></div>
      {admin&&m.id!==me.id&&<button className="text-sm text-red-600" onClick={()=>call(()=>api(`/messaging/conversations/${conv.id}/members/${m.id}`,{method:'DELETE'}))}>Retirer</button>}</div>)}</div>
    {admin&&!add&&<Btn kind="ghost" onClick={()=>setAdd(true)}>＋ Ajouter des participants</Btn>}
    {add&&<div className="mt-2"><Directory me={me} multi onPick={setPick} exclude={conv.members.map(m=>m.id)}/><div className="flex justify-end mt-2"><Btn disabled={!pick.length} onClick={()=>call(()=>api(`/messaging/conversations/${conv.id}/members`,{method:'POST',body:{user_ids:pick.map(x=>x.id)}}),()=>setAdd(false))}>Ajouter ({pick.length})</Btn></div></div>}
    {err&&<p className="text-sm text-red-600 mt-2">{err}</p>}
    <div className="flex gap-2 justify-between mt-4"><Btn kind="ghost" onClick={onMedia}>Médias, documents et liens</Btn><Btn kind="danger" onClick={()=>{if(confirm('Quitter ce groupe ?'))call(()=>api(`/messaging/conversations/${conv.id}/members/${me.id}`,{method:'DELETE'}),()=>{location.hash='#/messages';});}}>Quitter le groupe</Btn></div></Modal>;
}
function MediaModal({conv,msgs,onClose,onBox}:{conv:Conv;msgs:Msg[];onClose:()=>void;onBox:(a:Att)=>void}){
  const [tab,setTab]=useState<'media'|'file'|'links'>('media');const [rows,setRows]=useState<(Att&{created_at:string;sender_name:string})[]|null>(null);
  useEffect(()=>{if(tab==='links'){setRows([]);return;}setRows(null);api<any[]>(`/messaging/conversations/${conv.id}/media?kind=${tab}`).then(setRows).catch(()=>setRows([]));},[tab,conv.id]);
  const links=msgs.flatMap(m=>linksIn(m.body).map(l=>({l,m})));
  return <Modal t="Médias, documents et liens" onClose={onClose}><div className="flex gap-2 mb-3">{(['media','file','links'] as const).map(t=><Btn key={t} kind={tab===t?'primary':'ghost'} onClick={()=>setTab(t)}>{t==='media'?'Médias':t==='file'?'Documents':'Liens'}</Btn>)}</div>
    {rows===null?<p>Chargement…</p>:tab==='media'?(rows.length?<div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:4}}>{rows.map(a=>a.kind==='image'?<img key={a.id} src={a.url} alt={a.name} loading="lazy" style={{width:'100%',aspectRatio:'1',objectFit:'cover',cursor:'pointer',borderRadius:4}} onClick={()=>onBox(a)}/>:<div key={a.id} onClick={()=>onBox(a)} style={{aspectRatio:'1',background:'#111',color:'#fff',display:'grid',placeItems:'center',borderRadius:4,cursor:'pointer',fontSize:28}} title={a.name}>▶</div>)}</div>:<p className="text-slate-500">Aucun média.</p>)
      :tab==='file'?(rows.length?rows.map(a=><a key={a.id} href={a.url} download={a.name} className="flex justify-between gap-3 py-2 border-b text-sm"><span className="truncate">📄 {a.name}</span><span className="text-slate-500 shrink-0">{size(a.size)}</span></a>):<p className="text-slate-500">Aucun document.</p>)
      :(links.length?links.map((x,i)=><a key={i} href={x.l} target="_blank" rel="noopener noreferrer" className="block py-2 border-b text-sm break-all text-blue-700">🔗 {x.l}<span className="block text-xs text-slate-500">{x.m.sender_name} · {hhmm(x.m.created_at)}</span></a>):<p className="text-slate-500">Aucun lien dans les messages chargés.</p>)}</Modal>;
}
