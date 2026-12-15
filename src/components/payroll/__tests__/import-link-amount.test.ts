import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { linkAmount } from "../ImportLinksDialog";

describe("valor importado para o lote de pagamento", () => {
  it("usa o cachê combinado na alocação do grupo, mesmo com o vínculo sem valor", () => {
    expect(linkAmount({ daily_rate: null, fixed_salary: null }, { remuneration_type: "cache", daily_rate: 500 })).toBe(500);
  });

  it("usa o salário fixo quando a remuneração é fixa", () => {
    expect(linkAmount({}, { remuneration_type: "fixed", fixed_salary: 3000, daily_rate: null })).toBe(3000);
  });

  it("não transforma valor por hora em total do pagamento", () => {
    expect(linkAmount({}, { remuneration_type: "hourly", hourly_rate: 12.73, daily_rate: null })).toBe(0);
  });

  it("cai para o valor do vínculo quando não há alocação", () => {
    expect(linkAmount({ daily_rate: 200 }, undefined)).toBe(200);
  });
});
