import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AnalysisCancelledError,
  type PositionEvaluation,
  type StockfishClient,
} from '../engine/stockfishClient';

export const LIVE_EVAL_DEPTH = 11;
export const LIVE_BEFORE_EVAL_DEPTH = 10;
export const LIVE_DEBOUNCE_MS = 120;
export const LIVE_INTERMEDIATE_MIN_DEPTH = 8;
const LIVE_CACHE_MAX_ENTRIES = 128;

export interface LiveEvalRequest {
  /** FEN anterior (avaliada em depth 10 apenas quando `needsBeforeEval` e ausente no cache) */
  fenBefore?: string;
  needsBeforeEval?: boolean;
  /** FEN resultante após o lance do usuário */
  fenAfter: string;
  /** Profundidade alvo para `fenAfter` (padrão: LIVE_EVAL_DEPTH = 11) */
  depth?: number;
  /** Debounce antes de disparar o Stockfish (padrão: LIVE_DEBOUNCE_MS = 120) */
  debounceMs?: number;
  /** Atualização progressiva para a EvalBar a partir de depth >= 8 */
  onIntermediateAfter?: (evaluation: PositionEvaluation) => void;
  /** Disparado quando `fenBefore` é resolvida (cache/terminal ou Stockfish) */
  onBeforeResolved?: (evaluation: PositionEvaluation) => void;
  /** Disparado quando `fenAfter` finaliza */
  onAfterResolved: (evaluation: PositionEvaluation) => void;
  /** Disparado apenas em erro real (nunca em cancelamentos normais) */
  onError?: (message: string) => void;
}

export interface UseLiveEvaluationResult {
  isEvaluating: boolean;
  getCachedEvaluation: (fen: string) => PositionEvaluation | undefined;
  primeCache: (fen: string, evaluation: PositionEvaluation) => void;
  evaluateMove: (request: LiveEvalRequest) => void;
  cancelLiveEvaluation: () => void;
}

/**
 * Curto-circuito síncrono para posições terminais (xeque-mate ou empate),
 * evitando acionar o Stockfish quando a partida já terminou.
 */
export function evaluateTerminalPositionSync(fen: string): PositionEvaluation | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return {
      score: { type: 'checkmate', winner },
      bestMoveUci: '',
      pvUci: [],
      depth: 0,
    };
  }

  if (chess.isDraw()) {
    return {
      score: { type: 'draw' },
      bestMoveUci: '',
      pvUci: [],
      depth: 0,
    };
  }

  return null;
}

/**
 * Orquestra avaliações interativas ao vivo no Stockfish compartilhado (lazy init),
 * com debounce de 120ms, soft-stop (`stopCurrentSearch`), guarda de geração (`requestId`),
 * atualizações progressivas em depth >= 8, curto-circuito terminal e cache LRU de 128 FENs.
 */
