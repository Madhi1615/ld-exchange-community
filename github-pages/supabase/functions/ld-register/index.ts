import {createClient} from 'npm:@supabase/supabase-js@2.93.3';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply({error:'Method not allowed.'},405);
 try{
  const raw=await req.text();
  if(raw.length>2048)return reply({error:'Invalid request.'},400);
  const body=JSON.parse(raw);
  const username=String(body.username||'').trim().toLowerCase();
  const password=String(body.password||'');
  const code=String(body.code||'').trim();
  if(!/^[a-z0-9_][a-z0-9_.-]{2,29}$/.test(username)||password.length<10||password.length>72||code.length<12||code.length>64)return reply({error:'Enter a valid username, password and invitation code.'},400);
  // All privileged credentials remain in the Edge runtime.
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default;
  if(!key)return reply({error:'Registration is unavailable.'},503);
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const allowed=await admin.rpc('ld_check_invite',{code});
  if(allowed.error||allowed.data!==true)return reply({error:'Invalid community invitation code.'},403);
  const email=username+'@ld-exchange.example.com';
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(created.error||!created.data.user)return reply({error:'Could not create this account. Choose a different username or sign in.'},409);
  const id=created.data.user.id;
  const membership=await admin.from('ld_members').insert({user_id:id,username});
  if(membership.error){await admin.auth.admin.deleteUser(id);return reply({error:'Could not create this account.'},500);}
  return reply({ok:true});
 }catch{return reply({error:'Could not complete registration.'},400)}
});
