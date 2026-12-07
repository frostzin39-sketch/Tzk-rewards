const http=require('http'),fs=require('fs'),path=require('path'),c=require('crypto'),{DatabaseSync}=require('node:sqlite');
try{fs.readFileSync('.env','utf8').split('\n').forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2]})}catch{}
const E=process.env,PORT=+E.PORT||3000,BASE=E.BASE_URL||`http://localhost:${PORT}`,MP=E.MP_API||'https://api.mercadopago.com',PUB=path.join(__dirname,'public');
const db=new DatabaseSync(E.DB_FILE||'tzk.db');
db.exec(`create table if not exists users(id integer primary key,email text unique,name text,hash text,role text default 'user',plan text default 'free',plan_until integer,created integer);
create table if not exists sessions(t text primary key,uid integer,csrf text,exp integer);
create table if not exists opportunities(id integer primary key,name text,image text,description text,requirements text,how_to text,url text,warning text,created integer);
create table if not exists updates(id integer primary key,title text,body text,created integer);
create table if not exists content(id integer primary key,title text,body text,plan text,created integer);
create table if not exists payments(id integer primary key,uid integer,plan text,amount real,status text,mp_id text,created integer);
create table if not exists settings(k text primary key,v text);`);
const all=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
const now=()=>Date.now(),H=t=>c.createHash('sha256').update(t).digest('hex'),rank={free:0,vip:1,premium:2},DAY=864e5;
const hashPw=(p,s=c.randomBytes(16).toString('hex'))=>s+':'+c.scryptSync(p,s,64).toString('hex');
const okPw=(p,h)=>{const[s,x]=h.split(':');return c.timingSafeEqual(Buffer.from(x,'hex'),c.scryptSync(p,s,64))};
const setting=(k,d='')=>one('select v from settings where k=?',k)?.v??E[k.toUpperCase()]??d;
const plan=u=>u.plan_until&&u.plan_until<now()?'free':u.plan;
if(E.ADMIN_EMAIL&&E.ADMIN_PASSWORD&&E.ADMIN_PASSWORD.length>=12&&!one('select 1 from users where role=?','admin'))run('insert into users(email,name,hash,role,created) values(?,?,?,?,?)',E.ADMIN_EMAIL.toLowerCase(),'Admin',hashPw(E.ADMIN_PASSWORD),'admin',now());
const hits=new Map(),limited=(k,max,win=6e4)=>{const t=now(),a=(hits.get(k)||[]).filter(x=>t-x<win);a.push(t);hits.set(k,a);return a.length>max};
setInterval(()=>{for(const[k,v]of hits)if(!v.some(x=>now()-x<6e4))hits.delete(k)},6e4).unref();
const S=(v,max=2000,min=0)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw 400;return v.trim()};
const U=v=>{v=S(v,500);if(v&&!/^https:\/\/[^\s<>"']+$/.test(v))throw 400;return v};
const EM=/^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/,J=s=>{try{return JSON.parse(s||'{}')||{}}catch{throw 400}};
const T={opportunities:{name:v=>S(v,120,2),image:U,description:v=>S(v,1500,2),requirements:v=>S(v,1500),how_to:v=>S(v,1500),url:U,warning:v=>S(v,800)},updates:{title:v=>S(v,160,2),body:v=>S(v,4000,2)},content:{title:v=>S(v,160,2),body:v=>S(v,8000,2),plan:v=>{if(!(v in rank))throw 400;return v}}};
async function settle(id){const r=await fetch(MP+'/v1/payments/'+encodeURIComponent(id),{headers:{authorization:'Bearer '+E.MP_ACCESS_TOKEN}});if(!r.ok)throw 502;const d=await r.json(),p=one('select * from payments where id=?',+d.external_reference||0);if(!p)return;
 const st={approved:'approved',rejected:'rejected',cancelled:'cancelled',refunded:'refunded',charged_back:'refunded'}[d.status]||'pending';
 if(st==='approved'&&(Number(d.transaction_amount)!==p.amount||(d.currency_id&&d.currency_id!=='BRL')))return;
 if(p.status===st)return;run('update payments set status=?,mp_id=? where id=?',st,String(d.id),p.id);
 if(st==='approved'){const u=one('select plan_until from users where id=?',p.uid);run('update users set plan=?,plan_until=? where id=?',p.plan,Math.max(now(),u.plan_until||0)+30*DAY,p.uid)}
 if(st==='refunded')run('update users set plan=?,plan_until=null where id=?','free',p.uid)}
const MIME={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'};
function serve(p,res){let f;try{f=path.join(PUB,decodeURIComponent(p==='/'?'/index.html':p))}catch{throw 400}
 if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(PUB,'index.html');
 res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':f.endsWith('.html')?'no-cache':'public,max-age=3600'});fs.createReadStream(f).on('error',()=>res.end()).pipe(res)}
const server=http.createServer(async(req,res)=>{
 const send=(code,o,h={})=>{res.writeHead(code,{'content-type':'application/json','cache-control':'no-store',...h});res.end(JSON.stringify(o))};
 res.setHeader('content-security-policy',"default-src 'self';img-src 'self' https: data:;frame-ancestors 'none';base-uri 'none';form-action 'self'");
 res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','strict-origin-when-cross-origin');res.setHeader('x-frame-options','DENY');
 if(BASE.startsWith('https'))res.setHeader('strict-transport-security','max-age=31536000');
 try{const u=new URL(req.url,BASE),ip=req.socket.remoteAddress,M=req.method;
  if(!u.pathname.startsWith('/api/'))return serve(u.pathname,res);
  if(limited(ip+'g',300))throw 429;
  let raw='';for await(const ch of req){raw+=ch;if(raw.length>1e5)throw 413}
  const sid=(req.headers.cookie||'').match(/(?:^|; )sid=([a-f0-9]{64})/)?.[1],ses=sid&&one('select * from sessions where t=? and exp>?',H(sid),now()),user=ses&&one('select * from users where id=?',ses.uid),hook=u.pathname==='/api/webhook';
  if(M!=='GET'&&!hook){if(req.headers['x-requested-with']!=='tzk')throw 403;if(ses&&req.headers['x-csrf']!==ses.csrf)throw 403}
  const need=()=>{if(!user)throw 401;return user},admin=()=>{if(need().role!=='admin')throw 403};
  const login=uid=>{const t=c.randomBytes(32).toString('hex');run('insert into sessions values(?,?,?,?)',H(t),uid,c.randomBytes(16).toString('hex'),now()+7*DAY);
   send(200,{ok:true},{'set-cookie':`sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7*86400}${BASE.startsWith('https')?'; Secure':''}`})};
  const b=M==='GET'?{}:J(raw),route=M+' '+u.pathname,m=u.pathname.match(/^\/api\/admin\/(opportunities|updates|content)(?:\/(\d+))?$/);
  if(route==='GET /api/public')return send(200,{tiktok:setting('tiktok_invite_url'),prices:{vip:+setting('price_vip',0),premium:+setting('price_premium',0)},opportunities:all('select * from opportunities order by id desc'),updates:all('select * from updates order by id desc limit 50')});
  if(route==='GET /api/me')return send(200,user?{user:{name:user.name,email:user.email,role:user.role,plan:plan(user),plan_until:user.plan_until},csrf:ses.csrf}:{user:null});
  if(route==='POST /api/register'){if(limited(ip+'a',8))throw 429;const email=S(b.email,120,5).toLowerCase(),name=S(b.name,80,2);if(!EM.test(email)||!b.consent||typeof b.password!=='string'||b.password.length<8||b.password.length>100)throw 400;
   if(one('select 1 from users where email=?',email))throw 409;return login(run('insert into users(email,name,hash,created) values(?,?,?,?)',email,name,hashPw(b.password),now()).lastInsertRowid)}
  if(route==='POST /api/login'){if(limited(ip+'a',8))throw 429;const x=one('select * from users where email=?',S(b.email,120).toLowerCase());if(!x||typeof b.password!=='string'||!okPw(b.password,x.hash))throw 401;return login(x.id)}
  if(route==='POST /api/logout'){if(sid)run('delete from sessions where t=?',H(sid));return send(200,{ok:true},{'set-cookie':'sid=; Max-Age=0; Path=/'})}
  if(route==='GET /api/vip'){need();return send(200,all('select id,title,body,plan from content where 1 order by id desc').filter(x=>rank[x.plan]<=rank[plan(user)]))}
  if(route==='GET /api/payments')return send(200,all('select id,plan,amount,status,created from payments where uid=? order by id desc',need().id));
  if(route==='POST /api/checkout'){need();const pl=b.plan,price=+setting('price_'+pl,0);if(!['vip','premium'].includes(pl)||!(price>0))throw 400;if(!E.MP_ACCESS_TOKEN)throw 503;
   const pid=run('insert into payments(uid,plan,amount,status,created) values(?,?,?,?,?)',user.id,pl,price,'pending',now()).lastInsertRowid;
   const r=await fetch(MP+'/checkout/preferences',{method:'POST',headers:{authorization:'Bearer '+E.MP_ACCESS_TOKEN,'content-type':'application/json'},body:JSON.stringify({items:[{title:'TZK '+pl.toUpperCase()+' (30 dias)',quantity:1,unit_price:price,currency_id:'BRL'}],external_reference:String(pid),notification_url:BASE+'/api/webhook',back_urls:{success:BASE+'/?pay=ok',failure:BASE+'/?pay=fail',pending:BASE+'/?pay=pending'},auto_return:'approved',payer:{email:user.email}})});
   if(!r.ok){run('update payments set status=? where id=?','failed',pid);throw 502}return send(200,{url:(await r.json()).init_point})}
  if(route==='POST /api/webhook'){if(!E.MP_WEBHOOK_SECRET||!E.MP_ACCESS_TOKEN)throw 503;const id=String(u.searchParams.get('data.id')||b.data?.id||'');
   const sig=Object.fromEntries((req.headers['x-signature']||'').split(',').map(s=>s.trim().split('='))),mac=c.createHmac('sha256',E.MP_WEBHOOK_SECRET).update(`id:${id.toLowerCase()};request-id:${req.headers['x-request-id']||''};ts:${sig.ts};`).digest('hex');
   if(typeof sig.v1!=='string'||sig.v1.length!==mac.length||!c.timingSafeEqual(Buffer.from(sig.v1),Buffer.from(mac)))throw 401;
   if(id&&(!b.type||b.type==='payment'))await settle(id);return send(200,{ok:true})}
  if(u.pathname.startsWith('/api/admin')){admin();
   if(route==='GET /api/admin/overview')return send(200,{users:all('select id,email,name,role,plan,plan_until,created from users order by id desc limit 500'),payments:all('select * from payments order by id desc limit 200'),content:all('select * from content order by id desc'),settings:{tiktok_invite_url:setting('tiktok_invite_url'),price_vip:setting('price_vip',0),price_premium:setting('price_premium',0)},stats:{users:one('select count(*) n from users').n,paid:one("select count(*) n from users where plan!='free' and plan_until>?",now()).n,revenue:one("select coalesce(sum(amount),0) n from payments where status='approved'").n}});
   if(route==='POST /api/admin/settings'){run('insert or replace into settings values(?,?)','tiktok_invite_url',U(b.tiktok_invite_url));for(const k of['price_vip','price_premium']){const n=+b[k];if(!(n>=0&&n<1e5))throw 400;run('insert or replace into settings values(?,?)',k,String(n))}return send(200,{ok:true})}
   if(route==='POST /api/admin/user'){const d=+b.days;if(!(b.plan in rank)||!(d>=0&&d<=3650))throw 400;run('update users set plan=?,plan_until=? where id=? and role!=?',b.plan,b.plan==='free'?null:now()+d*DAY,+b.id,'admin');return send(200,{ok:true})}
   if(m&&M==='POST'){const cols=Object.keys(T[m[1]]),vals=cols.map(k=>T[m[1]][k](b[k]??''));if(b.id)run(`update ${m[1]} set ${cols.map(k=>k+'=?').join(',')} where id=?`,...vals,+b.id);else run(`insert into ${m[1]}(${cols},created) values(${cols.map(()=>'?')},?)`,...vals,now());return send(200,{ok:true})}
   if(m&&M==='DELETE'&&m[2]){run(`delete from ${m[1]} where id=?`,+m[2]);return send(200,{ok:true})}}
  throw 404;
 }catch(e){const code=typeof e==='number'?e:500;if(code===500)console.error(new Date().toISOString(),e?.message);if(!res.headersSent)send(code,{error:{400:'Dados inválidos',401:'Não autorizado',403:'Acesso negado',404:'Não encontrado',409:'E-mail já cadastrado',413:'Requisição grande demais',429:'Muitas tentativas. Aguarde.',502:'Falha no gateway',503:'Recurso não configurado'}[code]||'Erro interno'})}});
module.exports={server,db};
if(require.main===module)server.listen(PORT,()=>console.log('TZK REWARDS em '+BASE));
