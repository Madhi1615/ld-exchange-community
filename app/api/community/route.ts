import { NextResponse } from 'next/server';
import { getChatGPTUser } from '../../chatgpt-auth';
import { env } from 'cloudflare:workers';
import { topics, availability } from '../../shared';
export const dynamic = 'force-dynamic';
const json = (body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const str=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
const tags=(v:unknown)=>Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string' && topics.includes(x)))].slice(0,6):[];
const parse=(s:unknown)=>{try{return JSON.parse(String(s))}catch{return []}};
function publicProfile(p:any, me:string){return {id:p.id,name:p.name,role:p.role,location:p.location,offers:parse(p.offers),needs:parse(p.needs),offerNote:p.offer_note,needNote:p.need_note,availability:p.availability,linkedin:p.linkedin,updated:p.updated,mine:p.owner===me};}
function publicConnection(c:any){return {id:c.id,from:c.from_id,to:c.to_id,message:c.message,reply:c.reply,status:c.status,created:c.created};}
export async function GET(){
 try{
  const user=await getChatGPTUser();
  if(!user)return json({authenticated:false,profiles:[],connections:[]});
  const db=env.DB;
  if(!db)return json({error:'Community database unavailable.'},503);
  const rows=await db.prepare('SELECT * FROM profiles ORDER BY updated DESC LIMIT 2000').all();
  const me=await db.prepare('SELECT * FROM profiles WHERE owner = ?').bind(user.userId).first();
  const history=me?await db.prepare('SELECT * FROM connections WHERE from_id = ? OR to_id = ? ORDER BY created DESC LIMIT 300').bind(me.id,me.id).all():{results:[]};
  const profiles=rows.results.map(r=>publicProfile(r,user.userId));
  if(me&&!profiles.some(p=>p.mine)) profiles.unshift(publicProfile(me,user.userId));
  return json({authenticated:true,displayName:user.fullName||'',profiles,connections:history.results.map(publicConnection)});
 } catch(e){console.error(e);return json({error:'Unable to load the community. Please try again.'},500);}
}
export async function POST(request:Request){
 try{
  const user=await getChatGPTUser();
  if(!user)return json({error:'Please sign in first.'},401);
  if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Invalid request.'},415);
  if(Number(request.headers.get('content-length')||0)>20000)return json({error:'Request too large.'},413);
  const body=await request.json() as any;
  const db=env.DB;
  if(!db)return json({error:'Community database unavailable.'},503);
  const me=await db.prepare('SELECT * FROM profiles WHERE owner = ?').bind(user.userId).first();
  if(body.action==='profile'){
   const p=body.profile||{}, name=str(p.name,100),role=str(p.role,120),location=str(p.location,100),offers=tags(p.offers),needs=tags(p.needs),offerNote=str(p.offerNote,500),needNote=str(p.needNote,500),av=availability.includes(p.availability)?p.availability:availability[0];
   let linkedin=str(p.linkedin,250);
   if(linkedin){try{const u=new URL(linkedin);if(u.protocol!=='https:'|| !['linkedin.com','www.linkedin.com'].includes(u.hostname)||!u.pathname.startsWith('/in/'))throw Error();linkedin=u.origin+u.pathname;}catch{return json({error:'Enter a valid LinkedIn profile URL (https://www.linkedin.com/in/…).'},400);}}
   if(body.consent!==true||!name||!role||(!offers.length&&!needs.length))return json({error:'Add your name, role and at least one help topic, and confirm sharing.'},400);
   await db.prepare('INSERT INTO profiles (id,owner,name,role,location,offers,needs,offer_note,need_note,availability,linkedin,updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET name=excluded.name,role=excluded.role,location=excluded.location,offers=excluded.offers,needs=excluded.needs,offer_note=excluded.offer_note,need_note=excluded.need_note,availability=excluded.availability,linkedin=excluded.linkedin,updated=excluded.updated').bind(me?.id||crypto.randomUUID(),user.userId,name,role,location,JSON.stringify(offers),JSON.stringify(needs),offerNote,needNote,av,linkedin,Date.now()).run();
   return json({ok:true});
  }
  if(!me)return json({error:'Create your profile first.'},400);
  if(body.action==='connect'){
   const to=str(body.to,100), message=str(body.message,600);
   if(!to||to===me.id||!message)return json({error:'Choose a member and add a short introduction.'},400);
   if(!await db.prepare('SELECT id FROM profiles WHERE id=?').bind(to).first())return json({error:'Member not found.'},404);
   const existing=await db.prepare('SELECT id FROM connections WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)').bind(me.id,to,to,me.id).first();
   if(existing)return json({error:'A connection request already exists.'},409);
   const count=await db.prepare('SELECT COUNT(*) AS n FROM connections WHERE from_id=? AND created>?').bind(me.id,Date.now()-86400000).first();
   if(Number(count?.n||0)>=15)return json({error:'Daily introduction limit reached. Try again tomorrow.'},429);
   await db.prepare('INSERT INTO connections (id,from_id,to_id,message,reply,status,created) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(),me.id,to,message,'','pending',Date.now()).run();
   return json({ok:true});
  }
  if(body.action==='respond'){
   const id=str(body.id,100),status=body.status,reply=str(body.reply,600);
   if(!['accepted','declined'].includes(status))return json({error:'Invalid response.'},400);
   const result=await db.prepare("UPDATE connections SET status=?,reply=? WHERE id=? AND to_id=? AND status='pending'").bind(status,reply,id,me.id).run();
   if(!result.meta.changes)return json({error:'This request is no longer available.'},404);
   return json({ok:true});
  }
  if(body.action==='delete'){
   await db.batch([db.prepare('DELETE FROM connections WHERE from_id=? OR to_id=?').bind(me.id,me.id),db.prepare('DELETE FROM profiles WHERE owner=?').bind(user.userId)]);
   return json({ok:true});
  }
  return json({error:'Unknown action.'},400);
 }catch(e){console.error(e);return json({error:'Unable to save. Please try again.'},500);}
}
