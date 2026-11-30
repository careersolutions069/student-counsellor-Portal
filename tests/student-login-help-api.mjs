// Local only: student login help reveals nothing publicly, and login-slip resend stays inside the branch.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServerClient} from '@supabase/ssr';
const {encodeReply}=createRequire(import.meta.url)('next/dist/compiled/react-server-dom-webpack/client.node');
process.loadEnvFile('.env.local');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Local only');
const site='http://localhost:3000';
const bangaloreStudent='30000000-0000-4000-8000-000000000003',bangaloreReg='CS-BLR-2026-0001',patnaReg='CS-PAT-2026-0001';
function staff(){const jar=new Map();const client=createServerClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:i=>i.forEach(({name,value})=>jar.set(name,value))}});return {client,cookie:()=>[...jar].map(([n,v])=>`${n}=${v}`).join('; ')};}
const clearAttempts=()=>execFileSync('docker',['exec','-i','supabase_db_careerSolutions','psql','-U','postgres','-qAt','-c',"delete from private.login_attempts where key in ('reg:CS-PAT-2026-0001','reg:CS-PAT-2026-ZZZZ99') or key like 'ip:%'"]);
clearAttempts();
const head=staff();
assert.ok(!(await head.client.auth.signInWithPassword({email:'patna.head@career.test',password:'CareerDemo!2026'})).error,'Patna head login');

// Public page: help text, no lookup form, no student data.
const login=await (await fetch(`${site}/login`)).text();
assert.match(login,/Forgot registration number or need login help\?/);
assert.match(login,/Centre Head at the branch where you registered/);
assert.match(login,/Forgot password\?/);
assert.doesNotMatch(login,/CS-PAT-2026-0001|9000000001|2007-05-12/,'no student data on the public page');

// Wrong date of birth and an unknown number get the same answer.
const manifest=JSON.parse(await readFile('.next/dev/server/server-reference-manifest.json','utf8')).node;
const action=name=>Object.entries(manifest).find(([,v])=>v.exportedName===name)?.[0];
async function post(name,fields,page,cookie=''){const f=new FormData();for(const [k,v] of Object.entries(fields))f.set(k,v);const r=await fetch(`${site}/${page}`,{method:'POST',headers:{'Next-Action':action(name),origin:site,cookie},body:await encodeReply([{},f])});return r.text();}
const wrongDob=await post('studentLogin',{registration_number:patnaReg,dob:'2001-01-01'},'login');
const unknown=await post('studentLogin',{registration_number:'CS-PAT-2026-ZZZZ99',dob:'2001-01-01'},'login');
const msg=t=>t.match(/"error":"([^"]+)"/)?.[1];
assert.equal(msg(wrongDob),msg(unknown),'login errors do not reveal whether a student exists');

// Patna head: own branch shows Resend login slip; another branch's student is unreachable.
const page=await (await fetch(`${site}/branch?tab=students&page=1`,{headers:{cookie:head.cookie()}})).text();
assert.match(page,/Resend login slip/);
assert.doesNotMatch(page,/Ishita Nair|CS-BLR-2026-0001/,'Bangalore student not listed for the Patna head');
const search=await (await fetch(`${site}/branch?tab=students&page=1&q=${encodeURIComponent(bangaloreReg)}`,{headers:{cookie:head.cookie()}})).text();
assert.doesNotMatch(search,/Ishita Nair/,'searching another branch finds nothing');
assert.deepEqual((await head.client.rpc('managed_students').eq('id',bangaloreStudent)).data,[],'no database access to the other branch');
const dobChange=await post('completeProfile',{id:bangaloreStudent,full_name:'Ishita Nair',student_phone:'9000000003',dob:'2006-08-23'},'branch',head.cookie());
assert.match(dobChange,/"error"/,'cannot correct another branch student’s date of birth');
// Clear the failed attempts this test added so the seed student is not locked out locally.
clearAttempts();
console.log('student login help API: ok');
