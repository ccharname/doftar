import { describe, expect, it } from "vitest";
import { hasCJK, pinyinInitials } from "./pinyin";
import { matchScore } from "./palette";

describe("pinyinInitials", () => {
  it("extracts initials for Chinese phrases and mixed filenames", () => {
    expect(pinyinInitials("和玉资本")).toBe("hyzb");
    expect(pinyinInitials("瑞心智能")).toBe("rxzn");
    expect(pinyinInitials("商业计划书")).toBe("syjhs");
    expect(pinyinInitials("阿波罗")).toBe("abl");
    expect(pinyinInitials("七他西")).toBe("qtx");
    expect(pinyinInitials("2026和玉BP.pdf")).toBe("2026hybppdf");
  });

  it("returns empty string for non-CJK labels", () => {
    expect(hasCJK("report.pdf")).toBe(false);
    expect(pinyinInitials("report.pdf")).toBe("");
  });
});

describe("matchScore with pinyin", () => {
  it("matches Chinese labels by pinyin initials", () => {
    expect(matchScore("hyzb", "和玉资本")).toBeGreaterThan(0);
    expect(matchScore("rx", "瑞心智能")).toBeGreaterThan(0);
  });
});
