import { expect, test } from "vitest";
import { chooseColorAtRandom } from "../src/color-assignment.ts";

const DRAWS = 10_000;

test("either Color is equally likely", () => {
  const colors = Array.from({ length: DRAWS }, chooseColorAtRandom);

  const blackShare = colors.filter((color) => color === "black").length / DRAWS;
  expect(blackShare).toBeGreaterThan(0.45);
  expect(blackShare).toBeLessThan(0.55);
});
