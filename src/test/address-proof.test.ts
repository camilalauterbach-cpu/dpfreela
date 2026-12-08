import { describe, it, expect } from "vitest";
import { isAddressFilled } from "@/hooks/useWorkerDocVisibility";

describe("endereço substitui comprovante de residência", () => {
  it("aceita quando endereço, cidade e UF estão preenchidos", () => {
    expect(isAddressFilled({ address: "Rua A, 10", city: "Recife", state: "PE" })).toBe(true);
  });
  it("não aceita sem endereço", () => {
    expect(isAddressFilled({ address: " ", city: "Recife", state: "PE" })).toBe(false);
  });
});
