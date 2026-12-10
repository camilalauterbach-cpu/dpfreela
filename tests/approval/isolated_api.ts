import postgres from '/dev-server/node_modules/postgres/src/index.js';
const sql=postgres({host:'127.0.0.1',port:55439,database:'postgres',username:'nobody',password:'',ssl:false,max:2,onnotice:()=>{}});
const staff='10000000-0000-4000-8000-000000000001';
const [guard]=await sql`SELECT inet_server_port() AS port,current_user AS user`;if(guard.port!==55439||guard.user!=='nobody')throw new Error('not isolated');
await sql`TRUNCATE worker_registration_submissions,worker_documents,worker_payment_methods,workers CASCADE`;
const [ev]=await sql`SELECT * FROM events LIMIT 1`;await sql`UPDATE events SET name='Evento Fictício de Homologação',public_form_enabled=true,public_form_token='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' WHERE id=${ev.id}`;
const [w]=await sql`INSERT INTO workers(full_name,cpf,cnpj,company_name,email) VALUES ('Pessoa Fictícia Homologação','52998224725','33000167000101','Empresa Fictícia','anterior@example.invalid') RETURNING id`;
const data={has_cnpj:'Sim',cnpj:'33000167000101',company_name:'Empresa Fictícia',pf_method_type:'pix',pix_key_type:'cpf',pix_key:'529.982.247-25',pj_method_type:'pix',pj_pix_key_type:'cnpj',pj_pix_key:'invalido',email:'novo@example.invalid'};
const [sub]=await sql`INSERT INTO worker_registration_submissions(event_id,full_name,cpf_normalized,data) VALUES (${ev.id},'Pessoa Fictícia Homologação','52998224725',${sql.json(data)}) RETURNING id`;
const [conflict]=await sql`INSERT INTO worker_registration_submissions(event_id,full_name,cpf_normalized,data) VALUES (${ev.id},'Pessoa Fictícia Homologação','52998224725',${sql.json({...data,cnpj:'04252011000110',pj_pix_key:'04252011000110'})}) RETURNING id`;
await Bun.write('/tmp/browser/approval/fixture.json',JSON.stringify({event:ev.id,worker:w.id,submission:sub.id,conflict:conflict.id}));
const tables=new Set(['events','workers','worker_payment_methods','worker_documents','worker_registration_submissions','document_types','user_roles']);
const respond=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':'http://localhost:8080','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*',...extra}});
Bun.serve({hostname:'127.0.0.1',port:55440,async fetch(req){
 const url=new URL(req.url); if(req.method==='OPTIONS')return respond({});
 try{
  if(url.pathname.startsWith('/rest/v1/rpc/')){
   const name=url.pathname.split('/').pop();const args=await req.json();
   if(name==='ensure_current_user_access')return respond([{roles:['manager']}]);
   if(name==='review_registration_submission'||name==='correct_registration_submission'){
    const result=await sql.begin(async tx=>{await tx`SET LOCAL ROLE authenticated`;await tx`SELECT set_config('request.jwt.claim.sub',${staff},true)`;
     if(name==='review_registration_submission'){const [r]=await tx`SELECT review_registration_submission(${args.p_id}::uuid,${args.p_decision},${args.p_notes??null}) AS id`;return r.id;}
     await tx`SELECT correct_registration_submission(${args.p_id}::uuid,${sql.json(args.p_changes)},${args.p_reason})`;return null;});
    return respond(result);
   }
   if(name==='evaluate_worker_registration_completion')return respond({worker_id:w.id,status:'incomplete',missing:[],evaluated_at:new Date().toISOString()});
   return respond([]);
  }
  const table=url.pathname.split('/').pop(); if(!tables.has(table))return respond([]);
  if(req.method!=='GET'&&req.method!=='HEAD')return respond({message:'isolated_read_only_endpoint'},403);
  let rows=await sql`SELECT * FROM ${sql(table)}`;
  for(const [key,value] of url.searchParams){if(['select','order','offset','limit'].includes(key))continue;
   if(value.startsWith('eq.'))rows=rows.filter(r=>String(r[key])===value.slice(3));
   if(value==='is.null')rows=rows.filter(r=>r[key]==null);
   if(value.startsWith('in.(')){const allowed=value.slice(4,-1).split(',').map(x=>x.replace(/^"|"$/g,''));rows=rows.filter(r=>allowed.includes(String(r[key])));}
  }
  if(table==='events')rows=rows.map(r=>({...r,companies:null}));
  if(table==='workers')rows=rows.map(r=>({...r,profiles:null}));
  const single=req.headers.get('accept')?.includes('vnd.pgrst.object');return respond(single?rows[0]??null:rows,200,{'Content-Range':`0-${Math.max(rows.length-1,0)}/${rows.length}`});
 }catch(error){return respond({message:error.message,code:error.code,details:error.detail},400);}
}});
console.log('Isolated test API ready');
