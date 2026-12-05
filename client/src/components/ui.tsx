import {ReactNode} from 'react';
export const Badge=({s}:{s:string})=><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${({actif:'bg-green-100 text-green-800',suspendu:'bg-amber-100 text-amber-800',archivé:'bg-slate-200 text-slate-700'} as any)[s]||'bg-blue-100 text-blue-800'}`}>{s}</span>;
export const Field=({l,children}:{l:string;children:ReactNode})=><label className="block text-sm"><span className="text-slate-600">{l}</span>{children}</label>;
export const inp="mt-1 w-full border rounded-lg p-2.5 bg-white";
export const Btn=({children,onClick,kind='primary',disabled}:{children:ReactNode;onClick?:()=>void;kind?:'primary'|'ghost'|'danger';disabled?:boolean})=>
  <button disabled={disabled} onClick={onClick} className={`rounded-[10px] px-4 py-2.5 text-sm font-medium disabled:opacity-50 ${kind==='primary'?'bg-blue-700 text-white shadow-[0_5px_14px_#536dfe35]':kind==='danger'?'bg-red-600 text-white':'border border-[#e8ebf2] bg-white text-[#46516a]'}`}>{children}</button>;
export const Modal=({t,onClose,children}:{t:string;onClose:()=>void;children:ReactNode})=>
  <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"><div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 sm:p-6">
    <div className="flex justify-between items-center mb-4"><h2 className="font-semibold">{t}</h2><button aria-label="Fermer" className="w-11 h-11 -mr-2 text-xl flex items-center justify-center" onClick={onClose}>✕</button></div>{children}</div></div>;
