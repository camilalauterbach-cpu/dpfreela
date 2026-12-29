import { beforeEach, describe, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { fetchLinkComplianceList } from "../useLinkComplianceList";
beforeEach(() => rpc.mockReset());
describe("Lista de vínculos ativos", () => {
  it("consulta páginas de 20 sem modificar filtros", async () => {
    rpc.mockResolvedValue({ data: { items: [], total: 24 }, error: null });
    await fetchLinkComplianceList({ compliance: "bloqueado", search: "Ana", offset: 20 });
    expect(rpc).toHaveBeenCalledWith("list_link_compliance", {
      p_compliance: "bloqueado", p_search: "Ana", p_doc_code: null, p_job_role_id: null, p_limit: 20, p_offset: 20,
    });
  });
  it("mantém os mesmos filtros em páginas de exportação", async () => {
    rpc.mockResolvedValue({ data: { items: [], total: 0 }, error: null });
    await fetchLinkComplianceList({ doc: "NR06", jobRoleId: "cargo", limit: 200, offset: 200 });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_doc_code: "NR06", p_job_role_id: "cargo", p_limit: 200, p_offset: 200 });
  });
  it("não trata falha de leitura como lista vazia", async () => {
    const error = new Error("Falha de acesso"); rpc.mockResolvedValue({ data: null, error });
    await expect(fetchLinkComplianceList({})).rejects.toThrow("Falha de acesso");
  });
});
