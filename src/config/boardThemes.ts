import type { CSSProperties } from 'react';
import type { MoveClassification } from '../types/chess';

export type BoardThemeId = 'green' | 'wood' | 'slate';

export interface BoardTheme {
  id: BoardThemeId;
  label: string;
  lightSquare: string;
  darkSquare: string;
  lightSquareNotation: string;
  darkSquareNotation: string;
  /** Seta do melhor lance calibrada para alto contraste sobre as casas do tema */
  bestMoveArrowColor: string;
  /** Seta do próximo passo durante exploração de continuação (PV) */
  pvArrowColor: string;
  /** Destaque das casas de origem/destino no modo PV */
  pvHighlightFrom: string;
  pvHighlightTo: string;
  /**
   * Sobrescrita opcional de cor de destaque por classificação para evitar
   * baixo contraste (ex.: destaque verde sobre casas verdes ou marrom sobre madeira).
   */
  classificationHighlightOverrides?: Partial<
    Record<MoveClassification, { from: string; to: string }>
  >;
}

export const DEFAULT_BOARD_THEME: BoardThemeId = 'green';

export const BOARD_THEME_ORDER: readonly BoardThemeId[] = ['green', 'wood', 'slate'];

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  green: {
    id: 'green',
    label: 'Verde Clássico',
    lightSquare: '#eeeed2',
    darkSquare: '#769656',
    lightSquareNotation: '#769656',
    darkSquareNotation: '#eeeed2',
    // Sky/cyan vibrante contrasta tanto no verde oliva (#769656) quanto no creme (#eeeed2)
    // sem se confundir com amarelo/laranja/vermelho de imprecisões, erros e capivaras.
    bestMoveArrowColor: 'rgba(14, 165, 233, 0.90)',
    pvArrowColor: 'rgba(6, 182, 212, 0.86)',
    pvHighlightFrom: 'rgba(14, 165, 233, 0.30)',
    pvHighlightTo: 'rgba(6, 182, 212, 0.48)',
    classificationHighlightOverrides: {
      // Ciano luminoso: alto contraste sobre #769656 e #eeeed2
      brilliant: {
        from: 'rgba(6, 182, 212, 0.34)',
        to: 'rgba(6, 182, 212, 0.56)',
      },
      // Menta/lima claros: legíveis sobre #769656 e #eeeed2 e distintos do amarelo
      // âmbar de Imprecisão (#facc15) para não confundir lances bons com imprecisos.
      best: {
        from: 'rgba(110, 231, 183, 0.46)',
        to: 'rgba(110, 231, 183, 0.66)',
      },
      excellent: {
        from: 'rgba(163, 230, 53, 0.40)',
        to: 'rgba(163, 230, 53, 0.60)',
      },
    },
  },
  wood: {
    id: 'wood',
    label: 'Madeira',
    lightSquare: '#f0d9b5',
    darkSquare: '#b58863',
    lightSquareNotation: '#b58863',
    darkSquareNotation: '#f0d9b5',
    bestMoveArrowColor: 'rgba(22, 163, 74, 0.90)',
    pvArrowColor: 'rgba(13, 148, 136, 0.84)',
    pvHighlightFrom: 'rgba(16, 185, 129, 0.30)',
    pvHighlightTo: 'rgba(13, 148, 136, 0.48)',
    classificationHighlightOverrides: {
      brilliant: {
        from: 'rgba(6, 182, 212, 0.32)',
        to: 'rgba(6, 182, 212, 0.54)',
      },
      book: {
        from: 'rgba(217, 174, 95, 0.34)',
        to: 'rgba(217, 174, 95, 0.54)',
      },
    },
  },
  slate: {
    id: 'slate',
    label: 'Ardósia',
    lightSquare: '#dee3e6',
    darkSquare: '#6c8396',
    lightSquareNotation: '#5a7082',
    darkSquareNotation: '#dee3e6',
    bestMoveArrowColor: 'rgba(34, 197, 94, 0.90)',
    pvArrowColor: 'rgba(45, 212, 191, 0.80)',
    pvHighlightFrom: 'rgba(16, 185, 129, 0.28)',
    pvHighlightTo: 'rgba(20, 184, 166, 0.46)',
    classificationHighlightOverrides: {
      // Ciano mais brilhante para sobressair claramente sobre a ardósia #6c8396
      brilliant: {
        from: 'rgba(34, 211, 238, 0.36)',
        to: 'rgba(6, 182, 212, 0.58)',
      },
    },
  },
};

export const ALPHA_NOTATION_STYLE: CSSProperties = {
  fontSize: '10px',
  fontWeight: 700,
  lineHeight: 1,
  bottom: '2px',
  right: '4px',
  opacity: 0.85,
  userSelect: 'none',
  pointerEvents: 'none',
};

export const NUMERIC_NOTATION_STYLE: CSSProperties = {
  fontSize: '10px',
  fontWeight: 700,
  lineHeight: 1,
  top: '3px',
  left: '4px',
  opacity: 0.85,
  userSelect: 'none',
  pointerEvents: 'none',
};

export function isValidBoardTheme(value: unknown): value is BoardThemeId {
  return typeof value === 'string' && value in BOARD_THEMES;
}
