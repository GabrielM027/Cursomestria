export type CopaFinalFormat = "single" | "two_legged";

export const copaFinalFormatLabels: Record<CopaFinalFormat, string> = {
  single: "Jogo único",
  two_legged: "Ida e volta",
};

// Older tournaments can still be read while the database migration is deployed.
export function getCopaFinalFormat(
  tournament: { finalFormat?: CopaFinalFormat },
  fixtures: { stage: string }[] = []
): CopaFinalFormat {
  return (
    tournament.finalFormat ??
    (fixtures.filter(fixture => fixture.stage === "final").length === 1
      ? "single"
      : "two_legged")
  );
}
