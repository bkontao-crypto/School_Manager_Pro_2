import {useEffect,useState} from 'react';import {api,blobUrl} from '../api';
// Bannière du haut, personnalisable depuis « Paramètres & sécurité » (texte, sous-titre, bouton, image, assombrissement, hauteur, logo).
export type BannerCfg={enabled:number;title:string;subtitle:string;cta_label:string;cta_link:string;overlay:number;text:'light'|'dark';height:'compact'|'normal'|'large';show_logo:number;image:{ext:string;v:string}|null};
export const BANNER_DEFAULTS:BannerCfg={enabled:1,title:'',subtitle:'',cta_label:'',cta_link:'',overlay:35,text:'light',height:'normal',show_logo:1,image:null};
const H={compact:'min-h-[112px]',normal:'min-h-[150px] sm:min-h-[190px]',large:'min-h-[200px] sm:min-h-[270px]'};
// Affichage pur (utilisé aussi par l'aperçu des paramètres) : aucune requête ici.
export function BannerView({cfg,schoolName,imageUrl,logoUrl}:{cfg:BannerCfg;schoolName:string;imageUrl:string|null;logoUrl:string|null}){
  if(!cfg.enabled)return null;
  const light=cfg.text==='light',title=cfg.title||schoolName||'School Manager Pro',ext=/^https?:/.test(cfg.cta_link);
  const bg=imageUrl?{backgroundImage:`url("${imageUrl}")`,backgroundSize:'cover',backgroundPosition:'center'}:{backgroundImage:light?'linear-gradient(115deg,#0d2250 0%,#1b47ad 55%,#3b82f6 100%)':'linear-gradient(115deg,#f1f6ff 0%,#d6e5ff 60%,#bcd4ff 100%)'};
  const shade=light?`rgba(7,18,46,${cfg.overlay/100})`:`rgba(255,255,255,${cfg.overlay/100})`;
  return <section aria-label="Bannière de l'établissement" data-testid="school-banner" className={`no-print relative overflow-hidden ${H[cfg.height]} flex items-center`} style={bg}>
    <div className="absolute inset-0" style={{background:shade}} aria-hidden="true"/>
    <div className={`relative z-10 w-full flex items-center gap-3 sm:gap-6 px-4 sm:px-8 py-4 ${light?'text-white':'text-slate-900'}`}>
      {cfg.show_logo===1&&logoUrl&&<img src={logoUrl} alt="" className="shrink-0 w-14 h-14 sm:w-[84px] sm:h-[84px] rounded-full object-cover bg-white border-[3px] sm:border-4 border-white shadow-lg"/>}
      <div className="min-w-0 flex-1"><h2 className="font-extrabold leading-tight text-[22px] sm:text-[38px] break-words" style={{textShadow:light?'0 2px 10px rgba(0,0,0,.45)':'none'}}>{title}</h2>
        {cfg.subtitle&&<p className="mt-1 text-sm sm:text-lg font-medium opacity-95 break-words">{cfg.subtitle}</p>}
        {cfg.cta_label&&cfg.cta_link&&<a href={cfg.cta_link} {...(ext?{target:'_blank',rel:'noopener noreferrer'}:{})} className="mt-3 inline-flex items-center gap-2 rounded-full bg-white text-blue-800 font-bold text-sm sm:text-base px-5 py-2.5 shadow-md hover:shadow-lg transition">{cfg.cta_label} <span aria-hidden="true">→</span></a>}</div></div></section>;}
// Version branchée sur les paramètres de l'établissement ; se recharge quand l'écran « Paramètres » enregistre.
export default function SchoolBanner(){
  const [d,setD]=useState<{cfg:BannerCfg;name:string;hasLogo:boolean}|null>(null);const [img,setImg]=useState<string|null>(null);const [logo,setLogo]=useState<string|null>(null);const [tick,setTick]=useState(0);
  useEffect(()=>{const f=()=>setTick(x=>x+1);addEventListener('smp-settings-changed',f);return()=>removeEventListener('smp-settings-changed',f);},[]);
  useEffect(()=>{let off=false;api<any>('/settings').then(s=>{if(!off)setD({cfg:{...BANNER_DEFAULTS,...(s.banner||{})},name:s.school_name||'',hasLogo:!!s.has_logo});}).catch(()=>{});return()=>{off=true;};},[tick]);
  useEffect(()=>{let u:string|null=null,off=false;if(d&&d.cfg.enabled&&d.cfg.image)blobUrl('/settings/banner-image').then(x=>{if(off&&x)URL.revokeObjectURL(x);else{u=x;setImg(x);}});else setImg(null);return()=>{off=true;if(u)URL.revokeObjectURL(u);};},[d&&d.cfg.image&&d.cfg.image.v,d&&d.cfg.enabled]);
  useEffect(()=>{let u:string|null=null,off=false;if(d&&d.cfg.enabled&&d.cfg.show_logo&&d.hasLogo)blobUrl('/settings/logo').then(x=>{if(off&&x)URL.revokeObjectURL(x);else{u=x;setLogo(x);}});else setLogo(null);return()=>{off=true;if(u)URL.revokeObjectURL(u);};},[d&&d.hasLogo,d&&d.cfg.enabled,d&&d.cfg.show_logo,tick]);
  if(!d)return null;return <BannerView cfg={d.cfg} schoolName={d.name} imageUrl={img} logoUrl={logo}/>;}
