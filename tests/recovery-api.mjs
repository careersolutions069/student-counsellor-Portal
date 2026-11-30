// Local only: Next dev server on :3000 (or SITE), local Supabase with the Mailpit test inbox on :59324.
// Walks the real email-link journey for staff password recovery with synthetic accounts.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createClient} from '@supabase/supabase-js';
const {encodeReply}=createRequire(import.meta.url)('next/dist/compiled/react-server-dom-webpack/client.node');
process.loadEnvFile('.env.local');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Local only');
const site=process.env.SITE||'http://localhost:3000',inbox='http://127.0.0.1:59324';
const sql=q=>execFileSync('docker',['exec','-i','supabase_db_careerSolutions','psql','-U','postgres','-v','ON_ERROR_STOP=1','-qAt','-c',q],{encoding:'utf8'}).trim();
const tag=randomUUID().slice(0,8);
const users={
 owner:{id:randomUUID(),email:`qa.rec.owner.${tag}@career.test`,role:'owner',branch:null,active:true},
 head:{id:randomUUID(),email:`qa.rec.head.${tag}@career.test`,role:'centre_head',branch:'10000000-0000-4000-8000-000000000001',active:true},
 caller:{id:randomUUID(),email:`qa.rec.caller.${tag}@career.test`,role:'tele_counsellor',branch:'10000000-0000-4000-8000-000000000001',active:true},
 inactive:{id:randomUUID(),email:`qa.rec.inactive.${tag}@career.test`,role:'tele_counsellor',branch:'10000000-0000-4000-8000-000000000001',active:false},
};
const oldPassword=`Old!${randomUUID()}`;
for(const u of Object.values(users)){
 sql(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
  values('00000000-0000-0000-0000-000000000000','${u.id}','authenticated','authenticated','${u.email}',extensions.crypt('${oldPassword}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at) values(gen_random_uuid(),'${u.id}','${u.id}',jsonb_build_object('sub','${u.id}','email','${u.email}'),'email',now(),now());
  insert into public.staff_profiles(id,full_name,email,role,branch_id,is_active) values('${u.id}','QA Recovery ${u.role}','${u.email}','${u.role}',${u.branch?`'${u.branch}'`:'null'},${u.active});`);
}
const profile=u=>sql(`select role||'|'||coalesce(branch_id::text,'-')||'|'||is_active from public.staff_profiles where id='${u.id}'`);
const before=Object.fromEntries(Object.entries(users).map(([k,u])=>[k,profile(u)]));
const clearLimits=()=>sql('delete from private.recovery_requests');
try{
 await fetch(`${site}/forgot-password`);await fetch(`${site}/reset-password`);
 const manifest=JSON.parse(await readFile('.next/dev/server/server-reference-manifest.json','utf8')).node;
 const action=name=>{const k=Object.entries(manifest).find(([,v])=>v.exportedName===name)?.[0];assert.ok(k,`${name} compiled`);return k;};
 async function call(name,fields,page){
  const form=new FormData();for(const [k,v] of Object.entries(fields))form.set(k,v);
  const started=performance.now();
  const r=await fetch(`${site}/${page}`,{method:'POST',headers:{'Next-Action':action(name),origin:site},body:await encodeReply([{},form])});
  assert.equal(r.status,200);const text=await r.text();
  return {text,ms:performance.now()-started};
 }
 const request=email=>call('requestPasswordReset',{email},'forgot-password');
 async function mail(email,expect=true){
  for(let i=0;i<(expect?40:12);i++){
   const r=await (await fetch(`${inbox}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
   if(r.messages?.length){const m=await (await fetch(`${inbox}/api/v1/message/${r.messages[0].ID}`)).json();return m;}
   await new Promise(res=>setTimeout(res,250));
  }
  return null;
 }
 const tokenFrom=m=>{const link=m.HTML.match(/href="([^"]*reset-password#[^"]*)"/)[1].replaceAll('&amp;','&');const h=new URLSearchParams(link.split('#')[1]);assert.equal(h.get('type'),'recovery');return {link,token:h.get('token_hash')};};
 const reset=(token,password,confirm=password)=>call('resetPassword',{token_hash:token,password,confirm},'reset-password');
 const signIn=async(email,password)=>{const c=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false}});return c.auth.signInWithPassword({email,password});};
 const results={};

 // All three roles, including an Owner who cannot sign in.
 for(const key of ['owner','head','caller']){
  clearLimits();const u=users[key];
  const old=await signIn(u.email,oldPassword);assert.ok(!old.error,'old password works before reset');
  const sent=await request(u.email);assert.match(sent.text,/If this email belongs to an active staff account/);
  const m=await mail(u.email);assert.ok(m,`${key}: email arrived`);
  assert.match(m.Subject,/Reset your staff password/);
  const {link,token}=tokenFrom(m);assert.ok(link.startsWith('http://127.0.0.1:3000/reset-password#'),'link goes to the approved site URL with the token after #');
  assert.match((await reset(token,'short')).text,/at least 8 characters/);
  assert.match((await reset(token,'LongEnough1','Different1')).text,/don’t match/);
  const newPassword=`New!${randomUUID().slice(0,12)}`;
  const done=(await reset(token,newPassword)).text;
  assert.match(done,/"done":true/,`${key}: reset succeeds`);
  assert.match(done,/"signedOut":"everywhere"/,`${key}: page reports the confirmed sign-out of every device`);
  assert.ok((await signIn(u.email,newPassword)).data.session,`${key}: new password works`);
  assert.ok((await signIn(u.email,oldPassword)).error,`${key}: old password rejected`);
  const refreshed=await createClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false}}).auth.refreshSession({refresh_token:old.data.session.refresh_token});
  assert.ok(refreshed.error,`${key}: earlier sessions ended`);
  assert.match((await reset(token,`Again!${randomUUID().slice(0,8)}`)).text,/expired or has already been used/,`${key}: reused link rejected`);
  assert.equal(profile(u),before[key],`${key}: role, branch and active state unchanged`);
  results[key]='reset ok, reuse rejected, sessions ended, profile unchanged';
 }

 // Expired link.
 clearLimits();
 await request(users.caller.email);const late=await mail(users.caller.email);
 sql(`update auth.users set recovery_sent_at=now()-interval '2 hours' where id='${users.caller.id}'`);
 assert.match((await reset(tokenFrom(late).token,`Late!${randomUUID().slice(0,8)}`)).text,/expired or has already been used/);
 results.expired='expired link rejected';

 // Same public answer for known, unknown and inactive; no email for unknown or inactive.
 clearLimits();
 const known=await request(users.head.email),unknown=await request(`nobody.${tag}@career.test`),inactive=await request(users.inactive.email);
 const answer=t=>t.text.match(/"success":"([^"]+)"/)?.[1];
 assert.equal(answer(unknown),answer(known));assert.equal(answer(inactive),answer(known));
 assert.equal(await mail(`nobody.${tag}@career.test`,false),null,'unknown address gets no email');
 assert.equal(await mail(users.inactive.email,false),null,'inactive account gets no email');
 assert.equal(profile(users.inactive),before.inactive,'inactive account stays inactive');
 results.enumeration=`same message; response times known ${Math.round(known.ms)} ms, unknown ${Math.round(unknown.ms)} ms, inactive ${Math.round(inactive.ms)} ms`;

 // Rate limit: a fourth request for the same address within 15 minutes sends nothing.
 clearLimits();
 await fetch(`${inbox}/api/v1/messages`,{method:'DELETE'});
 for(let i=0;i<4;i++)assert.match((await request(users.owner.email)).text,/If this email belongs/);
 await new Promise(r=>setTimeout(r,4000));
 const sentCount=(await (await fetch(`${inbox}/api/v1/search?query=${encodeURIComponent(`to:"${users.owner.email}"`)}`)).json()).messages.length;
 assert.ok(sentCount<=3,`rate limit holds (${sentCount} emails for 4 requests)`);
 results.rateLimit=`${sentCount} emails sent for 4 rapid requests`;

 console.log(JSON.stringify(results,null,1));
 console.log('recovery API: ok');
}finally{
 const ids=Object.values(users).map(u=>`'${u.id}'`).join(',');
 sql(`delete from private.recovery_requests;delete from public.audit_logs where actor_id in (${ids}) or entity_id in (${ids});delete from public.staff_profiles where id in (${ids});delete from auth.users where id in (${ids});`);
}
