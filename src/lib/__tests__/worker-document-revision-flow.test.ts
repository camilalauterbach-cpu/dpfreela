import { describe, expect, it } from "vitest";
import { shouldOpenWorkerDocumentRevisionPanel } from "../worker-document-revision-flow";

describe("shouldOpenWorkerDocumentRevisionPanel", () => {
  it("abre o ASO no painel com revisão vigente e histórico", () => {
    expect(shouldOpenWorkerDocumentRevisionPanel("sst_aso")).toBe(true);
  });

  it("mantém documentos comuns no checklist legado", () => {
    expect(shouldOpenWorkerDocumentRevisionPanel("personal_document")).toBe(false);
  });

  it("mantém o painel como fallback para um tipo fora do checklist", () => {
    expect(shouldOpenWorkerDocumentRevisionPanel(null)).toBe(true);
  });
});
