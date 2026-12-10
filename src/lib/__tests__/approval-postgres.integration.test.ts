import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { isValidCnpj, isValidPixKey, normalizePixKey } from "../registration-rules";

// Never inherit PGHOST/PGPASSWORD or connect to the shared Cloud database.
const enabled = process.env.APPROVAL_ISOLATED_PG === "1";
const sql = postgres({ host: "127.0.0.1", port: 55439, database: "postgres", username: "nobody", password: "", ssl: false, max: 2, onnotice: () => {} });
const staff = "10000000-0000-4000-8000-000000000001";
const viewer = "10000000-0000-4000-8000-000000000002";
const cpf = "52998224725";
const cnpj = "04252011000110";
const formattedCnpj = "04.252.011/0001-10";
const base = { has_cnpj: "Não", pf_method_type: "pix", pix_key_type: "cpf", pix_key: "529.982.247-25" };
let event: string;
let type: string;
let migrationBefore: unknown;
let migrationAfter: unknown;
const json = (value: unknown) => sql.json(JSON.parse(JSON.stringify(value)));
async function snapshot() {
  const [result] = await sql`SELECT jsonb_build_object('workers',(SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM workers w),'payments',(SELECT jsonb_agg(to_jsonb(m) ORDER BY id) FROM worker_payment_methods m),'documents',(SELECT jsonb_agg(to_jsonb(d)-'content_sha256' ORDER BY id) FROM worker_documents d)) AS state`;
  return result.state;
}
async function submission(data: Record<string, unknown> = base, files: unknown[] = [], identity = cpf) {
  const [s] = await sql`INSERT INTO worker_registration_submissions(event_id,full_name,cpf_normalized,data,files) VALUES (${event},'Pessoa Fictícia Teste',${identity},${json(data)}::jsonb,${json(files)}::jsonb) RETURNING id`;
  return s.id as string;
}
async function review(id: string, decision = "approved", user = staff, notes: string | null = null) {
  return sql.begin(async (tx) => {
    await tx`SET LOCAL ROLE authenticated`;
    await tx`SELECT set_config('request.jwt.claim.sub',${user},true)`;
    const [r] = await tx`SELECT public.review_registration_submission(${id}::uuid,${decision},${notes}) AS id`;
    return r.id as string | null;
  });
}
async function worker(values: Record<string, string | null> = {}) {
  const [w] = await sql`INSERT INTO workers(full_name,cpf,email,cnpj,company_name,phone_main,address) VALUES ('Pessoa Fictícia Teste',${cpf},${values.email ?? null},${values.cnpj ?? null},${values.company_name ?? null},${values.phone_main ?? null},${values.address ?? null}) RETURNING id`;
  return w.id as string;
}
const pj = (data: Record<string, unknown> = {}) => ({ ...base, has_cnpj: "Sim", cnpj, company_name: "Empresa Fictícia Teste", pj_method_type: "pix", pj_pix_key_type: "cnpj", pj_pix_key: formattedCnpj, ...data });
const bank = (owner: "pf" | "pj", name = "Banco Fictício A") => ({ [`${owner}_method_type`]: "bank_account", [`${owner}_bank_name`]: name, [`${owner}_agency`]: "1234", [`${owner}_account_number`]: "5678-9", [`${owner}_account_type`]: "checking" });
async function payments(id: string | null) { return sql`SELECT * FROM worker_payment_methods WHERE worker_id=${id} ORDER BY owner_type`; }
async function emptyWrites(id: string) {
  const [r] = await sql`SELECT (SELECT count(*)::int FROM workers) AS workers,(SELECT count(*)::int FROM worker_payment_methods) AS payments,(SELECT count(*)::int FROM worker_documents) AS documents,(SELECT status FROM worker_registration_submissions WHERE id=${id}) AS status`;
  expect(r).toEqual({ workers: 0, payments: 0, documents: 0, status: "pending" });
}

