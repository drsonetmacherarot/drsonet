import { describe, expect, it } from "vitest";
import { matchNames } from "@/lib/name-match";

const opts = ["করিম", "আব্দুল করিম", "রহিম", "করিম মিয়া"].map((name) => ({ name }));

describe("matchNames", () => {
  it("lists every name when nothing is typed", () => {
    expect(matchNames(opts, "  ")).toHaveLength(4);
  });
  it("puts names starting with the typed text first", () => {
    expect(matchNames(opts, "করি").map((o) => o.name)).toEqual([
      "করিম",
      "করিম মিয়া",
      "আব্দুল করিম",
    ]);
  });
  it("offers the other names when the box already holds a full name", () => {
    expect(matchNames(opts, "রহিম").map((o) => o.name)).toEqual([
      "করিম",
      "আব্দুল করিম",
      "করিম মিয়া",
    ]);
    expect(matchNames(opts, "করিম").map((o) => o.name)).toEqual([
      "করিম মিয়া",
      "আব্দুল করিম",
      "রহিম",
    ]);
  });
  it("caps a long list", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ name: `নাম ${i}` }));
    expect(matchNames(many, "")).toHaveLength(60);
  });
});
