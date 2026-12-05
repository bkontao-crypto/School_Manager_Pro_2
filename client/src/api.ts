let token=localStorage.getItem('smp_token')||'';
export const setToken=(t:string)=>{token=t;t?localStorage.setItem('smp_token',t):localStorage.removeItem('smp_token');};
export const hasToken=()=>!!token;
export async function api<T=any>(path:string,opts:{method?:string;body?:unknown}={}):Promise<T>{
  const r=await fetch('/api'+path,{method:opts.method||'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:opts.body?JSON.stringify(opts.body):undefined});
  const j=await r.json().catch(()=>({}));
  if(r.status===401&&path!=='/auth/login'){setToken('');location.reload();}
  if(!r.ok)throw new Error(j.error||'Erreur '+r.status);return j;}
export const fcfa=(n:number|null|undefined)=>n==null?'—':new Intl.NumberFormat('fr-FR').format(Math.round(n))+' FCFA';
// Télécharge un fichier protégé (PDF…) avec le jeton d'authentification puis l'ouvre
export async function openFile(path:string,filename:string){
  const r=await fetch('/api'+path,{headers:{Authorization:'Bearer '+localStorage.getItem('smp_token')}});
  if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.error||'Erreur '+r.status);}
  const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=filename;a.target='_blank';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
// Image protégée (logo, bannière) : récupérée avec le jeton puis exposée en adresse locale ; null si absente. Penser à URL.revokeObjectURL.
export async function blobUrl(path:string):Promise<string|null>{
  try{const r=await fetch('/api'+path,{headers:token?{Authorization:'Bearer '+token}:{}});if(!r.ok)return null;return URL.createObjectURL(await r.blob());}catch{return null;}}
