// Local only: Next dev server on :3000 (or SITE) and the seeded local database.
// Analytics "Open record" links use the internal student ID (never a phone number),
// and the destination only shows students the signed-in manager may see.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServerClient} from '@supabase/ssr';
process.loadEnvFile('.env.local');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Local only');
const site=process.env.SITE||'http://localhost:3000';
const sql=q=>execFileSync('docker',['exec','-i','supabase_db_careerSolutions','psql','-U','postgres','-v','ON_ERROR_STOP=1','-qAt','-c',q],{encoding:'utf8'}).trim();
const patna='10000000-0000-4000-8000-000000000001',bangalore='10000000-0000-4000-8000-000000000002';
const tag=randomUUID().slice(0,6);
const students={
 patna:{id:randomUUID(),name:`QA Link Patna ${tag}`,phone:'9866100001',branch:patna},
 bangalore:{id:randomUUID(),name:`QA Link Bangalore ${tag}`,phone:'9866100002',branch:bangalore},
};
async function signIn(email){
 const jar=new Map();
 const c=createServerClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:i=>i.forEach(({name,value})=>jar.set(name,value))}});
 const r=await c.auth.signInWithPassword({email,password:'CareerDemo!2026'});if(r.error)throw r.error;
 return ()=>[...jar].map(([n,v])=>`${n}=${v}`).join('; ');
}
const page=async(path,cookie)=>{const r=await fetch(site+path,{headers:{cookie},redirect:'manual'});return {status:r.status,location:r.headers.get('location'),html:r.status===200?await r.text():''};};
const recordLinks=html=>[...html.matchAll(/href="([^"]*tab=students[^"]*)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
const shows=(html,s)=>html.includes(s.name);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A record link may carry only tab, page and internal IDs, and no student phone number anywhere. */
function assertPhoneFree(href,phones){
 const u=new URL(href,site);
 for(const [k,v] of u.searchParams){
  assert.ok(['tab','page','student','branch'].includes(k),`unexpected parameter ${k} in ${href}`);
  if(k==='student'||k==='branch')assert.match(v,uuid,`${k} is an internal ID in ${href}`);
 }
 for(const phone of phones)assert.ok(!href.includes(phone),`phone ${phone.slice(0,2)}… found in ${href}`);
}
assert.equal(Number(sql(`select count(*) from public.students where student_phone in ('${students.patna.phone}','${students.bangalore.phone}')`)),0,'Fixture phones unused');
try{
 // An overdue callback in each branch puts one student in each branch's queue.
 for(const s of Object.values(students))sql(`insert into public.students(id,branch_id,full_name,student_phone,pipeline_stage,next_call_at) values('${s.id}','${s.branch}','${s.name}','${s.phone}','Contacted',now()-interval '2 hours');
  insert into public.call_logs(student_id,branch_id,logged_by,outcome) values('${s.id}','${s.branch}','20000000-0000-4000-8000-000000000001','Call Back Later');`);
 const phones=sql(`select string_agg(student_phone||coalesce(','||parent_phone,''),',') from public.students`).split(',').filter(Boolean);
 const head=await signIn('patna.head@career.test'),owner=await signIn('owner@career.test'),caller=await signIn('patna.caller@career.test');

 // Centre Head list: own branch only, linked by internal ID, no phone number in any URL.
 const headQueue=await page('/analytics/queue?kind=overdue_callbacks',head());
 assert.equal(headQueue.status,200);
 const headLinks=recordLinks(headQueue.html).filter(h=>h.includes('student='));
 assert.ok(headLinks.length>=1,'head list has record links');
 for(const h of headLinks){
  assert.match(h,/^\/branch\?tab=students&page=1&student=[0-9a-f-]{36}$/,`link uses the internal ID only: ${h}`);
  assertPhoneFree(h,phones);
 }
 assert.ok(headLinks.includes(`/branch?tab=students&page=1&student=${students.patna.id}`),'own-branch student linked by ID');
 assert.ok(!headQueue.html.includes(students.bangalore.id)&&!shows(headQueue.html,students.bangalore),'other branch student not listed');

 // Destination opens the record for the right student.
 const opened=await page(`/branch?tab=students&page=1&student=${students.patna.id}`,head());
 assert.equal(opened.status,200);assert.ok(shows(opened.html,students.patna),'record shown');
 assert.match(opened.html,/Showing one student opened from Analytics/);
 assert.match(opened.html,new RegExp(`<details open=""[^>]*>[\\s\\S]{0,400}${students.patna.name}`),'record opens on arrival');
 assert.equal((opened.html.match(/<details open=""/g)||[]).length,1,'only that record is open');

 // Another branch's ID, with or without a changed branch in the URL, shows nothing.
 for(const path of [`/branch?tab=students&student=${students.bangalore.id}`,`/branch?tab=students&student=${students.bangalore.id}&branch=${bangalore}`]){
  const other=await page(path,head());
  assert.equal(other.status,200);
  assert.ok(!shows(other.html,students.bangalore)&&!other.html.includes(students.bangalore.phone),`hidden: ${path}`);
  assert.match(other.html,/This student record isn’t available to you/);
 }
 // Owner: both branches, links carry ID and branch, both open.
 const ownerQueue=await page('/analytics/queue?kind=overdue_callbacks',owner());
 const ownerLinks=recordLinks(ownerQueue.html).filter(h=>h.includes('student='));
 for(const s of Object.values(students)){
  const link=`/owner?tab=students&page=1&student=${s.id}&branch=${s.branch}`;
  assert.ok(ownerLinks.includes(link),`owner link for ${s.name}`);
  assert.ok(shows((await page(link,owner())).html,s),`owner opens ${s.name}`);
 }
 for(const h of ownerLinks)assertPhoneFree(h,phones);
 // Tele-counsellors cannot reach the lists or the management student page.
 const callerQueue=await page('/analytics/queue?kind=overdue_callbacks',caller());
 assert.equal(callerQueue.status,307);assert.ok(!callerQueue.location?.includes('analytics'));
 const callerRecord=await page(`/branch?tab=students&student=${students.patna.id}`,caller());
 assert.equal(callerRecord.status,307);
 console.log('analytics links API: ok');
}finally{
 const ids=Object.values(students).map(s=>`'${s.id}'`).join(',');
 sql(`delete from public.call_logs where student_id in (${ids});delete from public.audit_logs where entity_id in (${ids}) or details->'after'->>'student_id' in (${ids});delete from public.students where id in (${ids});`);
}
