// Pure, deterministic scheduling engine. No DOM or network dependencies.
export const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export const STATUS = {W:'Working',O:'Weekly off',L:'Leave',C:'Comp-off',H:'Holiday',U:'Unavailable'};
export const RULES = {all:'365 days',nohol:'Every day except holidays',weekday:'Sundays & holidays off'};
export const SHIFTS = {AM:'09:00–13:00',PM:'13:00–17:00',FULL:'09:00–17:00'};
export const clone = x => JSON.parse(JSON.stringify(x));
export const dateKey = (y,m,d) => `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
export function monthDates(month){const [y,m]=month.split('-').map(Number);return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>dateKey(y,m,i+1));}
export const weekday = d => new Date(d+'T00:00:00Z').getUTCDay();
const key = (d,e) => d+'|'+e;
const slots = s => s==='FULL'?['AM','PM']:[s];
export function required(db,p,d){
  const holiday=db.holidays.some(h=>h.date===d);
  if(p.rule!=='all'&&holiday || p.rule==='weekday'&&weekday(d)===0)return 0;
  const specific=p.dayMin?.[weekday(d)];
  return specific!==undefined&&specific!==''?Number(specific):Number(p.min);
}
export function allocation(db,e,p){return db.assignments.find(a=>a.employeeId===e&&a.processId===p);}
export function eligible(db,e,d){
  const absence=db.absences.find(a=>a.employeeId===e.id && d>=a.start && d<=a.end);
  if(absence)return absence.type;
  if(e.off===weekday(d))return 'O';
  if(db.holidays.some(h=>h.date===d)&&!e.holidayWork)return 'H';
  return 'W';
}
// Employees may cover multiple processes if their time budgets do not overlap.
// Each half-day provides four hours; FULL reserves an entire eight-hour day.
// A process allocation consumes hours in its configured block.
function canFit(db,roster,d,e,p,exclude=null){
  if(roster.status[key(d,e.id)]!=='W'||eligible(db,e,d)!=='W')return false;
  if(!allocation(db,e.id,p.id))return false;
  const used={AM:0,PM:0};
  for(const x of roster.jobs){
    if(x===exclude||x.date!==d||x.employeeId!==e.id)continue;
    const q=db.processes.find(t=>t.id===x.processId);if(!q)continue;
    for(const s of slots(q.shift))used[s]+=q.shift==='FULL'?4:Number(q.hours);
  }
  return slots(p.shift).every(s=>used[s]+(p.shift==='FULL'?4:Number(p.hours))<=4);
}
export function generate(db,month){
 const dates=monthDates(month), roster={month,status:{},jobs:[],published:false};
 for(const d of dates){
  for(const e of db.employees)roster.status[key(d,e.id)]=eligible(db,e,d);
  // Preferred off is soft; mandatory weekly off and absences remain hard.
  const processes=db.processes.filter(p=>required(db,p,d)>0).sort((a,b)=>
    db.assignments.filter(x=>x.processId===a.id).length-db.assignments.filter(x=>x.processId===b.id).length
    || required(db,b,d)-required(db,a,d)||a.id.localeCompare(b.id));
  for(const p of processes){
    const candidates=db.employees.filter(e=>canFit(db,roster,d,e,p)).sort((a,b)=>
      Number(a.preferredOff===weekday(d))-Number(b.preferredOff===weekday(d)) ||
      Number(allocation(db,a.id,p.id).backup)-Number(allocation(db,b.id,p.id).backup) ||
      roster.jobs.filter(x=>x.date===d&&x.employeeId===a.id).length-roster.jobs.filter(x=>x.date===d&&x.employeeId===b.id).length ||
      a.id.localeCompare(b.id));
    for(const e of candidates.slice(0,required(db,p,d)))roster.jobs.push({date:d,employeeId:e.id,processId:p.id});
  }
 }
 return roster;
}
export function validate(db,roster){
 const dates=monthDates(roster.month), issues=[], coverage=[];
 const add=(type,severity,date,message,extra={})=>issues.push({type,severity,date,message,...extra});
 const byId=Object.fromEntries(db.employees.map(e=>[e.id,e]));
 for(const d of dates){
  for(const e of db.employees){
   const s=roster.status[key(d,e.id)], expected=eligible(db,e,d);
   if(!s)add('Missing status','hard',d,`${e.name}: no status set`,{employeeId:e.id});
   if(s==='W'&&expected!=='W')add('Availability violation','hard',d,`${e.name} is working during ${STATUS[expected].toLowerCase()}.`,{employeeId:e.id});
   if(s==='W'&&e.preferredOff===weekday(d)&&roster.jobs.some(x=>x.date===d&&x.employeeId===e.id))add('Preference','soft',d,`${e.name} is allocated on a preferred day off.`,{employeeId:e.id});
   const jobs=roster.jobs.filter(x=>x.date===d&&x.employeeId===e.id),used={AM:0,PM:0};
   for(const j of jobs){
    const p=db.processes.find(q=>q.id===j.processId);
    if(!p||!allocation(db,e.id,j.processId)||s!=='W'||expected!=='W'){
     add('Invalid assignment','hard',d,`${e.name} has an unavailable or unqualified allocation.`,{employeeId:e.id,processId:j.processId});continue;
    }
    if(!required(db,p,d))add('Closed process','hard',d,`${e.name} assigned to closed process ${p.name}.`,{employeeId:e.id,processId:p.id});
    for(const slot of slots(p.shift))used[slot]+=p.shift==='FULL'?4:Number(p.hours);
   }
   for(const [slot,h] of Object.entries(used))if(h>4)add('Overlapping capacity','hard',d,`${e.name}: ${h}h allocated in ${slot}, maximum 4h.`,{employeeId:e.id});
  }
  for(const p of db.processes){
   const min=required(db,p,d);
   const assigned=[...new Set(roster.jobs.filter(j=>j.date===d&&j.processId===p.id&&byId[j.employeeId]&&canFit(db,roster,d,byId[j.employeeId],p,j)).map(j=>j.employeeId))];
   const brand=db.brands.find(b=>b.id===p.brandId);
   const row={date:d,processId:p.id,brandId:p.brandId,min,actual:assigned.length,assigned};coverage.push(row);
   if(assigned.length<min){
    const possible=db.employees.filter(e=>!assigned.includes(e.id)&&canFit(db,roster,d,e,p)).map(e=>e.id);
    add('Coverage gap','hard',d,`${brand?.name||'Brand'} · ${p.name}: ${assigned.length}/${min} qualified staff.`,{processId:p.id,brandId:p.brandId,shortage:min-assigned.length,candidates:possible});
   }
  }
 }
 // Detect duplicate allocations and references to deleted employees/processes.
 const seen=new Set();
 for(const j of roster.jobs){const k=j.date+'|'+j.employeeId+'|'+j.processId;if(seen.has(k)||!byId[j.employeeId]||!db.processes.some(p=>p.id===j.processId)||!dates.includes(j.date))add('Invalid allocation','hard',j.date,'Duplicate or invalid allocation.',{employeeId:j.employeeId,processId:j.processId});seen.add(k);}
 const needed=coverage.reduce((n,r)=>n+r.min,0), covered=coverage.reduce((n,r)=>n+Math.min(r.min,r.actual),0);
 return {issues,coverage,needed,covered,percent:needed?100*covered/needed:100,hard:issues.filter(i=>i.severity==='hard').length};
}
export function setStatus(db,roster,date,eid,status){
 const r=clone(roster);r.published=false;r.status[key(date,eid)]=status;
 if(status!=='W')r.jobs=r.jobs.filter(j=>!(j.date===date&&j.employeeId===eid));
 return r;
}
export function assignJob(db,roster,date,eid,pid){const r=clone(roster);if(!r.jobs.some(j=>j.date===date&&j.employeeId===eid&&j.processId===pid))r.jobs.push({date,employeeId:eid,processId:pid});r.published=false;return r;}
export function repairDay(db,roster,d){
 const r=clone(roster);r.published=false;
 // Rebuild only the affected day from current eligibility and rules; preserve other dates.
 const fresh=generate(db,roster.month);for(const e of db.employees)r.status[key(d,e.id)]=fresh.status[key(d,e.id)];
 r.jobs=r.jobs.filter(j=>j.date!==d).concat(fresh.jobs.filter(j=>j.date===d));return r;
}
export function demoData(){
 const names=['Aarav Mehta','Isha Shah','Vihaan Rao','Ananya Desai','Kabir Sethi','Meera Nair','Rohan Kulkarni','Diya Jain','Arjun Verma','Myra Patel','Neel Joshi','Sara Khan','Dev Kapoor','Tara Iyer','Aditya Bhat','Kiara Singh','Krish Malhotra','Aditi Menon','Yash Trivedi','Riya Chawla','Samir Roy','Nisha Das','Aryan Gupta','Avni Sharma','Rehan Sheikh','Saanvi Shah','Pranav Reddy','Jiya Bose','Dhruv Suri','Mahi Kaur','Om Patil','Zoya Ali'];
 const brands=['Bloom & Birch','Urban Grind','Luma Skin','Thread Theory','Nectar Foods','Halo Home','Cedar Co.','Moss Studio','Fresh Orbit','Kite Kids','Saffron Box','Peak Gear','Aster Beauty','Mint Market','Oak & Ember','Pebble Pets','Northstar','Solstice','Vivid Living','Everwell','Cove Coffee','Wildberry','Hush Apparel','Blue Finch','Atlas Active'];
 const db={employees:[],brands:[],pods:[{id:'pod1',name:'Atlas',leadId:'e1'},{id:'pod2',name:'Nova',leadId:'e9'},{id:'pod3',name:'Orbit',leadId:'e17'},{id:'pod4',name:'Pulse',leadId:'e25'}],processes:[],assignments:[],absences:[],holidays:[{date:'2027-01-26',name:'Republic Day'},{date:'2027-01-01',name:'New Year (sample)'},{date:'2026-12-25',name:'Christmas'}]};
 for(let i=0;i<32;i++)db.employees.push({id:'e'+(i+1),name:names[i],podId:'pod'+(Math.floor(i/8)+1),off:i<20?0:(i%6)+1,preferredOff:i%7,holidayWork:i>=20||i%5===0});
 let eidx=0;
 for(let i=0;i<25;i++){
  const brandId='b'+(i+1),count=i<20?1:(i<23?2:3);
  const people=db.employees.slice(eidx,eidx+count);eidx+=count;
  if(!people.length)break;
  db.brands.push({id:brandId,name:brands[i],podId:people[0].podId});
  const types=i<20?['CS','ACC']:i===24?['CS','NDR']:['CS','NDR'];
  types.forEach((name,j)=>{
   const id=brandId+'p'+j, rule=(i===0&&j===1)?'weekday':i%5===0?'all':i%5===1?'nohol':'weekday';
   db.processes.push({id,brandId,name,rule,shift:j===0?'AM':'PM',hours:4,min:i===24&&j===0?2:1,dayMin:i===24&&j===0?{6:1}:{}});
   const chosen=count===1?people:j===0?(i>=23?people.slice(0,2):people.slice(0,1)):people.slice(-1);
   chosen.forEach(e=>db.assignments.push({employeeId:e.id,processId:id,backup:false}));
  });
 }
 // A cross-brand secondary allocation; staffing pattern remains exactly 20/25 primary single-resource brands.
 db.assignments.push({employeeId:'e21',processId:'b2p1',backup:true});
 db.absences=[{id:'a1',employeeId:'e3',start:'2027-01-12',end:'2027-01-12',type:'L'},{id:'a2',employeeId:'e12',start:'2027-01-18',end:'2027-01-18',type:'C'}];
 return db;
}
export const statusKey=key;
