import { describe, it, expect } from "vitest";
import { classifyExpiries } from "@/lib/sst/expiry-alert";
const r = (expires_at: string) => ({ worker_id: expires_at, full_name: "x", nr_code: "NR10", expires_at });
describe("alerta de vencimento de NR", () => {
  it("separa vencidas e a vencer em até 30 dias", () => {
    const { expired, expiring } = classifyExpiries([r("2026-10-14"), r("2027-01-01"), r("2027-01-08"), r("2027-01-09"), r("2026-12-09")], "2026-12-09");
    expect(expired.map((x) => x.expires_at)).toEqual(["2026-10-14"]);
    expect(expiring.map((x) => x.expires_at)).toEqual(["2026-12-09", "2027-01-01", "2027-01-08"]);
  });
});
