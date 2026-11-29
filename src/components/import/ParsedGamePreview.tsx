import { ArrowLeft, CheckCircle2, Clock, Cpu, ExternalLink, FileCode2, Layers } from 'lucide-react';
import type { GameSource, GameSummary, ParsedGame } from '../../types/chess';

interface ParsedGamePreviewProps {
  game: GameSummary;
  parsed: ParsedGame;
  onBack: () => void;
}

const SOURCE_LABELS: Record<GameSource, string> = {
  chesscom: 'Chess.com',
  lichess: 'Lichess',
  pgn: 'PGN Manual',
  sample: 'Partida de Exemplo',
};

function formatDate(isoDate?: string): string {
  if (!isoDate) return 'Não informada';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Não informada';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function ParsedGamePreview({ game, parsed, onBack }: ParsedGamePreviewProps) {
  const promotionCount = parsed.moves.filter((m) => Boolean(m.promotion)).length;

  // Agrupa os meios-lances por número de lance para conferência visual rápida
  const moveRows: Array<{
    moveNumber: number;
    white?: (typeof parsed.moves)[number];
    black?: (typeof parsed.moves)[number];
  }> = [];

  for (const move of parsed.moves) {
    const lastRow = moveRows[moveRows.length - 1];
    if (move.color === 'w' || !lastRow || lastRow.moveNumber !== move.moveNumber) {
      moveRows.push({
        moveNumber: move.moveNumber,
        white: move.color === 'w' ? move : undefined,
        black: move.color === 'b' ? move : undefined,
      });
    } else {
      lastRow.black = move;
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para importação
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            PGN validado • {SOURCE_LABELS[game.source]}
          </span>
          {game.url && (
            <a
              href={game.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              Ver original
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {/* Cabeçalho da partida */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-3 w-3 rounded-sm border border-slate-400 bg-slate-100" />
              <span className="text-base font-bold text-white">{game.white.username}</span>
              {game.white.rating && (
                <span className="text-sm text-slate-400">({game.white.rating})</span>
              )}
              <span className="px-1 text-xs font-semibold text-slate-500">vs</span>
              <span className="h-3 w-3 rounded-sm border border-slate-500 bg-slate-800" />
              <span className="text-base font-bold text-white">{game.black.username}</span>
              {game.black.rating && (
                <span className="text-sm text-slate-400">({game.black.rating})</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                {game.timeControl}
              </span>
              <span>•</span>
              <span>{formatDate(game.playedAt)}</span>
              {game.termination && (
                <>
                  <span>•</span>
                  <span>{game.termination}</span>
                </>
              )}
              {game.openingName && (
                <>
                  <span>•</span>
                  <span className="text-slate-300">
                    {game.eco ? `${game.eco} — ` : ''}
                    {game.openingName}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 sm:self-center">
            <span className="text-xs uppercase tracking-wider text-slate-400">Resultado</span>
            <span className="font-mono text-lg font-bold whitespace-nowrap text-emerald-400">
              {game.result === '1/2-1/2' ? '½–½' : game.result}
            </span>
          </div>
        </div>
      </section>

      {/* Cards de validação técnica da Etapa 2 */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Layers className="h-4 w-4 text-emerald-400" />
            Lances Extraídos
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{parsed.fullMoves}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {parsed.totalPlies} meios-lances (plies)
            {promotionCount > 0 ? ` • ${promotionCount} promoção(ões)` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
            Posição Final
          </div>
          <p className="mt-2 text-base font-bold text-white">
            {parsed.isCheckmate
              ? `Xeque-mate (${parsed.checkmateWinner === 'w' ? 'Brancas' : 'Pretas'})`
              : parsed.isDraw
                ? 'Empate no tabuleiro'
                : 'Encerrada / Em andamento'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Último lance:{' '}
            <code className="text-sky-300">
              {parsed.moves[parsed.moves.length - 1]?.san} ({parsed.moves[parsed.moves.length - 1]?.uci})
            </code>
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <FileCode2 className="h-4 w-4 text-amber-400" />
            Posição Inicial (FEN)
          </div>
          <p className="mt-2 text-sm font-semibold text-white">
            {parsed.isCustomInitialFen ? 'FEN customizado ([FEN])' : 'Posição inicial padrão'}
          </p>
          <p
            className="mt-1 truncate font-mono text-[11px] text-slate-400"
            title={parsed.initialFen}
          >
            {parsed.initialFen}
          </p>
        </div>
      </section>

      {/* Lista de lances parseados */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-white">
            Prévia dos lances parseados (SAN + UCI)
          </h2>
          <span className="text-xs text-slate-500">Prontos para envio ao Stockfish</span>
        </div>

        <div className="max-h-64 overflow-y-auto p-4">
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {moveRows.map((row) => (
              <div
                key={`${row.moveNumber}-${row.white?.ply ?? ''}-${row.black?.ply ?? ''}`}
                className="flex items-center gap-2 rounded-lg bg-slate-950/70 px-3 py-1.5 font-mono text-xs"
              >
                <span className="w-8 shrink-0 text-slate-500">{row.moveNumber}.</span>
                <span
                  className="min-w-0 flex-1 truncate text-slate-100"
                  title={row.white ? `UCI: ${row.white.uci}` : undefined}
                >
                  {row.white ? (
                    <>
                      <strong>{row.white.san}</strong>{' '}
                      <span className="text-[10px] text-slate-500">({row.white.uci})</span>
                    </>
                  ) : (
                    <span className="text-slate-600">...</span>
                  )}
                </span>
                <span
                  className="min-w-0 flex-1 truncate text-slate-200"
                  title={row.black ? `UCI: ${row.black.uci}` : undefined}
                >
                  {row.black ? (
                    <>
                      <strong>{row.black.san}</strong>{' '}
                      <span className="text-[10px] text-slate-500">({row.black.uci})</span>
                    </>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Banner indicando próximo passo (Etapa 3) */}
      <section className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
        <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
        <div>
          <p className="font-semibold text-emerald-100">
            Confirmação da Etapa 2 — Partida pronta para análise
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-emerald-200/80">
            Na <strong>Etapa 3</strong>, este estado temporário será substituído automaticamente
            pelo progresso de análise lance a lance do Stockfish no Web Worker (com cálculo de{' '}
            <code>Win%</code>, classificações e Precisão).
          </p>
        </div>
      </section>
    </div>
  );
}
