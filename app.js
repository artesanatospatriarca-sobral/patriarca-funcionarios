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
async function enter(){const rows=await api('app_users?select=role');role=rows[0]?.role;if(!['admin','gestor'].includes(role))throw Error('Usuário sem perfil autorizado');$('login').hidden=true;$('app').hidden=false;$('profile').textContent=role==='admin'?'Administrador':'Gestor de produção';$('nav').replaceChildren();button($('nav'),'Produção',()=>show('production'));if(role==='admin'){button($('nav'),'Produtividade',()=>show('productivity'));button($('nav'),'Bonificações mensais',()=>show('monthly'));button($('nav'),'Relatório econômico',()=>show('economic'));button($('nav'),'Funcionários',()=>show('employees'));button($('nav'),'Registros administrativos',()=>show('events'));button($('nav'),'Serviços e metas',()=>show('services'));button($('nav'),'Custo por hora',()=>show('cost'))}await show('production')}
function button(parent,label,fn){const b=el('button',label,parent);b.type='button';b.onclick=()=>run(fn);return b}
async function run(fn){if(busy)return;busy=true;message();try{await fn()}catch(e){message(e.message)}finally{busy=false}}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);try{save(await request('/auth/v1/token?grant_type=password','POST',{email:f.get('email'),password:f.get('password')},null));await enter();e.target.reset()}catch(err){clear();throw err}})};
$('logout').onclick=()=>run(async()=>{try{await request('/auth/v1/logout','POST')}finally{clear()}});
function field(parent,label,type='text',value='',step){const l=el('label',label,parent),i=el('input',null,l);i.type=type;i.value=value;i.required=true;if(step)i.step=step;return i}
function select(parent,label,rows){const l=el('label',label,parent),s=el('select',null,l);for(const r of rows){const o=el('option',r.name,s);o.value=r.id}return s}
function number(i,min=0){if(!i.value||!Number.isFinite(Number(i.value))||Number(i.value)<min)throw Error('Confira os valores informados');return Number(i.value)}
async function show(v){view=v;timers=[];const c=$('content');c.replaceChildren();if(v==='production')await production(c);else if(role==='admin'){if(v==='productivity')await productivity(c);if(v==='monthly')await monthly(c);if(v==='economic')await economic(c);if(v==='employees')await employees(c);if(v==='events')await employeeEvents(c,{api,certificate,el,button,field,select,run});if(v==='services')await services(c);if(v==='cost')await cost(c)}}
async function production(c){el('h2','Produção',c);const [emps,svcs,ss]=await Promise.all([api('employees?select=id,name,active&active=eq.true&order=name'),api('services?select=id,name,active&active=eq.true&order=name'),api('production_sessions?select=id,employee_id,service_id,status,production_intervals(started_at,ended_at)&status=in.(running,paused)&order=started_at')]);const a=el('article',null,c);const emp=select(a,'Funcionário',emps),svc=select(a,'Serviço',svcs);const start=button(a,'Iniciar atividade',async()=>{await api('rpc/timer_action','POST',{p_action:'start',p_employee:emp.value,p_service:svc.value});await show(view)});start.disabled=!emps.length||!svcs.length;button(c,'Atualizar atividades',()=>show(view));for(const s of ss){const box=el('article',null,c);el('h3',(emps.find(x=>x.id===s.employee_id)?.name||'Funcionário inativo')+' — '+(svcs.find(x=>x.id===s.service_id)?.name||'Serviço inativo'),box);el('small',s.status==='running'?'Em produção':'Pausado',box);const clock=el('div','',box);clock.className='timer';timers.push({clock,intervals:s.production_intervals||[]});const act=async(action,qty)=>{await api('rpc/timer_action','POST',{p_action:action,p_session:s.id,...(qty===undefined?{}:{p_quantity:qty})});await show(view)};button(box,s.status==='running'?'Pausar':'Retomar',()=>act(s.status==='running'?'pause':'resume'));const qty=field(box,'Quantidade produzida','number','','1');qty.min='0';button(box,'Finalizar',async()=>{const q=number(qty);if(!Number.isInteger(q))throw Error('Informe quantidade inteira');if(confirm('Finalizar esta atividade com '+q+' peças?'))await act('finish',q)})}tick()}
function tick(){for(const t of timers){let n=Math.max(0,Math.floor(t.intervals.reduce((sum,i)=>sum+Math.max(0,(i.ended_at?Date.parse(i.ended_at):Date.now())-Date.parse(i.started_at)),0)/1000));t.clock.textContent=[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')}}setInterval(tick,1000);

async function productivity(c){
 el('h2','Produtividade — histórico',c);
 const [emps,svcs]=await Promise.all([api('employees?select=id,name&order=name'),api('services?select=id,name&order=name')]);
 const a=el('article',null,c),all={id:'',name:'Todos'};
 const emp=select(a,'Funcionário',[all,...emps]),svc=select(a,'Serviço',[all,...svcs]),from=field(a,'De','date'),to=field(a,'Até','date');
 from.required=to.required=false;
 const mode=select(a,'Tipo de relatório',[{id:'employee',name:'Por funcionário'},{id:'service',name:'Por serviço'},{id:'detail',name:'Atividades detalhadas'},{id:'cost',name:'Custos de produção'}]);mode.value='employee';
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
  const fresh=()=>({n:0,seconds:0,qty:0,target:0,eligibleQty:0,weighted:0,eligibleSeconds:0,services:new Set(),cost:0,pos:0,neg:0});
  const total=fresh();let missing=0;
  function add(a,s,r){const h=Number(r.effective_seconds)/3600,t=Number(r.target_quantity),qty=Number(s.quantity),bonus=Math.round(Number(r.bonus_amount)*100);a.n++;a.seconds+=Number(r.effective_seconds);a.qty+=qty;a.target+=t;a.services.add(s.service_id);if(Number(r.target_per_hour)>0&&t>0){a.eligibleQty+=qty;a.weighted+=qty/t*Number(r.effective_seconds);a.eligibleSeconds+=Number(r.effective_seconds);}a.cost+=h*Number(r.hourly_cost);a.pos+=Math.max(0,bonus);a.neg+=Math.min(0,bonus)}
  function group(map,key,name,s,r){if(!map.has(key))map.set(key,{name,...fresh()});add(map.get(key),s,r)}
  for(const s of rows){const r=Array.isArray(s.production_results)?s.production_results[0]:s.production_results;if(!r||[r.effective_seconds,r.bonus_amount,r.target_per_hour,r.hourly_cost,s.quantity].some(v=>v==null||!Number.isFinite(Number(v)))){missing++;continue}add(total,s,r);const en=emps.find(e=>e.id===s.employee_id)?.name||'Funcionário',sn=svcs.find(e=>e.id===s.service_id)?.name||'Serviço';group(byEmployee,s.employee_id,en,s,r);group(byService,s.service_id,sn,s,r);group(groups,s.employee_id+'|'+s.service_id,en+' — '+sn,s,r)}
  if(missing)el('p','Atenção: '+missing+' atividade(s) sem resultado válido, excluídas dos totais.',out);
  const duration=n=>{const sec=Math.floor(n);return Math.floor(sec/3600)+'h '+Math.floor(sec%3600/60)+'min '+sec%60+'s'};
  const tone=n=>n>0?'#16834a':n<0?'#dc4545':'inherit';
  function tile(parent,label,value,color){const b=el('div',null,parent);b.style.cssText='padding:12px;border:1px solid #8885;border-radius:10px;min-width:0';el('small',label,b);const v=el('div',value,b);v.style.cssText='font-size:1.3rem;font-weight:700;margin-top:5px;color:'+(color||'inherit');}
  function grid(parent){const g=el('div',null,parent);g.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0';return g}
  function bar(parent,label,n,max){const p=el('p',null,parent);p.style.display='flex';p.style.justifyContent='space-between';el('span',label,p);el('strong',money(n/100),p).style.color=tone(n);const track=el('div',null,parent);track.style.cssText='height:9px;background:#8883;border-radius:8px;overflow:hidden';const fill=el('div',null,track);fill.style.cssText='height:100%;background:'+tone(n)+';width:'+(max?Math.abs(n)/max*100:0)+'%';}
  function report(a,parent){const b=el('article',null,parent);el('h3',a.name,b);el('p',a.n+' atividades finalizadas · '+a.services.size+' serviço(s) · '+duration(a.seconds)+' trabalhadas (sem pausas)',b);const g=grid(b);if(a.services.size===1){tile(g,'Meta de produção (peças)',fmt(a.target,0));tile(g,'Produção realizada (peças)',fmt(a.qty,0));tile(g,'Diferença da meta', (a.qty-a.target>0?'+':'')+fmt(a.qty-a.target,0),tone(a.qty-a.target));}const pct=a.eligibleSeconds?a.weighted/a.eligibleSeconds*100:null;tile(g,'Produtividade ponderada',pct===null?'—':fmt(pct)+'%',pct===null?'inherit':tone(pct-100));if(a.eligibleSeconds<a.seconds)el('small','Tempo sem meta proporcional positiva não entra no índice de produtividade.',b);const max=Math.max(a.pos,-a.neg);bar(b,'Bonificações positivas',a.pos,max);bar(b,'Compensações negativas',a.neg,max);const net=a.pos+a.neg;const f=grid(b);tile(f,'Saldo de bonificação',money(net/100),tone(net));if(mode.value==='employee'&&parent===out)tile(f,'Bonificação a pagar (prévia)',money(Math.max(0,net)/100),tone(Math.max(0,net)));return b}
  if(!rows.length)el('p','Nenhuma atividade no período selecionado.',out);
  if(mode.value==='employee'){for(const [id,a] of byEmployee){const b=report(a,out);const d=el('details',null,b);el('summary','Desempenho por serviço',d);for(const [key,g] of groups)if(key.startsWith(id+'|'))report(g,d)}el('p','Prévia apenas dos filtros selecionados; o pagamento depende do fechamento mensal completo.',out)}
  if(mode.value==='service')for(const a of byService.values())report(a,out);
  if(mode.value==='cost'){for(const a of byService.values()){const b=el('article',null,out);el('h3',a.name,b);const g=grid(b);tile(g,'Horas trabalhadas',duration(a.seconds));tile(g,'Custo estimado',money(a.cost));tile(g,'Custo por peça',a.qty?money(a.cost/a.qty,4):'—');}}
  const history=el('details',null,out);el('summary','Ver histórico detalhado ('+rows.length+' atividades)',history);history.open=mode.value==='detail';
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
 mode.onchange=()=>run(load);button(a,'Consultar resultados',load);await load();
}

async function monthly(c){
 el('h2','Bonificações mensais',c);const a=el('article',null,c),month=field(a,'Mês de referência','month',new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date()).slice(0,7));const people=await api('employees?select=id,name,active&order=name');const person=select(a,'Funcionário',[{id:'',name:'Todos'},...people.map(e=>({...e,name:e.name+(e.active?'':' (desligado/inativo)')}))]);const mode=select(a,'Tipo de consulta',[{id:'month',name:'Mês completo'},{id:'period',name:'Período individual'}]);const from=field(a,'Data inicial','date'),to=field(a,'Data final','date');function toggle(){const custom=mode.value==='period';month.parentElement.hidden=custom;from.parentElement.hidden=to.parentElement.hidden=!custom}mode.onchange=toggle;toggle();const out=el('section',null,c);
 const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 let revision=0;
 async function load(){const stamp=++revision;out.replaceChildren();const custom=mode.value==='period';if(custom&&(!person.value||!from.value||!to.value||from.value>to.value))throw Error('Selecione um funcionário e um período válido');if(!custom&&!/^\d{4}-\d{2}$/.test(month.value))throw Error('Selecione o mês');const start=custom?from.value:month.value+'-01',next=new Date((custom?to.value:start)+'T00:00:00Z');if(custom)next.setUTCDate(next.getUTCDate()+1);else next.setUTCMonth(next.getUTCMonth()+1);const end=next.toISOString().slice(0,10);const [emps,closing]=await Promise.all([api('employees?select=id,name,active&order=name'),custom?Promise.resolve([]):api('monthly_closings?select=status,paid_at&month=eq.'+start)]);const map=new Map();const frozen=!custom&&['closed','paid'].includes(closing[0]?.status);const selected=person.value;const q='production_sessions?select=id,employee_id,production_results(bonus_amount)&status=eq.finished&cancelled_at=is.null&finished_at=gte.'+start+'T00:00:00-03:00&finished_at=lt.'+end+'T00:00:00-03:00&order=id';if(!frozen)for(let offset=0;;offset+=100){const rows=await api(q+'&limit=100&offset='+offset);for(const s of rows){if(person.value&&s.employee_id!==person.value)continue;const r=Array.isArray(s.production_results)?s.production_results[0]:s.production_results;if(r?.bonus_amount==null)throw Error('Atividade sem resultado de bonificação');const n=Math.round(Number(r.bonus_amount)*100);if(!Number.isFinite(n))throw Error('Bonificação inválida');const x=map.get(s.employee_id)||{pos:0,neg:0};x.pos+=Math.max(0,n);x.neg+=Math.min(0,n);map.set(s.employee_id,x)}if(rows.length<100)break}
 const spontaneous=new Map();if(!frozen)for(let offset=0;;offset+=100){const rows=await api('employee_events?select=id,employee_id,amount&kind=eq.spontaneous_bonus&start_date=gte.'+start+'&start_date=lt.'+end+'&order=id&limit=100&offset='+offset);for(const e of rows){if(person.value&&e.employee_id!==person.value)continue;const n=Math.round(Number(e.amount)*100);if(e.amount==null||!Number.isFinite(n)||n<0)throw Error('Bonificação espontânea inválida');spontaneous.set(e.employee_id,(spontaneous.get(e.employee_id)||0)+n);if(!map.has(e.employee_id))map.set(e.employee_id,{pos:0,neg:0})}if(rows.length<100)break}
 if(frozen){for(let offset=0;;offset+=100){const rows=await api('monthly_balances?select=employee_id,positive,negative,payable,spontaneous&month=eq.'+start+'&order=employee_id&limit=100&offset='+offset);for(const r of rows){if(selected&&r.employee_id!==selected)continue;map.set(r.employee_id,{pos:Math.round(Number(r.positive)*100),neg:-Math.round(Number(r.negative)*100)});spontaneous.set(r.employee_id,Math.round(Number(r.spontaneous)*100))}if(rows.length<100)break}}
 const paid=new Map(), eligible=new Set();
 if(!custom){
   for(const r of await api('early_bonus_payments?select=employee_id,payable,paid_at&month=eq.'+start)){
     if(!selected||selected===r.employee_id) paid.set(r.employee_id,r);
   }
   if(!frozen)for(const r of await api('employee_details?select=employee_id&terminated_on=gte.'+start+'&terminated_on=lt.'+end+'&terminated_on=lte.'+new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date()))) eligible.add(r.employee_id);
 }
 const settled=[...paid.values()].reduce((sum,r)=>sum+Math.round(r.payable*100),0);
 if(stamp!==revision)return;
 out.replaceChildren();if(custom){el('p','Consulta individual por período — não representa fechamento ou pagamento.',out)}else{const status=closing[0]?.status||'open';const badge=el('strong',status==='paid'?'PAGO':status==='closed'?'FECHADO':'EM ABERTO',out);badge.style.cssText='display:inline-block;padding:6px 12px;border-radius:6px;color:white;background:'+(status==='paid'?'#16834a':status==='closed'?'#2563eb':'#b91c1c');el('p',frozen?'Valores consolidados no fechamento.':'Consulta mensal — valores provisórios.',out);if(status==='paid'&&closing[0]?.paid_at)el('p','Pagamento registrado em '+new Date(closing[0].paid_at).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}),out);if(status==='closed'&&!selected){button(out,'Reabrir mês',async()=>{const reason=prompt('Informe a justificativa para reabrir o mês '+start.slice(0,7));if(reason===null)return;if(!reason.trim())throw Error('Informe a justificativa');if(!confirm('Reabrir o mês e permitir correções?'))return;await api('rpc/reopen_bonus_month','POST',{p_month:start,p_reason:reason.trim()});await load()});button(out,'Registrar pagamento',async()=>{if(!confirm('Confirma que as bonificações restantes de '+start.slice(0,7)+' foram efetivamente pagas?'))return;await api('rpc/pay_bonus_month','POST',{p_month:start});await load()})}if(status==='open'&&!selected){const current=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date()).slice(0,7);if(end<=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date(Date.now()+86400000))){button(out,'Fechar mês',async()=>{if(!confirm('Confirma que a produção foi encerrada e deseja fechar as bonificações de '+start.slice(0,7)+' para todos os funcionários?'))return;await api('rpc/close_bonus_month','POST',{p_month:start});await load();message('Mês fechado com sucesso.')})}else el('p','Fechamento disponível a partir do último dia do mês, após encerrar a produção.',out)}}let pos=0,neg=0,pay=0;for(const x of map.values()){pos+=x.pos;neg+=x.neg;pay+=Math.max(0,x.pos+x.neg)}const summary=el('article',null,out);el('h3',person.value?'Resumo individual':'Total da empresa — bonificações',summary);function line(parent,label,n,color){const p=el('p',null,parent);p.style.cssText='display:flex;justify-content:space-between;gap:12px';el('span',label,p);el('strong',money(n),p).style.color=color||'inherit'}line(summary,'Total positivo',pos,'#16834a');line(summary,'Total negativo',neg,'#dc4545');line(summary,'Saldo geral',pos+neg);line(summary,'Produtividade após compensação',pay,'#16834a');const extra=[...spontaneous.values()].reduce((a,b)=>a+b,0);line(summary,'Bonificações espontâneas',extra,'#2563eb');line(summary,'Total apurado',pay+extra);
 const fullyPaid=closing[0]?.status==='paid';
 if(!custom){
   line(summary,'Quitado antecipadamente',settled,'#2563eb');
   if(fullyPaid)line(summary,'Pago no fechamento',pay+extra-settled);
   line(summary,'Saldo a pagar',fullyPaid?0:pay+extra-settled,'#16834a');
 }for(const e of emps){const x=map.get(e.id);if(!x)continue;const b=el('article',null,out);el('h3',e.name,b);line(b,'Bonificações positivas',x.pos,'#16834a');line(b,'Compensações negativas',x.neg,'#dc4545');line(b,'Saldo individual',x.pos+x.neg,x.pos+x.neg<0?'#dc4545':'#16834a');line(b,'Produtividade após compensação',Math.max(0,x.pos+x.neg),'#16834a');const extra=spontaneous.get(e.id)||0;line(b,'Bonificações espontâneas',extra,'#2563eb');const due=Math.max(0,x.pos+x.neg)+extra;
 line(b,'Total apurado',due);
 if(custom)continue;
 const prior=paid.get(e.id);
 if(prior)el('strong','Quitado antecipadamente em '+new Date(prior.paid_at).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'}),b);
 line(b,'Saldo a pagar',prior||fullyPaid?0:due,'#16834a');
 if(!prior&&!frozen&&!e.active&&eligible.has(e.id)&&due>0){
   button(b,'Registrar quitação antecipada',async()=>{
     if(!confirm('Confirma que '+e.name+' já recebeu '+money(due)+' referente a '+start.slice(0,7)+'? A quitação bloqueará alterações nessa bonificação.'))return;
     await api('rpc/pay_early_bonus','POST',{p_month:start,p_employee:e.id,p_expected:due/100});
     out.replaceChildren();
     await load();
     message('Quitação antecipada registrada.');
   });
 }}if(!map.size)el('p','Nenhuma bonificação registrada neste mês.',out);el('p','Bonificações sem incluir salário.',out)}
 for(const input of [month,person,mode,from,to])input.addEventListener('change',()=>{revision++;out.replaceChildren()});
 button(a,'Consultar bonificações',load);await load();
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
async function services(c){el('h2','Serviços e metas',c);const [rows,costs]=await Promise.all([api('services?select=id,name,active&order=name'),api('cost_settings?select=hourly_cost')]);const hourly=Number(costs[0]?.hourly_cost||0);const a=el('article',null,c),name=field(a,'Novo serviço');button(a,'Cadastrar serviço',async()=>{if(!name.value.trim())throw Error('Informe o nome');await api('services','POST',{name:name.value.trim()});await show(view)});for(const r of rows){const b=el('article',null,c);el('h3',r.name,b);const rename=el('details',null,b);el('summary','Editar nome do serviço',rename);const newName=field(rename,'Nome do serviço','text',r.name);button(rename,'Salvar nome',async()=>{const name=newName.value.trim();if(!name)throw Error('Informe o nome');await api('services?id=eq.'+encodeURIComponent(r.id),'PATCH',{name});await show(view);message('Nome do serviço atualizado com sucesso.')});const rates=await api('service_rates?select=target_per_hour,bonus_positive,bonus_negative,effective_at&service_id=eq.'+r.id+'&effective_at=lte.'+encodeURIComponent(new Date().toISOString())+'&order=effective_at.desc,id.desc&limit=1');const rate=rates[0];const target=field(b,'Meta por hora','number',rate?.target_per_hour??'','0.0001'),pos=field(b,'Bônus por peça excedente (R$)','number',rate?.bonus_positive??'','0.0001'),neg=field(b,'Compensação por peça faltante (R$)','number',rate?.bonus_negative??'','0.0001');const info=el('p',null,b);function calc(){const t=Number(target.value),n=Number(neg.value);const standard=t>0?hourly/t:0;info.textContent=t>0&&hourly>0?'Custo padrão por peça: R$ '+standard.toFixed(4).replace('.',',')+' | Compensação mínima em centavos: R$ '+(Math.ceil(standard*100)/100).toFixed(2).replace('.',',')+(n<standard?' — compensação abaixo do custo padrão':''):'Informe a meta e configure o custo da hora.';info.style.color=n<standard?'#dc4545':'inherit'}target.oninput=neg.oninput=calc;calc();button(b,'Salvar nova meta',async()=>{const t=number(target,0.0001),n=number(neg);if(!(hourly>0))throw Error('Configure o custo da hora antes de salvar');if(n*t+1e-9<hourly)throw Error('A compensação por peça faltante deve ser no mínimo igual ao custo padrão por peça.');await api('service_rates','POST',{service_id:r.id,target_per_hour:t,bonus_positive:number(pos),bonus_negative:n});await show(view)})}}
async function cost(c){el('h2','Custo padrão de mão de obra',c);const rows=await api('cost_settings?select=hourly_cost');const i=field(c,'Custo por hora (R$)','number',rows[0]?.hourly_cost??'','0.0001');button(c,'Salvar',async()=>{const hourly_cost=number(i,0.0001);await api(rows.length?'cost_settings?id=eq.true':'cost_settings',rows.length?'PATCH':'POST',{hourly_cost});await show(view)})}
try{session=JSON.parse(sessionStorage.getItem('patriarca-session')||'null');if(session)run(async()=>{try{await enter()}catch(e){clear();throw e}})}catch{clear()}

