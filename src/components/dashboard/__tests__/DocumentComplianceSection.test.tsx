import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { DocumentComplianceSection } from "../DocumentComplianceSection";
vi.mock("@/hooks/useDocumentComplianceSummary", () => ({
  useDocumentComplianceSummary: () => ({
    data: { warning_days: 30, totals: { workers: 134, links: 24, aptos: 7, atencao: 4, bloqueados: 13 }, top_pending: [], by_role: [] },
    isLoading: false, isError: false, refetch: vi.fn(), isFetching: false,
  }),
}));
afterEach(cleanup);
function Location() { return <output aria-label="Página atual">{useLocation().pathname}{useLocation().search}</output>; }
function setup() { render(<MemoryRouter><DocumentComplianceSection /><Location /></MemoryRouter>); }
describe("Separação da base e operação na conformidade", () => {
  it("não trata o total da base como vínculos avaliados", () => {
    setup();
    expect(screen.getByRole("button", { name: "Todos os trabalhadores cadastrados 134" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vínculos ativos avaliados 24" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "13 Bloqueados" })).toBeInTheDocument();
  });
  it("abre a base completa sem filtro de conformidade", () => {
    setup(); fireEvent.click(screen.getByRole("button", { name: "Todos os trabalhadores cadastrados 134" }));
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/workers");
  });
  it("abre a avaliação de vínculos separadamente", () => {
    setup(); fireEvent.click(screen.getByRole("button", { name: "Vínculos ativos avaliados 24" }));
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/compliance");
  });
  it("mantém o filtro no atalho de bloqueados", () => {
    setup(); fireEvent.click(screen.getByRole("button", { name: "13 Bloqueados" }));
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/compliance?compliance=bloqueado");
  });
});
