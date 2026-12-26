import { dryGoodsProvisionRate } from "./dry-goods-provision";

describe("dryGoodsProvisionRate", () => {
  it.each([
    ["2.5", 0.025],
    [" 002,500 ", 0.025],
    ["0,000", 0],
    ["0e15", 0],
    ["+.5", 0.005],
    ["-1.25", -0.0125],
    ["25e-1", 0.025],
    ["125", 1.25],
  ] as const)("converts the entire percentage %s to a rate", (text, rate) => {
    expect(dryGoodsProvisionRate(text)).toBe(rate);
  });

  it.each([
    null, undefined, true, 0, "", "  ", "-", ".", "0x10", "2.5%", "2,5abc",
    "2.500,00", "1,234,567", "2 500", "NaN", "Infinity", "1e", "1e309", "1e-400", "5e-324",
  ])("rejects an invalid or unrepresentable rate for %p", (value) => {
    expect(dryGoodsProvisionRate(value)).toBeNull();
  });
});
