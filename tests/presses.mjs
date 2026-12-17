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
const simulate=new Function('document','confirm','setInterval','sessionStorage',src+'\nreturn simulatedProduction')(document,confirm,setInterval,sessionStorage);
const api=simulate([],[1,2,3,4].map(id=>({id,uses_press:id!==4})));
const send=(p_action,p_service,p_presses,p_session)=>api('rpc/press_timer','POST',{p_employee:'a',p_action,p_service,p_presses,p_session});
await send('start',1,2);
await send('start',2,1);
await assert.rejects(send('start',3,1),/Limite/);
await assert.rejects(send('start',1,1),/aberto/);
await assert.rejects(send('start',4,1),/Pause/);
await send('presses',null,1,1);
await send('start',3,1);
const rows=await api('production_sessions');
assert.equal(rows.length,3);
assert.equal(rows[0].production_intervals.length,2);
assert.equal(rows[0].press_count,1);
await send('finish',null,null,2);
await send('presses',null,2,1);
assert.equal(rows[0].press_count,2);
assert.equal(rows.length,2);
console.log('OK prensas');
