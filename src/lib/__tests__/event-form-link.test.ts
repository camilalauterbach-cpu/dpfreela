import { describe, expect, it } from "vitest";
import { eventFormPath, eventFormTitle, slugifyEventName, tokenFromRef } from "../event-form-link";

const TOKEN = "c656aedbe6914fc1d9f3beadbebb0b832691";

describe("slugifyEventName", () => {
  it("removes accents, spaces and symbols", () => {
    expect(slugifyEventName("RÉVEILLON DE FORTALEZA")).toBe("reveillon-de-fortaleza");
    expect(slugifyEventName("Feira do Livramento — 2026")).toBe("feira-do-livramento-2026");
    expect(slugifyEventName(" _show  case  ")).toBe("show-case");
  });

  it("caps the slug length", () => {
    expect(slugifyEventName("a".repeat(80)).length).toBeLessThanOrEqual(48);
  });

  it("returns empty for a name with no letters or digits", () => {
    expect(slugifyEventName("!!! ???")).toBe("");
  });
});

describe("eventFormPath", () => {
  it("puts the event name before the token", () => {
    expect(eventFormPath("RÉVEILLON DE FORTALEZA", TOKEN)).toBe(`/cadastro/reveillon-de-fortaleza-${TOKEN}`);
  });

  it("falls back to the bare token when there is no usable name", () => {
    expect(eventFormPath(null, TOKEN)).toBe(`/cadastro/${TOKEN}`);
    expect(eventFormPath("!!!", TOKEN)).toBe(`/cadastro/${TOKEN}`);
  });
});

describe("tokenFromRef", () => {
  it("reads the token from a named link", () => {
    expect(tokenFromRef(`reveillon-de-fortaleza-${TOKEN}`)).toBe(TOKEN);
  });

  it("reads the token from an old bare-token link", () => {
    expect(tokenFromRef(TOKEN)).toBe(TOKEN);
  });

  it("keeps an unknown value untouched", () => {
    expect(tokenFromRef("something-else")).toBe("something-else");
  });
});

describe("eventFormTitle", () => {
  it("names the event in the tab title", () => {
    expect(eventFormTitle("RÉVEILLON DE FORTALEZA")).toBe("Cadastro — RÉVEILLON DE FORTALEZA · DPfreela");
  });

  it("uses a generic title before the event is known", () => {
    expect(eventFormTitle(null)).toBe("Cadastro · DPfreela");
  });
});
