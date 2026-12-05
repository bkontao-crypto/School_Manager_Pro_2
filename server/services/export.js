const fs=require('fs'),path=require('path'),{Pdf}=require('./pdf'),X=require('./xlsx');
const UP=path.join(__dirname,'../../uploads'),settings=res=>res.school_settings||{};
const nf=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
const txt=(v,f)=>v==null||v===''?'':f==='percent'?String(v).replace('.',',')+' %':(f==='money'||f==='number')&&typeof v==='number'?nf.format(v):String(v);
const lab=c=>c.format==='money'?c.label+' (FCFA)':c.label;
const SIGN={Finances:['Le Comptable','Le Directeur'],'Académique':['Le Directeur']};
exports.filename=(res,ext)=>`${res.id}-${new Date().toISOString().slice(0,10)}.${ext}`;
exports.csv=res=>{const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;const f=(v,c)=>typeof v==='number'?String(v).replace('.',','):v;
 const lines=[res.columns.map(c=>q(lab(c))).join(';'),...res.rows.map(r=>res.columns.map(c=>q(f(r[c.key],c))).join(';'))];
 if(res.totals)lines.push(res.columns.map(c=>q(res.totals[c.key]!==undefined?f(res.totals[c.key],c):'')).join(';'));return Buffer.from('\ufeff'+lines.join('\r\n'),'utf8');};
exports.xlsx=res=>{const S=settings(res);const head=[S.school_name||"Établissement",res.title,[res.subtitle,Object.entries(res.params||{}).length&&!res.subtitle?'Filtres : '+Object.entries(res.params).map(([k,v])=>`${k}=${v}`).join(', '):''].filter(Boolean).join(' - '),'Généré le '+new Date(res.generated_at).toLocaleDateString('fr-FR')];
 return X.build({name:res.title,head,columns:res.columns.map(c=>({...c,label:lab(c)})),rows:res.rows.map(r=>res.columns.map(c=>r[c.key]??null)),totals:res.totals?res.columns.map(c=>res.totals[c.key]??null):null});};
exports.pdf=res=>{const S=settings(res),p=new Pdf(),cols=res.columns,fs_=8,RH=16,M=28,DG=[.4,.4,.4];
 const cellT=(r,c)=>txt(r[c.key],c.format);const wide=[...cols.map(c=>Math.min(200,Math.max(p.textWidth(lab(c),fs_,true),...res.rows.slice(0,300).map(r=>p.textWidth(cellT(r,c),fs_)))+10))];
 const land=wide.reduce((a,b)=>a+b,0)>595-2*M;if(land){p.W=842;p.H=595;}const AW=p.W-2*M;
 let tot=wide.reduce((a,b)=>a+b,0);let widths=wide.map(w=>w*AW/tot);if(tot>AW)widths=widths.map(w=>Math.max(34,w));const t2=widths.reduce((a,b)=>a+b,0);widths=widths.map(w=>w*AW/t2);
 const cut=(s,w)=>{if(p.textWidth(s,fs_)<=w-6)return s;let t=s;while(t.length>1&&p.textWidth(t+'...',fs_)>w-6)t=t.slice(0,-1);return t+'...';};
 const logo=(()=>{try{return fs.readFileSync(path.join(UP,'school/logo.jpg'));}catch{return null;}})();
 const header=first=>{p.page();let y=M;if(first){if(logo)p.image(logo,M,M,44,44);p.text(M,M+2,S.school_name||"NOM DE L'ÉTABLISSEMENT",{size:13,bold:true,align:'center',w:AW});p.text(M,M+19,[S.address,S.phone].filter(Boolean).join('  -  '),{size:8,align:'center',w:AW,color:DG});p.line(M,M+50,M+AW,M+50,{lw:1});
   p.text(M,M+58,res.title.toUpperCase(),{size:12,bold:true,align:'center',w:AW});const sub=[res.subtitle,`Édité le ${new Date(res.generated_at).toLocaleDateString('fr-FR')}`].filter(Boolean).join('  -  ');p.text(M,M+75,sub,{size:8.5,align:'center',w:AW,color:DG});y=M+96;}
  else{p.text(M,M,res.title,{size:9,bold:true});p.line(M,M+14,M+AW,M+14);y=M+22;}
  p.rect(M,y,AW,RH+4,{fill:[.85,.88,.95],stroke:[.6,.6,.6]});let x=M;cols.forEach((c,i)=>{p.text(x+3,y+6,cut(lab(c),widths[i]),{size:fs_,bold:true,align:c.align==='right'?'right':'left',w:widths[i]-6});x+=widths[i];});return y+RH+4;};
 const bottom=p.H-M-20;let y=header(true);
 const row=(r,bold,fill)=>{if(y+RH>bottom)y=header(false);if(fill)p.rect(M,y,AW,RH,{fill,stroke:[.85,.85,.85],lw:.3});else p.line(M,y+RH,M+AW,y+RH,{lw:.2,color:[.8,.8,.8]});let x=M;
  cols.forEach((c,i)=>{const v=r[c.key];if(v!=null&&v!=='')p.text(x+3,y+4.5,cut(txt(v,c.format),widths[i]),{size:fs_,bold,align:c.align==='right'?'right':'left',w:widths[i]-6,color:c.key==='status'&&v==='en retard'?[.75,0,0]:[0,0,0]});x+=widths[i];});y+=RH;};
 res.rows.forEach((r,i)=>row(r,false,i%2?[.97,.97,.97]:null));if(!res.rows.length){p.text(M,y+8,'Aucune donnée pour ces critères.',{size:9,color:DG});y+=24;}
 if(res.totals)row(res.totals,true,[.9,.9,.9]);
 const sg=SIGN[res.category];if(sg){if(y+110>bottom)y=header(false);y+=24;const bw=170;sg.forEach((t,i)=>{const bx=M+AW-(sg.length-i)*(bw+12)+12;p.text(bx,y,t,{size:9,bold:true,align:'center',w:bw});p.rect(bx,y+14,bw,56,{stroke:[.6,.6,.6]});});}
 p.pages.forEach((pg,i)=>{p.cur=pg;p.text(M,p.H-M-6,`School Manager Pro  -  ${res.title}`,{size:7,color:DG});p.text(M,p.H-M-6,`Page ${i+1} / ${p.pages.length}`,{size:7,color:DG,align:'right',w:AW});});
 return p.toBuffer();};
