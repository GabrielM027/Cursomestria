import { describe, expect, it } from "vitest";
import { buildCopaFixturePlan } from "./amigosData";
import { getCopaFinalFormat } from "./copaFormat";

describe("formato da final da Copa", () => {
  const entrants = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    seed: i + 1,
  }));
  it("gera jogo único sem mudar as outras fases ou a data da primeira final", () => {
    const two = buildCopaFixturePlan(entrants, "2026-10-04");
    const single = buildCopaFixturePlan(
      entrants,
      "2026-10-04",
      false,
      Math.random,
      "single"
    );
    expect(single).toEqual(two.slice(0, 7));
    expect(single.filter(f => f.stage === "final")).toHaveLength(1);
  });
  it("mantém o formato ao recalcular classificados do rascunho", () => {
    const swapped = entrants.map(e => ({ ...e, seed: 9 - e.seed }));
    const format = getCopaFinalFormat({ finalFormat: "single" });
    const plan = buildCopaFixturePlan(
      swapped,
      "2026-10-04",
      false,
      Math.random,
      format
    );
    expect(plan).toHaveLength(7);
    expect(plan[0]).toMatchObject({ homeEntrantId: 8, awayEntrantId: 1 });
  });
  it("identifica formatos antigos pelo número de finais", () => {
    expect(getCopaFinalFormat({}, [{ stage: "final" }])).toBe("single");
    expect(
      getCopaFinalFormat({}, [{ stage: "final" }, { stage: "final" }])
    ).toBe("two_legged");
    expect(getCopaFinalFormat({ finalFormat: "single" }, [])).toBe("single");
  });
});
