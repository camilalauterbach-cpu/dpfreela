// Q-024-D-UI-MULTIPLE — Testes unitários do read model unificado.
// Cobre: sourceConflict, validity_unknown (SST e worker_documents),
// integrityConflict, e ausência de contaminação entre fontes.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// ---- Mocks -----------------------------------------------------------------
const sstRows: { current: any[] } = { current: [] };
const docRows: { current: any[] } = { current: [] };

vi.mock("@/integrations/supabase/client", () => {
  const build = (table: string) => {
    const state: { filters: Record<string, unknown> } = { filters: { table } };
    const chain: any = {
      select: () => chain,
      eq: (column: string, value: unknown) => {
        state.filters[column] = value;
        return chain;
      },
      is: () => chain,
      in: () => chain,
      order: () => chain,
      then: (resolve: any) => {
        const rows = table === "worker_sst_qualifications_current"
          ? sstRows.current
          : docRows.current.filter((row) =>
              Object.entries(state.filters).every(([column, value]) =>
                column === "table" || row[column] === value,
              ),
            );
        return Promise.resolve({ data: rows, error: null }).then(resolve);
      },
    };
    return chain;
  };
  return { supabase: { from: (t: string) => build(t) } };
});

vi.mock("@/hooks/useWorkerQualificationTypes", () => ({
  useWorkerQualificationTypes: () => ({
    data: [
      {
        documentTypeId: "dt-nr18",
        code: "NR18",
        normalizedCode: "NR18",
        name: "NR-18",
        category: "sst_nr",
        isActive: true,
        storageScope: "worker",
        storageFlow: "worker_sst_qualifications",
        displayOrder: 0,
        hasExpiration: true,
        defaultValidityDays: 730,
        validityMode: null,
        validityValue: null,
        validityUnit: null,
        selectable: true,
        searchText: "nr18",
      },
      {
        documentTypeId: "dt-aso",
        code: "ASO",
        normalizedCode: "ASO",
        name: "ASO",
        category: "sst_aso",
        isActive: true,
        storageScope: "worker",
        storageFlow: "worker_documents",
        displayOrder: 1,
        hasExpiration: true,
        defaultValidityDays: 365,
        validityMode: null,
        validityValue: null,
        validityUnit: null,
        selectable: true,
        searchText: "aso",
      },
    ],
    isLoading: false,
    error: null,
  }),
}));

import { useWorkerQualificationsUnified } from "../useWorkerQualificationsUnified";

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => {
  sstRows.current = [];
  docRows.current = [];
});

describe("useWorkerQualificationsUnified", () => {
  it("classifica SST sem expires_at e sem validity=no_expiry como validity_unknown", async () => {
    sstRows.current = [
      {
        id: "sst-1",
        worker_id: "w-1",
        document_type_id: "dt-nr18",
        nr_code: "NR18",
        issued_at: "2026-01-01",
        expires_at: null,
        validity_status: "unknown",
        document_status: "ok",
        document_url: "sst/w-1/NR18/x.pdf",
        expiration_status: null,
      },
    ];
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data[0].status).toBe("validity_unknown");
    expect(result.current.data[0].source).toBe("sst");
    expect(result.current.data[0].sourceConflict).toBe(false);
  });

  it("classifica worker_documents sem datas como validity_unknown", async () => {
    docRows.current = [
      {
        id: "doc-1",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: true,
        status: "ok",
        file_path: "docs/w-1/aso.pdf",
        issue_date: null,
        expiry_date: null,
      },
    ];
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data[0].status).toBe("validity_unknown");
    expect(result.current.data[0].source).toBe("worker_documents");
    expect(result.current.data[0].category).toBe("sst_aso");
  });

  it("sinaliza sourceConflict quando mesmo document_type_id existe em ambas as fontes", async () => {
    sstRows.current = [
      {
        id: "sst-x",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        nr_code: "ASO",
        issued_at: "2026-01-01",
        expires_at: "2027-01-01",
        validity_status: "has_expiry",
        document_status: "ok",
        document_url: "sst/w-1/aso/x.pdf",
        expiration_status: "valid",
      },
    ];
    docRows.current = [
      {
        id: "doc-x",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: true,
        status: "ok",
        file_path: "docs/w-1/aso.pdf",
        issue_date: "2026-01-05",
        expiry_date: "2027-01-05",
      },
    ];
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(2);
    for (const r of result.current.data) expect(r.sourceConflict).toBe(true);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("integrityConflict=true quando há duas linhas SST vigentes do mesmo tipo", async () => {
    sstRows.current = [
      { id: "a", worker_id: "w-1", document_type_id: "dt-nr18", nr_code: "NR18", issued_at: "2026-01-01", expires_at: "2027-01-01", validity_status: "has_expiry", document_status: "ok", document_url: "u1", expiration_status: "valid" },
      { id: "b", worker_id: "w-1", document_type_id: "dt-nr18", nr_code: "NR18", issued_at: "2026-06-01", expires_at: "2027-06-01", validity_status: "has_expiry", document_status: "ok", document_url: "u2", expiration_status: "valid" },
    ];
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(2);
    for (const r of result.current.data) expect(r.integrityConflict).toBe(true);
  });

  it("ignora o ASO antigo vencido quando o vigente vence em até 30 dias", async () => {
    const warningDate = new Date();
    warningDate.setDate(warningDate.getDate() + 10);
    docRows.current = [
      {
        id: "aso-antigo",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: false,
        status: "approved",
        file_path: "docs/w-1/aso-antigo.pdf",
        issue_date: "2019-01-01",
        expiry_date: "2020-01-01",
      },
      {
        id: "aso-vigente",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: true,
        status: "approved",
        file_path: "docs/w-1/aso-vigente.pdf",
        issue_date: "2026-01-01",
        expiry_date: warningDate.toISOString().slice(0, 10),
      },
    ];
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data[0].id).toBe("aso-vigente");
    expect(result.current.data[0].status).toBe("warning");
  });

  it("mantém o ASO vigente vencido mesmo quando um antigo ainda teria validade", async () => {
    docRows.current = [
      {
        id: "aso-antigo-valido",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: false,
        status: "approved",
        file_path: "docs/w-1/aso-antigo.pdf",
        issue_date: "2025-01-01",
        expiry_date: "2099-01-01",
      },
      {
        id: "aso-vigente-vencido",
        worker_id: "w-1",
        document_type_id: "dt-aso",
        is_current: true,
        status: "approved",
        file_path: "docs/w-1/aso-vigente.pdf",
        issue_date: "2019-01-01",
        expiry_date: "2020-01-01",
      },
    ];
    const { result } = renderHook(() => useWorkerQualificationsUnified("w-1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data[0].id).toBe("aso-vigente-vencido");
    expect(result.current.data[0].status).toBe("expired");
  });
});
