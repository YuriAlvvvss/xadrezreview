import { BookOpen, Cpu, Database } from 'lucide-react';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../../core/classifier';
import type { GameAnalysis } from '../../types/chess';

interface ReviewSummaryCardProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
}

export function ReviewSummaryCard({
  analysis,
  isRestoredFromCache,
}: ReviewSummaryCardProps) {
  const { game, white, black, moves } = analysis;
  const whiteHasMoves = moves.some((m) => m.color === 'w');
  const blackHasMoves = moves.some((m) => m.color === 'b');

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
      {/* Cabeçalho compacto */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Resumo da Revisão
          </h3>
          <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-400 ring-1 ring-slate-800">
            {game.result === '1/2-1/2' ? '½–½' : game.result}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          {isRestoredFromCache && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-sky-300 ring-1 ring-sky-500/30"
              title="Análise restaurada do cache local do navegador"
            >
              <Database className="h-3 w-3" />
              Cache
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-950 px-2 py-0.5 ring-1 ring-slate-800">
            <Cpu className="h-3 w-3 text-emerald-400" />
            Depth {analysis.depth}
          </span>
        </div>
      </div>

      {/* Precisão (%) lado a lado */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-center">
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <span className="h-2 w-2 shrink-0 rounded-xs border border-slate-300 bg-slate-100" />
            <span className="truncate font-medium text-slate-200">{game.white.username}</span>
          </div>
          <p className="mt-0.5 font-mono text-xl font-extrabold text-white">
            {whiteHasMoves ? `${white.accuracy.toFixed(1)}%` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-center">
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <span className="h-2 w-2 shrink-0 rounded-xs border border-slate-500 bg-slate-800" />
            <span className="truncate font-medium text-slate-200">{game.black.username}</span>
          </div>
          <p className="mt-0.5 font-mono text-xl font-extrabold text-white">
            {blackHasMoves ? `${black.accuracy.toFixed(1)}%` : '—'}
          </p>
        </div>
      </div>

      {/* Contagem das 7 classificações */}
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/55">
        <div className="divide-y divide-slate-800/60">
          {CLASSIFICATION_ORDER.map((key) => {
            const meta = CLASSIFICATION_META[key];
            const wCount = white.counts[key];
            const bCount = black.counts[key];
            return (
              <div
                key={key}
                className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center px-3 py-1 text-xs"
              >
                <span
                  className={`font-mono font-bold ${
                    wCount > 0 ? 'text-slate-100' : 'text-slate-600'
                  }`}
                >
                  {wCount}
                </span>

                <span className="flex items-center justify-center gap-1.5">
                  {key === 'book' ? (
                    <BookOpen className="h-3 w-3 shrink-0 text-[#d6b28a]" aria-hidden="true" />
                  ) : (
                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  )}
                  <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                </span>

                <span
                  className={`text-right font-mono font-bold ${
                    bCount > 0 ? 'text-slate-100' : 'text-slate-600'
                  }`}
                >
                  {bCount}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
