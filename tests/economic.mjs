import fs from 'node:fs';
import assert from 'node:assert/strict';
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.value='';this.textContent=''}
 append(n){if(typeof n==='string')n={textContent:n};n.parentElement=this;this.children.push(n)}
 replaceChildren(){this.children=[]}
 addEventListener(){}
 flat(){return [this,...this.children.flatMap(c=>c.flat?c.flat():[c])]}
 text(){return this.flat().map(n=>n.textContent).join(' ').replaceAll('\u00a0',' ')}
}
const root=new Element(),document={createElement:t=>new Element(t),getElementById:()=>new Element()};
const confirm=()=>true, setInterval=()=>{},sessionStorage={getItem:()=>null};
const src=fs.readFileSync('app.js','utf8').split('\n').slice(1).join('\n');
const {monthly,economic}=new Function('document','confirm','setInterval','sessionStorage','mock',src+'\n api=mock;return {monthly,economic}')(document,confirm,setInterval,sessionStorage,mock);
let hourly=10,seconds=3600;let query;let paid=[],status='open',qty=150,posts=0;
async function mock(url,method,body){
 if(url.startsWith("production_sessions?"))query=url;
 if(method==='POST'){assert.equal(body.p_expected,50);posts++;paid.push({employee_id:'e',payable:50,paid_at:'2026-12-12'});return}
 return {employees:[{id:'e',name:'Ana',active:false}],employee_details:[{employee_id:'e'}],early_bonus_payments:paid,monthly_closings:[{status}],monthly_balances:[{employee_id:'e',positive:0,negative:0,payable:0,spontaneous:50,early_paid:50}],employee_events:[{employee_id:'e',amount:50}],production_sessions:qty===null?[]:[{employee_id:'e',quantity:qty,production_results:{bonus_amount:0,target_per_hour:100,hourly_cost:hourly,effective_seconds:seconds}}]}[url.split('?')[0]]
}
const find=t=>root.flat().find(n=>n.textContent===t);
await monthly(root);
await find('Registrar quitação antecipada').onclick();
assert.equal(posts,1);assert(!find('Registrar quitação antecipada'));assert(root.text().includes('Saldo a pagar R$ 0,00'));
status='paid';root.replaceChildren();await monthly(root);assert(root.text().includes('Pago no fechamento R$ 0,00'));
root.replaceChildren();await economic(root);
root.flat().find(n=>n.tag==='select').value='e';
root.flat().find(n=>n.type==='number').value='2016';
async function check(expected){await find('Calcular resultado').onclick();assert(root.text().includes(expected),root.text())}
await check('Diferença de custo: -R$ 47,00');assert(root.text().includes('620%'));
paid=[];await check('Diferença de custo: -R$ 47,00');
status='closed';await check('Diferença de custo: +R$ 3,00');assert(root.text().includes('120%'));
qty=null;await check('Sem horas');assert(!/NaN|Infinity/.test(root.text()));
const [from,to]=root.flat().filter(n=>n.type==='date');
const month=root.flat().find(n=>n.type==='month');
month.value='2026-12';month.oninput();
assert.equal(to.value,'2026-12-31');
qty=150;status='paid';
from.value='2026-12-03';to.value='2026-12-07';
await check('Diferença de custo antes dos bônus: +R$ 3,00');
assert(query.includes('finished_at=gte.2026-12-03T00:00:00-03:00&finished_at=lt.2026-12-08T00:00:00-03:00'));
to.value=from.value;
await check('Diferença de custo antes dos bônus: +R$ 3,00');
assert(query.includes('finished_at=lt.2026-12-04T00:00:00-03:00'));
for(const invalid of ['2026-12-01','2027-01-01','']){
 to.value=invalid;query=null;await find('Calcular resultado').onclick();assert.equal(query,null);
}
month.value='2028-02';month.oninput();assert.equal(to.value,'2028-02-29');
await check('Diferença de custo: -R$ 47,00');
assert(query.includes('finished_at=lt.2028-03-01T00:00:00-03:00'));
status='open';hourly=12;seconds=360000;
for(const [rate,production,expected,summary] of [
 [13,105,'-R$ 40,00','108,33%'],[10,100,'+R$ 200,00','abaixo'],
 [12,100,'R$ 0,00','dentro'],[13,110,'+R$ 20,00','abaixo'],
 [13,100,'-R$ 100,00','acima'],[10,90,'+R$ 80,00','abaixo']
]){
 qty=production*100;
 root.flat().find(n=>n.type==='number').value=rate*168;
 await check('Diferença de custo: '+expected);
 assert(root.text().includes(summary)&&root.text().includes(production+'%'));
}
console.log('OK');
