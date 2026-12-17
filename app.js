import { employeeEvents } from './employee-events.js?v=f7dca78';
const URL='https://ccneprlgjhzfhehhlaqj.supabase.co', KEY='sb_publishable_2l_Vmg6gLxID5-FsveTXGQ_d5E4UoXa';
const $=id=>document.getElementById(id);
let session=null,role=null,refreshing=null,view='production',busy=false,timers=[];
const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n};
function message(s=''){$('message').textContent=s}
async function request(path,method='GET',body,token=session?.access_token,extraHeaders={}){const headers={apikey:KEY,'Content-Type':'application/json',...extraHeaders};if(token)headers.Authorization='Bearer '+token;const r=await fetch(URL+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}if(!r.ok){
 if(path.includes('grant_type=refresh_token')&&[400,401,403].includes(r.status)){
   clear();throw Error('Sessão expirada. Entre novamente.');
 }
 if(path.includes('grant_type=password')&&d?.error_code==='invalid_credentials')throw Error('Confira seu e-mail e senha.');
 throw Error(d?.message||d?.msg||d?.error_description||'Falha na comunicação');
}return d}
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
async function enter(){const rows=await api('app_users?select=role');role=rows[0]?.role;if(role==='blocked')throw Error('Acesso bloqueado. Procure o administrador.');if(!['admin','gestor'].includes(role))throw Error('Usuário sem perfil autorizado');$('login').hidden=true;$('app').hidden=false;$('profile').textContent=role==='admin'?'Administrador':'Gestor de produção';$('nav').replaceChildren();button($('nav'),'Produção',()=>show('production'));if(role==='admin'){button($('nav'),'Gestão de usuários',()=>show('users'));button($('nav'),'Visualizar como gestor',previewManager);button($('nav'),'Produtividade',()=>show('productivity'));button($('nav'),'Bonificações mensais',()=>show('monthly'));button($('nav'),'Relatório econômico',()=>show('economic'));button($('nav'),'Funcionários',()=>show('employees'));button($('nav'),'Ficha funcional',()=>show('records'));button($('nav'),'Férias',()=>show('vacations'));button($('nav'),'Registros administrativos',()=>show('events'));button($('nav'),'Serviços e metas',()=>show('services'));button($('nav'),'Custo por hora',()=>show('cost'))}await show('production')}
function button(parent,label,fn){const b=el('button',label,parent);b.type='button';b.onclick=()=>run(fn);return b}
async function run(fn){if(busy)return;busy=true;message();try{await fn()}catch(e){message(e.message)}finally{busy=false}}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);try{save(await request('/auth/v1/token?grant_type=password','POST',{email:f.get('email'),password:f.get('password')},null));await enter();e.target.reset()}catch(err){clear();throw err}})};
$('logout').onclick=()=>run(async()=>{try{await request('/auth/v1/logout?scope=local','POST')}finally{clear()}});
function field(parent,label,type='text',value='',step){const l=el('label',label,parent),i=el('input',null,l);i.type=type;i.value=value;i.required=true;if(step)i.step=step;return i}
function select(parent,label,rows){const l=el('label',label,parent),s=el('select',null,l);for(const r of rows){const o=el('option',r.name,s);o.value=r.id}return s}
function number(i,min=0){if(!i.value||!Number.isFinite(Number(i.value))||Number(i.value)<min)throw Error('Confira os valores informados');return Number(i.value)}
async function show(v){view=v;timers=[];const c=$('content');c.replaceChildren();if(v==='production')await production(c);else if(role==='admin'){if(v==='users')await accounts(c);if(v==='productivity')await productivity(c);if(v==='monthly')await monthly(c);if(v==='economic')await economic(c);if(v==='employees')await employees(c);if(v==='records')await recordPage(c);if(v==='vacations')await vacations(c);if(v==='events')await employeeEvents(c,{api,certificate,el,button,field,select,run,openVacations:()=>show('vacations')});if(v==='services')await services(c);if(v==='cost')await cost(c)}}
async function accounts(c){
 if(role!=='admin')throw Error('Acesso negado');
 el('h2','Gestão de usuários',c);
 const rows=await api('rpc/patriarca_accounts','POST',{});
 const form=el('form',null,el('article',null,c));
 el('h3','Criar acesso',form);
 const name=field(form,'Nome'),email=field(form,'E-mail','email'),pwd=field(form,'Senha inicial (mínimo de 12 caracteres)','password');
 name.maxLength=100;pwd.minLength=12;pwd.autocomplete='new-password';email.autocomplete='off';
 const profile=select(form,'Perfil',[{id:'gestor',name:'Gestor de produção'},{id:'admin',name:'Administrador'}]);
 const note=el('p','',form);
 profile.onchange=()=>{note.textContent=profile.value==='admin'?'Acesso completo, inclusive salários, atestados e gestão de usuários.':'Acesso à produção. Pode iniciar, pausar, retomar e finalizar atividades.'};
 profile.onchange();
 el('small','Confira o e-mail. A conta já nasce ativa e não envia convite. Entregue a senha de forma privada.',form);
 const feedback=el('p','',form);feedback.setAttribute('role','alert');
 const create=el('button','Criar usuário',form);create.type='submit';
 form.onsubmit=event=>{
   event.preventDefault();
   run(async()=>{
     const address=email.value.trim().toLowerCase(),label=name.value.trim(),kind=profile.value;
     feedback.textContent='';
     if(!label||!address||pwd.value.length<12){feedback.textContent='Confira o nome, e-mail e a senha.';return}
     if(!confirm('Criar acesso '+(kind==='admin'?'de administrador com acesso completo':'de gestor de produção')+' para '+label+' ('+address+')?'))return;
     create.disabled=true;
     try{
       await request('/functions/v1/patriarca-create-user','POST',{name:label,email:address,password:pwd.value,role:kind},await accessToken());
       pwd.value='';
       await saved('Conta criada para '+address+'.');
     }catch(e){feedback.style.color='#a33324';feedback.textContent=e.message;message(e.message)}
     finally{create.disabled=false}
   });
 };
 el('h3','Contas cadastradas',c);
 for(const row of rows){
   const box=el('article',null,c);
   el('strong',(row.display_name||row.email)+(row.own_account?' · Sua conta':''),box);
   if(row.display_name)el('p',row.email,box);
   el('p',(row.profile==='admin'?'Administrador':'Gestor de produção')+' · '+(row.active?'Ativo':'Bloqueado'),box);
   if(!row.own_account)localAction(box,row.active?'Bloquear acesso':'Reativar acesso',async()=>{
     if(!confirm((row.active?'Bloquear':'Reativar')+' o acesso de '+row.email+'?'))return;
     await api('rpc/patriarca_access','POST',{p_user:row.id,p_active:!row.active});
     await saved(row.active?'Acesso bloqueado.':'Acesso reativado.');
   });
 }
}
function simulatedProduction(employees,services){
 const sessions=[];
 let counter=0;
 return async (path,method='GET',args)=>{
   const table=path.split('?')[0];
   if(method==='GET'){
     if(table==='employees')return employees;
     if(table==='services')return services;
     if(table==='production_sessions')return sessions;
   }
   if(path!=='rpc/press_timer'||method!=='POST')throw Error('Operação indisponível na simulação.');
   const now=new Date().toISOString(),action=args.p_action;
   const s=action==='start'?{id:++counter,employee_id:args.p_employee,service_id:args.p_service,production_intervals:[]}:sessions.find(s=>s.id===args.p_session);
   if(!s)throw Error('Simulação encerrada.');
   if(action==='finish'){sessions.splice(sessions.indexOf(s),1);message('Simulação finalizada. Nenhuma peça registrada.');return}
   if(action==='pause'){s.production_intervals.at(-1).ended_at=now;s.status='paused';return}
   const count=args.p_presses??s.press_count??1;
   const others=sessions.filter(x=>x!==s&&x.employee_id===s.employee_id);
   if(others.some(x=>x.service_id===s.service_id))throw Error('Serviço já aberto. Ajuste as prensas ou retome a atividade.');
   const active=others.filter(x=>x.status==='running');
   const press=id=>services.find(v=>v.id===id)?.uses_press;
   if(active.length&&(!press(s.service_id)||active.some(x=>!press(x.service_id))))throw Error('Pause o outro serviço.');
   if(count<1||count+active.reduce((n,x)=>n+x.press_count,0)>3)throw Error('Limite de três prensas simultâneas por funcionário.');
   if(action==='presses')s.production_intervals.at(-1).ended_at=now;
   s.status='running';s.press_count=count;
   s.production_intervals.push({started_at:now,press_count:count});
   if(action==='start')sessions.push(s);
 };
}
async function previewManager(){
 if(role!=='admin')throw Error('Acesso negado');
 const [people,services]=await Promise.all([api('employees?select=id,name&active=eq.true&order=name'),api('services?select=id,name,uses_press&active=eq.true&order=name')]);
 const simulate=simulatedProduction(people,services);
 view='preview';timers=[];
 const area=$('content'),nav=$('nav');area.replaceChildren();nav.replaceChildren();
 $('profile').textContent='Simulação do gestor · Nenhum lançamento será salvo.';
 button(nav,'Voltar ao administrador',enter);
 const phone=el('div',null,area);phone.style.cssText='max-width:390px;margin:auto;overflow-wrap:anywhere';
 el('strong','Gestor de produção',phone);
 const panel=el('div',null,phone);
 await production(panel,simulate);
}
async function production(c,simulate=null){
 const source=simulate||api;
 const reload=async()=>{
   if(!simulate)return show('production');
   timers=[];c.replaceChildren();await production(c,simulate);
 };
 el('h2','Produção',c);
 const [emps,svcs,ss]=await Promise.all([
   source('employees?select=id,name,active&active=eq.true&order=name'),
   source('services?select=id,name,active,uses_press&active=eq.true&order=name'),
   source('production_sessions?select=id,employee_id,service_id,status,press_count,production_intervals(started_at,ended_at,press_count)&status=in.(running,paused)&order=started_at')
 ]);
 const a=el('article',null,c);
 const emp=select(a,'Funcionário',emps),svc=select(a,'Serviço',svcs);
 const choices=[1,2,3].map(n=>({id:String(n),name:n+' prensa'+(n===1?'':'s')}));
 const count=select(a,'Prensas neste serviço',choices);count.value='1';
 const press=()=>svcs.find(v=>v.id===svc.value)?.uses_press;
 const update=()=>{count.parentElement.hidden=!press();count.value='1'};
 svc.onchange=update;update();
 const start=button(a,'Iniciar atividade',async()=>{
   await source('rpc/press_timer','POST',{p_action:'start',p_employee:emp.value,p_service:svc.value,p_presses:press()?Number(count.value):1});
   await reload();
 });
 start.disabled=!emps.length||!svcs.length;
 button(c,'Atualizar atividades',reload);
 for(const s of ss){
   const box=el('article',null,c),service=svcs.find(x=>x.id===s.service_id);
   const title=(emps.find(x=>x.id===s.employee_id)?.name||'Funcionário inativo')+' — '+(service?.name||'Serviço inativo');
   el('h3',title,box);
   const running=s.status==='running',n=Number(s.press_count);
   el('small',running?'Em produção':'Pausado',box);
   const clock=el('div','',box);clock.className='timer';
   timers.push({clock,intervals:s.production_intervals||[]});
   const act=async(action,extra={})=>{
     await source('rpc/press_timer','POST',{p_action:action,p_session:s.id,...extra});await reload();
   };
   let resume;
   if(service?.uses_press){
     if(running){
       el('strong',n===1?'1 prensa em operação':n+' prensas em operação',box);
       const actions=el('div',null,box);
       const adjust=delta=>async()=>{
         const next=n+delta;
         if(confirm(title+' · Passar de '+n+' para '+next+' prensa(s) a partir de agora? O cronômetro continua.'))await act('presses',{p_presses:next,p_expected:n});
       };
       if(n>1)button(actions,'Desligar 1 prensa',adjust(-1));
       if(n<3)button(actions,'Adicionar 1 prensa',adjust(1));
     }else{
       resume=select(box,'Prensas ao retomar',choices);resume.value=String(n);
     }
     el('p','Informe a produção total de todas as prensas só ao encerrar o serviço.',box);
   }
   button(box,running?'Pausar':'Retomar',()=>act(running?'pause':'resume',resume?{p_presses:Number(resume.value)}:{}));
   const qty=field(box,service?.uses_press?'Total produzido neste serviço':'Quantidade produzida','number','','1');
   qty.inputMode='numeric';qty.min='0';
   button(box,'Finalizar',async()=>{
     const q=number(qty);if(!Number.isInteger(q))throw Error('Informe quantidade inteira');
     if(confirm((simulate?'Finalizar simulação de ':'Finalizar ')+title+' com '+q+' peças no total?'))await act('finish',{p_quantity:q});
   });
 }
 tick();
}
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
  let q='production_sessions?select=id,employee_id,service_id,started_at,finished_at,quantity,labor_seconds,production_results(machine_seconds,target_per_hour,hourly_cost,bonus_positive,bonus_negative,effective_seconds,target_quantity,bonus_amount)&status=eq.finished&cancelled_at=is.null&order=finished_at.desc,id.desc';
  if(emp.value)q+='&employee_id=eq.'+encodeURIComponent(emp.value);
  if(svc.value)q+='&service_id=eq.'+encodeURIComponent(svc.value);
  if(from.value)q+='&finished_at=gte.'+encodeURIComponent(from.value+'T00:00:00-03:00');
  if(to.value){const end=new Date(to.value+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);q+='&finished_at=lt.'+encodeURIComponent(end.toISOString().slice(0,10)+'T00:00:00-03:00')}
  const rows=[];for(let offset=0;;offset+=100){const batch=await api(q+'&limit=100&offset='+offset);rows.push(...batch);if(batch.length<100)break}
  out.replaceChildren();el('p',rows.length+' atividade(s) finalizada(s) — período pela data de finalização (Brasília)',out);
  const groups=new Map(),byEmployee=new Map(),byService=new Map();
  const fresh=()=>({n:0,seconds:0,qty:0,target:0,eligibleQty:0,weighted:0,eligibleSeconds:0,services:new Set(),cost:0,pos:0,neg:0});
  const total=fresh();let missing=0;
  function add(a,s,r){const h=Number(s.labor_seconds??r.effective_seconds)/3600,t=Number(r.target_quantity),qty=Number(s.quantity),bonus=Math.round(Number(r.bonus_amount)*100);a.n++;a.seconds+=h*3600;a.qty+=qty;a.target+=t;a.services.add(s.service_id);if(Number(r.target_per_hour)>0&&t>0){a.eligibleQty+=qty;a.weighted+=qty/t*Number(r.machine_seconds??r.effective_seconds);a.eligibleSeconds+=Number(r.machine_seconds??r.effective_seconds);}a.cost+=h*Number(r.hourly_cost);a.pos+=Math.max(0,bonus);a.neg+=Math.min(0,bonus)}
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
   const h=Number(s.labor_seconds??r.effective_seconds)/3600,qty=Number(s.quantity),target=Number(r.target_quantity),cost=h*Number(r.hourly_cost),diff=qty-target;
   const edit=el('details',null,b);el('summary','Corrigir ou cancelar atividade',edit);
   const newQty=field(edit,'Quantidade correta','number',String(s.quantity),'1');newQty.min='0';
   const reason=field(edit,'Justificativa');
   async function adjust(action){const why=reason.value.trim();if(!why)throw Error('Informe a justificativa');const n=Number(newQty.value);if(action==='correct'&&(!newQty.value||!Number.isInteger(n)||n<0))throw Error('Informe uma quantidade inteira');if(!confirm(action==='cancel'?'Cancelar esta atividade?':'Confirmar correção?'))return;await api('rpc/adjust_production','POST',{p_session:s.id,p_action:action,p_quantity:action==='correct'?n:null,p_reason:why});notice.textContent=action==='cancel'?'Atividade cancelada com sucesso.':'Correção salva: '+s.quantity+' → '+n+' peças.';await load();audit.open=true;await auditLoad();notice.scrollIntoView({block:'center',behavior:'smooth'})}
   const saveBtn=button(edit,'Salvar correção',()=>adjust('correct'));saveBtn.style.background='#17643b';saveBtn.style.color='#fff';
   const cancelBtn=button(edit,'Cancelar atividade',()=>adjust('cancel'));cancelBtn.style.background='#b42318';cancelBtn.style.color='#fff';
   const seconds=Math.floor(Number(r.effective_seconds));
   const duration=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':');
   for(const [label,value] of [['Tempo efetivo',duration],['Mão de obra rateada',fmt(h,4)+' h'],['Horas para a meta',fmt((r.machine_seconds??r.effective_seconds)/3600,4)+' h'],['Meta por hora',fmt(r.target_per_hour)],['Meta proporcional',fmt(target,0)],['Produzido',fmt(qty,0)],['Diferença de peças',fmt(diff,0)],['Produtividade',target>0?fmt(qty/target*100)+'%':'—'],['Custo por hora',money(r.hourly_cost,4)],['Custo da atividade',money(cost)],['Custo por peça (antes do bônus)',qty>0?money(cost/qty,4):'—'],['Bônus por peça excedente',money(r.bonus_positive,4)],['Compensação por peça faltante',money(r.bonus_negative,4)],['Saldo de bonificação',money(r.bonus_amount)]]){const p=el('p',null,b);el('strong',label+': ',p);p.append(value)}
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
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date());
const dateBR=d=>d?d.split('-').reverse().join('/'):'—';
const dayAfter=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const spanDays=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
const reais=v=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const detailsOf=r=>Array.isArray(r.employee_details)?r.employee_details[0]:r.employee_details;
const historyOf=r=>[...(r.salary_history||[])].sort((x,y)=>y.effective_on.localeCompare(x.effective_on));
const currentSalary=r=>historyOf(r).find(x=>x.effective_on<=localDay())?.salary??detailsOf(r)?.salary;
const peopleQuery='employees?select=id,name,active,employee_details(vacation_control_from,admitted_on,terminated_on,salary),salary_history(effective_on,salary)&order=name,id';
async function allPages(query){
 const rows=[];
 for(let offset=0;;offset+=100){
   const page=await api(query+'&offset='+offset+'&limit=100');
   rows.push(...page);
   if(page.length<100)return rows;
 }
}
function compactStyles(c){
 const style=el('style',null,c);
 style.textContent=`
 .directory>details{border-bottom:1px solid #dee8e2}
 .directory summary{cursor:pointer;min-height:46px;padding:11px 4px;font-weight:600;overflow-wrap:anywhere}
 .directory summary span{float:right;margin-left:8px;font-weight:500;color:#275e48}
 .directory details[open]>summary{background:#eaf4ef}
 .directory input,.directory select{padding:8px}
 .directory article{padding:10px;margin:4px 0 10px}
 .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:0 12px}
 .directory button{margin:3px;padding:9px 12px}
 .directory [hidden]{display:none!important}
 .directory p{margin:8px 0}
 .directory .note{font-weight:600;overflow-wrap:anywhere}
 @media print{body.print-record header,body.print-record main>*:not(#app),body.print-record #app>*:not(#content),body.print-record #content>*:not(.record),body.print-record .record button{display:none!important}
 body.print-record #app,body.print-record .record{padding:0;margin:0;border:0}body.print-record .record p{break-inside:avoid}}
 `;
}
function localAction(box,title,fn){
 const msg=el('p','',box);msg.className='note';msg.setAttribute('role','status');
 const b=button(box,title,async()=>{
   msg.textContent='';
   try{await fn()}catch(e){msg.style.color='#a33324';msg.textContent=e.message}
 });
 return b;
}
function directory(c,rows,type,caption,create,edit){
 compactStyles(c);
 const list=el('div',null,c);list.className='directory';
 const search=field(list,'Pesquisar '+type,'search');search.required=false;
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 let opened;
 function entry(title,badge,render){
   const d=el('details',null,list),summary=el('summary',null,d);
   if(badge)el('span',badge,summary);
   summary.append(title);
   d.ontoggle=()=>{
     if(!d.open)return;
     if(opened&&opened!==d)opened.open=false;
     opened=d;
     if(!d.ready){
       const box=el('article',null,d);
       render(box);
       button(box,'Fechar',()=>{d.open=false;summary.focus()});
       d.ready=true;
     }
   };
   return d;
 }
 entry('+ Cadastrar '+type,'',create);
 const empty=el('p','Nenhum resultado.',list);
 const items=rows.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true,sensitivity:'base'})).map(r=>[normalize(r.name),entry(r.name,caption(r),b=>edit(b,r))]);
 search.oninput=()=>{
   const q=normalize(search.value);
   for(const [name,d] of items){d.hidden=!name.includes(q);if(d.hidden)d.open=false}
   empty.hidden=items.some(([,d])=>!d.hidden);
 };
 search.oninput();
}
async function saved(text){
 await show(view);
 const feedback=el('p',text);feedback.setAttribute('role','status');feedback.style.color='#146440';
 $('content').prepend(feedback);feedback.scrollIntoView({block:'nearest'});
}
function estimatedFirst(admission,start){
 let n=Number(start.slice(0,4))-Number(admission.slice(0,4));
 if(n<1)return null;
 if(anniversary(admission,n)>start)n--;
 return n>0?anniversary(admission,n-1):null;
}
function lastLeave(parent,admission){
 const block=el('details',null,parent);
 el('summary','Últimas férias gozadas (opcional)',block);
 el('small','Informe apenas o último descanso já concluído. A estimativa considera o último direito adquirido até o início das férias. Para quem nunca tirou férias, deixe em branco.',block);
 const grid=el('div',null,block);grid.className='fields';
 const first=field(grid,'Primeiro dia de férias','date'),last=field(grid,'Último dia de férias','date');
 first.required=last.required=false;first.max=last.max=localDay();
 const preview=el('p','',block);
 function refresh(){
   const a=admission.value,s=first.value,e=last.value;
   const period=a&&s&&estimatedFirst(a,s);
   const days=s&&e?spanDays(s,e):0;
   preview.textContent=!s&&!e?'':!period?'Confira a admissão e o início das férias.':!days||days<1||days>30||e>localDay()?'Confira as datas das férias já gozadas.':
     'Período aquisitivo estimado: '+dateBR(period)+' a '+dateBR(dayAfter(anniversary(a,Number(period.slice(0,4))-Number(a.slice(0,4))+1),-1))+' · '+days+' dias gozados.'+(days<30?' Saldo estimado: '+(30-days)+' dia(s).':'');
 }
 first.onchange=()=>{if(first.value&&!last.value)last.value=dayAfter(first.value,29);refresh()};
 last.oninput=admission.oninput=refresh;
 return async payload=>{
   if(!first.value&&!last.value){await api('rpc/save_employee','POST',payload);return true}
   refresh();
   if(!preview.textContent.startsWith('Período aquisitivo'))throw Error(preview.textContent);
   if(!confirm(preview.textContent+' Iniciar o controle nesse período e deixar os anteriores fora do painel?'))return false;
   await api('rpc/save_employee_with_vacation','POST',{...payload,p_start:first.value,p_end:last.value});
   return true;
 };
}
async function employees(c){
 el('h2','Funcionários',c);
 const rows=await allPages(peopleQuery);
 directory(c,rows,'funcionário',r=>r.active?'Ativo':'Inativo',a=>{
   const name=field(a,'Nome'),admission=field(a,'Admissão','date'),salary=field(a,'Salário inicial (R$)','number','','0.01');
   const saveNew=lastLeave(a,admission);
   localAction(a,'Cadastrar funcionário',async()=>{
     if(!name.value.trim()||!admission.value)throw Error('Informe nome e admissão');
     if(!await saveNew({p_id:null,p_name:name.value.trim(),p_admitted:admission.value,p_salary:number(salary),p_effective:admission.value,p_terminated:null}))return;
     await saved('Funcionário cadastrado.');
   });
 },(b,r)=>{
   const d=detailsOf(r),current=currentSalary(r);
   button(b,'Ficha funcional',()=>recordPage(c,r.id));
   const box=el('div',null,b);box.className='fields';
   const n=field(box,'Nome','text',r.name),ad=field(box,'Admissão','date',d?.admitted_on||'');
   el('p','Salário vigente em '+dateBR(localDay())+': '+(current==null?'—':reais(current)),b);
   const changes=el('div',null,b);changes.className='fields';
   const sal=field(changes,'Salário a registrar (R$)','number',current??'','0.01'),eff=field(changes,'Início da vigência','date',d?.terminated_on||localDay()),term=field(changes,'Desligamento (se houver)','date',d?.terminated_on||'');
   term.required=false;
   el('small','Para agendar um reajuste, informe o novo valor e uma data futura. O salário anterior vale até a véspera.',b);
   const saveEdited=d?.vacation_control_from?async payload=>{await api('rpc/save_employee','POST',payload);return true}:lastLeave(b,ad);
   if(d?.vacation_control_from)el('p','Controle de férias desde o período iniciado em '+dateBR(d.vacation_control_from),b);
   localAction(b,'Salvar dados',async()=>{
     if(!n.value.trim()||!ad.value||!eff.value)throw Error('Preencha os dados obrigatórios');
     const amount=number(sal),future=eff.value>localDay()&&amount!==Number(current);
     if(future&&!confirm('Agendar '+reais(amount)+' para '+dateBR(eff.value)+'?'))return;
     if(!await saveEdited({p_id:r.id,p_name:n.value.trim(),p_admitted:ad.value,p_salary:amount,p_effective:eff.value,p_terminated:term.value||null}))return;
     await saved(future?'Reajuste agendado para '+dateBR(eff.value)+'.':'Dados salvos com sucesso.');
   });
   el('h4','Histórico salarial',b);
   for(const h of historyOf(r)){
     const future=h.effective_on>localDay();
     const line=el('p',(future?'Agendado · ':'')+dateBR(h.effective_on)+' — '+reais(h.salary),b);
     if(future)localAction(b,'Cancelar agendamento de '+dateBR(h.effective_on),async()=>{
       if(!confirm('Cancelar o reajuste de '+dateBR(h.effective_on)+'?'))return;
       await api('rpc/cancel_future_salary','POST',{p_employee:r.id,p_date:h.effective_on});
       await saved('Agendamento cancelado.');
     });
   }
 });
}
async function services(c){
 el('h2','Serviços e metas',c);
 const [rows,costs]=await Promise.all([
   allPages('services?select=id,name,active,uses_press,service_rates(target_per_hour,bonus_positive,bonus_negative)&order=name,id&service_rates.effective_at=lte.'+encodeURIComponent(new Date().toISOString())+'&service_rates.order=effective_at.desc,id.desc&service_rates.limit=1'),
   api('cost_settings?select=hourly_cost')
 ]);
 const hourly=Number(costs[0]?.hourly_cost||0);
 directory(c,rows,'serviço',r=>r.service_rates?.length?Number(r.service_rates[0].target_per_hour).toLocaleString('pt-BR')+' peças/h':'Sem meta',a=>{
   const name=field(a,'Novo serviço'),type=select(a,'Tipo de serviço',[{id:'manual',name:'Normal'},{id:'press',name:'Prensa · meta por prensa'}]);
   localAction(a,'Cadastrar serviço',async()=>{
     if(!name.value.trim())throw Error('Informe o nome');
     await api('services','POST',{name:name.value.trim(),uses_press:type.value==='press'});
     await saved('Serviço cadastrado. Selecione o nome para definir a meta.');
   });
 },(b,r)=>{
   const rename=el('details',null,b);el('summary','Editar nome do serviço',rename);
   const newName=field(rename,'Nome do serviço','text',r.name);
   localAction(rename,'Salvar nome',async()=>{
     const name=newName.value.trim();if(!name)throw Error('Informe o nome');
     await api('services?id=eq.'+encodeURIComponent(r.id),'PATCH',{name});await saved('Nome atualizado.');
   });
   const mode=select(b,'Tipo de serviço',[{id:'manual',name:'Normal'},{id:'press',name:'Prensa · meta por prensa'}]);
   mode.value=r.uses_press?'press':'manual';
   const change=localAction(b,'Salvar tipo de serviço',async()=>{
     await api('services?id=eq.'+r.id,'PATCH',{uses_press:mode.value==='press'});await saved('Tipo de serviço atualizado.');
   });
   change.disabled=true;mode.onchange=()=>{change.disabled=(mode.value==='press')===!!r.uses_press};
   const rate=r.service_rates?.[0],grid=el('div',null,b);grid.className='fields';
   const target=field(grid,r.uses_press?'Meta por hora por prensa':'Meta por hora','number',rate?.target_per_hour??'','0.0001'),pos=field(grid,'Bônus por peça excedente (R$)','number',rate?.bonus_positive??'','0.0001'),neg=field(grid,'Compensação por peça faltante (R$)','number',rate?.bonus_negative??'','0.0001');const info=el('p',null,b);function calc(){const t=Number(target.value),n=Number(neg.value);const standard=t>0?hourly/t:0;info.textContent=t>0&&hourly>0?'Custo padrão por peça: R$ '+standard.toFixed(4).replace('.',',')+' | Compensação mínima em centavos: R$ '+(Math.ceil(standard*100)/100).toFixed(2).replace('.',',')+(n<standard?' — compensação abaixo do custo padrão':''):'Informe a meta e configure o custo da hora.';info.style.color=n<standard?'#dc4545':'inherit'}target.oninput=neg.oninput=calc;calc();localAction(b,'Salvar nova meta',async()=>{const t=number(target,0.0001),n=number(neg);if(!(hourly>0))throw Error('Configure o custo da hora antes de salvar');if(n*t+1e-9<hourly)throw Error('A compensação por peça faltante deve ser no mínimo igual ao custo padrão por peça.');await api('service_rates','POST',{service_id:r.id,target_per_hour:t,bonus_positive:number(pos),bonus_negative:n});await saved('Nova meta registrada.')});
 });
}
const eventNames={vacation:'Férias',absence:'Ausência',medical_certificate:'Atestado',spontaneous_bonus:'Bonificação espontânea'};
const vacationLabel=r=>r.vacation_status==='taken'?'Gozadas':'Programadas';
async function recordPage(c,selected=''){
 view='records';c.replaceChildren();compactStyles(c);
 el('h2','Ficha funcional',c);
 const people=await allPages(peopleQuery);
 const controls=el('div',null,c);controls.className='fields';
 const person=select(controls,'Funcionário',[{id:'',name:'Selecione'},...people]);
 person.value=selected;
 const start=field(controls,'De (opcional)','date'),end=field(controls,'Até (opcional)','date');
 start.required=end.required=false;
 const sheet=el('article',null,c);sheet.className='record';sheet.hidden=true;
 let revision=0;
 for(const i of [person,start,end])i.oninput=()=>{revision++;sheet.hidden=true};
 async function load(){
   const r=people.find(e=>e.id===person.value),a=start.value,z=end.value,token=++revision;
   if(!r||a&&z&&a>z)throw Error('Selecione um funcionário e confira as datas.');
   const events=await allPages('employee_events?select=*&employee_id=eq.'+r.id+'&order=start_date.desc,id.desc');
   if(revision!==token)return;
   sheet.replaceChildren();sheet.hidden=false;
   const d=detailsOf(r);
   el('h2','Chapéus Patriarca · Ficha funcional',sheet);
   el('h3',r.name+' · '+(r.active?'Ativo':'Inativo'),sheet);
   el('p','Admissão: '+dateBR(d?.admitted_on)+' · Desligamento: '+dateBR(d?.terminated_on),sheet);
   el('p','Consulta: '+(a?dateBR(a):'Admissão')+' a '+(z?dateBR(z):'Todos os registros'),sheet);
   const matches=(first,last)=>(!a||!last||last>=a)&&(!z||first<=z);
   el('h3','Histórico salarial',sheet);
   let until=d?.terminated_on,count=0;
   for(const h of historyOf(r)){
     if(matches(h.effective_on,until)){
       el('p',dateBR(h.effective_on)+(until?' a '+dateBR(until):' em diante')+' · '+reais(h.salary)+(h.effective_on>localDay()?' (agendado)':''),sheet);count++;
     }
     until=dayAfter(h.effective_on,-1);
   }
   if(!count)el('p','Sem salários no período.',sheet);
   for(const [kind,label] of Object.entries(eventNames)){
     const rows=events.filter(e=>e.kind===kind&&matches(e.start_date,e.end_date||e.start_date));
     el('h3',label+' · '+rows.length,sheet);
     let total=0;
     for(const e of rows){
       const first=e.start_date,last=e.end_date||first;
       const days=spanDays(a&&a>first?a:first,z&&z<last?z:last);
       const extra=kind==='vacation'?' · '+vacationLabel(e)+' · Aquisição desde '+dateBR(e.acquisition_start):'';
       total+=kind==='spontaneous_bonus'?Number(e.amount):days;
       const line=el('p',dateBR(first)+(e.end_date?' a '+dateBR(last):'')+extra+(e.amount!=null?' · '+reais(e.amount):'')+(e.notes?' · '+e.notes:''),sheet);
       if(e.attachment_path)button(line,'Baixar atestado',async()=>{
         const response=await certificate(e.attachment_path);
         if(!response.ok)throw Error('Falha ao baixar atestado');
         const link=el('a',null,line);link.href=window.URL.createObjectURL(await response.blob());link.download='atestado-'+first;link.click();link.remove();setTimeout(()=>window.URL.revokeObjectURL(link.href),30000);
       });
     }
     if(rows.length)el('strong',kind==='spontaneous_bonus'?'Total: '+reais(total):'Dias nos registros do período: '+total,sheet);
   }
   button(sheet,'Imprimir ficha',()=>{document.body.classList.add('print-record');try{window.print()}finally{document.body.classList.remove('print-record')}});
 }
 const consult=button(c,'Consultar ficha',load);c.insertBefore(consult,sheet);
 if(selected)await load();
}
function anniversary(date,n){
 const y=Number(date.slice(0,4))+n;
 const iso=String(y).padStart(4,'0')+date.slice(4);
 return dayAfter(iso,0)===iso?iso:y+'-02-28';
}
function vacationCycles(admission,events,today,baseline=null){
 const cycles=[];
 const first=baseline||events.map(e=>e.acquisition_start).filter(Boolean).sort()[0]||estimatedFirst(admission,today)||admission;
 const startIndex=Math.max(0,Number(first.slice(0,4))-Number(admission.slice(0,4)));
 for(let i=startIndex;i<200&&anniversary(admission,i)<=today;i++){
   const first=anniversary(admission,i),available=anniversary(admission,i+1),deadline=dayAfter(anniversary(admission,i+2),-1);
   const rows=events.filter(e=>e.acquisition_start===first);
   const days=status=>rows.filter(e=>e.vacation_status===status).reduce((sum,e)=>sum+spanDays(e.start_date,e.end_date),0);
   const taken=days('taken'),scheduled=days('scheduled'),right=rows[0]?.vacation_days??30,left=right-taken-scheduled;
   const remaining=spanDays(today,deadline)-1;
   const late=rows.some(e=>e.end_date>deadline);
   const status=taken===right?'Concluídas':remaining<0?'Vencidas':late?'Fora do prazo':scheduled&&rows.some(e=>e.vacation_status==='scheduled'&&e.end_date<today)?'Confirmar gozo':!left?'Programadas':available>today?'Em aquisição':remaining<=30?'Crítico':remaining<=60?'Urgente':remaining<=90?'Atenção':'Regular';
   cycles.push({first,available,deadline,rows,right,taken,scheduled,left,status,late});
 }
 return cycles;
}
async function vacations(c){
 compactStyles(c);el('h2','Férias',c);
 const today=localDay();
 const [people,events]=await Promise.all([
   allPages('employees?select=id,name,active,employee_details(vacation_control_from,admitted_on,terminated_on)&order=name,id'),
   allPages('employee_events?select=*&kind=eq.vacation&order=start_date,id')
 ]);
 const who=select(c,'Funcionário',[{id:'',name:'Todos os ativos'},...people.map(p=>({...p,name:p.name+(p.active?'':' (inativo)')}))]);
 const filter=select(c,'Situação',[{id:'',name:'Em aberto'},{id:'all',name:'Todas'},...['Programadas','Em aquisição','Concluídas','Confirmar gozo','Vencidas','Crítico','Urgente','Atenção','Regular','Fora do prazo'].map(name=>({id:name,name}))]);
 el('p','Previsão de 30 dias por período. Confira o direito com o responsável pela folha, inclusive faltas, afastamentos e abono. Verifique feriados, repouso semanal e aviso antes de programar.',c);
 const out=el('div',null,c);out.className='directory';
 function draw(){
   out.replaceChildren();
   const list=[];
   for(const p of people.filter(p=>who.value?p.id===who.value:p.active)){
     const d=detailsOf(p);
     if(!d?.admitted_on){el('p',p.name+' · Complete a admissão no cadastro.',out);continue}
     const records=events.filter(e=>e.employee_id===p.id);
     if(records.some(e=>!e.acquisition_start)){el('p',p.name+' · Há férias sem vínculo. Revise antes de programar.',out);continue}
     const previous=records.filter(e=>e.vacation_status==='taken').sort((a,b)=>b.end_date.localeCompare(a.end_date))[0];
     if(previous)el('p',p.name+' · Últimas férias gozadas: '+dateBR(previous.start_date)+' a '+dateBR(previous.end_date),out);
     else if(!records.length&&estimatedFirst(d.admitted_on,d.terminated_on||today))el('small',p.name+' · Sem histórico inicial. Exibindo o último período adquirido e o atual. Informe as últimas férias em Funcionários.',out);
     for(const v of vacationCycles(d.admitted_on,records,d.terminated_on||today,d.vacation_control_from)){
       if(filter.value==='all'||(filter.value?filter.value===v.status:v.status!=='Concluídas'))list.push({p,v});
     }
   }
   if(!list.length)el('p','Nenhum período para este filtro.',out);
   for(const {p,v} of list.sort((a,b)=>a.v.deadline.localeCompare(b.v.deadline))){
     const box=el('details',null,out),summary=el('summary',null,box);
     const badge=el('span',v.status,summary);
     badge.style.color=['Vencidas','Crítico','Fora do prazo'].includes(v.status)?'#a32a21':['Atenção','Urgente','Confirmar gozo'].includes(v.status)?'#995000':'#22634b';
     summary.append(p.name+' · '+(v.available>today?'Direito previsto em '+dateBR(v.available):v.left+' dia(s) a programar · Prazo '+dateBR(v.deadline)));
     const body=el('article',null,box);
     el('p','Aquisição: '+dateBR(v.first)+' a '+dateBR(dayAfter(v.available,-1)),body);
     el('p','Gozo: '+dateBR(v.available)+' a '+dateBR(v.deadline),body);
     el('strong','Dias de gozo: '+v.right+' · Gozados: '+v.taken+' · Programados: '+v.scheduled+' · Restantes: '+v.left,body);
     for(const e of v.rows){
       el('p',vacationLabel(e)+' · '+dateBR(e.start_date)+' a '+dateBR(e.end_date)+(e.notes?' · '+e.notes:''),body);
       if(e.vacation_status==='scheduled'){
         if(e.end_date<=today)localAction(body,'Confirmar gozo',async()=>{
           if(!confirm('Confirmar férias gozadas até '+dateBR(e.end_date)+'?'))return;
           await api('employee_events?id=eq.'+e.id,'PATCH',{vacation_status:'taken'});
           await saved('Gozo confirmado.');
         });
         const edit=el('details',null,body);el('summary','Reprogramar datas',edit);form(edit,p,v,e);
       }
     }
     if(p.active&&v.left>0)form(body,p,v);
   }
 }
 function form(body,p,v,existing){
   const grid=el('div',null,body);grid.className='fields';
   const right=field(grid,'Dias de direito para gozo','number',v.right,'1');right.disabled=!!v.rows.length;
   const start=field(grid,'Início das férias','date',existing?.start_date||'');start.min=v.available;
   const end=field(grid,'Final das férias','date',existing?.end_date||'');
   const notes=field(grid,'Observações','text',existing?.notes||'');notes.required=false;
   const info=el('p','',body);
   const max=()=>Number(right.value)-v.scheduled-v.taken+(existing?spanDays(existing.start_date,existing.end_date):0);
   function calculate(){
     if(!start.value||!end.value){info.textContent='';return}
     const n=spanDays(start.value,end.value);
     info.textContent=n+' dia(s) · Saldo após lançamento: '+(max()-n)+(end.value>v.deadline?' · Atenção: ultrapassa o prazo de gozo.':'');
   }
   start.onchange=right.onchange=()=>{
     if(start.value&&max()>0&&max()<=30)end.value=dayAfter(start.value,max()-1);
     calculate();
   };
   end.onchange=calculate;calculate();
   localAction(body,existing?'Salvar novas datas':'Programar férias',async()=>{
     if(!start.value||!end.value||start.value<v.available||end.value<start.value||spanDays(start.value,end.value)>max())throw Error('Confira datas e saldo disponível.');
     if(end.value>v.deadline&&!confirm('O período ultrapassa o prazo de gozo. Registrar mesmo assim?'))return;
     const data={employee_id:p.id,kind:'vacation',acquisition_start:v.first,vacation_days:number(right,1),start_date:start.value,end_date:end.value,vacation_status:'scheduled',notes:notes.value.trim()||null};
     const rows=await api(existing?'employee_events?id=eq.'+existing.id+'&vacation_status=eq.scheduled':'employee_events',existing?'PATCH':'POST',data,{Prefer:'return=representation'});
     if(!rows.length)throw Error('Atualize o painel antes de salvar.');
     await saved('Férias programadas para '+p.name+'.');
   });
 }
 who.onchange=filter.onchange=draw;draw();
}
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
   const q='production_sessions?select=id,employee_id,quantity,labor_seconds,production_results(machine_seconds,effective_seconds,hourly_cost,target_per_hour)'+employeeFilter+'&status=eq.finished&cancelled_at=is.null&finished_at=gte.'+first+'T00:00:00-03:00&finished_at=lt.'+end.toISOString().slice(0,10)+'T00:00:00-03:00&order=id&limit=100';

   for(let offset=0;;offset+=100){
     const rows=await api(q+'&offset='+offset);
     for(const row of rows){
       const r=Array.isArray(row.production_results)?row.production_results[0]:row.production_results;
       if(!r||!(r.target_per_hour>0)||!(r.effective_seconds>0)||r.hourly_cost==null||row.quantity==null)throw Error('Confira a meta, o tempo e o custo das atividades antes de calcular.');
       const h=Number(row.labor_seconds??r.effective_seconds)/3600;
       const g=group(row.employee_id);
       g.hours+=h;
       g.hourlyBase=(g.hourlyBase||0)+h*r.hourly_cost;
       g.standard+=(r.machine_seconds??r.effective_seconds)/3600*r.hourly_cost;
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
     ['Custo padrão por hora',hours?cash(group(id).hourlyBase/hours):'—'],
     ['Custo individual por hora',cash(rate)],
     ['Valor equivalente da produção',cash(value)],
     ['Custo das horas trabalhadas',cash(labor)],
     ['Bonificações pagas',full?cash(paid):'Fora do cálculo parcial']
   ]){const p=el('p',null,card);el('strong',key+': ',p);p.append(val)}
   el('small','O tempo simultâneo é dividido entre os serviços conforme o número de prensas. O custo individual por hora usa a referência de 168 horas mensais.',card);
 });
}
