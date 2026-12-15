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
const nodes=new Map();
document.getElementById=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
const calls=[];
let profile='admin';
async function mock(path,method='GET'){
 calls.push([path,method]);
 if(path==='app_users?select=role')return [{role:profile}];
 if(path==='rpc/patriarca_accounts')return [{own_account:true,profile:'admin',active:true,email:'a@example.com'}];
 if(method!=='GET')throw Error('Gravação inesperada');
 return path.startsWith('production_sessions')?[]:[{name:'Teste',id:'1'}];
}
const {enter,previewManager,accounts}=new Function('document','confirm','setInterval','sessionStorage','mock',src+'\n api=mock;return {enter,previewManager,accounts}')(document,confirm,setInterval,sessionStorage,mock);
await enter();
const nav=nodes.get('nav'),content=nodes.get('content');
assert(nav.text().includes('Gestão de usuários'));
await accounts(root);assert(!root.text().includes('Bloquear acesso'));
await previewManager();
const start=calls.length;
const click=async title=>{const target=content.flat().find(e=>e.textContent===title);assert(target,title);await target.onclick()};
await click('Iniciar atividade');await click('Pausar');await click('Retomar');await click('Atualizar atividades');
content.flat().find(e=>e.type==='number').value='25';
await click('Finalizar');assert(!content.text().includes('Finalizar'));
assert.equal(calls.length,start);
profile='gestor';await enter();assert.equal(nav.text().trim(),'Produção');
await assert.rejects(previewManager);await assert.rejects(accounts(root));
profile='blocked';await assert.rejects(enter,/bloqueado/);
console.log('OK perfis e simulação');