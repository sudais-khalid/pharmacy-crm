import { describe, expect, it } from "vitest";
import { dmyToIso, isoToDmy } from "@/components/ui/date-input";

describe("day/month/year date fields", () => {
  it("reads what people type, day first", () => {
    expect(dmyToIso("04/12/2026")).toBe("2026-12-04");
    expect(dmyToIso("4/12/2026")).toBe("2026-12-04");
    expect(dmyToIso("04-12-26")).toBe("2026-12-04");
    expect(dmyToIso("04.12.2026")).toBe("2026-12-04");
    expect(dmyToIso("04122026")).toBe("2026-12-04");
    expect(dmyToIso(" 1/1/2027 ")).toBe("2027-01-01");
  });
  it("refuses dates that do not exist and month-first mistakes", () => {
    expect(dmyToIso("31/02/2026")).toBeNull();
    expect(dmyToIso("12/31/2026")).toBeNull();
    expect(dmyToIso("2026-12-04")).toBeNull();
    expect(dmyToIso("")).toBeNull();
  });
  it("shows a stored date day first", () => {
    expect(isoToDmy("2026-12-04")).toBe("04/12/2026");
    expect(isoToDmy("")).toBe("");
  });
});
