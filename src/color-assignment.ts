import { randomInt } from "node:crypto";
import type { Color } from "./challenge.ts";

const COLORS: Color[] = ["black", "white"];

export function chooseColorAtRandom(): Color {
  return COLORS[randomInt(COLORS.length)];
}
