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
        ? 'Calculando precisão e classificações...'
        : totalPlies > 0
          ? `Analisando lance ${currentPly} de ${totalPlies}`
          : 'Preparando posições da partida...';

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-500/40">
              <Cpu className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Analisando partida no navegador</h2>
              <p className="text-xs text-slate-400">
                Stockfish 19 Lite WASM • Profundidade {depth} • Web Worker local
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-slate-700 bg-slate-950 px-3 py-1 font-mono text-xs text-slate-300">
            {elapsedSeconds.toFixed(1)}s
          </span>
        </div>

        {/* Confronto */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/70 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm border border-slate-400 bg-slate-100" />
            <span className="font-semibold text-white">{game.white.username}</span>
            {game.white.rating && (
              <span className="text-xs text-slate-400">({game.white.rating})</span>
            )}
            <span className="text-xs text-slate-500">vs</span>
            <span className="h-2.5 w-2.5 rounded-sm border border-slate-500 bg-slate-800" />
            <span className="font-semibold text-white">{game.black.username}</span>
            {game.black.rating && (
              <span className="text-xs text-slate-400">({game.black.rating})</span>
            )}
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-400">
            {game.result === '1/2-1/2' ? '½–½' : game.result}
          </span>
        </div>

        {/* Barra de progresso */}
        <div className="mt-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="inline-flex items-center gap-2 font-medium text-slate-200">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              {phaseTitle}
            </span>
            <span className="font-mono text-sm font-bold text-emerald-400">{percent}%</span>
          </div>

          <div
            className="h-3 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-200 ease-out"
              style={{ width: `${Math.max(phase === 'loading-engine' ? 6 : percent, 3)}%` }}
            />
          </div>

          <p className="text-xs text-slate-500">
            Tudo acontece em segundo plano no seu dispositivo — a interface continua responsiva e
            você pode cancelar a qualquer momento.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 transition hover:bg-rose-500/20"
          >
            <X className="h-4 w-4" />
            Cancelar análise
          </button>
        </div>
      </div>
    </div>
  );
}
