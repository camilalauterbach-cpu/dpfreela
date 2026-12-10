import { describe, expect, it } from "vitest";
import { buildRegistrationReview } from "../../../supabase/functions/_shared/registration-review";

const submission = {
  full_name: "Maria da Silva",
  cpf_normalized: "12345678901",
  data: {
    birth_date: "1990-01-02", mother_name: "Ana Souza", phone_main: "(85) 99999-0000",
    email: "MARIA@EXEMPLO.COM", cnpj: "12.345.678/0001-90", zip_code: "60000-000",
    pf_method_type: "pix", pix_key_type: "cpf", pix_key: "123.456.789-01",
  },
};

const worker = {
  id: "11111111-1111-1111-1111-111111111111", full_name: "MARIA DA SILVA", cpf_normalized: "123.456.789-01",
  birth_date: "1990-01-02", mother_name: "Ana Souza", phone_main: "85999990000", email: "maria@exemplo.com",
  cnpj: "12345678000190", zip_code: "60000000",
  payment_methods: [{ owner_type: "pf", method_type: "pix", pix_key_type: "cpf", pix_key: "12345678901" }],
};

describe("análise automática de pré-cadastro", () => {
  it("não aponta divergência por pontuação, acentos ou maiúsculas", () => {
    const review = buildRegistrationReview(submission, [worker]);
    expect(review.result.divergences).toEqual([]);
    expect(review.result.duplicates[0].likelihood).toBe("alta");
  });

  it("aponta CPF idêntico com nome diferente como divergência crítica", () => {
    const review = buildRegistrationReview({ ...submission, full_name: "Maria Souza" }, [worker]);
    expect(review.result.risk).toBe("alto");
    expect(review.result.divergences).toContainEqual(expect.objectContaining({ field: "Nome completo", severity: "critica" }));
  });

  it("pode ser repetida sem limite e produz o mesmo resultado sem serviço externo", () => {
    const first = buildRegistrationReview(submission, [worker]);
    const second = buildRegistrationReview(submission, [worker]);
    expect(second).toEqual(first);
  });

  it("compara Pix PF e PJ pelos valores normalizados", () => {
    const changed = { ...submission, data: { ...submission.data, pix_key: "987.654.321-00" } };
    const review = buildRegistrationReview(changed, [worker]);
    expect(review.result.divergences).toContainEqual(expect.objectContaining({ field: "Chave Pix PF" }));
  });
});
