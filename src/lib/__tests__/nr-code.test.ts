import { describe, it, expect } from "vitest";
import { canonicalNrCode } from "@/lib/sst/nr-code";
describe("código canônico de NR", () => {
  it("unifica as diferentes escritas", () => {
    for (const v of ["NR-6", "nr06", "NR 06", "NR-06", "NR6"]) expect(canonicalNrCode(v)).toBe("NR06");
    expect(canonicalNrCode("NR-10")).toBe("NR10");
    expect(canonicalNrCode("nr 35")).toBe("NR35");
  });
});
