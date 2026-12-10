import { describe, expect, it } from "vitest";
import { niceTicks } from "../src/ui/ticks";

// Valori attesi calcolati con getNiceTickValues di recharts 3.10 (tickCount 5, adaptive).
describe("niceTicks", () => {
  it("riproduce le tacche di recharts", () => {
    expect(niceTicks(1871.38)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(100)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(0.37)).toEqual([0, 0.095, 0.19, 0.285, 0.38]);
    expect(niceTicks(123456)).toEqual([0, 35000, 70000, 105000, 140000]);
    expect(niceTicks(33.3)).toEqual([0, 9, 18, 27, 36]);
    expect(niceTicks(999)).toEqual([0, 250, 500, 750, 1000]);
    expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4]);
  });
});
