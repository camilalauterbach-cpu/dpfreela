import { describe, expect, it } from "vitest";
import { cnpjDeclarationError, hasCompleteCnpjDeclaration } from "@/lib/worker-cnpj";

describe("mandatory worker CNPJ declaration", () => {
  it("requires a CNPJ or explicit no in manual registrations", () => {
    expect(cnpjDeclarationError("", "")).not.toBeNull();
  });
  it("accepts explicit no without a number", () => {
    expect(cnpjDeclarationError("no", "")).toBeNull();
  });
  it("requires a valid number when the person has CNPJ", () => {
    expect(cnpjDeclarationError("yes", "")).not.toBeNull();
    expect(cnpjDeclarationError("yes", "11.111.111/1111-11")).not.toBeNull();
  });
  it("accepts the same CNPJ with or without punctuation", () => {
    expect(cnpjDeclarationError("yes", "04.252.011/0001-10")).toBeNull();
    expect(cnpjDeclarationError("yes", "04252011000110")).toBeNull();
  });
  it("preserves an already collected CNPJ as complete", () => {
    expect(hasCompleteCnpjDeclaration({ cnpj_declared: true, has_cnpj: true, cnpj: "04.252.011/0001-10" })).toBe(true);
  });
});