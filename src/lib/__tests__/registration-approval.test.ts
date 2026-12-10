import { describe, expect, it } from "vitest";
import { approvalError } from "../registration-approval";
import { isValidCnpj, isValidPixKey, normalizePixKey } from "../registration-rules";

describe("regras de aprovação", () => {
  it("recusa CPF com dígitos verificadores inválidos", () => { expect(isValidPixKey("cpf", "52998224724")).toBe(false); });
  it("recusa CNPJ com dígitos verificadores inválidos", () => { expect(isValidPixKey("cnpj", "04252011000111")).toBe(false); });
  it("aceita CNPJ alfanumérico e mantém letras", () => { expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true); expect(normalizePixKey("cnpj", "12.abc.345/01de-35")).toBe("12ABC34501DE35"); });
  it("telefone brasileiro usa o mesmo código de país", () => { expect(normalizePixKey("phone", "(85) 99999-0000")).toBe("+5585999990000"); expect(normalizePixKey("phone", "+55 85 99999-0000")).toBe("+5585999990000"); });
  it("UUID usa caixa baixa e hífens canônicos", () => { expect(normalizePixKey("random", "ABCDEF1234564789ABCD1234567890AB")).toBe("abcdef12-3456-4789-abcd-1234567890ab"); });
  it("nunca expõe mensagens técnicas não reconhecidas", () => { const result = approvalError({ message: 'violates constraint secret_table details postgres' }); expect(result).not.toContain('secret_table'); expect(result).not.toContain('postgres'); });
});