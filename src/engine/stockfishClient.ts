import type { EngineScore } from '../types/chess';
import { STOCKFISH_WORKER_URL } from './engineAssets';
import {
  getTurnFromFen,
  mergeUciEvalSnapshot,
  normalizeScoreToWhite,
  parseBestMoveLine,
  parseUciInfoLine,
  resolveFinalPvUci,
  updateLongestPvByFirstMove,
  type UciEvalSnapshot,
} from './uciParser';

export class AnalysisCancelledError extends Error {
  constructor(message = 'Análise cancelada pelo usuário.') {
    super(message);
    this.name = 'AnalysisCancelledError';
  }
}

export interface PositionEvaluation {
  score: EngineScore;
  bestMoveUci: string;
  pvUci: string[];
  depth: number;
}

interface PendingWaiter {
  cleanup: () => void;
  cancel: () => void;
}

const INIT_TIMEOUT_MS = 20000;
const READY_TIMEOUT_MS = 15000;
const POSITION_TIMEOUT_MS = 30000;

export class StockfishClient {
  private worker: Worker | null = null;
  private initialized = false;
  private engineName: string | null = null;
  private activeWaiter: PendingWaiter | null = null;

  getEngineName(): string | null {
    return this.engineName;
  }

  private createWorker(): Worker {
    if (this.worker) return this.worker;
    this.worker = new Worker(STOCKFISH_WORKER_URL);
    this.initialized = false;
    return this.worker;
  }

  /**
   * Cancela imediatamente qualquer operação em curso com `stop` + `terminate()`,
   * liberando recursos do Web Worker sem deixar Promises órfãs.
   */
  cancel(): void {
    const waiter = this.activeWaiter;
    this.activeWaiter = null;

    if (this.worker) {
      try {
        this.worker.postMessage('stop');
      } catch {
        // Ignora erro caso o worker já esteja fechado
      }
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
      this.initialized = false;
    }

    if (waiter) {
      waiter.cleanup();
      waiter.cancel();
    }
  }

  dispose(): void {
    this.cancel();
  }

  async init(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw new AnalysisCancelledError();
    }

    if (this.worker && this.initialized) {
      return;
    }

    const worker = this.createWorker();

    await this.runWorkerTask<void>(
      worker,
      signal,
      INIT_TIMEOUT_MS,
      'Tempo limite excedido ao inicializar o Stockfish WASM.',
      (resolve, _reject, send) => {
        send('uci');
        return (line) => {
          if (line.startsWith('id name ')) {
            this.engineName = line.slice('id name '.length).trim();
          } else if (line === 'uciok') {
            send('isready');
          } else if (line === 'readyok') {
            this.initialized = true;
            resolve();
          }
        };
      },
    );
  }

  /**
   * Reinicia o estado interno da engine antes de uma nova partida (`ucinewgame` + `isready`).
   */
  async prepareNewGame(signal?: AbortSignal): Promise<void> {
    await this.init(signal);

    if (signal?.aborted) {
      throw new AnalysisCancelledError();
    }

    const worker = this.worker;
    if (!worker) {
      throw new AnalysisCancelledError();
    }

    await this.runWorkerTask<void>(
      worker,
      signal,
      READY_TIMEOUT_MS,
      'Tempo limite excedido aguardando readyok após ucinewgame.',
      (resolve, _reject, send) => {
        send('ucinewgame');
        send('isready');
        return (line) => {
          if (line === 'readyok') {
            resolve();
          }
        };
      },
    );
  }

  /**
   * Avalia uma posição FEN até a profundidade desejada e retorna a pontuação
   * normalizada para a perspectiva absoluta das Brancas + bestmove + pv.
   */
  async evaluatePosition(
    fen: string,
    depth: number,
    signal?: AbortSignal,
  ): Promise<PositionEvaluation> {
    if (signal?.aborted) {
      throw new AnalysisCancelledError();
    }

    if (!this.worker || !this.initialized) {
      await this.init(signal);
    }

    const worker = this.worker;
    if (!worker || signal?.aborted) {
      throw new AnalysisCancelledError();
    }

    const turn = getTurnFromFen(fen);

    return this.runWorkerTask<PositionEvaluation>(
      worker,
      signal,
      POSITION_TIMEOUT_MS,
      `Tempo limite excedido analisando a posição (depth ${depth}).`,
      (resolve, _reject, send) => {
        let bestSnapshot: UciEvalSnapshot | null = null;
        const longestPvByFirstMove = new Map<string, string[]>();

        send(`position fen ${fen}`);
        send(`go depth ${depth}`);

        return (line) => {
          const info = parseUciInfoLine(line);
          if (info) {
            bestSnapshot = mergeUciEvalSnapshot(bestSnapshot, info);
            updateLongestPvByFirstMove(longestPvByFirstMove, info);
            return;
          }

          const bestMove = parseBestMoveLine(line);
          if (!bestMove) return;

          const score: EngineScore = bestSnapshot
            ? normalizeScoreToWhite(bestSnapshot.scoreType, bestSnapshot.scoreValue, turn)
            : { type: 'cp', value: 0 };

          const pvUci = resolveFinalPvUci(
            bestMove.bestMoveUci,
            bestMove.ponderUci,
            bestSnapshot,
            longestPvByFirstMove,
          );

          resolve({
            score,
            bestMoveUci: bestMove.bestMoveUci,
            pvUci,
            depth: bestSnapshot?.depth || depth,
          });
        };
      },
    );
  }

  private runWorkerTask<T>(
    worker: Worker,
    signal: AbortSignal | undefined,
    timeoutMs: number,
    timeoutMessage: string,
    setup: (
      resolve: (value: T) => void,
      reject: (reason: unknown) => void,
      send: (cmd: string) => void,
    ) => (line: string) => void,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new AnalysisCancelledError());
        return;
      }

      let settled = false;

      const finish = (cb: () => void) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (this.activeWaiter === waiter) {
          this.activeWaiter = null;
        }
        cb();
      };

      const onAbort = () => {
        this.cancel();
      };

      const timer = window.setTimeout(() => {
        finish(() => {
          this.cancel();
          reject(new Error(timeoutMessage));
        });
      }, timeoutMs);

      const cleanup = () => {
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (worker.onmessage === onMessage) {
          worker.onmessage = null;
        }
        if (worker.onerror === onError) {
          worker.onerror = null;
        }
      };

      const waiter: PendingWaiter = {
        cleanup,
        cancel: () => finish(() => reject(new AnalysisCancelledError())),
      };
      this.activeWaiter = waiter;

      signal?.addEventListener('abort', onAbort, { once: true });

      const send = (cmd: string) => {
        worker.postMessage(cmd);
      };

      const handleLine = setup(
        (value) => finish(() => resolve(value)),
        (reason) => finish(() => reject(reason)),
        send,
      );

      const onMessage = (event: MessageEvent<string>) => {
        if (settled) return;
        const raw = String(event.data ?? '');
        const lines = raw.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || settled) continue;
          handleLine(line);
        }
      };

      const onError = (event: ErrorEvent) => {
        finish(() => {
          this.cancel();
          reject(new Error(event.message || 'Erro interno no Web Worker do Stockfish.'));
        });
      };

      worker.onmessage = onMessage;
      worker.onerror = onError;
    });
  }
}
