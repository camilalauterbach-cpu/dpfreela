import { describe, expect, it } from "vitest";
import { linkPaymentNet } from "../WorkerLinkPaymentDialog";

describe("pagamento por vínculo", () => {
  it("calcula o líquido com base, extras, bônus e descontos", () => {
    expect(linkPaymentNet(100, 20, 30, 10)).toBe(140);
  });

  it("não mistura descontos com acréscimos", () => {
    expect(linkPaymentNet(250, 0, 0, 50)).toBe(200);
  });
});
