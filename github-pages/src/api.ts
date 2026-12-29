import {createClient} from '@supabase/supabase-js';
import {availability,topics,type Profile,type Connection} from './shared';
declare global { interface Window { LDEX_CONFIG?: {url:string;key:string} } }
const config=window.LDEX_CONFIG;
const configured=!!(config?.url&&config?.key);
const supabase=configured?createClient(config!.url,config!.key,{auth:{storageKey:'ld-exchange-session-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
const client=()=>{if(!supabase)throw Error('Community database is not configured.');return supabase};
function error(e:any){if(e)throw Error(e.code==='23505'?'A connection request already exists.':e.message||'Unable to complete this request.')}
const email=(username:string)=>username.trim().toLowerCase()+'@ld-exchange.example.com';
export async function register(username:string,password:string,code:string){
 if(!configured)throw Error('Community database is not configured.');
 const normalized=username.trim().toLowerCase();
 if(!/^[a-z0-9_][a-z0-9_.-]{2,29}$/.test(normalized))throw Error('Use 3–30 letters, numbers, underscores, dots or hyphens.');
 if(password.length<10||password.length>72)throw Error('Use a password of 10–72 characters.');
 const res=await fetch(config!.url+'/functions/v1/ld-register',{method:'POST',headers:{'Content-Type':'application/json',apikey:config!.key},body:JSON.stringify({username:normalized,password,code:code.trim()})});
 const d=await res.json();if(!res.ok)throw Error(d.error||'Unable to create account.');
 await signIn(normalized,password);
}
export async function signIn(username:string,password:string){
 const r=await client().auth.signInWithPassword({email:email(username),password});if(r.error)throw Error('Sign-in failed. Check your username and password.');
 const membership=await client().from('ld_members').select('username').eq('user_id',r.data.user.id).maybeSingle();
 if(membership.error||!membership.data){await client().auth.signOut();throw Error('This account is not a community member.');}
}
export async function signOut(){await client().auth.signOut()}
function member(p:any,user:string):Profile{return {id:p.id,name:p.name,role:p.role,location:p.location,offers:p.offers,needs:p.needs,offerNote:p.offer_note,needNote:p.need_note,availability:p.availability,linkedin:p.linkedin,updated:new Date(p.updated).getTime(),mine:p.id===user}}
function connection(c:any):Connection{return {id:c.id,from:c.from_id,to:c.to_id,message:c.message,reply:c.reply,status:c.status,created:new Date(c.created).getTime()}}
export async function loadCommunity(){
 if(!supabase)return {authenticated:false,profiles:[],connections:[],displayName:''};
 const s=await supabase.auth.getSession();if(!s.data.session)return {authenticated:false,profiles:[],connections:[],displayName:''};
 const uid=s.data.session.user.id;
 const membership=await supabase.from('ld_members').select('username').eq('user_id',uid).maybeSingle();
 error(membership.error);
 if(!membership.data){await signOut();return {authenticated:false,profiles:[],connections:[],displayName:''}}
 // Page results to support communities larger than the default 1,000-row cap.
 const all:any[]=[];
 for(let start=0;start<3000;start+=500){
  const r=await supabase.from('ld_profiles').select('id,name,role,location,offers,needs,offer_note,need_note,availability,linkedin,updated').order('id').range(start,start+499);
  error(r.error);all.push(...(r.data||[]));if((r.data||[]).length<500)break;
 }
 const r=await supabase.from('ld_connections').select('id,from_id,to_id,message,reply,status,created').order('created',{ascending:false}).limit(1000);
 error(r.error);return {authenticated:true,profiles:all.map(p=>member(p,uid)),connections:(r.data||[]).map(connection),displayName:''};
}
export async function saveCommunity(body:any){
 const c=client();const session=await c.auth.getSession();const uid=session.data.session?.user.id;
 if(!uid)throw Error('Please sign in first.');
 if(body.action==='profile'){
  const p=body.profile as Profile;
  if(body.consent!==true||!p.name.trim()||!p.role.trim()||(!p.offers.length&&!p.needs.length))throw Error('Complete the required fields and consent.');
  let linkedin=p.linkedin.trim();if(linkedin){const u=new URL(linkedin);if(u.protocol!=='https:'||!['linkedin.com','www.linkedin.com'].includes(u.hostname)||!/^\/in\/[a-zA-Z0-9_%.\-]+\/?$/.test(u.pathname))throw Error('Enter a valid LinkedIn profile link.');linkedin=u.origin+u.pathname}
  const r=await c.from('ld_profiles').upsert({id:uid,name:p.name.trim(),role:p.role.trim(),location:p.location.trim(),offers:p.offers.filter(v=>topics.includes(v)),needs:p.needs.filter(v=>topics.includes(v)),offer_note:p.offerNote.trim(),need_note:p.needNote.trim(),availability:availability.includes(p.availability)?p.availability:availability[0],linkedin,consent:true});error(r.error);return;
 }
 if(body.action==='connect'){const r=await c.from('ld_connections').insert({from_id:uid,to_id:body.to,message:String(body.message||'').trim()});error(r.error);return}
 if(body.action==='respond'){const r=await c.from('ld_connections').update({status:body.status,reply:String(body.reply||'').trim()}).eq('id',body.id).eq('to_id',uid).eq('status','pending').select('id');error(r.error);if(!r.data?.length)throw Error('This request is no longer available.');return}
 if(body.action==='delete'){const r=await c.from('ld_profiles').delete().eq('id',uid);error(r.error);return}
 throw Error('Unknown action.');
}
