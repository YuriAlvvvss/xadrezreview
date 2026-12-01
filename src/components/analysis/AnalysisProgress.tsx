import { useEffect, useState } from 'react';
import { Cpu, Loader2, X } from 'lucide-react';
import { DEFAULT_ANALYSIS_DEPTH } from '../../core/analyzer';
import type { AnalysisProgress as AnalysisProgressType, GameSummary } from '../../types/chess';

interface AnalysisProgressProps {
  game: GameSummary;
  progress: AnalysisProgressType | null;
  depth?: number;
  onCancel: () => void;
}

export function AnalysisProgress({
  game,
  progress,
  depth = DEFAULT_ANALYSIS_DEPTH,
  onCancel,
}: AnalysisProgressProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setElapsedSeconds((Date.now() - startedAt) / 1000);
    }, 200);
    return () => window.clearInterval(interval);
  }, [game.id]);

  const phase = progress?.phase ?? 'loading-engine';
  const currentPly = progress?.currentPly ?? 0;
  const totalPlies = progress?.totalPlies ?? 0;

  const percent =
    phase === 'finalizing'
      ? 100
      : totalPlies > 0
        ? Math.min(100, Math.round((currentPly / totalPlies) * 100))
        : 0;

  const phaseTitle =
    phase === 'loading-engine'
      ? 'Inicializando Stockfish 19 WASM...'
      : phase === 'finalizing'
        ? (progress?.detail ?? 'Calculando precisão e classificações...')
        : totalPlies > 0
          ? `Analisando lance ${currentPly} de ${totalPlies}`
          : 'Preparando posições da partida...';

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#21201d] p-5 shadow-2xl shadow-black/45 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-500/35">
              <Cpu className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#f3f1ed] sm:text-lg">
                Analisando partida no navegador
              </h2>
              <p className="text-xs tabular-nums text-[#b5b0a6]">
                Stockfish 19 Lite WASM • Profundidade {depth} • Web Worker local
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-md bg-[#1a1916] px-2.5 py-1 font-mono text-xs tabular-nums text-[#b5b0a6] ring-1 ring-white/[0.08]">
            {elapsedSeconds.toFixed(1)}s
          </span>
        </div>

        {/* Confronto */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#1a1916] px-3.5 py-2.5 text-sm ring-1 ring-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-white/30 bg-[#f3f1ed]" />
            <span className="font-semibold text-[#f3f1ed]">{game.white.username}</span>
            {game.white.rating && (
              <span className="font-mono text-xs tabular-nums text-[#7d7870]">
                ({game.white.rating})
              </span>
            )}
            <span className="text-xs text-[#7d7870]">vs</span>
            <span className="h-2.5 w-2.5 rounded-[2px] border border-white/25 bg-[#161512]" />
            <span className="font-semibold text-[#f3f1ed]">{game.black.username}</span>
            {game.black.rating && (
              <span className="font-mono text-xs tabular-nums text-[#7d7870]">
                ({game.black.rating})
              </span>
            )}
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-400">
            {game.result === '1/2-1/2' ? '½–½' : game.result}
          </span>
        </div>

        {/* Barra de progresso */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="inline-flex items-center gap-2 font-medium tabular-nums text-[#f3f1ed]">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              {phaseTitle}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-emerald-400">
              {percent}%
            </span>
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-[#1a1916] ring-1 ring-white/[0.08]"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-200 ease-out"
              style={{ width: `${Math.max(phase === 'loading-engine' ? 6 : percent, 3)}%` }}
            />
          </div>

          <p className="text-xs text-[#7d7870]">
            Tudo acontece em segundo plano no seu dispositivo — a interface continua responsiva e
            você pode cancelar a qualquer momento.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 sm:text-sm"
          >
            <X className="h-4 w-4" />
            Cancelar análise
          </button>
        </div>
      </div>
    </div>
  );
}
