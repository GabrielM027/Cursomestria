import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  copaFinalFormatLabels,
  getCopaFinalFormat,
  type CopaFinalFormat,
} from "@/lib/copaFormat";

export function CopaFinalFormatEditor({
  tournament,
  fixtures,
  matches,
}: {
  tournament: { id: number; finalFormat?: CopaFinalFormat; updatedAt: string };
  fixtures: any[];
  matches: any[];
}) {
  const savedFormat = getCopaFinalFormat(tournament, fixtures);
  const [format, setFormat] = useState(savedFormat);
  const [homePenalty, setHomePenalty] = useState("");
  const [awayPenalty, setAwayPenalty] = useState("");
  const mutation = trpc.admin.copa.setFinalFormat.useMutation();
  const utils = trpc.useUtils();
  useEffect(() => {
    setFormat(savedFormat);
    setHomePenalty("");
    setAwayPenalty("");
  }, [tournament.id, tournament.updatedAt, savedFormat]);

  const first = fixtures.find(f => f.stage === "final" && f.slotNumber === 1);
  const second = fixtures.find(f => f.stage === "final" && f.slotNumber === 2);
  const firstMatch = matches.find(match => match.copaFixtureId === first?.id);
  const locked =
    second &&
    (second.status === "completed" ||
      second.winnerEntrantId != null ||
      second.homePenaltyScore != null ||
      second.awayPenaltyScore != null ||
      matches.some(match => match.copaFixtureId === second.id));
  const needsPenalties =
    format === "single" &&
    savedFormat !== format &&
    first?.status === "completed" &&
    firstMatch &&
    firstMatch.blackScore === firstMatch.redScore;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (
      needsPenalties &&
      (homePenalty === "" || awayPenalty === "" || homePenalty === awayPenalty)
    ) {
      toast.error("Informe os pênaltis com um vencedor definido.");
      return;
    }
    try {
      await mutation.mutateAsync({
        tournamentId: tournament.id,
        finalFormat: format,
        expectedUpdatedAt: tournament.updatedAt,
        homePenaltyScore: needsPenalties ? Number(homePenalty) : undefined,
        awayPenaltyScore: needsPenalties ? Number(awayPenalty) : undefined,
      });
      await Promise.all([
        utils.admin.data.invalidate(),
        utils.club.publicData.invalidate(),
      ]);
      toast.success("Formato salvo. O chaveamento foi atualizado.");
    } catch (error: any) {
      toast.error(error.message || "Não foi possível alterar o formato.");
    }
  };

  return (
    <section className="admin-card">
      <h2>Formato da final</h2>
      <p className="admin-muted">
        Atual: <strong>{copaFinalFormatLabels[savedFormat]}</strong>. Escolha
        como o campeão será definido.
      </p>
      <form className="admin-form" onSubmit={save}>
        <label className="admin-field">
          <span>Decisão da Copa</span>
          <select
            value={format}
            onChange={event => setFormat(event.target.value as CopaFinalFormat)}
            disabled={Boolean(locked) || mutation.isPending}
          >
            <option value="single">Jogo único</option>
            <option value="two_legged">Ida e volta</option>
          </select>
        </label>
        <p className="admin-muted">
          {format === "single"
            ? "Uma partida decide o campeão. Em caso de empate, a decisão será nos pênaltis."
            : "O campeão será definido pela soma dos placares dos dois jogos. Em caso de empate no agregado, haverá pênaltis na volta."}
        </p>
        {format !== savedFormat && (
          <p className="admin-muted">
            {format === "single"
              ? first?.status === "completed"
                ? "O resultado do primeiro jogo definirá o campeão e encerrará a Copa. A volta sem partida será retirada."
                : "O primeiro jogo será mantido com a mesma data e capitães. A volta sem partida será retirada."
              : "A volta será agendada para uma semana após o primeiro jogo. Você poderá ajustar a data na chave."}
          </p>
        )}
        {needsPenalties && (
          <div className="admin-two-column">
            <label className="admin-field">
              <span>Pênaltis do capitão preto</span>
              <input
                required
                type="number"
                min="0"
                step="1"
                value={homePenalty}
                onChange={event => setHomePenalty(event.target.value)}
              />
            </label>
            <label className="admin-field">
              <span>Pênaltis do capitão vermelho</span>
              <input
                required
                type="number"
                min="0"
                step="1"
                value={awayPenalty}
                onChange={event => setAwayPenalty(event.target.value)}
              />
            </label>
          </div>
        )}
        {locked && (
          <p className="admin-muted">
            A volta já tem partida ou resultado registrado. O formato fica
            preservado para manter esse jogo.
          </p>
        )}
        <button
          className="admin-save"
          type="submit"
          disabled={
            Boolean(locked) || mutation.isPending || format === savedFormat
          }
        >
          {mutation.isPending ? "Salvando…" : "Salvar formato da final"}
        </button>
      </form>
    </section>
  );
}
