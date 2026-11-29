import { ArrowLeft, Cpu, Database, RotateCcw, Sparkles } from 'lucide-react';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../../core/classifier';
import { formatEngineScore } from '../../core/evaluation';
import type { GameAnalysis } from '../../types/chess';

interface AnalysisDebugViewProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
  onNewAnalysis: () => void;
}

export function AnalysisDebugView({
  analysis,
  isRestoredFromCache,
  onNewAnalysis,
}: AnalysisDebugViewProps) {
  const { game, moves, white, black } = analysis;

  const whiteMoveCount = moves.filter((m) => m.color === 'w').length;
  const blackMoveCount = moves.filter((m) => m.color === 'b').length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNewAnalysis}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Nova análise
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isRestoredFromCache && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
              <Database className="h-3.5 w-3.5" />
              Restaurada do cache local
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <Cpu className="h-3.5 w-3.5" />
            {analysis.engineName ?? 'Stockfish 19 Lite WASM'} • Depth {analysis.depth}
          </span>
        </div>
      </div>

      {/* Cabeçalho do confronto + Precisão */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Card de Precisão */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Precisão da Partida
            </h2>
            <span className="font-mono text-xs font-semibold text-emerald-400">
              {game.result === '1/2-1/2' ? '½–½' : game.result}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-700/80 bg-slate-950/80 p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm border border-slate-400 bg-slate-100" />
                <span className="truncate font-medium text-slate-200">{game.white.username}</span>
              </div>
              <p className="mt-2 font-mono text-3xl font-extrabold text-white">
                {whiteMoveCount > 0 ? `${white.accuracy.toFixed(1)}%` : '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {whiteMoveCount} {whiteMoveCount === 1 ? 'lance' : 'lances'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-700/80 bg-slate-950/80 p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm border border-slate-500 bg-slate-800" />
                <span className="truncate font-medium text-slate-200">{game.black.username}</span>
              </div>
              <p className="mt-2 font-mono text-3xl font-extrabold text-white">
                {blackMoveCount > 0 ? `${black.accuracy.toFixed(1)}%` : '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {blackMoveCount} {blackMoveCount === 1 ? 'lance' : 'lances'}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
            Eval inicial:{' '}
            <strong className="font-mono text-slate-200">
              {formatEngineScore(analysis.initialEval)}
            </strong>{' '}
            ({analysis.initialWhiteWinPercent.toFixed(1)}% Brancas)
          </div>
        </div>

        {/* Tabela das 6 classificações */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Resumo das Classificações
            </h2>
            <span className="text-xs text-slate-500">{moves.length} meios-lances analisados</span>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60">
            <div className="grid grid-cols-3 border-b border-slate-800 px-4 py-2 text-xs font-semibold text-slate-400">
              <span className="truncate text-left">{game.white.username}</span>
              <span className="text-center">Categoria</span>
              <span className="truncate text-right">{game.black.username}</span>
            </div>

            <div className="divide-y divide-slate-800/70">
              {CLASSIFICATION_ORDER.map((key) => {
                const meta = CLASSIFICATION_META[key];
                return (
                  <div
                    key={key}
                    className="grid grid-cols-3 items-center px-4 py-2 text-sm"
                  >
                    <span className="font-mono font-bold text-slate-100">{white.counts[key]}</span>
                    <span className="flex items-center justify-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                      <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                    </span>
                    <span className="text-right font-mono font-bold text-slate-100">
                      {black.counts[key]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Tabela completa lance a lance (validação técnica da Etapa 3) */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Auditoria Lance a Lance (Validação da Etapa 3)
            </h2>
            <p className="text-xs text-slate-400">
              Todos os valores de <code className="text-slate-300">evalAfter</code> e{' '}
              <code className="text-slate-300">Win%</code> estão na perspectiva absoluta das
              Brancas; <code className="text-slate-300">ΔWin%</code> é na perspectiva de quem jogou.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Analisar outra
          </button>
        </div>

        <div className="max-h-[540px] overflow-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-950/95 text-[11px] uppercase tracking-wider text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="px-4 py-2.5">#</th>
                <th className="px-3 py-2.5">Lado</th>
                <th className="px-3 py-2.5">Lance (SAN)</th>
                <th className="px-3 py-2.5 text-right">evalAfter</th>
                <th className="px-3 py-2.5 text-right">Win% (B)</th>
                <th className="px-3 py-2.5 text-right">ΔWin%</th>
                <th className="px-3 py-2.5 text-right">Precisão</th>
                <th className="px-3 py-2.5 text-center">Classificação</th>
                <th className="px-4 py-2.5">Melhor lance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {moves.map((move) => {
                const meta = CLASSIFICATION_META[move.classification];
                const bestMoveDisplay = move.bestMoveSan ?? (move.bestMoveUci || '—');

                return (
                  <tr
                    key={move.ply}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2 text-slate-500">
                      {move.color === 'w' ? `${move.moveNumber}.` : `${move.moveNumber}...`}
                    </td>
                    <td className="px-3 py-2 font-sans text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-xs border ${
                            move.color === 'w'
                              ? 'border-slate-400 bg-slate-100'
                              : 'border-slate-500 bg-slate-800'
                          }`}
                        />
                        {move.color === 'w' ? 'Brancas' : 'Pretas'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-semibold text-white">
                      {move.san}{' '}
                      <span className="font-normal text-[10px] text-slate-500">({move.uci})</span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-200">
                      {formatEngineScore(move.evalAfter)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-300">
                      {move.whiteWinPercentAfter.toFixed(1)}%
                    </td>
                    <td
                      className={`px-3 py-2 text-right ${
                        move.winPercentLoss > 10
                          ? 'font-semibold text-rose-400'
                          : move.winPercentLoss > 5
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {move.winPercentLoss.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-slate-300">
                      {move.moveAccuracy.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-center font-sans">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-300">
                      <span className={meta.showBestMoveArrow ? 'font-semibold text-emerald-300' : 'text-slate-400'}>
                        {bestMoveDisplay}
                      </span>
                      {move.bestMoveSan && move.bestMoveUci && (
                        <span className="ml-1.5 text-[10px] text-slate-500">
                          ({move.bestMoveUci})
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs leading-relaxed text-emerald-200/90">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <p>
          <strong>Visão técnica temporária da Etapa 3:</strong> na <strong>Etapa 4</strong>, estes
          dados alimentarão o tabuleiro interativo com setas do melhor lance, a barra de avaliação
          animada, o gráfico clicável do Recharts, a lista de lances e os atalhos de teclado.
        </p>
      </div>
    </div>
  );
}
