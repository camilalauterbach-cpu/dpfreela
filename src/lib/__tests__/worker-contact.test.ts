import { describe, expect, it } from "vitest";
import { hasWorkerEmail, workerContactErrors } from "../worker-contact";

const complete = { email: "pessoa@example.com", zip_code: "01001-000", address: "Praça da Sé, 1", neighborhood: "Sé", city: "São Paulo", state: "SP" };
describe("worker contact requirements", () => {
  it("flags existing records without email without modifying them", () => {
    const legacy = { email: null };
    expect(hasWorkerEmail(legacy)).toBe(false);
    expect(legacy).toEqual({ email: null });
  });
  it("requires email on save", () => { expect(workerContactErrors({ ...complete, email: " " })).toHaveProperty("email", "E-mail é obrigatório"); });
  it("requires neighborhood on save", () => { expect(workerContactErrors({ ...complete, neighborhood: " " })).toHaveProperty("neighborhood", "Bairro é obrigatório"); });
  it("requires city on save", () => { expect(workerContactErrors({ ...complete, city: "" })).toHaveProperty("city", "Cidade é obrigatória"); });
  it("requires state on save", () => { expect(workerContactErrors({ ...complete, state: " " })).toHaveProperty("state", "UF é obrigatória"); });
  it("accepts complete contact and address", () => { expect(workerContactErrors(complete)).toEqual({}); });
});