import { describe, it, expect, vi } from "vitest";
import { lookupCep, fillEmpty } from "../cep-lookup";

describe("cep lookup", () => {
  it("uses the free public endpoint without credentials and reuses the response", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ street: "Praça da Sé", neighborhood: "Sé", city: "São Paulo", state: "SP" })));
    await lookupCep("01001-000", fetcher);
    await lookupCep("01001000", fetcher);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith("https://brasilapi.com.br/api/cep/v1/01001000");
  });
  it("fills neighborhood, city and UF from a valid CEP", async () => {
    const f = (async () => new Response(JSON.stringify({ street: "Rua A", neighborhood: "Centro", city: "Recife", state: "pe" }))) as any;
    expect(await lookupCep("50010-000", f)).toEqual({ street: "Rua A", neighborhood: "Centro", city: "Recife", state: "PE" });
  });
  it("ignores incomplete CEPs", async () => { expect(await lookupCep("5001")).toBeNull(); });
  it("never overwrites typed fields", () => {
    expect(fillEmpty({ city: "Olinda", neighborhood: "" }, { city: "Recife", neighborhood: "Centro" })).toEqual({ city: "Olinda", neighborhood: "Centro" });
  });
});
