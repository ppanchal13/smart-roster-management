import test from 'node:test';
import assert from 'node:assert/strict';
import {demoData,generate,validate,required,eligible,monthDates,statusKey,assignJob,setStatus,repairDay} from '../dist/engine.mjs';
const M='2027-01';
test('demo meets the required team and primary-brand distributions',()=>{
 const d=demoData();
 assert.equal(d.employees.length,32);assert.equal(d.pods.length,4);assert.equal(d.brands.length,25);assert.equal(d.processes.length,50);
 const counts=d.brands.map(b=>new Set(d.assignments.filter(a=>!a.backup&&d.processes.some(p=>p.id===a.processId&&p.brandId===b.id)).map(a=>a.employeeId)).size);
 assert.equal(counts.filter(n=>n===1).length,20);assert.equal(counts.filter(n=>n===2).length,3);assert.equal(counts.filter(n=>n===3).length,2);
});
test('month length and separate operating calendars',()=>{
 const d=demoData(),p=d.processes.find(p=>p.id==='b1p0'),q=d.processes.find(p=>p.id==='b1p1');
 assert.equal(monthDates('2028-02').length,29);
 assert.equal(required(d,p,'2027-01-26'),1);
 assert.equal(required(d,q,'2027-01-26'),0);
 assert.equal(required(d,q,'2027-01-03'),0);
 assert.equal(required(d,d.processes.find(p=>p.id==='b2p0'),'2027-01-26'),0);
 assert.equal(required(d,d.processes.find(p=>p.id==='b25p0'),'2027-01-09'),1);
});
test('generation is deterministic and acknowledges infeasible coverage',()=>{
 const d=demoData(),r=generate(d,M),v=validate(d,r);
 assert.deepEqual(r,generate(d,M));assert.equal(Object.keys(r.status).length,32*31);
 assert(v.percent>80&&v.percent<100);assert(v.hard>0);
 assert(v.issues.filter(i=>i.severity==='hard').every(i=>i.type==='Coverage gap'));
 assert.equal(r.status[statusKey('2027-01-03','e1')],'O');
 assert.equal(r.status[statusKey('2027-01-12','e3')],'L');
});
test('single-primary absence impacts both processes without changing other dates',()=>{
 const d=demoData(),r=generate(d,M),date='2027-01-04',employee='e1',before=validate(d,r).hard;
 d.absences.push({id:'test',employeeId:employee,start:date,end:date,type:'L'});
 const changed=setStatus(d,r,date,employee,'L'),v=validate(d,changed);
 assert(v.hard>=before+2);
 assert(v.issues.some(i=>i.date===date&&i.processId==='b1p0'));
 assert(v.issues.some(i=>i.date===date&&i.processId==='b1p1'));
 assert.deepEqual(r.jobs.filter(x=>x.date!==date),changed.jobs.filter(x=>x.date!==date));
});
test('manual unqualified or unavailable assignment is detected',()=>{
 const d=demoData(),r=generate(d,M),changed=assignJob(d,r,'2027-01-03','e1','b1p0');
 assert(validate(d,changed).issues.some(i=>i.type==='Invalid assignment'&&i.date==='2027-01-03'));
 const x=assignJob(d,r,'2027-01-04','e2','b1p0');
 assert(validate(d,x).issues.some(i=>i.type==='Invalid assignment'&&i.employeeId==='e2'));
});
test('capacity overlap is detected and covered slots do not double count',()=>{
 const d=demoData(),r=generate(d,M),date='2027-01-04';
 d.assignments.push({employeeId:'e1',processId:'b2p0',backup:true});
 const x=assignJob(d,r,date,'e1','b2p0'),v=validate(d,x);
 assert(v.issues.some(i=>i.type==='Overlapping capacity'&&i.employeeId==='e1'&&i.date===date));
});
test('day repair incorporates rule changes without replacing other dates',()=>{
 const d=demoData(),r=generate(d,M),date='2027-01-04';
 d.absences.push({id:'new',employeeId:'e1',start:date,end:date,type:'C'});
 const x=repairDay(d,r,date);
 assert.equal(x.status[statusKey(date,'e1')],'C');
 assert.equal(x.jobs.filter(j=>j.date===date&&j.employeeId==='e1').length,0);
 assert.deepEqual(x.jobs.filter(j=>j.date!==date),r.jobs.filter(j=>j.date!==date));
});
