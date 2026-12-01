import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeGame, DEFAULT_ANALYSIS_DEPTH } from '../core/analyzer';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../core/classifier';
import { PgnParseError } from '../core/pgnParser';
import { AnalysisCancelledError, StockfishClient } from '../engine/stockfishClient';
import type {
  AnalysisProgress,
  ClassificationCounts,
  GameAnalysis,
  GameSummary,
} from '../types/chess';

const ANALYSIS_CACHE_KEY = 'xadrezreview:last-analysis:v3';
const LEGACY_ANALYSIS_CACHE_KEYS = [
  'xadrezreview:last-analysis:v1',
  'xadrezreview:last-analysis:v2',
];

export type AnalysisStatus = 'idle' | 'analyzing' | 'completed' | 'error';

function isValidClassificationCounts(counts: unknown): counts is ClassificationCounts {
  if (!counts || typeof counts !== 'object') return false;
  const record = counts as Record<string, unknown>;
  return CLASSIFICATION_ORDER.every((key) => {
    const value = record[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  });
}

function isValidCachedAnalysis(data: unknown): data is GameAnalysis {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<GameAnalysis>;

  if (
    !candidate.game?.id ||
    typeof candidate.initialFen !== 'string' ||
    !Array.isArray(candidate.moves) ||
    candidate.moves.length === 0 ||
    typeof candidate.white?.accuracy !== 'number' ||
    typeof candidate.black?.accuracy !== 'number' ||
    !isValidClassificationCounts(candidate.white?.counts) ||
    !isValidClassificationCounts(candidate.black?.counts)
  ) {
    return false;
  }

  return candidate.moves.every(
    (move) =>
      Boolean(move) &&
      typeof move.classification === 'string' &&
      move.classification in CLASSIFICATION_META &&
      (move.isBrilliant === undefined || typeof move.isBrilliant === 'boolean') &&
      typeof move.coachExplanation === 'string' &&
      move.coachExplanation.length > 0 &&
      Array.isArray(move.pvUci) &&
      Array.isArray(move.pvSan) &&
      move.pvSan.length === move.pvUci.length &&
      move.pvUci.every((item) => typeof item === 'string') &&
      move.pvSan.every((item) => typeof item === 'string'),
  );
}

function clearLegacyCacheKeys(): void {
  try {
    for (const legacyKey of LEGACY_ANALYSIS_CACHE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // Ignora caso localStorage esteja bloqueado
  }
}

function readCachedAnalysis(): GameAnalysis | null {
  clearLegacyCacheKeys();

  try {
    const raw = window.localStorage.getItem(ANALYSIS_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCachedAnalysis(parsed)) {
      window.localStorage.removeItem(ANALYSIS_CACHE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedAnalysis(analysis: GameAnalysis): void {
  try {
    window.localStorage.setItem(ANALYSIS_CACHE_KEY, JSON.stringify(analysis));
  } catch {
    // Ignora QuotaExceededError ou localStorage indisponível em modo privado
  }
}

function removeCachedAnalysis(): void {
  try {
    window.localStorage.removeItem(ANALYSIS_CACHE_KEY);
  } catch {
    // Ignora caso localStorage esteja bloqueado
  }
}

export interface UseGameAnalysisResult {
  status: AnalysisStatus;
  analysis: GameAnalysis | null;
  analyzingGame: GameSummary | null;
  progress: AnalysisProgress | null;
  error: string | null;
  isRestoredFromCache: boolean;
  startAnalysis: (game: GameSummary, depth?: number) => Promise<void>;
  cancelAnalysis: () => void;
  clearAnalysis: () => void;
  clearError: () => void;
  /** Retorna a instância compartilhada do StockfishClient (inicialização lazy do Worker) */
  getEngineClient: () => StockfishClient;
}

export function useGameAnalysis(): UseGameAnalysisResult {
  const [initialState] = useState<{ analysis: GameAnalysis | null }>(() => ({
    analysis: readCachedAnalysis(),
  }));

  const [status, setStatus] = useState<AnalysisStatus>(
    initialState.analysis ? 'completed' : 'idle',
  );
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(initialState.analysis);
  const [analyzingGame, setAnalyzingGame] = useState<GameSummary | null>(null);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRestoredFromCache, setIsRestoredFromCache] = useState<boolean>(
    Boolean(initialState.analysis),
  );

  const clientRef = useRef<StockfishClient | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);

  const ensureClient = useCallback((): StockfishClient => {
    if (!clientRef.current) {
      clientRef.current = new StockfishClient();
    }
    return clientRef.current;
  }, []);

  const cancelAnalysis = useCallback(() => {
    runIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    clientRef.current?.cancel();

    setAnalyzingGame(null);
    setProgress(null);
    setError(null);
    setStatus((prev) => (prev === 'analyzing' ? 'idle' : prev));
  }, []);

  const clearAnalysis = useCallback(() => {
    runIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    clientRef.current?.cancel();

    removeCachedAnalysis();
    setAnalysis(null);
    setAnalyzingGame(null);
    setProgress(null);
    setError(null);
    setIsRestoredFromCache(false);
    setStatus('idle');
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const startAnalysis = useCallback(
    async (game: GameSummary, depth = DEFAULT_ANALYSIS_DEPTH) => {
      const currentRunId = ++runIdRef.current;

      abortControllerRef.current?.abort();
      clientRef.current?.cancel();

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setError(null);
      setIsRestoredFromCache(false);
      setAnalyzingGame(game);
      setProgress({ phase: 'loading-engine', currentPly: 0, totalPlies: 0 });
      setStatus('analyzing');

      const client = ensureClient();

      try {
        const result = await analyzeGame(game, {
          depth,
          evaluator: client,
          signal: controller.signal,
          onProgress: (nextProgress) => {
            if (runIdRef.current !== currentRunId) return;
            setProgress(nextProgress);
          },
        });

        if (runIdRef.current !== currentRunId || controller.signal.aborted) {
          return;
        }

        writeCachedAnalysis(result);
        setAnalysis(result);
        setAnalyzingGame(null);
        setProgress(null);
        setStatus('completed');
      } catch (err) {
        if (
          err instanceof AnalysisCancelledError ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          runIdRef.current !== currentRunId
        ) {
          return;
        }

        const message =
          err instanceof PgnParseError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Falha inesperada ao analisar a partida no Stockfish.';

        setError(message);
        setAnalyzingGame(null);
        setProgress(null);
        setStatus('error');
      }
    },
    [ensureClient],
  );

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      abortControllerRef.current?.abort();
      clientRef.current?.dispose();
      clientRef.current = null;
    };
  }, []);

  return {
    status,
    analysis,
    analyzingGame,
    progress,
    error,
    isRestoredFromCache,
    startAnalysis,
    cancelAnalysis,
    clearAnalysis,
    clearError,
    getEngineClient: ensureClient,
  };
}
