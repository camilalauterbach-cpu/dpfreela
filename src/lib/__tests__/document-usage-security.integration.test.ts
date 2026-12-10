import { beforeAll, afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { readFileSync } from "node:fs";

const enabled = process.env.SECURITY_ISOLATED_PG === "1";
const sql = postgres({ host: "127.0.0.1", port: 55439, database: "postgres", username: "nobody", password: "", ssl: false, max: 1, onnotice: () => {} });
const staff = "10000000-0000-4000-8000-000000000001";
const outsider = "10000000-0000-4000-8000-000000000002";
async function readCounts(user: string) {
  return sql.begin(async tx => {
    await tx`SET LOCAL ROLE authenticated`;
    await tx`SELECT set_config('request.jwt.claim.sub',${user},true)`;
    return tx`SELECT * FROM public.document_type_usage_counts()`;
  });
}
describe.skipIf(!enabled)("contagens de documentos PostgreSQL isolado", () => {
  beforeAll(async () => {
    const [host] = await sql`SELECT inet_server_port() AS port, current_user AS user`;
    if (host.port !== 55439 || host.user !== "nobody") throw new Error("Ambiente não isolado");
    await sql.unsafe("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;");
    await sql.unsafe(readFileSync("tests/approval/baseline.sql", "utf8"));
    await sql.unsafe("CREATE TABLE public.employment_link_documents (id uuid DEFAULT gen_random_uuid(), employment_link_id uuid, document_type text, deleted_at timestamptz);");
    await sql.unsafe(readFileSync("drizzle/migrations/0015_protect_document_usage_counts.sql", "utf8"));
    await sql`INSERT INTO document_types(code,name,category) VALUES ('rg','Documento Fictício','personal')`;
    const [w] = await sql`INSERT INTO workers(full_name,cpf) VALUES ('Pessoa Fictícia','52998224725') RETURNING id`;
    await sql`INSERT INTO worker_documents(worker_id,document_type,document_type_id) SELECT ${w.id},'rg',id FROM document_types`;
  });
  afterAll(async () => { await sql.end(); });
  it("conta autenticada sem papel não consulta dados internos", async () => {
    await expect(readCounts(outsider)).rejects.toThrow("forbidden");
  });
  it("visitante não executa função", async () => {
    await expect(sql.begin(async tx => {
      await tx`SET LOCAL ROLE anon`;
      return tx`SELECT * FROM public.document_type_usage_counts()`;
    })).rejects.toThrow("permission denied");
  });
  it.each(["admin", "manager", "operator", "viewer"])("preserva leitura da equipe %s", async role => {
    await sql`DELETE FROM user_roles WHERE user_id=${staff}`;
    await sql`INSERT INTO user_roles(user_id,role) VALUES (${staff},${role}::app_role)`;
    const rows = await readCounts(staff);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].worker_count)).toBe(1);
    expect(Number(rows[0].link_count)).toBe(0);
  });
});