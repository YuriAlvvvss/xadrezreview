import { BookOpen, Check, Sparkles, Star, ThumbsUp } from 'lucide-react';
import type { MoveClassification } from '../../types/chess';

export type ClassificationBadgeKind = MoveClassification | 'engine';
export type ClassificationBadgeSize = 'xs' | 'sm' | 'md' | 'board';

interface BadgeVisualConfig {
  bg: string;
  fg: string;
  defaultLabel: string;
}

export const BADGE_VISUALS: Record<ClassificationBadgeKind, BadgeVisualConfig> = {
  brilliant: {
    bg: '#06b6d4',
    fg: '#ffffff',
    defaultLabel: 'Brilhante',
  },
  book: {
    bg: '#a67c52',
    fg: '#ffffff',
    defaultLabel: 'Livro',
  },
  best: {
    bg: '#16a34a',
    fg: '#ffffff',
    defaultLabel: 'Melhor',
  },
  excellent: {
    bg: '#65a30d',
    fg: '#ffffff',
    defaultLabel: 'Excelente',
  },
  good: {
    bg: '#0284c7',
    fg: '#ffffff',
    defaultLabel: 'Bom',
  },
  inaccuracy: {
    bg: '#eab308',
    fg: '#161512',
    defaultLabel: 'Imprecisão',
  },
  mistake: {
    bg: '#ea580c',
    fg: '#ffffff',
    defaultLabel: 'Erro',
  },
  blunder: {
    bg: '#dc2626',
    fg: '#ffffff',
    defaultLabel: 'Capivara',
  },
  engine: {
    bg: '#0d9488',
    fg: '#ffffff',
    defaultLabel: 'Continuação da engine',
  },
};

const CONTAINER_SIZE_CLASSES: Record<ClassificationBadgeSize, string> = {
  xs: 'h-4 w-4',
  sm: 'h-[18px] w-[18px]',
  md: 'h-5 w-5',
  board: 'h-full w-full',
};

const ICON_SIZE_CLASSES: Record<ClassificationBadgeSize, string> = {
  xs: 'h-2.5 w-2.5',
  sm: 'h-[11px] w-[11px]',
  md: 'h-3 w-3',
  board: 'h-[56%] w-[56%]',
};

const DOUBLE_SYMBOL_CLASSES: Record<ClassificationBadgeSize, string> = {
  xs: 'text-[8.5px]',
  sm: 'text-[9.5px]',
  md: 'text-[10.5px]',
  board: 'text-[9.5px] sm:text-[11px]',
};

const SINGLE_SYMBOL_CLASSES: Record<ClassificationBadgeSize, string> = {
  xs: 'text-[10.5px]',
  sm: 'text-[11.5px]',
  md: 'text-[12.5px]',
  board: 'text-[11.5px] sm:text-[13px]',
};

interface ClassificationBadgeIconProps {
  kind: ClassificationBadgeKind;
  size?: ClassificationBadgeSize;
  label?: string;
  decorative?: boolean;
  className?: string;
}

/**
 * Selo circular unificado para as 8 classificações em PT-BR (incluindo Brilhante !!)
 * + modo neutro 'engine' para exploração de continuações. Reaproveitado no tabuleiro,
 * lista de lances, resumo da revisão, tooltip do gráfico e faixa de feedback.
 */
export function ClassificationBadgeIcon({
  kind,
  size = 'sm',
  label,
  decorative = true,
  className = '',
}: ClassificationBadgeIconProps) {
  const visual = BADGE_VISUALS[kind];
  const accessibleLabel = label ?? visual.defaultLabel;
  const iconClass = `${ICON_SIZE_CLASSES[size]} shrink-0`;

  const renderGlyph = () => {
    switch (kind) {
      case 'brilliant':
        return (
          <span
            className={`font-sans font-extrabold leading-none tracking-tighter select-none ${DOUBLE_SYMBOL_CLASSES[size]}`}
            aria-hidden="true"
          >
            !!
          </span>
        );
      case 'book':
        return <BookOpen className={iconClass} strokeWidth={2.5} aria-hidden="true" />;
      case 'best':
        return (
          <Star
            className={iconClass}
            fill="currentColor"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
      case 'excellent':
        return <ThumbsUp className={iconClass} strokeWidth={2.4} aria-hidden="true" />;
      case 'good':
        return <Check className={iconClass} strokeWidth={3.1} aria-hidden="true" />;
      case 'inaccuracy':
        return (
          <span
            className={`font-sans font-extrabold leading-none tracking-tighter select-none ${DOUBLE_SYMBOL_CLASSES[size]}`}
            aria-hidden="true"
          >
            ?!
          </span>
        );
      case 'mistake':
        return (
          <span
            className={`font-sans font-extrabold leading-none tracking-tighter select-none ${SINGLE_SYMBOL_CLASSES[size]}`}
            aria-hidden="true"
          >
            ?
          </span>
        );
      case 'blunder':
        return (
          <span
            className={`font-sans font-extrabold leading-none tracking-tighter select-none ${DOUBLE_SYMBOL_CLASSES[size]}`}
            aria-hidden="true"
          >
            ??
          </span>
        );
      case 'engine':
        return <Sparkles className={iconClass} strokeWidth={2.4} aria-hidden="true" />;
    }
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full select-none ${CONTAINER_SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: visual.bg,
        color: visual.fg,
      }}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : accessibleLabel}
      aria-hidden={decorative ? true : undefined}
    >
      {renderGlyph()}
    </span>
  );
}
