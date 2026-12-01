import { clamp, formatEngineScore } from '../../core/evaluation';
import type { EngineScore } from '../../types/chess';
import type { ReviewMode } from '../../types/reviewMode';

interface EvalBarProps {
  evalScore: EngineScore;
  whiteWinPercent: number;
  orientation: 'white' | 'black';
  mode?: ReviewMode['kind'];
  isPvPreview?: boolean;
  isEvaluating?: boolean;
}

function formatEvalBarLabel(score: EngineScore): string {
  switch (score.type) {
    case 'checkmate':
      return score.winner === 'w' ? '1-0' : '0-1';
    case 'draw':
      return '0.0';
    case 'mate':
      return `M${Math.abs(score.value)}`;
    case 'cp': {
      const pawns = score.value / 100;
      if (Math.abs(pawns) < 0.05) return '0.0';
      const rounded =
        Math.abs(pawns) >= 10 ? Math.abs(pawns).toFixed(0) : Math.abs(pawns).toFixed(1);
      return pawns > 0 ? `+${rounded}` : `-${rounded}`;
    }
  }
}

export function EvalBar({
  evalScore,
  whiteWinPercent,
  orientation,
  mode,
  isPvPreview = false,
  isEvaluating = false,
}: EvalBarProps) {
  const effectiveMode: ReviewMode['kind'] = mode ?? (isPvPreview ? 'pv' : 'main');
  const safeWhitePct = clamp(whiteWinPercent, 0, 100);
  const isWhiteAhead = safeWhitePct >= 50;

  // Quando a orientação é 'white', a barra das Brancas cresce de baixo para cima.
  // Quando a orientação é 'black', a barra das Brancas cresce de cima para baixo.
  const whiteAnchorClass = orientation === 'white' ? 'bottom-0' : 'top-0';

  // O rótulo fica sempre na ponta do lado em vantagem (onde o segmento ocupa >= 50% da barra),
  // garantindo contraste legível: texto escuro sobre a parte clara (Brancas) e claro sobre a escura (Pretas).
  const labelAtTop =
    (orientation === 'white' && !isWhiteAhead) || (orientation === 'black' && isWhiteAhead);

  const labelColorClass = isWhiteAhead ? 'text-[#161512]' : 'text-[#f3f1ed]';
  const barLabel = formatEvalBarLabel(evalScore);
  const fullScore = formatEngineScore(evalScore);

  const borderClass =
    effectiveMode === 'pv'
      ? 'border-emerald-400/75 ring-1 ring-emerald-500/30'
      : effectiveMode === 'sandbox'
        ? 'border-indigo-400/75 ring-1 ring-indigo-400/30'
        : effectiveMode === 'retry'
          ? 'border-amber-400/75 ring-1 ring-amber-400/30'
          : 'border-white/[0.1]';

  const tooltipText =
    effectiveMode === 'pv'
      ? `Avaliação esperada da melhor linha: ${fullScore} (${safeWhitePct.toFixed(1)}% Brancas)`
      : effectiveMode === 'sandbox'
        ? `Avaliação ao vivo (modo livre): ${fullScore} (${safeWhitePct.toFixed(1)}% Brancas)`
        : effectiveMode === 'retry'
          ? `Avaliação da posição (tentar novamente): ${fullScore} (${safeWhitePct.toFixed(1)}% Brancas)`
          : `Avaliação: ${fullScore} (${safeWhitePct.toFixed(1)}% Brancas)`;

  const ariaText =
    effectiveMode === 'pv'
      ? `Avaliação esperada da melhor linha: ${fullScore}`
      : effectiveMode === 'sandbox'
        ? `Avaliação ao vivo no modo livre: ${fullScore}`
        : `Barra de avaliação: ${fullScore}`;

  return (
    <div
      className={`relative flex w-7 shrink-0 flex-col overflow-hidden rounded-[6px] border bg-[#262421] select-none transition-colors sm:w-8 lg:h-[var(--board-size)] ${borderClass}`}
      title={tooltipText}
      aria-label={ariaText}
    >
      {/* Preenchimento claro representando a vantagem das Brancas */}
      <div
        className={`absolute inset-x-0 ${whiteAnchorClass} bg-[#edece6] transition-[height] duration-300 ease-out`}
        style={{ height: `${safeWhitePct}%` }}
      />

      {/* Linha sutil de igualdade (50%) */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-px -translate-y-1/2 bg-[#7d7870]/50" />

      {/* Indicador discreto de modo PV ou avaliação ao vivo em curso */}
      {effectiveMode === 'pv' && (
        <span
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400 ring-2 ring-[#161512]/80"
          aria-hidden="true"
        />
      )}

      {effectiveMode === 'sandbox' && (
        <span
          className={`pointer-events-none absolute left-1/2 top-1/2 z-20 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-400 ring-2 ring-[#161512]/80 ${
            isEvaluating ? 'animate-pulse scale-125' : ''
          }`}
          aria-hidden="true"
        />
      )}

      {effectiveMode === 'retry' && isEvaluating && (
        <span
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 ring-2 ring-[#161512]/80 animate-pulse"
          aria-hidden="true"
        />
      )}

      {/* Rótulo numérico posicionado na ponta com vantagem */}
      <span
        className={`pointer-events-none absolute inset-x-0 z-20 px-0.5 text-center font-mono text-[9.5px] font-bold leading-none tracking-tighter tabular-nums sm:text-[10px] ${
          labelAtTop ? 'top-1.5' : 'bottom-1.5'
        } ${labelColorClass}`}
      >
        {barLabel}
      </span>
    </div>
  );
}
