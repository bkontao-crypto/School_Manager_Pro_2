import {useCallback,useEffect,useRef,useState} from 'react';
import {api} from '../../api';
// Connexion temps réel : obtient un ticket à usage unique (API authentifiée) puis ouvre /ws ; reconnexion automatique avec délai croissant.
export function useChat(onEvent:(e:any)=>void){
  const [online,setOnline]=useState(false);const ws=useRef<WebSocket|null>(null);const cb=useRef(onEvent);cb.current=onEvent;
  useEffect(()=>{
    let stop=false,retry=0;let timer:any=0;
    const connect=async():Promise<void>=>{
      try{
        const t=await api<{ticket:string}>('/messaging/ws-ticket',{method:'POST',body:{}});if(stop)return;
        const s=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws?ticket='+encodeURIComponent(t.ticket));ws.current=s;
        s.onopen=()=>{retry=0;setOnline(true);cb.current({type:'open'});};
        s.onmessage=(e:MessageEvent)=>{try{cb.current(JSON.parse(String(e.data)));}catch{/* message illisible ignoré */}};
        s.onclose=()=>{setOnline(false);if(!stop){retry++;timer=setTimeout(connect,Math.min(30000,1000*2**Math.min(retry,5)));}};
      }catch{if(!stop){retry++;timer=setTimeout(connect,Math.min(30000,1000*2**Math.min(retry,5)));}}
    };
    connect();
    return()=>{stop=true;clearTimeout(timer);ws.current?.close();};
  },[]);
  const send=useCallback((o:unknown)=>{if(ws.current&&ws.current.readyState===1)ws.current.send(JSON.stringify(o));},[]);
  return {online,send};
}
// Envoi d'un fichier (corps binaire) avec progression ; le message est envoyé ensuite avec attachment_ids.
export function uploadFile(cid:number,file:File,onProgress:(p:number)=>void):{promise:Promise<any>;abort:()=>void}{
  const x=new XMLHttpRequest();
  const promise=new Promise<any>((res,rej)=>{
    x.open('POST',`/api/messaging/conversations/${cid}/attachments`);
    x.setRequestHeader('Authorization','Bearer '+(localStorage.getItem('smp_token')||''));x.setRequestHeader('X-File-Name',encodeURIComponent(file.name||'fichier'));x.setRequestHeader('Content-Type','application/octet-stream');
    x.upload.onprogress=(e:ProgressEvent)=>{if(e.lengthComputable)onProgress(e.loaded/e.total);};
    x.onload=()=>{let j:any={};try{j=JSON.parse(x.responseText);}catch{/* corps non JSON */}if(x.status>=200&&x.status<300)res(j);else rej(new Error(j.error||'Échec de l\'envoi ('+x.status+')'));};
    x.onerror=()=>rej(new Error('Connexion interrompue pendant l\'envoi'));x.onabort=()=>rej(new Error('Envoi annulé'));x.send(file);
  });
  return {promise,abort:()=>x.abort()};
}
