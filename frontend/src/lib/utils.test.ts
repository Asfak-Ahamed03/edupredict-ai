import { describe, expect, it } from "vitest";
import { DRIVER, formatProb, initials, pct, riskRange } from "./utils";

describe("formatProb", () => {
  it("never claims certainty about a person", () => {
    expect(formatProb(0.9965)).toBe(">99%");
    expect(formatProb(0.003)).toBe("<1%");
  });
  it("rounds everything else to a whole percent", () => {
    expect(formatProb(0.466)).toBe("47%");
    expect(formatProb(0.01)).toBe("1%");
  });
});

describe("riskRange", () => {
  const t = { review: 0.255, high: 0.466 };
  it("describes each band with the model's own cut-offs", () => {
    expect(riskRange("high", t)).toBe("Estimated risk of 47% or more");
    expect(riskRange("medium", t)).toBe("Estimated risk from 26% to 47%");
    expect(riskRange("low", t)).toBe("Estimated risk under 26%");
  });
});

describe("small formatters", () => {
  it("builds initials from up to two words", () => {
    expect(initials("Kasun Fernando")).toBe("KF");
    expect(initials("  Amaya  ")).toBe("A");
    expect(initials("Dr. Malini Perera")).toBe("DM");
  });
  it("shows a dash for missing percentages", () => {
    expect(pct(null)).toBe("—");
    expect(pct(53.04)).toBe("53%");
  });
  it("has a plain-language driver for every model feature label", () => {
    expect(Object.keys(DRIVER)).toHaveLength(6);
    expect(DRIVER["Recent performance trend"]).toBe("Declining scores");
  });
});
