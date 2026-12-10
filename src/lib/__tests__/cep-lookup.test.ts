import { describe, it, expect } from "vitest";
import { lookupCep, fillEmpty } from "../cep-lookup";

describe("cep lookup", () => {
  it("fills neighborhood, city and UF from a valid CEP", async () => {
    const f = (async () => new Response(JSON.stringify({ street: "Rua A", neighborhood: "Centro", city: "Recife", state: "pe" }))) as any;
    expect(await lookupCep("50010-000", f)).toEqual({ street: "Rua A", neighborhood: "Centro", city: "Recife", state: "PE" });
  });
  it("ignores incomplete CEPs", async () => { expect(await lookupCep("5001")).toBeNull(); });
  it("never overwrites typed fields", () => {
    expect(fillEmpty({ city: "Olinda", neighborhood: "" }, { city: "Recife", neighborhood: "Centro" })).toEqual({ city: "Olinda", neighborhood: "Centro" });
  });
});
