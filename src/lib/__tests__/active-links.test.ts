import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { activeLinkWorkerIds } from "@/lib/active-links";

const row = (worker_id: string, groupStatus: string, status: string | null = "active", deleted_at: string | null = null) =>
  ({ worker_id, status, link_groups: { status: groupStatus, deleted_at } });

describe("vínculo ativo do trabalhador", () => {
  it("vínculo encerrado, concluído, cancelado ou em rascunho não marca a pessoa como vínculo ativo", () => {
    const ids = activeLinkWorkerIds([
      row("a", "terminated"), row("b", "completed"), row("c", "cancelled"), row("d", "draft"),
    ]);
    expect(ids.size).toBe(0);
  });

  it("vínculo aberto com participação ativa marca a pessoa", () => {
    expect([...activeLinkWorkerIds([row("a", "active"), row("b", "active", null)])].sort()).toEqual(["a", "b"]);
  });

  it("quem saiu de um vínculo aberto não conta", () => {
    expect(activeLinkWorkerIds([row("a", "active", "terminated"), row("b", "active", "cancelled")]).size).toBe(0);
  });

  it("basta um vínculo aberto entre vários encerrados", () => {
    expect([...activeLinkWorkerIds([row("a", "completed"), row("a", "active"), row("a", "terminated")])]).toEqual(["a"]);
  });

  it("vínculo excluído não conta", () => {
    expect(activeLinkWorkerIds([row("a", "active", "active", "2026-01-01T00:00:00Z")]).size).toBe(0);
  });
});