describe.skipIf(!enabled)("aprovação PostgreSQL real isolada", () => {
  beforeAll(async () => {
    const [host] = await sql`SELECT inet_server_port() AS port, current_user AS user`;
    if (host.port !== 55439 || host.user !== "nobody") throw new Error("Teste recusado: ambiente não isolado");
    await sql.unsafe("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;");
    await sql.unsafe(readFileSync("tests/approval/baseline.sql", "utf8"));
    // Execute byte-exact 0009 locally, even though it is already applied in Cloud.
    await sql.unsafe(readFileSync("drizzle/migrations/0009_fix_registration_approval_pix.sql", "utf8"));
    await sql`INSERT INTO user_roles(user_id,role) VALUES (${staff},'manager'),(${viewer},'viewer')`;
    const [e] = await sql`INSERT INTO events(name) VALUES ('Evento Fictício') RETURNING id`; event = e.id;
    const [t] = await sql`INSERT INTO document_types(code,name,category) VALUES ('rg','RG Fictício','personal') RETURNING id`; type = t.id;
    const w = await worker({ email: "preservado@example.invalid", cnpj, company_name: "Empresa Sintética" });
    await sql`INSERT INTO worker_payment_methods(worker_id,method_type,pix_key_type,pix_key,owner_type,is_preferred,holder_document) VALUES (${w},'pix','cpf',${cpf},'pf',true,${cpf})`;
    // Historical equivalent methods must remain intact; the new unique Pix index is deferred.
    await sql`INSERT INTO worker_payment_methods(worker_id,method_type,pix_key_type,pix_key,owner_type,is_preferred,holder_document) VALUES (${w},'pix','cpf','529.982.247-25','pf',false,${cpf})`;
    await sql`INSERT INTO worker_documents(worker_id,document_type,document_type_id,file_path,is_current,status) VALUES (${w},'rg',${type},'synthetic/old.pdf',true,'approved')`;
    migrationBefore = await snapshot();
    await sql.begin(tx => tx.unsafe(readFileSync(".lovable/changes/approval-integrity.sql", "utf8")));
    migrationAfter = await snapshot();
  }, 30000);
  beforeEach(async () => {
    await sql`TRUNCATE worker_registration_submissions,worker_documents,worker_payment_methods,workers CASCADE`;
  });
  afterAll(async () => { await sql.end(); });

  it("1. aprova novo trabalhador PF com Pix", async () => {
    const id = await submission(); const w = await review(id); expect(w).toBeTruthy();
    const rows = await payments(w); expect(rows).toHaveLength(1); expect(rows[0].pix_key).toBe(cpf); expect(rows[0].holder_document).toBe(cpf); expect(rows[0].is_preferred).toBe(true);
    const [s] = await sql`SELECT status,worker_id FROM worker_registration_submissions WHERE id=${id}`; expect(s).toEqual({ status: "approved", worker_id: w });
  });
  it("2. aprova PF/PJ com Pix CNPJ formatado", async () => {
    const rows = await payments(await review(await submission(pj({ cnpj: formattedCnpj })))); expect(rows).toHaveLength(2); expect(rows[1].pix_key).toBe(cnpj); expect(rows[1].holder_document).toBe(cnpj); expect(rows[1].holder_name).toBe("Empresa Fictícia Teste"); expect(rows[1].holder_cpf).toBeNull();
  });
  it("3. aprova CNPJ sem formatação", async () => {
    const rows = await payments(await review(await submission(pj({ pj_pix_key: cnpj })))); expect(rows[1].pix_key).toBe(cnpj);
  });
  it("4. reenvio associa CPF ao trabalhador correto", async () => {
    const w = await worker(); expect(await review(await submission())).toBe(w); const [r] = await sql`SELECT count(*)::int AS count FROM workers`; expect(r.count).toBe(1);
  });
  it("5. Pix com máscara diferente não duplica", async () => {
    const w = await review(await submission()); await review(await submission({ ...base, pix_key: cpf })); expect(await payments(w)).toHaveLength(1);
  });
  it("6. e-mail Pix com maiúsculas não duplica", async () => {
    const w = await review(await submission({ ...base,pix_key_type:'email',pix_key:' Teste@Example.Invalid ' })); await review(await submission({ ...base,pix_key_type:'email',pix_key:'teste@example.invalid' })); expect(await payments(w)).toHaveLength(1);
  });
  it("7. preserva dados preenchidos com confirmação explícita", async () => {
    const w = await worker({ email:'anterior@example.invalid', phone_main:'85999990000', address:'Rua anterior' });
    const id = await submission({ ...base,email:'novo@example.invalid',phone_main:'85999991111',address:'Rua nova' });
    await expect(review(id)).rejects.toThrow('registration_conflict');
    await review(id,'approved',staff,'DP_COMPLEMENTAR_SEM_SUBSTITUIR');
    const [r] = await sql`SELECT email,phone_main,address FROM workers WHERE id=${w}`; expect(r).toEqual({email:'anterior@example.invalid',phone_main:'85999990000',address:'Rua anterior'});
  });
  it("8. complementa somente campos vazios", async () => {
    const w=await worker(); await review(await submission({...base,email:'novo@example.invalid',social_name:'Nome Social Fictício'}));
    const [r]=await sql`SELECT email,social_name FROM workers WHERE id=${w}`; expect(r).toEqual({email:'novo@example.invalid',social_name:'Nome Social Fictício'});
  });
  it("9. preserva pagamento preferencial e seus dados byte a byte", async () => {
    const w=await review(await submission()); const [old]=await sql`SELECT to_jsonb(m) AS row FROM worker_payment_methods m WHERE worker_id=${w}`;
    await review(await submission({...base,pix_key_type:'email',pix_key:'segundo@example.invalid'}));
    const rows=await payments(w); expect(rows.filter(r=>r.is_preferred)).toHaveLength(1); const [after]=await sql`SELECT to_jsonb(m) AS row FROM worker_payment_methods m WHERE id=${old.row.id}`; expect(after.row).toEqual(old.row);
  });
  it("10. segunda aprovação é recusada", async () => { const id=await submission(); await review(id); await expect(review(id)).rejects.toThrow('already_reviewed'); });
  it("11. recusa não cria trabalhador nem pagamentos", async () => { const id=await submission(); expect(await review(id,'rejected')).toBeNull(); const [r]=await sql`SELECT (SELECT count(*)::int FROM workers) AS count,(SELECT status FROM worker_registration_submissions WHERE id=${id}) AS status`; expect(r).toEqual({count:0,status:'rejected'}); await expect(review(id)).rejects.toThrow('already_reviewed'); });
  it("12. falha documental após pagamentos causa rollback integral", async () => { const id=await submission(base,[{code:'rg',path:'synthetic/new.pdf',size:'invalido'}]); await expect(review(id)).rejects.toThrow('invalid_document'); await emptyWrites(id); });
  it("13. viewer e anônimo não executam aprovação", async () => { const id=await submission(); await expect(review(id,'approved',viewer)).rejects.toThrow('forbidden'); await emptyWrites(id); await expect(sql.begin(async tx=>{await tx`SET LOCAL ROLE anon`;return tx`SELECT review_registration_submission(${id}::uuid,'approved')`;})).rejects.toThrow('permission denied'); });
  it("14. aprovações simultâneas de mesmo CPF criam uma ficha e um método", async () => { const a=await submission();const b=await submission();const result=await Promise.all([review(a),review(b)]); expect(result[0]).toBe(result[1]); const [r]=await sql`SELECT count(*)::int AS count FROM workers`; expect(r.count).toBe(1); expect(await payments(result[0])).toHaveLength(1); });
  it("15. CNPJ divergente bloqueia sem alterar dados existentes", async () => { await worker({cnpj:'33000167000101',company_name:'Anterior Fictícia'}); const before=await snapshot(); const id=await submission(pj()); await expect(review(id,'approved',staff,'DP_COMPLEMENTAR_SEM_SUBSTITUIR')).rejects.toThrow('cnpj_conflict'); expect(await snapshot()).toEqual(before); });
  it("16. conta PF e Pix PJ", async () => { const rows=await payments(await review(await submission(pj(bank('pf'))))); expect(rows.map(r=>r.method_type)).toEqual(['bank_account','pix']); });
  it("17. Pix PF e conta PJ", async () => { const rows=await payments(await review(await submission(pj(bank('pj'))))); expect(rows.map(r=>r.method_type)).toEqual(['pix','bank_account']); });
  it("18. mesma agência/conta em bancos diferentes são legítimas", async () => { const w=await review(await submission({...base,...bank('pf')})); await review(await submission({...base,...bank('pf','Banco Fictício B')})); expect(await payments(w)).toHaveLength(2); });
  it("19. UUID com/sem hífens e maiúsculas não duplica", async () => { const key='ABCDEF12-3456-4789-ABCD-1234567890AB'; const w=await review(await submission({...base,pix_key_type:'random',pix_key:key})); await review(await submission({...base,pix_key_type:'random',pix_key:key.replace(/-/g,'').toLowerCase()})); const rows=await payments(w); expect(rows).toHaveLength(1);expect(rows[0].pix_key).toBe(key.toLowerCase()); });
  it("20. método excluído logicamente permanece e admite novo ativo", async () => { const w=await review(await submission()); await sql`UPDATE worker_payment_methods SET deleted_at=now() WHERE worker_id=${w}`; const [old]=await sql`SELECT to_jsonb(m) AS row FROM worker_payment_methods m WHERE worker_id=${w}`; await review(await submission()); const rows=await payments(w); expect(rows).toHaveLength(2); expect(rows.filter(r=>!r.deleted_at)).toHaveLength(1); expect(rows.find(r=>r.id===old.row.id)?.pix_key).toBe(old.row.pix_key); const [after]=await sql`SELECT to_jsonb(m) AS row FROM worker_payment_methods m WHERE id=${old.row.id}`;expect(after.row).toEqual(old.row); });
  it("21. preserva documento vigente ao receber versão nova", async () => { const w=await worker(); await sql`INSERT INTO worker_documents(worker_id,document_type,document_type_id,file_path,is_current,status) VALUES (${w},'rg',${type},'synthetic/old.pdf',true,'approved')`; const [old]=await sql`SELECT to_jsonb(d) AS row FROM worker_documents d WHERE worker_id=${w}`; await review(await submission(base,[{code:'rg',path:'synthetic/new.pdf',name:'Novo',size:10,mime:'application/pdf'}])); const rows=await sql`SELECT * FROM worker_documents WHERE worker_id=${w}`; expect(rows).toHaveLength(2);expect(rows.find(d=>d.file_path==='synthetic/new.pdf')?.is_current).toBe(false);const [after]=await sql`SELECT to_jsonb(d) AS row FROM worker_documents d WHERE id=${old.row.id}`;expect(after.row).toEqual(old.row); });
  it("22. reenvio idêntico por path ou hash não duplica documento", async () => { const hash='a'.repeat(64);const file={code:'rg',path:'synthetic/one.pdf',size:10,sha256:hash};const w=await review(await submission(base,[file]));await review(await submission(base,[file,{...file,path:'synthetic/two.pdf'}]));const rows=await sql`SELECT * FROM worker_documents WHERE worker_id=${w}`;expect(rows).toHaveLength(1); });
  it("23. legado sem has_cnpj não gera booleano nulo", async () => { const {has_cnpj:_,...legacy}=base;const w=await review(await submission(legacy));const [r]=await sql`SELECT has_cnpj,cnpj_declared FROM workers WHERE id=${w}`;expect(r).toEqual({has_cnpj:false,cnpj_declared:false}); });
  it("24. legado com chave inválida não é aprovado silenciosamente", async () => { const id=await submission({pix_key_type:'cpf',pix_key:'11111111111'});await expect(review(id)).rejects.toThrow('invalid_pix_pf');await emptyWrites(id); });
  it("25. migração incremental preserva base sintética existente", () => { expect(migrationBefore).toBeTruthy();expect(migrationAfter).toEqual(migrationBefore); });
  it("PF somente com conta bancária", async()=>{const rows=await payments(await review(await submission({...base,...bank('pf')})));expect(rows).toHaveLength(1);expect(rows[0].method_type).toBe('bank_account');});
  it("PF e PJ com contas bancárias",async()=>{const rows=await payments(await review(await submission(pj({...bank('pf'),...bank('pj')}))));expect(rows.map(r=>r.method_type)).toEqual(['bank_account','bank_account']);expect(rows.map(r=>r.owner_type)).toEqual(['pf','pj']);});
  it("telefone local e +55 têm a mesma chave",async()=>{const w=await review(await submission({...base,pix_key_type:'phone',pix_key:'(85) 99999-0000'}));await review(await submission({...base,pix_key_type:'phone',pix_key:'+55 85 99999-0000'}));expect(await payments(w)).toHaveLength(1);expect((await payments(w))[0].pix_key).toBe('+5585999990000');});
  it("validador SQL coincide com TypeScript inclusive CNPJ alfanumérico",async()=>{for(const [type,key] of [['cpf',cpf],['cpf','11111111111'],['cnpj',formattedCnpj],['cnpj','12ABC34501DE35'],['phone','(85) 99999-0000'],['email',' Teste@Example.Invalid '],['random','ABCDEF1234564789ABCD1234567890AB'],['random','abc']] as const){const [r]=await sql`SELECT registration_valid_pix(${type},${key}) AS valid,f_normalize_pix_key(${type},${key}) AS value`;expect(r.valid).toBe(isValidPixKey(type,key));expect(r.value).toBe(normalizePixKey(type,key));}expect(isValidCnpj('12ABC34501DE35')).toBe(true);});
  it("revisão controlada mantém resposta original e não aprova",async()=>{const id=await submission({...base,pix_key:'invalido'});await sql.begin(async tx=>{await tx`SET LOCAL ROLE authenticated`;await tx`SELECT set_config('request.jwt.claim.sub',${staff},true)`;await tx`SELECT correct_registration_submission(${id}::uuid,${json({pix_key:cpf})}::jsonb,'Correção fictícia autorizada')`;});const [r]=await sql`SELECT data,correction_history,status FROM worker_registration_submissions WHERE id=${id}`;expect(r.data.pix_key).toBe(cpf);expect(r.correction_history[0].before.pix_key).toBe('invalido');expect(r.status).toBe('pending');expect(await review(id)).toBeTruthy();});
  it("revisão não pode mudar CPF e viewer não pode corrigir",async()=>{const id=await submission();const correction=(user:string,changes:object)=>sql.begin(async tx=>{await tx`SET LOCAL ROLE authenticated`;await tx`SELECT set_config('request.jwt.claim.sub',${user},true)`;return tx`SELECT correct_registration_submission(${id}::uuid,${json(changes)}::jsonb,'Justificativa fictícia')`;});await expect(correction(staff,{cpf:'123'})).rejects.toThrow('correction_not_allowed');await expect(correction(viewer,{pix_key:cpf})).rejects.toThrow('forbidden');});
  it("CPF excluído não é recriado automaticamente",async()=>{const w=await worker();await sql`UPDATE workers SET deleted_at=now() WHERE id=${w}`;const id=await submission();await expect(review(id)).rejects.toThrow('inactive_worker');const [r]=await sql`SELECT count(*)::int AS count FROM workers`;expect(r.count).toBe(1);});
  it("pagamento obrigatório PJ inválido impede inclusive criação da PF",async()=>{const id=await submission(pj({pj_pix_key:'invalido'}));await expect(review(id)).rejects.toThrow('invalid_pix_pj');await emptyWrites(id);});
  it("trigger impede novo pagamento equivalente por escritor direto",async()=>{const w=await review(await submission());await expect(sql`INSERT INTO worker_payment_methods(worker_id,method_type,owner_type,pix_key_type,pix_key) VALUES (${w},'pix','pf','cpf','529.982.247-25')`).rejects.toThrow('payment_duplicate');expect(await payments(w)).toHaveLength(1);});
  it("duplicidade histórica adia índice sem excluir e guard protege concorrência",async()=>{const [idx]=await sql`SELECT to_regclass('public.registration_unique_active_pix') AS id`;expect(idx.id).toBeNull();const w=await worker();const insert=(key:string)=>sql`INSERT INTO worker_payment_methods(worker_id,method_type,owner_type,pix_key_type,pix_key) VALUES (${w},'pix','pf','cpf',${key})`;const result=await Promise.allSettled([insert(cpf),insert('529.982.247-25')]);expect(result.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(result.filter(r=>r.status==='rejected')).toHaveLength(1);expect(await payments(w)).toHaveLength(1);});
  it("Pix CNPJ de outra empresa exige revisão mesmo com chave estruturalmente válida",async()=>{const id=await submission(pj({pj_pix_key:'33000167000101'}));await expect(review(id)).rejects.toThrow('cnpj_conflict');await emptyWrites(id);});
  it("legado has_cnpj nulo ou vazio é seguro",async()=>{for(const value of [null,'']){const w=await review(await submission({...base,has_cnpj:value}));expect(w).toBeTruthy();}const [r]=await sql`SELECT has_cnpj FROM workers`;expect(r.has_cnpj).toBe(false);});
  it("preserva documento vigente legado sem tipo canônico",async()=>{const w=await worker();await sql`INSERT INTO worker_documents(worker_id,document_type,file_path,is_current,status) VALUES (${w},'rg','synthetic/legacy.pdf',true,'approved')`;await review(await submission(base,[{code:'rg',path:'synthetic/new.pdf',size:10}]));const rows=await sql`SELECT file_path,is_current FROM worker_documents WHERE worker_id=${w} ORDER BY file_path`;expect(rows).toEqual([{file_path:'synthetic/legacy.pdf',is_current:true},{file_path:'synthetic/new.pdf',is_current:false}]);});
  it("aprova CNPJ alfanumérico sem perder letras no titular",async()=>{const rows=await payments(await review(await submission(pj({cnpj:'12.ABC.345/01DE-35',pj_pix_key:'12ABC34501DE35'}))));expect(rows[1].holder_document).toBe('12ABC34501DE35');expect(rows[1].pix_key).toBe('12ABC34501DE35');});
});
