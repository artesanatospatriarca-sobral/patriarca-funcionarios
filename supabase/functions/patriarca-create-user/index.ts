const headers = {
  'Access-Control-Allow-Origin':'https://patriarca-funcionarios.artesanatospatriarca.workers.dev',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store'
};
function reply(status:number,message:string){
  return Response.json({message},{status,headers});
}
Deno.serve(async (req: Request)=>{
  if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
  if(req.method!=='POST')return reply(405,'Método inválido.');
  const token=req.headers.get('Authorization')||'';
  if(!/^Bearer [^ ]+$/i.test(token))return reply(401,'Entre novamente.');
  const base=Deno.env.get('SUPABASE_URL')!;
  const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
  try{
    const authHeaders={Authorization:token,apikey:anon};
    const auth=await fetch(base+'/auth/v1/user',{headers:authHeaders});
    if(!auth.ok)return reply(401,'Sessão inválida. Entre novamente.');
    const user=await auth.json();
    const check=await fetch(base+'/rest/v1/app_users?select=role&id=eq.'+encodeURIComponent(user.id),{headers:authHeaders});
    if(!check.ok||(await check.json())[0]?.role!=='admin')return reply(403,'Somente administradores podem criar contas.');
    const {name,email,password,role}=await req.json();
    if(typeof name!=='string'||!name.trim()||name.length>100||typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72||!['gestor','admin'].includes(role))return reply(400,'Confira o nome, e-mail, perfil e senha (mínimo de 12 caracteres e máximo de 72 bytes).');
    const result=await fetch(base+'/auth/v1/admin/users',{
      method:'POST',headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify({email,password,email_confirm:true,app_metadata:{patriarca_account:{name:name.trim(),role,created_by:user.id}}})
    });
    if(!result.ok){
      const error=await result.json().catch(()=>({}));
      return reply(400,error.code==='email_exists'||error.error_code==='email_exists'?'Esse e-mail já está cadastrado.':'Não foi possível cadastrar. Confira se o e-mail já existe e se a senha atende aos requisitos.');
    }
    return reply(201,'Usuário cadastrado.');
  }catch{return reply(500,'Confira a lista de contas antes de tentar novamente.')}
});
