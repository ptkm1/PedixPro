import { describe, expect, it } from "vitest";
import {
  currentMonthKey,
  monthWindow,
  previousMonthKey,
} from "./monthly-insight-period.js";

const TZ = "America/Sao_Paulo";

describe("mês civil do insight", () => {
  it("usa o mês anterior no fuso de São Paulo", () => {
    const now = new Date("2026-12-09T15:00:00.000Z");
    expect(currentMonthKey(now, TZ)).toBe("2026-12");
    expect(previousMonthKey(now, TZ)).toBe("2026-11");
  });

  it("vira o ano em janeiro", () => {
    const now = new Date("2026-01-01T05:00:00.000Z");
    expect(previousMonthKey(now, TZ)).toBe("2025-12");
  });

  it("fecha o mês no fuso, não em UTC", () => {
    const window = monthWindow("2026-11", TZ);
    expect(window.start.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-12-01T02:59:59.999Z");
    expect(window.periodLabel).toMatch(/novembro de 2026/i);
  });
});
