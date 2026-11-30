import { useId, useMemo, type ComponentProps } from 'react';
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
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';

interface EvalChartProps {
  initialEval: EngineScore;
  initialWhiteWinPercent: number;
  moves: MoveAnalysis[];
  currentPly: number;
  height?: number;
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
    <div className="max-w-[220px] rounded-lg border border-white/[0.12] bg-[#161512]/95 px-2.5 py-1.5 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono font-bold text-[#f3f1ed]">{point.moveLabel}</span>
        <span className="rounded bg-[#262421] px-1.5 py-0.5 font-mono font-semibold tabular-nums text-[#f3f1ed]">
          {point.evalText}
        </span>
      </div>
      {meta && point.classification && (
        <div className="mt-1 flex items-center gap-1.5">
          <ClassificationBadgeIcon kind={point.classification} size="xs" />
          <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
        </div>
      )}
      {isBook && point.opening && (
        <p className="mt-0.5 truncate text-[11px] text-[#b5b0a6]">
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
  height = 88,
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
    <div
      className="shrink-0 border-b border-white/[0.08] px-3 py-1.5"
      title="Clique em qualquer ponto do gráfico para saltar ao lance"
    >
      {/* Container com altura fixa explícita para o ResponsiveContainer do Recharts v3 */}
      <div
        className="w-full cursor-pointer overflow-hidden rounded-lg bg-[#1a1916] ring-1 ring-white/[0.06]"
        style={{ height }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 5, right: 4, left: 4, bottom: 5 }}
            onClick={handleChartClick}
          >
            <defs>
              <linearGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={0} stopColor="#f3f1ed" stopOpacity={0.9} />
                <stop offset={splitOffset} stopColor="#dbd7ce" stopOpacity={0.76} />
                <stop offset={splitOffset} stopColor="#4c4943" stopOpacity={0.84} />
                <stop offset={1} stopColor="#2e2c28" stopOpacity={0.92} />
              </linearGradient>
              <linearGradient id={strokeGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={0} stopColor="#ffffff" stopOpacity={1} />
                <stop offset={splitOffset} stopColor="#dbd7ce" stopOpacity={1} />
                <stop offset={splitOffset} stopColor="#948f86" stopOpacity={1} />
                <stop offset={1} stopColor="#69655d" stopOpacity={1} />
              </linearGradient>
            </defs>

            <XAxis dataKey="ply" type="number" domain={[0, Math.max(1, maxPly)]} hide />
            <YAxis domain={[-50, 50]} hide />

            {/* Linha de equilíbrio (0) */}
            <ReferenceLine y={0} stroke="#69655d" strokeDasharray="3 3" strokeOpacity={0.6} />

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
              strokeWidth={1.65}
              fill={`url(#${fillGradientId})`}
              isAnimationActive={false}
              activeDot={{
                r: 3.5,
                fill: '#10b981',
                stroke: '#161512',
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
