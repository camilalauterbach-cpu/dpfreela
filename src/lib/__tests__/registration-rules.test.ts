import { describe, it, expect } from "vitest";
import { isFullName, normalizePixKey, isValidPixKey } from "@/lib/registration-rules";

describe("nome completo do pai/mãe", () => {
  it("recusa só o primeiro nome", () => { expect(isFullName("Leysle")).toBe(false); expect(isFullName("João")).toBe(false); });
  it("aceita nome e sobrenome", () => { expect(isFullName("Maria da Silva")).toBe(true); expect(isFullName("João Nunes")).toBe(true); });
});

describe("chave Pix", () => {
  it("CNPJ com e sem pontos é a mesma chave", () => {
    expect(normalizePixKey("cnpj", "67.649.557/0001-29")).toBe(normalizePixKey("cnpj", "67649557000129"));
  });
  it("valida pelo tipo escolhido", () => {
    expect(isValidPixKey("cpf", "027.098.113-67")).toBe(true);
    expect(isValidPixKey("cnpj", "027.098.113-67")).toBe(false);
    expect(isValidPixKey("email", "a@b.com")).toBe(true);
    expect(isValidPixKey("phone", "(85) 98715-2077")).toBe(true);
    expect(isValidPixKey("random", "abc")).toBe(false);
  });
});