export function useLiveEvaluation(
  getEngineClient: () => StockfishClient,
): UseLiveEvaluationResult {
  const [isEvaluating, setIsEvaluating] = useState(false);

  const cacheRef = useRef<Map<string, PositionEvaluation>>(new Map());
  const requestIdRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hasTouchedEngineRef = useRef(false);

  const getCachedEvaluation = useCallback((fen: string): PositionEvaluation | undefined => {
    const cache = cacheRef.current;
    const hit = cache.get(fen);
    if (!hit) return undefined;
    // Atualiza ordem LRU
    cache.delete(fen);
    cache.set(fen, hit);
    return hit;
  }, []);

  const primeCache = useCallback((fen: string, evaluation: PositionEvaluation) => {
    if (!fen) return;
    const cache = cacheRef.current;
    if (cache.has(fen)) {
      cache.delete(fen);
    } else if (cache.size >= LIVE_CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(fen, evaluation);
  }, []);

  const clearPendingWork = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (hasTouchedEngineRef.current) {
      getEngineClient().stopCurrentSearch();
    }
  }, [getEngineClient]);

  const cancelLiveEvaluation = useCallback(() => {
    requestIdRef.current += 1;
    clearPendingWork();
    setIsEvaluating(false);
  }, [clearPendingWork]);

  const evaluateMove = useCallback(
    (request: LiveEvalRequest) => {
      const myRequestId = ++requestIdRef.current;
      clearPendingWork();

      const targetDepth = request.depth ?? LIVE_EVAL_DEPTH;
      const debounceMs = request.debounceMs ?? LIVE_DEBOUNCE_MS;

      const resolvedBeforeSync =
        request.needsBeforeEval && request.fenBefore
          ? (evaluateTerminalPositionSync(request.fenBefore) ??
            getCachedEvaluation(request.fenBefore))
          : null;

      const resolvedAfterSync =
        evaluateTerminalPositionSync(request.fenAfter) ??
        getCachedEvaluation(request.fenAfter);

      const needBeforeFromEngine =
        Boolean(request.needsBeforeEval && request.fenBefore) && !resolvedBeforeSync;
      const needAfterFromEngine = !resolvedAfterSync;

      // Curto-circuito instantâneo (0ms) se terminal ou cache LRU completo
      if (!needBeforeFromEngine && !needAfterFromEngine && resolvedAfterSync) {
        setIsEvaluating(false);
        if (resolvedBeforeSync) {
          request.onBeforeResolved?.(resolvedBeforeSync);
        }
        request.onAfterResolved(resolvedAfterSync);
        return;
      }

      if (resolvedBeforeSync) {
        request.onBeforeResolved?.(resolvedBeforeSync);
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsEvaluating(true);

      const run = async () => {
        if (requestIdRef.current !== myRequestId || controller.signal.aborted) {
          return;
        }

        hasTouchedEngineRef.current = true;
        const client = getEngineClient();

        try {
          if (needBeforeFromEngine && request.fenBefore) {
            const beforeEval = await client.evaluatePosition(
              request.fenBefore,
              LIVE_BEFORE_EVAL_DEPTH,
              controller.signal,
            );

            if (requestIdRef.current !== myRequestId || controller.signal.aborted) {
              return;
            }

            primeCache(request.fenBefore, beforeEval);
            request.onBeforeResolved?.(beforeEval);
          }

          let afterEval = resolvedAfterSync;
          if (!afterEval) {
            afterEval = await client.evaluatePosition(
              request.fenAfter,
              targetDepth,
              controller.signal,
              {
                minIntermediateDepth: LIVE_INTERMEDIATE_MIN_DEPTH,
                onIntermediate: (intermediate) => {
                  if (requestIdRef.current !== myRequestId || controller.signal.aborted) {
                    return;
                  }
                  request.onIntermediateAfter?.(intermediate);
                },
              },
            );

            if (requestIdRef.current !== myRequestId || controller.signal.aborted) {
              return;
            }

            primeCache(request.fenAfter, afterEval);
          }

          if (requestIdRef.current !== myRequestId || controller.signal.aborted) {
            return;
          }

          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          setIsEvaluating(false);
          request.onAfterResolved(afterEval);
        } catch (err) {
          if (
            err instanceof AnalysisCancelledError ||
            (err instanceof DOMException && err.name === 'AbortError') ||
            requestIdRef.current !== myRequestId ||
            controller.signal.aborted
          ) {
            return;
          }

          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          setIsEvaluating(false);
          const message =
            err instanceof Error
              ? err.message
              : 'Falha ao avaliar a posição no Stockfish local.';
          request.onError?.(message);
        }
      };

      if (debounceMs <= 0) {
        void run();
      } else {
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void run();
        }, debounceMs);
      }
    },
    [clearPendingWork, getCachedEvaluation, getEngineClient, primeCache],
  );

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      clearPendingWork();
    };
  }, [clearPendingWork]);

  return {
    isEvaluating,
    getCachedEvaluation,
    primeCache,
    evaluateMove,
    cancelLiveEvaluation,
  };
}
