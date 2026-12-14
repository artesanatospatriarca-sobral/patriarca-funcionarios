import { employeeEvents } from './employee-events.js';
const URL='https://ccneprlgjhzfhehhlaqj.supabase.co', KEY='sb_publishable_2l_Vmg6gLxID5-FsveTXGQ_d5E4UoXa';
const $=id=>document.getElementById(id);
let session=null,role=null,refreshing=null,view='production',busy=false,timers=[];
const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n};
function message(s=''){$('message').textContent=s}
async function request(path,method='GET',body,token=session?.access_token,extraHeaders={}){const headers={apikey:KEY,'Content-Type':'application/json',...extraHeaders};if(token)headers.Authorization='Bearer '+token;const r=await fetch(URL+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}if(!r.ok)throw Error(d?.message||d?.msg||d?.error_description||'Falha na comunicação');return d}
async function accessToken(){if(!session)throw Error('Entre novamente');if(session.expires_at<Date.now()/1000+60){if(!refreshing)refreshing=request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token},null).then(save).finally(()=>refreshing=null);await refreshing}return session.access_token}
async function api(path,method='GET',body,headers){return request('/rest/v1/'+path,method,body,await accessToken(),headers)}
async function certificate(path,file){
  const token=await accessToken();
  const name=path.split('/').map(encodeURIComponent).join('/');
  const endpoint=file?'object':'object/authenticated';
  const headers={apikey:KEY,Authorization:'Bearer '+token};
  if(file)headers['Content-Type']=file.type;
  return fetch(URL+'/storage/v1/'+endpoint+'/medical-certificates/'+name,{
    method:file?'POST':'GET',headers,body:file,cache:'no-store'
  });
}
function save(s){session={...s,expires_at:Math.floor(Date.now()/1000)+s.expires_in};sessionStorage.setItem('patriarca-session',JSON.stringify(session))}
function clear(){session=null;role=null;timers=[];sessionStorage.removeItem('patriarca-session');$('app').hidden=true;$('login').hidden=false;$('content').replaceChildren()}
async function enter(){const rows=await api('app_users?select=role');role=rows[0]?.role;if(!['admin','gestor'].includes(role))throw Error('Usuário sem perfil autorizado');$('login').hidden=true;$('app').hidden=false;$('profile').textContent=role==='admin'?'Administrador':'Gestor de produção';$('nav').replaceChildren();button($('nav'),'Produção',()=>show('production'));if(role==='admin'){button($('nav'),'Produtividade',()=>show('productivity'));button($('nav'),'Funcionários',()=>show('employees'));button($('nav'),'Registros administrativos',()=>show('events'));button($('nav'),'Serviços e metas',()=>show('services'));button($('nav'),'Custo por hora',()=>show('cost'))}await show('production')}
function button(parent,label,fn){const b=el('button',label,parent);b.type='button';b.onclick=()=>run(fn);return b}
async function run(fn){if(busy)return;busy=true;message();try{await fn()}catch(e){message(e.message)}finally{busy=false}}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);try{save(await request('/auth/v1/token?grant_type=password','POST',{email:f.get('email'),password:f.get('password')},null));await enter();e.target.reset()}catch(err){clear();throw err}})};
$('logout').onclick=()=>run(async()=>{try{await request('/auth/v1/logout','POST')}finally{clear()}});
function field(parent,label,type='text',value='',step){const l=el('label',label,parent),i=el('input',null,l);i.type=type;i.value=value;i.required=true;if(step)i.step=step;return i}
function select(parent,label,rows){const l=el('label',label,parent),s=el('select',null,l);for(const r of rows){const o=el('option',r.name,s);o.value=r.id}return s}
function number(i,min=0){if(!i.value||!Number.isFinite(Number(i.value))||Number(i.value)<min)throw Error('Confira os valores informados');return Number(i.value)}
async function show(v){view=v;timers=[];const c=$('content');c.replaceChildren();if(v==='production')await production(c);else if(role==='admin'){if(v==='productivity')await productivity(c);if(v==='employees')await employees(c);if(v==='events')await employeeEvents(c,{api,certificate,el,button,field,select,run});if(v==='services')await services(c);if(v==='cost')await cost(c)}}
async function production(c){el('h2','Produção',c);const [emps,svcs,ss]=await Promise.all([api('employees?select=id,name,active&active=eq.true&order=name'),api('services?select=id,name,active&active=eq.true&order=name'),api('production_sessions?select=id,employee_id,service_id,status,production_intervals(started_at,ended_at)&status=in.(running,paused)&order=started_at')]);const a=el('article',null,c);const emp=select(a,'Funcionário',emps),svc=select(a,'Serviço',svcs);const start=button(a,'Iniciar atividade',async()=>{await api('rpc/timer_action','POST',{p_action:'start',p_employee:emp.value,p_service:svc.value});await show(view)});start.disabled=!emps.length||!svcs.length;button(c,'Atualizar atividades',()=>show(view));for(const s of ss){const box=el('article',null,c);el('h3',(emps.find(x=>x.id===s.employee_id)?.name||'Funcionário inativo')+' — '+(svcs.find(x=>x.id===s.service_id)?.name||'Serviço inativo'),box);el('small',s.status==='running'?'Em produção':'Pausado',box);const clock=el('div','',box);clock.className='timer';timers.push({clock,intervals:s.production_intervals||[]});const act=async(action,qty)=>{await api('rpc/timer_action','POST',{p_action:action,p_session:s.id,...(qty===undefined?{}:{p_quantity:qty})});await show(view)};button(box,s.status==='running'?'Pausar':'Retomar',()=>act(s.status==='running'?'pause':'resume'));const qty=field(box,'Quantidade produzida','number','','1');qty.min='0';button(box,'Finalizar',async()=>{const q=number(qty);if(!Number.isInteger(q))throw Error('Informe quantidade inteira');if(confirm('Finalizar esta atividade com '+q+' peças?'))await act('finish',q)})}tick()}
function tick(){for(const t of timers){let n=Math.max(0,Math.floor(t.intervals.reduce((sum,i)=>sum+Math.max(0,(i.ended_at?Date.parse(i.ended_at):Date.now())-Date.parse(i.started_at)),0)/1000));t.clock.textContent=[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')}}setInterval(tick,1000);

async function productivity(c){
 el('h2','Produtividade — histórico',c);
 const [emps,svcs]=await Promise.all([api('employees?select=id,name&order=name'),api('services?select=id,name&order=name')]);
 const a=el('article',null,c),all={id:'',name:'Todos'};
 const emp=select(a,'Funcionário',[all,...emps]),svc=select(a,'Serviço',[all,...svcs]),from=field(a,'De','date'),to=field(a,'Até','date');
 from.required=to.required=false;
 const notice=el('p',null,c);notice.setAttribute('role','status');notice.style.fontWeight='bold';notice.style.color='#17643b';
 const audit=el('details',null,c);el('summary','Histórico de correções e cancelamentos',audit);
 const auditOut=el('div',null,audit);
 async function auditLoad(){auditOut.replaceChildren();try{const logs=await api('audit_log?select=action,details,actor&action=in.(production_correct,production_cancel)&limit=100&order=id.desc');if(!logs.length)el('p','Nenhuma alteração registrada.',auditOut);for(const log of logs){const d=log.details||{},old=d.before_session||{},b=el('article',null,auditOut);el('strong',log.action==='production_cancel'?'CANCELADA':'CORRIGIDA',b).style.color=log.action==='production_cancel'?'#b42318':'#17643b';el('p',(emps.find(e=>e.id===old.employee_id)?.name||'Funcionário')+' — '+(svcs.find(e=>e.id===old.service_id)?.name||'Serviço'),b);el('p',log.action==='production_cancel'?'Quantidade cancelada: '+old.quantity:'Quantidade: '+old.quantity+' → '+d.new_quantity,b);el('p','Justificativa: '+d.reason,b);if(d.at)el('p',date(d.at),b)}}catch(e){el('p','Não foi possível consultar o histórico: '+e.message,auditOut)}}
 button(audit,'Atualizar histórico',auditLoad);audit.addEventListener('toggle',()=>{if(audit.open)auditLoad()});
 const out=el('section',null,c);
 const fmt=(n,d=2)=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
 const money=(n,d=2)=>'R$ '+fmt(n,d);
 const date=n=>new Date(n).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'});
 async function load(){
  if(from.value&&to.value&&from.value>to.value)throw Error('Confira o período');
  let q='production_sessions?select=id,employee_id,service_id,started_at,finished_at,quantity,production_results(target_per_hour,hourly_cost,bonus_positive,bonus_negative,effective_seconds,target_quantity,bonus_amount)&status=eq.finished&cancelled_at=is.null&order=finished_at.desc,id.desc';
  if(emp.value)q+='&employee_id=eq.'+encodeURIComponent(emp.value);
  if(svc.value)q+='&service_id=eq.'+encodeURIComponent(svc.value);
  if(from.value)q+='&finished_at=gte.'+encodeURIComponent(from.value+'T00:00:00-03:00');
  if(to.value){const end=new Date(to.value+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);q+='&finished_at=lt.'+encodeURIComponent(end.toISOString().slice(0,10)+'T00:00:00-03:00')}
  const rows=[];for(let offset=0;;offset+=100){const batch=await api(q+'&limit=100&offset='+offset);rows.push(...batch);if(batch.length<100)break}
  out.replaceChildren();el('p',rows.length+' atividade(s) finalizada(s) — período pela data de finalização (Brasília)',out);
  const groups=new Map(),byEmployee=new Map(),byService=new Map();
  const fresh=()=>({n:0,seconds:0,qty:0,target:0,eligibleQty:0,cost:0,pos:0,neg:0});
  const total=fresh();let missing=0;
  function add(a,s,r){const h=Number(r.effective_seconds)/3600,t=Number(r.target_quantity),qty=Number(s.quantity),bonus=Math.round(Number(r.bonus_amount)*100);a.n++;a.seconds+=Number(r.effective_seconds);a.qty+=qty;a.target+=t;if(Number(r.target_per_hour)>0)a.eligibleQty+=qty;a.cost+=h*Number(r.hourly_cost);a.pos+=Math.max(0,bonus);a.neg+=Math.min(0,bonus)}
  function group(map,key,name,s,r){if(!map.has(key))map.set(key,{name,...fresh()});add(map.get(key),s,r)}
  for(const s of rows){const r=Array.isArray(s.production_results)?s.production_results[0]:s.production_results;if(!r||[r.effective_seconds,r.bonus_amount,r.target_per_hour,r.hourly_cost,s.quantity].some(v=>v==null||!Number.isFinite(Number(v)))){missing++;continue}add(total,s,r);const en=emps.find(e=>e.id===s.employee_id)?.name||'Funcionário',sn=svcs.find(e=>e.id===s.service_id)?.name||'Serviço';group(byEmployee,s.employee_id,en,s,r);group(byService,s.service_id,sn,s,r);group(groups,s.employee_id+'|'+s.service_id,en+' — '+sn,s,r)}
  const summary=el('article',null,out);el('h3','Resumo consolidado do período',summary);
  if(missing)el('p','Atenção: '+missing+' atividade(s) sem resultado válido, excluídas dos totais.',summary);
  const duration=n=>{const sec=Math.floor(n);return [Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(x=>String(x).padStart(2,'0')).join(':')};
  const metrics=a=>[String(a.n),duration(a.seconds),fmt(a.qty,0),fmt(a.target,0),a.target>0?fmt(a.eligibleQty/a.target*100)+'%':'—',money(a.cost),money(a.pos/100),money(a.neg/100),money((a.pos+a.neg)/100)];
  const labels=['Atividades','Tempo efetivo','Produzido','Meta proporcional','Produtividade','Custo estimado','Bônus positivos','Compensações negativas','Saldo de bônus'];
  metrics(total).forEach((v,i)=>{const p=el('p',null,summary);el('strong',labels[i]+': ',p);p.append(v)});
  el('p','Saldo informativo dos registros filtrados; não representa valor a pagar nem desconto salarial.',summary);
  for(const [heading,map] of [['Por funcionário',byEmployee],['Por serviço',byService],['Por funcionário e serviço',groups]]){const section=el('article',null,out);el('h3',heading,section);const wrap=el('div',null,section);wrap.style.overflowX='auto';const table=el('table',null,wrap);table.style.width='100%';const head=el('tr',null,el('thead',null,table));for(const label of ['Nome',...labels]){const th=el('th',label,head);th.style.padding='8px';th.style.textAlign='left'}const body=el('tbody',null,table);for(const a of map.values()){const tr=el('tr',null,body);for(const v of [a.name,...metrics(a)]){const td=el('td',v,tr);td.style.padding='8px';td.style.borderTop='1px solid #ddd'}}}
  const history=el('details',null,out);el('summary','Ver histórico detalhado ('+rows.length+' atividades)',history);
  for(const s of rows){
   const b=el('article',null,history);el('h3',(emps.find(e=>e.id===s.employee_id)?.name||'Funcionário')+' — '+(svcs.find(e=>e.id===s.service_id)?.name||'Serviço'),b);
   el('p','Início: '+date(s.started_at)+' | Fim: '+date(s.finished_at),b);
   const r=Array.isArray(s.production_results)?s.production_results[0]:s.production_results;
   if(!r||r.effective_seconds==null||r.bonus_amount==null){el('p','Resultado indisponível; confira o registro.',b);continue}
   const h=Number(r.effective_seconds)/3600,qty=Number(s.quantity),target=Number(r.target_quantity),cost=h*Number(r.hourly_cost),diff=qty-target;
   const edit=el('details',null,b);el('summary','Corrigir ou cancelar atividade',edit);
   const newQty=field(edit,'Quantidade correta','number',String(s.quantity),'1');newQty.min='0';
   const reason=field(edit,'Justificativa');
   async function adjust(action){const why=reason.value.trim();if(!why)throw Error('Informe a justificativa');const n=Number(newQty.value);if(action==='correct'&&(!newQty.value||!Number.isInteger(n)||n<0))throw Error('Informe uma quantidade inteira');if(!confirm(action==='cancel'?'Cancelar esta atividade?':'Confirmar correção?'))return;await api('rpc/adjust_production','POST',{p_session:s.id,p_action:action,p_quantity:action==='correct'?n:null,p_reason:why});notice.textContent=action==='cancel'?'Atividade cancelada com sucesso.':'Correção salva: '+s.quantity+' → '+n+' peças.';await load();audit.open=true;await auditLoad();notice.scrollIntoView({block:'center',behavior:'smooth'})}
   const saveBtn=button(edit,'Salvar correção',()=>adjust('correct'));saveBtn.style.background='#17643b';saveBtn.style.color='#fff';
   const cancelBtn=button(edit,'Cancelar atividade',()=>adjust('cancel'));cancelBtn.style.background='#b42318';cancelBtn.style.color='#fff';
   const seconds=Math.floor(Number(r.effective_seconds));
   const duration=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':');
   for(const [label,value] of [['Tempo efetivo',duration],['Meta por hora',fmt(r.target_per_hour)],['Meta proporcional',fmt(target,0)],['Produzido',fmt(qty,0)],['Diferença de peças',fmt(diff,0)],['Produtividade',target>0?fmt(qty/target*100)+'%':'—'],['Custo por hora',money(r.hourly_cost,4)],['Custo da atividade',money(cost)],['Custo por peça (antes do bônus)',qty>0?money(cost/qty,4):'—'],['Bônus por peça excedente',money(r.bonus_positive,4)],['Compensação por peça faltante',money(r.bonus_negative,4)],['Saldo de bonificação',money(r.bonus_amount)]]){const p=el('p',null,b);el('strong',label+': ',p);p.append(value)}
  }
 }
 button(a,'Consultar resultados',load);await load();
}

async function employees(c){
el('h2','Funcionários',c);
const rows=await api('employees?select=id,name,active,employee_details(admitted_on,terminated_on,salary),salary_history(effective_on,salary)&order=name');
const a=el('article',null,c),name=field(a,'Nome'),admission=field(a,'Admissão','date'),salary=field(a,'Salário inicial (R$)','number','','0.01');
button(a,'Cadastrar funcionário',async()=>{if(!name.value.trim()||!admission.value)throw Error('Informe nome e admissão');await api('rpc/save_employee','POST',{p_id:null,p_name:name.value.trim(),p_admitted:admission.value,p_salary:number(salary),p_effective:admission.value,p_terminated:null});await show(view)});
for(const r of rows){const b=el('article',null,c);el('h3',r.name+' — '+(r.active?'Ativo':'Inativo'),b);const d=Array.isArray(r.employee_details)?r.employee_details[0]:r.employee_details;const n=field(b,'Nome','text',r.name),ad=field(b,'Admissão','date',d?.admitted_on||''),sal=field(b,'Salário atual (R$)','number',d?.salary??'','0.01'),eff=field(b,'Data de vigência do salário','date',new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date())),term=field(b,'Desligamento (vazio se ativo)','date',d?.terminated_on||'');term.required=false;
button(b,'Salvar dados',async()=>{if(!n.value.trim()||!ad.value||!eff.value)throw Error('Preencha os dados obrigatórios');await api('rpc/save_employee','POST',{p_id:r.id,p_name:n.value.trim(),p_admitted:ad.value,p_salary:number(sal),p_effective:eff.value,p_terminated:term.value||null});await show(view)});
el('h4','Histórico salarial',b);for(const h of (r.salary_history||[]).sort((x,y)=>y.effective_on.localeCompare(x.effective_on)))el('p',h.effective_on.split('-').reverse().join('/')+' — '+Number(h.salary).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),b);
}}
async function services(c){el('h2','Serviços e metas',c);const rows=await api('services?select=id,name,active&order=name');const a=el('article',null,c),name=field(a,'Novo serviço');button(a,'Cadastrar serviço',async()=>{if(!name.value.trim())throw Error('Informe o nome');await api('services','POST',{name:name.value.trim()});await show(view)});for(const r of rows){const b=el('article',null,c);el('h3',r.name,b);const target=field(b,'Meta por hora','number','','0.0001'),pos=field(b,'Bônus por peça excedente (R$)','number','','0.0001'),neg=field(b,'Compensação por peça faltante (R$)','number','','0.0001');button(b,'Salvar nova meta',async()=>{await api('service_rates','POST',{service_id:r.id,target_per_hour:number(target,0.0001),bonus_positive:number(pos),bonus_negative:number(neg)});await show(view)})}}
async function cost(c){el('h2','Custo padrão de mão de obra',c);const rows=await api('cost_settings?select=hourly_cost');const i=field(c,'Custo por hora (R$)','number',rows[0]?.hourly_cost??'','0.0001');button(c,'Salvar',async()=>{const hourly_cost=number(i,0.0001);await api(rows.length?'cost_settings?id=eq.true':'cost_settings',rows.length?'PATCH':'POST',{hourly_cost});await show(view)})}
try{session=JSON.parse(sessionStorage.getItem('patriarca-session')||'null');if(session)run(async()=>{try{await enter()}catch(e){clear();throw e}})}catch{clear()}
