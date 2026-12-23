import {DAYS,STATUS,RULES,SHIFTS,clone,monthDates,weekday,required,generate,validate,demoData,statusKey,eligible,setStatus,assignJob,repairDay} from './engine.mjs';
const STORAGE='rosterflow-v1';
let db,rosters;try{const s=JSON.parse(localStorage.getItem(STORAGE));db=s.db;rosters=s.rosters;}catch{db=demoData();rosters={};}
let month='2027-01',page='overview',view='company',filter='',tab='employees',conflictFilter='hard',selectedDay='2027-01-12';
const root=document.querySelector('#app'),dialog=document.querySelector('#dialog');
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const option=(value,label,selected)=>`<option value="${e(value)}" ${String(value)===String(selected)?'selected':''}>${e(label)}</option>`;
const employee=id=>db.employees.find(x=>x.id===id),brand=id=>db.brands.find(x=>x.id===id),pod=id=>db.pods.find(x=>x.id===id),process=id=>db.processes.find(x=>x.id===id);
const procLabel=id=>{const p=process(id);return p?`${brand(p.brandId)?.name} · ${p.name}`:id};
const roster=()=>rosters[month]??(rosters[month]=generate(db,month));
const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify({db,rosters}));}catch{}};
const toast=msg=>{const t=document.querySelector('#toast');t.textContent=msg;t.style.display='block';clearTimeout(t._timer);t._timer=setTimeout(()=>t.style.display='none',3300);};
const monLabel=()=>new Date(month+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
const displayDate=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'UTC'});
const icon={overview:'◫',roster:'▦',conflicts:'⚑',people:'♙',rules:'⚙',guide:'ⓘ'};
const pages={overview:'Overview',roster:'Monthly roster',conflicts:'Coverage & conflicts',people:'Team & allocation',rules:'Rules & absence',guide:'How it works'};
const button=(action,label,cls='',data='')=>`<button class="${cls}" data-action="${action}" ${data}>${label}</button>`;
const header=(title,description,actions='')=>`<div class="heading"><div><h1>${title}</h1><p class="muted">${description}</p></div><div class="actions">${actions}</div></div>`;
const card=(label,val,caption,color='')=>`<div class="card"><div class="cardline">${label}</div><div class="metric count ${color}">${val}</div><div class="mini">${caption}</div></div>`;
const panel=(title,body,extra='')=>`<section class="panel"><div class="panel-head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const table=(heads,rows)=>`<div class="tablewrap"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${heads.length}" class="empty">No records found.</td></tr>`}</tbody></table></div>`;
const field=(label,html)=>`<div class="field"><label>${label}</label>${html}</div>`;
const inp=(name,v,type='text',extra='')=>`<input name="${name}" type="${type}" value="${e(v)}" ${extra}>`;
const select=(name,arr,v)=>`<select name="${name}">${arr.map(([k,l])=>option(k,l,v)).join('')}</select>`;
const uid=()=>crypto.randomUUID();
const statusPill=s=>`<span class="pill ${s==='W'?'green':s==='L'||s==='U'?'amber':''}">${e(STATUS[s]||s)}</span>`;
function render(){
 const r=roster(),v=validate(db,r);save();
 root.innerHTML=`<div class="layout"><aside class="sidebar"><div class="brand"><span class="brandmark">▦</span><span>RosterFlow</span></div><div class="navlabel">Workspace</div>${Object.entries(pages).map(([k,l])=>`<button class="nav ${page===k?'active':''}" data-page="${k}"><span>${icon[k]}</span>${l}</button>`).join('')}<div class="sidebar-foot"><b>Operations workspace</b><br>Fictional sample data<br>Browser-local demo</div></aside><main class="main"><div class="topbar"><div class="crumb">Workspace / <b>${pages[page]}</b></div><div class="actions"><label class="muted small" for="month">Planning month</label><input id="month" type="month" value="${month}"><span class="pill ${r.published?'green':''}">${r.published?'Published':'Draft roster'}</span><span class="profile" title="Demo operations manager">OP</span></div></div><div class="content">${page==='overview'?overview(v,r):page==='roster'?rosterPage(v,r):page==='conflicts'?conflicts(v,r):page==='people'?people():page==='rules'?rules():guide()}<div class="foot">RosterFlow · Smart roster management · Assessment prototype by Parth Panchal</div></div></main></div>`;
}
function globalActions(){return `<input class="mobile-month" type="month" id="month2" aria-label="Planning month" value="${month}">${button('generate','Generate roster','primary')}${button('export','↓ Export CSV')}`;}
function issueItem(i){return `<div class="issue ${i.severity==='soft'?'soft':''}"><span class="flag">${i.severity==='hard'?'!':'◇'}</span><div style="flex:1"><strong>${e(i.type)} · ${displayDate(i.date)}</strong><p>${e(i.message)}</p></div>${button('issue','Review','',`data-date="${i.date}" data-pid="${e(i.processId||'')}" data-eid="${e(i.employeeId||'')}"`)}</div>`;}
function overview(v,r){
 const pcts=db.pods.map(p=>{const c=v.coverage.filter(x=>db.brands.find(b=>b.id===x.brandId)?.podId===p.id);const n=c.reduce((s,x)=>s+x.min,0),a=c.reduce((s,x)=>s+Math.min(x.min,x.actual),0);return[p.name,n?100*a/n:100];});
 const gaps=v.issues.filter(i=>i.type==='Coverage gap'),hard=v.issues.filter(i=>i.severity==='hard');
 return header('Operations overview',`${monLabel()} · Plan, validate and manage workforce coverage.`,globalActions())+
 `<div class="cards">${card('Employees',db.employees.length,`${db.pods.length} operational pods`)}${card('Brands',db.brands.length,`${db.processes.length} active processes`)}${card('Coverage',v.percent.toFixed(1)+'%',`${v.covered.toLocaleString()} / ${v.needed.toLocaleString()} staff-days`,'good')}${card('Hard conflicts',v.hard,`${gaps.length} coverage gaps`,v.hard?'bad':'good')}</div>
 <div class="banner ${v.hard?'':'good'}"><div><b>${v.hard?'Roster needs attention':'Roster is ready to publish'}</b><span class="small">${v.hard?'Mandatory coverage or availability constraints must be resolved before publishing.':'All mandatory constraints are satisfied.'}</span></div>${button('publish','Publish roster','primary',v.hard?'disabled':'')}</div>
 <div class="overview-grid">${panel('Coverage by pod',`<div class="panel-body coverage-card"><div class="donut" style="--pct:${v.percent}%"><div>${Math.round(v.percent)}%</div></div><div style="flex:1" class="bars">${pcts.map(([n,p])=>`<div class="barrow"><span>${e(n)}</span><div class="bar"><i style="width:${p}%"></i></div><b>${p.toFixed(0)}%</b></div>`).join('')}</div></div>`,`<span class="pill green">Staff-day coverage</span>`)}
 ${panel('Selected roster day',`<div class="panel-body"><label class="small muted">Select date</label> <input id="day" type="date" value="${selectedDay}" min="${monthDates(month)[0]}" max="${monthDates(month).at(-1)}"><div class="hint">Working <b>${db.employees.filter(x=>r.status[statusKey(selectedDay,x.id)]==='W').length}</b> / ${db.employees.length} · ${v.issues.filter(x=>x.date===selectedDay&&x.severity==='hard').length} hard conflicts</div>${button('dayRoster','View day allocations','',`data-date="${selectedDay}"`)}</div>`)}
 </div>${panel('Priority coverage issues',`<div class="panel-body issue-list">${hard.slice(0,5).map(issueItem).join('')||'<p class="muted">No hard conflicts in this month.</p>'}</div>`,button('goConflicts','View all issues'))}
 ${panel('Try a change',`<div class="panel-body"><h3>Unplanned absence · single-resource brand</h3><p class="muted">Simulate a leave for the only primary operator of Bloom &amp; Birch on an operating day. See the affected processes and possible backup resources immediately, without changing the rest of the month.</p><div class="actions" style="margin-top:12px">${button('simulate','Simulate absence','primary')}${button('reset','Reset sample data')}</div></div>`)}`;
}
function rosterPage(v,r){
 const dates=monthDates(month), isCoverage=view==='brand'||view==='process';
 let rows=[];
 if(isCoverage){
  const ps=db.processes.filter(p=>view==='brand'?(!filter||p.brandId===filter):(!filter||p.name===filter));
  rows=ps.map(p=>({id:p.id,label:`${brand(p.brandId)?.name} · ${p.name}`,sub:`${RULES[p.rule]} · ${SHIFTS[p.shift]}`,cells:dates.map(d=>{const c=v.coverage.find(x=>x.processId===p.id&&x.date===d);return {text:c.min?`${c.actual}/${c.min}`:'–',cls:c.min?(c.actual>=c.min?'ok':'gap'):'closed',action:'coverageCell',data:`data-pid="${p.id}" data-date="${d}"`};})}));
 }else{
  const people=db.employees.filter(x=>view==='pod'?(!filter||x.podId===filter):view==='employee'?(!filter||x.id===filter):true);
  rows=people.map(x=>({id:x.id,label:x.name,sub:pod(x.podId)?.name||'',cells:dates.map(d=>{const s=r.status[statusKey(d,x.id)]||'U';return {text:s,cls:s,action:'cell',data:`data-eid="${x.id}" data-date="${d}"`};})}));
 }
 let fs=view==='pod'?db.pods.map(x=>[x.id,x.name]):view==='employee'?db.employees.map(x=>[x.id,x.name]):view==='brand'?db.brands.map(x=>[x.id,x.name]):view==='process'?[...new Set(db.processes.map(x=>x.name))].map(x=>[x,x]):[];
 return header('Monthly roster',`${monLabel()} · ${isCoverage?'Process staffing against required minimums.':'Select any employee/day cell to review or edit allocations.'}`,globalActions())+
 `<div class="banner ${v.hard?'':'good'}"><div><b>${v.hard?v.hard+' hard conflicts remain':'No hard conflicts'}</b><span class="small">Coverage ${v.percent.toFixed(1)}% · ${r.published?'Published':'Draft'}</span></div>${button('goConflicts','Review conflicts')}</div>`+
 panel('Roster calendar',`<div class="tablewrap"><table class="gridtable"><thead><tr><th>${isCoverage?'Brand / process':'Employee / pod'}</th>${dates.map(d=>`<th class="${weekday(d)===0||weekday(d)===6?'weekend':''}"><span class="daynum">${Number(d.slice(-2))}</span><br>${DAYS[weekday(d)]}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr><td><b>${e(x.label)}</b><br><span class="small muted">${e(x.sub)}</span></td>${x.cells.map(c=>`<td><button class="s-${c.cls}" data-action="${c.action}" ${c.data} title="Review ${e(x.label)}">${c.text}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="panel-body legend">${(isCoverage?[['ok','Covered'],['gap','Gap'],['closed','Closed']]:Object.entries(STATUS)).map(([k,l])=>`<span><i class="dot s-${k}"></i>${e(l)}</span>`).join('')}</div>`,
 `<div class="filters"><label>View <select id="view">${[['company','Company'],['pod','Pod'],['brand','Brand'],['process','Process'],['employee','Employee']].map(([k,l])=>option(k,l,view)).join('')}</select></label>${fs.length?`<select id="filter">${option('','All',filter)}${fs.map(([k,l])=>option(k,l,filter)).join('')}</select>`:''}</div>`);
}
function conflicts(v,r){
 const list=v.issues.filter(i=>conflictFilter==='all'||i.severity===conflictFilter).sort((a,b)=>a.date.localeCompare(b.date));
 return header('Coverage & conflicts','Mandatory rules take priority over preferences. Review affected staff-days before publishing.',button('publish','Publish roster','primary',v.hard?'disabled':''))+
 `<div class="cards">${card('Required staff-days',v.needed,'Across all open processes')}${card('Covered staff-days',v.covered,'Unique, qualified staff')}${card('Hard conflicts',v.hard,'Blocks publication',v.hard?'bad':'good')}${card('Preferences',v.issues.length-v.hard,'Advisory only')}</div>`+
 panel('Validation results',`<div class="panel-body issue-list">${list.map(issueItem).join('')||'<p class="muted">No matching issues.</p>'}</div>`,`<div class="tabs">${[['hard','Mandatory'],['soft','Preferences'],['all','All']].map(([k,l])=>button('conflictFilter',l,conflictFilter===k?'active':'',`data-value="${k}"`)).join('')}</div>`);
}
const crud=(type,id)=>`<div class="entity-actions">${button('edit','Edit','',`data-type="${type}" data-id="${id}"`)}${button('delete','Remove','danger',`data-type="${type}" data-id="${id}"`)}</div>`;
function people(){
 const tabs=[['employees','Employees'],['brands','Brands'],['pods','Pods'],['processes','Processes'],['assignments','Allocations']];
 let rows,heads;
 if(tab==='employees'){heads=['Employee','Pod','Weekly off','Preferred off','Holiday duty',''];rows=db.employees.map(x=>[`<b>${e(x.name)}</b><br><span class="small muted">${e(x.id)}</span>`,e(pod(x.podId)?.name),DAYS[x.off],DAYS[x.preferredOff]||'None',x.holidayWork?'Yes':'No',crud(tab,x.id)]);}
 else if(tab==='brands'){heads=['Brand','Pod','Primary staff','Processes',''];rows=db.brands.map(x=>{const ps=db.processes.filter(p=>p.brandId===x.id),ids=new Set(db.assignments.filter(a=>!a.backup&&ps.some(p=>p.id===a.processId)).map(a=>a.employeeId));return[`<b>${e(x.name)}</b>`,e(pod(x.podId)?.name),ids.size,ps.length,crud(tab,x.id)];});}
 else if(tab==='pods'){heads=['Pod','Pod lead','Employees',''];rows=db.pods.map(x=>[`<b>${e(x.name)}</b>`,e(employee(x.leadId)?.name||'Unassigned'),db.employees.filter(y=>y.podId===x.id).length,crud(tab,x.id)]);}
 else if(tab==='processes'){heads=['Process','Brand','Operating rule','Shift','Min staff',''];rows=db.processes.map(x=>[`<b>${e(x.name)}</b>`,e(brand(x.brandId)?.name),e(RULES[x.rule]),e(SHIFTS[x.shift])+' · '+x.hours+'h',x.min,crud(tab,x.id)]);}
 else {heads=['Employee','Brand / process','Type',''];rows=db.assignments.map((x,i)=>[e(employee(x.employeeId)?.name),e(procLabel(x.processId)),x.backup?'<span class="pill amber">Backup</span>':'<span class="pill green">Primary</span>',crud(tab,i)]);}
 return header('Team & allocation','Manage the normalized employee, pod, brand and process records. Changes are validated against the current roster.',button('new','+ Add '+({employees:'employee',brands:'brand',pods:'pod',processes:'process',assignments:'allocation'}[tab]),'primary',`data-type="${tab}"`))+
 panel('Master data',table(heads,rows),`<div class="tabs">${tabs.map(([k,l])=>button('tab',l,k===tab?'active':'',`data-value="${k}"`)).join('')}</div>`)+`<p class="hint">After changing master data, regenerate the roster to incorporate new constraints. Existing invalid allocations are flagged instead of silently removed.</p>`;
}
function rules(){return header('Rules & absence','Configure working calendars independently from employee availability.')+
 panel('Planned leave, comp-off & unavailability',table(['Employee','From','To','Type',''],db.absences.map(x=>[e(employee(x.employeeId)?.name),e(x.start),e(x.end),statusPill(x.type),crud('absences',x.id)])),button('new','+ Add absence','primary','data-type="absences"'))+
 panel('Public holidays',table(['Date','Holiday',''],db.holidays.map((x,i)=>[e(x.date),e(x.name),crud('holidays',i)])),button('new','+ Add holiday','primary','data-type="holidays"'))+
 panel('Process coverage requirements',table(['Brand / process','Calendar','Shift','Minimum','Day-specific minimums',''],db.processes.map(x=>[e(procLabel(x.id)),e(RULES[x.rule]),e(SHIFTS[x.shift]),x.min,e(Object.entries(x.dayMin||{}).map(([d,n])=>DAYS[d]+': '+n).join(', ')||'Default'),button('edit','Edit rule','','data-type="processes" data-id="'+x.id+'"')])))+
 `<p class="hint">Approved absences and holidays can trigger real gaps; use the affected day regeneration or regenerate the month after modifying rules.</p>`;}
function guide(){return header('How it works','Deterministic scheduling, explicit trade-offs and human oversight.')+
 panel('Review the demo',`<div class="panel-body"><p>Start with Overview, then inspect the monthly roster in company, pod, brand, process and employee views. Simulate an absence, review the resulting conflict, and try adding a qualified backup or regenerating that day. Publish is blocked until mandatory conflicts are cleared.</p><div class="actions" style="margin-top:14px">${button('simulate','Run absence scenario','primary')}${button('reset','Reset sample data')}</div></div>`)+
 panel('Scheduling model',`<div class="panel-body"><div class="split"><div><h3>Hard constraints</h3><p class="muted">Operating calendars, required staff, qualified assignments, weekly offs, approved leave/comp-off, holidays, and non-overlapping shift capacity. AM and PM are 4-hour blocks; full day consumes both.</p></div><div><h3>Soft preferences</h3><p class="muted">Preferred days off, primary-before-backup preference, and workload balancing within each day. Greedy ranking is deterministic and reports trade-offs; it is not a global optimization solver.</p></div></div></div>`)+
 panel('Demo scope & persistence',`<div class="panel-body"><p>This publicly shareable assessment demo uses a normalized JSON data model persisted in your browser (localStorage). Every reviewer gets an independent sample dataset. No real staff data or external credentials are included. It does not provide multi-user synchronization, authentication, or a server database; these are production extensions.</p><p style="margin-top:12px">The source package includes the standalone scheduling engine, test suite and README. For production, replace the storage adapter with PostgreSQL and enforce scheduling transactions on the server.</p></div>`);}
function showDialog(title,body,footer){dialog.innerHTML=`<header><h2>${title}</h2><button class="quiet" data-action="close" aria-label="Close">✕</button></header><div class="body">${body}</div><footer>${footer||button('close','Close')}</footer>`;dialog.showModal();}
function editEntity(type,id){
 const arr=db[type], index=type==='assignments'||type==='holidays'?Number(id):arr.findIndex(x=>x.id===id), x=index>=0&&arr[index]?arr[index]:{};
 let html='';
 if(type==='employees')html=field('Full name',inp('name',x.name,'text','required'))+field('Pod',select('podId',db.pods.map(p=>[p.id,p.name]),x.podId))+field('Mandatory weekly off',select('off',DAYS.map((d,i)=>[i,d]),x.off??0))+field('Preferred day off',select('preferredOff',[[-1,'None'],...DAYS.map((d,i)=>[i,d])],x.preferredOff??-1))+field('Can work public holidays',select('holidayWork',[[true,'Yes'],[false,'No']],x.holidayWork??false));
 if(type==='brands')html=field('Brand name',inp('name',x.name,'text','required'))+field('Owning pod',select('podId',db.pods.map(p=>[p.id,p.name]),x.podId));
 if(type==='pods')html=field('Pod name',inp('name',x.name,'text','required'))+field('Pod lead',select('leadId',[['','Unassigned'],...db.employees.map(p=>[p.id,p.name])],x.leadId));
 if(type==='processes')html=field('Process name (e.g. CS, ACC)',inp('name',x.name,'text','required'))+field('Brand',select('brandId',db.brands.map(p=>[p.id,p.name]),x.brandId))+field('Operating calendar',select('rule',Object.entries(RULES),x.rule))+field('Shift block',select('shift',Object.entries(SHIFTS),x.shift))+field('Hours per person (1–4 per half-day; FULL uses 8)',inp('hours',x.hours??4,'number','min="1" max="8" required'))+field('Minimum staffed employees',inp('min',x.min??1,'number','min="0" max="100" required'))+`<details><summary>Day-specific minimum staffing (optional)</summary><div class="formgrid" style="margin-top:10px">${DAYS.map((d,i)=>field(d,inp('day'+i,x.dayMin?.[i]??'','number','min="0" max="100"'))).join('')}</div></details>`;
 if(type==='assignments')html=field('Employee',select('employeeId',db.employees.map(p=>[p.id,p.name]),x.employeeId))+field('Brand / process',select('processId',db.processes.map(p=>[p.id,procLabel(p.id)]),x.processId))+field('Allocation type',select('backup',[[false,'Primary'],[true,'Backup']],x.backup??false));
 if(type==='absences')html=field('Employee',select('employeeId',db.employees.map(p=>[p.id,p.name]),x.employeeId))+field('Start date',inp('start',x.start||selectedDay,'date','required'))+field('End date',inp('end',x.end||selectedDay,'date','required'))+field('Type',select('type',[['L','Approved leave'],['C','Approved comp-off'],['U','Unavailable']],x.type));
 if(type==='holidays')html=field('Holiday name',inp('name',x.name,'text','required'))+field('Date',inp('date',x.date||selectedDay,'date','required'));
 showDialog((x.id||index>=0?'Edit':'Add')+' '+({employees:'employee',brands:'brand',pods:'pod',processes:'process',assignments:'allocation',absences:'absence',holidays:'holiday'}[type]),`<form id="entityForm" data-type="${type}" data-index="${Number.isFinite(index)?index:-1}">${html}<div id="formError" class="notice"></div></form>`,button('close','Cancel')+`<button class="primary" type="submit" form="entityForm">Save changes</button>`);
}
function changeCell(date,eid){
 const x=employee(eid);if(!x)return;
 const r=roster(), jobs=r.jobs.filter(j=>j.date===date&&j.employeeId===eid);
 const choices=db.assignments.filter(a=>a.employeeId===eid).map(a=>[a.processId,procLabel(a.processId)]);
 showDialog(e(x.name)+' · '+displayDate(date),`<p class="note">Mandatory availability: ${e(STATUS[eligible(db,x,date)])}. Manual changes are validated immediately.</p><form id="statusForm" data-date="${date}" data-eid="${eid}">${field('Day status',select('status',Object.entries(STATUS),r.status[statusKey(date,eid)]))}<button type="submit" class="primary">Update status</button></form><h3 style="margin-top:18px">Allocated processes</h3>${jobs.map(j=>`<div class="issue"><span>${e(procLabel(j.processId))}</span>${button('removeJob','Remove','danger',`data-date="${date}" data-eid="${eid}" data-pid="${j.processId}"`)}</div>`).join('')||'<p class="muted">No allocations.</p>'}<form id="jobForm" data-date="${date}" data-eid="${eid}" style="margin-top:15px">${field('Add qualified process',select('pid',choices,''))}<button type="submit" ${choices.length?'':'disabled'}>Add allocation</button></form>`);
}
function coverageCell(date,pid){
 const p=process(pid);if(!p)return;
 const r=roster(),v=validate(db,r),c=v.coverage.find(x=>x.date===date&&x.processId===pid),i=v.issues.find(x=>x.date===date&&x.processId===pid&&x.type==='Coverage gap');
 const possibles=i?.candidates||[],assigned=db.assignments.filter(x=>x.processId===pid);
 showDialog(e(procLabel(pid))+' · '+displayDate(date),`<div class="note"><b>Coverage: ${c.actual} / ${c.min}</b> · ${e(RULES[p.rule])} · ${e(SHIFTS[p.shift])}</div><h3>Qualified resources</h3>${assigned.map(a=>`<div class="issue"><div><b>${e(employee(a.employeeId)?.name)}</b><p>${e(STATUS[r.status[statusKey(date,a.employeeId)]]||'Unavailable')} · ${a.backup?'Backup':'Primary'}</p></div>${c.assigned.includes(a.employeeId)?'<span class="pill green">Covered</span>':possibles.includes(a.employeeId)?button('useBackup','Allocate','primary',`data-date="${date}" data-eid="${a.employeeId}" data-pid="${pid}"`):'<span class="pill">Not available / capacity</span>'}</div>`).join('')||'<p class="muted">No qualified resources configured.</p>'}<p class="hint">${i?(possibles.length?'A qualified resource has spare capacity.':'No qualified resource has spare capacity. Add or train a backup in Master data, or revise coverage with the client.'): 'No coverage shortfall for this process.'}</p>`,button('repair','Regenerate this day','primary',`data-date="${date}"`)+button('close','Close'));
}
function dayRoster(date){const r=roster();showDialog('Day allocations · '+displayDate(date),table(['Employee','Status','Processes'],db.employees.map(x=>[e(x.name),statusPill(r.status[statusKey(date,x.id)]),e(r.jobs.filter(j=>j.date===date&&j.employeeId===x.id).map(j=>procLabel(j.processId)).join(', ')||'—')])),button('repair','Regenerate day','primary',`data-date="${date}"`)+button('close','Close'));}
function invalidate(){for(const r of Object.values(rosters))r.published=false;}
function refresh(msg){dialog.close();render();if(msg)toast(msg);}
document.addEventListener('change',ev=>{const t=ev.target;if(t.id==='month'||t.id==='month2'){if(!t.value)return;month=t.value;selectedDay=month+'-01';render();}if(t.id==='view'){view=t.value;filter='';render();}if(t.id==='filter'){filter=t.value;render();}if(t.id==='day'){selectedDay=t.value;render();}});
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.page){page=b.dataset.page;render();return;}
 const {action,type,id,date,eid,pid,value}=b.dataset;if(!action)return;
 if(action==='close'){dialog.close();return;}
 if(action==='generate'){if(confirm('Regenerate the entire month? Manual roster edits for this month will be replaced.')){rosters[month]=generate(db,month);render();toast('Roster generated and validated.');}}
 if(action==='publish'){const v=validate(db,roster());if(v.hard)toast('Resolve mandatory conflicts before publishing.');else{roster().published=true;render();toast('Roster published in this browser.');}}
 if(action==='goConflicts'){page='conflicts';render();}
 if(action==='tab'){tab=value;render();}
 if(action==='conflictFilter'){conflictFilter=value;render();}
 if(action==='new')editEntity(type,undefined);
 if(action==='edit')editEntity(type,id);
 if(action==='delete'){
  if(!confirm('Remove this record? Related master-data assignments will be removed where applicable.'))return;
  if(type==='pods'&&(db.employees.some(x=>x.podId===id)||db.brands.some(x=>x.podId===id))){toast('Reassign employees and brands before removing this pod.');return;}
  if(type==='employees'){db.assignments=db.assignments.filter(x=>x.employeeId!==id);db.absences=db.absences.filter(x=>x.employeeId!==id);db.pods.forEach(p=>{if(p.leadId===id)p.leadId='';});}
  if(type==='brands'){const ps=db.processes.filter(x=>x.brandId===id).map(x=>x.id);db.processes=db.processes.filter(x=>x.brandId!==id);db.assignments=db.assignments.filter(x=>!ps.includes(x.processId));}
  if(type==='processes')db.assignments=db.assignments.filter(x=>x.processId!==id);
  if(type==='assignments'||type==='holidays')db[type].splice(Number(id),1);else db[type]=db[type].filter(x=>x.id!==id);
  invalidate();render();toast('Record removed. Current schedule revalidated.');
 }
 if(action==='cell')changeCell(date,eid);
 if(action==='coverageCell')coverageCell(date,pid);
 if(action==='issue'){if(pid&&process(pid))coverageCell(date,pid);else if(eid)changeCell(date,eid);else dayRoster(date);}
 if(action==='dayRoster')dayRoster(date);
 if(action==='repair'){rosters[month]=repairDay(db,roster(),date);refresh('Only '+displayDate(date)+' regenerated.');}
 if(action==='useBackup'){rosters[month]=assignJob(db,roster(),date,eid,pid);dialog.close();render();coverageCell(date,pid);}
 if(action==='removeJob'){const r=roster();r.jobs=r.jobs.filter(j=>!(j.date===date&&j.employeeId===eid&&j.processId===pid));r.published=false;dialog.close();render();changeCell(date,eid);}
 if(action==='simulate'){
  const emp=db.employees.find(x=>x.id==='e1'),p=db.processes.find(x=>x.id==='b1p0');if(!emp||!p){toast('Reset sample data to run this scenario.');return;}
  const d=monthDates(month).find(d=>required(db,p,d)&&required(db,db.processes.find(q=>q.id==='b1p1'),d)&&eligible(db,emp,d)==='W'&&roster().jobs.some(j=>j.date===d&&j.employeeId===emp.id&&j.processId===p.id));
  if(!d){toast('No currently covered day found. Reset sample data to replay.');return;}
  db.absences.push({id:uid(),employeeId:emp.id,type:'L',start:d,end:d});rosters[month]=setStatus(db,roster(),d,emp.id,'L');invalidate();page='conflicts';render();coverageCell(d,p.id);toast('Leave added. All affected process gaps recalculated.');
 }
 if(action==='reset'){if(confirm('Reset this browser’s demo data and all roster edits?')){db=demoData();rosters={};month='2027-01';selectedDay='2027-01-12';page='overview';render();toast('Sample data restored.');}}
 if(action==='export'){
  const r=roster(),rows=[['Date','Employee','Pod','Status','Processes','Roster state']];for(const d of monthDates(month))for(const x of db.employees)rows.push([d,x.name,pod(x.podId)?.name,STATUS[r.status[statusKey(d,x.id)]]||'Unknown',r.jobs.filter(j=>j.date===d&&j.employeeId===x.id).map(j=>procLabel(j.processId)).join('; '),r.published?'Published':'Draft']);
  const csv=rows.map(row=>row.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='roster-'+month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
});
document.addEventListener('submit',ev=>{
 ev.preventDefault();const f=ev.target,v=Object.fromEntries(new FormData(f)),{type,index,date,eid}=f.dataset;
 if(f.id==='entityForm'){
  const error=msg=>document.querySelector('#formError').textContent=msg;let x={...v},i=Number(index);
  if('name'in x&&!x.name.trim())return error('Name is required.');
  if(type==='employees'){x.off=+x.off;x.preferredOff=+x.preferredOff;x.holidayWork=x.holidayWork==='true';}
  if(type==='processes'){x.hours=x.shift==='FULL'?8:+x.hours;x.min=+x.min;if(x.shift!=='FULL'&&x.hours>4)return error('Half-day allocations must be at most four hours.');x.dayMin={};for(let j=0;j<7;j++){if(x['day'+j]!=='')x.dayMin[j]=+x['day'+j];delete x['day'+j];}}
  if(type==='assignments'){x.backup=x.backup==='true';if(db.assignments.some((a,j)=>j!==i&&a.employeeId===x.employeeId&&a.processId===x.processId))return error('This employee is already assigned to this process.');}
  if(type==='absences'&&x.start>x.end)return error('End date cannot precede start date.');
  if(type==='absences'&&db.absences.some((a,j)=>j!==i&&a.employeeId===x.employeeId&&a.start<=x.end&&a.end>=x.start))return error('This employee already has an overlapping absence.');
  if(type==='holidays'&&db.holidays.some((h,j)=>j!==i&&h.date===x.date))return error('A holiday already exists on this date.');
  if(!['assignments','holidays'].includes(type))x.id=i>=0?db[type][i].id:uid();
  if(i>=0)db[type][i]=x;else db[type].push(x);
  invalidate();refresh('Master data saved; current roster validated.');
 }
 if(f.id==='statusForm'){rosters[month]=setStatus(db,roster(),date,eid,v.status);dialog.close();render();changeCell(date,eid);}
 if(f.id==='jobForm'){if(v.pid){rosters[month]=assignJob(db,roster(),date,eid,v.pid);dialog.close();render();changeCell(date,eid);}}
});
render();
