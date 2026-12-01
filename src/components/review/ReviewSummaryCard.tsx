import { ArrowRight, Cpu, Database } from 'lucide-react';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../../core/classifier';
import type { GameAnalysis } from '../../types/chess';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';

interface ReviewSummaryCardProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
  onExploreMoves?: () => void;
}

export function ReviewSummaryCard({
  analysis,
  isRestoredFromCache,
  onExploreMoves,
}: ReviewSummaryCardProps) {
  const { game, white, black, moves } = analysis;
  const whiteHasMoves = moves.some((m) => m.color === 'w');
  const blackHasMoves = moves.some((m) => m.color === 'b');

  return (
    <div className="flex flex-1 flex-col justify-between px-3 py-1.5">
      <div>
        {/* Linha compacta de metadados da análise */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#b5b0a6]">
              Precisão
            </span>
            <span className="rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-emerald-400 ring-1 ring-white/[0.08]">
              {game.result === '1/2-1/2' ? '½–½' : game.result}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] leading-none text-[#b5b0a6]">
            {isRestoredFromCache && (
              <span
                className="inline-flex items-center gap-1 rounded bg-sky-500/12 px-1.5 py-0.5 text-sky-300 ring-1 ring-sky-500/30"
                title="Análise restaurada do cache local do navegador"
              >
                <Database className="h-2.5 w-2.5" aria-hidden="true" />
                Cache
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded bg-[#1a1916] px-1.5 py-0.5 font-mono tabular-nums ring-1 ring-white/[0.08]">
              <Cpu className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
              D{analysis.depth}
            </span>
          </div>
        </div>

        {/* Precisão (%) lado a lado */}
        <div className="mt-1 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-[#1a1916] px-2.5 py-0.5 text-center ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-center gap-1.5 text-[11px] leading-tight text-[#b5b0a6]">
              <span className="h-2 w-2 shrink-0 rounded-[2px] border border-white/35 bg-[#f3f1ed]" />
              <span className="truncate font-medium text-[#f3f1ed]">{game.white.username}</span>
            </div>
            <p className="font-mono text-[15px] font-extrabold leading-snug tabular-nums text-[#f3f1ed] sm:text-base">
              {whiteHasMoves ? `${white.accuracy.toFixed(1)}%` : '—'}
            </p>
          </div>

          <div className="rounded-lg bg-[#1a1916] px-2.5 py-0.5 text-center ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-center gap-1.5 text-[11px] leading-tight text-[#b5b0a6]">
              <span className="h-2 w-2 shrink-0 rounded-[2px] border border-white/25 bg-[#161512]" />
              <span className="truncate font-medium text-[#f3f1ed]">{game.black.username}</span>
            </div>
            <p className="font-mono text-[15px] font-extrabold leading-snug tabular-nums text-[#f3f1ed] sm:text-base">
              {blackHasMoves ? `${black.accuracy.toFixed(1)}%` : '—'}
            </p>
          </div>
        </div>

        {/* Tabela enxuta das 8 classificações com ícones alinhados em coluna vertical fixa */}
        <div className="mt-1 overflow-hidden rounded-lg bg-[#1a1916]/85 ring-1 ring-white/[0.06]">
          <div className="divide-y divide-white/[0.05]">
            {CLASSIFICATION_ORDER.map((key) => {
              const meta = CLASSIFICATION_META[key];
              const wCount = white.counts[key];
              const bCount = black.counts[key];
              return (
                <div
                  key={key}
                  className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center px-3 py-[1.5px] text-[11px] leading-[17px]"
                >
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      wCount > 0 ? 'text-[#f3f1ed]' : 'text-[#57534e]'
                    }`}
                  >
                    {wCount}
                  </span>

                  <span className="mx-auto flex w-[116px] items-center gap-2">
                    <ClassificationBadgeIcon kind={key} size="xs" />
                    <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                  </span>

                  <span
                    className={`text-right font-mono font-bold tabular-nums ${
                      bCount > 0 ? 'text-[#f3f1ed]' : 'text-[#57534e]'
                    }`}
                  >
                    {bCount}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CTA para explorar lances */}
      {onExploreMoves && (
        <button
          type="button"
          onClick={onExploreMoves}
          className="mt-1.5 inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#2e2c28] text-xs font-semibold text-[#f3f1ed] ring-1 ring-white/[0.08] transition hover:bg-[#383530] hover:text-emerald-300 hover:ring-emerald-500/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <span>Explorar lances</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
