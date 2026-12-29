import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const dataDir = mkdtempSync(path.join(tmpdir(), 'virtual-indore-'));
const port = 3117;
const base = `http://127.0.0.1:${port}`;
const server = spawn('node', ['dist/server/index.js'], {
  cwd: process.cwd(),
  env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dataDir, EXPOSE_DEV_CODES: '1', ADMIN_EMAILS: 'admin@virtualindore.test', LOG_LEVEL: 'warn' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs='';
server.stdout.on('data',d=>logs+=d); server.stderr.on('data',d=>logs+=d);
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function waitHealth(){ for(let i=0;i<60;i++){ try{const r=await fetch(`${base}/api/health`); if(r.ok)return;}catch{} await sleep(250);} throw new Error('server did not start '+logs); }
function client(){ let cookie=''; return { async req(pathname, options={}){ const r=await fetch(base+pathname,{...options,headers:{'content-type':'application/json',cookie,...(options.headers||{})}}); const set=r.headers.get('set-cookie'); if(set)cookie=set.split(';')[0]; const text=await r.text(); let body; try{body=JSON.parse(text)}catch{body=text} return {status:r.status,headers:r.headers,body}; }, cookie:()=>cookie }; }
function assert(cond,msg){ if(!cond) throw new Error(msg); console.log('ok -',msg); }
try{
 await waitHealth();
 const home=await fetch(base+'/'); assert(home.headers.get('cache-control')?.includes('no-cache'),'index.html no-cache');
 const html=await home.text(); const asset=html.match(/\/assets\/[^"']+\.js/)?.[0]; const assetRes=await fetch(base+asset); assert(assetRes.headers.get('cache-control')?.includes('immutable'),'hashed asset immutable');
 const guest=client(); let r=await guest.req('/api/auth/demo',{method:'POST',body:'{}'}); assert(r.status===201||r.status===200,'guest created');
 r=await guest.req('/api/jobs',{method:'POST',body:JSON.stringify({title:'Guest Job',company:'Nope',location:'Indore',district:'vijay-nagar',type:'Full-time',experience:'0-2',skills:[],description:'This guest job must be rejected by the server.',applyUrl:''})}); assert(r.status===403,'guest cannot post job');
 r=await guest.req('/api/directory?q=Aarav&page=1&pageSize=1'); assert(r.body.total>=1&&r.body.people[0].name.includes('Aarav'),'directory SQL search/pagination');
 const a=client(),b=client(),admin=client();
 r=await a.req('/api/auth/register',{method:'POST',body:JSON.stringify({name:'Smoke A',email:'a@novastack.test',password:'VirtualIndore123!'})}); assert(r.body.user,'register A'); const aId=r.body.user.id; if(r.body.devVerificationToken){await a.req('/api/auth/verify-email',{method:'POST',body:JSON.stringify({token:r.body.devVerificationToken})});}
 r=await b.req('/api/auth/register',{method:'POST',body:JSON.stringify({name:'Smoke B',email:'b@novastack.test',password:'VirtualIndore123!'})}); const bId=r.body.user.id;
 await a.req('/api/me/profile',{method:'PUT',body:JSON.stringify({name:'Smoke A',headline:'Engineer',role:'Engineer',company:'NovaStack',location:'Indore',skills:['React'],education:'',experience:'1 year',interests:[],intent:'open_to_referrals',bio:'',linkedinUrl:'',githubUrl:'',portfolioUrl:'',district:'rajwada',avatar:{skinTone:'#b7794c',hairStyle:'short',hairColor:'#17120f',outfitColor:'#173f5f',accentColor:'#f2a541',accessory:'none'}})});
 await b.req('/api/me/profile',{method:'PUT',body:JSON.stringify({name:'Smoke B',headline:'Engineer',role:'Engineer',company:'NovaStack',location:'Indore',skills:['Node'],education:'',experience:'2 years',interests:[],intent:'open_to_referrals',bio:'',linkedinUrl:'',githubUrl:'',portfolioUrl:'',district:'rajwada',avatar:{skinTone:'#b7794c',hairStyle:'short',hairColor:'#17120f',outfitColor:'#312e81',accentColor:'#facc15',accessory:'none'}})});
 r=await b.req('/api/me/company-verification/request',{method:'POST',body:JSON.stringify({company:'NovaStack',email:'b@novastack.test'})}); assert(r.body.devCode,'company OTP dev code');
 r=await b.req('/api/me/company-verification/verify',{method:'POST',body:JSON.stringify({email:'b@novastack.test',code:r.body.devCode})}); assert(r.body.user.verifiedCompany==='NovaStack','verified employee badge');
 r=await a.req('/api/referrals',{method:'POST',body:JSON.stringify({recipientId:bId,company:'NovaStack',jobTitle:'SDE',jobUrl:'https://example.com/job',fitNote:'I have built React and Node products and match this role well.',resumeUrl:'https://example.com/resume'})}); assert(r.status===201,'referral created'); const referralId=r.body.id;
 r=await b.req(`/api/referrals/${referralId}`,{method:'PATCH',body:JSON.stringify({status:'submitted'})}); assert(r.status===409,'referral cannot skip states');
 for(const status of ['viewed','accepted','submitted']){ r=await b.req(`/api/referrals/${referralId}`,{method:'PATCH',body:JSON.stringify({status})}); assert(r.status===200,`referral -> ${status}`); }
 r=await a.req('/api/connections',{method:'POST',body:JSON.stringify({recipientId:bId,note:'hi'})}); const connId=r.body.id;
 r=await b.req(`/api/connections/${connId}`,{method:'PATCH',body:JSON.stringify({status:'accepted'})}); assert(r.status===200,'connection accepted');
 r=await b.req(`/api/connections/${connId}`,{method:'PATCH',body:JSON.stringify({status:'declined'})}); assert(r.status===409,'connection cannot be re-answered');
 r=await a.req('/api/conversations',{method:'POST',body:JSON.stringify({recipientId:bId})}); const convId=r.body.conversationId;
 for(let i=0;i<55;i++) await a.req(`/api/conversations/${convId}/messages`,{method:'POST',body:JSON.stringify({body:`message ${i}`})});
 r=await b.req(`/api/conversations/${convId}/messages?limit=50`); assert(r.body.messages.length===50&&r.body.messages[0].body==='message 5'&&r.body.hasMore,'latest 50 messages');
 r=await b.req(`/api/conversations/${convId}/messages?limit=50&before=${encodeURIComponent(r.body.nextBefore)}`); assert(r.body.messages.length===5&&r.body.messages[0].body==='message 0','load older messages');
 r=await admin.req('/api/auth/register',{method:'POST',body:JSON.stringify({name:'Admin',email:'admin@virtualindore.test',password:'VirtualIndore123!'})}); if(r.body.devVerificationToken){await admin.req('/api/auth/verify-email',{method:'POST',body:JSON.stringify({token:r.body.devVerificationToken})});}
 r=await a.req(`/api/users/${bId}/report`,{method:'POST',body:JSON.stringify({reason:'Smoke report'})}); assert(r.status===201||r.status===200,'report created');
 r=await admin.req('/api/admin/overview'); assert(r.body.reports?.length>=1&&r.body.jobs?.length>=1,'admin overview');
 const reportId=r.body.reports[0].id; r=await admin.req(`/api/admin/reports/${reportId}`,{method:'PATCH',body:JSON.stringify({status:'reviewed'})}); assert(r.status===200,'admin report moderation');
 // Socket presence: B snapshot excludes B and includes A; wave nearby opens chat after accept.
 const socketA=io(base,{extraHeaders:{cookie:a.cookie()},transports:['websocket']});
 const socketB=io(base,{extraHeaders:{cookie:b.cookie()},transports:['websocket']});
 const snapshot=await new Promise((resolve,reject)=>{socketB.on('presence:snapshot',resolve);socketB.on('connect_error',reject);setTimeout(()=>reject(new Error('snapshot timeout')),5000);});
 assert(!snapshot.states.some(s=>s.userId===bId),'snapshot excludes self');
 assert(snapshot.states.some(s=>s.userId===aId),'snapshot includes other user');
 assert(snapshot.states.every(s=>!('profile' in s)),'presence states are lightweight');
 await sleep(300);
 const wavePromise=new Promise(resolve=>socketB.on('wave:request',resolve));
 socketA.emit('wave:send',{recipientId:bId});
 const wave=await Promise.race([wavePromise,sleep(5000).then(()=>null)]);
 assert(wave?.sender?.id===aId,'proximity wave received');
 r=await b.req(`/api/waves/${wave.id}/respond`,{method:'POST',body:JSON.stringify({status:'accepted'})}); assert(r.body.conversationId,'wave accept opens chat');
 socketA.close();socketB.close();
 console.log('API_SMOKE_OK');
} finally { server.kill('SIGTERM'); await sleep(300); rmSync(dataDir,{recursive:true,force:true}); }
