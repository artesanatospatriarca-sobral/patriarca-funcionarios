import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
let handler,role='gestor',writes=0;
const deno={env:{get:k=>k},serve:f=>handler=f};
async function mock(url,init){
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'actor'});
 if(url.includes('/rest/'))return Response.json([{role}]);
 assert(url.endsWith('/auth/v1/admin/users'));writes++;
 const data=JSON.parse(init.body);assert.equal(data.app_metadata.patriarca_account.created_by,'actor');return Response.json({});
}
new Function('Deno','fetch',stripTypeScriptTypes(fs.readFileSync('supabase/functions/patriarca-create-user/index.ts','utf8')))(deno,mock);
const post=(token,kind='gestor')=>handler(new Request('https://example.org',{method:'POST',headers:{Authorization:token},body:JSON.stringify({name:'Example',email:'test@example.org',role:kind,password:'mock-test-only-2026'})}));
assert.equal((await post('')).status,401);
assert.equal((await post('Bearer mock')).status,403);
role='admin';assert.equal((await post('Bearer mock','bad')).status,400);assert.equal(writes,0);
assert.equal((await post('Bearer mock')).status,201);assert.equal(writes,1);
console.log('OK autorização');