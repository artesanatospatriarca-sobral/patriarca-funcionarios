import fs from 'node:fs';
import assert from 'node:assert/strict';
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.value='';this.textContent=''}
 append(n){if(typeof n==='string')n={textContent:n};n.parentElement=this;this.children.push(n)}
 replaceChildren(){this.children=[]}
 setAttribute(){}
 insertBefore(){}
 addEventListener(){}
 flat(){return [this,...this.children.flatMap(c=>c.flat?c.flat():[c])]}
 text(){return this.flat().map(n=>n.textContent).join(' ').replaceAll('\u00a0',' ')}
}
const root=new Element(),document={createElement:t=>new Element(t),getElementById:()=>new Element()};
const confirm=()=>true, setInterval=()=>{},sessionStorage={getItem:()=>null};
const src=fs.readFileSync('app.js','utf8').split('\n').slice(1).join('\n');
const data={employees:[{id:'e',name:'José',active:true,employee_details:{admitted_on:'2024-02-01',salary:1600},salary_history:[{effective_on:'2024-02-01',salary:1600},{effective_on:'2099-01-01',salary:1900}]}],services:[{name:'Zelar',service_rates:[]},{name:'Água',service_rates:[{target_per_hour:87,bonus_positive:.16,bonus_negative:.14}]}],cost_settings:[{hourly_cost:12}],employee_events:[]};
const mock=async q=>data[q.split('?')[0]];
const {services,employees,recordPage,vacations,vacationCycles,currentSalary}=new Function('document','confirm','setInterval','sessionStorage','mock',src+'\n api=mock;return {services,employees,recordPage,vacations,vacationCycles,currentSalary}')(document,confirm,setInterval,sessionStorage,mock);
const find=t=>root.flat().find(n=>n.tag===t);
assert.equal(currentSalary(data.employees[0]),1600);
await services(root);
const entries=root.flat().filter(n=>n.tag==='details');
assert(entries[1].text().includes('Água'));
entries[1].open=true;entries[1].ontoggle();
assert(root.text().includes('0,1379'));
entries[2].open=true;entries[2].ontoggle();assert.equal(entries[1].open,false);
find('input').value='agua';find('input').oninput();assert(entries[2].hidden&&!entries[1].hidden);
root.replaceChildren();await employees(root);const d=root.flat().filter(n=>n.tag==='details')[1];d.open=true;d.ontoggle();assert(root.text().includes('Agendado'));
await recordPage(root,'e');assert(root.text().includes('Imprimir ficha'));
const cycle=(date,events=[])=>vacationCycles('2026-02-01',events,date,'2026-02-01')[0];
assert.equal(cycle('2026-12-10').status,'Em aquisição');
assert.equal(cycle('2027-02-01').deadline,'2028-01-31');
assert.equal(cycle('2028-02-01').status,'Vencidas');
assert.equal(cycle('2028-01-15').status,'Crítico');
assert.equal(cycle('2027-03-01',[{acquisition_start:'2026-02-01',vacation_status:'scheduled',start_date:'2027-03-01',end_date:'2027-03-30',vacation_days:30}]).left,0);
root.replaceChildren();await vacations(root);assert(root.text().includes('Programar férias'));
const initial={acquisition_start:'2024-02-01',start_date:'2026-01-02',end_date:'2026-01-31',vacation_status:'taken',vacation_days:30};
const history=vacationCycles('2015-02-01',[initial],'2026-12-15','2024-02-01');
assert.deepEqual(history.map(x=>x.first),['2024-02-01','2025-02-01','2026-02-01']);
assert.equal(history[0].left,0);
assert.equal(history[1].left,30);
assert.equal(vacationCycles('2015-02-01',[],'2026-12-15').length,2);
assert.equal(vacationCycles('2026-12-14',[],'2026-12-15').length,1);
console.log('OK HR');