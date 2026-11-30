import { useId, useMemo, type ComponentProps } from 'react';
import { BookOpen } from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CLASSIFICATION_META } from '../../core/classifier';
import { clamp, formatEngineScore } from '../../core/evaluation';
import type {
  EngineScore,
  MoveAnalysis,
  MoveClassification,
  OpeningInfo,
} from '../../types/chess';

interface EvalChartProps {
  initialEval: EngineScore;
  initialWhiteWinPercent: number;
  moves: MoveAnalysis[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface ChartPoint {
  ply: number;
  advantage: number; // [-50, +50] (0 = equilíbrio)
  evalText: string;
  moveLabel: string;
  classification: MoveClassification | null;
  opening?: OpeningInfo;
}

type AreaChartClickHandler = NonNullable<ComponentProps<typeof AreaChart>['onClick']>;
type ChartClickState = Parameters<AreaChartClickHandler>[0];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}

function CustomEvalTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const meta = point.classification ? CLASSIFICATION_META[point.classification] : null;
  const isBook = point.classification === 'book';

  return (
    <div className="max-w-[230px] rounded-lg border border-slate-700/90 bg-slate-950/95 px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono font-bold text-white">{point.moveLabel}</span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono font-semibold text-slate-200">
          {point.evalText}
        </span>
      </div>
      {meta && (
        <div className="mt-1.5 flex items-center gap-1.5">
          {isBook ? (
            <BookOpen className="h-3 w-3 shrink-0 text-[#d6b28a]" aria-hidden="true" />
          ) : (
            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
          )}
          <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
        </div>
      )}
      {isBook && point.opening && (
        <p className="mt-1 truncate text-[11px] text-slate-400">
          {point.opening.eco ? `${point.opening.eco} • ` : ''}
          {point.opening.name}
        </p>
      )}
    </div>
  );
}

export function EvalChart({
  initialEval,
  initialWhiteWinPercent,
  moves,
  currentPly,
  onSelectPly,
}: EvalChartProps) {
  const gradientId = useId().replace(/:/g, '');
  const fillGradientId = `evalFill-${gradientId}`;
  const strokeGradientId = `evalStroke-${gradientId}`;

  const data = useMemo<ChartPoint[]>(() => {
    const points: ChartPoint[] = [
      {
        ply: 0,
        advantage: clamp(initialWhiteWinPercent - 50, -50, 50),
        evalText: formatEngineScore(initialEval),
        moveLabel: 'Início',
        classification: null,
      },
    ];

    for (const move of moves) {
      const moveLabel =
        move.color === 'w'
          ? `${move.moveNumber}. ${move.san}`
          : `${move.moveNumber}... ${move.san}`;

      points.push({
        ply: move.ply,
        advantage: clamp(move.whiteWinPercentAfter - 50, -50, 50),
        evalText: formatEngineScore(move.evalAfter),
        moveLabel,
        classification: move.classification,
        opening: move.classification === 'book' ? move.opening : undefined,
      });
    }

    return points;
  }, [initialEval, initialWhiteWinPercent, moves]);

  // Offset do gradiente para dividir exatamente em y = 0 (centro do domínio [-50, 50])
  const splitOffset = useMemo(() => {
    const advantages = data.map((d) => d.advantage);
    const dataMax = Math.max(0, ...advantages);
    const dataMin = Math.min(0, ...advantages);

    if (dataMax <= 0) return 0;
    if (dataMin >= 0) return 1;
    return dataMax / (dataMax - dataMin);
  }, [data]);

  const maxPly = moves.length;

  const handleChartClick: AreaChartClickHandler = (state: ChartClickState) => {
    if (!state) return;

    const rawIndex = state.activeTooltipIndex ?? state.activeIndex;
    if (rawIndex !== undefined && rawIndex !== null && rawIndex !== '') {
      const idx =
        typeof rawIndex === 'number' ? rawIndex : Number.parseInt(String(rawIndex), 10);
      if (Number.isInteger(idx) && idx >= 0 && idx < data.length) {
        onSelectPly(data[idx].ply);
        return;
      }
    }

    const rawLabel = state.activeLabel;
    if (rawLabel !== undefined && rawLabel !== null && rawLabel !== '') {
      const ply =
        typeof rawLabel === 'number' ? rawLabel : Number.parseInt(String(rawLabel), 10);
      if (Number.isInteger(ply) && ply >= 0 && ply <= maxPly) {
        onSelectPly(ply);
      }
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Gráfico de Vantagem
        </h3>
        <span className="text-[11px] text-slate-500">Clique para saltar ao lance</span>
      </div>

      {/* Container com altura fixa explícita para o ResponsiveContainer do Recharts v3 */}
      <div className="h-[116px] w-full cursor-pointer overflow-hidden rounded-xl border border-slate-800/90 bg-[#0b1120]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 6, right: 6, left: 6, bottom: 6 }}
            onClick={handleChartClick}
          >
            <defs>
              <linearGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={0} stopColor="#f1f5f9" stopOpacity={0.9} />
                <stop offset={splitOffset} stopColor="#e2e8f0" stopOpacity={0.78} />
                <stop offset={splitOffset} stopColor="#475569" stopOpacity={0.85} />
                <stop offset={1} stopColor="#334155" stopOpacity={0.92} />
              </linearGradient>
              <linearGradient id={strokeGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={0} stopColor="#ffffff" stopOpacity={1} />
                <stop offset={splitOffset} stopColor="#e2e8f0" stopOpacity={1} />
                <stop offset={splitOffset} stopColor="#94a3b8" stopOpacity={1} />
                <stop offset={1} stopColor="#64748b" stopOpacity={1} />
              </linearGradient>
            </defs>

            <XAxis dataKey="ply" type="number" domain={[0, Math.max(1, maxPly)]} hide />
            <YAxis domain={[-50, 50]} hide />

            {/* Linha de equilíbrio (0) */}
            <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" strokeOpacity={0.65} />

            {/* Linha vertical acompanhando o ply ativo */}
            <ReferenceLine
              x={currentPly}
              stroke="#10b981"
              strokeWidth={2}
              strokeOpacity={0.95}
            />

            <Tooltip
              content={<CustomEvalTooltip />}
              cursor={{ stroke: '#34d399', strokeWidth: 1, strokeDasharray: '2 2' }}
              isAnimationActive={false}
            />

            <Area
              type="monotone"
              dataKey="advantage"
              baseValue={0}
              stroke={`url(#${strokeGradientId})`}
              strokeWidth={1.75}
              fill={`url(#${fillGradientId})`}
              isAnimationActive={false}
              activeDot={{
                r: 4,
                fill: '#10b981',
                stroke: '#020617',
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
