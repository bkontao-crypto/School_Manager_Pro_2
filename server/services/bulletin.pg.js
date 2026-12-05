// Service de bulletins PostgreSQL. Le moteur PDF et la mise en page sont conservés de la v1.0.
const fs=require('fs'),path=require('path'),db=require('../../database/pg'),{classResults,nPeriods}=require('./results.pg'),{Pdf}=require('./pdf'),G=require('./grading'),{drawQr}=require('./qrpdf');
const UP=path.join(__dirname,'../../uploads');
// Nom de fichier/dossier sûr : aucun séparateur, aucun point initial (pas de remontée de répertoire par « .. »).
const safe=s=>String(s??'').replace(/[^\w.-]+/g,'_').replace(/^\.+/,'_').slice(0,80)||'_';
exports.UP=UP;
exports.settings=async()=>Object.fromEntries((await db.all('SELECT key,value FROM settings')).map(r=>[r.key,r.value]));
const fmt=n=>n==null?'-':String(n).replace('.',',');
const band=(a,m)=>G.mention(a,m);
const ord=r=>r==null?'-':r===1?'1er':r+'e';
exports.periodLabel=(p,mode)=>p===0?'Année scolaire':(mode==='semestre'?'Semestre ':'Trimestre ')+p;
exports.nPeriods=nPeriods;
exports.data=async(studentId,period,cache={})=>{
 const st=await db.get('SELECT * FROM students WHERE id=?',studentId);if(!st)return null;
 const c=await db.get("SELECT c.*,y.label AS year_label,y.period_mode,y.start_date,y.end_date, t.last_name||' '||t.first_name AS teacher FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN school_years y ON y.id=c.school_year_id LEFT JOIN teachers t ON t.id=c.main_teacher_id WHERE e.student_id=? AND e.active=1 ORDER BY y.is_current DESC,c.id DESC LIMIT 1",studentId);
 if(!c)return null;
 const k=c.id+'|'+period;let res=cache[k];if(!res)res=cache[k]=await classResults(c.id,period||null);
 const me=res.students.find(s=>s.id===studentId);if(!me)return null;
 const subjects=res.subjects.map(sb=>({name:sb.name,coef:sb.coef,avg:me.subjects[sb.id],class_avg:res.subject_stats[sb.id]?.average??null,min:res.subject_stats[sb.id]?.worst??null,max:res.subject_stats[sb.id]?.best??null})).filter(x=>x.avg!=null);
 const dr=c.start_date&&c.end_date?[c.start_date,c.end_date]:['0000-00-00','9999-99-99'];
 const att=await db.get("SELECT COUNT(*) FILTER (WHERE status='absent') AS abs,COUNT(*) FILTER (WHERE status='absence justifiée') AS just,COUNT(*) FILTER (WHERE status='retard') AS late FROM attendance WHERE student_id=? AND date BETWEEN ? AND ?",studentId,...dr);
 const rc=await db.get('SELECT * FROM report_cards WHERE student_id=? AND class_id=? AND period=?',studentId,c.id,period)||{};
 return{student:st,cls:c,period,period_label:exports.periodLabel(period,c.period_mode),subjects,average:me.average,rank:me.rank,mention:me.mention,mentions:res.config.mentions,pass_mark:res.config.pass_mark,ranked:res.stats.ranked,stats:{class_average:res.stats.class_average,best:res.stats.best,worst:res.stats.worst},att,conduct:rc.conduct||null,appreciation:rc.appreciation||null,council_decision:rc.council_decision||null};
};
const readJpeg=f=>{try{return fs.readFileSync(f);}catch{return null;}};
exports.render=(p,d,S)=>{
 p.page();const M=36,Wd=523,GR=[.93,.93,.93],DG=[.4,.4,.4];
 const logo=readJpeg(path.join(UP,'school/logo.jpg'));const hasLogo=logo&&p.image(logo,M,M,56,56);
 p.text(M,M+4,S.school_name||"NOM DE L'ÉTABLISSEMENT",{size:15,bold:true,align:'center',w:Wd});
 p.text(M,M+26,[S.address,S.phone].filter(Boolean).join('  -  '),{size:8,align:'center',w:Wd,color:DG});
 p.line(M,100,M+Wd,100,{lw:1});
 p.text(M,110,'BULLETIN DE NOTES',{size:15,bold:true,align:'center',w:Wd});
 p.text(M,130,`${d.period_label}  -  Année scolaire ${d.cls.year_label}`,{size:10,align:'center',w:Wd});
 p.rect(M,152,Wd,72,{stroke:[.6,.6,.6]});const s=d.student;
 const L=[['Élève',`${s.last_name.toUpperCase()} ${s.first_name}`],['Matricule',s.matricule],['Classe',d.cls.name],['Né(e) le',[s.birth_date,s.birth_place&&'à '+s.birth_place].filter(Boolean).join(' ')||'-'],['Sexe',s.sex==='M'?'Masculin':'Féminin']];
 L.forEach(([a,b],i)=>{p.text(M+8,158+i*12.5,a+' :',{size:9,color:DG});p.text(M+70,158+i*12.5,b,{size:9,bold:i<2});});
 const ph=s.photo&&readJpeg(path.join(UP,'students',path.basename(s.photo)));if(ph)p.image(ph,M+Wd-66,156,58,64);
 // tableau des matières
 const cols=[['Matière',170,'left'],['Coef.',34,'center'],['Moy./20',50,'center'],['Moy. classe',58,'center'],['Min',38,'center'],['Max',38,'center'],['Appréciation',135,'left']];
 let y=236,x=M;p.rect(M,y,Wd,20,{fill:[.85,.88,.95],stroke:[.6,.6,.6]});
 cols.forEach(([h,w,al])=>{p.text(x+4,y+5,h,{size:8.5,bold:true,align:al,w:w-8});x+=w;});y+=20;
 d.subjects.forEach((sb,i)=>{x=M;p.rect(M,y,Wd,19,{fill:i%2?[.98,.98,.98]:[1,1,1],stroke:[.8,.8,.8]});
  [sb.name,fmt(sb.coef),fmt(sb.avg),fmt(sb.class_avg),fmt(sb.min),fmt(sb.max),band(sb.avg,d.mentions)].forEach((v,j)=>{const[,w,al]=cols[j];p.text(x+4,y+5,v,{size:9,bold:j===2,align:al,w:w-8,color:j===2&&sb.avg<(d.pass_mark??10)?[.75,0,0]:[0,0,0]});x+=w;});y+=19;});
 const sum=d.subjects.reduce((a,b)=>a+b.coef,0);p.rect(M,y,Wd,21,{fill:GR,stroke:[.6,.6,.6]});p.text(M+4,y+6,'MOYENNE GÉNÉRALE',{size:9.5,bold:true});p.text(M+170,y+6,fmt(sum),{size:9,align:'center',w:34});p.text(M+204,y+6,fmt(d.average),{size:10,bold:true,align:'center',w:50});y+=33;
 // synthèse
 const cells=[['Moyenne générale',d.average==null?'-':fmt(d.average)+' / 20'],['Rang',d.rank?`${ord(d.rank)} sur ${d.ranked}`:'-'],['Moyenne de la classe',fmt(d.stats.class_average)],['Meilleure moyenne',fmt(d.stats.best)],['Plus faible moyenne',fmt(d.stats.worst)]];
 const cw=Wd/5;cells.forEach(([a,b],i)=>{p.rect(M+i*cw,y,cw,36,{stroke:[.6,.6,.6]});p.text(M+i*cw,y+5,a,{size:7.5,align:'center',w:cw,color:DG});p.text(M+i*cw,y+18,b,{size:11,bold:true,align:'center',w:cw});});y+=48;
 const row=(a,b)=>{p.text(M,y,a,{size:9,bold:true});const lines=p.wrap(b,Wd-150,9);lines.forEach((l,i)=>p.text(M+150,y+i*12,l,{size:9}));y+=Math.max(1,lines.length)*12+4;};
 row('Absences / retards :',`${d.att.abs+d.att.just} absence(s) dont ${d.att.just} justifiée(s) - ${d.att.late} retard(s) (cumul de l'année)`);
 row('Conduite :',d.conduct||'-');row('Appréciation générale :',d.appreciation||(d.average!=null?band(d.average,d.mentions):'-'));row('Décision du conseil de classe :',d.council_decision||'-');
 // signatures
 const sy=Math.max(y+14,690);const sw=(Wd-20)/3;
 [['Le professeur principal',d.cls.teacher||''],['Le Directeur',S.director_name||''],["Cachet de l'établissement",'']].forEach(([a,b],i)=>{const sx=M+i*(sw+10);p.rect(sx,sy,sw,86,{stroke:[.6,.6,.6]});p.text(sx,sy+6,a,{size:9,bold:true,align:'center',w:sw});if(b)p.text(sx,sy+72,b,{size:8,align:'center',w:sw,color:DG});});
 if(d.qr){drawQr(p,d.qr,M+Wd-50,780,48);p.text(M+Wd-50,829,'Vérifier',{size:6,align:'center',w:48,color:DG});}
 p.text(M,822,`Document généré le ${new Date().toLocaleDateString('fr-FR')}  -  School Manager Pro`,{size:7,color:DG});
};

exports.build=(list,S)=>{const p=new Pdf();for(const d of list)exports.render(p,d,S||{});return p.toBuffer();};

// Écrit le PDF puis enregistre son chemin et ses statistiques via l'exécuteur fourni.
exports.archive=async(x,d,user_id,S)=>{const settings=S||await exports.settings(),buf=exports.build([d],settings);const dir=path.join(UP,'bulletins',safe(d.cls.year_label),safe(d.cls.name));fs.mkdirSync(dir,{recursive:true});
 const rel=path.join('bulletins',safe(d.cls.year_label),safe(d.cls.name),`${safe(d.student.matricule)}-P${d.period}.pdf`);fs.writeFileSync(path.join(UP,rel),buf);
 await x.run("INSERT INTO report_cards(student_id,class_id,period,average,rank,file_path) VALUES(?,?,?,?,?,?) ON CONFLICT(student_id,class_id,period) DO UPDATE SET average=excluded.average,rank=excluded.rank,file_path=excluded.file_path,generated_at=to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')",d.student.id,d.cls.id,d.period,d.average,d.rank,rel);return buf;};
