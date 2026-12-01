import type { EngineScore, MoveClassification, PieceColor, PromotionPiece } from './chess';

export interface SandboxStep {
  index: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineScore;
  whiteWinPercentBefore: number;
  bestMoveBeforeUci?: string;
  bestMoveBeforeSan?: string;
  bestMoveBeforeFrom?: string;
  bestMoveBeforeTo?: string;
  status: 'evaluating' | 'ready' | 'error';
  evalAfter?: EngineScore;
  whiteWinPercentAfter?: number;
  winPercentLoss?: number;
  classification?: MoveClassification;
  bestReplyUci?: string;
  bestReplySan?: string;
  bestReplyFrom?: string;
  bestReplyTo?: string;
  pvUci?: string[];
  pvSan?: string[];
  coachExplanation?: string;
}

export interface RetryAttempt {
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  fenAfter: string;
  evalAfter?: EngineScore;
  whiteWinPercentAfter?: number;
  winPercentLoss?: number;
  classification?: MoveClassification;
  coachExplanation?: string;
  isSameAsGameMove: boolean;
}

/**
 * Máquina de estados unificada da tela de revisão (Fase 3):
 * - main: navegação na partida principal;
 * - pv: exploração da melhor linha com suporte a auto-play passo a passo;
 * - retry: desafio "Tentar novamente" a partir da posição anterior a um erro;
 * - sandbox: exploração livre ("E se?") com variação temporária avaliada ao vivo.
 */
export type ReviewMode =
  | { kind: 'main' }
  | {
      kind: 'pv';
      anchorPly: number;
      stepIndex: number;
      isAutoPlaying: boolean;
      autoPlayCompleted: boolean;
      /** Incrementado ao clicar em "Repetir" para garantir disparo tátil de áudio desde o 1º passo */
      replayToken: number;
    }
  | {
      kind: 'retry';
      anchorPly: number;
      phase: 'awaiting' | 'evaluating' | 'solved' | 'failed';
      attempt?: RetryAttempt;
    }
  | {
      kind: 'sandbox';
      anchorPly: number;
      anchorFen: string;
      anchorEval: EngineScore;
      anchorWhiteWinPercent: number;
      anchorBestMoveUci?: string;
      anchorBestMoveSan?: string;
      steps: SandboxStep[];
      /** -1 representa a posição âncora; 0..steps.length-1 representa o lance testado exibido */
      cursor: number;
    };
