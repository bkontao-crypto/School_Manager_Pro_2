const fs=require('fs'),path=require('path'),{Pdf}=require('./pdf'),UP=path.join(__dirname,'../../uploads');
const U=['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize'];
const T=['','','vingt','trente','quarante','cinquante','soixante'];
const below100=(n,fin)=>{if(n<17)return U[n];if(n<20)return 'dix-'+U[n-10];
 if(n<70){const d=Math.floor(n/10),u=n%10;return T[d]+(u===0?'':(u===1?' et un':'-'+U[u]));}
 if(n<80){const u=n-60;return 'soixante'+(u===11?' et onze':'-'+below100(u,false));}
 if(n===80)return 'quatre-vingt'+(fin?'s':'');return 'quatre-vingt-'+below100(n-80,false);};
const below1000=(n,fin)=>{const h=Math.floor(n/100),r=n%100;let s='';if(h>0)s=(h===1?'cent':U[h]+' cent')+(h>1&&r===0&&fin?'s':'');if(r>0)s+=(s?' ':'')+below100(r,fin);return s;};
// Montant entier en lettres (français)
exports.enLettres=n=>{n=Math.floor(Math.abs(n));if(n===0)return 'zéro';const parts=[],g=[Math.floor(n/1e9)%1000,Math.floor(n/1e6)%1000,Math.floor(n/1e3)%1000,n%1000];
 if(g[0])parts.push(below1000(g[0],false)+' milliard'+(g[0]>1?'s':''));if(g[1])parts.push(below1000(g[1],false)+' million'+(g[1]>1?'s':''));
 if(g[2])parts.push(g[2]===1?'mille':below1000(g[2],false)+' mille');if(g[3])parts.push(below1000(g[3],true));return parts.join(' ');};
const money=n=>new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/[\u202f\u00a0]/g,' ')+' FCFA';
exports.money=money;
exports.pdf=(d,providedSettings)=>{const S=providedSettings||{},p=new Pdf();p.W=595;p.H=420;p.page();const M=30,Wd=535,DG=[.4,.4,.4];
 const logo=(()=>{try{return fs.readFileSync(path.join(UP,'school/logo.jpg'));}catch{return null;}})();if(logo)p.image(logo,M,M,44,44);
 p.text(M,M+2,S.school_name||"NOM DE L'ÉTABLISSEMENT",{size:13,bold:true,align:'center',w:Wd});p.text(M,M+20,[S.address,S.phone].filter(Boolean).join('  -  '),{size:8,align:'center',w:Wd,color:DG});p.line(M,82,M+Wd,82,{lw:1});
 p.text(M,92,'REÇU DE PAIEMENT',{size:15,bold:true,align:'center',w:Wd});p.text(M,112,`N° ${d.receipt}`,{size:10,bold:true,align:'center',w:Wd});
 const rows=[['Date',String(d.paid_at).slice(0,16).replace('T',' ')],['Élève',`${d.last_name.toUpperCase()} ${d.first_name}  (${d.matricule})`],['Classe',d.class_name||'-'],['Versé par',d.payer||'-'],['Objet',d.fee_label||'Frais de scolarité'],['Mode de paiement',d.method]];
 let y=140;rows.forEach(([a,b])=>{p.text(M,y,a+' :',{size:9.5,color:DG});p.text(M+110,y,b,{size:10,bold:a==='Élève'});y+=16;});
 p.rect(M,y+6,Wd,50,{fill:[.93,.95,.99],stroke:[.6,.6,.6]});p.text(M+10,y+13,'MONTANT PAYÉ',{size:8.5,color:DG});p.text(M+10,y+25,money(d.amount),{size:17,bold:true});
 const words=p.wrap('Arrêté à la somme de : '+exports.enLettres(d.amount)+' francs CFA',Wd-20,8.5);words.slice(0,2).forEach((l,i)=>p.text(M+240,y+14+i*11,l,{size:8.5}));y+=68;
 p.text(M,y,'Solde restant après ce paiement :',{size:9.5,color:DG});p.text(M+190,y,money(Math.max(0,d.balance_after)),{size:10,bold:true});y+=16;
 if(d.comment)p.text(M,y,'Commentaire : '+d.comment,{size:9});
 p.text(M,352,'Reçu par : '+(d.cashier||'-'),{size:9});p.text(M+Wd-200,340,"Signature et cachet",{size:9,bold:true,align:'center',w:200});p.rect(M+Wd-200,352,200,44,{stroke:[.6,.6,.6]});
 p.text(M,402,`Document généré le ${new Date().toLocaleDateString('fr-FR')}  -  School Manager Pro`,{size:7,color:DG});
 if(d.cancelled){p.text(M,230,'ANNULÉ',{size:60,bold:true,align:'center',w:Wd,color:[.85,.2,.2]});}
 return p.toBuffer();};
