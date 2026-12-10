import { describe, it, expect } from "vitest";
import {
  computeFieldCompleteness,
  REQUIRED_FIELDS,
} from "@/lib/worker-completeness";

describe("worker-completeness (field layer)", () => {
  it("flags missing email as required, not recommended, for legacy workers", () => {
    const result = computeFieldCompleteness({ email: " " });
    expect(result.missingRequired).toContain("email");
    expect(result.missingRecommended).not.toContain("email");
  });
  it("flags a missing neighborhood as required", () => {
    expect(computeFieldCompleteness({ neighborhood: null }).missingRequired).toContain("neighborhood");
  });
  it("counts all required fields when present", () => {
    const worker: Record<string, unknown> = {};
    for (const f of REQUIRED_FIELDS) worker[f] = "x";
    worker.cnpj_declared = true;
    worker.has_cnpj = false;
    const r = computeFieldCompleteness(worker);
    expect(r.missingRequired).toEqual([]);
    expect(r.requiredFilled).toBe(r.requiredTotal);
  });

  it("flags missing required fields", () => {
    const r = computeFieldCompleteness({ full_name: "Igor" });
    expect(r.missingRequired).toContain("cpf");
    expect(r.missingRequired.length).toBeGreaterThan(0);
  });

  it("flags legacy CNPJ data not yet declared as a required field", () => {
    expect(computeFieldCompleteness({ cnpj_declared: false, has_cnpj: false }).missingRequired).toContain("cnpj_declared");
  });

  it("accepts an explicit declaration of no CNPJ", () => {
    expect(computeFieldCompleteness({ cnpj_declared: true, has_cnpj: false }).missingRequired).not.toContain("cnpj_declared");
  });

  it("requires the number when the worker declares a CNPJ", () => {
    expect(computeFieldCompleteness({ cnpj_declared: true, has_cnpj: true, cnpj: "" }).missingRequired).toContain("cnpj_declared");
  });

  it("does not export doc-completeness helpers (canonical RPC is the source)", async () => {
    const mod: Record<string, unknown> = await import("@/lib/worker-completeness");
    expect(mod.computeDocCompleteness).toBeUndefined();
    expect(mod.isDpReady).toBeUndefined();
  });
});