async function economic(c){
 el('h2','Relatório econômico',c);
 el('p','Estimativa de mão de obra por mês de produção. O custo informado vale só para esta simulação. Não altera salários ou bonificações.',c);
 const controls=el('article',null,c);
 const people=await api('employees?select=id,name,active&order=name');
 const who=select(controls,'Funcionário',[{id:'',name:'Selecione'},{id:'all',name:'Todos — geral da fábrica'},...people.map(e=>({...e,name:e.name+(e.active?'':' (inativo)')}))]);
 const month=field(controls,'Mês de produção','month',new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date()).slice(0,7));
 const from=field(controls,'Data inicial','date');
 const to=field(controls,'Data final','date');
 function resetPeriod(){
   const first=month.value?month.value+'-01':'';
   const last=first?new Date(Date.parse(first+'T00:00:00Z')+31*86400000):null;
   if(last)last.setUTCDate(0);
   from.min=to.min=from.value=first;
   from.max=to.max=to.value=last?last.toISOString().slice(0,10):'';
 }
 resetPeriod();
 el('small','Escolha os dias dentro do mês. A consulta inclui a data final e considera a data de conclusão de cada atividade. Em períodos parciais, o resultado é anterior aos bônus mensais.',controls);
 const cost=field(controls,'Custo mensal estimado com encargos (R$)','number','','0.01');
 const out=el('section',null,c);
 const estimates=new Map();
 let version=0;
 for(const i of [who,month,from,to,cost])i.oninput=()=>{version++;out.replaceChildren();if(i===month)resetPeriod();if(i===who){cost.parentElement.hidden=who.value==='all';cost.value=estimates.get(who.value)||''}};
 button(controls,'Calcular resultado',async()=>{
   out.replaceChildren();
   const token=++version,id=who.value,start=month.value+'-01',general=id==='all';
   const monthlyCost=general?null:number(cost,0.01);
   if(id&&!general)estimates.set(id,cost.value);
   if(!id||!month.value)throw Error('Informe funcionário e mês.');
   const first=from.value,last=to.value;
   if(!first||!last||first>last||first<start||last>to.max)throw Error('Selecione datas em ordem dentro do mês escolhido.');
   const full=first===start&&last===to.max;
   const end=new Date(Date.parse(last+'T00:00:00Z')+86400000);
   const employeeFilter=general?'':'&employee_id=eq.'+id;
   const filter='&month=eq.'+start+employeeFilter;
   async function payments(path){
     const all=[];
     for(let offset=0;;offset+=100){
       const page=await api(path+filter+'&order=employee_id&limit=100&offset='+offset);
       all.push(...page);
       if(page.length<100)return all;
     }
   }
   const [early,closing,balances]=full?await Promise.all([
     payments('early_bonus_payments?select=employee_id,payable'),
     api('monthly_closings?select=status&month=eq.'+start),
     payments('monthly_balances?select=employee_id,payable,spontaneous')
   ]):[[],[],[]];
   const groups=new Map();
   function group(key){
     if(!groups.has(key))groups.set(key,{id:key,hours:0,value:0,standard:0,paid:0});
     return groups.get(key);
   }
   if(closing[0]?.status==='paid')for(const b of balances)group(b.employee_id).paid=Number(b.payable)+Number(b.spontaneous);
   for(const e of early)group(e.employee_id).paid=Number(e.payable);
   const q='production_sessions?select=id,employee_id,quantity,production_results(effective_seconds,hourly_cost,target_per_hour)'+employeeFilter+'&status=eq.finished&cancelled_at=is.null&finished_at=gte.'+first+'T00:00:00-03:00&finished_at=lt.'+end.toISOString().slice(0,10)+'T00:00:00-03:00&order=id&limit=100';

   for(let offset=0;;offset+=100){
     const rows=await api(q+'&offset='+offset);
     for(const row of rows){
       const r=Array.isArray(row.production_results)?row.production_results[0]:row.production_results;
       if(!r||!(r.target_per_hour>0)||!(r.effective_seconds>0)||r.hourly_cost==null||row.quantity==null)throw Error('Confira a meta, o tempo e o custo das atividades antes de calcular.');
       const h=r.effective_seconds/3600;
       const g=group(row.employee_id);
       g.hours+=h;
       g.standard+=h*r.hourly_cost;
       g.value+=row.quantity/r.target_per_hour*r.hourly_cost;
     }
     if(rows.length<100)break;
   }
   if(token!==version)return;
   const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
   const cash=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
   const period=[first,last].map(d=>d.split('-').reverse().join('/')).join(' a ');
   if(general){
     const rows=people.map(p=>({...p,...groups.get(p.id)})).filter(r=>r.hours||r.paid);
     if([...groups.keys()].some(key=>!people.some(p=>p.id===key)))throw Error('Cadastro incompleto. Atualize a página antes de calcular.');
     if(!rows.length){el('p','Sem produção ou bonificações pagas neste período.',out);return}
     const summary=el('article',null,out);
     el('h3','Fábrica · '+period,summary);
     const totals=el('section',null,summary);
     el('small','Informe o custo mensal com encargos de cada pessoa. O saldo é atualizado automaticamente. Base de 168 h por mês, contando só as horas de produção.',summary);
     const signed=n=>(n>0?'+':'')+cash(n/100);
     function balance(node,cents,label){
       node.textContent=label+signed(cents);
       node.style.color=cents<0?'#b91c1c':cents>0?'#16714c':'inherit';
     }
     function refresh(){
       totals.replaceChildren();
       let missing=0,net=0,worked=0,produced=0,base=0,wages=0,bonuses=0;
       for(const r of rows){
         const amount=Number(r.input?.value);
         if(r.hours&&(!(amount>0)||!Number.isFinite(amount))){
           missing++;r.line.textContent='Informe o custo mensal';r.line.style.color='inherit';continue;
         }
         const expense=r.hours?r.hours*amount/168:0;
         const cents=Math.round((r.value-expense-r.paid)*100);
         balance(r.line,cents,'Diferença: ');
         net+=cents;worked+=r.hours;produced+=r.value;base+=r.standard;wages+=expense;bonuses+=r.paid;
       }
       if(missing){el('strong','Custos mensais pendentes: '+missing+'. Preencha todos para ver o saldo da fábrica.',totals);return}
       balance(el('strong',null,totals),net,'Saldo da fábrica'+(full?'':' antes dos bônus')+': ');
       el('p',net===0?'Custo dentro do padrão.':'Custo '+cash(Math.abs(net)/100)+(net>0?' abaixo':' acima')+' do padrão para a produção realizada.',totals);
       el('p',rows.length+' funcionário(s) · '+fmt(worked)+' h · Produtividade: '+(base?fmt(100*produced/base)+'%':'—'),totals);
       el('p','Produção equivalente: '+cash(produced)+' · Custo das horas: '+cash(wages)+(full?' · Bônus pagos: '+cash(bonuses):''),totals);
     }
     for(const r of rows){
       const box=el('article',null,out);
       el('h3',r.name+(r.active?'':' (inativo)'),box);
       el('p',fmt(r.hours)+' h · Produtividade: '+(r.standard?fmt(100*r.value/r.standard)+'%':'—')+(r.paid?' · Bônus pagos: '+cash(r.paid):''),box);
       if(r.hours){
         r.input=field(box,'Custo mensal com encargos (R$)','number',estimates.get(r.id)||'','0.01');
         r.input.oninput=()=>{estimates.set(r.id,r.input.value);refresh()};
       }
       r.line=el('strong',null,box);
     }
     refresh();return;
   }
   const {hours,standard,value,paid}=group(id);
   const rate=monthlyCost/168,labor=hours*rate,result=Math.round((value-labor-paid)*100)/100;
   const card=el('article',null,out);
   el('h3',people.find(e=>e.id===id).name+' · '+period,card);
   const pct=n=>standard?fmt(100*n/standard)+'%':'—';
   if(!hours)el('p','Sem horas de produção finalizadas neste período.',card);
   if(!hours&&!paid)return;
   const headline=el('strong','Diferença de custo'+(full?'':' antes dos bônus')+': '+(result>0?'+':'')+cash(result),card);
   headline.style.color=result<0?'#b91c1c':result>0?'#16714c':'inherit';
   headline.style.fontSize='1.25rem';
   const conclusion=result===0?'O custo ficou dentro do padrão.':
     'O custo ficou '+cash(Math.abs(result))+(result>0?' abaixo':' acima')+' do padrão para a produção realizada.';
   el('p',conclusion+(standard?' Para cobrir o custo, a produtividade necessária é de '+pct(labor+paid)+'.':''),card);
   for(const [key,val] of [
     ['Produtividade alcançada',pct(value)],
     ['Horas de produção',fmt(hours)+' h'],
     ['Custo padrão por hora',hours?cash(standard/hours):'—'],
     ['Custo individual por hora',cash(rate)],
     ['Valor equivalente da produção',cash(value)],
     ['Custo das horas trabalhadas',cash(labor)],
     ['Bonificações pagas',full?cash(paid):'Fora do cálculo parcial']
   ]){const p=el('p',null,card);el('strong',key+': ',p);p.append(val)}
   el('small','Só entram as horas registradas na produção. O custo individual por hora usa a referência de 168 horas mensais.',card);
 });
}
